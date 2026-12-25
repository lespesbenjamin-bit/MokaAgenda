import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { isDemo } from "@/lib/env";

const NAV = [
  { href: "/fonctionnalites", label: "Fonctionnalités" },
  { href: "/tarifs", label: "Tarifs" },
  { href: "/guide", label: "Guide" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 sm:px-8">
      <Link href="/" aria-label="Accueil Moka Réservation"><Logo /></Link>
      <nav aria-label="Navigation principale" className="order-3 flex w-full gap-4 overflow-x-auto text-sm font-medium sm:order-none sm:w-auto">
        {NAV.map((n) => <Link key={n.href} href={n.href} className="whitespace-nowrap py-1 hover:text-primary">{n.label}</Link>)}
      </nav>
      <Button asChild variant="outline" size="sm"><Link href="/connexion">Se connecter</Link></Button>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-5 py-8 text-sm text-muted-foreground sm:flex-row sm:justify-between sm:px-8">
        <div>
          <p>© {new Date().getFullYear()} Moka Studio — Moka Réservation</p>
          <p className="mt-1 text-xs">Moka Studio crée aussi des sites internet pour les indépendantes : les deux services restent distincts.</p>
        </div>
        <nav aria-label="Informations légales" className="flex flex-wrap gap-x-4 gap-y-1">
          <Link href="/mentions-legales" className="hover:text-primary">Mentions légales</Link>
          <Link href="/cgu" className="hover:text-primary">CGU</Link>
          <Link href="/confidentialite" className="hover:text-primary">Confidentialité</Link>
          <Link href="/sous-traitants" className="hover:text-primary">Sous-traitants</Link>
          <Link href="/contact" className="hover:text-primary">Contact</Link>
        </nav>
      </div>
    </footer>
  );
}

export function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="contenu" className="mx-auto w-full max-w-6xl flex-1 px-5 pb-16 sm:px-8">{children}</main>
      <SiteFooter />
    </div>
  );
}

export function PageIntro({ kicker, title, children }: { kicker?: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-3xl py-10">
      {kicker && <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-primary">{kicker}</p>}
      <h1 className="font-display text-3xl font-bold tracking-[-0.03em] sm:text-5xl">{title}</h1>
      {children && <div className="mt-4 text-lg text-muted-foreground">{children}</div>}
    </div>
  );
}

/** Bandeau des textes juridiques : modèles non validés. */
export function LegalDraftNotice() {
  return (
    <div role="note" className="mb-8 rounded-2xl border border-warning/50 bg-warning-soft p-4 text-sm">
      <strong>Document provisoire — à faire valider par un juriste.</strong> Ce texte est un modèle de travail rédigé pendant la bêta. Il ne constitue pas une garantie de conformité juridique et sera remplacé par la version validée avant tout lancement commercial.
    </div>
  );
}

export function SignupCta() {
  return (
    <div className="mt-12 flex flex-col items-start gap-3 rounded-2xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-semibold">Prête à essayer ?</p>
        <p className="text-sm text-muted-foreground">La bêta est gratuite, sans carte bancaire.</p>
      </div>
      <Button asChild><Link href={isDemo ? "/connexion" : "/inscription"}>{isDemo ? "Explorer la démo" : "Créer mon espace"}</Link></Button>
    </div>
  );
}

export function Prose({ children }: { children: React.ReactNode }) {
  return <div className="prose-moka max-w-3xl space-y-4 text-[15px] leading-relaxed [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_a]:text-primary [&_a]:underline">{children}</div>;
}
