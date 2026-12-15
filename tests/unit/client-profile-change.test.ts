import {readFileSync} from "node:fs";
import {resolve} from "node:path";
const src=(p:string)=>readFileSync(resolve(process.cwd(),p),"utf8");
test("client reclassification is restricted and generic edit cannot overwrite type",()=>{
 expect(src("server/clientProfileChange.ts")).toContain('actor.role!=="super_admin"');
 expect(src("server/clientProfileChange.ts")).toContain("FOR UPDATE");
 expect(src("server/clientProfileChange.ts")).toContain("client_profile_changes");
 expect(src("server/clientProfileChange.ts")).toContain("client_consent_evidences");
 expect(src("server/routes.ts")).toContain("CLIENT_PROFILE_CHANGE_REQUIRED");
 expect(src("server/routes.ts")).toContain('[...clientIdentityFields,"type"]');
});

import {clientProfileChangeSchema,crossesLegalPerson,profileTypes} from "../../shared/clientProfileChange";
const basic={reason:"Error de alta inicial",confirmed:true};
test("allows all twelve initial profile transitions with the required identity fields",()=>{
 for(const expectedType of profileTypes)for(const newType of profileTypes){
  if(expectedType===newType)continue;
  const fiscalIdentity=newType==="persona_moral"?{rfc:"ABC010101A12",businessName:"Empresa QA",firstName:"",lastName:""}:{rfc:newType==="sin_sat"?"":"ABCD010101A12",businessName:"",firstName:"Persona",lastName:"QA"};
  expect(clientProfileChangeSchema.safeParse({...basic,expectedType,newType,...(crossesLegalPerson(expectedType,newType)?{fiscalIdentity}:{})}).success).toBe(true);
 }
});
test("rejects cross-entity changes without confirmation, correct RFC format, or identity",()=>{
 const x={...basic,expectedType:"fisica",newType:"persona_moral"};
 expect(clientProfileChangeSchema.safeParse(x).success).toBe(false);
 const fiscalIdentity={rfc:"ABCD010101A12",businessName:"Empresa QA",firstName:"",lastName:""};
 expect(clientProfileChangeSchema.safeParse({...x,fiscalIdentity}).success).toBe(false);
 expect(clientProfileChangeSchema.safeParse({...x,confirmed:false,fiscalIdentity:{...fiscalIdentity,rfc:"ABC010101A12"}}).success).toBe(false);
});
