/**
 * Sprint 7 — emails automatiques (gabarits) et exécution de la file
 * (fausse base, faux envoi : aucun appel réseau, aucun email réel).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AutomatedData } from "@/server/notifications/automated";

const calls: { op: string; payload: Record<string, unknown> }[] = [];
let claimQueue: unknown[][] = [];
vi.mock("@/server/integrations/supabase/public", () => ({
  createSupabasePublicClient: () => ({
    rpc: async (_name: string, args: Record<string, unknown>) => {
      const op = args.p_op as string;
      const payload = JSON.parse(args.p_payload as string);
      calls.push({ op, payload });
      if (op === "claim") return { data: { items: claimQueue.shift() ?? [] }, error: null };
      if (op === "complete") return { data: { status: payload.status }, error: null };
      return { data: { ok: true }, error: null };
    },
  }),
}));
process.env.TRAVEL_SIGNING_SECRET = "c".repeat(64);

const { renderAutomated } = await import("@/server/notifications/automated");
const { runNotificationJobs } = await import("@/server/jobs/runner");

const data = (over: Partial<AutomatedData> = {}): AutomatedData => ({
  business_name: "Institut <Lumière>",
  slug: "institut-lumiere",
  timezone: "Europe/Paris",
  reply_to: "pro@exemple.fr",
  phone: "05 00 00 00 00",
  appointment: { id: "a1", starts_at: "2026-12-26T09:00:00Z", place: "salon", duration_minutes: 60, price_total_cents: 6000, deposit_amount_cents: 1800, customer_first_name: "Léa", customer_name: "Léa Martin", address: "1 rue de l'Institut, 31000 Toulouse", services: ["Soin visage"] },
  payload: { amount_cents: 1800 },
  ...over,
});

beforeEach(() => {
  calls.length = 0;
  claimQueue = [];
});

describe("gabarits des emails automatiques", () => {
  it("rappel 24 h : date à l'heure de Paris, lieu, reste à régler, aucun lien secret, contenu échappé", () => {
    const e = renderAutomated("reminder_customer_24h", data(), { siteUrl: "https://moka.test" });
    expect(e.subject).toBe("Demain : Soin visage — Institut <Lumière>");
    expect(e.text).toContain("samedi 26 décembre 2026 à 10 h");
    expect(e.text).toContain("Reste à régler sur place : 42,00");
    expect(e.text).toContain("Gérer mon rendez-vous");
    expect(e.html).toContain("Institut &lt;Lumière&gt;");
    expect(e.html).not.toContain("<Lumière>");
    expect(e.html).not.toMatch(/reservation\/[A-Za-z0-9_-]{20,}/);
  });

  it("rappel 2 h, récapitulatif du lendemain, paiement reçu, paiement refusé, remboursement", () => {
    expect(renderAutomated("reminder_customer_2h", data(), { siteUrl: "https://moka.test" }).subject).toMatch(/^Dans 2 h/);
    const digest = renderAutomated("pro_daily_digest", data({ appointment: null, day: "2026-12-26", appointments: [{ starts_at: "2026-12-26T08:00:00Z", place: "home", city: "Toulouse", customer: "Léa M.", services: "Soin visage" }] }), { siteUrl: "https://moka.test" });
    expect(digest.subject).toBe("Demain : 1 rendez-vous — Institut <Lumière>");
    expect(digest.text).toContain("09:00");
    expect(digest.text).toContain("domicile (Toulouse)");
    expect(digest.text).toContain("https://moka.test/agenda?vue=jour&date=2026-12-26");
    expect(renderAutomated("payment_received_pro", data(), { siteUrl: "https://moka.test" }).subject).toBe("Paiement reçu : 18,00 €");
    expect(renderAutomated("payment_failed_pro", data({ appointment: null, payload: { amount_cents: 1800, reason: "card_declined" } }), { siteUrl: "https://moka.test" }).text).toContain("card_declined");
    expect(renderAutomated("refund_customer", data(), { siteUrl: "https://moka.test" }).subject).toBe("Remboursement de 18,00 € — Institut <Lumière>");
  });
});

describe("exécution de la file", () => {
  it("planifie, réserve, envoie et enregistre chaque résultat", async () => {
    claimQueue = [[{ id: "n1", kind: "reminder_customer_24h", recipient: "lea@exemple.fr", data: data() }, { id: "n2", kind: "payment_received_pro", recipient: "pro@exemple.fr", data: data() }]];
    const send = vi.fn(async () => ({ status: "sent" as const, provider: "resend" as const, messageId: "m1" }));
    const r = await runNotificationJobs({ send });
    expect(r).toMatchObject({ claimed: 2, sent: 2, failed: 0 });
    expect(calls.map((c) => c.op)).toEqual(["schedule", "claim", "complete", "complete", "claim"]);
    expect(calls[2].payload).toMatchObject({ id: "n1", status: "sent", message_id: "m1" });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: "lea@exemple.fr", replyTo: "pro@exemple.fr" }));
  });

  it("email non délivré : marqué en échec (la base programmera un nouvel essai), le lot continue", async () => {
    claimQueue = [[{ id: "n1", kind: "refund_customer", recipient: "a@exemple.fr", data: data() }, { id: "n2", kind: "refund_customer", recipient: "b@exemple.fr", data: data() }]];
    let i = 0;
    const send = vi.fn(async () => (i++ === 0 ? Promise.reject(new Error("Réseau coupé")) : { status: "sent" as const, provider: "resend" as const }));
    const r = await runNotificationJobs({ send });
    expect(r).toMatchObject({ failed: 1, sent: 1 });
    expect(calls.find((c) => c.op === "complete" && c.payload.id === "n1")!.payload).toMatchObject({ status: "failed", error: "Réseau coupé" });
  });

  it("envoi non configuré : « ignoré », jamais présenté comme envoyé ; purge à la demande", async () => {
    claimQueue = [[{ id: "n1", kind: "refund_customer", recipient: "a@exemple.fr", data: data() }]];
    const r = await runNotificationJobs({ purge: true, send: async () => ({ status: "skipped", provider: "disabled", error: "non configuré" }) });
    expect(r).toMatchObject({ skipped: 1, sent: 0, purged: true });
    expect(calls.at(-1)!.op).toBe("purge");
  });
});
