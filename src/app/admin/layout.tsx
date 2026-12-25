import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { requirePlatformAdmin } from "@/server/services/admin";

export const metadata: Metadata = { title: "Administration Moka", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const { user } = await requirePlatformAdmin();
  return (
    <div className="min-h-dvh bg-surface">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3"><Logo /><span className="rounded-full bg-ink px-2.5 py-0.5 text-xs font-semibold text-white">Administration</span></div>
          <nav className="flex gap-4 text-sm font-medium">
            <Link href="/admin" className="hover:text-primary">Vue d&apos;ensemble</Link>
            <Link href="/admin/offres" className="hover:text-primary">Offres</Link>
            <Link href="/tableau-de-bord" className="text-muted-foreground hover:text-primary">Quitter</Link>
          </nav>
          <span className="text-xs text-muted-foreground">{user.email}</span>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
