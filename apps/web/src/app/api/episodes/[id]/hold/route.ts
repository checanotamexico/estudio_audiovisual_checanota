import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const supabaseServer = await createSupabaseServerClient();
  const { data: { user } } = await supabaseServer.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });

  const { data: profile } = await supabaseServer.from("profiles")
    .select("role,is_active").eq("id", user.id).single();
  if (!profile?.is_active || profile.role !== "admin")
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ ok: false, error: "missing_server_configuration" }, { status: 500 });
  }

  const { id: episodeId } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { reason?: string };
  const reason = body.reason?.trim() || "Retenido para corrección desde el panel.";

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { error: updateErr } = await adminClient
    .from("episodes")
    .update({ status: "held", updated_at: new Date().toISOString() })
    .eq("id", episodeId);

  if (updateErr) return NextResponse.json({ ok: false, error: updateErr.message }, { status: 422 });

  await adminClient.from("episode_approvals").insert({
    episode_id: episodeId,
    approved_by: user.id,
    decision: "rejected",
    notes: reason,
  });

  return NextResponse.json({ ok: true });
}
