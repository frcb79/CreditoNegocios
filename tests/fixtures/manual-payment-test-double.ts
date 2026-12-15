import type { IStorage } from "../../server/storage";
import type { Commission } from "../../shared/schema";
type Input=Parameters<NonNullable<IStorage["recordManualCommissionPayment"]>>[0];
// Only an HTTP test double. PostgreSQL ACID is verified separately by postgres-manual-payout.
export function installManualPaymentTestDouble(storage:IStorage){
 const previous=storage.recordManualCommissionPayment;
 storage.recordManualCommissionPayment=async (p:Input)=>{
  if(process.env.NODE_ENV!=="test") throw new Error("Test double forbidden");
  if(!p.proof?.bytes?.length) throw new Error("MANUAL_PAYOUT_MISSING_PROOF");
  const old=await storage.getCommission(p.commissionId);
  if(!old||old.status!=="approved")throw new Error("MANUAL_PAYOUT_NOT_APPROVED");
  const updated=await storage.updateCommission(p.commissionId,p.updates);
  if(!updated)throw new Error("MANUAL_PAYOUT_NOT_FOUND");
  await storage.createCommissionAuditLog({...p.audit,details:{...((p.audit.details as Record<string,unknown>)||{}),paymentProofSha256:p.proof.sha256}});
  return {commission:updated as Commission,alreadyPaid:false};
 };
 return ()=>{storage.recordManualCommissionPayment=previous;};
}
