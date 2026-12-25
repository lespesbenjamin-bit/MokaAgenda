import type { Metadata } from "next";
import { PageIntro, SignupCta } from "@/components/marketing/site-shell";

export const metadata: Metadata = { title: "Guide de démarrage" };

const STEPS: [string, string][] = [
  ["Créez votre espace", "Inscrivez-vous avec votre email, confirmez-le, puis suivez les 5 étapes : votre activité, votre façon de travailler (domicile, institut ou les deux), vos zones, vos horaires et vos premières prestations."],
  ["Complétez vos prestations", "Menu Prestations : durée, prix, temps de préparation, coût des produits. Ces informations servent aux créneaux proposés et au calcul de votre marge."],
  ["Réglez vos disponibilités", "Agenda → Disponibilités : horaires de chaque jour, pauses, congés. Pour le domicile, vérifiez votre point de départ et vos zones dans Paramètres → Déplacements et Zones."],
  ["Importez vos clientes", "Menu Clientes → Importer un fichier CSV (export de votre ancien outil ou d'un tableur). Vérifiez l'aperçu avant de valider."],
  ["Activez la réservation en ligne", "Paramètres → Réservation en ligne : choisissez votre adresse de page, le délai minimum, les règles d'annulation, puis activez. Partagez le lien sur Instagram, Google ou par SMS."],
  ["Demandez un acompte (facultatif)", "Paramètres → Paiement en ligne → Connecter Stripe. Une fois votre compte Stripe validé, choisissez les prestations pour lesquelles un acompte est demandé."],
  ["Choisissez vos notifications", "Paramètres → Notifications : rappels aux clientes (veille, 2 h avant), emails que vous souhaitez recevoir, heure du récapitulatif du lendemain."],
  ["Suivez votre activité", "Le tableau de bord montre vos prochains rendez-vous ; Finances → Rentabilité montre ce qui vous rapporte vraiment. Exportez en CSV pour votre comptable."],
];

export default function GuidePage() {
  return (
    <>
      <PageIntro kicker="Guide" title="Bien démarrer en 8 étapes">Comptez environ 30 minutes pour un espace prêt à recevoir des réservations.</PageIntro>
      <ol className="flex max-w-3xl flex-col gap-3">
        {STEPS.map(([t, d], i) => (
          <li key={t} className="flex gap-4 rounded-2xl border border-border bg-card p-5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">{i + 1}</span>
            <div><h2 className="font-semibold">{t}</h2><p className="mt-1 text-sm text-muted-foreground">{d}</p></div>
          </li>
        ))}
      </ol>
      <SignupCta />
    </>
  );
}
