import { storage, type IStorage } from "./storage";
import { getEffectivePermissions } from "./middleware/rbacMiddleware";
import type { TenantMemberPermissions } from "../shared/schema";
import { isRoleSubjectToFormalization } from "../shared/legalDocuments";
import { commercialTermsService } from "./commercialTermsService";

export interface ValidationParams {
  permissions: TenantMemberPermissions | any;
  tenantType: string;
  callerUser: any;
  callerRole: "owner" | "admin" | "super_admin";
  isSuperAdmin: boolean;
  targetCanOriginate?: boolean | null;
}

export function validateTenantMemberPermissions(params: ValidationParams): {
  valid: boolean;
  error?: string;
  permissions?: any;
} {
  const { permissions, tenantType, callerUser, isSuperAdmin, targetCanOriginate } = params;
  if (!permissions) {
    return { valid: true, permissions: {} };
  }

  const requestedScope = permissions.scope;

  // 1. Scope rules by tenant type
  if (tenantType === "broker") {
    if (requestedScope === "global" || requestedScope === "network") {
      return {
        valid: false,
        error: "Los usuarios de una organización Broker no pueden recibir scope 'global' ni 'network'.",
      };
    }
  } else if (tenantType === "master_broker") {
    if (requestedScope === "global") {
      return {
        valid: false,
        error: "Los usuarios de una organización Master Broker no pueden recibir scope 'global'.",
      };
    }
  }

  if (requestedScope === "global" && !isSuperAdmin) {
    return {
      valid: false,
      error: "Solo un Super Administrador de plataforma puede conceder scope 'global'.",
    };
  }

  // 2. Commercial origination restriction: non-originators cannot have comisiones
  if (targetCanOriginate === false && Array.isArray(permissions.modules) && permissions.modules.includes("comisiones")) {
    return {
      valid: false,
      error: "No se puede asignar el módulo de comisiones a un colaborador no originador (canOriginate: false).",
    };
  }

  // 3. Tenant-level module boundary checks
  if (tenantType !== "platform") {
    const platformReservedModules = ["aprobaciones", "importacion"];
    const forbiddenPlatformModules = (permissions.modules || []).filter(
      (m: string) => platformReservedModules.includes(m)
    );
    if (forbiddenPlatformModules.length > 0 && !isSuperAdmin) {
      return {
        valid: false,
        error: `Los módulos reservados de plataforma (${forbiddenPlatformModules.join(", ")}) no pueden ser asignados dentro de esta organización.`,
      };
    }

    if (tenantType === "broker") {
      const brokerDisallowedModules = ["red_brokers", "reportes"];
      const forbiddenBrokerModules = (permissions.modules || []).filter(
        (m: string) => brokerDisallowedModules.includes(m)
      );
      if (forbiddenBrokerModules.length > 0 && !isSuperAdmin) {
        return {
          valid: false,
          error: `Los módulos (${forbiddenBrokerModules.join(", ")}) no están permitidos para el perfil de una organización Broker.`,
        };
      }
    }
  }

  // 4. Privilege escalation check against caller's effective permissions
  if (!isSuperAdmin && callerUser) {
    const callerEffective = getEffectivePermissions(callerUser);

    if (Array.isArray(permissions.modules)) {
      const unauthorizedModules = permissions.modules.filter(
        (m: string) => !callerEffective.modules.includes(m)
      );
      if (unauthorizedModules.length > 0) {
        return {
          valid: false,
          error: `No puedes conceder acceso a módulos que no tienes asignados: ${unauthorizedModules.join(", ")}.`,
        };
      }
    }

    if (Array.isArray(permissions.actions)) {
      const unauthorizedActions = permissions.actions.filter(
        (a: string) => !callerEffective.actions.includes(a)
      );
      if (unauthorizedActions.length > 0) {
        return {
          valid: false,
          error: `No puedes conceder facultades que no tienes asignadas: ${unauthorizedActions.join(", ")}.`,
        };
      }
    }
  }

  return { valid: true, permissions };
}

export interface CommercialOriginationParams {
  callerUser: any;
  callerMembership?: {
    role: "owner" | "admin" | "member";
    canOriginate?: boolean | null;
    isActive?: boolean | null;
  } | null;
  tenantId?: string | null;
  requestedBrokerId?: string | null;
}

