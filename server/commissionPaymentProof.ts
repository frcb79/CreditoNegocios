import { createHash } from "node:crypto";
export const MAX_COMMISSION_PROOF_BYTES=10*1024*1024;
export type PaymentProof = { fileName:string; mimeType:string; bytes:Buffer; sha256:string; effectiveDate:string };
export function validatePaymentProof(file:{originalname:string;mimetype:string;buffer:Buffer}|undefined, effectiveDate:unknown, now=new Date()):PaymentProof {
  if(!file || !Buffer.isBuffer(file.buffer)||!file.buffer.length||file.buffer.length>MAX_COMMISSION_PROOF_BYTES) throw new Error("Se requiere comprobante PDF, JPG o PNG de hasta 10 MB.");
  const b=file.buffer;
  const mime=b.subarray(0,5).toString("ascii")==="%PDF-"?"application/pdf":b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?"image/png":b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255?"image/jpeg":null;
  if(!mime||file.mimetype!==mime)throw new Error("Formato de comprobante inválido.");
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
  if(typeof effectiveDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)||!Number.isFinite(Date.parse(effectiveDate+"T00:00:00Z"))||new Date(effectiveDate+"T00:00:00Z").toISOString().slice(0,10)!==effectiveDate||effectiveDate>today)throw new Error("Fecha efectiva del pago inválida o futura.");
  const safeName=(file.originalname||"comprobante").split(/[\\/]/).pop()!.replace(/[\x00-\x1f\x7f]/g,"").slice(0,180)||"comprobante";
  return {fileName:safeName,mimeType:mime,bytes:b,sha256:createHash("sha256").update(b).digest("hex"),effectiveDate};
}
