import fs from "fs";
import path from "path";

const repoRoot = path.resolve(__dirname, "..", "..");
const readRepo = (relPath: string) => fs.readFileSync(path.join(repoRoot, relPath), "utf8");

describe("UX/UI V1.0 parity, legal preservation, and security guardrails", () => {
  it("preserves verbatim legal consent text, OTP verification, revocation, and receipt download in ClientConsentPage", () => {
    const src = readRepo("client/src/pages/ClientConsentPage.tsx");

    expect(src).toContain("He leído el documento íntegro y <strong>autorizo expresamente</strong> la transferencia de este expediente exclusivamente a la financiera indicada y para la finalidad especificada.");
    expect(src).toContain("/request-otp");
    expect(src).toContain("/verify-otp");
    expect(src).toContain("/revoke/request-otp");
    expect(src).toContain("/revoke/verify-otp");
    expect(src).toContain("/comprobante");
    expect(src).toContain('credentials:"omit"');
    expect(src).toContain("InputOTP");
    expect(src).toContain('data-testid="checkbox-client-consent"');
    expect(src).toContain('data-testid="button-request-client-otp"');
    expect(src).toContain('data-testid="input-client-consent-otp"');
    expect(src).toContain('data-testid="button-verify-client-consent"');
    expect(src).toContain('data-testid="button-request-revocation"');
    expect(src).toContain('data-testid="input-revocation-otp"');
  });

  it("never exposes financial institution names or internal commercial terms in ProspectEvaluationResult", () => {
    const src = readRepo("client/src/components/Clients/ProspectEvaluationResult.tsx");

    expect(src).not.toContain("financialInstitutionName");
    expect(src).not.toContain("commissionRate");
    expect(src).not.toContain("interestRate");
    expect(src).not.toContain("sobretasa");
    expect(src).toContain('data-testid="public-anonymous-matching"');
  });

  it("removes the placeholder 'Solicitar Adelanto' button across all roles in Commissions without altering payout workflows", () => {
    const src = readRepo("client/src/pages/Commissions.tsx");

    expect(src).not.toContain("Solicitar Adelanto");
    expect(src).not.toContain("Próximamente: Sistema de adelanto");
    // Ensure core commission operations remain intact
    expect(src).toContain("/api/commissions");
    expect(src).toContain("CommissionOfferSchemesModal");
    expect(src).toContain("MyCommissionRatesModal");
  });

  it("relocates QuickActionsGrid ('Próximamente') from Dashboard to HelpCenterPage", () => {
    const dashboardSrc = readRepo("client/src/pages/Dashboard.tsx");
    const helpCenterSrc = readRepo("client/src/pages/HelpCenterPage.tsx");

    expect(dashboardSrc).not.toContain("QuickActionsGrid");
    expect(helpCenterSrc).toContain("QuickActionsGrid");
  });

  it("wires contextual navigation from Dashboard Pipeline/Notifications to Credits and Clients", () => {
    const dashboardSrc = readRepo("client/src/pages/Dashboard.tsx");
    const clientsSrc = readRepo("client/src/pages/Clients.tsx");
    const pipelineSrc = readRepo("client/src/components/Dashboard/CreditPipeline.tsx");
    const creditListSrc = readRepo("client/src/components/Credits/CreditList.tsx");

    expect(dashboardSrc).toContain("/clientes?new=1");
    expect(clientsSrc).toContain("params.get('new') === '1'");
    expect(pipelineSrc).toContain("/creditos?stage=");
    expect(pipelineSrc).toContain("/creditos?open=");
    expect(creditListSrc).toContain('get("stage")');
    expect(creditListSrc).toContain('get("open")');
  });

  it("formats purpose enums and MXN amounts in PendingRequests and preserves all approval/rejection flows", () => {
    const src = readRepo("client/src/pages/PendingRequests.tsx");

    expect(src).toContain("formatPurposeLabel");
    expect(src).toContain("formatMxnAmount");
    expect(src).toContain("Capital de trabajo");
    expect(src).toContain('data-testid="text-pending-count"');
    expect(src).toContain('data-testid="text-winner-count"');
    expect(src).toContain("{sentCount}");
    expect(src).toContain("{approvedCount}");
    expect(src).toContain("{returnedCount}");
    expect(src).toContain("{submissionEntries.length}");
  });

  it("preserves all Commercial Mail Manager testids, automation hooks, and 'Nombre' label contract", () => {
    const draftsSrc = readRepo("client/src/components/CommercialMailDrafts.tsx");
    const plansSrc = readRepo("client/src/components/CommercialMailPlans.tsx");
    const testsSrc = readRepo("client/src/components/CommercialMailTests.tsx");

    expect(draftsSrc).toContain('data-testid="commercial-mail-drafts"');
    expect(draftsSrc).toContain('data-testid={"mail-panel-"+tab.id}');
    expect(draftsSrc).toContain(">Nombre<Input");
    expect(plansSrc).toContain("/preflight");
    expect(plansSrc).toContain("/approve");
    expect(plansSrc).toContain("/cancel");
    expect(testsSrc).toContain("/api/admin/commercial-mail-tests");
  });

  it("ships official DESIGN.md V1.0 at repository root", () => {
    const designMd = readRepo("DESIGN.md");
    expect(designMd).toContain("#1f476b");
    expect(designMd).toContain("#05478a");
    expect(designMd).toContain("#007f68");
    expect(designMd).toContain("tabular-nums");
  });
});
