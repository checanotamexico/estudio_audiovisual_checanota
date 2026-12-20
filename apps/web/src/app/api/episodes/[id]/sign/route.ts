import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const supabaseServer = await createSupabaseServerClient();
  const { data: { user } } = await supabaseServer.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ ok: false, error: "missing_server_configuration" }, { status: 500 });
  }

  const { id: episodeId } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { artifactSha256?: string; notes?: string };
  const artifactSha256 = (body.artifactSha256 ?? "").trim().toLowerCase();

  if (!/^[0-9a-f]{64}$/.test(artifactSha256)) {
    return NextResponse.json({ ok: false, error: "El SHA-256 debe tener 64 caracteres hexadecimales." }, { status: 400 });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: ep } = await adminClient.from("episodes").select("status").eq("id", episodeId).single();
  if (ep?.status === "pending_approval") {
    const { error: appErr } = await adminClient.rpc("approve_episode", {
      p_episode_id: episodeId,
      p_reviewer_id: user.id,
      p_notes: body.notes?.trim() || "Aprobado y firmado desde Centro de Aprobación.",
    });
    if (appErr) return NextResponse.json({ ok: false, error: appErr.message }, { status: 422 });
  }

  const { data: signature, error: signErr } = await adminClient.rpc("sign_episode", {
    p_episode_id: episodeId,
    p_artifact_sha256: artifactSha256,
    p_signed_by: user.id,
  });

  if (signErr) return NextResponse.json({ ok: false, error: signErr.message }, { status: 422 });
  return NextResponse.json({ ok: true, signature });
}
