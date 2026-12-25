import type { Metadata } from "next";
import { LegalDraftNotice, PageIntro, Prose } from "@/components/marketing/site-shell";

export const metadata: Metadata = { title: "Conditions générales d'utilisation" };

export default function TermsPage() {
  return (
    <>
      <PageIntro title="Conditions générales d'utilisation" />
      <LegalDraftNotice />
      <Prose>
        <p>Version de travail du [date]. Ces conditions s&apos;appliquent aux professionnelles qui créent un espace Moka Réservation (« l&apos;Utilisatrice ») et, pour la partie réservation, aux personnes qui réservent un rendez-vous (« la Cliente »).</p>
        <h2>1. Objet</h2>
        <p>Moka Réservation est un logiciel en ligne de gestion d&apos;agenda, de clientèle, de réservation et de suivi financier pour les professionnelles de la beauté. Moka Studio fournit l&apos;outil ; la prestation de beauté est réalisée et facturée par l&apos;Utilisatrice, seule responsable de son activité.</p>
        <h2>2. Bêta</h2>
        <p>Pendant la phase bêta, le service est fourni gratuitement, en l&apos;état, et peut évoluer. Des interruptions ponctuelles sont possibles. L&apos;Utilisatrice est invitée à conserver ses propres sauvegardes via les exports proposés.</p>
        <h2>3. Compte</h2>
        <p>L&apos;Utilisatrice garantit l&apos;exactitude des informations fournies et la confidentialité de ses identifiants. Moka Studio peut suspendre un compte en cas d&apos;usage frauduleux, illicite ou contraire aux présentes conditions ; la suspension est motivée et les données restent téléchargeables.</p>
        <h2>4. Abonnement</h2>
        <p>Les offres et leurs prix sont affichés sur la page Tarifs. Aucune offre payante n&apos;est facturée sans souscription explicite. [Durée, résiliation, remboursement, révision des prix : à rédiger avec un juriste avant toute offre payante.]</p>
        <h2>5. Paiements des Clientes</h2>
        <p>Les acomptes sont encaissés par l&apos;Utilisatrice via son propre compte Stripe, selon les conditions de Stripe. Moka Studio n&apos;encaisse pas ces sommes et ne conserve aucune donnée de carte bancaire. Les règles d&apos;annulation et de remboursement sont fixées par l&apos;Utilisatrice et affichées avant la réservation.</p>
        <h2>6. Données personnelles</h2>
        <p>Voir la <a href="/confidentialite">politique de confidentialité</a>. Pour les données de ses Clientes, l&apos;Utilisatrice est responsable de traitement et Moka Studio agit comme sous-traitant.</p>
        <h2>7. Responsabilité</h2>
        <p>[Limitation de responsabilité, disponibilité, force majeure : à rédiger avec un juriste.] Les temps de trajet sont des estimations fournies par l&apos;IGN et ne garantissent pas la durée réelle.</p>
        <h2>8. Résiliation et suppression</h2>
        <p>L&apos;Utilisatrice peut demander la suppression de son compte depuis Paramètres → Compte et données. Les données sont supprimées sous 30 jours, sauf obligations légales de conservation.</p>
        <h2>9. Droit applicable</h2>
        <p>Droit français. [Juridiction compétente et médiation de la consommation pour les Clientes : à compléter.]</p>
      </Prose>
    </>
  );
}
