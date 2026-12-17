import { useState, type FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Link } from "wouter";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, ShieldCheck, Landmark } from "lucide-react";
import { publicMinimumClientIntakeSchema } from "@shared/clientProfileValidation";
import { buildQuickProspectProfile, type QuickProspectInput, type QuickFinancialInput } from "@shared/prospectQuickProfile";

const YES_NO = [{value:"si",label:"Sí"},{value:"no",label:"No"}];
const BUREAU = [
  {value:"alto-694-760",label:"Alto (694–760)"},
  {value:"bueno-592-693",label:"Bueno (592–693)"},
  {value:"medio-524-591",label:"Medio (524–591)"},
  {value:"bajo-490-523",label:"Bajo (490–523)"},
  {value:"malo-456-489",label:"Malo (456–489)"},{value:"no-disponible",label:"No lo conozco"},
];
const COMPANY_BUREAU = [
  {value:"alto-310-400",label:"Alto (310–400)"},
  {value:"bueno-250-309",label:"Bueno (250–309)"},
  {value:"medio-230-249",label:"Medio (230–249)"},
  {value:"bajo-220-229",label:"Bajo (220–229)"},
  {value:"malo-100-219",label:"Malo (100–219)"},{value:"no-disponible",label:"No lo conozco"},
];
const GUARANTEES = [
  {value:"sin-garantia",label:"Sin garantía"},
  {value:"prendaria",label:"Prendaria (vehículos, maquinaria)"},
  {value:"hipotecaria",label:"Hipotecaria / inmueble"},
  {value:"otros",label:"Otra"},
];
const GUARANTEE_ASSETS = [
  {value:"vehiculos",label:"Vehículos"},
  {value:"maquinaria",label:"Maquinaria / equipo"},
  {value:"inmueble",label:"Inmueble"},
  {value:"otros",label:"Otro bien"},
];

