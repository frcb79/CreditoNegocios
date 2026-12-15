import type {Express,RequestHandler} from "express";
import multer from "multer";
import {pool} from "./db";
import {storage} from "./storage";
import {isAuthenticated} from "./auth";
import {MAX_COMMISSION_PROOF_BYTES,validatePaymentProof} from "./commissionPaymentProof";
export const requirePaymentProofSuperAdmin:RequestHandler=async(req:any,res,next)=>{
  try {
    const actor=await storage.getUser(req.user?.claims?.sub||req.user?.id);
    if(actor?.role!=="super_admin"||actor.isActive===false||actor.status!=="active")return res.status(403).json({message:"Solo Super Admin."});
    next();
  }catch{return res.status(503).json({message:"No fue posible verificar el acceso."});}
};
const upload=multer({storage:multer.memoryStorage(),limits:{files:1,fileSize:MAX_COMMISSION_PROOF_BYTES,fields:5,fieldSize:4000}}).single("proof");
export const parseCommissionProof:RequestHandler=(req,res,next)=>upload(req,res,err=>{
  if(err)return res.status(400).json({message:"Comprobante inválido o superior a 10 MB."});
  next();
});
export function registerCommissionProofRoutes(app:Express){
  app.get("/api/commissions/:id/payment-proof",isAuthenticated,requirePaymentProofSuperAdmin,async(req,res)=>{
    try{
      const {rows}=await pool.query("SELECT file_name AS \"fileName\",mime_type AS \"mimeType\",effective_date::text AS \"effectiveDate\",created_at AS \"uploadedAt\",sha256 FROM public.commission_payment_proofs WHERE commission_id=$1",[req.params.id]);
      res.set("Cache-Control","private, no-store");return res.json({proof:rows[0]||null});
    }catch{return res.status(503).json({message:"No se pudo consultar el comprobante."});}
  });
  app.get("/api/commissions/:id/payment-proof/download",isAuthenticated,requirePaymentProofSuperAdmin,async(req,res)=>{
    try{
      const {rows}=await pool.query("SELECT file_name,mime_type,file_bytes FROM public.commission_payment_proofs WHERE commission_id=$1",[req.params.id]);
      if(!rows[0])return res.status(404).json({message:"Comprobante no encontrado."});
      res.set("Cache-Control","private, no-store");res.set("X-Content-Type-Options","nosniff");
      res.attachment(rows[0].file_name);res.type(rows[0].mime_type);return res.send(rows[0].file_bytes);
    }catch{return res.status(503).json({message:"No se pudo descargar el comprobante."});}
  });
  app.post("/api/commissions/:id/payment-proof",isAuthenticated,requirePaymentProofSuperAdmin,parseCommissionProof,async(req:any,res)=>{
    let proof;
    try{proof=validatePaymentProof(req.file,req.body?.effectiveDate);}catch(e){return res.status(400).json({message:(e as Error).message});}
    const actor=req.user?.claims?.sub||req.user?.id;
    const conn=await pool.connect().catch(()=>null);
    if(!conn)return res.status(503).json({message:"No fue posible guardar el comprobante."});
    try{
      await conn.query("BEGIN");
      const {rows}=await conn.query("SELECT status,payment_method FROM public.commissions WHERE id=$1 FOR UPDATE",[req.params.id]);
      if(!rows[0]||rows[0].status!=="paid"||rows[0].payment_method!=="manual"){await conn.query("ROLLBACK");return res.status(409).json({message:"Solo se permite adjuntar a una liquidación manual ya registrada."});}
      const saved=await conn.query(`INSERT INTO public.commission_payment_proofs(commission_id,file_name,mime_type,file_bytes,sha256,effective_date,uploaded_by)
        VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(commission_id) DO NOTHING RETURNING commission_id`,[req.params.id,proof.fileName,proof.mimeType,proof.bytes,proof.sha256,proof.effectiveDate,actor]);
      if(!saved.rowCount){await conn.query("ROLLBACK");return res.status(409).json({message:"Ya existe un comprobante. No se permite reemplazar evidencia histórica."});}
      await conn.query(`INSERT INTO public.commission_audit_logs(commission_id,performed_by,action,previous_status,new_status,details)
        VALUES($1,$2,'payment_proof_attached','paid','paid',$3::jsonb)`,[req.params.id,actor,JSON.stringify({sha256:proof.sha256,effectiveDate:proof.effectiveDate})]);
      await conn.query("COMMIT");return res.json({success:true});
    }catch{await conn.query("ROLLBACK").catch(()=>{});return res.status(503).json({message:"No fue posible guardar el comprobante."});}
    finally{conn.release();}
  });
}
