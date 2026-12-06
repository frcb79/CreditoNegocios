import { test, expect, type Page } from "@playwright/test";

/**
 * Reproducible Staging Certification Suite for UX/UI V1.0 (Railway PostgreSQL backend).
 * Strictly opt-in against Railway Staging ONLY (`https://creditonegocios-staging.up.railway.app`).
 * Never runs against production; never triggers real payments, real emails, or real OTP sends.
 */
const BASE = (process.env.STAGING_URL || "").replace(/\/+$/, "");
const ALLOWLISTED_STAGING = "https://creditonegocios-staging.up.railway.app";

function requireStaging() {
  test.skip(
    !BASE || process.env.STAGING_QA_SYNTHETIC !== "true",
    "Opt-in Railway Staging certification requires STAGING_URL and STAGING_QA_SYNTHETIC=true"
  );
  if (new URL(BASE).origin !== ALLOWLISTED_STAGING) {
    throw new Error(`Refusing non-staging target: ${BASE}`);
  }
}

async function assertZeroSilentClips(page: Page) {
  const result = await page.evaluate(() => {
    const vw = window.innerWidth;
    const ovf = document.documentElement.scrollWidth - vw;
    const nestedLabels = document.querySelectorAll("label label").length;
    const hasScrollableAncestor = (el: Element) => {
      let p = el.parentElement;
      while (p && p !== document.documentElement) {
        const ovx = getComputedStyle(p).overflowX;
        if ((ovx === "auto" || ovx === "scroll") && p.scrollWidth > p.clientWidth + 2) return true;
        p = p.parentElement;
      }
      return false;
    };
    const silentClips: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('button, a, input:not([type="hidden"]), select, [role="tab"], th, td'))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const st = getComputedStyle(el);
      if (st.visibility === "hidden" || st.opacity === "0") continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      if (r.right <= vw + 2 && r.left >= -2) continue;
      if (hasScrollableAncestor(el)) continue;
      silentClips.push(`${el.tagName}:${(el.innerText || el.dataset.testid || "").trim().slice(0, 30)}`);
    }
    return { ovf, nestedLabels, silentClips };
  });
  expect(result.ovf).toBeLessThanOrEqual(2);
  expect(result.nestedLabels).toBe(0);
  expect(result.silentClips).toEqual([]);
}

async function loginAs(page: Page, email: string, password: string) {
  await page.addInitScript(() => {
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k: string) {
      if (k.startsWith("hasSeenTour_") || k.startsWith("cn_tour_v1_completed_") || k.startsWith("user_tour_completed_") || k.startsWith("brokerQuickStart:dismissed:")) {
        return "true";
      }
      return get.call(this, k);
    };
  });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(password);
  await page.locator('button[type="submit"]').click();
  await expect(page.locator(".cn-workspace")).toBeVisible({ timeout: 25000 });
}

