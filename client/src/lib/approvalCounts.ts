export interface ApprovalTargetCountInput {
  requestId: string;
  status: string;
  isWinner?: boolean | null;
}

export function summarizeApprovalTargets(targets: readonly ApprovalTargetCountInput[] = []) {
  const pending = targets.filter(t => t.status === "pending_admin");
  const winners = targets.filter(t => t.status === "selected_winner");
  const distinct = (rows: readonly ApprovalTargetCountInput[]) =>
    new Set(rows.map(t => t.requestId).filter(Boolean)).size;
  return {
    pendingRequests: distinct(pending),
    pendingTargets: pending.length,
    winnerRequests: distinct(winners),
    winnerTargets: winners.length,
    actionableRequests: distinct([...pending, ...winners]),
    approvedRequests: distinct(targets.filter(t => t.status === "approved")),
    sentRequests: distinct(targets.filter(t => t.status === "contact_initiated" || t.status === "sent")),
    returnedRequests: distinct(targets.filter(t => t.status === "returned_to_broker")),
  };
}
