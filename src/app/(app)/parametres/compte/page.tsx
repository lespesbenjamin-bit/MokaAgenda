import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormAlert } from "@/components/ui/form-alert";
import { AccountDeletionForm, DownloadLink } from "@/components/account/account-forms";
import { requireBusinessContext } from "@/server/services/business-context";
import { createSupabaseServerClient } from "@/server/integrations/supabase/server";

export const metadata: Metadata = { title: "Compte et données" };
export const dynamic = "force-dynamic";

const ACTION: Record<string, string> = {
  "customer.exported": "Export des données d'une cliente", "customer.anonymized": "Suppression des données d'une cliente",
  "account.exported": "Export complet du compte", "account.deletion_requested": "Demande de suppression du compte",
  "admin.business_suspended": "Compte suspendu par Moka", "admin.business_reactivated": "Compte réactivé par Moka", "admin.plan_assigned": "Offre modifiée par Moka",
};

export default async function AccountPage() {
  const ctx = await requireBusinessContext();
  if (ctx.role !== "business_owner") notFound();
  const supabase = await createSupabaseServerClient();
  const [{ data: log }, { data: requests }] = await Promise.all([
    supabase.from("audit_log").select("id, action, created_at, actor_kind").eq("business_id", ctx.business.id).order("created_at", { ascending: false }).limit(30),
    supabase.from("data_requests").select("id, kind, status, created_at").eq("business_id", ctx.business.id).order("created_at", { ascending: false }),
  ]);
  const tz = ctx.settings?.timezone ?? "Europe/Paris";
  const openDeletion = requests?.find((r) => r.kind === "account_deletion" && (r.status === "open" || r.status === "in_progress"));
  return (
    <div>
      <PageHeader title="Paramètres" description="Vos données, leur export et leur suppression (RGPD)." />
      <SettingsTabs active="/parametres/compte" />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Télécharger mes données</CardTitle><CardDescription>Toutes les données de votre entreprise dans un fichier (format JSON, lisible par d&apos;autres logiciels).</CardDescription></CardHeader>
          <CardContent className="flex flex-col gap-3">
            <DownloadLink href="/api/compte/export">Télécharger l&apos;export complet</DownloadLink>
            <p className="text-xs text-muted-foreground">Pour une seule cliente : sa fiche → « Données personnelles ». Exports comptables : Finances → Exports CSV.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Supprimer mon compte</CardTitle><CardDescription>Votre demande est traitée par l&apos;équipe Moka sous 30 jours au plus.</CardDescription></CardHeader>
          <CardContent>{openDeletion ? <FormAlert type="info">Demande envoyée le {new Date(openDeletion.created_at).toLocaleDateString("fr-FR", { timeZone: tz })} : nous vous recontactons.</FormAlert> : <AccountDeletionForm />}</CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Journal des actions sensibles</CardTitle><CardDescription>Exports, suppressions et interventions de l&apos;équipe Moka sur votre compte. Ce journal ne peut pas être modifié.</CardDescription></CardHeader>
          <CardContent>
            {!log?.length ? <p className="text-sm text-muted-foreground">Aucune action enregistrée.</p> : (
              <ul className="divide-y divide-border text-sm">
                {log.map((l) => (
                  <li key={l.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>{ACTION[l.action] ?? l.action}</span>
                    <span className="text-muted-foreground">{new Date(l.created_at).toLocaleString("fr-FR", { timeZone: tz, dateStyle: "short", timeStyle: "short" })}{l.actor_kind === "platform_admin" ? " · équipe Moka" : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <p className="text-sm text-muted-foreground lg:col-span-2">
          Voir aussi la <Link href="/confidentialite" className="font-medium text-primary hover:underline">politique de confidentialité</Link> et la <Link href="/sous-traitants" className="font-medium text-primary hover:underline">liste des sous-traitants</Link>.
        </p>
      </div>
    </div>
  );
}
