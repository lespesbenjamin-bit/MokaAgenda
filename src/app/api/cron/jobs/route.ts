import { NextResponse, type NextRequest } from "next/server";
import { cronAuthorized } from "@/server/security/cron";
import { runNotificationJobs } from "@/server/jobs/runner";
import { reportIncident } from "@/server/monitoring/incidents";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Tâche planifiée toutes les 15 minutes (GitHub Actions ; Vercel Cron avec
 * l'offre Pro) : rappels, récapitulatifs, emails de paiement. Purge nocturne.
 */
async function handle(request: NextRequest) {
  if (!cronAuthorized(request.headers.get("authorization"))) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  const purge = request.nextUrl.searchParams.get("purge") === "1";
  try {
    return NextResponse.json({ ok: true, ...(await runNotificationJobs({ purge })) });
  } catch (e) {
    await reportIncident({ source: "cron", severity: "critical", code: "CRON_JOBS_FAILED", message: (e as Error).message });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
