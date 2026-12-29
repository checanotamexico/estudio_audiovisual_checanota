import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import type { EstudioMutationPayload } from "@/lib/supabase/estudio";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Faltan variables de servidor de Supabase.");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(request: Request) {
  const requestId = randomUUID();

  try {
    const authClient = await createSupabaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sesión no autenticada." },
        { status: 401 },
      );
    }

    const db = createServiceClient();

    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      return NextResponse.json(
        { error: "No se pudo verificar el perfil del administrador." },
        { status: 503 },
      );
    }

    if (!profile?.is_active || profile.role !== "admin") {
      return NextResponse.json(
        {
          error:
            "Se requiere un administrador activo para ejecutar intervenciones en Estudio.",
        },
        { status: 403 },
      );
    }

    const payload = (await request.json()) as Partial<EstudioMutationPayload>;

    if (
      !payload.action ||
      !payload.episodeId ||
      !UUID_REGEX.test(payload.episodeId)
    ) {
      return NextResponse.json(
        { error: "Solicitud inválida: falta episodio o acción." },
        { status: 400 },
      );
    }

    const { data: episode, error: epError } = await db
      .from("episodes")
      .select("id, status, panel_version, panel_revision, master_sha256")
      .eq("id", payload.episodeId)
      .maybeSingle();

    if (epError || !episode) {
      return NextResponse.json(
        { error: "Episodio no encontrado." },
        { status: 404 },
      );
    }

    if (episode.status === "published") {
      return NextResponse.json(
        {
          error:
            "El episodio ya fue publicado y no admite correcciones ni regeneración.",
        },
        { status: 409 },
      );
    }

    // Check active distribution jobs before invalidating/regenerating
    const { data: activeDist } = await db
      .from("distribution_jobs")
      .select("id")
      .eq("episode_id", episode.id)
      .not("status", "in", "(failed,cancelled)")
      .limit(1);

    if ((activeDist ?? []).length > 0) {
      return NextResponse.json(
        {
          error:
            "Existe una distribución activa en curso. No se puede regenerar mientras se publica.",
        },
        { status: 409 },
      );
    }

    // Validate action-specific required fields
    let reason = "";
    let jobType = "render_master";
    let scope: "segment" | "full" = "full";
    let segmentId: string | null = null;
    const extraAudit: Record<string, unknown> = {};

    if (payload.action === "spot_correction") {
      const instructions = payload.instructions?.trim() || "";
      if (!instructions) {
        return NextResponse.json(
          { error: "Describe las instrucciones para la corrección puntual." },
          { status: 422 },
        );
      }
      const ts = Number(payload.timestampSeconds ?? 0);
      if (!Number.isFinite(ts) || ts < 0) {
        return NextResponse.json(
          { error: "El segundo (timestamp) indicado no es válido." },
          { status: 422 },
        );
      }
      segmentId =
        payload.segmentId && UUID_REGEX.test(payload.segmentId)
          ? payload.segmentId
          : null;
      scope = segmentId ? "segment" : "full";
      jobType = `spot_correction:${payload.correctionType || "regenerate_tts"}`;
      reason = `[${payload.capsuleLabel || "Cápsula"} @ ${Math.round(ts)}s · ${payload.correctionType || "ajuste"}] ${instructions}`;
      extraAudit.capsule_label = payload.capsuleLabel || "Cápsula";
      extraAudit.timestamp_seconds = Math.round(ts);
      extraAudit.correction_type = payload.correctionType || "regenerate_tts";
      extraAudit.instructions = instructions;
    } else if (payload.action === "regenerate_capsule") {
      reason = payload.reason?.trim() || "";
      if (!reason) {
        return NextResponse.json(
          { error: "Debes indicar un motivo obligatorio para regenerar la cápsula." },
          { status: 422 },
        );
      }
      segmentId =
        payload.segmentId && UUID_REGEX.test(payload.segmentId)
          ? payload.segmentId
          : null;
      scope = segmentId ? "segment" : "full";
      jobType = "regenerate_capsule";
      extraAudit.capsule_label = payload.capsuleLabel || "Cápsula";
      extraAudit.segment_id = segmentId;
    } else if (payload.action === "regenerate_episode") {
      reason = payload.reason?.trim() || "";
      if (!reason) {
        return NextResponse.json(
          {
            error:
              "Debes indicar un motivo obligatorio para regenerar el episodio completo.",
          },
          { status: 422 },
        );
      }
      scope = "full";
      jobType = "regenerate_episode";
    } else {
      return NextResponse.json(
        { error: "Acción de estudio no soportada." },
        { status: 400 },
      );
    }

    // Step 1: Bump version & invalidate active signatures via panel_action when eligible
    let activePanelVersion = episode.panel_version;
    let activeRevision = episode.panel_revision;

    const canUsePanelAction = [
      "approved",
      "held",
      "pending_approval",
      "qa_passed",
      "qa_failed",
    ].includes(episode.status);

    if (canUsePanelAction) {
      const rpcBody: Record<string, unknown> = {
        version_id: episode.panel_version,
        scope,
        reason,
      };
      if (scope === "segment" && segmentId) {
        rpcBody.segment_id = segmentId;
      }

      const { data: rpcResult, error: rpcError } = await db.rpc(
        "panel_action",
        {
          p_episode: episode.id,
          p_actor: user.id,
          p_operation: "regenerate",
          p_body: rpcBody,
          p_key: `${user.id}:estudio:${requestId}`,
        },
      );

      if (rpcError) {
        return NextResponse.json(
          {
            error: `No se pudo iniciar la regeneración (${rpcError.message}).`,
          },
          { status: 409 },
        );
      }

      if (rpcResult && typeof rpcResult === "object" && "version_id" in rpcResult) {
        activePanelVersion = String(
          (rpcResult as Record<string, unknown>).version_id,
        );
      }

      const { data: updatedEp } = await db
        .from("episodes")
        .select("panel_version, panel_revision")
        .eq("id", episode.id)
        .single();

      if (updatedEp) {
        activePanelVersion = updatedEp.panel_version;
        activeRevision = updatedEp.panel_revision;
      }
    } else {
      // Episode is in draft / researching / scripted / rendering (no signature exists yet)
      const nextPanelVersion = randomUUID();
      const nextRevision = (episode.panel_revision ?? 1) + 1;

      const updateFields: Record<string, unknown> = {
        panel_version: nextPanelVersion,
        panel_revision: nextRevision,
        master_sha256: null,
        updated_at: new Date().toISOString(),
      };
      if (episode.status === "scripted") {
        updateFields.status = "rendering";
      }

      const { error: epUpdErr } = await db
        .from("episodes")
        .update(updateFields)
        .eq("id", episode.id);

      if (epUpdErr) {
        return NextResponse.json(
          { error: `Error al actualizar versión del episodio: ${epUpdErr.message}` },
          { status: 409 },
        );
      }

      activePanelVersion = nextPanelVersion;
      activeRevision = nextRevision;
    }

    // Step 2: Create job_runs + render_jobs bound to the active panel_version
    const { data: jobRun } = await db
      .from("job_runs")
      .insert({
        job_type: jobType,
        idempotency_key: `estudio:${episode.id}:${requestId}`,
        request_id: requestId,
        status: "started",
        attempt: 1,
      })
      .select("id")
      .single();

    const { error: renderInsertErr } = await db.from("render_jobs").insert({
      episode_id: episode.id,
      job_run_id: jobRun?.id ?? null,
      resolution: "1280x720",
      status: "queued",
      panel_version: activePanelVersion,
    });

    if (renderInsertErr) {
      return NextResponse.json(
        {
          error: `Versión v${activeRevision} creada, pero falló el encolado en render_jobs: ${renderInsertErr.message}`,
        },
        { status: 500 },
      );
    }

    // Step 3: Record intervention audit log
    await db.from("audit_logs").insert({
      request_id: requestId,
      actor_id: user.id,
      action: payload.action,
      entity_type: "episode",
      entity_id: episode.id,
      metadata: {
        scope,
        reason,
        panel_version: activePanelVersion,
        panel_revision: activeRevision,
        job_type: jobType,
        ...extraAudit,
      },
    });

    const successMessage =
      payload.action === "spot_correction"
        ? `Corrección puntual encolada en versión v${activeRevision}.`
        : payload.action === "regenerate_capsule"
          ? `Regeneración de cápsula encolada en versión v${activeRevision}.`
          : `Regeneración completa del episodio encolada (versión v${activeRevision}). Firmas previas invalidadas.`;

    return NextResponse.json({
      ok: true,
      revision: activeRevision,
      message: successMessage,
    });
  } catch (err) {
    console.error("[/api/estudio]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Error interno al ejecutar la intervención en Estudio.",
      },
      { status: 500 },
    );
  }
}
