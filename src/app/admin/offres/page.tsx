import { PlanForm, type PlanRow } from "@/components/admin/admin-forms";
import { requirePlatformAdmin } from "@/server/services/admin";
import { billingStatus } from "@/server/billing/service";

export default async function AdminPlansPage() {
  const { supabase } = await requirePlatformAdmin();
  const { data } = await supabase.rpc("admin_lists");
  const plans = ((data as { plans?: PlanRow[] } | null)?.plans ?? []) as PlanRow[];
  const billing = billingStatus();
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-2xl font-bold">Offres et tarifs</h1>
      <p className="text-sm text-muted-foreground">
        Les offres publiques apparaissent sur la page Tarifs. Pour qu&apos;une offre payante soit souscriptible, créez le produit et son prix dans Stripe (Produits → Ajouter), puis collez l&apos;identifiant <code>price_…</code>. {billing.enabled ? "" : billing.reason} Aucun tarif n&apos;est fixé sans votre décision.
      </p>
      {plans.map((p) => <PlanForm key={p.id} plan={p} />)}
      <h2 className="mt-4 font-semibold">Nouvelle offre</h2>
      <PlanForm />
    </div>
  );
}
