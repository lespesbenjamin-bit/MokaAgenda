import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro, SignupCta } from "@/components/marketing/site-shell";

export const metadata: Metadata = { title: "Questions fréquentes" };

const QA: [string, React.ReactNode][] = [
  ["Est-ce que Moka Réservation est payant ?", <>Pendant la bêta, non. Les tarifs définitifs seront annoncés à l&apos;avance sur la page <Link href="/tarifs">Tarifs</Link>, et aucun prélèvement n&apos;aura lieu sans votre accord.</>],
  ["Je travaille à domicile ET en institut, ça marche ?", "Oui. Vous choisissez pour chaque prestation où elle a lieu, et l'agenda tient compte des trajets entre deux rendez-vous à domicile."],
  ["Comment sont calculés les temps de trajet ?", "Avec le service d'itinéraire de l'IGN (Géoplateforme). Si l'adresse est introuvable ou le service indisponible, Moka l'indique clairement et ne propose pas de créneau basé sur une estimation inventée."],
  ["Où va l'argent des acomptes ?", "Directement sur votre propre compte Stripe. Moka ne touche jamais l'argent de vos clientes et ne voit jamais leurs numéros de carte."],
  ["Mes clientes reçoivent-elles des rappels ?", "Oui, par email la veille du rendez-vous, et 2 h avant si vous activez cette option dans Paramètres → Notifications. Les SMS ne sont pas encore proposés."],
  ["Puis-je récupérer mes données ?", "Oui, à tout moment : Paramètres → Compte et données → « Télécharger l'export complet ». Les exports comptables CSV sont dans Finances."],
  ["Une cliente me demande de supprimer ses données, je fais comment ?", "Ouvrez sa fiche → onglet Finances → Données personnelles (RGPD). Vous pouvez exporter ses données puis les supprimer : son nom et ses coordonnées disparaissent, vos montants comptables restent justes."],
  ["Comment supprimer mon compte ?", "Paramètres → Compte et données → « Envoyer la demande ». Téléchargez vos données avant : l'équipe Moka traite la demande sous 30 jours et vous confirme la suppression."],
  ["Mes données sont-elles visibles par l'équipe Moka ?", "Non. L'espace d'administration ne montre que des chiffres agrégés (nombre de rendez-vous, état technique), jamais les fiches de vos clientes. Chaque action d'administration est journalisée."],
];

export default function FaqPage() {
  return (
    <>
      <PageIntro kicker="FAQ" title="Questions fréquentes" />
      <div className="flex max-w-3xl flex-col gap-3">
        {QA.map(([q, a]) => (
          <details key={q} className="group rounded-2xl border border-border bg-card p-5">
            <summary className="cursor-pointer list-none font-semibold marker:hidden">{q}</summary>
            <div className="mt-3 text-sm text-muted-foreground [&_a]:text-primary [&_a]:underline">{a}</div>
          </details>
        ))}
      </div>
      <p className="mt-8 text-sm text-muted-foreground">Une autre question ? <Link href="/contact" className="text-primary underline">Écrivez-nous</Link>.</p>
      <SignupCta />
    </>
  );
}
