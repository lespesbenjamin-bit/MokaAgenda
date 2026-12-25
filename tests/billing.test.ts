/**
 * Sprint 7 — abonnements Moka (Stripe Billing), tâches planifiées, incidents,
 * formulaire de contact. Faux client Stripe et fausse base : aucun appel réseau.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";

const rpcCalls: { name: string; op: string; payload: Record<string, unknown> }[] = [];
let jobImpl: (op: string, payload: Record<string, unknown>) => unknown = () => ({});
let payImpl: (op: string, payload: Record<string, unknown>) => unknown = () => ({ duplicate: false });
let rpcError: { message: string } | null = null;

vi.mock("@/server/integrations/supabase/public", () => ({
  createSupabasePublicClient: () => ({
    rpc: async (name: string, args: Record<string, unknown>) => {
      if (rpcError) return { data: null, error: rpcError };
      const op = (args.p_op as string) ?? "";
      const payload = args.p_payload ? JSON.parse(args.p_payload as string) : (args.p as Record<string, unknown>);
      rpcCalls.push({ name, op, payload });
      if (name === "server_job_op") return { data: jobImpl(op, payload), error: null };
      if (name === "server_payment_op") return { data: payImpl(op, payload), error: null };
      return { data: "id", error: null };
    },
  }),
}));
const sentEmails: { to: string; subject: string }[] = [];
vi.mock("@/server/notifications/mailer", () => ({
  sendEmail: async (m: { to: string; subject: string }) => (sentEmails.push(m), { status: "sent", provider: "resend" }),
  mailDriver: () => "resend",
}));

const SECRET = "c".repeat(64);
process.env.TRAVEL_SIGNING_SECRET = SECRET;
process.env.STRIPE_SECRET_KEY = "sk_test_billingUnitKey01";
process.env.STRIPE_BILLING_WEBHOOK_SECRET = "whsec_billingUnitSecret01";

const { setStripeClientForTests } = await import("@/server/payments/stripe");
const billing = await import("@/server/billing/service");
const { cronAuthorized } = await import("@/server/security/cron");
const { reportIncident } = await import("@/server/monitoring/incidents");
const { contactAction } = await import("@/server/actions/contact");

const real = new Stripe("sk_test_billingUnitKey01");
const created: { kind: string; params: Record<string, unknown>; opts?: unknown }[] = [];
const fake = {
  webhooks: real.webhooks,
  customers: { create: async (params: Record<string, unknown>, opts: unknown) => (created.push({ kind: "customer", params, opts }), { id: "cus_test_1" }) },
  checkout: { sessions: { create: async (params: Record<string, unknown>) => (created.push({ kind: "session", params }), { url: "https://checkout.stripe.com/c/pay/cs_test_sub" }) } },
  subscriptions: { retrieve: async (id: string) => ({ id, status: "trialing", customer: "cus_test_1", metadata: { moka_business_id: "biz-1" }, items: { data: [{ price: { id: "price_1" }, current_period_end: 1_800_000_000 }] }, trial_end: 1_790_500_000, cancel_at_period_end: false, livemode: false }) },
} as unknown as Stripe;

const signed = (event: Record<string, unknown>) => {
  const payload = JSON.stringify(event);
  return { payload, header: real.webhooks.generateTestHeaderString({ payload, secret: "whsec_billingUnitSecret01" }) };
};

beforeEach(() => {
  rpcCalls.length = 0;
  created.length = 0;
  sentEmails.length = 0;
  rpcError = null;
  jobImpl = () => ({});
  payImpl = () => ({ duplicate: false });
  setStripeClientForTests(fake, "sk_test_billingUnitKey01");
  delete process.env.ALERT_EMAIL;
});

describe("garde-fous des abonnements", () => {
  it("aucun prélèvement réel sans MOKA_BILLING_LIVE=1", () => {
    expect(billing.billingStatus({}).enabled).toBe(false);
    expect(billing.billingStatus({ STRIPE_SECRET_KEY: "sk_test_abcdefghijkl" }).enabled).toBe(true);
    const live = billing.billingStatus({ STRIPE_SECRET_KEY: "sk_live_abcdefghijkl" });
    expect(live.enabled).toBe(false);
  });

  it("offre sans prix Stripe : refus clair, aucun client Stripe créé", async () => {
    jobImpl = () => ({ plan_id: "pro", stripe_price_id: null, trial_days: 0, stripe_customer_id: null, status: "beta" });
    await expect(billing.createSubscriptionCheckout({ businessId: "biz-1", businessName: "Institut", email: "a@b.fr", planId: "pro", origin: "https://x.fr" })).rejects.toThrow(/prix Stripe non renseigné/);
    expect(created).toHaveLength(0);
  });

  it("abonnement déjà actif : pas de second abonnement", async () => {
    jobImpl = () => ({ plan_id: "pro", stripe_price_id: "price_1", trial_days: 0, stripe_customer_id: "cus_1", status: "active" });
    await expect(billing.createSubscriptionCheckout({ businessId: "biz-1", businessName: "Institut", email: null, planId: "pro", origin: "https://x.fr" })).rejects.toThrow(/déjà en cours/);
  });

  it("souscription : client créé avec clé d'idempotence, essai transmis, retour sur la page abonnement", async () => {
    jobImpl = (op) => (op === "billing_target" ? { plan_id: "pro", stripe_price_id: "price_1", trial_days: 14, stripe_customer_id: null, status: "beta" } : {});
    const url = await billing.createSubscriptionCheckout({ businessId: "biz-1", businessName: "Institut", email: "a@b.fr", planId: "pro", origin: "https://x.fr" });
    expect(url).toContain("checkout.stripe.com");
    expect(created[0]).toMatchObject({ kind: "customer", opts: { idempotencyKey: "moka-billing-customer-biz-1" } });
    expect(rpcCalls.some((c) => c.op === "billing_customer" && c.payload.customer_id === "cus_test_1")).toBe(true);
    const session = created[1].params;
    expect(session).toMatchObject({ mode: "subscription", customer: "cus_test_1", client_reference_id: "biz-1", subscription_data: { trial_period_days: 14 } });
    expect(String(session.success_url)).toBe("https://x.fr/parametres/abonnement?retour=ok");
  });
});

describe("webhook des abonnements", () => {
  it("signature absente, fausse ou secret absent : refus", () => {
    expect(() => billing.verifyBillingWebhook("{}", null)).toThrow("BAD_SIGNATURE");
    expect(() => billing.verifyBillingWebhook("{}", "t=1,v1=faux")).toThrow("BAD_SIGNATURE");
    const saved = process.env.STRIPE_BILLING_WEBHOOK_SECRET;
    delete process.env.STRIPE_BILLING_WEBHOOK_SECRET;
    expect(() => billing.verifyBillingWebhook("{}", "t=1,v1=faux")).toThrow("NOT_CONFIGURED");
    process.env.STRIPE_BILLING_WEBHOOK_SECRET = saved;
  });

  it("le secret du webhook des acomptes ne permet pas de signer un événement d'abonnement", () => {
    const payload = JSON.stringify({ id: "evt_x", object: "event", type: "invoice.paid", data: { object: {} } });
    const header = real.webhooks.generateTestHeaderString({ payload, secret: "whsec_autreSecretConnect" });
    expect(() => billing.verifyBillingWebhook(payload, header)).toThrow("BAD_SIGNATURE");
  });

  it("checkout terminé : l'abonnement est relu chez Stripe puis synchronisé (date de fin de période incluse)", async () => {
    const { payload, header } = signed({ id: "evt_b1", object: "event", type: "checkout.session.completed", livemode: false, created: 1_790_000_000, data: { object: { id: "cs_1", object: "checkout.session", mode: "subscription", subscription: "sub_1", client_reference_id: "biz-1" } } });
    const ev = billing.verifyBillingWebhook(payload, header);
    expect(await billing.handleBillingEvent(ev)).toBe("processed");
    const sync = rpcCalls.find((c) => c.op === "billing_subscription");
    expect(sync?.payload).toMatchObject({ business_id: "biz-1", subscription_id: "sub_1", status: "trialing", current_period_end: 1_800_000_000, price_id: "price_1" });
    expect(rpcCalls.at(-1)).toMatchObject({ op: "event_finish", payload: { status: "processed" } });
  });

  it("événement déjà reçu : aucun second traitement", async () => {
    payImpl = (op) => (op === "event_begin" ? { duplicate: true } : {});
    const { payload, header } = signed({ id: "evt_b2", object: "event", type: "invoice.paid", livemode: false, created: 1, data: { object: { id: "in_1", object: "invoice", customer: "cus_1", amount_paid: 1900 } } });
    expect(await billing.handleBillingEvent(billing.verifyBillingWebhook(payload, header))).toBe("duplicate");
    expect(rpcCalls.some((c) => c.op === "billing_invoice")).toBe(false);
  });

  it("événement d'un compte connecté (acompte d'une pro) : ignoré par la facturation Moka", async () => {
    const { payload, header } = signed({ id: "evt_b3", object: "event", account: "acct_1", type: "invoice.paid", livemode: false, created: 1, data: { object: {} } });
    expect(await billing.handleBillingEvent(billing.verifyBillingWebhook(payload, header))).toBe("ignored");
    expect(rpcCalls).toHaveLength(0);
  });

  it("échec de paiement d'une facture : enregistré comme tel ; erreur base : événement marqué en échec puis relancé par Stripe", async () => {
    const { payload, header } = signed({ id: "evt_b4", object: "event", type: "invoice.payment_failed", livemode: false, created: 1, data: { object: { id: "in_2", object: "invoice", customer: "cus_1", amount_due: 1900, currency: "eur", status: "open" } } });
    await billing.handleBillingEvent(billing.verifyBillingWebhook(payload, header));
    expect(rpcCalls.find((c) => c.op === "billing_invoice")?.payload).toMatchObject({ status: "payment_failed", amount_cents: 1900 });
    jobImpl = () => { throw new Error("boom"); };
    rpcCalls.length = 0;
    await expect(billing.handleBillingEvent(billing.verifyBillingWebhook(payload, header))).rejects.toThrow();
    expect(rpcCalls.at(-1)).toMatchObject({ op: "event_finish", payload: { status: "failed" } });
  });
});

describe("tâches planifiées et incidents", () => {
  it("secret des tâches : comparaison stricte, secret trop court refusé", () => {
    const s = "s".repeat(32);
    expect(cronAuthorized(`Bearer ${s}`, s)).toBe(true);
    expect(cronAuthorized(`Bearer ${s}x`, s)).toBe(false);
    expect(cronAuthorized(null, s)).toBe(false);
    expect(cronAuthorized("Bearer abc", "abc")).toBe(false);
    expect(cronAuthorized(`Bearer ${s}`, "")).toBe(false);
  });

  it("incident critique : alerte envoyée une fois si la base le demande ; jamais d'exception même base injoignable", async () => {
    process.env.ALERT_EMAIL = "alerte@moka.fr";
    jobImpl = () => ({ id: "inc-1", alert: true });
    await reportIncident({ source: "payment", severity: "critical", code: "reconcile_failed", message: "x" });
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toBe("alerte@moka.fr");
    jobImpl = () => ({ id: "inc-1", alert: false });
    await reportIncident({ source: "payment", severity: "critical", code: "reconcile_failed" });
    expect(sentEmails).toHaveLength(1);
    rpcError = { message: "connexion impossible" };
    await expect(reportIncident({ source: "app", severity: "warning", code: "x" })).resolves.toBeUndefined();
  });
});

describe("formulaire de contact", () => {
  const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
  const ok = { name: "Léa", email: "lea@exemple.fr", topic: "beta", message: "Bonjour, je souhaite tester.", consent: "on" };

  it("robot (champ caché rempli) : réponse neutre, rien n'est enregistré", async () => {
    expect((await contactAction({}, fd({ ...ok, website: "http://spam" }))).success).toBeTruthy();
    expect(rpcCalls).toHaveLength(0);
  });
  it("consentement et validation obligatoires", async () => {
    expect((await contactAction({}, fd({ ...ok, consent: "" }))).error).toBeTruthy();
    expect((await contactAction({}, fd({ ...ok, message: "court" }))).error).toMatch(/trop court/);
    expect((await contactAction({}, fd({ ...ok, topic: "pirate" }))).error).toBeTruthy();
    expect(rpcCalls).toHaveLength(0);
  });
  it("message valide envoyé à la base ; limite atteinte : message clair", async () => {
    expect((await contactAction({}, fd(ok))).success).toBeTruthy();
    expect(rpcCalls[0]).toMatchObject({ name: "public_contact", payload: { email: "lea@exemple.fr", topic: "beta" } });
    rpcError = { message: "MOKA_RATE_LIMITED" };
    expect((await contactAction({}, fd(ok))).error).toMatch(/Trop de messages/);
  });
});
