import { verifyMaster } from "@/lib/master";
﻿import { createClient } from "@supabase/supabase-js";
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
  const body = (await request.json().catch(() => ({}))) as { artifactSha256?: string; notes?: string };
  const artifactSha256 = (body.artifactSha256 ?? "").trim().toLowerCase();

  if (!/^[0-9a-f]{64}$/.test(artifactSha256)) {
    return NextResponse.json({ ok: false, error: "El SHA-256 debe tener 64 caracteres hexadecimales." }, { status: 400 });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: ep } = await adminClient.from("release_candidate")
    .select("status,render_id,storage_key,sha256").eq("id", episodeId).single();
  if (ep?.status !== "approved" || ep.sha256 !== artifactSha256)
    return NextResponse.json({ok:false,error:"invalid_release"}, {status:422});
  try {
    if (!await verifyMaster(ep.storage_key, artifactSha256))
      return NextResponse.json({ok:false,error:"digest_mismatch"}, {status:422});
  } catch {
    return NextResponse.json({ok:false,error:"master_unavailable"}, {status:503});
  }

  const { data: signature, error: signErr } = await adminClient.rpc("sign_episode", {
    p_episode_id: episodeId,
    p_artifact_sha256: artifactSha256,
    p_signed_by: user.id,
    p_render_id: ep.render_id,
    p_storage_key: ep.storage_key,
  });

  if (signErr) return NextResponse.json({ ok: false, error: signErr.message }, { status: 422 });
  return NextResponse.json({ ok: true, signature });
}
