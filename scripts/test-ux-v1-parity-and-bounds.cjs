#!/usr/bin/env node
"use strict";
/**
 * Reproducible UX/UI V1.0 verification against the compiled production bundle (dist/public).
 * Verifies:
 *  1. Forensic overflow-x:clip audit (no silently clipped buttons, columns, menus, modals, or inputs).
 *  2. 10 mandatory widths (320..1920px) + short heights (1280x600, 1440x720).
 *  3. Interactive functional parity across Dashboard, Clients, Credits, Approvals, Commissions,
 *     Commercial Mail Manager, Help Center, Sidebar persistence, RBAC direct-URL denial,
 *     Public OTP authorization E2E, and Public Prospect anonymous evaluation privacy.
 */
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { chromium } = require("@playwright/test");

const distDir = path.resolve("dist/public");
assert(fs.existsSync(path.join(distDir, "index.html")), "dist/public/index.html missing — run npm run build:client first");

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".woff2": "font/woff2",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

const nowIso = "2026-12-05T14:00:00.000Z";
const futureIso = "2026-12-12T18:00:00.000Z";

const users = {
  broker: { id: "syn-b", email: "broker@demo.test", firstName: "Sofía", lastName: "Mendoza (Demo)", role: "broker", status: "active", permissions: {}, memberships: [{ role: "member", canOriginate: true }] },
  master_broker: { id: "syn-m", email: "master@demo.test", firstName: "Carlos", lastName: "Ramírez (Demo)", brandName: "Red Demo", role: "master_broker", status: "active", permissions: {}, memberships: [{ role: "owner", canOriginate: true }] },
  admin: { id: "syn-a", email: "admin@demo.test", firstName: "Mesa", lastName: "Control (Demo)", role: "admin", status: "active", permissions: {} },
  super_admin: { id: "syn-sa", email: "sa@demo.test", firstName: "Dirección", lastName: "Operativa (Demo)", role: "super_admin", status: "active", permissions: {} },
};

const clients = [
  { id: "c1", type: "persona_moral", businessName: "Manufacturas Alfa Demo S.A. de C.V.", rfc: "MAD200101AB1", email: "contacto@alfademo.test", phone: "5510001001", industry: "Manufactura", createdAt: nowIso, updatedAt: nowIso, commercialRelationshipStatus: "active", lastValidCommercialActivityAt: nowIso, brokerId: "syn-b", broker: users.broker },
  { id: "c2", type: "fisica_empresarial", firstName: "Laura", lastName: "Paredes Demo", rfc: "PAL880202CD2", email: "laura@demo.test", phone: "3310002002", industry: "Comercio", createdAt: nowIso, updatedAt: nowIso, commercialRelationshipStatus: "active", lastValidCommercialActivityAt: "2026-10-01T12:00:00.000Z", brokerId: "syn-b", broker: users.broker },
];

const subs = [
  { id: "s1", clientId: "c1", brokerId: "syn-b", requestedAmount: "2500000", purpose: "capital_trabajo", status: "pending_admin", createdAt: nowIso, updatedAt: nowIso, client: clients[0], broker: users.broker, productTemplate: { id: "pt1", name: "Crédito Simple Empresarial" }, targets: [{ id: "t1", financialInstitutionId: "fi1", status: "proposal_received", institution: { id: "fi1", name: "Financiera Demo Uno" }, institutionProposal: { approvedAmount: 2400000, interestRate: 18.5, term: 36 } }] },
  { id: "s2", clientId: "c2", brokerId: "syn-b", requestedAmount: "850000", purpose: "adquisicion_activos", status: "approved", createdAt: nowIso, updatedAt: nowIso, client: clients[1], broker: users.broker, productTemplate: { id: "pt2", name: "Arrendamiento Puro" }, targets: [{ id: "t2", financialInstitutionId: "fi2", status: "selected_winner", isWinner: true, institution: { id: "fi2", name: "Banco Demo Dos" }, institutionProposal: { approvedAmount: 850000, interestRate: 16.2, term: 48 } }] },
];

