import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {apiRequest} from "@/lib/queryClient";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {useToast} from "@/hooks/use-toast";
type LinkRow={id:string;ownerId:string;advisor:string;brand:string|null;role:string;campaign:string|null;path:string|null;active:boolean;clicks:number;received:number;createdAt:string};
type Individual={id:string;createdAt:string;expiresAt:string;usedAt:string|null;status:string;clientId:string|null;hasLead:boolean};
const date=(v:string)=>new Date(/Z$|[+-]\d\d:\d\d$/.test(v)?v:v.replace(" ","T")+"Z").toLocaleString("es-MX",{timeZone:"America/Mexico_City"});
const labels:Record<string,string>={available:"Disponible",used:"Utilizado",expired:"Vencido",disabled:"Desactivado"};
export default function AdminProspectingLinks({ownerId}:{ownerId?:string}){
 const [search,setSearch]=useState("");const [page,setPage]=useState(0);const [role,setRole]=useState("all");
 const [active,setActive]=useState("all");const [createdFrom,setCreatedFrom]=useState("");const [createdTo,setCreatedTo]=useState("");
 const [selected,setSelected]=useState<LinkRow|null>(null);const {toast}=useToast();
 const params=new URLSearchParams({page:String(page)});
 if(ownerId)params.set("ownerId",ownerId);if(search.trim())params.set("search",search.trim());
 if(role!=="all")params.set("role",role);if(active!=="all")params.set("active",active);
 if(createdFrom)params.set("createdFrom",createdFrom);if(createdTo)params.set("createdTo",createdTo);
 const invalidPeriod=Boolean(createdFrom&&createdTo&&createdFrom>createdTo);
 const q=useQuery<{links:LinkRow[];total:number;individual:Individual[]}>({queryKey:["/api/admin/commercial-resources/prospecting-links",ownerId,search,page,role,active,createdFrom,createdTo],enabled:!invalidPeriod,queryFn:async()=>(await apiRequest("GET","/api/admin/commercial-resources/prospecting-links?"+params)).json()});
 const copy=async(path:string)=>{try{await navigator.clipboard.writeText(new URL(path,window.location.origin).toString());toast({title:"Enlace copiado"});}catch{toast({title:"No se pudo copiar",variant:"destructive"});}};
 const clear=()=>{setSearch("");setRole("all");setActive("all");setCreatedFrom("");setCreatedTo("");setPage(0);};
 const selectClass="h-9 w-full rounded-md border bg-background px-2 text-sm";
 const renderActions=(l:LinkRow)=><div className="flex flex-wrap gap-1.5">{l.path&&<Button variant="outline" size="sm" onClick={()=>void copy(l.path!)}>Copiar enlace</Button>}{!ownerId&&<><Button variant="ghost" size="sm" onClick={()=>setSelected(l)}>Actividad</Button><a className="inline-flex items-center text-sm font-medium text-primary underline px-2" href={"/admin/usuarios?tab=global&dossier="+encodeURIComponent(l.ownerId)}>Expediente</a></>}</div>;
 return <section className="rounded-xl bg-card border p-4 sm:p-5 space-y-4" data-testid="admin-prospecting-links">
  <div><h2 className="text-base font-semibold text-[#1f476b]">Enlaces de prospección</h2><p className="text-sm text-muted-foreground">Actividad acumulada por enlace reutilizable. Las visitas no equivalen a solicitudes de crédito.</p></div>
  {!ownerId&&<div className="space-y-3"><Input aria-label="Buscar asesor" placeholder="Buscar nombre, marca o correo del asesor" value={search} maxLength={120} onChange={e=>{setSearch(e.target.value);setPage(0);}}/>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
      <label className="text-xs space-y-1">Tipo de asesor<select aria-label="Tipo de asesor" className={selectClass} value={role} onChange={e=>{setRole(e.target.value);setPage(0);}}><option value="all">Todos</option><option value="broker">Broker</option><option value="master_broker">Master Broker</option></select></label>
      <label className="text-xs space-y-1">Estado del enlace<select aria-label="Estado del enlace" className={selectClass} value={active} onChange={e=>{setActive(e.target.value);setPage(0);}}><option value="all">Todos</option><option value="true">Activo</option><option value="false">Inactivo</option></select></label>
      <label className="text-xs space-y-1 min-w-0">Emitido desde<Input type="date" value={createdFrom} max={createdTo||undefined} onChange={e=>{setCreatedFrom(e.target.value);setPage(0);}}/></label>
      <label className="text-xs space-y-1 min-w-0">Emitido hasta<Input type="date" value={createdTo} min={createdFrom||undefined} onChange={e=>{setCreatedTo(e.target.value);setPage(0);}}/></label>
    </div><div className="flex items-center justify-between gap-2"><p className="text-xs text-muted-foreground">El periodo filtra la fecha de emisión, no las visitas acumuladas.</p><Button size="sm" variant="ghost" onClick={clear}>Limpiar filtros</Button></div></div>}
  {invalidPeriod?<p role="alert">La fecha inicial no puede superar a la final.</p>:q.isLoading?<p>Cargando…</p>:q.isError?<p role="alert">No se pudieron consultar. <Button size="sm" variant="outline" onClick={()=>q.refetch()}>Reintentar</Button></p>:<>
    <p className="text-xs text-muted-foreground">{q.data?.total??0} enlaces registrados</p>
    {!q.data?.links.length?<p className="text-sm text-muted-foreground">Sin enlaces con estos filtros.</p>:<>
      <div className={ownerId?"hidden":"hidden lg:block overflow-x-auto"}><table className="w-full text-sm text-left"><thead className="bg-muted/60 text-xs text-muted-foreground"><tr>{["Asesor / enlace","Estado","Visitas","Prospectos","Registros / visitas","Acciones"].map(label=><th key={label} className="p-3 font-medium" scope="col">{label}</th>)}</tr></thead><tbody>{q.data.links.map(l=><tr className="border-b align-top" key={l.id}><td className="p-3"><strong>{l.advisor||"Asesor"}</strong>{l.brand&&<p>{l.brand}</p>}<p className="text-xs text-muted-foreground">{l.role==="master_broker"?"Master Broker":"Broker"} · {l.campaign||"Captación general"}</p><p className="text-xs text-muted-foreground">{date(l.createdAt)}</p></td><td className="p-3">{l.active?"Activo":"Inactivo"}</td><td className="p-3 tabular-nums">{l.clicks}</td><td className="p-3 tabular-nums">{l.received}</td><td className="p-3 tabular-nums">{l.clicks>0?(100*l.received/l.clicks).toLocaleString("es-MX",{maximumFractionDigits:1})+"%":"—"}</td><td className="p-3">{renderActions(l)}</td></tr>)}</tbody></table></div>
      <div className={ownerId?"space-y-2":"lg:hidden space-y-2"}>{q.data.links.map(l=><article className="border rounded-lg p-3 space-y-2" key={l.id}><div className="flex flex-wrap items-center justify-between gap-2"><strong>{l.advisor||"Asesor"}{l.brand&&" · "+l.brand}</strong><span className="text-xs">{l.active?"Activo":"Inactivo"}</span></div><p className="text-xs text-muted-foreground">{l.role==="master_broker"?"Master Broker":"Broker"} · {l.campaign||"Captación general"} · {date(l.createdAt)}</p><div className="grid grid-cols-3 gap-2 text-xs"><div>Visitas <strong className="block text-lg">{l.clicks}</strong></div><div>Prospectos <strong className="block text-lg">{l.received}</strong></div><div>Registros/visitas <strong className="block text-lg">{l.clicks>0?(100*l.received/l.clicks).toLocaleString("es-MX",{maximumFractionDigits:1})+"%":"—"}</strong></div></div>{renderActions(l)}</article>)}</div>
    </>}
    <div className="flex justify-between items-center"><Button variant="outline" size="sm" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span className="text-xs">Página {page+1}</span><Button variant="outline" size="sm" disabled={(page+1)*50>=(q.data?.total??0)} onClick={()=>setPage(p=>p+1)}>Siguiente</Button></div>
    {ownerId&&<div className="border-t pt-4 space-y-2"><h3 className="font-semibold">Enlaces individuales</h3><p className="text-xs text-muted-foreground">Últimos 100 enlaces de un solo uso. La URL original no es recuperable por seguridad.</p>{!q.data?.individual.length?<p className="text-sm text-muted-foreground">Sin enlaces individuales.</p>:q.data.individual.map(l=><div key={l.id} className="border rounded-md p-2 text-sm"><strong>{labels[l.status]||"Por revisar"}</strong><p>Generado: {date(l.createdAt)} · Vence: {date(l.expiresAt)}{l.usedAt&&" · Utilizado: "+date(l.usedAt)}</p>{l.clientId&&<a className="text-[#05478a] underline" href={"/clientes/"+encodeURIComponent(l.clientId)}>Ver expediente</a>}</div>)}</div>}
  </>}
  {!ownerId&&<Dialog open={Boolean(selected)} onOpenChange={open=>{if(!open)setSelected(null);}}><DialogContent className="sm:max-w-3xl"><DialogHeader><DialogTitle>{selected?.advisor||"Asesor"}</DialogTitle><DialogDescription>Actividad de enlaces reutilizables e individuales del asesor.</DialogDescription></DialogHeader>{selected&&<AdminProspectingLinks key={selected.ownerId} ownerId={selected.ownerId}/>}</DialogContent></Dialog>}
 </section>
}
