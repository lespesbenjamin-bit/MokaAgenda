import "server-only";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/integrations/supabase/server";

/** Espace administrateur : 404 pour quiconque n'est pas dans public.platform_admins (vérifié en base). */
export async function requirePlatformAdmin() {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_is_platform_admin");
  if (error || data !== true) notFound();
  return { user, supabase };
}
