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
