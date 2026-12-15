import { validatePaymentProof } from "../../server/commissionPaymentProof";
const now=new Date("2026-12-15T18:00:00Z");
const file={originalname:"receipt.pdf",mimetype:"application/pdf",buffer:Buffer.from("%PDF-test")};
test("proof requires validated bytes and date",()=>{
 expect(validatePaymentProof(file,"2026-12-15",now).sha256).toHaveLength(64);
 expect(()=>validatePaymentProof(undefined,"2026-12-15",now)).toThrow();
 expect(()=>validatePaymentProof({...file,buffer:Buffer.from("<svg/>")},"2026-12-15",now)).toThrow();
 expect(()=>validatePaymentProof(file,"2026-12-16",now)).toThrow();
 expect(()=>validatePaymentProof(file,"2026-02-30",now)).toThrow();
});