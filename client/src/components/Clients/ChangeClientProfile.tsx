import {useState} from "react";
import {useMutation,useQueryClient} from "@tanstack/react-query";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from "@/components/ui/dialog";
import {Textarea} from "@/components/ui/textarea";
import {Input} from "@/components/ui/input";
import {apiRequest,invalidateAllCreditQueries} from "@/lib/queryClient";
import {useToast} from "@/hooks/use-toast";
import {CLIENT_TYPE_PRESENTATION,CLIENT_TYPE_OPTIONS,isClientProfileType,type ClientProfileType} from "@/lib/clientTypePresentation";
import {clientProfileChangeSchema,crossesLegalPerson} from "@shared/clientProfileChange";
const emptyIdentity={rfc:"",businessName:"",firstName:"",lastName:""};
export default function ChangeClientProfile({id,type,onChanged}:{id:string;type:string;onChanged:()=>void}){
 const [open,setOpen]=useState(false);
 const [next,setNext]=useState<ClientProfileType|"">("");
 const [reason,setReason]=useState("");
 const [identity,setIdentity]=useState(emptyIdentity);
 const [confirmed,setConfirmed]=useState(false);
 const {toast}=useToast();const qc=useQueryClient();
 const changesEntity=isClientProfileType(type)&&!!next&&crossesLegalPerson(type,next);
 const data={expectedType:type,newType:next,reason,confirmed,...(changesEntity?{fiscalIdentity:identity}:{})};
 const valid=clientProfileChangeSchema.safeParse(data);
 const mutation=useMutation({mutationFn:async()=>(await apiRequest("POST",`/api/clients/${encodeURIComponent(id)}/change-profile`,data)).json(),onSuccess:async()=>{await qc.invalidateQueries({queryKey:["/api/clients"]});await qc.invalidateQueries({queryKey:["matching"]});await qc.invalidateQueries({queryKey:["/api/admin/clients",id,"preapplications"]});await qc.invalidateQueries({queryKey:["/api/commercial-resources/received"]});await qc.invalidateQueries({queryKey:["preapplication"]});invalidateAllCreditQueries(qc);toast({title:"Perfil actualizado",description:"Completa y valida los datos financieros del nuevo perfil."});setOpen(false);onChanged();},onError:(e:Error)=>toast({title:"No se cambió el perfil",description:e.message,variant:"destructive"})});
 if(!isClientProfileType(type))return null;
 const options=CLIENT_TYPE_OPTIONS.filter(t=>t!==type);
 const reset=()=>{setNext("");setReason("");setIdentity(emptyIdentity);setConfirmed(false);setOpen(true);};
 return <><Button variant="outline" size="sm" className="h-8 text-xs" onClick={reset}>Cambiar perfil</Button>
 <Dialog open={open} onOpenChange={v=>!mutation.isPending&&setOpen(v)}>
 <DialogContent className="max-w-md w-[95vw] max-h-[90dvh] overflow-y-auto">
 <DialogHeader><DialogTitle>Cambiar perfil del cliente</DialogTitle><DialogDescription>Corrige errores de captura sin crear otro expediente. El asesor y la atribución comercial se conservan; los datos financieros previos se archivan para revisión.</DialogDescription></DialogHeader>
 <p className="text-sm">Perfil actual: <strong>{CLIENT_TYPE_PRESENTATION[type].label}</strong></p>
 <label className="text-sm font-medium">Nuevo perfil<select className="mt-1 block w-full h-10 border rounded-md bg-background px-2" value={next} onChange={e=>{setNext(e.target.value as ClientProfileType);setIdentity(emptyIdentity);setConfirmed(false);}}><option value="">Seleccionar perfil</option>{options.map(t=><option key={t} value={t}>{CLIENT_TYPE_PRESENTATION[t].label} — {CLIENT_TYPE_PRESENTATION[t].description}</option>)}</select></label>
 {changesEntity&&<div className="rounded-lg border bg-muted/30 p-3 space-y-2"><p className="text-xs font-semibold">Confirma la identidad fiscal correcta</p>
 <label className="block text-xs">RFC {next==="sin_sat"?"(si existe)":"*"}<Input value={identity.rfc} maxLength={20} onChange={e=>{setIdentity(f=>({...f,rfc:e.target.value.toUpperCase()}));setConfirmed(false);}}/></label>
 {next==="persona_moral"?<label className="block text-xs">Razón social *<Input value={identity.businessName} onChange={e=>{setIdentity(f=>({...f,businessName:e.target.value}));setConfirmed(false);}}/></label>:<><label className="block text-xs">Nombre(s) *<Input value={identity.firstName} onChange={e=>{setIdentity(f=>({...f,firstName:e.target.value}));setConfirmed(false);}}/></label><label className="block text-xs">Apellidos *<Input value={identity.lastName} onChange={e=>{setIdentity(f=>({...f,lastName:e.target.value}));setConfirmed(false);}}/></label></>}
 <p className="text-xs text-muted-foreground">Los datos de identidad anteriores se archivan. Si ya existen documentos, historial o evidencia de otra entidad, se requiere revisión.</p></div>}
 <label className="text-sm font-medium">Motivo del cambio<Textarea className="mt-1" value={reason} maxLength={500} onChange={e=>{setReason(e.target.value);setConfirmed(false);}} placeholder="Ej. Error de captura del broker"/></label>
 <label className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Confirmo que es una corrección de captura del cliente original y que los datos del nuevo perfil son correctos.</label>
 <p className="text-xs text-muted-foreground">Las evaluaciones preliminares de la misma persona se archivarán y deberán recalcularse tras revisar el perfil. Las solicitudes formales, créditos y autorizaciones impiden el cambio.</p>
 {confirmed&&!valid.success&&<p className="text-xs text-destructive" role="alert">{valid.error.issues[0]?.message}</p>}
 <DialogFooter><Button variant="outline" onClick={()=>setOpen(false)} disabled={mutation.isPending}>Cancelar</Button><Button disabled={!valid.success||mutation.isPending} onClick={()=>mutation.mutate()}>{mutation.isPending?"Guardando…":"Confirmar cambio"}</Button></DialogFooter>
 </DialogContent></Dialog></>;
}
