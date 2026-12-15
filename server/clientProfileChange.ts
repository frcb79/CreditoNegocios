import { pool } from "./db";
import { prospectHash } from "./prospectAutoMatching";
import { clientProfileChangeSchema, crossesLegalPerson } from "../shared/clientProfileChange";
export class ClientProfileChangeError extends Error {
 constructor(public status:number, message:string){super(message);}
}
// Fields whose meaning or verification depends on the tax/commercial profile.
// Archive all removed values before resetting; preserve identity, contact,
// ownership, credit history, legal evidence and underlying documents.
export const PROFILE_RESET_COLUMNS=[
 "profiling_data","ingreso_mensual_promedio","egreso_mensual_promedio","ingreso_anual",
 "ingreso_mensual_promedio_comprobables","ingreso_mensual_promedio_no_comprobables",
 "gastos_fijos_mensuales_promedio","ingreso_mensual_promedio_comprobables_sin_sat",
 "ingreso_mensual_promedio_no_comprobables_sin_sat","gastos_fijos_mensuales_promedio_sin_sat",
 "ingresos_familiares","capacidad_pago","participacion_ventas_gobierno","ventas_terminal_bancaria",
 "buro_empresa","buro_accionista_principal","buro_persona_fisica","buro_persona_fisica_sin_sat",
 "atrasos_deudas","atrasos_detalles","atrasos_deudas_buro","atrasos_deudas_buro_detalles",
 "atrasos_deudas_buro_sin_sat","atrasos_deudas_buro_detalles_sin_sat",
 "garantia","garantia_detalles","garantias","guarantees","cuenta_con_garantia_fisica",
 "garantia_fisica_detalles","cuenta_con_garantia_sin_sat","garantia_sin_sat_detalles",
 "aval_obligado_solidario","tiene_aval_obligado_solidario_fisica","tiene_aval_obligado_solidario_sin_sat",
 "guarantors","years_in_business","tiempo_actividad","antiguedad_empleo","antiguedad_laboral","puesto",
 "estados_financieros","opinion_cumplimiento","opinion_detalles"
] as const;
export async function changeClientProfile(id:string, actorId:string, raw:unknown) {
 const parsed=clientProfileChangeSchema.safeParse(raw);
 if(!parsed.success)throw new ClientProfileChangeError(400,parsed.error.issues[0]?.message||"Perfil o motivo inválido.");
 const {expectedType,newType,reason,fiscalIdentity}=parsed.data;
 const changesEntity=crossesLegalPerson(expectedType,newType);
 const tx=await pool.connect();
 try{
  await tx.query("BEGIN");
  const actor=(await tx.query("SELECT role,status,is_active FROM public.users WHERE id=$1",[actorId])).rows[0];
  if(!actor||actor.role!=="super_admin"||actor.status!=="active"||actor.is_active===false)throw new ClientProfileChangeError(403,"Solo Super Admin activo puede cambiar el perfil.");
  const c=(await tx.query("SELECT * FROM public.clients WHERE id=$1 FOR UPDATE",[id])).rows[0];
  if(!c)throw new ClientProfileChangeError(404,"Cliente no encontrado.");
  if(c.type!==expectedType)throw new ClientProfileChangeError(409,"El perfil cambió. Recarga el expediente.");
  // Existing issued documents and snapshots must not be reinterpreted.
  const blockers=(await tx.query(`
   SELECT
    EXISTS(SELECT 1 FROM public.credits WHERE client_id=$1) AS credit,
    EXISTS(SELECT 1 FROM public.credit_submission_requests s
       WHERE s.client_id=$1 AND (s.status NOT IN ('pending_admin','draft') OR EXISTS(
          SELECT 1 FROM public.credit_submission_targets t WHERE t.request_id=s.id AND t.status<>'pending_admin'))) AS submitted,
    EXISTS(SELECT 1 FROM public.commercial_opportunities WHERE client_id=$1 AND (converted_credit_id IS NOT NULL OR status='disputed')) AS converted,
    EXISTS(SELECT 1 FROM public.credit_submission_requests WHERE client_id=$1) AS formal_request,
    EXISTS(SELECT 1 FROM public.credit_submission_requests s JOIN public.credit_submission_targets t ON t.request_id=s.id WHERE s.client_id=$1) AS existing_matching_targets,
    ($2::boolean AND (EXISTS(SELECT 1 FROM public.documents WHERE client_id=$1)
      OR EXISTS(SELECT 1 FROM public.client_credit_histories WHERE client_id=$1)
      OR EXISTS(SELECT 1 FROM public.commercial_opportunities WHERE client_id=$1 AND (initial_evidence_doc_url IS NOT NULL OR initial_evidence_validated_at IS NOT NULL)))) AS legal_identity_evidence
   `,[id,changesEntity])).rows[0];
  // Consent feature migrations are optional in older installations. Check each
  // existing ledger independently; never suppress SQL or permission errors.
  let consent=false;
  for(const table of ["client_consent_challenges","client_consent_evidences"] as const){
    const present=(await tx.query("SELECT to_regclass($1) IS NOT NULL AS present",["public."+table])).rows[0]?.present;
    if(present){
      const found=(await tx.query(`SELECT EXISTS(SELECT 1 FROM public.${table} WHERE client_id=$1) AS found`,[id])).rows[0]?.found;
      consent=consent||found;
    }
  }
  // Same-person tax classification corrections may invalidate preliminary
  // matching, but never reinterpret the identity of an existing submission.
  const preliminaries=(await tx.query("SELECT * FROM public.prospect_preapplications WHERE client_id=$1 ORDER BY id FOR UPDATE",[id])).rows;
  if(consent||Object.values(blockers).some(Boolean)||(changesEntity&&preliminaries.length>0))
    throw new ClientProfileChangeError(409,"Existen solicitudes formales, créditos, autorizaciones o evidencia de otra identidad que requieren revisión. No se modificó ningún dato.");
  // A previous evaluation remains immutable in the evaluation ledger and
  // its complete captured state is also archived with the profile change.
  const invalidated=preliminaries.map(row=>row.id);
  const identityColumns=["rfc","business_name","first_name","last_name","curp","legal_representative","nombre_comercial"] as const;
  if(changesEntity && fiscalIdentity?.rfc){
    // Serialize concurrent reclassifications using the same fiscal identifier.
    await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))",[fiscalIdentity.rfc]);
    const duplicate=await tx.query("SELECT 1 FROM public.clients WHERE id<>$1 AND upper(regexp_replace(coalesce(rfc,''),'[[:space:]]','','g'))=$2 LIMIT 1",[id,fiscalIdentity.rfc]);
    if(duplicate.rowCount)throw new ClientProfileChangeError(409,"El RFC ya pertenece a otro expediente. Revisa la identidad antes de continuar.");
  }
  const snapshot={...Object.fromEntries([...PROFILE_RESET_COLUMNS,...(changesEntity?identityColumns:[])].map(k=>[k,c[k]??null])),preliminaryEvaluations:preliminaries};
  await tx.query(`INSERT INTO public.client_profile_changes(client_id,previous_type,new_type,reason,changed_by,previous_profile)
       VALUES($1,$2,$3,$4,$5,$6::jsonb)`,[id,expectedType,newType,reason,actorId,JSON.stringify(snapshot)]);
  for(const row of preliminaries){
    const profile={type:newType,profileCorrectionRequired:true};
    await tx.query(`UPDATE public.prospect_preapplications SET profile_snapshot=$2::jsonb,input_hash=$3,
      status='awaiting_details',summary=NULL,details=NULL,catalog_hash=NULL,evaluated_at=NULL,updated_at=NOW() WHERE id=$1`,
      [row.id,JSON.stringify(profile),prospectHash({profile,financing:row.financing_data,previousHash:row.input_hash})]);
  }
  const sets=PROFILE_RESET_COLUMNS.map(k=>k+"=NULL").join(",");
  if(changesEntity&&fiscalIdentity){
    await tx.query(`UPDATE public.clients SET type=$2,updated_at=NOW(),${sets},rfc=$3,business_name=$4,first_name=$5,last_name=$6,curp=NULL,legal_representative=NULL,nombre_comercial=NULL WHERE id=$1`,[
      id,newType,fiscalIdentity.rfc||null,newType==="persona_moral"?fiscalIdentity.businessName:null,
      newType==="persona_moral"?null:fiscalIdentity.firstName,newType==="persona_moral"?null:fiscalIdentity.lastName
    ]);
  }else await tx.query(`UPDATE public.clients SET type=$2,updated_at=NOW(),${sets} WHERE id=$1`,[id,newType]);
  await tx.query(`INSERT INTO public.commercial_audit_logs(entity_type,entity_id,client_id,broker_id,performed_by,action,previous_state,new_state,metadata)
    VALUES('client',$1,$1,$2,$3,'client_profile_changed',$4,$5,$6::jsonb)`,[id,c.broker_id,actorId,expectedType,newType,JSON.stringify({reason,requiresProfileReview:true,fiscalIdentityCorrected:changesEntity,invalidatedPreapplications:invalidated})]);
  await tx.query("COMMIT");
  return {id,type:newType,requiresProfileReview:true,invalidatedPreapplications:invalidated.length};
 }catch(e){await tx.query("ROLLBACK").catch(()=>{});throw e;}finally{tx.release();}
}