const commissions = [
  { id: "com1", creditId: "cr1", amount: "48000", grossAmount: "72000", status: "pending", createdAt: nowIso, client: clients[0], financialInstitution: { name: "Financiera Demo Uno" }, broker: users.broker, economics: { baseDisbursedAmount: 2400000, networkRate: 2.5, brokerRate: 2.0, platformShare: 12000 } },
  { id: "com2", creditId: "cr2", amount: "17000", grossAmount: "25500", status: "paid", createdAt: nowIso, paidAt: nowIso, client: clients[1], financialInstitution: { name: "Banco Demo Dos" }, broker: users.broker, economics: { baseDisbursedAmount: 850000, networkRate: 2.5, brokerRate: 2.0, platformShare: 4250 } },
];

async function mockApi(page, role) {
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname;
    const method = req.method();
    const json = (o, s = 200) => route.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(o) });

    if (p === "/api/auth/user") return role ? json(users[role]) : json({ message: "Unauthorized" }, 401);
    if (p === "/api/legal/terminos" || p === "/api/legal/aviso") return json({ version: "1.0", title: "Legal", content: "Texto legal de prueba." });
    if (p.startsWith("/api/legal/formalization")) return json({ formalized: true, required: false, pendingDocuments: [] });
    if (p === "/api/notifications") return method === "GET" ? json([{ id: "n1", type: "credit_approved", title: "Solicitud aprobada", message: "Manufacturas Alfa Demo avanzó a visto bueno.", isRead: false, createdAt: nowIso }]) : json({ ok: true });
    if (p.startsWith("/api/notifications/")) return json({ ok: true });
    if (p === "/api/dashboard/metrics") return json({ role, broker: { pipelineRequests: 7, disbursedCredits: 4, disbursedVolume: 9450000, commissionsPaid: 142000, commissionsPending: 65000, commissionsPendingCount: 2, commissionsTotal: 207000, avgTicket: 2362500 }, masterBroker: { activeBrokers: 12, networkPipeline: 19, directPipeline: 4, networkDisbursedVolume: 28500000, networkDisbursedCredits: 11 }, admin: { totalPipeline: 42, totalDisbursed: 26, totalDisbursedVolume: 84200000, activeBrokers: 48, activeMasterBrokers: 6, pendingInvitations: 5, publishedOffers: 34, activeFinancialInstitutions: 18, totalClients: 164, newProspectsMonth: 23, avgTicket: 3238461, commissionsPendingTotal: 312000, commissionsPendingCount: 9 }, trend: { pipeline: { deltaPct: 14.3, isPositive: true }, disbursedVolume: { deltaPct: 8.5, isPositive: true } } });
    if (p === "/api/dashboard/pipeline") return json({ pipeline: { en_revision: 5, validacion: 3, aprobacion: 2, por_firmar: 1, dispersion: 2 }, recentCases: [{ id: "s1", clientName: "Manufacturas Alfa Demo S.A. de C.V.", amount: "2500000", status: "pending_admin", updatedAt: nowIso, sourceType: "submission" }] });
    if (p === "/api/clients") return json(clients);
    if (p === "/api/clients/c1") return json(clients[0]);
    if (p === "/api/credit-submissions") return json(subs);
    if (p === "/api/credit-submissions/s1") return json(subs[0]);
    if (p === "/api/credit-submissions/s1/matching") return json({ matches: [], summary: {} });
    if (p === "/api/credit-submission-targets") return json(subs.flatMap((s) => s.targets.map((t) => ({ ...t, requestId: s.id, request: s, client: s.client, broker: users.broker, productTemplate: s.productTemplate }))));
    if (p === "/api/financial-institutions") return json([{ id: "fi1", name: "Financiera Demo Uno", type: "sofom", isActive: true, activeOffersCount: 4 }]);
    if (p === "/api/commissions") return json(commissions);
    if (p === "/api/users") return json(Object.values(users));
    if (p === "/api/admin/activity-audit") return json({ logs: [{ id: "l1", action: "login_success", newState: "success", createdAt: nowIso, metadata: { actorName: "Dirección Operativa", actorEmail: "sa@demo.test", actorRole: "super_admin", route: "/api/auth/login" } }], hasMore: false, nextOffset: 1 });
    if (p === "/api/admin/commercial-mail-drafts") return json([{ id: "draft-1", revision: 2, updatedAt: nowIso, content: { name: "Reactivación Brokers Q4", audience: "registered_no_requests", recipientIds: ["syn-b"], steps: [{ day: 1, subject: "Tu panel está listo", body: "Hola {{nombre}}", cta: "login" }] } }]);
    if (p === "/api/admin/commercial-mail-drafts/recipients") return json({ recipients: [{ id: "syn-b", email: "broker@demo.test", firstName: "Sofía", lastName: "Mendoza", role: "broker", registered: true, hasActivity: false }] });
    if (p === "/api/admin/commercial-mail-plans") return json({ dispatchEnabled: true, plans: [{ id: "p1", draftId: "draft-1", revision: 2, startsAt: futureIso, state: "planned", name: "Reactivación Brokers Q4", audience: "registered_no_requests", recipientCount: 18, jobCount: 36, approved: false, sentCount: 0, uncertainCount: 0, skippedCount: 0 }] });
    if (p === "/api/admin/commercial-mail-tests") return json({ enabled: true, recipients: ["qa@creditonegocios.test"], history: [] });
    if (p === "/api/operational-rules/current") return json({ version: { id: "r1", version: "1.0", title: "Reglas de Operación", summary: "Normativa vigente.", contentMarkdown: "Contenido.", effectiveDate: "2026-01-01", isCurrent: true, requiresAcknowledgment: false, createdAt: nowIso }, acknowledged: true });
    if (p === "/api/help/articles") return json([{ id: "a1", slug: "alta-cliente", title: "Cómo dar de alta un cliente", summary: "Guía rápida.", category: "operacion", contentMarkdown: "Paso 1...", updatedAt: nowIso }]);
    if (p === "/api/help/categories") return json([{ id: "operacion", name: "Operación Comercial", count: 1 }]);
    if (p === "/api/client-consent/demo-consent-token" && method === "GET") return json({ signerName: "Roberto García Demo", signerCapacity: "legal_representative", document: "AUTORIZACIÓN DE TRÁMITE Y CONSULTA\n\nTexto legal íntegro de prueba.", expiresAt: futureIso, signed: false, revoked: false });
    if (p === "/api/client-consent/demo-consent-token/request-otp" && method === "POST") return json({ success: true });
    if (p === "/api/client-consent/demo-consent-token/verify-otp" && method === "POST") return json({ success: true, message: "Autorización registrada." });
    if (p === "/api/public/prospect-completion/demo-token" && method === "GET") return json({ advisorName: "Sofía Mendoza (Demo)", privacyVersion: "1.0" });
    if (p === "/api/public/prospect-completion/demo-token" && method === "POST") return json({ success: true, advisorName: "Sofía Mendoza (Demo)", assessment: { status: "possible_options", institutionCount: 4, identifiedInstitutionCount: 4, evaluatedInstitutionCount: 12, reviewedOffers: 18, message: "Detectamos alternativas alineadas a tu perfil.", criteria: { matched: ["Antigüedad", "Facturación"], toReview: ["Garantía"], notMatched: [] } } });
    return json([]);
  });
}

