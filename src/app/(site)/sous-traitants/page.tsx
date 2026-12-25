import type { Metadata } from "next";
import { LegalDraftNotice, PageIntro, Prose } from "@/components/marketing/site-shell";

export const metadata: Metadata = { title: "Sous-traitants" };

const ROWS: [string, string, string][] = [
  ["Supabase", "Base de données, authentification, stockage des fichiers", "[région du projet à vérifier]"],
  ["Vercel", "Hébergement de l'application, tâches planifiées", "États-Unis / réseau mondial"],
  ["Stripe", "Paiement des acomptes (compte de chaque professionnelle) et abonnements Moka", "Irlande / États-Unis"],
  ["Resend", "Envoi des emails (confirmations, rappels)", "[à vérifier]"],
  ["IGN — Géoplateforme", "Recherche d'adresses et calcul des temps de trajet", "France"],
  ["GitHub", "Déclenchement des tâches planifiées (aucune donnée personnelle transmise)", "États-Unis"],
];

export default function SubprocessorsPage() {
  return (
    <>
      <PageIntro title="Sous-traitants" />
      <LegalDraftNotice />
      <Prose>
        <p>Liste des prestataires qui interviennent dans le fonctionnement de Moka Réservation. Toute modification sera annoncée aux professionnelles.</p>
      </Prose>
      <div className="mt-6 max-w-4xl overflow-x-auto" tabIndex={0} role="region" aria-label="Liste des sous-traitants">
        <table className="w-full min-w-[36rem] text-sm">
          <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-2 pr-4 font-medium">Prestataire</th><th className="py-2 pr-4 font-medium">Usage</th><th className="py-2 font-medium">Localisation</th></tr></thead>
          <tbody className="divide-y divide-border">{ROWS.map(([n, u, l]) => <tr key={n}><td className="py-2 pr-4 font-semibold">{n}</td><td className="py-2 pr-4">{u}</td><td className="py-2">{l}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
