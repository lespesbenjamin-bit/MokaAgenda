import type { Metadata } from "next";
import { PageIntro } from "@/components/marketing/site-shell";
import { ContactForm } from "@/components/marketing/contact-form";

export const metadata: Metadata = { title: "Contact" };

export default async function ContactPage({ searchParams }: PageProps<"/contact">) {
  const sp = await searchParams;
  const topic = typeof sp.sujet === "string" && ["beta", "support", "billing", "privacy", "other"].includes(sp.sujet) ? sp.sujet : "beta";
  return (
    <>
      <PageIntro kicker="Contact" title="Parlons de votre activité">Rejoindre la bêta, une question sur votre compte ou sur vos données : nous répondons sous 2 jours ouvrés.</PageIntro>
      <ContactForm defaultTopic={topic} />
    </>
  );
}
