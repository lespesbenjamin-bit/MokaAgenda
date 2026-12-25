import type { Metadata } from "next";
import { LegalDraftNotice, PageIntro, Prose } from "@/components/marketing/site-shell";

export const metadata: Metadata = { title: "Mentions légales" };

export default function LegalNoticePage() {
  return (
    <>
      <PageIntro title="Mentions légales" />
      <LegalDraftNotice />
      <Prose>
        <h2>Éditeur</h2>
        <p>Moka Studio — [forme juridique, ex. entreprise individuelle] — [nom du responsable de publication]<br />SIRET : [à compléter] · Adresse : [à compléter] · Email : [à compléter]<br />TVA intracommunautaire : [à compléter ou « non applicable, art. 293 B du CGI »]</p>
        <h2>Hébergement</h2>
        <p>Application : Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis — vercel.com.<br />Base de données et authentification : Supabase Inc. — supabase.com (région d&apos;hébergement : [à vérifier dans le projet Supabase]).</p>
        <h2>Propriété intellectuelle</h2>
        <p>Les éléments du service (textes, interface, logo) appartiennent à Moka Studio. Les contenus saisis par les professionnelles (prestations, photos, textes) restent leur propriété.</p>
        <h2>Contact</h2>
        <p>Via la page <a href="/contact">Contact</a>.</p>
      </Prose>
    </>
  );
}
