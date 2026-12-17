import { z } from "zod";
import { updatedInsertClientSchema } from "./schema";
import { ANNUAL_INCOME_OPTIONS } from "./annualIncome";
export const clientProfileBaseSchema = updatedInsertClientSchema.extend({
  brokerId: updatedInsertClientSchema.shape.brokerId.optional(),
  rfc: updatedInsertClientSchema.shape.rfc.optional(), // RFC opcional para SIN SAT
});

export const validateClientProfile = (data: any, ctx: z.RefinementCtx) => {
  // Validaciones SOLO condicionales - permitir crear clientes con datos parciales

  // Validación condicional: si seleccionas "si" en atrasos, debes dar detalles
  if (data.atrasosDeudas === "si" && !data.atrasosDetalles) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Detalles de atrasos son requeridos cuando se selecciona 'SI'",
      path: ["atrasosDetalles"],
    });
  }

  // Validación condicional: si seleccionas "no" en SAT CIEC, debes indicar si tienes estados financieros
  if (data.satCiec === "no" && !data.estadosFinancieros) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Información sobre estados financieros es requerida cuando no acepta SAT CIEC",
      path: ["estadosFinancieros"],
    });
  }

  // Validación condicional: si seleccionas "negativa" en opinión, debes dar detalles
  if (data.opinionCumplimiento === "negativa" && !data.opinionDetalles) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Detalles de opinión negativa son requeridos",
      path: ["opinionDetalles"],
    });
  }

  // A yes/no answer is sufficient. Keep any supplied detail; missing details never block intake.
  // Perfilamiento incremental: solo exigir detalles cuando se declara una condición.
  // No bloquear la actualización por datos demográficos o financieros aún desconocidos.
  if (data.type === "fisica") {
    if (data.atrasosDeudasBuro === "si" && !data.atrasosDeudasBuroDetalles) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["atrasosDeudasBuroDetalles"], message: "Describe los atrasos señalados" });
    }
    if ((data.cuentaConGarantiaFisica === "prendaria" || data.cuentaConGarantiaFisica === "hipotecaria") &&
        (!data.garantiaFisicaDetalles || Object.keys(data.garantiaFisicaDetalles).length === 0)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["garantiaFisicaDetalles"], message: "Describe la garantía seleccionada" });
    }
  }
};


