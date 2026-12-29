import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import type {
  GuionesMutationPayload,
  SaveScriptCapsuleInput,
} from "@/lib/supabase/guiones";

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
      .select("full_name, email, role, is_active")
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
            "Se requiere un administrador activo para editar o versionar guiones.",
        },
        { status: 403 },
      );
    }

    const authorName =
      profile.full_name?.trim() || profile.email || "Administrador";

    const payload = (await request.json()) as Partial<GuionesMutationPayload>;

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
      .select(
        "id, status, panel_version, editorial_selection_mode, editorial_hold",
      )
      .eq("id", payload.episodeId)
      .maybeSingle();

    if (epError || !episode) {
      return NextResponse.json(
        { error: "Episodio no encontrado." },
        { status: 404 },
      );
    }

    if (episode.status === "published" || episode.status === "approved") {
      return NextResponse.json(
        {
          error:
            "El episodio está aprobado o publicado y no permite editar guiones directamente.",
        },
        { status: 409 },
      );
    }

    // -----------------------------------------------------------------------
    // Action: save_version
    // -----------------------------------------------------------------------
    if (payload.action === "save_version") {
      const capsules = payload.capsules as SaveScriptCapsuleInput[] | undefined;
      if (!Array.isArray(capsules) || capsules.length === 0) {
        return NextResponse.json(
          { error: "No se recibieron cápsulas válidas para guardar." },
          { status: 422 },
        );
      }

      const intro = capsules.find((c) => c.kind === "intro") ?? null;
      const outro = capsules.find((c) => c.kind === "outro") ?? null;
      const segments = capsules
        .filter(
          (c) =>
            c.kind === "segment" &&
            typeof c.segmentNumber === "number" &&
            c.segmentNumber >= 1 &&
            c.segmentNumber <= 5,
        )
        .sort((a, b) => (a.segmentNumber ?? 0) - (b.segmentNumber ?? 0));

      const visualNotesBySegment: Record<string, string> = {};
      for (const seg of segments) {
        if (seg.segmentNumber !== null) {
          visualNotesBySegment[String(seg.segmentNumber)] =
            seg.visualNotes?.trim() ?? "";
        }
      }

      const estimatedTotalDuration = capsules.reduce(
        (acc, c) => acc + Math.max(1, Math.round(c.durationSeconds || 0)),
        0,
      );

      // Respect Postgres check constraint: total_duration_seconds is null or between 840 and 960
      const dbTotalDuration =
        estimatedTotalDuration >= 840 && estimatedTotalDuration <= 960
          ? estimatedTotalDuration
          : null;

      const { data: latestScript } = await db
        .from("episode_scripts")
        .select("version, prompt_version, selection_mode")
        .eq("episode_id", episode.id)
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle();

      const nextVersion = (latestScript?.version ?? 0) + 1;
      const changeReason =
        payload.changeReason?.trim() ||
        `Edición manual de guion por ${authorName}`;

      const contentJson = {
        intro: intro
          ? {
              title: intro.title.trim() || "Apertura y titulares del día",
              primary_character: intro.primaryCharacter || "anchor_01",
              tone: intro.tone || "informativo_agil",
              duration_seconds: Math.max(5, Math.round(intro.durationSeconds || 30)),
              text: intro.text ?? "",
              visual_notes: intro.visualNotes?.trim() ?? "",
            }
          : null,
        outro: outro
          ? {
              title: outro.title.trim() || "Despedida y cierre",
              primary_character: outro.primaryCharacter || "anchor_01",
              tone: outro.tone || "cercano",
              duration_seconds: Math.max(5, Math.round(outro.durationSeconds || 30)),
              text: outro.text ?? "",
              visual_notes: outro.visualNotes?.trim() ?? "",
            }
          : null,
        visual_notes_by_segment: visualNotesBySegment,
        segments_count: segments.length,
      };

      const outputHash = createHash("sha256")
        .update(JSON.stringify({ contentJson, segments }))
        .digest("hex");

      const toneSummary = segments.reduce<Record<string, number>>((acc, s) => {
        const effectiveTone = s.isTragic ? "sobrio" : s.tone;
        acc[effectiveTone] = (acc[effectiveTone] ?? 0) + 1;
        return acc;
      }, {});

      // Deactivate previous current script version(s) before inserting the new current one
      const { error: clearErr } = await db
        .from("episode_scripts")
        .update({ is_current: false })
        .eq("episode_id", episode.id)
        .eq("is_current", true);

      if (clearErr) {
        return NextResponse.json(
          { error: `No se pudo actualizar la versión previa: ${clearErr.message}` },
          { status: 500 },
        );
      }

      const { data: insertedScript, error: insertScriptErr } = await db
        .from("episode_scripts")
        .insert({
          episode_id: episode.id,
          version: nextVersion,
          content: contentJson,
          prompt_version: latestScript?.prompt_version || "manual-editor-v1",
          status: "draft",
          is_current: true,
          selection_mode:
            episode.editorial_selection_mode === "human"
              ? "human"
              : episode.editorial_selection_mode === "auto_absence"
                ? "auto_absence"
                : "recommended",
          total_duration_seconds: dbTotalDuration,
          model: "manual-editor",
          output_hash: outputHash,
          tone_summary: toneSummary,
          metadata: {
            author_type: "admin",
            author_id: user.id,
            author_name: authorName,
            change_reason: changeReason,
            estimated_duration_seconds: estimatedTotalDuration,
            base_script_id: payload.baseScriptId ?? null,
          },
        })
        .select("id, version")
        .single();

      if (insertScriptErr || !insertedScript) {
        return NextResponse.json(
          {
            error: `No se pudo crear la nueva versión de guion: ${insertScriptErr?.message ?? "error desconocido"}`,
          },
          { status: 500 },
        );
      }

      if (segments.length > 0) {
        const segmentRows = segments.map((seg) => {
          // Enforce DB constraint: is_tragic => primary_character='anchor_01' AND tone='sobrio'
          const primaryChar = seg.isTragic
            ? "anchor_01"
            : seg.primaryCharacter || "anchor_01";
          const tone = seg.isTragic ? "sobrio" : seg.tone || "informativo";
          const chars = Array.from(
            new Set([primaryChar, ...(seg.characters ?? [])].filter(Boolean)),
          );

          return {
            script_id: insertedScript.id,
            episode_id: episode.id,
            segment_number: seg.segmentNumber!,
            title: seg.title.trim() || `Segmento ${seg.segmentNumber}`,
            primary_character: primaryChar,
            characters: chars.length > 0 ? chars : [primaryChar],
            tone,
            is_tragic: Boolean(seg.isTragic),
            duration_seconds: Math.max(1, Math.round(seg.durationSeconds || 60)),
            text: seg.text ?? "",
            dialogue: [
              {
                character: primaryChar,
                text: seg.text ?? "",
                visual_notes: seg.visualNotes?.trim() ?? "",
              },
            ],
            source_news_ids: (seg.sourceNewsIds ?? []).filter((id) =>
              UUID_REGEX.test(id),
            ),
          };
        });

        const { error: segInsertErr } = await db
          .from("script_segments")
          .insert(segmentRows);

        if (segInsertErr) {
          return NextResponse.json(
            {
              error: `Se creó el guion v${nextVersion}, pero falló el guardado de segmentos: ${segInsertErr.message}`,
            },
            { status: 500 },
          );
        }
      }

      await db.from("audit_logs").insert({
        request_id: requestId,
        actor_id: user.id,
        action: "save_script_version",
        entity_type: "episode",
        entity_id: episode.id,
        metadata: {
          script_id: insertedScript.id,
          version: insertedScript.version,
          change_reason: changeReason,
          estimated_duration_seconds: estimatedTotalDuration,
        },
      });

      return NextResponse.json({
        ok: true,
        newVersion: insertedScript.version,
        message: `Nueva versión de guion v${insertedScript.version} guardada y activada.`,
      });
    }

    // -----------------------------------------------------------------------
    // Action: restore_version (creates a new immutable version copying source)
    // -----------------------------------------------------------------------
    if (payload.action === "restore_version") {
      if (!payload.sourceScriptId || !UUID_REGEX.test(payload.sourceScriptId)) {
        return NextResponse.json(
          { error: "Versión origen inválida." },
          { status: 400 },
        );
      }

      const [sourceScriptRes, sourceSegmentsRes, latestRes] = await Promise.all([
        db
          .from("episode_scripts")
          .select("*")
          .eq("id", payload.sourceScriptId)
          .eq("episode_id", episode.id)
          .maybeSingle(),
        db
          .from("script_segments")
          .select("*")
          .eq("script_id", payload.sourceScriptId)
          .order("segment_number", { ascending: true }),
        db
          .from("episode_scripts")
          .select("version")
          .eq("episode_id", episode.id)
          .order("version", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      if (sourceScriptRes.error || !sourceScriptRes.data) {
        return NextResponse.json(
          { error: "No se encontró la versión histórica a restaurar." },
          { status: 404 },
        );
      }

      const src = sourceScriptRes.data;
      const nextVersion = (latestRes.data?.version ?? src.version) + 1;
      const reason =
        payload.reason?.trim() ||
        `Restauración de la versión v${src.version} por ${authorName}`;

      await db
        .from("episode_scripts")
        .update({ is_current: false })
        .eq("episode_id", episode.id)
        .eq("is_current", true);

      const { data: restored, error: restoreErr } = await db
        .from("episode_scripts")
        .insert({
          episode_id: episode.id,
          version: nextVersion,
          content: src.content,
          prompt_version: src.prompt_version,
          status: "draft",
          is_current: true,
          selection_mode: src.selection_mode,
          total_duration_seconds: src.total_duration_seconds,
          model: src.model,
          input_hash: src.input_hash,
          output_hash: src.output_hash,
          tone_summary: src.tone_summary,
          metadata: {
            ...((src.metadata ?? {}) as Record<string, unknown>),
            author_type: "admin",
            author_id: user.id,
            author_name: authorName,
            change_reason: reason,
            restored_from_version: src.version,
          },
        })
        .select("id, version")
        .single();

      if (restoreErr || !restored) {
        return NextResponse.json(
          {
            error: `No se pudo restaurar la versión: ${restoreErr?.message ?? "error"}`,
          },
          { status: 500 },
        );
      }

      const srcSegs = sourceSegmentsRes.data ?? [];
      if (srcSegs.length > 0) {
        await db.from("script_segments").insert(
          srcSegs.map((s) => ({
            script_id: restored.id,
            episode_id: episode.id,
            segment_number: s.segment_number,
            title: s.title,
            primary_character: s.primary_character,
            characters: s.characters,
            tone: s.tone,
            is_tragic: s.is_tragic,
            duration_seconds: s.duration_seconds,
            text: s.text,
            dialogue: s.dialogue,
            source_news_ids: s.source_news_ids,
          })),
        );
      }

      await db.from("audit_logs").insert({
        request_id: requestId,
        actor_id: user.id,
        action: "restore_script_version",
        entity_type: "episode",
        entity_id: episode.id,
        metadata: {
          restored_from_version: src.version,
          new_version: restored.version,
          reason,
        },
      });

      return NextResponse.json({
        ok: true,
        newVersion: restored.version,
        message: `Versión v${src.version} restaurada como nueva versión activa v${restored.version}.`,
      });
    }

    // -----------------------------------------------------------------------
    // Action: send_to_render
    // -----------------------------------------------------------------------
    if (payload.action === "send_to_render") {
      const { data: activeScript } = await db
        .from("episode_scripts")
        .select("id, version")
        .eq("episode_id", episode.id)
        .eq("is_current", true)
        .maybeSingle();

      if (!activeScript) {
        return NextResponse.json(
          { error: "No existe un guion activo para enviar a renderizado." },
          { status: 422 },
        );
      }

      await db
        .from("episode_scripts")
        .update({ status: "approved" })
        .eq("id", activeScript.id);

      if (episode.status === "researching") {
        await db
          .from("episodes")
          .update({ status: "scripted", updated_at: new Date().toISOString() })
          .eq("id", episode.id);
      }

      const { data: refreshedEp } = await db
        .from("episodes")
        .select("status, panel_version")
        .eq("id", episode.id)
        .single();

      if (
        refreshedEp?.status === "scripted" ||
        refreshedEp?.status === "qa_failed"
      ) {
        const { error: renderErr } = await db.from("render_jobs").insert({
          episode_id: episode.id,
          resolution: "1280x720",
          status: "queued",
          panel_version: refreshedEp.panel_version,
        });

        if (!renderErr) {
          await db
            .from("episodes")
            .update({
              status: "rendering",
              updated_at: new Date().toISOString(),
            })
            .eq("id", episode.id);
        }
      }

      await db.from("audit_logs").insert({
        request_id: requestId,
        actor_id: user.id,
        action: "send_script_to_render",
        entity_type: "episode",
        entity_id: episode.id,
        metadata: {
          script_id: activeScript.id,
          script_version: activeScript.version,
        },
      });

      return NextResponse.json({
        ok: true,
        message: `Guion v${activeScript.version} enviado a Estudio / cola de renderizado.`,
      });
    }

    return NextResponse.json(
      { error: "Acción de guiones no soportada." },
      { status: 400 },
    );
  } catch (err) {
    console.error("[/api/guiones]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Error interno al procesar el guion.",
      },
      { status: 500 },
    );
  }
}
