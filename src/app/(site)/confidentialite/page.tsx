import type { Metadata } from "next";
import { LegalDraftNotice, PageIntro, Prose } from "@/components/marketing/site-shell";

export const metadata: Metadata = { title: "Politique de confidentialité" };

export default function PrivacyPage() {
  return (
    <>
      <PageIntro title="Politique de confidentialité" />
      <LegalDraftNotice />
      <Prose>
        <h2>Qui est responsable ?</h2>
        <ul>
          <li><strong>Données des professionnelles</strong> (compte, entreprise, abonnement) : Moka Studio est responsable de traitement.</li>
          <li><strong>Données des clientes</strong> (nom, coordonnées, adresse d&apos;intervention, historique de rendez-vous, notes) : chaque professionnelle est responsable de traitement ; Moka Studio est son sous-traitant et n&apos;utilise ces données que pour faire fonctionner le service.</li>
        </ul>
        <h2>Quelles données, pourquoi ?</h2>
        <ul>
          <li>Compte : email, mot de passe (chiffré par Supabase) — accès au service (exécution du contrat).</li>
          <li>Réservation : nom, email, téléphone, adresse si rendez-vous à domicile — prise et gestion du rendez-vous (exécution du contrat).</li>
          <li>Emails automatiques (confirmations, rappels) — exécution du contrat ; les rappels peuvent être désactivés par la professionnelle.</li>
          <li>Paiements : montants et statuts ; les données de carte sont traitées uniquement par Stripe.</li>
          <li>Sécurité : journaux techniques et d&apos;actions sensibles — intérêt légitime (prévenir la fraude, enquêter sur un incident).</li>
          <li>Formulaire de contact : nom, email, message — répondre à la demande.</li>
        </ul>
        <h2>Combien de temps ?</h2>
        <ul>
          <li>Données du compte et des clientes : tant que le compte est actif ; suppression sous 30 jours après une demande de suppression du compte.</li>
          <li>Historique des emails envoyés, événements de paiement, adresses géocodées : 13 mois.</li>
          <li>Estimations de trajet : 30 jours après expiration.</li>
          <li>Messages de contact : 12 mois après traitement. Incidents techniques : 6 mois après résolution.</li>
          <li>Données comptables (montants, factures) : [durée légale à confirmer avec un expert-comptable, en principe 10 ans].</li>
        </ul>
        <h2>Où et avec qui ?</h2>
        <p>Les prestataires techniques sont listés sur la page <a href="/sous-traitants">Sous-traitants</a>. Certains sont établis aux États-Unis ; les transferts s&apos;appuient sur [clauses contractuelles types / Data Privacy Framework — à vérifier pour chaque prestataire].</p>
        <h2>Vos droits</h2>
        <p>Accès, rectification, effacement, limitation, opposition, portabilité. Une cliente s&apos;adresse d&apos;abord à sa professionnelle, qui dispose d&apos;outils d&apos;export et d&apos;anonymisation. Vous pouvez aussi nous écrire via la page <a href="/contact?sujet=privacy">Contact</a> (sujet « Données personnelles »). Vous pouvez saisir la CNIL (cnil.fr).</p>
        <h2>Cookies</h2>
        <p>Moka Réservation n&apos;utilise que des cookies strictement nécessaires (session de connexion). Aucun cookie publicitaire ni outil de mesure d&apos;audience tiers.</p>
        <h2>Sécurité</h2>
        <p>Connexion chiffrée (HTTPS), cloisonnement de chaque espace dans la base de données, liens de gestion de rendez-vous chiffrés, aucun accès libre de l&apos;équipe Moka aux fiches clientes, journal des actions d&apos;administration.</p>
      </Prose>
    </>
  );
}
