import {useState} from "react";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {useToast} from "@/hooks/use-toast";
import {apiRequest} from "@/lib/queryClient";
export function mexicoToday(){return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}
export async function sendProofForm(url:string,form:FormData){
  const response=await fetch(url,{method:"POST",body:form,credentials:"include"});
  if(!response.ok){const body=await response.json().catch(()=>null);throw new Error(body?.message||"No fue posible guardar el comprobante.");}
  return response.json();
}
export function CommissionProofPanel({id,allowHistorical}:{id:string;allowHistorical:boolean}){
  const [file,setFile]=useState<File|null>(null);const [date,setDate]=useState(mexicoToday);
  const {toast}=useToast();const qc=useQueryClient();
  const key=["/api/commissions",id,"payment-proof"];
  const query=useQuery<{proof:null|{fileName:string;effectiveDate:string;uploadedAt:string}}>({queryKey:key,queryFn:async()=>(await apiRequest("GET",`/api/commissions/${encodeURIComponent(id)}/payment-proof`)).json()});
  const upload=useMutation({mutationFn:async()=>{if(!file)throw new Error("Selecciona un comprobante");const f=new FormData();f.append("proof",file);f.append("effectiveDate",date);return sendProofForm(`/api/commissions/${encodeURIComponent(id)}/payment-proof`,f);},onSuccess:()=>{setFile(null);qc.invalidateQueries({queryKey:key});toast({title:"Comprobante guardado"});},onError:(e:Error)=>toast({title:"No se pudo adjuntar",description:e.message,variant:"destructive"})});
  return <section className="rounded-lg border border-border bg-white p-3 space-y-2">
    <h3 className="font-semibold text-sm">Comprobante de pago</h3>
    {query.isLoading?<p className="text-xs">Consultando...</p>:query.isError?<p className="text-xs">No fue posible consultar. <Button variant="ghost" size="sm" onClick={()=>query.refetch()}>Reintentar</Button></p>:query.data?.proof?<><p className="text-xs break-words">{query.data.proof.fileName} · Pago: {query.data.proof.effectiveDate}</p><Button asChild size="sm" variant="outline"><a href={`/api/commissions/${encodeURIComponent(id)}/payment-proof/download`}>Descargar comprobante</a></Button></>:<><p className="text-xs text-muted-foreground">Sin comprobante registrado.</p>{allowHistorical&&<><label className="block text-xs">Fecha efectiva del pago<Input type="date" value={date} max={mexicoToday()} onChange={e=>setDate(e.target.value)}/></label><label className="block text-xs">Adjuntar evidencia histórica (PDF, JPG, PNG)<Input type="file" accept="application/pdf,image/jpeg,image/png" onChange={e=>setFile(e.target.files?.[0]||null)}/></label><Button size="sm" disabled={!file||!date||file.size>10*1024*1024||upload.isPending} onClick={()=>upload.mutate()}>Guardar sin modificar el pago</Button></>}</>}
  </section>;
}
