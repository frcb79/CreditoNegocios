import type { Express } from "express";
import { z } from "zod";
import { pool } from "./db";
import { storage } from "./storage";
import { isAuthenticated } from "./auth";
import { evaluateProspectPreapplication, prepareCorrectedProspect } from "./prospectAutoMatching";

/** Read and retry are strictly bound to the actual logged-in lead owner. */
export function registerProspectAutoMatchingRoutes(app: Express) {
  const authorize=async(req:any) => {
    const userId=req.user?.claims?.sub || req.user?.id || req.dbUser?.id;
    if (!userId) return null;
    const user=await storage.getUser(userId);
    if (!user || !["broker","master_broker"].includes(user.role) ||
      user.isActive === false || user.status !== "active") return null;
    return user.id;
  };
  const leadParam=z.string().uuid();
  const superAdmin=async(req:any)=>{
    const id=req.user?.claims?.sub||req.user?.id||req.dbUser?.id;
    if(!id)return false;
    const u=await storage.getUser(id);
    return u?.role==="super_admin"&&u.status==="active"&&u.isActive!==false;
  };
  app.get("/api/admin/clients/:id/preapplications",isAuthenticated,async(req:any,res)=>{
    res.setHeader("Cache-Control","private, no-store");
    try{
      if(!await superAdmin(req))return res.status(403).json({message:"No autorizado"});
      const id=leadParam.safeParse(req.params.id);
      if(!id.success)return res.status(400).json({message:"Cliente inválido"});
      const found=await pool.query(`
        SELECT p.id,p.status,p.financing_data AS financing,p.summary,
          p.created_at AS "createdAt",p.evaluated_at AS "evaluatedAt",
          p.profile_snapshot->>'type' AS "profileType",
          COALESCE(p.profile_snapshot->>'profileCorrectionRequired','false')='true' AS "profileReviewRequired",
          concat_ws(' ',u.first_name,u.last_name) AS advisor,
          COALESCE((SELECT jsonb_agg(h ORDER BY h."evaluatedAt" DESC) FROM
            (SELECT e.evaluated_at AS "evaluatedAt",e.summary,
              e.input_hash=p.input_hash AND p.status='evaluated' AS current
             FROM public.prospect_matching_evaluations e WHERE e.preapplication_id=p.id
             ORDER BY e.evaluated_at DESC LIMIT 20) h),'[]'::jsonb) AS history
        FROM public.prospect_preapplications p JOIN public.users u ON u.id=p.owner_user_id
        WHERE p.client_id=$1 ORDER BY p.created_at DESC LIMIT 100`,[id.data]);
      return res.json(found.rows);
    }catch{return res.status(503).json({message:"No fue posible consultar evaluaciones"});}
  });
  app.post("/api/admin/clients/:id/preapplications/:preId/recalculate",isAuthenticated,async(req:any,res)=>{
    res.setHeader("Cache-Control","private, no-store");
    try{
      if(!await superAdmin(req))return res.status(403).json({message:"No autorizado"});
      if(!leadParam.safeParse(req.params.id).success||!leadParam.safeParse(req.params.preId).success||!z.object({confirmed:z.literal(true)}).strict().safeParse(req.body).success)
        return res.status(400).json({message:"Confirma la revisión del perfil corregido"});
      const p=(await pool.query("SELECT lead_id,owner_user_id FROM public.prospect_preapplications WHERE id=$1 AND client_id=$2",[req.params.preId,req.params.id])).rows[0];
      if(!p)return res.status(404).json({message:"Evaluación no encontrada"});
      if(!await prepareCorrectedProspect(p.lead_id,p.owner_user_id,req.params.id))return res.status(409).json({message:"Revisa el perfil y los datos de financiamiento antes de reevaluar"});
      return res.json({assessment:await evaluateProspectPreapplication(p.lead_id,p.owner_user_id)});
    }catch{return res.status(503).json({message:"No fue posible reevaluar el prospecto"});}
  });
  app.get("/api/commercial-resources/received/:id/preapplication",isAuthenticated,async(req:any,res)=>{
    res.setHeader("Cache-Control","private, no-store");
    try {
      const owner=await authorize(req);
      if(!owner) return res.status(403).json({message:"No autorizado"});
      const param=leadParam.safeParse(req.params.id);
      if(!param.success) return res.status(404).json({message:"Prospecto no encontrado"});
      const found=await pool.query(`
        SELECT p.id,p.lead_id AS "leadId",p.client_id AS "clientId",
          p.status,p.financing_data AS financing,p.summary,p.details,
          COALESCE(p.profile_snapshot->>'profileCorrectionRequired','false')='true' AS "profileReviewRequired",
          p.evaluated_at AS "evaluatedAt",p.created_at AS "createdAt"
        FROM public.prospect_preapplications p
        JOIN public.commercial_marketing_leads l ON l.id=p.lead_id
        WHERE p.lead_id=$1 AND l.owner_user_id=$2 AND p.owner_user_id=$2
          AND p.tenant_id IS NOT DISTINCT FROM l.tenant_id
      `,[param.data,owner]);
      if(!found.rows.length) return res.status(404).json({message:"Pre-solicitud aún no disponible"});
      return res.json(found.rows[0]);
    } catch { return res.status(503).json({message:"No fue posible revisar la pre-solicitud"}); }
  });
  app.post("/api/commercial-resources/received/:id/preapplication/retry",isAuthenticated,async(req:any,res)=>{
    res.setHeader("Cache-Control","private, no-store");
    try {
      const owner=await authorize(req);
      if(!owner) return res.status(403).json({message:"No autorizado"});
      const param=leadParam.safeParse(req.params.id);
      if(!param.success || !z.object({confirmed:z.literal(true).optional()}).strict().safeParse(req.body||{}).success)
        return res.status(400).json({message:"Solicitud inválida"});
      const found=await pool.query(`
        SELECT p.id,p.status,p.client_id,COALESCE(p.profile_snapshot->>'profileCorrectionRequired','false')='true' AS profile_review_required
        FROM public.prospect_preapplications p
        JOIN public.commercial_marketing_leads l ON l.id=p.lead_id
        WHERE p.lead_id=$1 AND l.owner_user_id=$2 AND p.owner_user_id=$2
          AND p.tenant_id IS NOT DISTINCT FROM l.tenant_id
      `,[param.data,owner]);
      if(!found.rows[0]) return res.status(404).json({message:"Pre-solicitud no encontrada"});
      if(found.rows[0].status==="awaiting_details"){
        if(!found.rows[0].profile_review_required)return res.status(409).json({message:"Primero solicita el producto, monto, plazo y destino"});
        if(req.body?.confirmed!==true||!found.rows[0].client_id||!await prepareCorrectedProspect(param.data,owner,found.rows[0].client_id))
          return res.status(409).json({message:"Revisa y confirma los datos del perfil corregido"});
      }
      if(found.rows[0].status==="identity_review") {
        // The advisor must explicitly link a reviewed client they own.
        // Never infer a client identity from an open public link.
        const verified=await pool.query(`
          SELECT l.linked_client_id FROM public.commercial_marketing_leads l
          JOIN public.clients c ON c.id=l.linked_client_id
          JOIN public.prospect_preapplications p ON p.lead_id=l.id
          WHERE l.id=$1 AND l.owner_user_id=$2 AND p.owner_user_id=$2
            AND c.broker_id=$2 AND c.tenant_id IS NOT DISTINCT FROM p.tenant_id
            AND l.tenant_id IS NOT DISTINCT FROM p.tenant_id
        `,[param.data,owner]);
        const clientId=verified.rows[0]?.linked_client_id;
        if(!clientId) return res.status(409).json({message:"Primero vincula el cliente a tu ficha después de revisar identidad"});
        await pool.query(`
          UPDATE public.prospect_preapplications SET client_id=$3,status='pending',updated_at=NOW()
          WHERE lead_id=$1 AND owner_user_id=$2 AND status='identity_review'
            AND client_id IS NULL
        `,[param.data,owner,clientId]);
      }
      const assessment=await evaluateProspectPreapplication(param.data,owner);
      return res.json({assessment});
    }catch{return res.status(503).json({message:"No fue posible realizar la evaluación"});}
  });
}
