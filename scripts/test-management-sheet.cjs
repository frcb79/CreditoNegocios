// Exercise the actual printable sheet HTML in Chromium, using synthetic records only.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const ts=require("typescript");
const {chromium}=require("@playwright/test");
const source=fs.readFileSync("client/src/components/Credits/CreditList.tsx","utf8");
const start=source.indexOf("type SheetField =");
const end=source.indexOf("export default function CreditList",start);
assert(start>=0&&end>start);
const actions=source.indexOf('data-testid="credit-detail-header-actions"');
assert(actions>=0&&actions<source.indexOf("Información General",actions));
for(const id of ["button-management-sheet","button-close-footer","button-compare-proposals"]){
  assert(source.indexOf('data-testid="'+id+'"',actions)<source.indexOf("Información General",actions));
  assert(source.indexOf('data-testid="'+id+'"',actions)>=actions);
}
let html="";
const mockWindow={location:{origin:"https://example.test"},open:()=>({
  opener:{},document:{open(){},write(value){html=value;},close(){},getElementById(){return {addEventListener(){}};}}
})};
const context={window:mockWindow,URL,getAnnualIncomeLabel:()=>"Rango registrado",targetStatusConfig:{}};
vm.createContext(context);
vm.runInContext(ts.transpileModule(source.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText,context);
const makeOffer=(i,status,missing=0,failed=0)=>({
  institutionId:"inst-"+i,institutionName:"Financiera "+String(i).padStart(2,"0"),offerId:"offer-"+i,offerName:"Crédito simple",status,
  criteria:{matched:[{code:"age",name:"Antigüedad",actualValue:60},{code:"amount",name:"Monto solicitado",actualValue:1500000}],
    missing:Array.from({length:missing},(_,j)=>({code:"m"+j,name:["Buró de Crédito","Aval","Facturación"][j],requiredValue:"Confirmar requisito"})),
    failed:Array.from({length:failed},(_,j)=>({code:"f"+j,name:"Garantía inmobiliaria",requiredValue:"Sí",actualValue:"No"}))}
});
const compatible=[makeOffer(1,"COMPATIBLE"),makeOffer(2,"COMPATIBLE"),makeOffer(3,"COMPATIBLE")];
const insufficientData=Array.from({length:5},(_,i)=>makeOffer(4+i,"INSUFFICIENT_DATA",1+i%3));
const notCompatible=Array.from({length:16},(_,i)=>makeOffer(9+i,"NOT_COMPATIBLE",0,1));
const matching={requestId:"request",clientId:"client",summary:{totalEvaluated:24,compatibleCount:3,insufficientDataCount:5,notCompatibleCount:16},compatible,insufficientData,notCompatible,combinations:[]};
const submission={id:"request",clientId:"client",requestedAmount:1500000,purpose:"Capital de trabajo",createdAt:"2026-12-16T12:00:00Z"};
(async()=>{
  const browser=await chromium.launch({headless:true});
  try{
    for(const type of ["persona_moral","fisica_empresarial","fisica","sin_sat"]){
      const client={id:"client",type,firstName:"Caso sintético <script>document.body.innerHTML='bad'</script>",businessName:"Empresa de prueba",rfc:"ABC000000000",email:"qa@example.test",phone:"5555555555",yearsInBusiness:5,creditosVigentes:"no",ingresoMensualPromedio:0,notes:"Comentario de prueba",garantia:"no"};
      assert(context.openManagementSheet(client,submission,matching,[],[],"Crédito simple","Pendiente"));
      assert(html.includes("Se muestran 10 de 24"));
      assert(html.includes("No se registró"));
      assert(!html.includes("<script>"));
      const page=await browser.newPage();
      await page.route("https://example.test/**",r=>r.abort());
      await page.setContent(html);
      assert.equal(await page.locator(".alternatives tbody tr").count(),10);
      const names=await page.locator(".alternatives tbody tr td:first-child").allTextContents();
      assert(names[0].includes("Financiera 01"));
      assert(names.every(n=>!n.includes("Financiera 24")));
      assert.equal(await page.locator("script").count(),0);
      const pdf=await page.pdf({format:"A4",preferCSSPageSize:true,printBackground:true});
      const pages=(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)||[]).length;
      assert(pages>0&&pages<=4,type+" generated "+pages+" pages (synthetic compact case)");
      console.log(type+": "+pages+" páginas, 10 opciones, HTML seguro");
      await page.close();
    }
    assert.equal(context.openManagementSheet({id:"different"},submission,matching,[],[],"Crédito simple","Pendiente"),false);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
