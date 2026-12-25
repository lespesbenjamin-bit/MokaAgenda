/**
 * Sprint 7 — pages commerciales et légales, tâches planifiées, abonnements,
 * exports RGPD, espace d'administration, en-têtes de sécurité.
 * Exécuté dans les 3 configurations (production factice, sans configuration, démo).
 */
import { describe, expect, it } from "vitest";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3200";
const MODE = process.env.E2E_MODE ?? "production";
const get = (path: string, init?: RequestInit) => fetch(`${BASE}${path}`, { redirect: "manual", ...init });
const LEAK = /supabase\.co\/rest|postgres|stack trace|sk_(test|live)_|service_role/i;

describe("pages commerciales et légales", () => {
  const pages = ["/fonctionnalites", "/tarifs", "/faq", "/guide", "/contact", "/confidentialite", "/cgu", "/mentions-legales", "/sous-traitants"];
  it.each(pages)("%s répond 200 avec l'en-tête et le pied de page", async (path) => {
    const res = await get(path);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Mentions légales");
    expect(html).not.toMatch(LEAK);
  });

  it.each(["/confidentialite", "/cgu", "/mentions-legales", "/sous-traitants"])("%s est marqué « à faire valider par un juriste »", async (path) => {
    expect(await (await get(path)).text()).toContain("à faire valider par un juriste");
  });

  it("la page Tarifs ne plante pas même si la base est injoignable", async () => {
    const html = await (await get("/tarifs")).text();
    expect(html).toMatch(/Bêta gratuite|ne peuvent pas être affichées/);
  });

  it("le formulaire de contact contient le piège à robots et le consentement", async () => {
    const html = await (await get("/contact?sujet=privacy")).text();
    expect(html).toContain('name="website"');
    expect(html).toContain('name="consent"');
    expect(html).toMatch(/<option value="privacy" selected/);
  });

  it("l'accueil renvoie vers les pages commerciales", async () => {
    const html = await (await get("/")).text();
    for (const href of ["/fonctionnalites", "/tarifs", "/cgu", "/confidentialite"]) expect(html).toContain(`href="${href}"`);
  });

  it("l'inscription renvoie vers les CGU et la politique de confidentialité", async () => {
    const html = await (await get("/inscription")).text();
    expect(html).toContain('href="/cgu"');
    expect(html).toContain('href="/confidentialite"');
  });
});

describe("en-têtes de sécurité", () => {
  it("CSP, HSTS, anti-iframe et absence de X-Powered-By", async () => {
    const res = await get("/");
    const csp = res.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("unsafe-eval");
    expect(res.headers.get("strict-transport-security")).toContain("max-age=");
    expect(res.headers.get("x-powered-by")).toBeNull();
  });
});

describe("tâches planifiées", () => {
  it("refusent tout appel sans le bon secret", async () => {
    expect((await get("/api/cron/jobs")).status).toBe(401);
    expect((await get("/api/cron/jobs", { headers: { authorization: "Bearer mauvais-secret-0123456789" } })).status).toBe(401);
    expect((await fetch(`${BASE}/api/cron/jobs?purge=1`, { method: "POST" })).status).toBe(401);
  });

  it.runIf(MODE === "demo")("avec le bon secret : jamais de plantage ni de fuite (base injoignable)", async () => {
    const res = await get("/api/cron/jobs", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
    expect([200, 500, 503]).toContain(res.status);
    expect(await res.text()).not.toMatch(LEAK);
  });
});

describe("abonnements Moka (Stripe Billing)", () => {
  it("le webhook d'abonnement refuse un appel non signé sans rien traiter", async () => {
    const res = await fetch(`${BASE}/api/stripe/billing-webhook`, { method: "POST", body: JSON.stringify({ id: "evt_faux", type: "invoice.paid" }), headers: { "content-type": "application/json", "stripe-signature": "t=1,v1=faux" } });
    expect([400, 503]).toContain(res.status);
    expect(await res.text()).not.toMatch(LEAK);
  });
});

describe.runIf(MODE !== "noenv")("espace privé : RGPD, paramètres et administration", () => {
  it.each(["/api/compte/export", "/api/clientes/00000000-0000-4000-8000-000000000000/export"])("%s exige une connexion", async (path) => {
    const res = await get(path);
    expect([302, 303, 307, 401]).toContain(res.status);
    if (res.status !== 401) expect(res.headers.get("location")).toContain("/connexion");
  });

  it.each(["/admin", "/admin/offres", "/parametres/notifications", "/parametres/abonnement", "/parametres/compte"])("%s redirige une visiteuse non connectée", async (path) => {
    const res = await get(path);
    expect([302, 303, 307]).toContain(res.status);
    expect(res.headers.get("location")).toContain("/connexion");
  });
});
