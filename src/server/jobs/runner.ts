import "server-only";
import { createSupabasePublicClient } from "@/server/integrations/supabase/public";
import { travelSecret } from "@/server/travel/service";
import { signedJobOp, type JobOp } from "@/server/payments/signing";
import { sendEmail } from "@/server/notifications/mailer";
import { renderAutomated, type AutomatedData, type AutomatedKind } from "@/server/notifications/automated";
import { getSiteUrl, isDemo } from "@/lib/env";

/**
 * Tâches planifiées (toutes les 15 min) : planifie les rappels, envoie la file,
 * purge chaque nuit. Écritures par opérations signées (public.server_job_op).
 * Idempotent : un message réservé ne peut pas être envoyé deux fois ; un échec
 * est retenté avec un délai croissant (5, 10, 20, 40 min), puis marqué « échoué ».
 */
export class JobError extends Error {}

export async function jobOp<T = Record<string, unknown>>(op: JobOp, payload: Record<string, unknown>): Promise<T> {
  const secret = travelSecret();
  const supabase = createSupabasePublicClient();
  if (!secret || !supabase) throw new JobError("NOT_CONFIGURED");
  const { data, error } = await supabase.rpc("server_job_op", signedJobOp(op, payload, secret));
  if (error) throw new JobError(error.message?.match(/MOKA_[A-Z_]+/)?.[0] ?? "DB_ERROR");
  return data as T;
}

export interface RunReport {
  claimed: number;
  sent: number;
  simulated: number;
  failed: number;
  skipped: number;
  purged: boolean;
}

type Sender = typeof sendEmail;

export async function runNotificationJobs({ purge = false, send = sendEmail as Sender, maxBatches = 4 } = {}): Promise<RunReport> {
  const report: RunReport = { claimed: 0, sent: 0, simulated: 0, failed: 0, skipped: 0, purged: false };
  await jobOp("schedule", {});
  const siteUrl = getSiteUrl();
  for (let i = 0; i < maxBatches; i++) {
    const { items } = await jobOp<{ items: { id: string; kind: AutomatedKind; recipient: string; data: AutomatedData }[] }>("claim", { limit: 50 });
    if (!items.length) break;
    report.claimed += items.length;
    for (const it of items) {
      let status: "sent" | "simulated" | "failed" | "skipped" = "failed";
      let error: string | null = null;
      let provider: string | null = null;
      let messageId: string | null = null;
      try {
        const email = renderAutomated(it.kind, it.data, { siteUrl });
        // Démo : jamais d'email réel (le pilote d'envoi est « simulé » en démo).
        const r = await send({ to: it.recipient, subject: email.subject, html: email.html, text: email.text, replyTo: it.data.reply_to ?? undefined });
        status = r.status;
        error = r.error ?? null;
        provider = r.provider ?? null;
        messageId = r.messageId ?? null;
        if (isDemo && status === "sent") status = "simulated";
      } catch (e) {
        error = (e as Error).message?.slice(0, 300) ?? "Erreur";
      }
      await jobOp("complete", { id: it.id, status, error, provider, message_id: messageId });
      report[status === "sent" ? "sent" : status === "simulated" ? "simulated" : status === "skipped" ? "skipped" : "failed"]++;
    }
  }
  if (purge) {
    await jobOp("purge", {});
    report.purged = true;
  }
  return report;
}