async function assertNoSilentClip(page, contextLabel) {
  const res = await page.evaluate(() => {
    const vw = window.innerWidth;
    const ovf = document.documentElement.scrollWidth - vw;
    const nestedLabels = document.querySelectorAll("label label").length;
    const hasScrollableAncestor = (el) => {
      let p = el.parentElement;
      while (p && p !== document.documentElement) {
        const ovx = getComputedStyle(p).overflowX;
        if ((ovx === "auto" || ovx === "scroll") && p.scrollWidth > p.clientWidth + 2) return true;
        p = p.parentElement;
      }
      return false;
    };
    const silentClips = [];
    for (const el of document.querySelectorAll('button, a, input:not([type="hidden"]), select, [role="tab"], [role="menuitem"], th, td')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const st = getComputedStyle(el);
      if (st.visibility === "hidden" || st.opacity === "0") continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      if (r.right <= vw + 2 && r.left >= -2) continue;
      if (hasScrollableAncestor(el)) continue;
      silentClips.push({ tag: el.tagName, text: (el.innerText || el.getAttribute("aria-label") || el.dataset?.testid || "").trim().slice(0, 40), left: Math.round(r.left), right: Math.round(r.right), vw });
    }
    return { ovf, nestedLabels, silentClips };
  });
  assert(res.ovf <= 1, `${contextLabel}: horizontal overflow=${res.ovf}`);
  assert.equal(res.nestedLabels, 0, `${contextLabel}: nestedLabels=${res.nestedLabels}`);
  assert.equal(res.silentClips.length, 0, `${contextLabel}: silent overflow-x clips=${JSON.stringify(res.silentClips.slice(0, 4))}`);
}

