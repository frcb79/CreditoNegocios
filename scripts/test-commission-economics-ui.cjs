const {JSDOM,VirtualConsole}=require("jsdom");
const esbuild=require("esbuild"),path=require("node:path"),assert=require("node:assert/strict");
const errors=[],vc=new VirtualConsole();vc.on("jsdomError",e=>errors.push(e.message));
// Keep the real page, dialog, API client and query invalidation; replace unrelated shell/auth only.
async function main(){
const bundle=await esbuild.build({absWorkingDir:path.resolve(__dirname,".."),entryPoints:["tests/fixtures/commission-economics-ui.tsx"],bundle:true,write:false,format:"iife",platform:"browser",jsx:"automatic",tsconfig:"tsconfig.json",define:{"process.env.NODE_ENV":'"development"',"import.meta.env":"{}"},plugins:[{name:"isolated-shell",setup(build){
build.onResolve({filter:/^@\/(components\/(MainLayout|Header|Help\/ContextualHelpLink|Commissions\/CommissionOfferSchemesModal|Commissions\/MyCommissionRatesModal)|hooks\/useAuth)$/},args=>({path:args.path,namespace:"fixture"}));
build.onLoad({filter:/.*/,namespace:"fixture"},args=>({loader:"jsx",resolveDir:path.resolve(__dirname,".."),contents:args.path.endsWith("useAuth")?'export const useAuth=()=>({user:{id:"qa-admin",role:"super_admin"}});':args.path.endsWith("MainLayout")?'export default function Layout({children}){return <div>{children}</div>}':'export function ContextualHelpLink(){return null};export default function Placeholder(){return null}'}));
}}]});
const dom=new JSDOM('<!doctype html><html><body><div id="root"></div><script>'+bundle.outputFiles[0].text.replace(/<\/script/gi,"<\\/script")+'</script></body></html>',{url:"https://qa.example.test",runScripts:"dangerously",pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){w.Response=Response;w.TextEncoder=TextEncoder;w.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};w.HTMLElement.prototype.scrollIntoView=function(){};w.matchMedia=()=>({matches:false,addListener(){},removeListener(){}});}});
const w=dom.window,d=w.document;d.querySelectorAll("script").forEach(e=>e.remove());
const pause=()=>new Promise(r=>setTimeout(r,35)),text=()=>d.body.textContent,byId=id=>d.querySelector('[data-testid="'+id+'"]');
async function waitFor(fn,label){for(let i=0;i<250;i++){if(fn())return;await pause()}throw Error(label+" "+text().slice(-1800)+" "+errors.join("\n"))}
async function click(el){assert(el);el.click();await pause()}
async function input(el,value){Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,"value").set.call(el,value);el.dispatchEvent(new w.Event("input",{bubbles:true}));await pause()}
await (async()=>{
 await waitFor(()=>byId("commission-qa-commission"),"commission row");
 const row=byId("commission-qa-commission");
 assert(row.textContent.includes("7,500.00"));assert(!row.textContent.includes("15,000.00"));
 assert(row.textContent.includes("500,000.00"));assert(!row.textContent.includes("600,000.00"));
 await click(row);
 await waitFor(()=>d.querySelector('[role="dialog"]'),"commission detail");
 const details=d.querySelector('[role="dialog"]').textContent;
 for(const expected of ["17,500.00","7,500.00","10,000.00","3.5%","1.5%","Cuota única Master directo","Desembolso 1","versión 3"]) assert(details.includes(expected),expected+" missing: "+details);
 assert(!details.includes("25,000.00"));assert(!details.includes("15,000.00"));assert(!details.includes("Cuota Bróker"));
 assert(w.qaCalls.every(x=>x.method==="GET"),"test must never write");
 console.log("PASS: commission list and real modal reconcile the historical Master-direct record and tranche.");
})();w.close();
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)});
