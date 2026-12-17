import { randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { db } from "./db";
import {
  commercialAuditLogs,
  clients, credits, commissions, commercialOpportunities, sessions,
  notifications,
  tenantMembers,
  tenants,
  userStatusRequests,
  users,
} from "../shared/schema";

export type BrokerNetworkTransitionAction =
  | "assign_master"
  | "assign_platform"
  | "promote_master"
  | "correct_collaborator";

export interface BrokerNetworkTransitionInput {
  actorUserId: string;
  brokerId: string;
  action: BrokerNetworkTransitionAction;
  targetMasterBrokerId?: string | null;
  reason: string;
  reactivate?: boolean;
}

export class BrokerNetworkTransitionError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
    public readonly code: string = "BROKER_NETWORK_TRANSITION_ERROR",
  ) {
    super(message);
    this.name = "BrokerNetworkTransitionError";
  }
}

export interface CreateBrokerWithOrganizationInput {
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  password?: string | null;
  authMethod?: string;
  masterBrokerId?: string | null;
  role?: "broker" | "master_broker";
  resetToken?: string | null;
  resetTokenExpiry?: Date | null;
  profileData?: unknown;
  isActive?: boolean;
}

function brokerTenantName(input: { id: string; firstName?: string | null; lastName?: string | null }) {
  const fullName = `${input.firstName || ""} ${input.lastName || ""}`.trim();
  return fullName || `Broker ${input.id.slice(0, 8)}`;
}

function slugBase(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 38);
}

/**
 * Canonical creation path for a Broker identity.
 *
 * The user, its own Broker tenant and owner membership are created in the same
 * DB transaction. This prevents new brokers from becoming "orphan users"
 * without an organization, which would make later network transitions unsafe.
 */