/**
 * Validates organizational commercial origination and commission attribution (Bloque 4)
 * Rule:
 * - tenantId = active organization
 * - brokerId = accredited broker who commercially originated and earns commission
 * - createdBy = user capturing/creating the record
 * - An admin/member with canOriginate: true can originate under their own name.
 * - An admin/member with canOriginate: false can collaborate/capture records on behalf
 *   of an accredited broker in the organization, but cannot self-adjudicate commissions.
 */
export async function validateCommercialOrigination(
  params: CommercialOriginationParams,
  targetStorage: IStorage = storage
): Promise<{
  allowed: boolean;
  message?: string;
  brokerId?: string;
}> {
  const { callerUser, callerMembership, tenantId, requestedBrokerId } = params;

  if (!callerUser) {
    return { allowed: false, message: "Usuario no autenticado" };
  }

  // 1. Super admin and platform admin can specify any brokerId or self
  if (callerUser.role === "super_admin" || callerUser.role === "admin") {
    return {
      allowed: true,
      brokerId: requestedBrokerId || callerUser.id,
    };
  }

  // Legacy standalone users retain self-origination only. An explicit
  // foreign broker ID is never authorization to act on their behalf.
  if (!callerMembership) {
    if (requestedBrokerId && requestedBrokerId !== callerUser.id) {
      return { allowed: false, message: "No puedes originar a nombre de otro asesor sin una organización comercial autorizada." };
    }
    return { allowed: true, brokerId: callerUser.id };
  }

  if (callerMembership.isActive === false) return {allowed:false,message:'Membresía inhabilitada.'};
  const isOwner = callerMembership.role === "owner";
  const callerCanOriginate = isOwner || callerMembership.canOriginate === true;

  // Case A: The caller wants to originate in their own name (or brokerId not specified)
  if (!requestedBrokerId || requestedBrokerId === callerUser.id) {
    if (!callerCanOriginate) {
      return {
        allowed: false,
        message:
          "Operación restringida: Para originar una operación y percibir la comisión correspondiente, la capacidad de broker originador está reservada al titular comercial (Owner) o a miembros con capacidad de broker habilitada en tu organización.",
      };
    }
    return {
      allowed: true,
      brokerId: callerUser.id,
    };
  }

  // Case B: The caller is capturing/collaborating on behalf of another accredited broker in the organization
  if (tenantId) {
    const targetMembership = await targetStorage.getUserTenantMembership(requestedBrokerId, tenantId);
    if (!targetMembership || !targetMembership.isActive) {
      return {
        allowed: false,
        message: "El broker asignado no pertenece como miembro activo a esta organización.",
      };
    }
    const targetCanOriginate = targetMembership.role === "owner" || (targetMembership as any).canOriginate === true;
    if (!targetCanOriginate) {
      return {
        allowed: false,
        message: "El usuario seleccionado no está habilitado como broker originador en esta organización.",
      };
    }
    return {
      allowed: true,
      brokerId: requestedBrokerId,
    };
  }

  return { allowed: false, message: "No se pudo verificar la organización del asesor asignado." };
}

/**
 * Backward compatibility wrapper for Bloque 3 checks
 */
export async function checkTransactionalCreationAllowed(
  userId: string,
  targetStorage: IStorage = storage
): Promise<{ allowed: boolean; message?: string }> {
  const user = await targetStorage.getUser(userId);
  if (!user) {
    return { allowed: false, message: "Usuario no encontrado" };
  }
  const memberships = await targetStorage.getTenantMembersByUser(userId);
  const activeMembership = memberships.find((m) => m.isActive);
  return validateCommercialOrigination(
    {
      callerUser: user,
      callerMembership: activeMembership,
      tenantId: activeMembership?.tenantId,
    },
    targetStorage
  );
}

export interface EffectiveBrokerFormalizationParams {
  callerUser: any;
  effectiveBrokerId: string;
}

/**
 * Validates that the effective broker under whose name the operation is originated
 * has completed the mandatory active formalization documents (Convenio, Reglas de Red, Reglas Master).
 *
 * - Administrators originating their own operations are exempt.
 * - Delegated origination (admin or collaborator on behalf of a broker) strictly verifies
 *   the effective broker's formalization status.
 */
