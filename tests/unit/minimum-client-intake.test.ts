import { validCompanyIntake } from "../fixtures/valid-company-intake";
import {newClientIntakeSchema,publicMinimumClientIntakeSchema,clientProfileFormSchema} from "../../shared/clientProfileValidation";
const pf={type:"fisica",firstName:"Prueba",lastName:"Cliente",rfc:"PECL900101ABC",curp:"PECL900101HDFRRN09",phone:"5512345678",email:"qa@example.test",street:"Prueba",number:"1",postalCode:"02810",ingresoMensualPromedioComprobables:"100000",buroPersonaFisica:"no-disponible",atrasosDeudasBuro:"no",cuentaConGarantiaFisica:"sin-garantia",tieneAvalObligadoSolidarioFisica:"no",creditosVigentes:"si"};
describe("mínimo de alta: campos obligatorios y sin documentos",()=>{
 it("acepta el perfil completo usado en los tests de puertas comerciales",()=>{expect(newClientIntakeSchema.safeParse(validCompanyIntake()).success).toBe(true);});
 it("permite declarar créditos vigentes sin capturar su detalle",()=>{expect(newClientIntakeSchema.safeParse(pf).success).toBe(true);expect(publicMinimumClientIntakeSchema.safeParse(pf).success).toBe(true);expect(clientProfileFormSchema.safeParse(pf).success).toBe(true);});
 it("rechaza ausencia de RFC, CURP, CP, ingresos y respuesta sobre créditos",()=>{for(const key of ["rfc","curp","postalCode","ingresoMensualPromedioComprobables","creditosVigentes"]){const invalid={...pf,[key]:undefined};expect(newClientIntakeSchema.safeParse(invalid).success).toBe(false);expect(publicMinimumClientIntakeSchema.safeParse(invalid).success).toBe(false);}});
 it("no bloquea edición histórica por falta de nuevos campos",()=>{expect(clientProfileFormSchema.safeParse({type:"fisica",creditosVigentes:"si"}).success).toBe(true);});
 it("acepta PM y PFAE sin documentos ni detalle de créditos",()=>{
  const fiscal={industry:"Comercio",yearsInBusiness:3,participacionVentasGobierno:"0",ventasTerminalBancaria:"no",satCiec:"si",estadosFinancieros:"no",opinionCumplimiento:"no-disponible",garantia:"sin-garantia",avalObligadoSolidario:"no"};
  const pfae={...pf,...fiscal,type:"fisica_empresarial",esMismaDireccionNegocio:"si"};
  const pm={...pf,...fiscal,type:"persona_moral",rfc:"EMP900101ABC",businessName:"Empresa QA",ingresoMensualPromedio:"100000",buroEmpresa:"no-disponible",buroAccionistaPrincipal:"no-disponible",atrasosDeudas:"no",legalRepresentative:{name:"Persona QA",rfc:pf.rfc,curp:pf.curp,street:"Calle QA",number:"1",postalCode:"02810"},profilingData:{intakeShareholder:{name:"Persona QA",rfc:pf.rfc,curp:pf.curp,percentage:"100"}}};
  expect(newClientIntakeSchema.safeParse(pfae).success).toBe(true);
  expect(publicMinimumClientIntakeSchema.safeParse(pm).success).toBe(true);
  expect(publicMinimumClientIntakeSchema.safeParse({...pm,legalRepresentative:{name:"Persona QA"}}).success).toBe(false);
  expect(publicMinimumClientIntakeSchema.safeParse({...pfae,esMismaDireccionNegocio:"no"}).success).toBe(false);
 });
 it("mantiene un perfil Sin SAT sin RFC",()=>{expect(publicMinimumClientIntakeSchema.safeParse({...pf,type:"sin_sat",rfc:undefined,curp:undefined,industry:"Comercio",yearsInBusiness:2,ingresoMensualPromedioComprobablesSinSat:"10000",buroPersonaFisicaSinSat:"no",atrasosDeudasBuroSinSat:"no",cuentaConGarantiaSinSat:"sin-garantia",tieneAvalObligadoSolidarioSinSat:"no"}).success).toBe(true);});
});