import type { Metadata } from "next";
import { CalendarDays, Car, CreditCard, Mail, PiggyBank, ShieldCheck, Sparkles, Users } from "lucide-react";
import { PageIntro, SignupCta } from "@/components/marketing/site-shell";

export const metadata: Metadata = { title: "Fonctionnalités", description: "Agenda, réservation en ligne, déplacements à domicile, acomptes et rentabilité pour les pros de la beauté." };

const FEATURES = [
  { icon: CalendarDays, title: "Agenda et disponibilités", text: "Vue jour, semaine et mois, horaires d'ouverture, pauses, congés et temps de préparation entre deux rendez-vous. Aucun chevauchement possible, même à deux secondes d'écart." },
  { icon: Car, title: "Déplacements à domicile", text: "Zones d'intervention, frais de déplacement et temps de trajet estimés avec les données de l'IGN. Quand l'estimation est impossible, Moka vous le dit au lieu d'inventer une durée." },
  { icon: Sparkles, title: "Page de réservation en ligne", text: "Votre carte de prestations, vos créneaux réellement libres, et une confirmation immédiate. Vos clientes peuvent modifier ou annuler selon vos règles." },
  { icon: CreditCard, title: "Acomptes sécurisés", text: "Demandez un acompte à la réservation via votre propre compte Stripe : l'argent va directement chez vous, jamais chez Moka. Remboursements suivis et historisés." },
  { icon: Mail, title: "Emails automatiques", text: "Confirmation, modification, annulation, rappel la veille (et 2 h avant si vous le souhaitez), récapitulatif de votre journée du lendemain. Vous choisissez ce que vous recevez." },
  { icon: Users, title: "Fichier clientes", text: "Historique, notes, préférences, import depuis un fichier CSV. Export et anonymisation en un clic pour répondre aux demandes RGPD." },
  { icon: PiggyBank, title: "Rentabilité", text: "Chiffre d'affaires, coûts produits, frais de déplacement et marge par prestation, par cliente et par mois. Exports CSV pour votre comptable." },
  { icon: ShieldCheck, title: "Données protégées", text: "Chaque espace est cloisonné au niveau de la base de données. Les numéros de carte ne passent jamais par Moka. Vos données restent téléchargeables à tout moment." },
];

export default function FeaturesPage() {
  return (
    <>
      <PageIntro kicker="Fonctionnalités" title="Tout ce qu'il faut pour gérer vos rendez-vous, rien de plus.">
        Pensé pour les esthéticiennes, prothésistes ongulaires, coiffeuses et maquilleuses, à domicile, en institut ou les deux.
      </PageIntro>
      <ul className="grid gap-4 sm:grid-cols-2">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <li key={title} className="rounded-2xl border border-border bg-card p-6">
            <Icon className="size-5 text-primary" aria-hidden />
            <h2 className="mt-4 font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
      <p className="mt-8 max-w-3xl text-sm text-muted-foreground">
        Pas encore disponible : SMS, boutique en ligne, marketplace, application mobile native. Moka Réservation fonctionne dans le navigateur de votre téléphone, tablette ou ordinateur.
      </p>
      <SignupCta />
    </>
  );
}