export default function PublicProspectQuickForm({ initialProfile, onPublicSubmit, consentAccepted=true, onConsentChange }: {
  initialProfile?: Record<string, unknown>;
  onPublicSubmit: (profile: Record<string, unknown>) => Promise<void>;
  consentAccepted?: boolean;
  onConsentChange?: (accepted:boolean)=>void;
}) {
  const initial = (field:string) => typeof initialProfile?.[field] === "string" ? String(initialProfile[field]) : "";
  const [type,setType] = useState<QuickProspectInput["type"]>(
    (["persona_moral","fisica_empresarial","fisica","sin_sat"].includes(initial("type")) ?
      initial("type") : "fisica") as QuickProspectInput["type"]);
  const [firstName,setFirstName] = useState(initial("firstName"));
  const [lastName,setLastName] = useState(initial("lastName"));
  const [businessName,setBusinessName] = useState(initial("businessName"));
  const [phone,setPhone] = useState(initial("phone"));
  const [email,setEmail] = useState(initial("email"));
  const [identity,setIdentity]=useState<Record<string,string>>(()=>Object.fromEntries(["rfc","curp","industry","street","number","interior","postalCode","esMismaDireccionNegocio","calleNegocio","numeroNegocio","interiorNegocio","codigoPostalNegocio"].map(k=>[k,initial(k)])));
  const [repDetails,setRepDetails]=useState<Record<string,string>>(()=>({...((initialProfile?.legalRepresentative as any)||{})}));
  const [shareholder,setShareholder]=useState<Record<string,string>>(()=>({...((initialProfile?.profilingData as any)?.intakeShareholder||{})}));
  const [sameShareholder,setSameShareholder]=useState(false);
  const [incomePeriod,setIncomePeriod]=useState<"monthly"|"annual">("monthly");
  const [monthlyIncome,setMonthlyIncome] = useState(initial("ingresoMensualPromedio") ||
    initial("ingresoMensualPromedioComprobables") || initial("ingresoMensualPromedioComprobablesSinSat"));
  const [yearsInBusiness,setYearsInBusiness] = useState(initialProfile?.yearsInBusiness != null ?
    String(initialProfile.yearsInBusiness) : "");
  const [financial,setFinancial] = useState<QuickFinancialInput>(()=>({
    hasArrears: initial("atrasosDeudas") || initial("atrasosDeudasBuro") ||
      initial("atrasosDeudasBuroSinSat"),
    creditBureau: initial("buroPersonaFisica"),
    creditBureauCompany: initial("buroEmpresa"),
    creditBureauShareholder: initial("buroAccionistaPrincipal"),
    guarantor: initial("avalObligadoSolidario") || initial("tieneAvalObligadoSolidarioFisica") ||
      initial("tieneAvalObligadoSolidarioSinSat"),
    existingCredits: initial("creditosVigentes"),
    governmentSales:initial("participacionVentasGobierno"),terminalSales:initial("ventasTerminalBancaria"),satConnection:initial("satCiec"),financialStatements:initial("estadosFinancieros"),complianceOpinion:initial("opinionCumplimiento"),opinionDetails:initial("opinionDetalles"),hasBureauHistory:initial("buroPersonaFisicaSinSat"),monthlyOutgoings:initial("egresoMensualPromedio"),arrearsDetails:initial("atrasosDetalles")||initial("atrasosDeudasBuroDetalles")||initial("atrasosDeudasBuroDetallesSinSat"),
    hasGuarantee:(initial("garantia")||initial("cuentaConGarantiaFisica")||initial("cuentaConGarantiaSinSat"))?(initial("garantia")||initial("cuentaConGarantiaFisica")||initial("cuentaConGarantiaSinSat"))==="sin-garantia"?"no":"si":undefined,
    guaranteeAsset:((initialProfile?.garantiaDetalles||initialProfile?.garantiaFisicaDetalles||initialProfile?.garantiaSinSatDetalles) as any)?.tipo,
  }));
  const [error,setError] = useState("");
  const [loading,setLoading] = useState(false);
  const business = type !== "fisica";
  const company = type === "persona_moral", pfae = type === "fisica_empresarial", noSat = type === "sin_sat";
  const set = (key: keyof QuickFinancialInput, value: string) =>
    setFinancial(prev=>({...prev,[key]:value}));

  function pick(key: keyof QuickFinancialInput, label: string, options: {value:string;label:string}[]) {
    return <div className="space-y-2" key={key}>
      <Label>{label.replace(/ \*$/,"")} *</Label>
      <Select value={String(financial[key] || "")} onValueChange={value=>set(key,value)}>
        <SelectTrigger data-testid={"public-profile-"+key}><SelectValue placeholder="Seleccionar" /></SelectTrigger>
        <SelectContent>{options.map(option=><SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
      </Select>
    </div>;
  }
  function typed(key: keyof QuickFinancialInput, label:string, placeholder="") {
    return <div className="space-y-2" key={key}>
      <Label htmlFor={"public-profile-input-"+key}>{label}</Label>
      <Input id={"public-profile-input-"+key} value={String(financial[key] || "")} onChange={e=>set(key,e.target.value)}
        placeholder={placeholder} maxLength={300} data-testid={"public-profile-"+key} />
    </div>;
  }
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (loading) return;
    if (!email.trim()) {setError("Es necesario indicar un correo electrónico válido.");return;}
    if (!financial.hasArrears) {setError("Confirma si has tenido atrasos, deudas vencidas o quitas en Buró.");return;}
    if (!consentAccepted) {setError("Acepta el Aviso de Privacidad para enviar tu evaluación.");return;}
    try {
      const profile = buildQuickProspectProfile({
        ...identity, incomePeriod, legalRepresentative:repDetails,shareholder:sameShareholder?{...shareholder,name:repDetails.name,rfc:repDetails.rfc,curp:repDetails.curp}:shareholder,
        type,firstName,lastName,businessName,phone,email,monthlyIncome,
        yearsInBusiness:business?yearsInBusiness:"",
        financial,
      });
      const checked=publicMinimumClientIntakeSchema.safeParse(profile);if(!checked.success)throw new Error(checked.error.issues[0]?.message||"Completa el perfil");
      setLoading(true);
      await onPublicSubmit(checked.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No fue posible enviar tus datos. Intenta de nuevo.");
    } finally { setLoading(false); }
  }
  return <Card className="border-blue-100 w-full shadow-sm rounded-2xl overflow-hidden" data-testid="public-prospect-quick-form">
    <CardHeader className="border-b bg-gradient-to-r from-blue-50 to-white py-6 px-5 sm:px-7">
      <CardTitle className="text-2xl text-blue-950">Completa tu información y perfil financiero</CardTitle>
      <p className="text-sm text-slate-600">Completa los datos marcados y el perfil financiero para realizar tu evaluación preliminar. No es necesario adjuntar documentos.</p>
    </CardHeader>
    <CardContent className="pt-6 px-5 sm:px-7">
      <form onSubmit={event=>void submit(event)} className="space-y-7">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Tipo de cliente *</Label>
            <Select value={type} onValueChange={v=>{setType(v as QuickProspectInput["type"]);setFinancial({});}}>
              <SelectTrigger data-testid="quick-profile-type"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="persona_moral">Empresa (persona moral)</SelectItem>
                <SelectItem value="fisica_empresarial">Persona física con actividad empresarial</SelectItem>
                <SelectItem value="fisica">Persona física</SelectItem>
                <SelectItem value="sin_sat">Negocio sin SAT / por regularizar</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {company && <div className="space-y-2">
            <Label htmlFor="quick-business">Razón social *</Label>
            <Input id="quick-business" value={businessName} onChange={e=>setBusinessName(e.target.value)}
              maxLength={150} required data-testid="input-business-name" />
          </div>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2"><Label htmlFor="quick-first">{company?"Nombre de contacto *":"Nombre(s) *"}</Label>
              <Input id="quick-first" value={firstName} onChange={e=>setFirstName(e.target.value)}
                autoComplete="given-name" maxLength={100} required data-testid="input-first-name" /></div>
            <div className="space-y-2"><Label htmlFor="quick-last">Apellidos *</Label>
              <Input id="quick-last" value={lastName} onChange={e=>setLastName(e.target.value)}
                autoComplete="family-name" maxLength={150} required data-testid="input-last-name" /></div>
            <div className="space-y-2"><Label htmlFor="quick-phone">WhatsApp / teléfono *</Label>
              <Input id="quick-phone" value={phone} onChange={e=>setPhone(e.target.value)}
                autoComplete="tel" inputMode="tel" maxLength={25} required data-testid="input-phone" /></div>
            <div className="space-y-2"><Label htmlFor="quick-email">Correo electrónico *</Label>
              <Input id="quick-email" type="email" value={email} onChange={e=>setEmail(e.target.value)}
                autoComplete="email" maxLength={200} required data-testid="input-email" /></div>
            <div className="space-y-2">
              <Label htmlFor="quick-income">{company||pfae?"Facturación promedio *":"Ingresos promedio *"}</Label><Select value={incomePeriod} onValueChange={v=>{setIncomePeriod(v as any);setMonthlyIncome("");}}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="monthly">Mensual (MXN)</SelectItem><SelectItem value="annual">Anual (MXN)</SelectItem></SelectContent></Select>
              <Input id="quick-income" inputMode="decimal" type="number" min={1} max={1000000000000}
                step="0.01" value={monthlyIncome} onChange={e=>setMonthlyIncome(e.target.value)}
                placeholder="Ej. 150000" required data-testid="quick-monthly-income" />
              <p className="text-xs text-slate-600">Importe declarado. Calculamos el equivalente mensual y el rango anual automáticamente.</p>
            </div>
            {business && <div className="space-y-2">
              <Label htmlFor="quick-years">Años operando el negocio *</Label>
              <Input id="quick-years" type="number" inputMode="numeric" min={0} max={150} step={1}
                value={yearsInBusiness} onChange={e=>setYearsInBusiness(e.target.value)}
                placeholder="Ej. 3" required data-testid="quick-years-in-business" />
            </div>}
            {company && <div className="space-y-2">
              <Label htmlFor="monthly-outgoings">Egresos mensuales promedio (MXN)</Label>
              <Input id="monthly-outgoings" type="number" min={0} step="0.01" inputMode="decimal"
                value={financial.monthlyOutgoings || ""} onChange={e=>set("monthlyOutgoings",e.target.value)}
                placeholder="Estimado, si lo conoces" />
            </div>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[...(!noSat?[["rfc","RFC *"]]:[]),...(!company&&!noSat?[["curp","CURP *"]]:[]),...(business?[["industry","Giro o actividad *"]]:[])].map(([k,label])=><label key={k} className="text-sm space-y-1">{label}<Input value={identity[k]||""} required onChange={e=>setIdentity(p=>({...p,[k]:e.target.value}))}/></label>)}</div>
          <h3 className="text-sm font-semibold">{company?"Domicilio operativo":"Domicilio personal"}</h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[["street","Calle *"],["number","Número exterior *"],["interior","Interior (opcional)"],["postalCode","Código postal *"]].map(([k,label])=><label key={k} className="text-sm space-y-1">{label}<Input required={k!=="interior"} value={identity[k]||""} onChange={e=>setIdentity(p=>({...p,[k]:e.target.value}))}/></label>)}</div>
          {pfae&&<><label className="flex gap-2 text-sm"><input type="checkbox" checked={identity.esMismaDireccionNegocio==="si"} onChange={e=>setIdentity(p=>({...p,esMismaDireccionNegocio:e.target.checked?"si":"no"}))}/>Domicilio operativo igual al personal</label>{identity.esMismaDireccionNegocio!=="si"&&<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[["calleNegocio","Calle del negocio *"],["numeroNegocio","Número exterior *"],["interiorNegocio","Interior (opcional)"],["codigoPostalNegocio","Código postal operativo *"]].map(([k,label])=><label key={k} className="text-sm">{label}<Input required={k!=="interiorNegocio"} value={identity[k]||""} onChange={e=>setIdentity(p=>({...p,[k]:e.target.value}))}/></label>)}</div>}</>}
          {company&&<><h3 className="text-sm font-semibold">Representante legal</h3><p className="text-xs text-slate-600">Proporciona únicamente datos de las personas cuya información estás autorizado a compartir para esta evaluación.</p><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[["name","Nombre completo *"],["rfc","RFC *"],["curp","CURP *"],["street","Calle del domicilio personal *"],["number","Número exterior *"],["interior","Interior (opcional)"],["postalCode","Código postal *"]].map(([k,label])=><label key={k} className="text-sm">{label}<Input required={k!=="interior"} value={repDetails[k]||""} onChange={e=>setRepDetails(p=>({...p,[k]:e.target.value}))}/></label>)}</div><h3 className="text-sm font-semibold">Accionista principal</h3><label className="flex gap-2 text-sm"><input type="checkbox" checked={sameShareholder} onChange={e=>setSameShareholder(e.target.checked)}/>Es el representante legal</label><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[...(!sameShareholder?[["name","Nombre completo *"],["rfc","RFC *"],["curp","CURP *"]]:[]),["percentage","Participación accionaria (%) *"]].map(([k,label])=><label key={k} className="text-sm">{label}<Input required value={shareholder[k]||""} onChange={e=>setShareholder(p=>({...p,[k]:e.target.value}))}/></label>)}</div></>}
        </div>

        <section className="space-y-5 rounded-xl border border-blue-100 bg-blue-50/20 p-4 sm:p-6" aria-label="Información financiera y perfilamiento" data-testid="public-profile-financial">
          <div className="flex items-start gap-3"><Landmark className="h-6 w-6 text-blue-800 shrink-0" />
            <div><h3 className="text-lg font-bold text-slate-950">Perfilamiento para encontrar alternativas</h3>
              <p className="text-sm text-slate-600">Estos criterios ayudan a identificar productos compatibles. Selecciona las respuestas correspondientes. No se consultará Buró ni SAT en esta etapa.</p></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(type==="fisica" || pfae) && pick("creditBureau","Calificación aproximada en Buró (si la conoces)",BUREAU)}
            {noSat && pick("hasBureauHistory","¿Cuenta con historial en Buró?",YES_NO)}
            {noSat && financial.hasBureauHistory==="si" && pick("creditBureauShareholder","Calificación aproximada en Buró",BUREAU)}
            {company && pick("creditBureauCompany","Buró de crédito de la empresa",COMPANY_BUREAU)}
            {company && pick("creditBureauShareholder","Buró del accionista principal",BUREAU)}
            {pick("hasArrears","¿Has tenido atrasos, deudas vencidas o quitas en Buró? *",YES_NO)}
            {financial.hasArrears==="si" && typed("arrearsDetails","Describe brevemente los atrasos","Ej. Crédito con atraso, fecha aproximada")}
            {pick("hasGuarantee","¿Cuentas con garantía para respaldar el crédito?",YES_NO)}
            {financial.hasGuarantee==="si" && pick("guaranteeAsset","Tipo de bien en garantía",GUARANTEE_ASSETS)}
            {pick("guarantor","¿Cuentas con aval u obligado solidario?",YES_NO)}
            {(company||pfae) && <>
              {pick("governmentSales","Participación de ventas con gobierno",[
                {value:"0",label:"0%"},{value:"0-10",label:"0 a 10%"},{value:"menor-10",label:"Menor a 10%"},
                {value:"11-20",label:"11 a 20%"},{value:"21-40",label:"21 a 40%"},{value:"arriba-40",label:"Más de 40%"}].filter(o=>company?o.value!=="0-10":o.value!=="menor-10"))}
              {pick("terminalSales","Ventas mensuales con terminal bancaria",company?[
                {value:"no",label:"No"},{value:"hasta-50000",label:"Hasta $50,000"},
                {value:"50000-150000",label:"$50,000 a $150,000"},{value:"mayores-150000",label:"Más de $150,000"}]:[
                {value:"no",label:"No"},{value:"hasta-15000",label:"Hasta $15,000"},
                {value:"15000-30000",label:"$15,000 a $30,000"},
                {value:"30000-50000",label:"$30,000 a $50,000"},
                {value:"50000-100000",label:"$50,000 a $100,000"},
                {value:"mayores-100000",label:"Más de $100,000"}])}
              {pick("satConnection","¿Estás abierto a conectar información del SAT mediante CIEC?",YES_NO)}
              {pick("financialStatements","¿Cuentas con estados financieros?",YES_NO)}
              {pick("complianceOpinion","Opinión de cumplimiento fiscal",[
                {value:"positiva",label:"Positiva"},{value:"negativa",label:"Negativa"},{value:"no-disponible",label:"No la conozco"}])}
              {financial.complianceOpinion==="negativa" && typed("opinionDetails","Detalle de opinión negativa")}
            </>}
            {pick("existingCredits","¿Tienes créditos vigentes?",YES_NO)}
          </div>
        </section>
        <div className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-3 text-xs text-slate-700">
          <ShieldCheck className="h-4 w-4 shrink-0 text-blue-800" />
          En esta etapa no es necesario adjuntar documentos. Si tu evaluación preliminar avanza favorablemente, tu asesor podrá solicitar información adicional más adelante.
        </div>
        {onConsentChange && <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-4">
          <label className="flex gap-3 items-start text-sm text-slate-700">
            <Checkbox checked={consentAccepted} onCheckedChange={v=>onConsentChange(v===true)}
              aria-label="Acepto el Aviso de Privacidad"/>
            <span>He leído el <Link href="/legal/aviso?public=1" target="_blank" className="underline text-blue-800">
              Aviso de Privacidad</Link> y autorizo compartir mis datos con Crédito Negocios y mi asesor
              para la evaluación preliminar. El envío posterior a instituciones requerirá autorización adicional.</span>
          </label>
        </div>}
        {error && <p role="alert" className="text-sm text-red-700" data-testid="public-profile-error">{error}</p>}
        <div className="flex justify-center py-2">
        <Button className="w-full sm:w-auto min-h-12 px-8 bg-[#007f68] hover:bg-[#006653] text-white text-base font-semibold rounded-[10px] shadow-md" type="submit"
          disabled={loading} data-testid="button-submit-client">
          {loading?<><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Analizando...</>:"Enviar y conocer mi evaluación preliminar"}
        </Button>
        </div>
      </form>
    </CardContent>
  </Card>;
}