export async function validateEffectiveBrokerFormalization(
  params: EffectiveBrokerFormalizationParams,
  targetStorage: IStorage = storage
): Promise<{
  allowed: boolean;
  code?: string;
  statusCode?: number;
  message?: string;
  effectiveBroker?: any;
}> {
  const { callerUser, effectiveBrokerId } = params;

  if (!effectiveBrokerId) {
    return {
      allowed: false,
      statusCode: 400,
      message: "Broker originador no especificado",
    };
  }

  // If caller is originating in their own name
  let effectiveBroker = callerUser;
  if (!effectiveBroker || effectiveBroker.id !== effectiveBrokerId) {
    effectiveBroker = await targetStorage.getUser(effectiveBrokerId);
  }

  if (!effectiveBroker) {
    return {
      allowed: false,
      statusCode: 404,
      message: "Broker originador no encontrado",
    };
  }

  // Administrators or roles not subject to formalization (e.g. platform admin originating self)
  if (!isRoleSubjectToFormalization(effectiveBroker.role)) {
    return {
      allowed: true,
      effectiveBroker,
    };
  }

  // For brokers or master_brokers, verify formalization in storage
  const formalization = await targetStorage.isUserFormalized(effectiveBroker.id, effectiveBroker.role);
  if (!formalization.isFormalized) {
    const isSelf = callerUser && callerUser.id === effectiveBroker.id;
    const message = isSelf
      ? "Para registrar clientes y generar comisiones deberás formalizar tu Convenio de Colaboración."
      : `El broker originador (${effectiveBroker.firstName || ""} ${effectiveBroker.lastName || ""})`.trim() +
        " debe formalizar sus convenios y reglas vigentes antes de que se puedan originar operaciones en su nombre.";

    return {
      allowed: false,
      code: "FORMALIZATION_REQUIRED",
      statusCode: 403,
      message,
      effectiveBroker,
    };
  }

  const hasPendingCommercialTerms = await commercialTermsService.hasPendingCommercialAcceptance(
    effectiveBroker.id,
    targetStorage
  );
  if (hasPendingCommercialTerms) {
    const isSelf = callerUser && callerUser.id === effectiveBroker.id;
    const message = isSelf
      ? "Debes aceptar las condiciones comerciales vigentes antes de generar nuevas operaciones."
      : `El broker originador (${effectiveBroker.firstName || ""} ${effectiveBroker.lastName || ""})`.trim() +
        " debe aceptar las condiciones comerciales vigentes antes de que se puedan originar operaciones en su nombre.";

    return {
      allowed: false,
      code: "PENDING_COMMERCIAL_TERMS_ACCEPTANCE",
      statusCode: 403,
      message,
      effectiveBroker,
    };
  }

  return {
    allowed: true,
    effectiveBroker,
  };
}

/**
 * Centralized gate combining organizational origination checks and mandatory legal formalization.
 * Enforces zero-bypass origination across direct and delegated pathways.
 */
export async function validateCommercialOriginationAndFormalization(
  params: CommercialOriginationParams,
  targetStorage: IStorage = storage
): Promise<{
  allowed: boolean;
  code?: string;
  statusCode?: number;
  message?: string;
  brokerId?: string;
  effectiveBroker?: any;
}> {
  // 1. Validate organizational origination capabilities and resolve effective brokerId
  const originationCheck = await validateCommercialOrigination(params, targetStorage);
  if (!originationCheck.allowed) {
    return {
      allowed: false,
      statusCode: 403,
      message: originationCheck.message,
    };
  }

  const effectiveBrokerId = originationCheck.brokerId!;

  // 2. Validate formalization compliance for the effective broker
  const formalizationCheck = await validateEffectiveBrokerFormalization(
    {
      callerUser: params.callerUser,
      effectiveBrokerId,
    },
    targetStorage
  );

  if (!formalizationCheck.allowed) {
    return {
      allowed: false,
      code: formalizationCheck.code,
      statusCode: formalizationCheck.statusCode || 403,
      message: formalizationCheck.message,
      brokerId: effectiveBrokerId,
      effectiveBroker: formalizationCheck.effectiveBroker,
    };
  }

  return {
    allowed: true,
    brokerId: effectiveBrokerId,
    effectiveBroker: formalizationCheck.effectiveBroker,
  };
}
