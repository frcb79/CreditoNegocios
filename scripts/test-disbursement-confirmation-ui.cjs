const {JSDOM,VirtualConsole}=require("jsdom");
const esbuild=require("esbuild"),path=require("node:path"),assert=require("node:assert/strict");
const errors=[],vc=new VirtualConsole();vc.on("jsdomError",e=>errors.push(e.message));
// Keep the real page, dialog, API client and query invalidation; replace unrelated shell/auth only.
async function main(){
const bundle=await esbuild.build({absWorkingDir:path.resolve(__dirname,".."),entryPoints:["tests/fixtures/disbursement-confirmation-ui.tsx"],bundle:true,write:false,format:"iife",platform:"browser",jsx:"automatic",tsconfig:"tsconfig.json",define:{"process.env.NODE_ENV":'"development"',"import.meta.env":"{}"},plugins:[{name:"isolated-shell",setup(build){
build.onResolve({filter:/^@\/(components\/(MainLayout|Header|Commercial\/CommercialDisputesView|MatchingAnalysis\/MatchingComparisonTable)|hooks\/useAuth)$/},args=>({path:args.path,namespace:"fixture"}));
build.onLoad({filter:/.*/,namespace:"fixture"},args=>({loader:"jsx",resolveDir:path.resolve(__dirname,".."),contents:args.path.endsWith("useAuth")?'export const useAuth=()=>({user:{id:"qa-admin",role:"super_admin"}});':args.path.endsWith("MainLayout")?'export default function Layout({children}){return <div>{children}</div>}':'export default function Placeholder(){return null}'}));
}}]});
const dom=new JSDOM('<!doctype html><html><body><div id="root"></div><script>'+bundle.outputFiles[0].text.replace(/<\/script/gi,"<\\/script")+'</script></body></html>',{url:"https://qa.example.test",runScripts:"dangerously",pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){w.Response=Response;w.TextEncoder=TextEncoder;w.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};w.HTMLElement.prototype.scrollIntoView=function(){};w.matchMedia=()=>({matches:false,addListener(){},removeListener(){}});}});
const w=dom.window,d=w.document;d.querySelectorAll("script").forEach(e=>e.remove());
const pause=()=>new Promise(r=>setTimeout(r,35)),text=()=>d.body.textContent,byId=id=>d.querySelector('[data-testid="'+id+'"]');
async function waitFor(fn,label){for(let i=0;i<250;i++){if(fn())return;await pause()}throw Error(label+" "+text().slice(-1800)+" "+errors.join("\n"))}
async function click(el){assert(el);el.click();await pause()}
async function input(el,value){Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,"value").set.call(el,value);el.dispatchEvent(new w.Event("input",{bubbles:true}));await pause()}
await (async()=>{
 await waitFor(()=>text().includes("Dispersión por confirmar"),"reported target");
 await click([...d.querySelectorAll("button")].find(e=>e.textContent.includes("Ver 1 financiera")));
 await waitFor(()=>byId("button-confirm-disbursement-qa-target"),"confirm button");
 await click(byId("button-confirm-disbursement-qa-target"));
 await waitFor(()=>d.querySelector('[role="dialog"]'),"dialog opened independently of selectedTarget");
 const amount=byId("input-confirmed-disbursement-amount"),submit=byId("button-submit-confirm-disbursement");
 assert.equal(amount.value,"");assert(submit.disabled);
 await input(amount,"450000");await waitFor(()=>!submit.disabled,"valid amount enables submit");
 await click(submit);await waitFor(()=>text().includes("Error simulado QA"),"visible server error");
 assert(d.querySelector('[role="dialog"]'));assert.equal(amount.value,"450000");
 await waitFor(()=>!submit.disabled,"retry enabled");
 await click(submit);
 await waitFor(()=>!d.querySelector('[role="dialog"]')&&text().includes("Desembolso confirmado")&&text().includes("Comisión Pendiente"),"confirmed target and refreshed commissions");
 const posts=w.qaCalls.filter(x=>x.method==="POST");assert.equal(posts.length,2);
 for(const p of posts){assert.equal(p.url,"/api/credit-submission-targets/qa-target/confirm-disbursement");assert.equal(p.body.confirmedAmount,450000)}
 assert(w.qaCalls.filter(x=>x.url==="/api/commissions"&&x.method==="GET").length>=2);
 assert(!byId("button-confirm-disbursement-qa-target"));
 assert.equal(errors.length,0,errors.join("\n"));
 console.log("PASS: modal independent, actual amount required, exact amount posted, visible error and retry, confirmed status and commission refresh.");
})();w.close();
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)});
