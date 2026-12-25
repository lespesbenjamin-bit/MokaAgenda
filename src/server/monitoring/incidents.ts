import "server-only";
import { jobOp } from "@/server/jobs/runner";
import { sendEmail } from "@/server/notifications/mailer";

/**
 * Suivi des erreurs : journal « incidents » en base (regroupés par code),
 * alerte email à ALERT_EMAIL pour un incident critique (une par heure au plus).
 * Jamais de donnée personnelle : un code, un message court, un contexte technique.
 */
export type IncidentSource = "booking" | "payment" | "billing" | "email" | "travel" | "cron" | "app" | "webhook";

export async function reportIncident(i: { source: IncidentSource; severity: "info" | "warning" | "critical"; code: string; message?: string; businessId?: string | null; context?: Record<string, string | number | boolean | null> }) {
  console.error(JSON.stringify({ level: i.severity, source: i.source, code: i.code, message: i.message?.slice(0, 200) }));
  try {
    const r = await jobOp<{ id: string; alert: boolean }>("incident", {
      source: i.source,
      severity: i.severity,
      code: i.code.slice(0, 80),
      message: i.message?.slice(0, 300) ?? null,
      business_id: i.businessId ?? null,
      context: i.context ?? {},
    });
    const to = process.env.ALERT_EMAIL?.trim();
    if (r.alert && to) {
      await sendEmail({
        to,
        subject: `[Moka] Incident critique : ${i.code}`,
        text: `Source : ${i.source}\nCode : ${i.code}\n${i.message ?? ""}\n\nDétails : espace administrateur → Incidents.`,
        html: `<p><strong>Source :</strong> ${i.source}<br><strong>Code :</strong> ${i.code}</p><p>${(i.message ?? "").replace(/[<>&]/g, "")}</p><p>Détails : espace administrateur → Incidents.</p>`,
      });
    }
  } catch {
    // Le suivi des incidents ne doit jamais faire échouer l'action en cours.
  }
}
