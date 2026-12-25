import type { Metadata } from "next";
import { Check } from "lucide-react";
import { PageIntro, SignupCta } from "@/components/marketing/site-shell";
import { formatEuros } from "@/lib/domain/pricing";
import { createSupabasePublicClient } from "@/server/integrations/supabase/public";

export const metadata: Metadata = { title: "Tarifs", description: "Les offres Moka Réservation." };
export const revalidate = 300;

interface Plan { id: string; name: string; description: string | null; price_cents: number | null; billing_interval: string; trial_days: number; features: string[] }

async function loadPlans(): Promise<Plan[]> {
  const supabase = createSupabasePublicClient();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("public_plans");
  return error ? [] : ((data ?? []) as Plan[]);
}

export default async function PricingPage() {
  const plans = await loadPlans();
  return (
    <>
      <PageIntro kicker="Tarifs" title="Des offres simples, sans engagement.">
        Les frais de paiement des acomptes sont facturés par Stripe directement sur votre compte, Moka ne prend aucune commission sur vos encaissements.
      </PageIntro>
      {plans.length === 0 ? (
        <p className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">Les offres ne peuvent pas être affichées pour le moment. Contactez-nous pour en savoir plus.</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-3">
          {plans.map((p) => (
            <li key={p.id} className="flex flex-col rounded-2xl border border-border bg-card p-6">
              <h2 className="font-display text-xl font-bold">{p.name}</h2>
              <p className="mt-2 font-display text-3xl font-bold tabular-nums">
                {p.price_cents ? formatEuros(p.price_cents) : "Gratuit"}
                {p.price_cents ? <span className="text-sm font-medium text-muted-foreground"> TTC / {p.billing_interval === "year" ? "an" : "mois"}</span> : null}
              </p>
              {p.trial_days > 0 && <p className="mt-1 text-sm text-primary">{p.trial_days} jours d&apos;essai gratuit</p>}
              {p.description && <p className="mt-3 text-sm text-muted-foreground">{p.description}</p>}
              <ul className="mt-4 flex flex-col gap-2 text-sm">
                {p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />{f}</li>)}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6 max-w-3xl text-sm text-muted-foreground">Pendant la bêta, l&apos;accès est gratuit. Les tarifs définitifs seront annoncés au moins 30 jours avant toute facturation, et rien ne sera prélevé sans votre accord explicite.</p>
      <SignupCta />
    </>
  );
}
