import { formatEuros } from "@/lib/domain/pricing";
import { BusinessAdminActions, CloseItem } from "@/components/admin/admin-forms";
import { requirePlatformAdmin } from "@/server/services/admin";
import { mailDriver } from "@/server/notifications/mailer";
import { readStripeConfig } from "@/server/payments/stripe";
import { billingStatus } from "@/server/billing/service";
import { travelSecret } from "@/server/travel/service";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = Record<string, any>;
const d = (x: string | null) => (x ? new Date(x).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" }) : "—");
const SUB: Record<string, string> = { beta: "Bêta", trialing: "Essai", active: "Actif", past_due: "En retard", unpaid: "Impayé", canceled: "Résilié", incomplete: "Incomplet" };

function Stat({ label, value, warn }: { label: string; value: string | number; warn?: boolean }) {
  return (
    <div className={`rounded-2xl border bg-card p-4 ${warn ? "border-warning" : "border-border"}`}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

export default async function AdminPage() {
  const { supabase } = await requirePlatformAdmin();
  const [{ data: o }, { data: list }, { data: lists }] = await Promise.all([supabase.rpc("admin_overview"), supabase.rpc("admin_businesses"), supabase.rpc("admin_lists")]);
  const ov = (o ?? {}) as J;
  const businesses = (list ?? []) as J[];
  const l = (lists ?? {}) as J;
  const plans = ((l.plans ?? []) as J[]).filter((p) => p.is_active).map((p) => ({ id: p.id as string, name: p.name as string }));
  const stripe = readStripeConfig();
  const integrations: [string, boolean, string][] = [
    ["Emails (Resend)", mailDriver() === "resend", mailDriver() === "simulated" ? "simulés (démo)" : mailDriver()],
    ["Stripe (arrhes)", Boolean(stripe), stripe ? (stripe.livemode ? "mode réel" : "mode test") : "non configuré"],
    ["Webhook Stripe", Boolean(stripe?.webhookSecret), stripe?.webhookSecret ? "configuré" : "absent"],
    ["Abonnements (Billing)", billingStatus().enabled, billingStatus().enabled ? "actif" : "inactif"],
    ["Clé de signature serveur", Boolean(travelSecret()), travelSecret() ? "présente" : "absente"],
    ["Tâches planifiées", Boolean(process.env.CRON_SECRET), process.env.CRON_SECRET ? `dernier envoi ${d(ov.last_job_run ?? null)}` : "CRON_SECRET absent"],
    ["Alertes email", Boolean(process.env.ALERT_EMAIL), process.env.ALERT_EMAIL ? "configurées" : "ALERT_EMAIL absent"],
  ];
  return (
    <div className="flex flex-col gap-8">
      <section>
        <h1 className="mb-1 font-display text-2xl font-bold">Vue d&apos;ensemble</h1>
        <p className="mb-4 text-sm text-muted-foreground">Indicateurs agrégés. Aucune fiche cliente n&apos;est accessible depuis cet espace.</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
          <Stat label="Entreprises" value={ov.businesses ?? 0} />
          <Stat label="Onboarding terminé" value={ov.businesses_onboarded ?? 0} />
          <Stat label="Réservation en ligne active" value={ov.booking_enabled ?? 0} />
          <Stat label="RDV créés (30 j)" value={ov.appointments_30d ?? 0} />
          <Stat label="dont en ligne (30 j)" value={ov.online_bookings_30d ?? 0} />
          <Stat label="Arrhes encaissées (30 j)" value={formatEuros(ov.payments_30d_cents ?? 0)} />
          <Stat label="Comptes Stripe prêts" value={ov.stripe_accounts_ready ?? 0} />
          <Stat label="Emails en échec (7 j)" value={ov.emails_failed_7d ?? 0} warn={(ov.emails_failed_7d ?? 0) > 0} />
          <Stat label="Emails en attente" value={ov.emails_pending ?? 0} warn={(ov.emails_pending ?? 0) > 20} />
          <Stat label="Incidents ouverts" value={ov.open_incidents ?? 0} warn={(ov.open_incidents ?? 0) > 0} />
          <Stat label="Demandes RGPD" value={ov.open_data_requests ?? 0} warn={(ov.open_data_requests ?? 0) > 0} />
          <Stat label="Messages support" value={ov.open_support ?? 0} />
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-3 font-semibold">État des intégrations</h2>
        <ul className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {integrations.map(([n, ok, detail]) => <li key={n} className="flex justify-between gap-2"><span>{ok ? "✅" : "⚠️"} {n}</span><span className="text-muted-foreground">{detail}</span></li>)}
        </ul>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-3 font-semibold">Entreprises inscrites ({businesses.length})</h2>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Entreprises inscrites">
          <table className="w-full min-w-[60rem] text-sm">
            <thead className="text-left text-xs text-muted-foreground"><tr>{["Entreprise", "Propriétaire", "Inscrite", "Abonnement", "RDV (30 j / total)", "Clientes", "Stripe", "Emails en échec", ""].map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-border">
              {businesses.map((b) => (
                <tr key={b.id} className={b.suspended_at ? "bg-warning-soft" : undefined}>
                  <td className="px-2 py-2 align-top"><p className="font-semibold">{b.name}</p><p className="text-xs text-muted-foreground">{b.slug}{b.booking_enabled ? " · réservation active" : ""}{b.suspended_at ? ` · SUSPENDU : ${b.suspended_reason}` : ""}</p></td>
                  <td className="px-2 py-2 align-top">{b.owner_email ?? "—"}</td>
                  <td className="px-2 py-2 align-top">{d(b.created_at)}{b.onboarded ? "" : " (onboarding en cours)"}</td>
                  <td className="px-2 py-2 align-top">{b.plan_id} · {SUB[b.subscription_status] ?? b.subscription_status}</td>
                  <td className="px-2 py-2 align-top tabular-nums">{b.appointments_30d} / {b.appointments_total}</td>
                  <td className="px-2 py-2 align-top tabular-nums">{b.customers}</td>
                  <td className="px-2 py-2 align-top">{b.stripe_ready ? "prêt" : b.stripe_connected ? "à finaliser" : "—"}</td>
                  <td className="px-2 py-2 align-top tabular-nums">{b.emails_failed_7d}</td>
                  <td className="px-2 py-2 align-top"><BusinessAdminActions id={b.id} suspended={Boolean(b.suspended_at)} planId={b.plan_id} plans={plans} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="mb-3 font-semibold">Incidents</h2>
          {!(l.incidents ?? []).length ? <p className="text-sm text-muted-foreground">Aucun incident.</p> : (
            <ul className="divide-y divide-border text-sm">
              {(l.incidents as J[]).map((i) => (
                <li key={i.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
                  <div><p className="font-medium">{i.severity === "critical" ? "🔴" : i.severity === "warning" ? "🟠" : "🔵"} {i.code} <span className="text-muted-foreground">· {i.source}{i.business_name ? ` · ${i.business_name}` : ""}</span></p>
                    <p className="text-xs text-muted-foreground">{i.message} · {i.occurrences} fois · dernier : {d(i.last_seen_at)}{i.resolved_at ? ` · résolu ${d(i.resolved_at)}` : ""}</p></div>
                  {!i.resolved_at && <CloseItem id={i.id} kind="incident" label="Résolu" />}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="mb-3 font-semibold">Demandes RGPD et support</h2>
          {([...((l.data_requests ?? []) as J[]).map((r) => ({ ...r, k: "data_request" })), ...((l.support ?? []) as J[]).map((r) => ({ ...r, k: "support" }))] as (J & { k: "data_request" | "support" })[]).map((r) => (
            <div key={r.id} className="flex flex-wrap items-start justify-between gap-2 border-b border-border py-2 text-sm last:border-0">
              <div>
                <p className="font-medium">{r.k === "data_request" ? `Suppression de compte · ${r.business_name ?? "—"}` : `${r.topic} · ${r.name} <${r.email}>`}</p>
                <p className="whitespace-pre-line text-xs text-muted-foreground">{d(r.created_at)} · {r.message ?? ""}</p>
              </div>
              <CloseItem id={r.id} kind={r.k} />
            </div>
          ))}
          {!(l.data_requests ?? []).length && !(l.support ?? []).length && <p className="text-sm text-muted-foreground">Rien en attente.</p>}
        </section>
      </div>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-3 font-semibold">Journal des actions sensibles (50 dernières)</h2>
        <ul className="divide-y divide-border text-sm">
          {((l.audit ?? []) as J[]).map((a, i) => <li key={i} className="flex flex-wrap justify-between gap-2 py-1.5"><span>{a.action} {a.business_name ? `· ${a.business_name}` : ""}</span><span className="text-xs text-muted-foreground">{a.actor_kind} · {d(a.created_at)}</span></li>)}
        </ul>
      </section>
    </div>
  );
}
