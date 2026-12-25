"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireBusinessContext } from "@/server/services/business-context";
import { createSupabaseServerClient } from "@/server/integrations/supabase/server";
import { requestOrigin } from "@/server/payments/stripe";
import { billingPortalUrl, BillingError, createSubscriptionCheckout } from "@/server/billing/service";
import type { FormState } from "@/lib/validation/auth";

/** Réglages des notifications, RGPD (cliente, compte) et abonnement Moka. Propriétaire uniquement. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_OWNER = "Seule la propriétaire du compte peut faire cette action.";

async function owner() {
  const ctx = await requireBusinessContext();
  if (ctx.role !== "business_owner") return null;
  return { ctx, supabase: await createSupabaseServerClient() };
}

export async function saveNotificationSettingsAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const o = await owner();
  if (!o) return { error: NOT_OWNER };
  const hour = Number(fd.get("pro_digest_hour"));
  if (!Number.isInteger(hour) || hour < 6 || hour > 22) return { error: "Heure du récapitulatif entre 6 h et 22 h." };
  const on = (k: string) => fd.get(k) === "on";
  const { error } = await o.supabase
    .from("notification_settings")
    .update({ customer_reminder_24h: on("customer_reminder_24h"), customer_reminder_2h: on("customer_reminder_2h"), pro_booking_emails: on("pro_booking_emails"), pro_payment_emails: on("pro_payment_emails"), pro_daily_digest: on("pro_daily_digest"), pro_digest_hour: hour })
    .eq("business_id", o.ctx.business.id);
  if (error) return { error: "Enregistrement impossible. Réessayez dans un instant." };
  revalidatePath("/parametres/notifications");
  return { success: "Réglages des notifications enregistrés." };
}

export async function anonymizeCustomerAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const o = await owner();
  if (!o) return { error: NOT_OWNER };
  const id = String(fd.get("id") ?? "");
  const reason = String(fd.get("reason") ?? "").trim();
  if (!UUID.test(id)) return { error: "Fiche introuvable." };
  if (fd.get("confirm") !== "on") return { error: "Cochez la case pour confirmer : cette action est définitive." };
  if (reason.length < 3) return { error: "Indiquez le motif (par exemple « demande de la cliente »)." };
  const { error } = await o.supabase.rpc("anonymize_customer", { p_customer: id, p_reason: reason.slice(0, 200) });
  if (error) {
    if (error.message.includes("MOKA_CUSTOMER_HAS_UPCOMING")) return { error: "Cette cliente a encore un rendez-vous à venir : annulez-le d'abord." };
    return { error: "Suppression impossible pour le moment." };
  }
  revalidatePath(`/clientes/${id}`);
  revalidatePath("/clientes");
  return { success: "Données personnelles supprimées. Les montants restent dans vos finances, sans nom ni coordonnées." };
}

export async function requestAccountDeletionAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const o = await owner();
  if (!o) return { error: NOT_OWNER };
  if (fd.get("confirm") !== "on") return { error: "Cochez la case pour confirmer votre demande." };
  const { error } = await o.supabase.rpc("request_account_deletion", { p_business: o.ctx.business.id, p_message: String(fd.get("message") ?? "").slice(0, 1000) });
  if (error) return { error: "Demande impossible pour le moment. Écrivez-nous via la page Contact." };
  revalidatePath("/parametres/compte");
  return { success: "Demande enregistrée. L'équipe Moka vous recontacte sous 30 jours au plus. Pensez à télécharger vos données avant." };
}

export async function choosePlanAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const o = await owner();
  if (!o) return { error: NOT_OWNER };
  const plan = String(fd.get("plan_id") ?? "");
  if (!/^[a-z0-9_-]{2,40}$/.test(plan)) return { error: "Offre introuvable." };
  let url: string;
  try {
    url = await createSubscriptionCheckout({ businessId: o.ctx.business.id, businessName: o.ctx.business.name, email: o.ctx.userEmail, planId: plan, origin: await requestOrigin() });
  } catch (e) {
    return { error: e instanceof BillingError ? e.message : "Stripe est momentanément indisponible." };
  }
  redirect(url);
}

export async function billingPortalAction(): Promise<FormState> {
  const o = await owner();
  if (!o) return { error: NOT_OWNER };
  const { data } = await o.supabase.from("business_subscriptions").select("stripe_customer_id").eq("business_id", o.ctx.business.id).maybeSingle();
  if (!data?.stripe_customer_id) return { error: "Aucun abonnement payant pour l'instant." };
  let url: string;
  try {
    url = await billingPortalUrl(data.stripe_customer_id, await requestOrigin());
  } catch (e) {
    return { error: e instanceof BillingError ? e.message : "Stripe est momentanément indisponible." };
  }
  redirect(url);
}
