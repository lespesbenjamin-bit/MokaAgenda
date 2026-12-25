import { NextResponse } from "next/server";
import { requireBusinessContext } from "@/server/services/business-context";
import { createSupabaseServerClient } from "@/server/integrations/supabase/server";

export const dynamic = "force-dynamic";

const TABLES = [
  "businesses", "business_settings", "locations", "availability_rules", "service_categories", "services", "service_locations", "service_costs",
  "customers", "customer_addresses", "customer_consents", "appointments", "appointment_items", "appointment_travel",
  "travel_settings", "vehicles", "service_areas", "financial_settings", "fixed_expenses", "financial_goals",
  "payments", "refunds", "financial_adjustments", "notification_settings", "business_subscriptions", "subscription_invoices",
] as const;

/** Portabilité : toutes les données de l'entreprise en JSON (propriétaire uniquement ; RLS appliquée). */
export async function GET() {
  const ctx = await requireBusinessContext();
  if (ctx.role !== "business_owner") return NextResponse.json({ error: "Réservé à la propriétaire" }, { status: 403 });
  const supabase = await createSupabaseServerClient();
  const out: Record<string, unknown> = { generated_at: new Date().toISOString(), business_id: ctx.business.id };
  for (const t of TABLES) {
    const col = t === "businesses" ? "id" : "business_id";
    const rows: unknown[] = [];
    for (let page = 0; page < 50; page++) {
      const { data, error } = await supabase.from(t).select("*").eq(col, ctx.business.id).range(page * 1000, page * 1000 + 999);
      if (error) break;
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    out[t] = rows;
  }
  await supabase.rpc("log_sensitive_action", { p_business: ctx.business.id, p_action: "account.exported", p_target_type: "business", p_target_id: ctx.business.id });
  return new NextResponse(JSON.stringify(out, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="moka-export-${new Date().toISOString().slice(0, 10)}.json"`, "Cache-Control": "no-store" },
  });
}
