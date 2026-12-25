import { NextResponse, type NextRequest } from "next/server";
import { requireBusinessContext } from "@/server/services/business-context";
import { createSupabaseServerClient } from "@/server/integrations/supabase/server";

export const dynamic = "force-dynamic";

/** Droit d'accès d'une cliente : export JSON (propriétaire uniquement, journalisé en base). */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireBusinessContext();
  if (ctx.role !== "business_owner" || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("export_customer_data", { p_customer: id });
  if (error || !data) return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="donnees-cliente-${id.slice(0, 8)}.json"`, "Cache-Control": "no-store" },
  });
}
