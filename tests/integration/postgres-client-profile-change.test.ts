import pg from "pg";
import { pool } from "../../server/db";
import { changeClientProfile, PROFILE_RESET_COLUMNS } from "../../server/clientProfileChange";
import {prepareCorrectedProspect} from "../../server/prospectAutoMatching";
import { CLIENT_PROFILE_CHANGE_SCHEMA_SQL } from "../../server/clientProfileChangeSchema";
import { assertSafeIsolatedTestDatabase } from "../testDbSafety";

const url=process.env.TEST_DATABASE_URL;
if(url){assertSafeIsolatedTestDatabase(url);assertSafeIsolatedTestDatabase(process.env.DATABASE_URL);}
const pgDescribe=url?describe:describe.skip;
pgDescribe("Client profile correction against isolated PostgreSQL",()=>{
 let p:pg.Pool;
 const tables=["client_profile_changes","client_consent_challenges","client_consent_evidences","prospect_matching_evaluations","prospect_preapplications","commercial_marketing_leads","credit_submission_targets","credit_submission_requests","commercial_opportunities","commercial_audit_logs","client_credit_histories","documents","credits","clients","users"];
 beforeAll(async()=>{
  p=new pg.Pool({connectionString:url});
  for(const t of tables)await p.query("DROP TABLE IF EXISTS public."+t+" CASCADE");
  await p.query(`CREATE TABLE users(id varchar PRIMARY KEY,role varchar,status varchar,is_active boolean);
   INSERT INTO users VALUES('sa','super_admin','active',true),('b','broker','active',true);
   CREATE TABLE clients(id varchar PRIMARY KEY,broker_id varchar,tenant_id varchar,type varchar,rfc varchar,business_name varchar,first_name varchar,last_name varchar,curp varchar,legal_representative jsonb,nombre_comercial varchar,updated_at timestamp,${PROFILE_RESET_COLUMNS.map(c=>c+" text").join(",")});
   CREATE TABLE credits(client_id varchar);
   CREATE TABLE credit_submission_requests(id varchar,client_id varchar,status varchar);
   CREATE TABLE credit_submission_targets(request_id varchar,status varchar);
   CREATE TABLE commercial_opportunities(client_id varchar,converted_credit_id varchar,status varchar,initial_evidence_doc_url varchar,initial_evidence_validated_at timestamp);
   CREATE TABLE commercial_marketing_leads(id varchar PRIMARY KEY,owner_user_id varchar,tenant_id varchar);
   CREATE TABLE prospect_matching_evaluations(id varchar PRIMARY KEY,preapplication_id varchar,input_hash varchar,summary jsonb);
   CREATE TABLE prospect_preapplications(id varchar PRIMARY KEY,lead_id varchar,owner_user_id varchar,tenant_id varchar,client_id varchar,status varchar,profile_snapshot jsonb,financing_data jsonb,input_hash varchar,summary jsonb,details jsonb,catalog_hash varchar,evaluated_at timestamp,updated_at timestamp);
   CREATE TABLE documents(client_id varchar);
   CREATE TABLE client_credit_histories(client_id varchar);
   CREATE TABLE commercial_audit_logs(entity_type varchar,entity_id varchar,client_id varchar,broker_id varchar,performed_by varchar,action varchar,previous_state varchar,new_state varchar,metadata jsonb);
   INSERT INTO clients(id,broker_id,type,rfc,first_name,last_name,profiling_data) VALUES
   ('c1','b','fisica','ABCD010101A12','Persona','QA','old'),
   ('c2','b','fisica',null,'Otra','QA','old'),
   ('c3','b','fisica',null,'Tercera','QA','old'),
   ('c4','b','fisica',null,'Cuarta','QA','old');`);
  await p.query(CLIENT_PROFILE_CHANGE_SCHEMA_SQL);
 });
 afterAll(async()=>{if(p){for(const t of tables)await p.query("DROP TABLE IF EXISTS public."+t+" CASCADE");await p.end();}await pool.end();});
 const payload={expectedType:"fisica",newType:"fisica_empresarial",reason:"Error de captura",confirmed:true};
 test("PF to PFAE works before optional consent migration and archives previous profile",async()=>{
  await p.query(`INSERT INTO commercial_marketing_leads VALUES('lead1','b',NULL);
    INSERT INTO prospect_matching_evaluations VALUES('old-evaluation','p1','original','{"status":"under_review"}');
    INSERT INTO prospect_preapplications(id,lead_id,owner_user_id,client_id,status,profile_snapshot,financing_data,input_hash,summary,details,catalog_hash,evaluated_at)
    VALUES('p1','lead1','b','c1','evaluated','{"type":"fisica","ingresoAnual":12345}','{"product":"simple","amount":100000,"termMonths":36,"purpose":"Capital de trabajo"}','original','{"status":"under_review"}','{}','catalog',now())`);
  await expect(changeClientProfile("c1","sa",payload)).resolves.toMatchObject({id:"c1",type:"fisica_empresarial",invalidatedPreapplications:1});
  const pre=(await p.query("SELECT status,profile_snapshot,summary,details,input_hash,financing_data FROM prospect_preapplications WHERE id='p1'")).rows[0];
  expect(pre).toMatchObject({status:"awaiting_details",profile_snapshot:{type:"fisica_empresarial",profileCorrectionRequired:true},summary:null,details:null,financing_data:{amount:100000}});
  expect(pre.input_hash).not.toBe("original");
  const saved=(await p.query("SELECT previous_profile FROM client_profile_changes WHERE client_id='c1'")).rows[0].previous_profile;
  expect(saved.preliminaryEvaluations[0]).toMatchObject({id:"p1",input_hash:"original",summary:{status:"under_review"},profile_snapshot:{type:"fisica"}});
  expect((await p.query("SELECT type,broker_id,rfc,profiling_data FROM clients WHERE id='c1'")).rows[0]).toEqual({type:"fisica_empresarial",broker_id:"b",rfc:"ABCD010101A12",profiling_data:null});
  expect((await p.query("SELECT previous_profile FROM client_profile_changes WHERE client_id='c1'")).rows[0].previous_profile.profiling_data).toBe("old");
  expect((await p.query("SELECT count(*)::int AS n FROM commercial_audit_logs WHERE client_id='c1'")).rows[0].n).toBe(1);
  expect((await p.query("SELECT input_hash FROM prospect_matching_evaluations WHERE preapplication_id='p1'")).rows[0].input_hash).toBe("original");
  expect(await prepareCorrectedProspect("lead1","wrong","c1")).toBe(false);
  await p.query("UPDATE clients SET ingreso_anual='250000' WHERE id='c1'");
  expect(await prepareCorrectedProspect("lead1","b","c1")).toBe(true);
  const updated=(await p.query("SELECT status,profile_snapshot,input_hash FROM prospect_preapplications WHERE id='p1'")).rows[0];
  expect(updated.status).toBe("pending");
  expect(updated.profile_snapshot).toMatchObject({type:"fisica_empresarial",ingresoAnual:"250000"});
  expect(updated.profile_snapshot.profileCorrectionRequired).toBeUndefined();
  expect(updated.input_hash).not.toBe(pre.input_hash);
 });
 test("blocks non-admin and existing consent, independently of optional table availability",async()=>{
  await expect(changeClientProfile("c2","b",payload)).rejects.toMatchObject({status:403});
  await p.query("CREATE TABLE client_consent_evidences(client_id varchar); INSERT INTO client_consent_evidences VALUES('c2')");
  await expect(changeClientProfile("c2","sa",payload)).rejects.toMatchObject({status:409});
  expect((await p.query("SELECT type FROM clients WHERE id='c2'")).rows[0].type).toBe("fisica");
 });
 test("allows initial PF to PM with new identity and rejects prior formal matching",async()=>{
  const pm={...payload,newType:"persona_moral",fiscalIdentity:{rfc:"ABC010101A12",businessName:"Empresa QA",firstName:"",lastName:""}};
  await expect(changeClientProfile("c3","sa",pm)).resolves.toMatchObject({type:"persona_moral"});
  expect((await p.query("SELECT type,rfc,business_name,broker_id FROM clients WHERE id='c3'")).rows[0]).toEqual({type:"persona_moral",rfc:"ABC010101A12",business_name:"Empresa QA",broker_id:"b"});
  await p.query("INSERT INTO credit_submission_requests VALUES('r','c4','pending_admin'); INSERT INTO credit_submission_targets VALUES('r','pending_admin')");
  await expect(changeClientProfile("c4","sa",payload)).rejects.toMatchObject({status:409});
 });
});