export async function createBrokerWithOrganization(input: CreateBrokerWithOrganizationInput) {
  const normalizedEmail = input.email.trim().toLowerCase();
  if (!normalizedEmail) {
    throw new BrokerNetworkTransitionError("El email del broker es obligatorio.", 400, "EMAIL_REQUIRED");
  }

  return await db.transaction(async (tx: any) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`broker_create_${normalizedEmail}`}))`,
    );

    const [existing] = await tx
      .select({ id: users.id })
      .from(users)
      .where(sql`LOWER(TRIM(${users.email})) = ${normalizedEmail}`)
      .limit(1);

    if (existing) {
      throw new BrokerNetworkTransitionError(
        "El email ya está registrado en el sistema.",
        409,
        "EMAIL_ALREADY_EXISTS",
      );
    }

    const platformTenant = await getPlatformTenant(tx);
    const createMaster = input.role === "master_broker";
    if (createMaster && input.masterBrokerId) {
      throw new BrokerNetworkTransitionError("Un Master nuevo no puede afiliarse bajo otro Master.", 400, "INVALID_MASTER_PARENT");
    }
    let parentTenantId = platformTenant.id;
    let masterBrokerId: string | null = null;

    if (input.masterBrokerId) {
      const [master] = await tx
        .select()
        .from(users)
        .where(eq(users.id, input.masterBrokerId))
        .limit(1);

      const masterStatus = master?.status || (master?.isActive ? "active" : "inactive");
      if (!master || master.role !== "master_broker" || master.isActive === false || masterStatus !== ACTIVE_STATUS) {
        throw new BrokerNetworkTransitionError(
          "El Master Broker de alta no es válido o no está activo.",
          409,
          "MASTER_FOR_CREATION_INVALID",
        );
      }

      const masterTenant = await getOwnedTenant(tx, master.id, "master_broker");
      masterBrokerId = master.id;
      parentTenantId = masterTenant.id;
    }

    const now = new Date();
    const userId = randomUUID();
    const [user] = await tx
      .insert(users)
      .values({
        id: userId,
        email: normalizedEmail,
        firstName: input.firstName?.trim() || null,
        lastName: input.lastName?.trim() || null,
        password: input.password || null,
        resetToken: input.resetToken || null,
        resetTokenExpiry: input.resetTokenExpiry || null,
        authMethod: input.authMethod || "local",
        role: createMaster ? "master_broker" : "broker",
        masterBrokerId,
        referralCode: createMaster ? await ensureUniqueMasterReferralCode(tx) : null,
        profileData: input.profileData || {},
        isActive: input.isActive !== false,
        status: input.isActive === false ? "inactive" : "active",
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    const name = brokerTenantName(user);
    const base = slugBase(name) || "broker";
    // User UUID suffix makes collision practically impossible and keeps email out of URLs.
    const slug = `${base}-${user.id.slice(0, 8).toLowerCase()}`;

    const [tenant] = await tx
      .insert(tenants)
      .values({
        id: randomUUID(),
        type: createMaster ? "master_broker" : "broker",
        name,
        slug,
        parentTenantId,
        settings: {
          legacyOwnerUserId: user.id,
          createdFrom: "canonical_broker_creation",
        },
        isActive: input.isActive !== false,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    const [member] = await tx
      .insert(tenantMembers)
      .values({
        id: randomUUID(),
        tenantId: tenant.id,
        userId: user.id,
        role: "owner",
        canOriginate: true,
        isActive: input.isActive !== false,
        joinedAt: now,
        updatedAt: now,
      })
      .returning();

    return { user, tenant, member };
  });
}

const ACTIVE_STATUS = "active";

function ownerUserIdPredicate(userId: string) {
  return sql`${tenants.settings}->>'legacyOwnerUserId' = ${userId}`;
}

export async function getPlatformTenant(tx: any): Promise<typeof tenants.$inferSelect> {
  const matches = await tx
    .select()
    .from(tenants)
    .where(or(eq(tenants.type, "platform"), eq(tenants.slug, "platform")));

  const unique: Array<typeof tenants.$inferSelect> = Array.from(
    new Map<string, typeof tenants.$inferSelect>(matches.map((t: any) => [t.id, t])).values(),
  );
  if (unique.length !== 1) {
    throw new BrokerNetworkTransitionError(
      `La topología requiere exactamente una organización plataforma. Encontradas: ${unique.length}.`,
      409,
      "PLATFORM_TOPOLOGY_INVALID",
    );
  }
  return unique[0];
}

export async function getOwnedTenant(tx: any, userId: string, expectedType?: "broker" | "master_broker"): Promise<typeof tenants.$inferSelect> {
  const conditions: any[] = [ownerUserIdPredicate(userId)];
  if (expectedType) conditions.push(eq(tenants.type, expectedType));

  const rows: Array<typeof tenants.$inferSelect> = await tx
    .select()
    .from(tenants)
    .where(and(...conditions));

  if (rows.length === 1) return rows[0];

  // Robust fallback for legacy/multiuser records where the settings marker is
  // missing but the canonical owner membership already exists.
  const membershipConditions: any[] = [
    eq(tenantMembers.userId, userId),
    eq(tenantMembers.role, "owner"),
  ];
  if (expectedType) membershipConditions.push(eq(tenants.type, expectedType));

  const ownerRows = await tx
    .select({ tenant: tenants })
    .from(tenantMembers)
    .innerJoin(tenants, eq(tenantMembers.tenantId, tenants.id))
    .where(and(...membershipConditions));

  const uniqueOwned: Array<typeof tenants.$inferSelect> = Array.from(
    new Map<string, typeof tenants.$inferSelect>(ownerRows.map((row: any) => [row.tenant.id, row.tenant])).values(),
  );

  if (uniqueOwned.length !== 1) {
    throw new BrokerNetworkTransitionError(
      `No se pudo resolver de forma unívoca la organización propia del usuario. Marcadores: ${rows.length}; membresías owner: ${uniqueOwned.length}.`,
      409,
      "OWN_TENANT_TOPOLOGY_INVALID",
    );
  }
  return uniqueOwned[0];
}

async function ensureUniqueMasterReferralCode(tx: any): Promise<string> {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const candidate = `MB-${randomBytes(5).toString("hex").toUpperCase()}`;
    const [existing] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.referralCode, candidate))
      .limit(1);

    if (!existing) return candidate;
  }

  throw new BrokerNetworkTransitionError(
    "No se pudo generar una clave de red única. Intenta nuevamente.",
    500,
    "REFERRAL_CODE_GENERATION_FAILED",
  );
}

function affiliationState(role: string, masterBrokerId: string | null | undefined) {
  if (role === "master_broker") return "master_broker";
  return masterBrokerId ? `master:${masterBrokerId}` : "platform";
}

function transitionActionLabel(action: BrokerNetworkTransitionAction) {
  switch (action) {
    case "assign_master":
      return "broker_assigned_to_master";
    case "assign_platform":
      return "broker_assigned_to_platform";
    case "promote_master":
      return "broker_promoted_to_master";
    case "correct_collaborator": return "broker_collaborator_role_corrected";
  }
}


// Only correct a misclassified collaborator; never demote an actual Master owner.
export function isMisclassifiedMasterCollaborator(role:string, memberships: {role:string;tenantType:string}[], ownedOrganizations:number, historicalOrNetworkReferences:number) {
  return role==="master_broker" && memberships.length===1 && memberships[0].role==="member" &&
    memberships[0].tenantType==="master_broker" && ownedOrganizations===0 && historicalOrNetworkReferences===0;
}
async function getMisclassifiedCollaborator(tx:any, broker:any) {
  const rows=await tx.select({member:tenantMembers,tenant:tenants}).from(tenantMembers).innerJoin(tenants,eq(tenantMembers.tenantId,tenants.id)).where(eq(tenantMembers.userId,broker.id));
  const owned=await tx.select({id:tenants.id}).from(tenants).where(ownerUserIdPredicate(broker.id));
  const references=await Promise.all([
    tx.select({id:users.id}).from(users).where(eq(users.masterBrokerId,broker.id)).limit(1),
    tx.select({id:clients.id}).from(clients).where(eq(clients.brokerId,broker.id)).limit(1),
    tx.select({id:credits.id}).from(credits).where(or(eq(credits.brokerId,broker.id),eq(credits.originMasterBrokerId,broker.id))).limit(1),
    tx.select({id:commissions.id}).from(commissions).where(or(eq(commissions.brokerId,broker.id),eq(commissions.masterBrokerId,broker.id))).limit(1),
    tx.select({id:commercialOpportunities.id}).from(commercialOpportunities).where(or(eq(commercialOpportunities.brokerId,broker.id),eq(commercialOpportunities.masterBrokerId,broker.id))).limit(1),
  ]);
  if(!isMisclassifiedMasterCollaborator(broker.role,rows.map((r:any)=>({role:r.member.role,tenantType:r.tenant.type})),owned.length,references.reduce((n:number,r:any[])=>n+r.length,0)))return null;
  const {member,tenant}=rows[0];
  if(tenant.isActive===false)return null;
  const owners=await tx.select({user:users,member:tenantMembers}).from(tenantMembers).innerJoin(users,eq(tenantMembers.userId,users.id)).where(and(eq(tenantMembers.tenantId,tenant.id),eq(tenantMembers.role,"owner"),eq(tenantMembers.isActive,true),eq(users.role,"master_broker")));
  if(owners.length!==1||owners[0].user.id===broker.id||owners[0].user.isActive===false||owners[0].user.status!=="active")return null;
  return {member,tenant,master:owners[0].user};
}
export function correctedCollaboratorPermissions(permissions:any,canOriginate:boolean){
 const modules=["dashboard","clientes","creditos","comisiones","financieras","sistema_productos","documentos","configuracion"];
 const actions=["view","edit","submit_proposals"];
 const original=permissions&&typeof permissions==="object"?permissions:{};
 return {scope:"own",modules:(Array.isArray(original.modules)?original.modules:modules).filter((m:string)=>modules.includes(m)&&(canOriginate||m!=="comisiones")),actions:(Array.isArray(original.actions)?original.actions:actions).filter((a:string)=>actions.includes(a))};
}
async function correctCollaboratorRole(tx:any,broker:any,actor:any,input:BrokerNetworkTransitionInput,reason:string){
 const eligible=await getMisclassifiedCollaborator(tx,broker);
 if(!eligible||input.targetMasterBrokerId!==eligible.master.id||input.reactivate)throw new BrokerNetworkTransitionError("Sólo se puede corregir un colaborador sin organización propia, red u operaciones, dentro de su Master actual. No se reactivan cuentas.",409,"COLLABORATOR_CORRECTION_NOT_ALLOWED");
 const {member,tenant,master}=eligible;
 const canOriginate=member.isActive===true&&broker.isActive!==false&&broker.status==="active";
 const now=new Date();
 const [user]=await tx.update(users).set({role:"broker",masterBrokerId:master.id,permissions:correctedCollaboratorPermissions(broker.permissions,canOriginate),referralCode:null,updatedAt:now}).where(and(eq(users.id,broker.id),eq(users.role,"master_broker"))).returning({id:users.id,role:users.role,masterBrokerId:users.masterBrokerId,isActive:users.isActive,status:users.status});
 if(!user)throw new BrokerNetworkTransitionError("El perfil cambió. Actualiza y vuelve a revisar.",409,"COLLABORATOR_CHANGED");
 await tx.update(tenantMembers).set({canOriginate,updatedAt:now}).where(eq(tenantMembers.id,member.id));
 await tx.delete(sessions).where(sql`COALESCE(${sessions.sess}#>>'{passport,user,claims,sub}',${sessions.sess}#>>'{passport,user,id}')=${broker.id}`);
 const [audit]=await tx.insert(commercialAuditLogs).values({entityType:"broker_network_assignment",entityId:broker.id,brokerId:broker.id,performedBy:actor.id,action:"broker_collaborator_role_corrected",previousState:"master_broker",newState:"master:"+master.id,metadata:{reason,previousRole:broker.role,newRole:"broker",previousMasterBrokerId:broker.masterBrokerId,newMasterBrokerId:master.id,brokerTenantId:tenant.id,memberId:member.id,previousCanOriginate:member.canOriginate,newCanOriginate:canOriginate,membershipActivePreserved:member.isActive,historicalAttributionPreserved:true,effectiveAt:now.toISOString()},createdAt:now}).returning();
 return {user,tenant:{id:tenant.id,name:tenant.name,type:tenant.type},audit,transition:{action:input.action,previousRole:"master_broker",newRole:"broker",newMasterBrokerId:master.id,canOriginate,reactivated:false,historicalAttributionPreserved:true}};
}

