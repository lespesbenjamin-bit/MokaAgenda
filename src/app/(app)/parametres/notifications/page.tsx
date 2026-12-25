import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormAlert } from "@/components/ui/form-alert";
import { NotificationSettingsForm, type NotificationSettings } from "@/components/account/account-forms";
import { requireBusinessContext } from "@/server/services/business-context";
import { createSupabaseServerClient } from "@/server/integrations/supabase/server";
import { mailDriver } from "@/server/notifications/mailer";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

const KIND: Record<string, string> = {
  booking_confirmed_customer: "Confirmation (cliente)", booking_new_pro: "Nouvelle réservation (vous)", booking_cancelled_customer: "Annulation (cliente)",
  booking_cancelled_pro: "Annulation (vous)", booking_rescheduled_customer: "Modification (cliente)", booking_rescheduled_pro: "Modification (vous)",
  reminder_customer_24h: "Rappel 24 h (cliente)", reminder_customer_2h: "Rappel 2 h (cliente)", pro_daily_digest: "Récapitulatif du lendemain (vous)",
  payment_received_pro: "Paiement reçu (vous)", payment_failed_pro: "Paiement refusé (vous)", refund_customer: "Remboursement (cliente)",
};
const STATUS: Record<string, string> = { pending: "programmé", sending: "en cours", sent: "envoyé", simulated: "simulé (démo)", skipped: "non envoyé", failed: "échec" };

export default async function NotificationSettingsPage() {
  const ctx = await requireBusinessContext();
  if (ctx.role !== "business_owner") notFound();
  const supabase = await createSupabaseServerClient();
  const [{ data: s }, { data: log }] = await Promise.all([
    supabase.from("notification_settings").select("*").eq("business_id", ctx.business.id).maybeSingle(),
    supabase.from("notifications").select("id, kind, status, scheduled_for, sent_at, error, attempts").eq("business_id", ctx.business.id).order("created_at", { ascending: false }).limit(30),
  ]);
  const driver = mailDriver();
  return (
    <div>
      <PageHeader title="Paramètres" description="Les emails envoyés automatiquement à vos clientes et à vous." />
      <SettingsTabs active="/parametres/notifications" />
      {driver === "disabled" && <div className="mb-4"><FormAlert type="info">L&apos;envoi d&apos;emails n&apos;est pas encore configuré sur le serveur : les messages sont enregistrés mais pas envoyés (voir le guide de déploiement, « Emails »).</FormAlert></div>}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Emails automatiques</CardTitle><CardDescription>Heures calculées dans le fuseau de votre entreprise.</CardDescription></CardHeader>
          <CardContent>{s && <NotificationSettingsForm s={s as NotificationSettings} />}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Journal des envois</CardTitle><CardDescription>Les 30 derniers messages. Un échec est retenté automatiquement (4 nouveaux essais).</CardDescription></CardHeader>
          <CardContent>
            {!log?.length ? <p className="text-sm text-muted-foreground">Aucun email pour l&apos;instant.</p> : (
              <ul className="divide-y divide-border text-sm">
                {log.map((n) => (
                  <li key={n.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>{KIND[n.kind] ?? n.kind}</span>
                    <span className={n.status === "failed" ? "font-semibold text-destructive" : "text-muted-foreground"}>
                      {STATUS[n.status] ?? n.status} · {new Date(n.sent_at ?? n.scheduled_for).toLocaleString("fr-FR", { timeZone: ctx.settings?.timezone ?? "Europe/Paris", dateStyle: "short", timeStyle: "short" })}
                      {n.attempts > 1 ? ` · ${n.attempts} essais` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
