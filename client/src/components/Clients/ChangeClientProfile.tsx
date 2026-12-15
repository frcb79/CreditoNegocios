import {useState} from "react";
import {useMutation,useQueryClient} from "@tanstack/react-query";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from "@/components/ui/dialog";
import {Textarea} from "@/components/ui/textarea";
import {apiRequest,invalidateAllCreditQueries} from "@/lib/queryClient";
import {useToast} from "@/hooks/use-toast";
import {CLIENT_TYPE_PRESENTATION,CLIENT_TYPE_OPTIONS,isClientProfileType,type ClientProfileType} from "@/lib/clientTypePresentation";
export default function ChangeClientProfile({id,type,onChanged}:{id:string;type:string;onChanged:()=>void}){
 const [open,setOpen]=useState(false);
 const [next,setNext]=useState<ClientProfileType|"">("");
 const [reason,setReason]=useState("");
 const {toast}=useToast();const qc=useQueryClient();
 const mutation=useMutation({mutationFn:async()=>(await apiRequest("POST",`/api/clients/${encodeURIComponent(id)}/change-profile`,{expectedType:type,newType:next,reason})).json(),onSuccess:async()=>{await qc.invalidateQueries({queryKey:["/api/clients"]});await qc.invalidateQueries({queryKey:["matching"]});invalidateAllCreditQueries(qc);toast({title:"Perfil actualizado",description:"Completa y valida los datos financieros del nuevo perfil."});setOpen(false);onChanged();},onError:(e:Error)=>toast({title:"No se cambió el perfil",description:e.message,variant:"destructive"})});
 if(!isClientProfileType(type))return null;
 const options=CLIENT_TYPE_OPTIONS.filter(t=>t!==type&&t!=="persona_moral"&&type!=="persona_moral");
 return <><Button variant="outline" size="sm" className="h-8 text-xs" onClick={()=>{setNext("");setReason("");setOpen(true);}}>Cambiar perfil</Button><Dialog open={open} onOpenChange={v=>!mutation.isPending&&setOpen(v)}><DialogContent className="max-w-md w-[95vw] max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>Cambiar perfil del cliente</DialogTitle><DialogDescription>El cliente conserva su expediente, asesor, documentos e historial. Los datos financieros dependientes del perfil se archivan y deberán validarse nuevamente.</DialogDescription></DialogHeader><p className="text-sm">Perfil actual: <strong>{CLIENT_TYPE_PRESENTATION[type].label}</strong></p>{options.length? <><label className="text-sm font-medium">Nuevo perfil<select className="mt-1 block w-full h-10 border rounded-md bg-background px-2" value={next} onChange={e=>setNext(e.target.value as ClientProfileType)}><option value="">Seleccionar perfil</option>{options.map(t=><option key={t} value={t}>{CLIENT_TYPE_PRESENTATION[t].label} — {CLIENT_TYPE_PRESENTATION[t].description}</option>)}</select></label><label className="text-sm font-medium">Motivo del cambio<Textarea className="mt-1" value={reason} maxLength={500} onChange={e=>setReason(e.target.value)} placeholder="Ej. Error de captura del broker"/></label><p className="text-xs text-muted-foreground">Si hay operaciones enviadas, créditos, autorizaciones o evaluaciones previas, se bloqueará el cambio para revisión.</p></>:<p className="text-sm text-muted-foreground">La persona moral es una entidad jurídica distinta. Requiere revisión de identidad antes de corregir su clasificación.</p>}<DialogFooter><Button variant="outline" onClick={()=>setOpen(false)} disabled={mutation.isPending}>Cancelar</Button><Button disabled={!next||reason.trim().length<5||mutation.isPending} onClick={()=>mutation.mutate()}>{mutation.isPending?"Guardando…":"Confirmar cambio"}</Button></DialogFooter></DialogContent></Dialog></>;
}
