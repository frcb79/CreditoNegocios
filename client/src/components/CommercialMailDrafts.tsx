import CommercialMailTests from "./CommercialMailTests";
import EmailDeliveryAudit from "./EmailDeliveryAudit";
import CommercialMailPlans from "./CommercialMailPlans";
import {useState} from "react";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {Card,CardContent,CardHeader,CardTitle} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {apiRequest} from "@/lib/queryClient";
import {commercialMailSchema,commercialMailStarters,commercialMailPreview,importCommercialNewsletter,type CommercialMailDraft} from "@shared/commercialMailDrafts";
type Recipient={id:string;email:string;firstName:string|null;lastName:string|null;role:string;registered:boolean;hasActivity:boolean};
type Row={id:string;revision:number;content:CommercialMailDraft;updatedAt:string};
const endpoint="/api/admin/commercial-mail-drafts";
const labels={pending_registration:"Pendientes de registro",registered_no_requests:"Registrados sin solicitudes",individual:"Seguimiento individual",newsletter:"Newsletter"};
const ctaLabels={activate:"Activar cuenta",login:"Entrar a plataforma",reply:"Responder al correo",none:"Sin llamada a la acción"};
const blank:CommercialMailDraft={name:"",audience:"registered_no_requests",steps:[{day:1,subject:"",body:"",cta:"login"}]};
const newsletterBlank:CommercialMailDraft={name:"",audience:"newsletter",steps:[{day:1,subject:"",body:"",cta:"login"}]};
export default function CommercialMailDrafts(){
  const [mode,setMode]=useState<"campaign"|"newsletter">("campaign");
  const [view,setView]=useState<"campaign"|"newsletter"|"library"|"history">("campaign");
  const [panel,setPanel]=useState<"list"|"audience"|"content"|"calendar"|"tests">("list");
  const open=(next:typeof view)=>{if(next==="campaign"||next==="newsletter"){if(next!==mode)setPanel("list");setMode(next);}setView(next);};
  const begin=()=>{setView(mode);setPanel("audience");};
  return <div className="space-y-3">
    <nav aria-label="Gestor de correos" className="cn-mail-nav gap-2 rounded-lg border bg-card p-1">
      {([{id:"campaign",label:"Campañas"},{id:"newsletter",label:"Newsletters"},{id:"library",label:"Biblioteca"},{id:"history",label:"Historial"}] as const).map(tab=><Button key={tab.id} type="button" variant={view===tab.id?"default":"ghost"} aria-pressed={view===tab.id} data-testid={tab.id==="newsletter"?"commercial-newsletter-tab":"commercial-mail-"+tab.id} onClick={()=>open(tab.id)}>{tab.label}</Button>)}
    </nav>
    {view==="library"&&<nav aria-label="Tipo de plantilla" className="flex flex-wrap gap-2"><Button variant={mode==="campaign"?"default":"outline"} onClick={()=>setMode("campaign")}>Campañas</Button><Button variant={mode==="newsletter"?"default":"outline"} onClick={()=>setMode("newsletter")}>Newsletters</Button></nav>}
    <div hidden={view==="history"}><CommercialMailEditor key={mode} newsletter={mode==="newsletter"} library={view==="library"} panel={panel} setPanel={setPanel} begin={begin}/></div>
    {view==="history"&&<EmailDeliveryAudit/>}
  </div>;
}
type Panel="list"|"audience"|"content"|"calendar"|"tests";
function CommercialMailEditor({newsletter,library,panel,setPanel,begin}:{newsletter:boolean;library:boolean;panel:Panel;setPanel:(p:Panel)=>void;begin:()=>void}){
  const cache=useQueryClient(),list=useQuery<Row[]>({queryKey:[endpoint]});
  const defaultDraft=newsletter?newsletterBlank:blank;
  const rows=(list.data??[]).filter(row=>(row.content.audience==="newsletter")===newsletter);
  const [current,setCurrent]=useState<{id?:string;revision:number;content:CommercialMailDraft}>({revision:0,content:defaultDraft});
  const [recipientSearch,setRecipientSearch]=useState("");
  const [showRecipients,setShowRecipients]=useState(false);
  const recipients=useQuery<{recipients:Recipient[]}>({queryKey:[endpoint,"recipients",current.content.audience],enabled:showRecipients,queryFn:async()=>(await apiRequest("GET",endpoint+"/recipients?audience="+current.content.audience)).json()});
  const [message,setMessage]=useState(""),[historyId,setHistoryId]=useState(""),[preview,setPreview]=useState(0);
  const [previewOpen,setPreviewOpen]=useState(false);
  const history=useQuery<Row[]>({queryKey:[endpoint,historyId,"revisions"],enabled:!!historyId,queryFn:async()=>(await apiRequest("GET",endpoint+"/"+historyId+"/revisions")).json()});
  const change=(content:CommercialMailDraft)=>{setCurrent(c=>({...c,content}));setMessage("");};
  const edit=(row:Row)=>{setShowRecipients(false);setRecipientSearch("");setCurrent({id:row.id,revision:row.revision,content:row.content});setPreview(0);setMessage("");};
  const copy=(content:CommercialMailDraft)=>{setCurrent({revision:0,content:{...content,recipientIds:undefined,name:content.name.slice(0,112)+" (copia)"}});setPreview(0);setMessage("");};
  const save=useMutation({mutationFn:async()=>(await apiRequest("POST",endpoint,{id:current.id,expectedRevision:current.revision,content:commercialMailSchema.parse(current.content)})).json() as Promise<Row>,onSuccess:row=>{edit(row);setMessage("Borrador guardado. No se programó ningún envío.");cache.invalidateQueries({queryKey:[endpoint]});},onError:(e:Error)=>setMessage(e.message)});
  const upload=async(file:File|undefined)=>{if(!file)return;try{if(file.size>96000)throw Error("El archivo supera el tamaño permitido.");const content=importCommercialNewsletter(await file.text(),file.name);setShowRecipients(false);setRecipientSearch("");setCurrent({revision:0,content});setPreview(0);setMessage("Texto importado. Revisa el asunto, contenido y audiencia antes de guardar.");}catch(e){setMessage(e instanceof Error?e.message:"No se pudo importar el archivo.");}};
  const steps=current.content.steps;
  const updateStep=(i:number,patch:Partial<CommercialMailDraft["steps"][number]>)=>change({...current.content,steps:steps.map((s,j)=>i===j?{...s,...patch}:s)});
  const shown=steps[Math.min(preview,steps.length-1)];
  return <div className="space-y-4" data-testid="commercial-mail-drafts">
    {!library&&<div className="space-y-2">
      <nav aria-label="Flujo de campaña" className="cn-mail-nav gap-1 rounded-lg border bg-card p-1">{([{id:"list",label:"1. Borradores"},{id:"audience",label:"2. Audiencia"},{id:"content",label:"3. Correos"},{id:"calendar",label:"4. Calendario"},{id:"tests",label:"5. Pruebas"}] as const).map(tab=><Button key={tab.id} type="button" size="sm" variant={panel===tab.id?"default":"ghost"} aria-pressed={panel===tab.id} data-testid={"mail-panel-"+tab.id} onClick={()=>setPanel(tab.id)}>{tab.label}</Button>)}</nav>
      {panel!=="list"&&<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-semibold text-foreground truncate max-w-[260px]">{current.content.name.trim()||(newsletter?"Nueva edición sin título":"Nuevo borrador sin título")}</span>
          <Badge variant="outline" className="text-[11px] bg-card">{labels[current.content.audience]}</Badge>
          <span className="text-muted-foreground tabular-nums">{steps.length} {steps.length===1?"correo":"correos"}</span>
          {current.id?<Badge variant="outline" className="text-[11px] bg-emerald-50 text-emerald-800 border-emerald-200">Guardado · v{current.revision}</Badge>:<Badge variant="outline" className="text-[11px] bg-amber-50 text-amber-800 border-amber-200">Sin guardar</Badge>}
        </div>
        <div className="flex items-center gap-1.5">
          {current.id&&panel!=="calendar"&&<Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={()=>setPanel("calendar")}>Ir a calendario</Button>}
          <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={()=>setPanel("list")}>Ver borradores</Button>
        </div>
      </div>}
    </div>}
    <div hidden={!library&&panel!=="list"}><Card><CardHeader><CardTitle className="text-sm">{library?"Plantillas disponibles":newsletter?"Ediciones de newsletters":"Mis campañas"}</CardTitle><p className="text-xs text-muted-foreground">{newsletter?"Crea una edición por semana: pega el contenido preparado o importa un TXT. Guardar no publica ni envía.":"Prepara, guarda y revisa versiones y calendarios. No activa envíos."}</p></CardHeader><CardContent className="space-y-3">
    <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={()=>{setShowRecipients(false);setRecipientSearch("");setCurrent({revision:0,content:defaultDraft});setPreview(0);setPreviewOpen(false);setMessage("");begin();}}>{newsletter?"Nueva edición":"Nuevo borrador"}</Button>{library&&commercialMailStarters.filter(x=>(x.audience==="newsletter")===newsletter).map(x=><Button key={x.name} size="sm" variant="outline" onClick={()=>{setShowRecipients(false);setRecipientSearch("");setCurrent({revision:0,content:x});setPreview(0);setPreviewOpen(false);setMessage("");begin();}}>{x.name}</Button>)}</div>
    {!library&&(list.isError?<p role="alert">No fue posible cargar borradores.</p>:list.isLoading?<p>Cargando…</p>:rows.map(row=><div key={row.id} className="border rounded-md p-3 flex flex-wrap items-center gap-2"><div className="flex-1 min-w-0"><p className="text-sm font-medium break-words">{row.content.name}</p><p className="text-xs text-muted-foreground">{labels[row.content.audience]} · {row.content.steps.length} correos · versión {row.revision}</p></div><Button size="sm" variant="outline" onClick={()=>{edit(row);setPreviewOpen(false);begin();}}>Editar</Button><Button size="sm" variant="outline" onClick={()=>{copy(row.content);setPreviewOpen(false);begin();}}>Duplicar</Button><Button size="sm" variant="ghost" onClick={()=>setHistoryId(historyId===row.id?"":row.id)}>Versiones</Button></div>))}
    {!library&&historyId&&<div className="border rounded-md p-3 space-y-2"><p className="text-sm font-medium">Historial de versiones</p>{history.isError?<p>No se pudo consultar.</p>:history.data?.map(row=><div key={row.revision} className="flex flex-wrap gap-2 items-center"><span className="text-xs flex-1">v{row.revision} · {new Date(row.updatedAt).toLocaleString("es-MX")}</span><Button variant="outline" size="sm" onClick={()=>{copy(row.content);setPreviewOpen(false);begin();}}>Recuperar como copia</Button></div>)}</div>}
  </CardContent></Card></div><div hidden={library||(panel!=="audience"&&panel!=="content")}><Card><CardHeader><CardTitle className="text-sm">{current.id?"Editar borrador":newsletter?"Preparar newsletter":"Preparar campaña"}</CardTitle></CardHeader><CardContent className="space-y-4"><div hidden={panel!=="audience"}><div className="space-y-4">{newsletter&&<section className="border rounded-md p-3 space-y-2"><label className="block text-sm font-medium">Cargar newsletter (opcional)<Input type="file" accept=".txt,text/plain" data-testid="newsletter-import" className="mt-2" onChange={e=>{const file=e.target.files?.[0];e.target.value="";void upload(file);}}/></label><p className="text-xs text-muted-foreground">TXT en UTF-8. Primera línea: Asunto: tu título. Después una línea en blanco y el contenido. También puedes pegar el texto directamente abajo.</p></section>}<label className="block text-sm">Nombre<Input value={current.content.name} onChange={e=>change({...current.content,name:e.target.value})}/></label>{!newsletter&&<label className="block text-sm">Audiencia<select className="w-full border border-input rounded-md h-10 bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring" value={current.content.audience} onChange={e=>{const audience=e.target.value as CommercialMailDraft["audience"];setShowRecipients(false);setRecipientSearch("");change({...current.content,audience,recipientIds:undefined,steps:steps.map(s=>({...s,cta:audience!=="pending_registration"&&s.cta==="activate"?"login":s.cta}))});}}>{Object.entries(labels).filter(([k])=>k!=="newsletter").map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
  <section className="border rounded-md p-3 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">Destinatarios previstos</strong><Button size="sm" variant="outline" onClick={()=>{setShowRecipients(true);if(showRecipients)void recipients.refetch();}}>Consultar candidatos</Button></div>
    <p className="text-xs text-muted-foreground">Selección de borrador; se deberá recalcular antes de cualquier envío. Excluye cuentas no activas, pausadas y fallos definitivos conocidos. No programa correos.</p>
    {current.content.audience==="pending_registration"&&<p className="text-xs text-amber-700">Los días 3, 7, 12 y 15 conservan su seguimiento habitual. La recuperación (25, 29, 33 y 39) usa el contenido guardado y requiere una única aprobación del calendario. Sólo aplica a invitaciones de al menos 25 días.</p>}
    {showRecipients&&(recipients.isError?<p role="alert">No se pudo calcular la audiencia. No se presume que sea cero.</p>:recipients.isFetching?<p>Cargando candidatos…</p>:recipients.data&&<>
      <p className="text-sm">{recipients.data.recipients.length} candidatos · {(current.content.recipientIds??[]).length} seleccionados en borrador</p>
      <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={current.content.audience==="individual"} onClick={()=>change({...current.content,recipientIds:recipients.data!.recipients.map(r=>r.id)})}>Seleccionar todos</Button><Button size="sm" variant="outline" onClick={()=>change({...current.content,recipientIds:[]})}>Limpiar selección</Button></div>
      <Input placeholder="Buscar por nombre o correo" value={recipientSearch} onChange={e=>setRecipientSearch(e.target.value)}/>
      <div className="max-h-64 overflow-y-auto space-y-1">{recipients.data.recipients.filter(r=>[r.firstName,r.lastName,r.email].join(" ").toLowerCase().includes(recipientSearch.toLowerCase())).map(r=><label key={r.id} className="flex gap-2 items-start p-2 border rounded-md text-sm"><input type="checkbox" className="mt-1" checked={(current.content.recipientIds??[]).includes(r.id)} onChange={e=>{const ids=current.content.recipientIds??[];change({...current.content,recipientIds:e.target.checked?(current.content.audience==="individual"?[r.id]:[...ids,r.id]):ids.filter(id=>id!==r.id)});}}/><span className="min-w-0 break-all">{[r.firstName,r.lastName].filter(Boolean).join(" ")||"Asesor"} · {r.email}<span className="block text-xs text-muted-foreground">{r.role==="master_broker"?"Master Broker":"Broker"} · {r.hasActivity?"Con actividad":"Sin actividad detectada"}</span></span></label>)}</div>
      {(current.content.recipientIds??[]).some(id=>!recipients.data!.recipients.some(r=>r.id===id))&&<p role="alert" className="text-xs text-destructive">Hay destinatarios guardados que ya no cumplen los criterios. Limpia o actualiza la selección.</p>}
    </>)}
  </section><Button type="button" onClick={()=>setPanel("content")}>Continuar a correos</Button></div></div>
  <div hidden={panel!=="content"}><div className="space-y-4">
  {!newsletter&&<nav aria-label="Correos de la secuencia" className="cn-mail-nav gap-2">{steps.map((s,i)=><Button key={i} type="button" variant={preview===i?"default":"outline"} aria-pressed={preview===i} onClick={()=>{setPreview(i);setPreviewOpen(false);}}>Correo {i+1} · Día {s.day}</Button>)}</nav>}
  {steps.map((s,i)=><div key={i} hidden={i!==Math.min(preview,steps.length-1)}><div className="space-y-2 p-3 border rounded-md"><div className="flex items-center justify-between"><strong className="text-sm">{newsletter?"Contenido de la edición":"Correo "+(i+1)}</strong>{!newsletter&&<Button size="sm" variant="ghost" disabled={steps.length===1} onClick={()=>{change({...current.content,steps:steps.filter((_,j)=>i!==j)});setPreview(0);setPreviewOpen(false);}}>Quitar</Button>}</div>{!newsletter&&<label className="block text-xs">Día<Input type="number" min={1} max={90} value={s.day} onChange={e=>updateStep(i,{day:Number(e.target.value)})}/></label>}<label className="block text-xs">Asunto<Input maxLength={180} value={s.subject} onChange={e=>updateStep(i,{subject:e.target.value})}/></label><label className="block text-xs">Contenido · usa {"{{nombre}}"} para personalizar<Textarea rows={newsletter?16:6} maxLength={12000} value={s.body} onChange={e=>updateStep(i,{body:e.target.value})}/></label><label className="block text-xs">Acción<select className="w-full border border-input rounded-md h-10 bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring" value={s.cta} onChange={e=>updateStep(i,{cta:e.target.value as typeof s.cta})}>{Object.entries(ctaLabels).filter(([k])=>k!=="activate"||current.content.audience==="pending_registration").map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><Button size="sm" variant="outline" onClick={()=>{setPreview(i);setPreviewOpen(v=>!v);}}>{previewOpen?"Cerrar vista previa":"Vista previa"}</Button></div></div>)}
  <div className="flex flex-wrap gap-2">{!newsletter&&<Button variant="outline" disabled={steps.length>=12||steps[steps.length-1].day>=90} onClick={()=>{change({...current.content,steps:[...steps,{day:Math.min(90,steps[steps.length-1].day+3),subject:"",body:"",cta:"reply"}]});setPreview(steps.length);setPreviewOpen(false);}}>Agregar correo</Button>}<Button disabled={save.isPending} onClick={()=>{const v=commercialMailSchema.safeParse(current.content);if(!v.success){setMessage(v.error.issues[0]?.message||"Revisa el contenido");return;}save.mutate();}}>Guardar borrador</Button></div>{message&&<p role="status" className="text-sm">{message}</p>}
  {previewOpen&&<section className="border rounded-lg overflow-hidden"><div className="bg-slate-900 text-white p-4 font-semibold">CRÉDITO NEGOCIOS · Vista previa</div><div className="p-4 space-y-4"><p className="font-semibold break-words">{commercialMailPreview(shown.subject)}</p><p className="whitespace-pre-wrap text-sm break-words">{commercialMailPreview(shown.body)}</p>{shown.cta!=="none"&&<span className="inline-block rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm">{ctaLabels[shown.cta]}</span>}<p className="text-xs text-muted-foreground">Vista previa sin destinatarios ni enlaces reales.</p></div></section>}</div></div>
  </CardContent></Card></div><div hidden={library||panel!=="calendar"}><CommercialMailPlans drafts={rows} newsletter={newsletter} defaultDraftId={current.id}/></div><div hidden={library||panel!=="tests"}><CommercialMailTests drafts={rows} defaultDraftId={current.id}/></div></div>;
}
