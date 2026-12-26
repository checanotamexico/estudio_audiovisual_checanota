import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const supabaseServer = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabaseServer.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { ok: false, error: "unauthorized" },
      { status: 401 },
    );
  }

  const { data: profile } = await supabaseServer.from("profiles")
    .select("role,is_active").eq("id", user.id).single();
  if (!profile?.is_active || profile.role !== "admin")
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      { ok: false, error: "missing_server_configuration" },
      { status: 500 },
    );
  }

  const { id: episodeId } = await context.params;
  let notes: string | null = null;

  try {
    const body = (await request.json()) as { notes?: unknown };
    if (typeof body.notes === "string") {
      notes = body.notes.trim() || null;
    }
  } catch {
    notes = null;
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { data, error } = await adminClient.rpc("approve_episode", {
    p_episode_id: episodeId,
    p_reviewer_id: user.id,
    p_notes: notes,
  });

  if (error) {
    return NextResponse.json(
      { ok: false, error: error.message },
      { status: 422 },
    );
  }

  return NextResponse.json({ ok: true, episode: data });
}