test.describe("UX/UI V1.0 — Real Staging Backend Certification", () => {
  test("Public API privacy, unauthenticated denial, and public OTP invalid-token handling", async ({ request, page }) => {
    requireStaging();

    // 1. Health & Railway PostgreSQL DB verification
    const health = await request.get(`${BASE}/api/health`);
    expect(health.status()).toBe(200);
    const healthJson = await health.json();
    expect(healthJson.status).toBe("ok");
    expect(healthJson.services?.database).toBe("ok");

    // 2. Unauthenticated isolation on sensitive endpoints
    for (const p of ["/api/auth/user", "/api/clients", "/api/credits", "/api/commissions", "/api/credit-submission-targets", "/api/admin/activity-audit", "/api/admin/commercial-mail-drafts"]) {
      const r = await request.get(`${BASE}${p}`);
      expect([401, 403]).toContain(r.status());
    }

    // 3. Public OTP route renders institutional layout & handles nonexistent token safely without sending OTP
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${BASE}/autorizar-expediente/qa-synthetic-nonexistent-token`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("header")).toBeVisible();
    await assertZeroSilentClips(page);
  });

  const roleConfigs = [
    { key: "SA", name: "Super Admin", routes: ["/", "/clientes", "/creditos", "/solicitudes-pendientes", "/comisiones", "/financieras", "/sistema-productos", "/red-brokers", "/documentos", "/reportes", "/recursos-comerciales", "/configuracion", "/ayuda", "/admin/auditoria"], denied: [] as string[] },
    { key: "ADM", name: "Admin", routes: ["/", "/clientes", "/creditos", "/solicitudes-pendientes", "/comisiones", "/financieras", "/documentos", "/reportes", "/ayuda"], denied: ["/admin/auditoria"] },
    { key: "MB", name: "Master Broker", routes: ["/", "/clientes", "/creditos", "/comisiones", "/red-brokers", "/financieras", "/recursos-comerciales", "/ayuda"], denied: ["/admin/auditoria", "/solicitudes-pendientes", "/importacion-masiva"] },
    { key: "BRK", name: "Broker", routes: ["/", "/clientes", "/creditos", "/comisiones", "/financieras", "/recursos-comerciales", "/ayuda"], denied: ["/admin/auditoria", "/solicitudes-pendientes", "/reportes", "/importacion-masiva", "/red-brokers"] },
  ] as const;

  for (const cfg of roleConfigs) {
    test(`Role ${cfg.name}: real Staging navigation, interactive parity, bounds & RBAC`, async ({ page }) => {
      test.setTimeout(180000);
      requireStaging();
      const email = process.env[`STAGING_${cfg.key}_EMAIL`];
      const password = process.env[`STAGING_${cfg.key}_PASSWORD`];
      test.skip(!email || !password, `Missing STAGING_${cfg.key}_EMAIL / PASSWORD`);

      await page.setViewportSize({ width: 1440, height: 900 });
      await loginAs(page, email!, password!);

      // Block accidental write mutations during read/UI parity walk
      await page.route("**/api/**", (route) =>
        ["GET", "HEAD", "OPTIONS"].includes(route.request().method()) ? route.continue() : route.abort()
      );

      for (const routePath of cfg.routes) {
        await page.goto(`${BASE}${routePath}`, { waitUntil: "domcontentloaded" });
        await expect(page.locator(".cn-workspace")).toBeVisible({ timeout: 15000 });
        await assertZeroSilentClips(page);

        if (routePath === "/") {
          await expect(page.getByTestId("metrics-grid")).toBeVisible();
          await expect(page.locator('[data-testid="upcoming-features-card"]')).toHaveCount(0);
        }
        if (routePath === "/solicitudes-pendientes" || routePath === "/comisiones") {
          const pinCheck = await page.evaluate(() => {
            window.scrollTo(0, 350);
            const sb = document.querySelector<HTMLElement>('[data-testid="desktop-sidebar"]');
            const hdr = document.querySelector<HTMLElement>("header");
            const main = document.querySelector<HTMLElement>("main");
            const vh = window.innerHeight;
            return {
              sbTop: sb ? Math.round(sb.getBoundingClientRect().top) : null,
              hdrTop: hdr ? Math.round(hdr.getBoundingClientRect().top) : null,
              dblScroll: document.documentElement.scrollHeight > vh + 5 && Boolean(main && main.scrollHeight > main.clientHeight + 5),
            };
          });
          if (pinCheck.sbTop !== null) expect(pinCheck.sbTop).toBe(0);
          if (pinCheck.hdrTop !== null) expect(pinCheck.hdrTop).toBe(0);
          expect(pinCheck.dblScroll).toBe(false);
          await page.evaluate(() => window.scrollTo(0, 0));
        }
        if (routePath === "/ayuda") {
          await expect(page.getByTestId("upcoming-features-card")).toBeVisible();
        }
        if (routePath === "/comisiones") {
          await expect(page.getByText("Solicitar Adelanto")).toHaveCount(0);
        }
        if (routePath === "/admin/auditoria") {
          await page.getByTestId("audit-tab-email").click();
          await expect(page.getByTestId("commercial-mail-drafts")).toBeVisible();
          await page.getByTestId("mail-panel-audience").click();
          await page.getByText("Nombre", { exact: true }).locator("input").fill("QA Staging Draft");
          await page.getByTestId("mail-panel-calendar").click();
          await expect(page.getByText("Calendario de campañas")).toBeVisible();
        }
      }

      // Direct-URL RBAC checks against real Staging session
      for (const deniedPath of cfg.denied) {
        await page.goto(`${BASE}${deniedPath}`, { waitUntil: "domcontentloaded" });
        await expect(page.getByText("No tienes permisos para ver esta sección")).toBeVisible({ timeout: 10000 });
      }
    });
  }
});
