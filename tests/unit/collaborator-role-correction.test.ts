import {describe,it,expect} from "vitest";
import {isMisclassifiedMasterCollaborator,correctedCollaboratorPermissions} from "../../server/brokerNetworkTransitionService";
import {transitionSchema} from "../../server/brokerNetworkTransitionRoutes";
describe("Corrección segura de colaboradores mal clasificados",()=>{
 const member={role:"member",tenantType:"master_broker"};
 it("permite sólo colaborador sin organización propia ni referencias",()=>{
  expect(isMisclassifiedMasterCollaborator("master_broker",[member],0,0)).toBe(true);
  expect(isMisclassifiedMasterCollaborator("master_broker",[{...member,role:"owner"}],0,0)).toBe(false);
  expect(isMisclassifiedMasterCollaborator("master_broker",[member],1,0)).toBe(false);
  expect(isMisclassifiedMasterCollaborator("master_broker",[member],0,1)).toBe(false);
  expect(isMisclassifiedMasterCollaborator("master_broker",[member,member],0,0)).toBe(false);
 });
 it("limita permisos a operaciones propias y niega comisiones sin originación",()=>{
  const p={scope:"global",modules:["dashboard","comisiones","red_brokers","reportes","aprobaciones"],actions:["view","manage_commissions","manage_users"]};
  expect(correctedCollaboratorPermissions(p,true)).toEqual({scope:"own",modules:["dashboard","comisiones"],actions:["view"]});
  expect(correctedCollaboratorPermissions(p,false)).toEqual({scope:"own",modules:["dashboard"],actions:["view"]});
 });
 it("exige destino al corregir el rol",()=>{
  expect(transitionSchema.safeParse({brokerId:"qa",action:"correct_collaborator",reason:"Corrección"}).success).toBe(false);
  expect(transitionSchema.safeParse({brokerId:"qa",action:"correct_collaborator",targetMasterBrokerId:"master",reason:"Corrección"}).success).toBe(true);
 });
});