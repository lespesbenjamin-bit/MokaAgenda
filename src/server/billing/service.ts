import "server-only";
import type Stripe from "stripe";
import { readStripeConfig, stripeClient } from "@/server/payments/stripe";
import { jobOp } from "@/server/jobs/runner";
import { paymentOp } from "@/server/payments/service";

/**
 * Abonnements des professionnelles à Moka (Stripe Billing, compte Stripe de la
 * PLATEFORME). Strictement séparé des paiements des clientes (Stripe Connect,
 * comptes des professionnelles) : autre webhook, autre secret, autres tables.
 * Aucun prélèvement réel tant que MOKA_BILLING_LIVE n'est pas à 1.
 */
export function billingStatus(env: Record<string, string | undefined> = process.env) {
  const cfg = readStripeConfig(env);
  if (!cfg) return { enabled: false as const, reason: "Stripe n'est pas configuré sur le serveur." };
  if (cfg.livemode && env.MOKA_BILLING_LIVE !== "1") return { enabled: false as const, reason: "Les prélèvements réels ne sont pas encore activés (validation commerciale en attente)." };
  return { enabled: true as const, livemode: cfg.livemode };
}

export class BillingError extends Error {}

export async function createSubscriptionCheckout(input: { businessId: string; businessName: string; email: string | null; planId: string; origin: string }): Promise<string> {
  const status = billingStatus();
  const stripe = stripeClient();
  if (!status.enabled || !stripe) throw new BillingError(status.enabled ? "Stripe indisponible." : status.reason);
  const t = await jobOp<{ plan_id: string; stripe_price_id: string | null; trial_days: number; stripe_customer_id: string | null; status: string } | null>("billing_target", { business_id: input.businessId, plan_id: input.planId });
  if (!t) throw new BillingError("Offre introuvable.");
  if (!t.stripe_price_id) throw new BillingError("Cette offre n'est pas encore disponible au paiement (prix Stripe non renseigné par Moka).");
  if (t.status === "active" || t.status === "trialing" || t.status === "past_due") throw new BillingError("Un abonnement est déjà en cours : utilisez « Gérer mon abonnement ».");
  let customer = t.stripe_customer_id;
  if (!customer) {
    const c = await stripe.customers.create(
      { email: input.email ?? undefined, name: input.businessName.slice(0, 100), metadata: { moka_business_id: input.businessId } },
      { idempotencyKey: `moka-billing-customer-${input.businessId}` },
    );
    customer = c.id;
    await jobOp("billing_customer", { business_id: input.businessId, customer_id: customer });
  }
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: input.businessId,
    line_items: [{ price: t.stripe_price_id, quantity: 1 }],
    subscription_data: { metadata: { moka_business_id: input.businessId }, ...(t.trial_days > 0 ? { trial_period_days: t.trial_days } : {}) },
    locale: "fr",
    success_url: `${input.origin}/parametres/abonnement?retour=ok`,
    cancel_url: `${input.origin}/parametres/abonnement?retour=annule`,
  });
  if (!session.url) throw new BillingError("Stripe n'a pas renvoyé de page de paiement.");
  return session.url;
}

export async function billingPortalUrl(customerId: string, origin: string): Promise<string> {
  const stripe = stripeClient();
  if (!stripe || !billingStatus().enabled) throw new BillingError("Stripe indisponible.");
  return (await stripe.billingPortal.sessions.create({ customer: customerId, return_url: `${origin}/parametres/abonnement`, locale: "fr" })).url;
}

export function verifyBillingWebhook(rawBody: string, signature: string | null): Stripe.Event {
  const stripe = stripeClient();
  const secret = process.env.STRIPE_BILLING_WEBHOOK_SECRET?.trim();
  if (!stripe || !secret) throw new BillingError("NOT_CONFIGURED");
  if (!signature) throw new BillingError("BAD_SIGNATURE");
  try {
    return stripe.webhooks.constructEvent(rawBody, signature, secret);
  } catch {
    throw new BillingError("BAD_SIGNATURE");
  }
}

function syncPayload(sub: Stripe.Subscription, at: number) {
  const item = sub.items?.data?.[0] as (Stripe.SubscriptionItem & { current_period_end?: number }) | undefined;
  const periodEnd = (sub as unknown as { current_period_end?: number }).current_period_end ?? item?.current_period_end ?? null;
  return {
    business_id: typeof sub.metadata?.moka_business_id === "string" ? sub.metadata.moka_business_id : null,
    customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    subscription_id: sub.id,
    price_id: item?.price?.id ?? null,
    status: sub.status,
    trial_end: sub.trial_end ?? null,
    current_period_end: periodEnd,
    cancel_at_period_end: sub.cancel_at_period_end,
    livemode: sub.livemode,
    event_at: at,
  };
}

const BILLING_EVENTS = new Set(["checkout.session.completed", "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted", "invoice.paid", "invoice.payment_failed", "invoice.finalized"]);

/** Traite un événement de facturation vérifié (idempotent via le journal des événements). */
export async function handleBillingEvent(event: Stripe.Event): Promise<string> {
  if (event.account) return "ignored"; // événement d'un compte connecté : pas de la facturation Moka
  const begin = await paymentOp<{ duplicate: boolean }>("event_begin", { id: event.id, type: event.type, account: null, livemode: event.livemode, created: event.created });
  if (begin.duplicate) return "duplicate";
  if (!BILLING_EVENTS.has(event.type)) {
    await paymentOp("event_finish", { id: event.id, status: "ignored", outcome: "type non traité" });
    return "ignored";
  }
  try {
    let outcome = "processed";
    if (event.type === "checkout.session.completed") {
      const s = event.data.object as Stripe.Checkout.Session;
      if (s.mode !== "subscription" || !s.subscription) outcome = "ignored";
      else {
        const sub = await stripeClient()!.subscriptions.retrieve(typeof s.subscription === "string" ? s.subscription : s.subscription.id);
        await jobOp("billing_subscription", { ...syncPayload(sub, event.created), business_id: s.client_reference_id ?? sub.metadata?.moka_business_id ?? null });
      }
    } else if (event.type.startsWith("customer.subscription.")) {
      await jobOp("billing_subscription", syncPayload(event.data.object as Stripe.Subscription, event.created));
    } else {
      const inv = event.data.object as Stripe.Invoice;
      await jobOp("billing_invoice", {
        customer_id: typeof inv.customer === "string" ? inv.customer : inv.customer?.id,
        invoice_id: inv.id,
        amount_cents: event.type === "invoice.paid" ? inv.amount_paid : inv.amount_due,
        currency: inv.currency,
        status: event.type === "invoice.payment_failed" ? "payment_failed" : inv.status,
        hosted_invoice_url: inv.hosted_invoice_url ?? null,
        period_start: inv.period_start,
        period_end: inv.period_end,
      });
    }
    await paymentOp("event_finish", { id: event.id, status: "processed", outcome });
    return outcome;
  } catch (e) {
    await paymentOp("event_finish", { id: event.id, status: "failed", error: (e as Error).message?.slice(0, 80) }).catch(() => null);
    throw e;
  }
}