export async function executeBrokerNetworkTransition(input: BrokerNetworkTransitionInput) {
  const reason = input.reason?.trim();
  if (!reason || reason.length < 3) {
    throw new BrokerNetworkTransitionError(
      "El motivo del cambio es obligatorio (mínimo 3 caracteres).",
      400,
      "REASON_REQUIRED",
    );
  }

  return await db.transaction(async (tx: any) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`broker_transition_${input.brokerId}`}))`,
    );

    const [actor] = await tx.select().from(users).where(eq(users.id, input.actorUserId)).limit(1);
    if (!actor) {
      throw new BrokerNetworkTransitionError("Usuario no autenticado.", 401, "ACTOR_NOT_FOUND");
    }
    if (actor.role !== "super_admin") {
      throw new BrokerNetworkTransitionError(
        "Esta operación es exclusiva de Super Admin.",
        403,
        "SUPER_ADMIN_REQUIRED",
      );
    }

    const [broker] = await tx.select().from(users).where(eq(users.id, input.brokerId)).limit(1);
    if (!broker) {
      throw new BrokerNetworkTransitionError("Broker no encontrado.", 404, "BROKER_NOT_FOUND");
    }
    if(input.action==="correct_collaborator")return correctCollaboratorRole(tx,broker,actor,input,reason);
    if (broker.role !== "broker") {
      throw new BrokerNetworkTransitionError(
        "Sólo un usuario con rol Broker puede moverse de red o convertirse en Master Broker.",
        409,
        "TARGET_NOT_BROKER",
      );
    }

    const platformTenant = await getPlatformTenant(tx);
    const brokerTenant = await getOwnedTenant(tx, broker.id, "broker");
    const previousParentTenantId = brokerTenant.parentTenantId || null;
    const previousMasterBrokerId = broker.masterBrokerId || null;
    const previousStatus = broker.status || (broker.isActive ? "active" : "inactive");

    let nextRole = "broker";
    let nextMasterBrokerId: string | null = null;
    let nextParentTenantId = platformTenant.id;
    let nextTenantType: "broker" | "master_broker" = "broker";
    let targetMaster: any = null;
    let targetMasterTenant: any = null;
    let referralCode = broker.referralCode || null;
    const reactivate = input.reactivate === true;

    if (input.action === "assign_master") {
      if (!input.targetMasterBrokerId) {
        throw new BrokerNetworkTransitionError(
          "Debes seleccionar el Master Broker destino.",
          400,
          "TARGET_MASTER_REQUIRED",
        );
      }
      if (input.targetMasterBrokerId === broker.id) {
        throw new BrokerNetworkTransitionError(
          "Un broker no puede asignarse a sí mismo como Master Broker.",
          400,
          "SELF_MASTER_NOT_ALLOWED",
        );
      }

      [targetMaster] = await tx
        .select()
        .from(users)
        .where(eq(users.id, input.targetMasterBrokerId))
        .limit(1);

      if (!targetMaster || targetMaster.role !== "master_broker") {
        throw new BrokerNetworkTransitionError(
          "El usuario destino no es un Master Broker válido.",
          409,
          "TARGET_MASTER_INVALID",
        );
      }
      const targetStatus = targetMaster.status || (targetMaster.isActive ? "active" : "inactive");
      if (targetMaster.isActive === false || targetStatus !== ACTIVE_STATUS) {
        throw new BrokerNetworkTransitionError(
          "No se puede asignar un broker a un Master Broker inactivo o suspendido.",
          409,
          "TARGET_MASTER_INACTIVE",
        );
      }

      targetMasterTenant = await getOwnedTenant(tx, targetMaster.id, "master_broker");
      nextMasterBrokerId = targetMaster.id;
      nextParentTenantId = targetMasterTenant.id;

      const sameNetwork =
        previousMasterBrokerId === nextMasterBrokerId &&
        previousParentTenantId === nextParentTenantId;
      const currentlyActive =
        previousStatus === ACTIVE_STATUS && broker.isActive !== false;
      if (sameNetwork && (currentlyActive || !reactivate)) {
        throw new BrokerNetworkTransitionError(
          currentlyActive
            ? "El broker ya está activo dentro de esa red."
            : "El broker ya pertenece a esa red. Activa la opción de reactivación para aplicar un cambio.",
          409,
          "NO_TRANSITION_REQUIRED",
        );
      }
    } else if (input.action === "assign_platform") {
      nextMasterBrokerId = null;
      nextParentTenantId = platformTenant.id;

      const sameDirectNetwork =
        !previousMasterBrokerId &&
        previousParentTenantId === platformTenant.id;
      const currentlyActive =
        previousStatus === ACTIVE_STATUS && broker.isActive !== false;
      if (sameDirectNetwork && (currentlyActive || !reactivate)) {
        throw new BrokerNetworkTransitionError(
          currentlyActive
            ? "El broker ya pertenece directamente a Crédito Negocios y está activo."
            : "El broker ya pertenece directamente a Crédito Negocios. Activa la reactivación para aplicar un cambio.",
          409,
          "NO_TRANSITION_REQUIRED",
        );
      }
    } else if (input.action === "promote_master") {
      nextRole = "master_broker";
      nextMasterBrokerId = null;
      nextParentTenantId = platformTenant.id;
      nextTenantType = "master_broker";
      referralCode = referralCode || (await ensureUniqueMasterReferralCode(tx));
    }

    const now = new Date();
    const userUpdates: any = {
      role: nextRole,
      masterBrokerId: nextMasterBrokerId,
      updatedAt: now,
    };

    if (input.action === "promote_master") {
      userUpdates.referralCode = referralCode;
      // Empty custom permissions force the canonical Master Broker RBAC defaults.
      userUpdates.permissions = {};
    }

    if (reactivate) {
      userUpdates.status = ACTIVE_STATUS;
      userUpdates.isActive = true;
      userUpdates.statusChangedAt = now;
      userUpdates.statusChangedBy = actor.id;
      userUpdates.statusChangeReason = reason;
      userUpdates.statusChangeNotes =
        input.action === "promote_master"
          ? "Reactivación/activación asociada a promoción a Master Broker."
          : "Reactivación/activación asociada a reasignación de red por Super Admin.";
    }

    const [updatedUser] = await tx
      .update(users)
      .set(userUpdates)
      .where(eq(users.id, broker.id))
      .returning();

    const existingSettings = (brokerTenant.settings as Record<string, unknown> | null) || {};
    const nextSettings =
      input.action === "promote_master"
        ? {
            ...existingSettings,
            previousTenantType: brokerTenant.type,
            previousParentTenantId,
            promotedAt: now.toISOString(),
            promotedBy: actor.id,
          }
        : existingSettings;

    const [updatedTenant] = await tx
      .update(tenants)
      .set({
        type: nextTenantType,
        parentTenantId: nextParentTenantId,
        settings: nextSettings,
        isActive: reactivate ? true : brokerTenant.isActive,
        updatedAt: now,
      })
      .where(eq(tenants.id, brokerTenant.id))
      .returning();

    const [existingOwnerMembership] = await tx
      .select()
      .from(tenantMembers)
      .where(and(eq(tenantMembers.tenantId, brokerTenant.id), eq(tenantMembers.userId, broker.id)))
      .limit(1);

    if (existingOwnerMembership) {
      await tx
        .update(tenantMembers)
        .set({
          role: "owner",
          canOriginate: true,
          isActive: reactivate ? true : existingOwnerMembership.isActive,
          updatedAt: now,
        })
        .where(eq(tenantMembers.id, existingOwnerMembership.id));
    } else {
      await tx.insert(tenantMembers).values({
        tenantId: brokerTenant.id,
        userId: broker.id,
        role: "owner",
        canOriginate: true,
        isActive: reactivate ? true : broker.isActive !== false,
        joinedAt: now,
        updatedAt: now,
      });
    }

    const pendingRequests = await tx
      .select({ id: userStatusRequests.id, requesterId: userStatusRequests.requesterId })
      .from(userStatusRequests)
      .where(
        and(
          eq(userStatusRequests.targetUserId, broker.id),
          eq(userStatusRequests.status, "pending"),
        ),
      );

    if (pendingRequests.length > 0) {
      await tx
        .update(userStatusRequests)
        .set({
          status: "rejected",
          reviewedBy: actor.id,
          reviewedAt: now,
          reviewNotes:
            "Solicitud invalidada automáticamente por un cambio de afiliación o rol ejecutado por Super Admin.",
          updatedAt: now,
        })
        .where(
          and(
            eq(userStatusRequests.targetUserId, broker.id),
            eq(userStatusRequests.status, "pending"),
          ),
        );
    }

    const auditAction = transitionActionLabel(input.action);
    const previousState = affiliationState(broker.role, previousMasterBrokerId);
    const newState = affiliationState(nextRole, nextMasterBrokerId);

    const [audit] = await tx
      .insert(commercialAuditLogs)
      .values({
        entityType: "broker_network_assignment",
        entityId: broker.id,
        brokerId: broker.id,
        performedBy: actor.id,
        action: auditAction,
        previousState,
        newState,
        metadata: {
          reason,
          previousRole: broker.role,
          newRole: nextRole,
          previousMasterBrokerId,
          newMasterBrokerId: nextMasterBrokerId,
          brokerTenantId: brokerTenant.id,
          previousTenantType: brokerTenant.type,
          newTenantType: nextTenantType,
          previousParentTenantId,
          newParentTenantId: nextParentTenantId,
          previousStatus,
          newStatus: reactivate ? ACTIVE_STATUS : previousStatus,
          reactivated: reactivate && (previousStatus !== ACTIVE_STATUS || broker.isActive === false),
          referralCode: input.action === "promote_master" ? referralCode : undefined,
          rejectedPendingStatusRequests: pendingRequests.length,
          effectiveAt: now.toISOString(),
          historicalAttributionPreserved: true,
        },
        createdAt: now,
      })
      .returning();

    const targetLabel =
      input.action === "promote_master"
        ? "Master Broker"
        : input.action === "assign_platform"
          ? "Crédito Negocios (red directa)"
          : targetMaster?.brandName ||
            `${targetMaster?.firstName || ""} ${targetMaster?.lastName || ""}`.trim() ||
            targetMaster?.email ||
            "Master Broker";

    await tx.insert(notifications).values({
      userId: broker.id,
      type: "broker_network_transition",
      title: input.action === "promote_master" ? "Perfil actualizado a Master Broker" : "Asignación de red actualizada",
      message:
        input.action === "promote_master"
          ? "Super Admin actualizó tu perfil a Master Broker. Tus operaciones históricas conservan su atribución original."
          : `Super Admin actualizó tu afiliación a ${targetLabel}. El cambio aplica a negocio nuevo; el historial previo conserva su atribución original.`,
      data: {
        action: input.action,
        targetMasterBrokerId: nextMasterBrokerId,
        targetTenantId: updatedTenant.id,
        effectiveAt: now.toISOString(),
      },
      priority: "high",
      createdAt: now,
    });

    const masterNotificationIds = new Set<string>();
    if (previousMasterBrokerId && previousMasterBrokerId !== nextMasterBrokerId) {
      const [previousMaster] = await tx
        .select({ id: users.id, role: users.role })
        .from(users)
        .where(eq(users.id, previousMasterBrokerId))
        .limit(1);
      if (previousMaster?.role === "master_broker") masterNotificationIds.add(previousMaster.id);
    }
    if (nextMasterBrokerId) masterNotificationIds.add(nextMasterBrokerId);

    for (const masterId of Array.from(masterNotificationIds)) {
      await tx.insert(notifications).values({
        userId: masterId,
        type: "broker_network_transition",
        title: "Cambio en red de brokers",
        message:
          masterId === nextMasterBrokerId
            ? `${broker.firstName || broker.email || "Un broker"} fue asignado a tu red por Super Admin.`
            : `${broker.firstName || broker.email || "Un broker"} dejó de pertenecer a tu red por decisión de Super Admin.`,
        data: {
          brokerId: broker.id,
          action: input.action,
          effectiveAt: now.toISOString(),
        },
        priority: "medium",
        createdAt: now,
      });
    }

    return {
      user: updatedUser,
      tenant: updatedTenant,
      audit,
      transition: {
        action: input.action,
        previousRole: broker.role,
        newRole: nextRole,
        previousMasterBrokerId,
        newMasterBrokerId: nextMasterBrokerId,
        previousParentTenantId,
        newParentTenantId: nextParentTenantId,
        reactivated: reactivate && (previousStatus !== ACTIVE_STATUS || broker.isActive === false),
        rejectedPendingStatusRequests: pendingRequests.length,
        effectiveAt: now.toISOString(),
        historicalAttributionPreserved: true,
      },
    };
  });
}

async function assertSuperAdmin(actorUserId: string) {
  const [actor] = await db.select().from(users).where(eq(users.id, actorUserId)).limit(1);
  if (!actor) {
    throw new BrokerNetworkTransitionError("Usuario no autenticado.", 401, "ACTOR_NOT_FOUND");
  }
  if (actor.role !== "super_admin") {
    throw new BrokerNetworkTransitionError(
      "Esta operación es exclusiva de Super Admin.",
      403,
      "SUPER_ADMIN_REQUIRED",
    );
  }
}

export async function getBrokerNetworkTransitionHistory(actorUserId: string, brokerId: string) {
  await assertSuperAdmin(actorUserId);
  return await db
    .select()
    .from(commercialAuditLogs)
    .where(
      and(
        eq(commercialAuditLogs.entityType, "broker_network_assignment"),
        eq(commercialAuditLogs.entityId, brokerId),
      ),
    )
    .orderBy(desc(commercialAuditLogs.createdAt))
    .limit(50);
}

export async function getBrokerNetworkTransitionContext(actorUserId: string, brokerId: string) {
  await assertSuperAdmin(actorUserId);

  const [broker] = await db.select().from(users).where(eq(users.id, brokerId)).limit(1);
  if (!broker) {
    throw new BrokerNetworkTransitionError("Broker no encontrado.", 404, "BROKER_NOT_FOUND");
  }
  const correction=broker.role==="master_broker"?await getMisclassifiedCollaborator(db,broker):null;
  if (broker.role !== "broker" && !correction) {
    throw new BrokerNetworkTransitionError(
      "Un Master titular no puede convertirse con este procedimiento. Requiere revisar y conservar su organización y operaciones.",
      409,
      "TARGET_NOT_BROKER",
    );
  }

  const platformRows = await db
    .select()
    .from(tenants)
    .where(or(eq(tenants.type, "platform"), eq(tenants.slug, "platform")));
  const platformTenant = Array.from(new Map(platformRows.map((t) => [t.id, t])).values())[0] || null;

  const brokerTenants = await db
    .select()
    .from(tenants)
    .where(and(eq(tenants.type, "broker"), ownerUserIdPredicate(broker.id)));
  const brokerTenant = correction?.tenant || (brokerTenants.length === 1 ? brokerTenants[0] : null);

  const masterUsers = await db
    .select({
      id: users.id,
      email: users.email,
      firstName: users.firstName,
      lastName: users.lastName,
      brandName: users.brandName,
      isActive: users.isActive,
      status: users.status,
      referralCode: users.referralCode,
    })
    .from(users)
    .where(eq(users.role, "master_broker"));

  const masterTenants = await db
    .select({
      id: tenants.id,
      name: tenants.name,
      ownerUserId: sql<string | null>`${tenants.settings}->>'legacyOwnerUserId'`,
      isActive: tenants.isActive,
    })
    .from(tenants)
    .where(eq(tenants.type, "master_broker"));

  const tenantByOwner = new Map(masterTenants.map((t) => [t.ownerUserId, t]));
  const masters = masterUsers
    .map((master) => ({
      ...master,
      tenant: tenantByOwner.get(master.id) || null,
    }))
    .filter(
      (master) =>
        master.isActive !== false &&
        (master.status || "active") === "active" &&
        Boolean(master.tenant?.id),
    );

  const currentMaster =
    correction ? masters.find(master=>master.id===correction.master.id)||null : broker.masterBrokerId ? masters.find((master) => master.id === broker.masterBrokerId) || null : null;

  const history = await getBrokerNetworkTransitionHistory(actorUserId, broker.id);

  return {
    broker: {
      id: broker.id,
      email: broker.email,
      firstName: broker.firstName,
      lastName: broker.lastName,
      role: broker.role,
      masterBrokerId: broker.masterBrokerId,
      status: broker.status || (broker.isActive ? "active" : "inactive"),
      isActive: broker.isActive,
    },
    correctionOnly:Boolean(correction),
    correctionMasterId:correction?.master.id,
    correctionMemberActive:correction?.member.isActive,
    brokerTenant,
    platformTenant,
    currentMaster,
    masters,
    history,
  };
}
