/**
 * Emails automatiques du Sprint 7 (rappels, récapitulatif, paiements) —
 * gabarits purs et testables, mêmes règles que templates.ts (tout est échappé).
 * Aucun lien de gestion secret dans les rappels : la cliente garde celui de sa
 * confirmation ; on lui rappelle de l'utiliser.
 */
import { formatEuros } from "@/lib/domain/pricing";
import { button, formatDateTime, join, layout, paragraph, type EmailBooking, type RenderedEmail } from "./templates";

export type AutomatedKind = "reminder_customer_24h" | "reminder_customer_2h" | "pro_daily_digest" | "payment_received_pro" | "payment_failed_pro" | "refund_customer";

export interface AutomatedData {
  business_name: string;
  slug: string | null;
  timezone: string;
  reply_to: string | null;
  phone: string | null;
  appointment?: {
    id: string;
    starts_at: string;
    place: "home" | "salon";
    duration_minutes: number;
    price_total_cents: number;
    deposit_amount_cents: number;
    customer_first_name: string | null;
    customer_name: string | null;
    address: string | null;
    services: string[] | null;
  } | null;
  day?: string;
  appointments?: { starts_at: string; place: "home" | "salon"; city: string | null; customer: string; services: string | null }[];
  payload: { amount_cents?: number; reason?: string | null };
}

export interface AutomatedLinks {
  siteUrl: string;
}

function shell(d: AutomatedData): EmailBooking {
  return {
    businessName: d.business_name, businessPhone: d.phone, businessEmail: d.reply_to, timeZone: d.timezone, reference: "",
    startsAt: new Date(), durationMinutes: 0, place: "salon", address: null, serviceNames: [], priceTotalCents: 0, depositCents: 0,
    customerName: "", customerEmail: null, customerPhone: null, comment: null, cancellationPolicy: null, cancellationNoticeHours: null,
  };
}

const placeLabel = (p: "home" | "salon") => (p === "home" ? "À domicile" : "À l'institut");

export function renderAutomated(kind: AutomatedKind, d: AutomatedData, links: AutomatedLinks): RenderedEmail {
  const a = d.appointment ?? null;
  const when = a ? formatDateTime(new Date(a.starts_at), d.timezone) : "";
  const services = a?.services?.join(" + ") ?? "";
  const amount = formatEuros(d.payload.amount_cents ?? 0);
  const b = shell(d);
  let r: RenderedEmail;
  switch (kind) {
    case "reminder_customer_24h":
    case "reminder_customer_2h": {
      const soon = kind === "reminder_customer_2h";
      const rows: [string, string][] = [["Quand", when], ["Prestation", services], ["Lieu", `${placeLabel(a!.place)}${a!.address ? ` — ${a!.address}` : ""}`]];
      if (a!.deposit_amount_cents > 0) rows.push(["Reste à régler sur place", formatEuros(Math.max(0, a!.price_total_cents - a!.deposit_amount_cents))]);
      r = layout(soon ? "Votre rendez-vous approche" : "Rappel de votre rendez-vous", `Bonjour${a!.customer_first_name ? ` ${a!.customer_first_name}` : ""}, nous vous rappelons votre rendez-vous ${soon ? "dans environ 2 heures" : "de demain"}.`, rows,
        paragraph("Un empêchement ? Utilisez le lien « Gérer mon rendez-vous » de votre email de confirmation, ou contactez directement votre professionnelle."), b);
      r.subject = `${soon ? "Dans 2 h" : "Demain"} : ${services || "votre rendez-vous"} — ${d.business_name}`;
      return r;
    }
    case "pro_daily_digest": {
      const list = d.appointments ?? [];
      const rows: [string, string][] = list.map((x) => [
        new Intl.DateTimeFormat("fr-FR", { timeZone: d.timezone, hour: "2-digit", minute: "2-digit" }).format(new Date(x.starts_at)),
        `${x.customer} · ${x.services ?? "Prestation"} · ${x.place === "home" ? `domicile${x.city ? ` (${x.city})` : ""}` : "institut"}`,
      ]);
      const day = d.day ? new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${d.day}T12:00:00Z`)) : "demain";
      r = layout(`Votre journée de ${day}`, `${list.length} rendez-vous prévu${list.length > 1 ? "s" : ""}.`, rows, button("Ouvrir mon agenda", `${links.siteUrl}/agenda?vue=jour&date=${d.day ?? ""}`), b);
      r.subject = `Demain : ${list.length} rendez-vous — ${d.business_name}`;
      return r;
    }
    case "payment_received_pro":
      r = layout("Paiement reçu", `Un paiement en ligne de ${amount} a été reçu sur votre compte Stripe.`,
        a ? [["Rendez-vous", when], ["Cliente", a.customer_name ?? ""], ["Prestation", services]] : [],
        join(paragraph("Les fonds sont versés sur votre compte bancaire par Stripe selon son calendrier de virements."), button("Voir mes paiements", `${links.siteUrl}/finances/paiements`)), b);
      r.subject = `Paiement reçu : ${amount}`;
      return r;
    case "payment_failed_pro":
      r = layout("Paiement en ligne refusé", `Une cliente a tenté de payer ${amount} en ligne, mais le paiement a été refusé${d.payload.reason ? ` (${d.payload.reason})` : ""}.`, [],
        paragraph("Aucun rendez-vous n'a été créé pour ce paiement. La cliente peut réessayer ; le créneau est libéré automatiquement si elle abandonne."), b);
      r.subject = "Paiement en ligne refusé";
      return r;
    case "refund_customer":
      r = layout("Remboursement effectué", `${d.business_name} vous a remboursé ${amount}.`, a ? [["Rendez-vous concerné", when]] : [],
        paragraph("Le délai d'apparition sur votre compte dépend de votre banque (souvent 5 à 10 jours ouvrés)."), b);
      r.subject = `Remboursement de ${amount} — ${d.business_name}`;
      return r;
  }
}
