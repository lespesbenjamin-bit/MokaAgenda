/**
 * Sprint 7 — préparation de la bêta : suspension et administration (sans accès
 * aux fiches clientes), abonnements, file de notifications (rappels, doublons,
 * échecs, reprise), RGPD (export, anonymisation, journal), contact, incidents.
 * Rôles réels (anon / authenticated), jamais service_role.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { as, connect, createUser } from "./helpers";
import { signedJobOp, type JobOp } from "@/server/payments/signing";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;
let db: Client;
let secret: string;
let ownerA: string, ownerB: string, staffA: string, admin: string;
let bizA: string, bizB: string, slugA: string, svc: string, custA: string, custB: string;

const one = async <T = Json>(sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows[0] as T;
const pro = <T>(user: string | null, fn: () => Promise<T>) => as(db, user, fn, { commit: true });
async function job(op: JobOp, payload: Json, signature?: string) {
  const s = signedJobOp(op, payload, secret);
  return as(db, null, async () => (await db.query("select public.server_job_op($1, $2, $3, $4) as r", [s.p_op, s.p_payload, s.p_ts, signature ?? s.p_signature])).rows[0].r as Json, { commit: true });
}
async function appointment(startsAt: Date, customer = custA) {
  const payload = { business_id: bizA, customer_id: customer, place: "salon", starts_at: startsAt.toISOString(), duration_minutes: 60, items: [{ service_id: svc, service_name: "Soin", duration_minutes: 60, catalog_price_cents: 5000, unit_price_cents: 5000, price_ht_cents: 5000 }] };
  return pro(ownerA, async () => (await one<{ id: string }>("select public.create_appointment($1) as id", [JSON.stringify(payload)])).id);
}
const hoursFromNow = (h: number) => {
  const d = new Date(Date.now() + h * 3_600_000);
  d.setUTCMinutes(Math.ceil(d.getUTCMinutes() / 5) * 5, 0, 0);
  return d;
};

beforeAll(async () => {
  db = await connect();
  secret = (await one<{ value: string }>("select value from private.app_secrets where name = 'travel_signing'")).value;
  ownerA = await createUser(db, "s7-a@example.fr");
  ownerB = await createUser(db, "s7-b@example.fr");
  staffA = await createUser(db, "s7-staff@example.fr");
  admin = await createUser(db, "s7-admin@moka.fr");
  await db.query("insert into public.platform_admins (user_id) values ($1)", [admin]);
  bizA = await pro(ownerA, async () => (await one<{ id: string }>("select public.create_business('Institut Sept', null, null, 'pro@sept.fr') as id")).id);
  bizB = await pro(ownerB, async () => (await one<{ id: string }>("select public.create_business('Autre Sept') as id")).id);
  await db.query("insert into public.business_members (business_id, user_id, role) values ($1, $2, 'staff')", [bizA, staffA]);
  slugA = (await one<{ slug: string }>("select slug from public.businesses where id = $1", [bizA])).slug;
  await pro(ownerA, async () => {
    await db.query("update public.business_settings set booking_enabled = true where business_id = $1", [bizA]);
    // Disponible 24 h/24 pour que les rendez-vous de test passent quelle que soit l'heure d'exécution.
    await db.query("select public.replace_availability_rules($1, $2)", [bizA, JSON.stringify([1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, start_minute: 0, end_minute: 1440, place: null })))]);
    await db.query("insert into public.locations (business_id, kind, address_line1, postal_code, city) values ($1, 'salon', 'Institut', '31000', 'Toulouse')", [bizA]);
    svc = (await one<{ id: string }>("insert into public.services (business_id, name, duration_minutes, base_price_cents) values ($1, 'Soin', 60, 5000) returning id", [bizA])).id;
    await db.query("insert into public.service_locations (business_id, service_id, place) values ($1, $2, 'salon')", [bizA, svc]);
    custA = (await one<{ id: string }>("insert into public.customers (business_id, first_name, last_name, email, phone, notes) values ($1, 'Léa', 'Martin', 'lea@exemple.fr', '0600000001', 'Peau sensible') returning id", [bizA])).id;
    await db.query("insert into public.customer_addresses (business_id, customer_id, kind, line1, postal_code, city) values ($1, $2, 'home', '1 rue Fictive', '31000', 'Toulouse')", [bizA, custA]);
  });
  custB = await pro(ownerB, async () => (await one<{ id: string }>("insert into public.customers (business_id, first_name, email) values ($1, 'Zoé', 'zoe@exemple.fr') returning id", [bizB])).id);
});
afterAll(async () => db?.end());

describe("valeurs par défaut", () => {
  it("chaque entreprise a des réglages de notifications et l'abonnement « Bêta gratuite »", async () => {
    expect(await one("select customer_reminder_24h, customer_reminder_2h, pro_daily_digest from public.notification_settings where business_id = $1", [bizA])).toMatchObject({ customer_reminder_24h: true, customer_reminder_2h: false, pro_daily_digest: true });
    expect(await one("select plan_id, status from public.business_subscriptions where business_id = $1", [bizA])).toEqual({ plan_id: "beta", status: "beta" });
    const plans = (await as(db, null, () => one("select public.public_plans() as p"))).p;
    expect(plans.map((x: Json) => x.id)).toContain("beta");
  });

  it("abonnement et réglages : lisibles par la propriétaire, jamais modifiables directement pour l'abonnement", async () => {
    expect((await as(db, ownerA, () => db.query("select 1 from public.business_subscriptions where business_id = $1", [bizA]))).rowCount).toBe(1);
    expect((await as(db, ownerB, () => db.query("select 1 from public.business_subscriptions where business_id = $1", [bizA]))).rowCount).toBe(0);
    await expect(pro(ownerA, () => db.query("update public.business_subscriptions set status = 'active' where business_id = $1", [bizA]))).rejects.toThrow(/permission denied/);
    await pro(ownerA, () => db.query("update public.notification_settings set customer_reminder_2h = true where business_id = $1", [bizA]));
    await pro(staffA, () => db.query("update public.notification_settings set customer_reminder_24h = false where business_id = $1", [bizA]));
    expect((await one("select customer_reminder_24h, customer_reminder_2h from public.notification_settings where business_id = $1", [bizA]))).toEqual({ customer_reminder_24h: true, customer_reminder_2h: true });
  });
});

describe("file de notifications", () => {
  let appt24: string;
  it("refuse une tâche non signée", async () => {
    await expect(job("schedule", {}, "0".repeat(64))).rejects.toThrow("MOKA_BAD_SIGNATURE");
  });

  it("planifie le rappel 24 h une seule fois, même si la tâche tourne plusieurs fois", async () => {
    appt24 = await appointment(hoursFromNow(23));
    await job("schedule", {});
    await job("schedule", {});
    const rows = (await db.query("select kind, scheduled_for, recipient from public.notifications where appointment_id = $1 and kind like 'reminder%'", [appt24])).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "reminder_customer_24h", recipient: "lea@exemple.fr" });
  });

  it("rappel 2 h si activé ; aucun rappel pour un rendez-vous annulé", async () => {
    const a2 = await appointment(hoursFromNow(2.5));
    const cancelled = await appointment(hoursFromNow(22));
    await pro(ownerA, () => db.query("update public.appointments set status = 'cancelled', cancelled_at = now() where id = $1", [cancelled]));
    await job("schedule", {});
    expect((await one("select count(*)::int as n from public.notifications where appointment_id = $1 and kind = 'reminder_customer_2h'", [a2])).n).toBe(1);
    expect((await one("select count(*)::int as n from public.notifications where appointment_id = $1 and kind like 'reminder%'", [cancelled])).n).toBe(0);
  });

  it("réserve un lot : jamais deux fois le même message, même avec deux exécutions simultanées", async () => {
    await db.query("update public.notifications set scheduled_for = now() - interval '1 minute' where kind like 'reminder%'");
    const other = await connect();
    try {
      const s1 = signedJobOp("claim", { limit: 50 }, secret);
      const s2 = signedJobOp("claim", { limit: 50 }, secret);
      const run = (c: Client, s: typeof s1) => as(c, null, async () => (await c.query("select public.server_job_op($1, $2, $3, $4) as r", [s.p_op, s.p_payload, s.p_ts, s.p_signature])).rows[0].r as Json, { commit: true });
      const [r1, r2] = await Promise.all([run(db, s1), run(other, s2)]);
      const ids = [...r1.items, ...r2.items].map((x: Json) => x.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.length).toBeGreaterThanOrEqual(2);
      const item = [...r1.items, ...r2.items].find((x: Json) => x.kind === "reminder_customer_24h");
      expect(item.data).toMatchObject({ business_name: "Institut Sept", timezone: "Europe/Paris" });
      expect(item.data.appointment).toMatchObject({ customer_first_name: "Léa", place: "salon" });
      expect(item.data.appointment.services).toEqual(["Soin"]);
    } finally {
      await other.end();
    }
  });

  it("échec d'envoi : nouvel essai différé, puis « échoué » et incident après 5 essais", async () => {
    const n = await one<{ id: string }>("select id from public.notifications where appointment_id = $1 and kind = 'reminder_customer_24h'", [appt24]);
    expect((await job("complete", { id: n.id, status: "failed", error: "Resend 500" })).status).toBe("pending");
    const after = await one("select scheduled_for > now() as later, attempts from public.notifications where id = $1", [n.id]);
    expect(after).toMatchObject({ later: true, attempts: 1 });
    await db.query("update public.notifications set status = 'sending', attempts = 5 where id = $1", [n.id]);
    expect((await job("complete", { id: n.id, status: "failed", error: "Resend 500" })).status).toBe("failed");
    expect((await one("select count(*)::int as n from public.app_incidents where code = 'EMAIL_FAILED' and business_id = $1", [bizA])).n).toBe(1);
  });

  it("rendez-vous déplacé après planification : l'ancien rappel est ignoré, un nouveau est créé", async () => {
    const a = await appointment(hoursFromNow(21));
    await job("schedule", {});
    await pro(ownerA, () => db.query("select public.update_appointment($1, $2)", [a, JSON.stringify({ starts_at: hoursFromNow(25).toISOString() })]));
    await db.query("update public.notifications set scheduled_for = now() - interval '1 minute' where appointment_id = $1", [a]);
    await job("claim", { limit: 200 });
    expect((await one("select status from public.notifications where appointment_id = $1 and kind = 'reminder_customer_24h' order by created_at limit 1", [a])).status).toBe("skipped");
    await job("schedule", {});
    expect((await one("select count(*)::int as n from public.notifications where appointment_id = $1 and kind = 'reminder_customer_24h' and status = 'pending'", [a])).n).toBe(1);
  });

  it("récapitulatif du lendemain : un seul par jour, à partir de l'heure choisie", async () => {
    const tomorrowNoon = (await one<{ d: Date }>("select (((now() at time zone 'Europe/Paris')::date + 1) + time '12:00') at time zone 'Europe/Paris' as d")).d;
    // Libère le créneau (les tests précédents créent des RDV relatifs à l'heure courante).
    await db.query("update public.appointments set status = 'cancelled', cancelled_at = now() where business_id = $1 and tstzrange(starts_at, ends_at) && tstzrange($2::timestamptz - interval '3 hours', $2::timestamptz + interval '3 hours') and status <> 'cancelled'", [bizA, tomorrowNoon]);
    await appointment(tomorrowNoon);
    const parisHour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
    await db.query("update public.notification_settings set pro_digest_hour = $2 where business_id = $1", [bizA, Math.max(6, Math.min(22, parisHour))]);
    await job("schedule", {});
    await job("schedule", {});
    const n = (await one("select count(*)::int as n from public.notifications where business_id = $1 and kind = 'pro_daily_digest'", [bizA])).n;
    expect(n).toBe(parisHour >= 6 ? 1 : 0);
  });

  it("paiement en ligne reçu et remboursement effectué : emails mis en file automatiquement", async () => {
    const a = await appointment(hoursFromNow(48));
    await db.query("insert into public.payment_accounts (business_id, stripe_account_id, charges_enabled) values ($1, 'acct_TestSeptA001', true)", [bizA]);
    const pay = await one<{ id: string }>("insert into public.payments (business_id, appointment_id, customer_id, kind, method, status, amount_cents, stripe_payment_intent_id, validated_at) values ($1, $2, $3, 'deposit', 'card_online', 'succeeded', 1500, 'pi_sept_1', now()) returning id", [bizA, a, custA]);
    expect((await one("select recipient, payload->>'amount_cents' as amount from public.notifications where kind = 'payment_received_pro' and dedupe_key = $1", [`payment_received_pro|${pay.id}`]))).toEqual({ recipient: "pro@sept.fr", amount: "1500" });
    await db.query("insert into public.refunds (business_id, payment_id, amount_cents, status, reason) values ($1, $2, 1500, 'succeeded', 'cancellation')", [bizA, pay.id]);
    expect((await one("select count(*)::int as n from public.notifications where kind = 'refund_customer' and appointment_id = $1", [a])).n).toBe(1);
    await job("payment_failed", { stripe_account_id: "acct_TestSeptA001", payment_intent_id: "pi_fail_1", amount_cents: 1500, reason: "card_declined" });
    await job("payment_failed", { stripe_account_id: "acct_TestSeptA001", payment_intent_id: "pi_fail_1", amount_cents: 1500, reason: "card_declined" });
    expect((await one("select count(*)::int as n from public.notifications where kind = 'payment_failed_pro' and business_id = $1", [bizA])).n).toBe(1);
  });
});

describe("RGPD", () => {
  it("export des données d'une cliente : complet, réservé à sa professionnelle, journalisé", async () => {
    const e = await pro(ownerA, async () => (await one("select public.export_customer_data($1) as e", [custA])).e);
    expect(e.customer).toMatchObject({ first_name: "Léa", email: "lea@exemple.fr" });
    expect(e.addresses).toHaveLength(1);
    expect(e.appointments.length).toBeGreaterThan(0);
    await expect(pro(ownerB, () => db.query("select public.export_customer_data($1)", [custA]))).rejects.toThrow("MOKA_NOT_FOUND");
    await expect(pro(staffA, () => db.query("select public.export_customer_data($1)", [custA]))).rejects.toThrow("MOKA_NOT_FOUND");
    expect((await as(db, ownerA, () => one("select count(*)::int as n from public.audit_log where action = 'customer.exported'"))).n).toBe(1);
    expect((await as(db, staffA, () => db.query("select 1 from public.audit_log"))).rowCount).toBe(0);
  });

  it("anonymisation : refusée s'il reste un rendez-vous à venir", async () => {
    await expect(pro(ownerA, () => db.query("select public.anonymize_customer($1, 'Demande de la cliente')", [custA]))).rejects.toThrow("MOKA_CUSTOMER_HAS_UPCOMING");
  });

  it("anonymisation : identité, coordonnées et adresses effacées ; montants conservés ; journalisée", async () => {
    await pro(ownerA, () => db.query("update public.appointments set status = 'cancelled', cancelled_at = now() where customer_id = $1 and starts_at > now()", [custA]));
    const paidBefore = (await one("select coalesce(sum(amount_cents), 0)::int as s from public.payments where customer_id = $1", [custA])).s;
    await pro(ownerA, () => db.query("select public.anonymize_customer($1, 'Demande de la cliente')", [custA]));
    expect(await one("select first_name, last_name, email, phone, notes from public.customers where id = $1", [custA])).toEqual({ first_name: "Cliente", last_name: "supprimée", email: null, phone: null, notes: null });
    expect((await one("select count(*)::int as n from public.customer_addresses where customer_id = $1", [custA])).n).toBe(0);
    expect((await one("select count(*)::int as n from public.appointments where customer_id = $1 and (address_line1 is not null or conditions_snapshot ? 'customer_email')", [custA])).n).toBe(0);
    expect((await one("select coalesce(sum(amount_cents), 0)::int as s from public.payments where customer_id = $1", [custA])).s).toBe(paidBefore);
    expect((await one("select count(*)::int as n from public.notifications where recipient = 'lea@exemple.fr'")).n).toBe(0);
    await expect(pro(ownerB, () => db.query("select public.anonymize_customer($1, 'Autre entreprise')", [custA]))).rejects.toThrow("MOKA_NOT_FOUND");
    await expect(pro(ownerA, () => db.query("select public.anonymize_customer($1, 'Autre entreprise')", [custB]))).rejects.toThrow("MOKA_NOT_FOUND");
    expect((await as(db, ownerA, () => one("select details->>'reason' as r from public.audit_log where action = 'customer.anonymized'"))).r).toBe("Demande de la cliente");
    await expect(db.query("delete from public.audit_log where business_id = $1", [bizA])).rejects.toThrow("MOKA_LEDGER_IMMUTABLE");
  });

  it("demande de suppression du compte : enregistrée une seule fois, propriétaire uniquement", async () => {
    const a = await pro(ownerA, async () => (await one<{ id: string }>("select public.request_account_deletion($1, 'Arrêt de l''activité') as id", [bizA])).id);
    const b = await pro(ownerA, async () => (await one<{ id: string }>("select public.request_account_deletion($1, 'Encore') as id", [bizA])).id);
    expect(a).toBe(b);
    await expect(pro(staffA, () => db.query("select public.request_account_deletion($1, 'x')", [bizA]))).rejects.toThrow("MOKA_NOT_FOUND");
  });
});

describe("administration Moka", () => {
  it("strictement réservée aux administrateurs de la plateforme", async () => {
    for (const user of [ownerA, staffA, ownerB]) {
      await expect(pro(user, () => db.query("select public.admin_overview()"))).rejects.toThrow("MOKA_FORBIDDEN");
      await expect(pro(user, () => db.query("select public.admin_businesses()"))).rejects.toThrow("MOKA_FORBIDDEN");
      await expect(pro(user, () => db.query("select public.admin_set_suspension($1, true, 'test test')", [bizB]))).rejects.toThrow("MOKA_FORBIDDEN");
    }
    await expect(as(db, null, () => db.query("select public.admin_overview()"))).rejects.toThrow(/permission denied/);
    expect((await as(db, ownerA, () => one("select public.admin_is_platform_admin() as a"))).a).toBe(false);
    expect((await as(db, admin, () => one("select public.admin_is_platform_admin() as a"))).a).toBe(true);
  });

  it("liste des entreprises : indicateurs agrégés, aucune donnée de cliente", async () => {
    const list = (await pro(admin, () => one("select public.admin_businesses() as l"))).l as Json[];
    const a = list.find((x) => x.id === bizA)!;
    expect(a).toMatchObject({ name: "Institut Sept", owner_email: "s7-a@example.fr", plan_id: "beta", customers: 1 });
    const text = JSON.stringify(list);
    expect(text).not.toMatch(/Léa|lea@exemple|zoe@exemple|Peau sensible|rue Fictive/);
    // L'administrateur n'a aucun accès direct aux tables des clientes.
    expect((await as(db, admin, () => db.query("select 1 from public.customers"))).rowCount).toBe(0);
    const o = (await pro(admin, () => one("select public.admin_overview() as o"))).o;
    expect(o.businesses).toBeGreaterThanOrEqual(2);
  });

  it("suspension : motif obligatoire, page publique coupée, réactivation, tout est journalisé", async () => {
    await expect(pro(admin, () => db.query("select public.admin_set_suspension($1, true, 'x')", [bizA]))).rejects.toThrow("MOKA_INVALID_INPUT");
    await pro(admin, () => db.query("select public.admin_set_suspension($1, true, 'Impayé depuis 60 jours')", [bizA]));
    expect((await as(db, null, () => one("select public.public_booking_page($1) as p", [slugA]))).p).toBeNull();
    expect((await as(db, ownerA, () => one("select public.business_status($1) as s", [bizA]))).s.suspended_reason).toBe("Impayé depuis 60 jours");
    expect((await as(db, ownerB, () => one("select public.business_status($1) as s", [bizA]))).s).toBeNull();
    await pro(admin, () => db.query("select public.admin_set_suspension($1, false, 'Régularisé le jour même')", [bizA]));
    expect((await as(db, null, () => one("select public.public_booking_page($1) as p", [slugA]))).p).not.toBeNull();
    expect((await one("select count(*)::int as n from public.audit_log where business_id = $1 and actor_kind = 'platform_admin'", [bizA])).n).toBe(2);
  });

  it("offres administrables : création, modification, l'offre par défaut ne peut pas être désactivée", async () => {
    await pro(admin, () => db.query("select public.admin_upsert_plan($1)", [JSON.stringify({ id: "solo", name: "Solo (test)", price_cents: 1900, trial_days: 14, stripe_price_id: "price_TestSolo001", features: ["Tout Moka"], position: 1 })]));
    await pro(admin, () => db.query("select public.admin_upsert_plan($1)", [JSON.stringify({ id: "beta", name: "Bêta gratuite", is_active: false })]));
    expect((await one("select is_active from public.plans where id = 'beta'")).is_active).toBe(true);
    await expect(pro(admin, () => db.query("select public.admin_upsert_plan($1)", [JSON.stringify({ id: "Mauvais Id", name: "x" })]))).rejects.toThrow("MOKA_INVALID_INPUT");
    await expect(pro(ownerA, () => db.query("select public.admin_upsert_plan($1)", [JSON.stringify({ id: "pirate", name: "x" })]))).rejects.toThrow("MOKA_FORBIDDEN");
    expect((await as(db, null, () => one("select public.public_plans() as p"))).p.map((x: Json) => x.id)).toEqual(["beta", "solo"]);
  });
});

describe("abonnements Stripe Billing (événements simulés)", () => {
  it("abonnement créé, paiement en échec, événement ancien ignoré, résiliation → retour à l'offre gratuite", async () => {
    await job("billing_customer", { business_id: bizA, customer_id: "cus_TestSept01" });
    const now = Math.floor(Date.now() / 1000);
    await job("billing_subscription", { business_id: bizA, customer_id: "cus_TestSept01", subscription_id: "sub_1", price_id: "price_TestSolo001", status: "trialing", trial_end: now + 14 * 86400, current_period_end: now + 14 * 86400, livemode: false, event_at: now });
    expect(await one("select plan_id, status from public.business_subscriptions where business_id = $1", [bizA])).toEqual({ plan_id: "solo", status: "trialing" });
    await job("billing_subscription", { customer_id: "cus_TestSept01", subscription_id: "sub_1", price_id: "price_TestSolo001", status: "past_due", event_at: now + 10 });
    await job("billing_subscription", { customer_id: "cus_TestSept01", subscription_id: "sub_1", price_id: "price_TestSolo001", status: "active", event_at: now + 5 });
    expect((await one("select status from public.business_subscriptions where business_id = $1", [bizA])).status).toBe("past_due");
    expect((await one("select count(*)::int as n from public.app_incidents where code = 'SUBSCRIPTION_PAYMENT_FAILED'")).n).toBe(1);
    await job("billing_invoice", { customer_id: "cus_TestSept01", invoice_id: "in_1", amount_cents: 1900, status: "paid", hosted_invoice_url: "https://invoice.stripe.com/i/test" });
    await job("billing_invoice", { customer_id: "cus_TestSept01", invoice_id: "in_1", amount_cents: 1900, status: "paid" });
    expect((await as(db, ownerA, () => one("select count(*)::int as n from public.subscription_invoices"))).n).toBe(1);
    await job("billing_subscription", { customer_id: "cus_TestSept01", subscription_id: "sub_1", price_id: "price_TestSolo001", status: "canceled", event_at: now + 20 });
    expect(await one("select plan_id, status, stripe_subscription_id from public.business_subscriptions where business_id = $1", [bizA])).toEqual({ plan_id: "beta", status: "beta", stripe_subscription_id: null });
    await expect(job("billing_subscription", { customer_id: "cus_inconnu", status: "active" })).rejects.toThrow("MOKA_BILLING_UNKNOWN");
  });
});

describe("contact, incidents, conservation", () => {
  it("formulaire de contact : accessible sans compte, validé, limité", async () => {
    const p = { name: "Camille", email: `c.${randomUUID().slice(0, 6)}@exemple.fr`, topic: "beta", message: "Je souhaite tester la bêta." };
    expect((await as(db, null, () => one("select public.public_contact($1) as id", [JSON.stringify(p)]), { commit: true })).id).toBeTruthy();
    await expect(as(db, null, () => db.query("select public.public_contact($1)", [JSON.stringify({ ...p, message: "court" })]))).rejects.toThrow("MOKA_INVALID_INPUT");
    for (let i = 0; i < 4; i++) await as(db, null, () => db.query("select public.public_contact($1)", [JSON.stringify(p)]), { commit: true });
    await expect(as(db, null, () => db.query("select public.public_contact($1)", [JSON.stringify(p)]))).rejects.toThrow("MOKA_RATE_LIMITED");
    await expect(as(db, null, () => db.query("select * from public.support_requests"))).rejects.toThrow(/permission denied/);
  });

  it("incidents : regroupés, une seule alerte par heure pour un incident critique", async () => {
    const a = await job("incident", { source: "payment", severity: "critical", code: "WEBHOOK_FAILED", message: "Échec" });
    const b = await job("incident", { source: "payment", severity: "critical", code: "WEBHOOK_FAILED", message: "Échec" });
    expect(a.alert).toBe(true);
    expect(b.alert).toBe(false);
    expect(a.id).toBe(b.id);
    expect((await one("select occurrences from public.app_incidents where id = $1", [a.id])).occurrences).toBe(2);
    await pro(admin, () => db.query("select public.admin_close_item('incident', $1)", [a.id]));
    const c = await job("incident", { source: "payment", severity: "critical", code: "WEBHOOK_FAILED", message: "Échec" });
    expect(c.id).not.toBe(a.id);
  });

  it("purge des données techniques anciennes, jamais des paiements", async () => {
    const before = (await one("select count(*)::int as n from public.payments")).n;
    await db.query("update public.notifications set created_at = now() - interval '14 months' where kind = 'pro_daily_digest'");
    await job("purge", {});
    expect((await one("select count(*)::int as n from public.notifications where kind = 'pro_daily_digest'")).n).toBe(0);
    expect((await one("select count(*)::int as n from public.payments")).n).toBe(before);
  });
});


describe("charge raisonnable (connexions parallèles réelles)", () => {
  it("6 envois planifiés en parallèle sur 60 emails : chaque email réservé une seule fois, aucun oublié", async () => {
    await db.query("update public.notifications set status = 'skipped' where status = 'pending'");
    await db.query(
      "insert into public.notifications (business_id, kind, recipient, payload, dedupe_key) select $1, 'payment_received_pro', 'pro@sept.fr', jsonb_build_object('amount_cents', 1000 + g), 'charge|' || g from generate_series(1, 60) g",
      [bizA],
    );
    const clients = await Promise.all(Array.from({ length: 6 }, () => connect()));
    try {
      const claim = (c: Client) => {
        const s = signedJobOp("claim", { limit: 20 }, secret);
        return as(c, null, async () => (await c.query("select public.server_job_op($1, $2, $3, $4) as r", [s.p_op, s.p_payload, s.p_ts, s.p_signature])).rows[0].r.items as { id: string }[], { commit: true });
      };
      const rounds = await Promise.all(clients.map(claim));
      const again = await Promise.all(clients.map(claim));
      const ids = [...rounds, ...again].flat().map((i) => i.id);
      expect(ids).toHaveLength(60);
      expect(new Set(ids).size).toBe(60);
    } finally {
      await Promise.all(clients.map((c) => c.end()));
    }
  });

  it("10 créations simultanées sur le même créneau : une seule réussit, aucune erreur inattendue", async () => {
    const slot = hoursFromNow(24 * 9);
    const clients = await Promise.all(Array.from({ length: 10 }, () => connect()));
    try {
      const payload = JSON.stringify({ business_id: bizA, customer_id: custA, place: "salon", starts_at: slot.toISOString(), duration_minutes: 60, items: [{ service_id: svc, service_name: "Soin", duration_minutes: 60, catalog_price_cents: 5000, unit_price_cents: 5000, price_ht_cents: 5000 }] });
      const results = await Promise.allSettled(clients.map((c) => as(c, ownerA, () => c.query("select public.create_appointment($1)", [payload]), { commit: true })));
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      for (const r of results.filter((x) => x.status === "rejected") as PromiseRejectedResult[]) expect(String(r.reason)).toMatch(/MOKA_SLOT_TAKEN|appointments_no_overlap/);
    } finally {
      await Promise.all(clients.map((c) => c.end()));
    }
  });
});
