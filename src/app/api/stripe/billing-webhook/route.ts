import { NextResponse } from "next/server";
import { BillingError, handleBillingEvent, verifyBillingWebhook } from "@/server/billing/service";
import { reportIncident } from "@/server/monitoring/incidents";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Webhook Stripe Billing (abonnements Moka) — distinct du webhook des paiements des clientes. */
export async function POST(request: Request) {
  const body = await request.text();
  let event;
  try {
    event = verifyBillingWebhook(body, request.headers.get("stripe-signature"));
  } catch (e) {
    const notConfigured = e instanceof BillingError && e.message === "NOT_CONFIGURED";
    return NextResponse.json({ error: notConfigured ? "Non configuré" : "Signature invalide" }, { status: notConfigured ? 503 : 400 });
  }
  try {
    return NextResponse.json({ received: true, outcome: await handleBillingEvent(event) });
  } catch {
    await reportIncident({ source: "billing", severity: "warning", code: "BILLING_WEBHOOK_RETRY", message: `Événement ${event.type} à reprendre` });
    return NextResponse.json({ error: "Traitement à reprendre" }, { status: 500 });
  }
}
