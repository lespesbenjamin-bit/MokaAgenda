import { AppShell } from "@/components/layout/app-shell";
import { requireBusinessContext } from "@/server/services/business-context";
import { ACTIVITY_MODE_LABELS } from "@/lib/validation/onboarding";
import { createSupabaseServerClient } from "@/server/integrations/supabase/server";

/**
 * Espace professionnel : vérifie côté serveur la session (requireUser) et
 * l'entreprise de l'utilisatrice ; redirige vers l'onboarding si besoin.
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await requireBusinessContext();
  const { data: status } = await (await createSupabaseServerClient()).rpc("business_status", { p_business: ctx.business.id });
  const st = status as { suspended_at: string | null; suspended_reason: string | null; subscription_status: string } | null;
  return (
    <AppShell
      identity={{
        name: ctx.business.name,
        logoUrl: ctx.logoUrl,
        subtitle: ctx.business.activity_mode ? ACTIVITY_MODE_LABELS[ctx.business.activity_mode].title : "",
      }}
    >
      {st?.suspended_at && (
        <div role="alert" className="mb-6 rounded-2xl border border-destructive/40 bg-card p-4 text-sm">
          <strong>Compte suspendu par l&apos;équipe Moka.</strong> Votre page de réservation en ligne est désactivée. Motif : {st.suspended_reason}. Vos données restent intactes et téléchargeables (Paramètres → Compte et données). Contact : page Contact.
        </div>
      )}
      {(st?.subscription_status === "past_due" || st?.subscription_status === "unpaid") && !st?.suspended_at && (
        <div role="alert" className="mb-6 rounded-2xl border border-warning/50 bg-warning-soft p-4 text-sm">
          Le paiement de votre abonnement Moka a échoué. Mettez à jour votre carte dans Paramètres → Abonnement.
        </div>
      )}
      {children}
    </AppShell>
  );
}
