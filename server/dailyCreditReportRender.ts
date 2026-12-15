export type DailyCreditRow = { id:string; client:string; product:string; amount:string; broker:string; master:string; captured_by:string; local_time:string };
export function priorMexicoDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
  const part=(name:string)=>Number(parts.find(p=>p.type===name)?.value);
  return new Date(Date.UTC(part("year"),part("month")-1,part("day")-1)).toISOString().slice(0,10);
}
const escapeHtml=(v:unknown)=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]||c));
const money=(v:number)=>v.toLocaleString("es-MX",{style:"currency",currency:"MXN"});
export function renderDailyCreditReport(day:string, rows:DailyCreditRow[]) {
  const total=rows.reduce((sum,r)=>sum+(Number(r.amount)||0),0);
  const activeBrokers=new Set(rows.map(r=>r.broker).filter(b=>b!=="Sin atribución registrada")).size;
  const average=rows.length?total/rows.length:0;
  const subject="Crédito Negocios · Solicitudes del "+day+" ("+rows.length+")";
  const body=rows.length?rows.map(r=>'<tr>'+[r.local_time,r.client,r.product,money(Number(r.amount)||0),r.broker,r.master,r.captured_by].map(v=>'<td style="padding:8px;border-bottom:1px solid #d8e1ec;vertical-align:top">'+escapeHtml(v)+'</td>').join("")+'</tr>').join(""):"";
  const headers=["Hora","Cliente","Producto","Monto solicitado","Broker","Master","Capturó"];
  const html='<div style="font-family:Arial,sans-serif;color:#12243a;max-width:850px;margin:auto"><div style="background:#1f476b;color:white;padding:20px"><strong>Crédito Negocios</strong><h2>Reporte diario de originación</h2></div><div style="padding:20px"><p>Fecha: '+escapeHtml(day)+' · Hora de Ciudad de México</p><h2>'+rows.length+' solicitudes nuevas</h2><p>Monto solicitado: <strong>'+money(total)+' MXN</strong> · Asesores con actividad: '+activeBrokers+' · Ticket promedio: '+money(average)+' MXN</p>'+(rows.length?'<table style="border-collapse:collapse;width:100%;font-size:13px"><thead><tr>'+headers.map(h=>'<th style="padding:8px;background:#edf2f7;text-align:left">'+h+'</th>').join("")+'</tr></thead><tbody>'+body+'</tbody></table>':'<p>No hubo nuevas solicitudes de crédito durante el día.</p>')+'<p><a href="https://app.creditonegocios.com.mx">Consultar plataforma</a></p><small>Información confidencial de uso interno. No representa créditos aprobados ni dispersados.</small></div></div>';
  const text=subject+"\nMonto solicitado: "+money(total)+" MXN\n"+(rows.length?rows.map(r=>[r.local_time,r.client,r.product,money(Number(r.amount)||0),r.broker,r.master,r.captured_by].join(" | ")).join("\n"):"No hubo nuevas solicitudes de crédito durante el día.")+"\nhttps://app.creditonegocios.com.mx";
  return {subject,html,text};
}
