import { pool } from "./db";
import { sendDailyCreditReportEmail } from "./emailService";
import { priorMexicoDate, renderDailyCreditReport, type DailyCreditRow } from "./dailyCreditReportRender";
export const DAILY_REPORT_RECIPIENT = "fcb@creditonegocios.com.mx";
export const DAILY_CREDIT_ROWS_SQL = `
SELECT s.id,
  COALESCE(NULLIF(c.business_name,''),NULLIF(concat_ws(' ',c.first_name,c.last_name),''),'Cliente sin nombre') AS client,
  COALESCE(p.name,'Producto sin especificar') AS product,
  s.requested_amount::text AS amount,
  COALESCE(NULLIF(concat_ws(' ',b.first_name,b.last_name),''),b.email,'Sin atribución registrada') AS broker,
  CASE WHEN s.origin_master_broker_id IS NULL THEN 'Directo / sin Master de origen'
    ELSE COALESCE(NULLIF(concat_ws(' ',m.first_name,m.last_name),''),m.email,'Master de origen sin nombre') END AS master,
  COALESCE(NULLIF(concat_ws(' ',a.first_name,a.last_name),''),a.email,'Sin captura identificada') AS captured_by,
  to_char((s.created_at AT TIME ZONE 'UTC') AT TIME ZONE 'America/Mexico_City','HH24:MI') AS local_time
FROM public.credit_submission_requests s
LEFT JOIN public.clients c ON c.id=s.client_id
LEFT JOIN public.product_templates p ON p.id=s.product_template_id
LEFT JOIN public.users b ON b.id=s.broker_id
LEFT JOIN public.users m ON m.id=s.origin_master_broker_id
LEFT JOIN public.users a ON a.id=s.created_by
WHERE s.created_at >= (($1::date::timestamp AT TIME ZONE 'America/Mexico_City') AT TIME ZONE 'UTC')
 AND s.created_at < (((($1::date+1)::timestamp) AT TIME ZONE 'America/Mexico_City') AT TIME ZONE 'UTC')
ORDER BY s.created_at,s.id
`;
export async function runDailyCreditReport(now = new Date()) {
  if(process.env.NODE_ENV==="test" || process.env.RAILWAY_ENVIRONMENT_NAME!=="production" || process.env.DAILY_CREDIT_REPORT_ENABLED!=="true") return;
  const day=priorMexicoDate(now);
  // Avoid repeated scans once this calendar day has been claimed.
  const existing=await pool.query("SELECT 1 FROM public.daily_credit_report_events WHERE report_date=$1",[day]);
  if(existing.rowCount) return;
  // Select before claiming; transient database failures do not consume the day.
  const {rows}=await pool.query<DailyCreditRow>(DAILY_CREDIT_ROWS_SQL,[day]);
  const claim=await pool.query(`INSERT INTO public.daily_credit_report_events(report_date,recipient_email,status,request_count)
    VALUES($1,$2,'claimed',$3) ON CONFLICT(report_date) DO NOTHING RETURNING report_date`,[day,DAILY_REPORT_RECIPIENT,rows.length]);
  if(!claim.rowCount) return;
  try {
    const id=await sendDailyCreditReportEmail(DAILY_REPORT_RECIPIENT,renderDailyCreditReport(day,rows),"daily-credit-report-"+day);
    if(!id) throw new Error("PROVIDER_NOT_CONFIRMED");
    await pool.query("UPDATE public.daily_credit_report_events SET status='sent',provider_message_id=$2,sent_at=now() AT TIME ZONE 'UTC' WHERE report_date=$1",[day,id]);
  } catch {
    // A timeout can occur after provider acceptance. No automatic duplicate send.
    await pool.query("UPDATE public.daily_credit_report_events SET status='uncertain' WHERE report_date=$1 AND status='claimed'",[day]);
    console.error("[Daily report] Delivery not confirmed; reconcile with provider before retry");
  }
}
