import { NextResponse, type NextRequest } from "next/server";
import { cronAuthorized } from "@/server/security/cron";
import { reportIncident } from "@/server/monitoring/incidents";
import { reconcileAll } from "@/server/payments/service";
import { readStripeConfig } from "@/server/payments/stripe";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";


/** Réconciliation quotidienne (tâche planifiée Vercel) : rattrape un webhook perdu et relance les remboursements en attente. */
async function handle(request: NextRequest) {
  if (!cronAuthorized(request.headers.get("authorization"))) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  if (!readStripeConfig()) return NextResponse.json({ ok: true, skipped: "Stripe non configuré" });
  try {
    return NextResponse.json({ ok: true, ...(await reconcileAll()) });
  } catch (e) {
    await reportIncident({ source: "payment", severity: "critical", code: "RECONCILE_FAILED", message: e instanceof Error ? e.message : "Erreur" });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