/** Minimum declared data, not verified identity or credit approval. No files required. */
export function validateMinimumClientIntake(data:any,ctx:z.RefinementCtx) {
 const add=(key:string,label:string)=>ctx.addIssue({code:z.ZodIssueCode.custom,path:[key],message:label});
 const filled=(x:any)=>typeof x==="string"&&x.trim().length>0;
 const requireText=(key:string,label:string)=>{if(!filled(data[key]))add(key,label+" es obligatorio");};
 const answer=(key:string,label:string)=>{if(!["si","no"].includes(data[key]))add(key,"Selecciona Sí o No: "+label);};
 const pm=data.type==="persona_moral",pfae=data.type==="fisica_empresarial",noSat=data.type==="sin_sat",pf=data.type==="fisica";
 if(!pm&&!pfae&&!noSat&&!pf){add("type","Selecciona un perfil válido");return;}
 const rfc=(x:any,moral:boolean)=>typeof x==="string"&&(moral?/^[A-ZÑ&]{3}\d{6}[A-Z0-9]{3}$/:/^[A-ZÑ&]{4}\d{6}[A-Z0-9]{3}$/).test(x.trim().toUpperCase());
 const curp=(x:any)=>typeof x==="string"&&/^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/.test(x.trim().toUpperCase());
 const postal=(x:any)=>typeof x==="string"&&/^\d{5}$/.test(x.trim());
 if(pm)requireText("businessName","Razón social");
 if(!pm){requireText("firstName","Nombre");requireText("lastName","Apellidos");}
 if(!noSat&&!rfc(data.rfc,pm))add("rfc","Captura el RFC con homoclave");
 if(!pm&&!curp(data.curp))add("curp","Captura la CURP de 18 caracteres");
 if(!data.email||!z.string().email().safeParse(data.email.trim()).success)add("email","Captura un correo válido");
 if(!/^\d{10,15}$/.test(String(data.phone||"").replace(/\D/g,"")))add("phone","Captura un teléfono de 10 a 15 dígitos");
 if(!pf){requireText("industry","Giro o actividad");if(!Number.isInteger(data.yearsInBusiness)||data.yearsInBusiness<0||data.yearsInBusiness>150)add("yearsInBusiness","Indica los años de actividad");}
 requireText("street","Calle");requireText("number","Número exterior (o S/N)");
 if(!postal(data.postalCode))add("postalCode","Captura un código postal de 5 dígitos");
 if(pfae&&data.esMismaDireccionNegocio!=="si"){
   requireText("calleNegocio","Calle del negocio");requireText("numeroNegocio","Número exterior del negocio");
   if(!postal(data.codigoPostalNegocio))add("codigoPostalNegocio","Captura el código postal operativo");
 }
 if(pm){
   const rep=data.legalRepresentative||{}, shareholder=data.profilingData?.intakeShareholder||{};
   if(!filled(rep.name)||!rfc(rep.rfc,false)||!curp(rep.curp)||!filled(rep.street)||!filled(rep.number)||!postal(rep.postalCode))
     add("legalRepresentative","Completa nombre, RFC, CURP y domicilio personal del representante legal");
   if(!filled(shareholder.name)||!rfc(shareholder.rfc,false)||!curp(shareholder.curp)||!filled(String(shareholder.percentage??""))||!Number.isFinite(Number(shareholder.percentage))||Number(shareholder.percentage)<=0||Number(shareholder.percentage)>100)
     add("profilingData","Completa nombre, RFC, CURP y porcentaje del accionista principal");
 }
 const income=pm?data.ingresoMensualPromedio:noSat?data.ingresoMensualPromedioComprobablesSinSat:data.ingresoMensualPromedioComprobables;
 const amount=Number(String(income??"").replace(/[$,\s]/g,""));
 const annual=ANNUAL_INCOME_OPTIONS[data.type as keyof typeof ANNUAL_INCOME_OPTIONS]?.some(x=>x.value!=="no-disponible"&&x.value===data.ingresoAnual);
 if(!(Number.isFinite(amount)&&amount>0)&&!annual)add(pm?"ingresoMensualPromedio":noSat?"ingresoMensualPromedioComprobablesSinSat":"ingresoMensualPromedioComprobables","Indica la facturación o ingresos mensuales, o su rango anual");
 answer("creditosVigentes","créditos vigentes");
 const bureau=pm?"buroEmpresa":noSat?"buroPersonaFisicaSinSat":"buroPersonaFisica";
 requireText(bureau,"Situación en Buró");
 if(pm)requireText("buroAccionistaPrincipal","Buró del accionista principal");
 answer(pm?"atrasosDeudas":noSat?"atrasosDeudasBuroSinSat":"atrasosDeudasBuro","antecedentes de atrasos");
 const g=pf?"cuentaConGarantiaFisica":noSat?"cuentaConGarantiaSinSat":"garantia";
 requireText(g,"Disponibilidad de garantía");
 if(data[g]&&data[g]!=="sin-garantia"&&data[g]!=="no-disponible"){
   const detail=data[pf?"garantiaFisicaDetalles":noSat?"garantiaSinSatDetalles":"garantiaDetalles"]||{};
   if(!filled(detail.tipo)&&!filled(detail.tipoInmueble)&&!["hipotecaria","prendaria","otros"].includes(data[g]))add(g,"Indica el tipo de garantía");
 }
 answer(pf?"tieneAvalObligadoSolidarioFisica":noSat?"tieneAvalObligadoSolidarioSinSat":"avalObligadoSolidario","aval u obligado solidario");
 if(pm||pfae){
   requireText("participacionVentasGobierno","Ventas a gobierno");
   requireText("ventasTerminalBancaria","Ventas con terminal");
   answer("satCiec","disponibilidad para conectar SAT");
   answer("estadosFinancieros","disponibilidad de estados financieros");
   requireText("opinionCumplimiento","Opinión de cumplimiento");
 }
}
export const newClientIntakeSchema=clientProfileBaseSchema.superRefine(validateMinimumClientIntake);

export const clientProfileFormSchema = clientProfileBaseSchema.superRefine(validateClientProfile);
export const publicClientProfileSchema = clientProfileBaseSchema.omit({
  brokerId: true, tenantId: true, createdBy: true, isActive: true, originOpportunity: true,
}).extend({ type: z.enum(["persona_moral", "fisica_empresarial", "fisica", "sin_sat"]) })
.strict().superRefine((data, ctx) => {
  // Public prequalification is NOT the internal full-client dossier. For a YES
  // answer, the advisor collects credit/guarantee/tax evidence later; don't
  // force those internal detail rules on the anonymous prospect.

  if (JSON.stringify(data).length > 60000) ctx.addIssue({ code: "custom", message: "El perfil excede el tamaño permitido" });
  if (data.type === "persona_moral" && !data.businessName?.trim()) ctx.addIssue({ code: "custom", path: ["businessName"], message: "Indica la razón social" });
  if (data.type !== "persona_moral" && !data.firstName?.trim()) ctx.addIssue({ code: "custom", path: ["firstName"], message: "Indica tu nombre" });
  const digits = data.phone?.replace(/\D/g, "") || "";
  if (digits.length < 10 || digits.length > 15) ctx.addIssue({ code: "custom", path: ["phone"], message: "Indica un teléfono de 10 a 15 dígitos" });
  if (data.email && !z.string().email().safeParse(data.email).success) ctx.addIssue({ code: "custom", path: ["email"], message: "Indica un correo válido" });
});
export const publicMinimumClientIntakeSchema=publicClientProfileSchema.superRefine(validateMinimumClientIntake);
export type PublicClientProfile = z.infer<typeof publicClientProfileSchema>;
export function profileForPublicSubmission(data: Record<string, unknown>) {
  const { brokerId, tenantId, createdBy, isActive, originOpportunity, id, createdAt, updatedAt, ...profile } = data;
  return profile;
}
