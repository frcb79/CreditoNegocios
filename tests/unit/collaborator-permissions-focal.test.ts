import { describe,it,expect } from "vitest";
import { getEffectivePermissions } from "../../server/middleware/rbacMiddleware";
import { readFileSync } from "node:fs";
describe("collaborator isolation regression",()=>{
 it("does not inherit defaults when permission arrays are explicitly empty",()=>{
  expect(getEffectivePermissions({role:"broker",permissions:{modules:[],actions:[],scope:"network"}})).toEqual({modules:[],actions:[],scope:"own"});
 });
 it("broker role cannot receive global scope",()=>expect(getEffectivePermissions({role:"broker",permissions:{scope:"global"}}).scope).toBe("own"));
 it("persists the commercial faculty on creation and edits",()=>{
  const routes=readFileSync("server/routes.ts","utf8");
  expect(routes).toContain("canOriginate: data.role === 'owner' || data.canOriginate === true");
  expect(routes).toContain("data.role !== undefined || data.canOriginate !== undefined");
  for(const f of ["server/storage.ts","server/dbStorage.ts"])expect(readFileSync(f,"utf8")).toContain("canOriginate: params.internalRole === 'owner' || params.canOriginate === true");
 });
 it("uses the same broker-only projection for lists and details",()=>{
  const r=readFileSync("server/routes.ts","utf8");
  expect(r).toContain("brokerCommissionView(baseComm,userId)");
  expect(r).toContain("brokerCommissionView(detailedComm,userId)");
  expect(r).toContain("brokerCommissionView(copy,userId)");
 });
});