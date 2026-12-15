import { pool } from "./db";
import { z } from "zod";
export const clientProfileChangeSchema=z.object({
 expectedType:z.enum(["persona_moral","fisica_empresarial","fisica","sin_sat"]),
 newType:z.enum(["persona_moral","fisica_empresarial","fisica","sin_sat"]),
 reason:z.string().trim().min(5).max(500)
}).strict().refine(v=>v.expectedType!==v.newType,{message:"Selecciona un perfil diferente."});
export function sameLegalPersonType(from:string,to:string){
 return from!=="persona_moral"&&to!=="persona_moral";
}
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
 if(!parsed.success)throw new ClientProfileChangeError(400,"Perfil o motivo inválido.");
 const {expectedType,newType,reason}=parsed.data;
 if(!sameLegalPersonType(expectedType,newType))throw new ClientProfileChangeError(409,"Cambiar entre persona física y moral requiere revisión de identidad legal. No se puede convertir automáticamente a otra entidad.");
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
    EXISTS(SELECT 1 FROM public.client_consent_challenges WHERE client_id=$1) OR
    EXISTS(SELECT 1 FROM public.client_consent_evidences WHERE client_id=$1) AS consent,
    EXISTS(SELECT 1 FROM public.prospect_preapplications WHERE client_id=$1) AS preapplication
   `,[id])).rows[0];
  if(Object.values(blockers).some(Boolean))throw new ClientProfileChangeError(409,"El cliente tiene una operación, autorización o evaluación previa que requiere revisión antes de cambiar el perfil. No se modificó ningún dato.");
  const snapshot=Object.fromEntries(PROFILE_RESET_COLUMNS.map(k=>[k,c[k]??null]));
  await tx.query(`INSERT INTO public.client_profile_changes(client_id,previous_type,new_type,reason,changed_by,previous_profile)
       VALUES($1,$2,$3,$4,$5,$6::jsonb)`,[id,expectedType,newType,reason,actorId,JSON.stringify(snapshot)]);
  const sets=PROFILE_RESET_COLUMNS.map(k=>k+"=NULL").join(",");
  await tx.query(`UPDATE public.clients SET type=$2,updated_at=NOW(),${sets} WHERE id=$1`,[id,newType]);
  await tx.query(`INSERT INTO public.commercial_audit_logs(entity_type,entity_id,client_id,broker_id,performed_by,action,previous_state,new_state,metadata)
    VALUES('client',$1,$1,$2,$3,'client_profile_changed',$4,$5,$6::jsonb)`,[id,c.broker_id,actorId,expectedType,newType,JSON.stringify({reason,requiresProfileReview:true})]);
  await tx.query("COMMIT");
  return {id,type:newType,requiresProfileReview:true};
 }catch(e){await tx.query("ROLLBACK").catch(()=>{});throw e;}finally{tx.release();}
}
