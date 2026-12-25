import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormAlert } from "@/components/ui/form-alert";
import { BillingPortalButton, ChoosePlanButton } from "@/components/account/account-forms";
import { formatEuros } from "@/lib/domain/pricing";
import { requireBusinessContext } from "@/server/services/business-context";
import { createSupabaseServerClient } from "@/server/integrations/supabase/server";
import { billingStatus } from "@/server/billing/service";

export const metadata: Metadata = { title: "Abonnement" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { beta: "Bêta (gratuit)", trialing: "Période d'essai", active: "Actif", past_due: "Paiement en retard", unpaid: "Impayé", canceled: "Résilié", incomplete: "Paiement à finaliser" };

export default async function SubscriptionPage({ searchParams }: PageProps<"/parametres/abonnement">) {
  const ctx = await requireBusinessContext();
  if (ctx.role !== "business_owner") notFound();
  const sp = await searchParams;
  const supabase = await createSupabaseServerClient();
  const [{ data: sub }, { data: plans }, { data: invoices }] = await Promise.all([
    supabase.from("business_subscriptions").select("*").eq("business_id", ctx.business.id).maybeSingle(),
    supabase.from("plans").select("*").eq("is_public", true).order("position"),
    supabase.from("subscription_invoices").select("*").eq("business_id", ctx.business.id).order("created_at", { ascending: false }).limit(24),
  ]);
  const billing = billingStatus();
  const current = plans?.find((p) => p.id === sub?.plan_id);
  const tz = ctx.settings?.timezone ?? "Europe/Paris";
  const d = (x: string | null) => (x ? new Date(x).toLocaleDateString("fr-FR", { timeZone: tz, dateStyle: "long" }) : "—");
  return (
    <div>
      <PageHeader title="Paramètres" description="Votre abonnement à Moka Réservation. Indépendant des paiements de vos clientes." />
      <SettingsTabs active="/parametres/abonnement" />
      {sp.retour === "ok" && <div className="mb-4"><FormAlert type="success">Merci ! Votre abonnement est en cours d&apos;activation : il apparaît ici dès que Stripe le confirme.</FormAlert></div>}
      {(sub?.status === "past_due" || sub?.status === "unpaid") && <div className="mb-4"><FormAlert type="error">Le dernier paiement de votre abonnement a échoué. Mettez à jour votre carte via « Gérer mon abonnement ». Vos données restent intactes.</FormAlert></div>}
      <div className="grid items-start gap-6 lg:grid-cols-[22rem_1fr]">
        <Card>
          <CardHeader><CardTitle>Votre offre</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            <p className="font-display text-xl font-bold">{current?.name ?? sub?.plan_id ?? "—"}</p>
            <p>Statut : <strong>{STATUS[sub?.status ?? "beta"]}</strong></p>
            {sub?.trial_ends_at && <p>Fin de l&apos;essai : {d(sub.trial_ends_at)}</p>}
            {sub?.current_period_end && <p>{sub.cancel_at_period_end ? "Se termine le" : "Prochain renouvellement"} : {d(sub.current_period_end)}</p>}
            {sub?.stripe_customer_id && <BillingPortalButton />}
          </CardContent>
        </Card>
        <div className="flex flex-col gap-4">
          {!billing.enabled && <FormAlert type="info">{billing.reason} Pendant la bêta, Moka Réservation est gratuit.</FormAlert>}
          <div className="grid gap-4 md:grid-cols-2">
            {plans?.map((p) => (
              <Card key={p.id} className={p.id === sub?.plan_id ? "border-primary" : undefined}>
                <CardHeader>
                  <CardTitle>{p.name}</CardTitle>
                  <CardDescription>{p.price_cents ? `${formatEuros(p.price_cents)} ${p.billing_interval === "year" ? "par an" : "par mois"}` : "Gratuit"}{p.trial_days ? ` · ${p.trial_days} jours d'essai` : ""}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 text-sm">
                  {p.description && <p className="text-muted-foreground">{p.description}</p>}
                  <ul className="flex flex-col gap-1">{(p.features as string[]).map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 text-success" /> {f}</li>)}</ul>
                  {p.id === sub?.plan_id ? <p className="font-semibold text-primary">Offre actuelle</p> : p.price_cents && billing.enabled && p.stripe_price_id && !sub?.stripe_subscription_id ? <ChoosePlanButton planId={p.id} label="Choisir cette offre" /> : null}
                </CardContent>
              </Card>
            ))}
          </div>
          <Card>
            <CardHeader><CardTitle>Factures</CardTitle></CardHeader>
            <CardContent>
              {!invoices?.length ? <p className="text-sm text-muted-foreground">Aucune facture.</p> : (
                <ul className="divide-y divide-border text-sm">
                  {invoices.map((i) => (
                    <li key={i.id} className="flex flex-wrap justify-between gap-2 py-2">
                      <span>{d(i.period_start ?? i.created_at)} · {formatEuros(i.amount_cents)} · {i.status === "paid" ? "payée" : i.status === "payment_failed" ? "paiement échoué" : i.status}</span>
                      {i.hosted_invoice_url && <a className="font-medium text-primary hover:underline" href={i.hosted_invoice_url} target="_blank" rel="noopener noreferrer">Voir la facture</a>}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
