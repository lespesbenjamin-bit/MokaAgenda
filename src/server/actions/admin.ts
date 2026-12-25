"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/integrations/supabase/server";
import type { FormState } from "@/lib/validation/auth";

/**
 * Administration Moka : chaque action est revérifiée en base (private.require_platform_admin)
 * et journalisée (audit_log). Aucune action ne donne accès aux fiches des clientes.
 */
async function client() {
  await requireUser();
  return createSupabaseServerClient();
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const msg = (e: { message?: string } | null) =>
  e?.message?.includes("MOKA_FORBIDDEN") ? "Accès refusé." : e?.message?.includes("MOKA_INVALID_INPUT") ? "Informations invalides (motif de 5 caractères minimum)." : e?.message?.includes("MOKA_HAS_STRIPE_SUBSCRIPTION") ? "Cette entreprise a un abonnement Stripe : modifiez-le depuis Stripe." : "Action impossible.";

export async function suspendAction(_p: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("business_id") ?? "");
  if (!UUID.test(id)) return { error: "Entreprise introuvable." };
  const suspend = fd.get("op") === "suspend";
  const { error } = await (await client()).rpc("admin_set_suspension", { p_business: id, p_suspend: suspend, p_reason: String(fd.get("reason") ?? "") });
  if (error) return { error: msg(error) };
  revalidatePath("/admin");
  return { success: suspend ? "Compte suspendu (page de réservation coupée)." : "Compte réactivé." };
}

export async function assignPlanAction(_p: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("business_id") ?? "");
  if (!UUID.test(id)) return { error: "Entreprise introuvable." };
  const { error } = await (await client()).rpc("admin_set_business_plan", { p_business: id, p_plan: String(fd.get("plan_id") ?? ""), p_reason: String(fd.get("reason") ?? "") });
  if (error) return { error: msg(error) };
  revalidatePath("/admin");
  return { success: "Offre modifiée." };
}

export async function savePlanAction(_p: FormState, fd: FormData): Promise<FormState> {
  const price = String(fd.get("price") ?? "").trim().replace(",", ".");
  const cents = price ? Math.round(Number(price) * 100) : null;
  if (cents !== null && (!Number.isFinite(cents) || cents < 0)) return { error: "Prix invalide." };
  const plan = {
    id: String(fd.get("id") ?? "").trim(),
    name: String(fd.get("name") ?? "").trim(),
    description: String(fd.get("description") ?? ""),
    price_cents: cents,
    billing_interval: fd.get("billing_interval") === "year" ? "year" : "month",
    trial_days: Number(fd.get("trial_days") ?? 0) || 0,
    stripe_price_id: String(fd.get("stripe_price_id") ?? "").trim(),
    features: String(fd.get("features") ?? "").split("\n").map((x) => x.trim()).filter(Boolean),
    is_public: fd.get("is_public") === "on",
    is_active: fd.get("is_active") === "on",
    position: Number(fd.get("position") ?? 0) || 0,
  };
  const { error } = await (await client()).rpc("admin_upsert_plan", { p: plan });
  if (error) return { error: msg(error) };
  revalidatePath("/admin/offres");
  revalidatePath("/tarifs");
  return { success: "Offre enregistrée." };
}

export async function closeItemAction(_p: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("id") ?? "");
  const kind = String(fd.get("kind") ?? "");
  if (!UUID.test(id) || !["incident", "support", "data_request"].includes(kind)) return { error: "Élément introuvable." };
  const { error } = await (await client()).rpc("admin_close_item", { p_kind: kind, p_id: id, p_note: String(fd.get("note") ?? "") || null });
  if (error) return { error: msg(error) };
  revalidatePath("/admin");
  return { success: "Traité." };
}
