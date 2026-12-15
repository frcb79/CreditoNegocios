import { z } from "zod";
export const profileTypes=["persona_moral","fisica_empresarial","fisica","sin_sat"] as const;
export type ProfileType=typeof profileTypes[number];
export const crossesLegalPerson=(from:ProfileType,to:ProfileType)=>(from==="persona_moral")!==(to==="persona_moral");
const normalizeRfc=(s:string)=>s.trim().toUpperCase().replace(/\s+/g,"");
export const clientProfileChangeSchema=z.object({
 expectedType:z.enum(profileTypes),newType:z.enum(profileTypes),
 reason:z.string().trim().min(5).max(500),
 confirmed:z.literal(true),
 fiscalIdentity:z.object({
  rfc:z.string().max(20).transform(normalizeRfc),
  businessName:z.string().trim().max(250),
  firstName:z.string().trim().max(150),
  lastName:z.string().trim().max(150),
 }).strict().optional(),
}).strict().superRefine((v,ctx)=>{
 const issue=(message:string)=>ctx.addIssue({code:z.ZodIssueCode.custom,message});
 if(v.expectedType===v.newType)issue("Selecciona un perfil diferente.");
 if(!crossesLegalPerson(v.expectedType,v.newType)){
  if(v.fiscalIdentity)issue("La identidad fiscal solo se modifica en una corrección de tipo de persona.");
  return;
 }
 const f=v.fiscalIdentity;
 if(!f){issue("Confirma los datos de identidad fiscal.");return;}
 const company=v.newType==="persona_moral";
 const rfcPattern=company?/^[A-ZÑ&]{3}\d{6}[A-Z0-9]{3}$/:/^[A-ZÑ&]{4}\d{6}[A-Z0-9]{3}$/;
 if(f.rfc?(!rfcPattern.test(f.rfc)||["XAXX010101000","XEXX010101000"].includes(f.rfc)):v.newType!=="sin_sat")issue("Captura un RFC válido para el nuevo perfil.");
 if(company?!f.businessName:!f.firstName||!f.lastName)issue(company?"Captura la razón social.":"Captura el nombre y apellidos.");
});