async function newCleanContext(browser, viewport) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(() => {
    for (const id of ["syn-b", "syn-m", "syn-a", "syn-sa"]) {
      localStorage.setItem(`cn_tour_v1_completed_${id}`, "true");
      localStorage.setItem(`user_tour_completed_${id}`, "true");
      localStorage.setItem(`brokerQuickStart:dismissed:${id}`, "true");
    }
  });
  return ctx;
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  const fp = path.join(distDir, urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, ""));
  const target = fs.existsSync(fp) && fs.statSync(fp).isFile() ? fp : path.join(distDir, "index.html");
  res.writeHead(200, { "Content-Type": mime[path.extname(target).toLowerCase()] || "application/octet-stream" });
  fs.createReadStream(target).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });

  try {
    // 1. 10 mandatory widths + 2 short heights: bounds, sidebar width, zero silent clips
    const viewports = [
      { width: 320, height: 568, sbW: 0 },
      { width: 360, height: 640, sbW: 0 },
      { width: 375, height: 812, sbW: 0 },
      { width: 390, height: 844, sbW: 0 },
      { width: 768, height: 1024, sbW: 0 },
      { width: 1024, height: 768, sbW: 64 },
      { width: 1280, height: 720, sbW: 240 },
      { width: 1280, height: 600, sbW: 240 },
      { width: 1366, height: 768, sbW: 240 },
      { width: 1440, height: 900, sbW: 240 },
      { width: 1440, height: 720, sbW: 240 },
      { width: 1920, height: 1080, sbW: 240 },
    ];
    for (const vp of viewports) {
      const ctx = await newCleanContext(browser, { width: vp.width, height: vp.height });
      const page = await ctx.newPage();
      await mockApi(page, "broker");
      await page.goto(baseUrl + "/", { waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-testid="metrics-grid"]');
      await assertNoSilentClip(page, `Dashboard ${vp.width}x${vp.height}`);
      if (vp.sbW > 0) {
        const sbW = await page.evaluate(() => Math.round(document.querySelector(".cn-workspace > div.lg\\:flex").getBoundingClientRect().width));
        assert.equal(sbW, vp.sbW, `Sidebar width at ${vp.width}px`);
      }
      await ctx.close();
    }
    console.log("PASS 12/12 viewports (10 widths + 2 short heights): zero overflow, zero silent clips, exact sidebar widths");

    // 1b. Sticky Desktop Sidebar + Fixed Header + Independent Sidebar Scroll + Zero Double Scrollbars (short-height laptops & desktop)
    {
      const manySubs = Array.from({ length: 12 }, (_, i) => ({
        id: `s-tall-${i}`, clientId: "c1", brokerId: "syn-sa", requestedAmount: String(1500000 + i * 100000),
        purpose: "capital_trabajo", status: "pending_admin", createdAt: nowIso, updatedAt: nowIso,
        client: clients[0], broker: users.super_admin, productTemplate: { id: "pt1", name: "Crédito Simple" },
        targets: [{ id: `t-tall-${i}`, financialInstitutionId: "fi1", status: "pending_admin", institution: { id: "fi1", name: "Financiera Demo Uno" } }],
      }));
      for (const vp of [{ width: 1280, height: 600 }, { width: 1366, height: 768 }, { width: 1440, height: 720 }, { width: 1024, height: 768 }]) {
        const ctx = await newCleanContext(browser, vp);
        const page = await ctx.newPage();
        await mockApi(page, "super_admin");
        await page.route("**/api/credit-submission-targets**", (route) =>
          route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(manySubs.flatMap((s) => s.targets.map((t) => ({ ...t, requestId: s.id, request: s, client: s.client, broker: users.super_admin, productTemplate: s.productTemplate })))) })
        );
        await page.goto(baseUrl + "/solicitudes-pendientes", { waitUntil: "domcontentloaded" });
        await page.waitForSelector('[data-testid="desktop-sidebar"]');
        await page.waitForTimeout(300);
        const scrollAudit = await page.evaluate(() => {
          const vh = window.innerHeight;
          const main = document.querySelector("main");
          const docScrollable = document.documentElement.scrollHeight > vh + 5;
          const mainScrollable = main ? main.scrollHeight > main.clientHeight + 5 : false;
          window.scrollTo(0, 450);
          const sb = document.querySelector('[data-testid="desktop-sidebar"]');
          const hdr = document.querySelector("header");
          const nav = sb.querySelector("nav.cn-sidebar-nav");
          const logout = sb.querySelector('[data-testid="nav-logout"]');
          const sbRect = sb.getBoundingClientRect();
          const hdrRect = hdr.getBoundingClientRect();
          const logoutRect = logout.getBoundingClientRect();
          const navCanScroll = nav.scrollHeight > nav.clientHeight + 2;
          let navIndependent = !navCanScroll;
          if (navCanScroll) {
            const beforeY = window.scrollY;
            nav.scrollTop = 100;
            navIndependent = nav.scrollTop > 20 && window.scrollY === beforeY;
          }
          return {
            scrollY: Math.round(window.scrollY),
            doubleScrollbar: docScrollable && mainScrollable,
            sbPos: getComputedStyle(sb).position,
            sbTop: Math.round(sbRect.top),
            sbH: Math.round(sbRect.height),
            vh,
            hdrTop: Math.round(hdrRect.top),
            logoutVisible: logoutRect.top >= 0 && logoutRect.bottom <= vh + 1,
            navIndependent,
          };
        });
        assert(scrollAudit.scrollY > 100, `Expected page to scroll at ${vp.width}x${vp.height}`);
        assert.equal(scrollAudit.doubleScrollbar, false, `Double vertical scrollbar at ${vp.width}x${vp.height}`);
        assert.equal(scrollAudit.sbPos, "sticky", `Desktop sidebar must be sticky at ${vp.width}x${vp.height}`);
        assert.equal(scrollAudit.sbTop, 0, `Desktop sidebar must stay pinned at top=0 after scroll`);
        assert(Math.abs(scrollAudit.sbH - scrollAudit.vh) <= 2, `Desktop sidebar height must match viewport`);
        assert.equal(scrollAudit.hdrTop, 0, `Top header must stay pinned at top=0 after scroll`);
        assert.equal(scrollAudit.logoutVisible, true, `Sidebar bottom actions must stay visible at ${vp.width}x${vp.height}`);
        assert.equal(scrollAudit.navIndependent, true, `Sidebar nav must scroll independently when overflowing`);
        await ctx.close();
      }
      // Mobile drawer preservation check at 375x812
      const mCtx = await newCleanContext(browser, { width: 375, height: 812 });
      const mPage = await mCtx.newPage();
      await mockApi(mPage, "broker");
      await mPage.goto(baseUrl + "/", { waitUntil: "domcontentloaded" });
      await mPage.waitForSelector('[data-testid="button-open-sidebar"]');
      await mPage.click('[data-testid="button-open-sidebar"]');
      await mPage.locator('[role="dialog"][aria-label="Menú de navegación"]').waitFor({ state: "visible" });
      await mPage.keyboard.press("Escape");
      await mCtx.close();
    }
    console.log("PASS fixed sidebar, fixed header, independent sidebar nav scroll, zero double scrollbars (including 1280x600 / 1366x768 / 1440x720) & mobile drawer");

    // 2. Interactive Parity: Sidebar persistence + Dashboard contextual navigation + Help Center relocation
    {
      const ctx = await newCleanContext(browser, { width: 1440, height: 900 });
      const page = await ctx.newPage();
      await mockApi(page, "broker");
      await page.goto(baseUrl + "/", { waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-testid="button-toggle-sidebar"]');
      assert.equal(await page.locator('[data-testid="upcoming-features-card"]').count(), 0, "QuickActionsGrid must not render on Dashboard");
      await page.click('[data-testid="button-toggle-sidebar"]');
      await page.waitForFunction(() => Math.round(document.querySelector(".cn-workspace > div.lg\\:flex").getBoundingClientRect().width) === 64, { timeout: 5000 });
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-testid="button-toggle-sidebar"]');
      await page.waitForFunction(() => Math.round(document.querySelector(".cn-workspace > div.lg\\:flex").getBoundingClientRect().width) === 64, { timeout: 5000 });
      await page.click('[data-testid="button-toggle-sidebar"]');
      await page.waitForFunction(() => Math.round(document.querySelector(".cn-workspace > div.lg\\:flex").getBoundingClientRect().width) === 240, { timeout: 5000 });

      // + Nuevo Cliente -> /clientes?new=1 opens modal inside viewport bounds
      await page.click('[data-testid="header-action-button"]');
      const dlg = page.locator('[role="dialog"][data-state="open"]');
      await dlg.waitFor({ state: "visible" });
      const box = await dlg.boundingBox();
      assert(box && box.x >= -2 && box.x + box.width <= 1442, "NewOpportunityTypeModal must fit viewport");
      await page.keyboard.press("Escape");

      // Pipeline stage click -> /creditos?stage=en_revision with clearable pill
      await page.goto(baseUrl + "/", { waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-testid="pipeline-count-0"]');
      await page.click('[data-testid="pipeline-count-0"]');
      await page.waitForSelector('[data-testid="active-stage-filter"]');
      await assertNoSilentClip(page, "Credits filtered by stage");

      // Help Center hosts relocated QuickActionsGrid
      await page.goto(baseUrl + "/ayuda", { waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-testid="upcoming-features-card"]');
      await ctx.close();
    }
    console.log("PASS interactive Dashboard, Sidebar persistence, Clients modal, Credits contextual filter, Help Center");

    // 3. Interactive Parity: Approvals, Commissions (no Solicitar Adelanto + zero clips), Commercial Mail Manager
    {
      const ctx = await newCleanContext(browser, { width: 1440, height: 900 });
      const page = await ctx.newPage();
      await mockApi(page, "super_admin");

      await page.goto(baseUrl + "/solicitudes-pendientes", { waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-testid="text-pending-count"]');
      const appText = await page.evaluate(() => document.body.innerText);
      assert(appText.includes("Capital de trabajo"), "Purpose enum must be formatted");
      assert(appText.includes("$2,500,000 MXN"), "Amount must be formatted as MXN");
      await assertNoSilentClip(page, "Approvals 1440px");

      await page.goto(baseUrl + "/comisiones", { waitUntil: "domcontentloaded" });
      await page.waitForSelector(".cn-commission-table");
      assert(!(await page.evaluate(() => document.body.innerText.includes("Solicitar Adelanto"))), "Solicitar Adelanto must be removed");
      await assertNoSilentClip(page, "Commissions Super Admin 1440px");
      await page.click('[data-testid="commission-com1"]');
      await page.locator('[role="dialog"][data-state="open"]').waitFor({ state: "visible" });
      await page.keyboard.press("Escape");

      await page.goto(baseUrl + "/admin/auditoria", { waitUntil: "domcontentloaded" });
      await page.click('[data-testid="audit-tab-email"]');
      await page.waitForSelector('[data-testid="commercial-mail-drafts"]');
      await page.click('[data-testid="mail-panel-audience"]');
      await page.getByText("Nombre", { exact: true }).locator("input").fill("Campaña QA");
      await page.click('[data-testid="mail-panel-content"]');
      await page.click('[data-testid="mail-panel-audience"]');
      assert.equal(await page.getByText("Nombre", { exact: true }).locator("input").inputValue(), "Campaña QA");
      await page.click('[data-testid="mail-panel-calendar"]');
      await page.getByText("Calendario de campañas").waitFor({ state: "visible" });
      await page.click('[data-testid="mail-panel-tests"]');
      await page.getByText("Envío de prueba").waitFor({ state: "visible" });
      await assertNoSilentClip(page, "Commercial Mail Manager 1440px");
      await ctx.close();
    }
    console.log("PASS interactive Approvals, Commissions, and Commercial Mail Manager");

    // 4. Security: RBAC direct-URL denial (Broker & Admin)
    {
      const bCtx = await newCleanContext(browser, { width: 1280, height: 800 });
      const bPage = await bCtx.newPage();
      await mockApi(bPage, "broker");
      for (const routePath of ["/admin/auditoria", "/solicitudes-pendientes", "/reportes", "/importacion-masiva", "/red-brokers"]) {
        await bPage.goto(baseUrl + routePath, { waitUntil: "domcontentloaded" });
        await bPage.getByText("No tienes permisos para ver esta sección").waitFor({ state: "visible", timeout: 8000 });
      }
      await bCtx.close();

      const aCtx = await newCleanContext(browser, { width: 1280, height: 800 });
      const aPage = await aCtx.newPage();
      await mockApi(aPage, "admin");
      await aPage.goto(baseUrl + "/admin/auditoria", { waitUntil: "domcontentloaded" });
      await aPage.getByText("No tienes permisos para ver esta sección").waitFor({ state: "visible", timeout: 8000 });
      await aCtx.close();
    }
    console.log("PASS RBAC direct-URL denial (Broker 5/5 + Admin 1/1)");

    // 5. Public OTP E2E + Public Prospect Evaluation anonymous privacy check
    {
      const pCtx = await newCleanContext(browser, { width: 1280, height: 800 });
      const pPage = await pCtx.newPage();
      await mockApi(pPage, null);

      await pPage.goto(baseUrl + "/autorizar-expediente/demo-consent-token", { waitUntil: "domcontentloaded" });
      await pPage.waitForSelector('[data-testid="checkbox-client-consent"]');
      await assertNoSilentClip(pPage, "Public OTP 1280px");
      await pPage.locator('[data-testid="checkbox-client-consent"]').check();
      await pPage.click('[data-testid="button-request-client-otp"]');
      await pPage.waitForSelector('[data-testid="input-client-consent-otp"]');
      await pPage.locator('[data-testid="input-client-consent-otp"]').focus();
      await pPage.keyboard.type("123456");
      await pPage.click('[data-testid="button-verify-client-consent"]');
      await pPage.getByText("Descargar comprobante histórico PDF").waitFor({ state: "visible" });
      await pPage.locator('[data-testid="button-request-revocation"]').waitFor({ state: "visible" });

      await pPage.goto(baseUrl + "/completar-perfil/demo-token", { waitUntil: "domcontentloaded" });
      await pPage.waitForSelector('[data-testid="prospect-financing-amount"]');
      await assertNoSilentClip(pPage, "Public Prospect Completion 1280px");
      await pPage.locator('[data-testid="prospect-financing-product"]').click();
      await pPage.getByRole("option").first().click();
      await pPage.fill('[data-testid="prospect-financing-amount"]', "1500000");
      await pPage.fill('[data-testid="prospect-financing-term"]', "36");
      await pPage.fill('[data-testid="prospect-financing-purpose"]', "Capital de trabajo sintético");
      await pPage.locator('[data-testid="quick-profile-type"]').click();
      await pPage.getByRole("option", { name: /persona moral/i }).click();
      await pPage.fill('[data-testid="input-business-name"]', "Empresa Sintética QA S.A.");
      await pPage.fill('[data-testid="input-first-name"]', "Ana QA");
      await pPage.fill('[data-testid="input-phone"]', "5512345678");
      await pPage.fill('[data-testid="input-email"]', "ana@sintetica.test");
      await pPage.fill('[data-testid="quick-monthly-income"]', "350000");
      await pPage.locator('[data-testid="public-profile-hasArrears"]').click();
      await pPage.getByRole("option", { name: "No" }).click();
      await pPage.getByRole("checkbox", { name: "Acepto el Aviso de Privacidad" }).click();
      await pPage.click('[data-testid="button-submit-client"]');
      await pPage.waitForSelector('[data-testid="prospect-open-diagnosis"]', { timeout: 12000 });
      await pPage.click('[data-testid="prospect-open-diagnosis"]');
      await pPage.waitForSelector('[data-testid="prospect-profile-success"]');
      const diagText = (await pPage.locator('[data-testid="prospect-profile-success"]').innerText()).toLowerCase();
      for (const forbidden of ["financiera demo uno", "banco demo dos", "bbva", "santander", "konfío", "sobretasa", "18.5%"]) {
        assert(!diagText.includes(forbidden), `Public diagnosis leaked forbidden term: ${forbidden}`);
      }
      await pCtx.close();
    }
    console.log("PASS Public OTP E2E + Public Prospect anonymous privacy (0 leaks)");
    console.log("ALL UX/UI V1.0 REPRODUCIBLE PARITY, BOUNDS & SECURITY CHECKS PASSED.");
  } finally {
    await browser.close();
    server.close();
  }
})().catch((err) => {
  console.error(err);
  server.close();
  process.exitCode = 1;
});
