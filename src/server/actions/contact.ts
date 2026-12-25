"use server";

import { z } from "zod";
import { createSupabasePublicClient } from "@/server/integrations/supabase/public";
import { reportIncident } from "@/server/monitoring/incidents";
import type { FormState } from "@/lib/validation/auth";

const schema = z.object({
  name: z.string().trim().min(1, "Indiquez votre nom.").max(120),
  email: z.string().trim().email("Adresse email invalide.").max(254),
  topic: z.enum(["beta", "support", "billing", "privacy", "other"]),
  message: z.string().trim().min(10, "Votre message est trop court (10 caractères minimum).").max(3000),
});

export async function contactAction(_p: FormState, fd: FormData): Promise<FormState> {
  // Piège à robots : champ invisible pour les humains.
  if (String(fd.get("website") ?? "") !== "") return { success: "Merci, votre message a bien été envoyé." };
  if (fd.get("consent") !== "on") return { error: "Merci d'accepter que vos informations soient utilisées pour vous répondre." };
  const parsed = schema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  const supabase = createSupabasePublicClient();
  if (!supabase) return { error: "Le formulaire est indisponible pour le moment. Écrivez-nous par email." };
  const { error } = await supabase.rpc("public_contact", { p: parsed.data });
  if (error) {
    if (error.message.includes("MOKA_RATE_LIMITED")) return { error: "Trop de messages envoyés. Réessayez demain." };
    if (error.message.includes("MOKA_INVALID_INPUT")) return { error: "Vérifiez les informations saisies." };
    await reportIncident({ source: "app", severity: "warning", code: "contact_failed", message: error.message });
    return { error: "Envoi impossible pour le moment. Réessayez plus tard." };
  }
  return { success: "Merci, votre message a bien été envoyé. Nous répondons sous 2 jours ouvrés." };
}
