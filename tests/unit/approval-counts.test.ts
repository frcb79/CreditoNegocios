import { summarizeApprovalTargets } from "../../client/src/lib/approvalCounts";

describe("Aprobaciones: solicitudes únicas", () => {
  it("counts 30 financial alternatives as three applications", () => {
    const targets = Array.from({ length: 30 }, (_, i) => ({
      requestId: "request-" + Math.floor(i / 10), status: "pending_admin",
    }));
    expect(summarizeApprovalTargets(targets)).toMatchObject({
      pendingRequests: 3, pendingTargets: 30, actionableRequests: 3,
    });
  });
  it("does not count already dispersed or cancelled winners as pending", () => {
    expect(summarizeApprovalTargets([
      { requestId: "a", status: "dispersed", isWinner: true },
      { requestId: "b", status: "cancelled", isWinner: true },
    ])).toMatchObject({ winnerRequests: 0, actionableRequests: 0 });
  });
  it("counts a request only once in the sidebar even if both actions are pending", () => {
    expect(summarizeApprovalTargets([
      { requestId: "a", status: "selected_winner", isWinner: true },
      { requestId: "a", status: "pending_admin" },
      { requestId: "b", status: "pending_admin" },
    ])).toMatchObject({ pendingRequests: 2, winnerRequests: 1, actionableRequests: 2 });
  });
  it("handles an empty queue", () => {
    expect(summarizeApprovalTargets()).toMatchObject({ pendingRequests: 0, winnerRequests: 0, actionableRequests: 0 });
  });
});
