import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import type { DistribucionMutationPayload } from "@/lib/supabase/distribucion";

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
            "Se requiere un administrador activo para ejecutar o registrar distribución.",
        },
        { status: 403 },
      );
    }

    const payload = (await request.json()) as Partial<DistribucionMutationPayload>;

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

    // Strict server-side signature verification before ANY distribution output
    const { data: snap, error: snapErr } = await db.rpc("panel_snapshot", {
      p_id: payload.episodeId,
    });

    if (snapErr || !snap?.episode) {
      return NextResponse.json(
        { error: "No se pudo cargar el expediente vigente del episodio." },
        { status: 404 },
      );
    }

    const ep = snap.episode;
    const sig = snap.signature;
    const master = snap.master;
    const render = snap.render;

    if (
      !sig?.artifact_sha256 ||
      !master?.sha256 ||
      String(sig.artifact_sha256).toLowerCase() !==
        String(master.sha256).toLowerCase()
    ) {
      return NextResponse.json(
        {
          error:
            "Publicación bloqueada: se requiere una firma SHA-256 vigente para la versión actual del episodio.",
        },
        { status: 409 },
      );
    }

    // -----------------------------------------------------------------------
    // Action: publish_channels (idempotent enqueue via panel_action)
    // -----------------------------------------------------------------------
    if (payload.action === "publish_channels") {
      if (
        !Array.isArray(payload.channels) ||
        payload.channels.length === 0 ||
        !render?.id
      ) {
        return NextResponse.json(
          { error: "Selecciona al menos un canal válido para publicar." },
          { status: 422 },
        );
      }

      if (payload.versionId && payload.versionId !== ep.panel_version) {
        return NextResponse.json(
          {
            error:
              "La versión del episodio cambió. Actualiza la pantalla antes de publicar.",
          },
          { status: 409 },
        );
      }

      const { error: rpcErr } = await db.rpc("panel_action", {
        p_episode: ep.id,
        p_actor: user.id,
        p_operation: "publish",
        p_body: {
          version_id: ep.panel_version,
          render_id: render.id,
          storage_key: master.storage_key,
          sha256: master.sha256,
          channels: payload.channels,
        },
        p_key: `${user.id}:distribucion:publish:${requestId}`,
      });

      if (rpcErr) {
        const msg = rpcErr.message.includes("PUBLISH_BLOCKED")
          ? "Publicación bloqueada: verifica que el canal esté incluido en el alcance de la firma SHA-256 vigente."
          : rpcErr.message;
        return NextResponse.json({ error: msg }, { status: 409 });
      }

      return NextResponse.json({
        ok: true,
        message: `Publicación encolada con idempotencia para: ${payload.channels.join(", ")}.`,
      });
    }

    // -----------------------------------------------------------------------
    // Action: retry_channel (idempotent retry on failed channel only)
    // -----------------------------------------------------------------------
    if (payload.action === "retry_channel") {
      if (!payload.jobId || !UUID_REGEX.test(payload.jobId)) {
        return NextResponse.json(
          { error: "Job de distribución inválido." },
          { status: 400 },
        );
      }

      const { data: job, error: jobErr } = await db
        .from("distribution_jobs")
        .select("id, channel, status, attempt_count, idempotency_key")
        .eq("id", payload.jobId)
        .eq("episode_id", ep.id)
        .maybeSingle();

      if (jobErr || !job) {
        return NextResponse.json(
          { error: "No se encontró el job del canal a reintentar." },
          { status: 404 },
        );
      }

      if (job.status === "published") {
        return NextResponse.json(
          { error: "Este canal ya fue publicado y no requiere reintento." },
          { status: 409 },
        );
      }

      const { error: updErr } = await db
        .from("distribution_jobs")
        .update({
          status: "queued",
          attempt_count: (job.attempt_count ?? 0) + 1,
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", job.id);

      if (updErr) {
        return NextResponse.json(
          { error: `No se pudo reintentar el canal: ${updErr.message}` },
          { status: 409 },
        );
      }

      await db.from("audit_logs").insert({
        request_id: requestId,
        actor_id: user.id,
        action: "retry_distribution_channel",
        entity_type: "episode",
        entity_id: ep.id,
        metadata: {
          channel: job.channel,
          job_id: job.id,
          idempotency_key: job.idempotency_key,
          attempt: (job.attempt_count ?? 0) + 1,
        },
      });

      return NextResponse.json({
        ok: true,
        message: `Reintento idempotente encolado para ${job.channel} (intento #${(job.attempt_count ?? 0) + 1}).`,
      });
    }

    // -----------------------------------------------------------------------
    // Action: register_manual (paste external URL when API is down)
    // -----------------------------------------------------------------------
    if (payload.action === "register_manual") {
      const externalUrl = payload.externalUrl?.trim() || "";
      if (!/^https?:\/\/.+/i.test(externalUrl)) {
        return NextResponse.json(
          { error: "Ingresa una URL pública válida (https://...)." },
          { status: 422 },
        );
      }

      const channel = payload.channel;
      if (channel !== "web" && channel !== "youtube") {
        return NextResponse.json(
          { error: "Canal automático inválido." },
          { status: 400 },
        );
      }

      const nowIso = new Date().toISOString();
      const idempotencyKey = `${ep.panel_version}:${channel}`;
      const receipt = {
        source: "manual_admin_registration",
        url: externalUrl,
        registered_by: user.id,
        registered_at: nowIso,
        notes: payload.notes?.trim() || null,
      };

      const { data: existing } = await db
        .from("distribution_jobs")
        .select("id, attempt_count")
        .eq("episode_id", ep.id)
        .eq("channel", channel)
        .eq("artifact_sha256", String(master.sha256).toLowerCase())
        .maybeSingle();

      if (existing) {
        const { error: updErr } = await db
          .from("distribution_jobs")
          .update({
            status: "published",
            delivery_mode: "operational",
            remote_post_id: externalUrl,
            provider_receipt: receipt,
            attempt_count: (existing.attempt_count ?? 0) + 1,
            last_error: null,
            updated_at: nowIso,
          })
          .eq("id", existing.id);

        if (updErr) {
          return NextResponse.json(
            { error: `No se pudo registrar la publicación manual: ${updErr.message}` },
            { status: 409 },
          );
        }
      } else {
        const { error: insErr } = await db.from("distribution_jobs").insert({
          episode_id: ep.id,
          channel,
          artifact_sha256: String(master.sha256).toLowerCase(),
          status: "published",
          remote_post_id: externalUrl,
          idempotency_key: idempotencyKey,
          delivery_mode: "operational",
          provider_receipt: receipt,
          attempt_count: 1,
          updated_at: nowIso,
        });

        if (insErr) {
          return NextResponse.json(
            { error: `No se pudo registrar la publicación manual: ${insErr.message}` },
            { status: 409 },
          );
        }
      }

      await db.from("audit_logs").insert({
        request_id: requestId,
        actor_id: user.id,
        action: "register_manual_publish",
        entity_type: "episode",
        entity_id: ep.id,
        metadata: {
          channel,
          external_url: externalUrl,
          sha256: master.sha256,
          panel_revision: ep.panel_revision,
        },
      });

      return NextResponse.json({
        ok: true,
        message: `Publicación manual registrada con recibo verificable para ${channel}.`,
      });
    }

    // -----------------------------------------------------------------------
    // Action: mark_social_manual (checklist for TikTok/Instagram/Facebook/X)
    // -----------------------------------------------------------------------
    if (payload.action === "mark_social_manual") {
      const channel = payload.channel;
      if (
        !channel ||
        !["tiktok", "instagram", "facebook", "x"].includes(channel)
      ) {
        return NextResponse.json(
          { error: "Red social inválida." },
          { status: 400 },
        );
      }

      const externalUrl = payload.externalUrl?.trim() || null;

      await db.from("audit_logs").insert({
        request_id: requestId,
        actor_id: user.id,
        action: "manual_social_publish",
        entity_type: "episode",
        entity_id: ep.id,
        metadata: {
          channel,
          sha256: master.sha256,
          panel_revision: ep.panel_revision,
          external_url: externalUrl,
        },
      });

      return NextResponse.json({
        ok: true,
        message: `Publicación manual confirmada en auditoría para ${channel}.`,
      });
    }

    return NextResponse.json(
      { error: "Acción de distribución no soportada." },
      { status: 400 },
    );
  } catch (err) {
    console.error("[/api/distribucion]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Error interno al procesar la distribución.",
      },
      { status: 500 },
    );
  }
}
