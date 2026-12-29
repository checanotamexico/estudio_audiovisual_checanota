import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  MAX_ESCALETA_SEGMENTS,
  normalizeNewsStatus,
  type NewsItemMetadata,
  type NoticiasMutationPayload,
} from "@/lib/supabase/noticias";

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

async function recompactSelectedOrder(
  db: SupabaseClient,
  episodeId: string,
) {
  const { data: rows } = await db
    .from("news_items")
    .select("id, metadata, collected_at")
    .eq("episode_id", episodeId);

  const selected = (rows ?? [])
    .filter(
      (r) =>
        normalizeNewsStatus(r.metadata as NewsItemMetadata) === "selected",
    )
    .sort((a, b) => {
      const ordA =
        typeof (a.metadata as NewsItemMetadata)?.segment_order === "number"
          ? ((a.metadata as NewsItemMetadata).segment_order as number)
          : 99;
      const ordB =
        typeof (b.metadata as NewsItemMetadata)?.segment_order === "number"
          ? ((b.metadata as NewsItemMetadata).segment_order as number)
          : 99;
      if (ordA !== ordB) return ordA - ordB;
      return (
        new Date(a.collected_at).getTime() - new Date(b.collected_at).getTime()
      );
    });

  await Promise.all(
    selected.map((row, idx) => {
      const currentMeta = (row.metadata ?? {}) as NewsItemMetadata;
      const desiredOrder = idx + 1;
      if (currentMeta.segment_order === desiredOrder) return Promise.resolve();
      return db
        .from("news_items")
        .update({
          metadata: {
            ...currentMeta,
            segment_order: desiredOrder,
          },
        })
        .eq("id", row.id);
    }),
  );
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
        { error: "Se requiere un administrador activo para modificar la pauta editorial." },
        { status: 403 },
      );
    }

    const payload = (await request.json()) as Partial<NoticiasMutationPayload>;

    if (!payload.action || !payload.episodeId || !UUID_REGEX.test(payload.episodeId)) {
      return NextResponse.json(
        { error: "Solicitud inválida: falta episodio o acción." },
        { status: 400 },
      );
    }

    const { data: episode, error: epError } = await db
      .from("episodes")
      .select("id, status, editorial_hold, editorial_selection_mode")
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
        { error: "El episodio ya fue publicado y no admite cambios en su pauta." },
        { status: 409 },
      );
    }

    // -----------------------------------------------------------------------
    // Action: confirm_selection
    // -----------------------------------------------------------------------
    if (payload.action === "confirm_selection") {
      const { data: allNews, error: newsErr } = await db
        .from("news_items")
        .select("id, metadata")
        .eq("episode_id", episode.id);

      if (newsErr) {
        return NextResponse.json(
          { error: `No se pudieron leer las noticias: ${newsErr.message}` },
          { status: 500 },
        );
      }

      const selectedIds: string[] = [];
      const rejectedIds: string[] = [];

      for (const row of allNews ?? []) {
        const st = normalizeNewsStatus(row.metadata as NewsItemMetadata);
        if (st === "selected") selectedIds.push(row.id);
        else if (st === "rejected") rejectedIds.push(row.id);
      }

      if (selectedIds.length === 0) {
        return NextResponse.json(
          { error: "Selecciona al menos 1 noticia antes de confirmar la selección editorial." },
          { status: 422 },
        );
      }

      if (selectedIds.length > MAX_ESCALETA_SEGMENTS) {
        return NextResponse.json(
          {
            error: `El máximo permitido es de ${MAX_ESCALETA_SEGMENTS} segmentos en la escaleta diaria.`,
          },
          { status: 422 },
        );
      }

      const { data: lastSel } = await db
        .from("editorial_selections")
        .select("version")
        .eq("episode_id", episode.id)
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle();

      const nextVersion = (lastSel?.version ?? 0) + 1;
      const decisionNote =
        payload.note?.trim() || "Selección editorial confirmada desde Bandeja Editorial";

      const { error: selInsertError } = await db
        .from("editorial_selections")
        .insert({
          episode_id: episode.id,
          version: nextVersion,
          mode: "human",
          selected_news_ids: selectedIds,
          rejected_news_ids: rejectedIds,
          decided_by: user.id,
          decision_reason: decisionNote,
          hold_applied: false,
          request_id: requestId,
          metadata: { selected_count: selectedIds.length },
        });

      if (selInsertError) {
        return NextResponse.json(
          { error: `No se pudo registrar la selección editorial: ${selInsertError.message}` },
          { status: 500 },
        );
      }

      const nowIso = new Date().toISOString();
      const canLiftHoldDirectly =
        !episode.editorial_hold ||
        episode.status === "draft" ||
        episode.status === "researching" ||
        episode.status === "pending_approval" ||
        episode.status === "held" ||
        episode.status === "qa_passed";

      const updateFields: Record<string, unknown> = {
        editorial_selection_mode: "human",
        editorial_selected_by: user.id,
        editorial_selected_at: nowIso,
        updated_at: nowIso,
      };

      if (canLiftHoldDirectly) {
        updateFields.editorial_hold = false;
        updateFields.editorial_hold_reason = null;
        if (
          episode.editorial_hold &&
          (episode.status === "held" || episode.status === "qa_passed")
        ) {
          updateFields.status = "pending_approval";
        }
      }

      const { error: epUpdateError } = await db
        .from("episodes")
        .update(updateFields)
        .eq("id", episode.id);

      if (epUpdateError) {
        return NextResponse.json(
          { error: `Error al actualizar el estado del episodio: ${epUpdateError.message}` },
          { status: 409 },
        );
      }

      await db.from("audit_logs").insert({
        request_id: requestId,
        actor_id: user.id,
        action: "confirm_editorial_selection",
        entity_type: "episode",
        entity_id: episode.id,
        metadata: {
          selected_count: selectedIds.length,
          hold_lifted: canLiftHoldDirectly && episode.editorial_hold,
          version: nextVersion,
        },
      });

      const message =
        episode.editorial_hold && canLiftHoldDirectly
          ? `Selección editorial confirmada (${selectedIds.length}/${MAX_ESCALETA_SEGMENTS}) y retención levantada.`
          : episode.editorial_hold && !canLiftHoldDirectly
            ? `Selección humana registrada (${selectedIds.length}/${MAX_ESCALETA_SEGMENTS}). La retención se levantará al finalizar el QA.`
            : `Selección editorial confirmada (${selectedIds.length}/${MAX_ESCALETA_SEGMENTS} segmentos).`;

      return NextResponse.json({ ok: true, message });
    }

    // -----------------------------------------------------------------------
    // Row-level News Mutations (require valid newsId)
    // -----------------------------------------------------------------------
    if (!("newsId" in payload) || !payload.newsId || !UUID_REGEX.test(payload.newsId)) {
      return NextResponse.json(
        { error: "Identificador de noticia inválido." },
        { status: 400 },
      );
    }

    const { data: item, error: itemError } = await db
      .from("news_items")
      .select("id, episode_id, metadata")
      .eq("id", payload.newsId)
      .eq("episode_id", episode.id)
      .maybeSingle();

    if (itemError || !item) {
      return NextResponse.json(
        { error: "Noticia no encontrada en este episodio." },
        { status: 404 },
      );
    }

    const currentMeta = (item.metadata ?? {}) as NewsItemMetadata;

    if (payload.action === "select") {
      const { data: epNews } = await db
        .from("news_items")
        .select("id, metadata")
        .eq("episode_id", episode.id);

      const currentSelected = (epNews ?? []).filter(
        (r) =>
          r.id !== item.id &&
          normalizeNewsStatus(r.metadata as NewsItemMetadata) === "selected",
      );

      if (currentSelected.length >= MAX_ESCALETA_SEGMENTS) {
        return NextResponse.json(
          {
            error: `La escaleta ya tiene ${MAX_ESCALETA_SEGMENTS} segmentos seleccionados. Quita una nota antes de agregar otra.`,
          },
          { status: 422 },
        );
      }

      const nextSlot = currentSelected.length + 1;
      const { error: updateErr } = await db
        .from("news_items")
        .update({
          metadata: {
            ...currentMeta,
            status: "approved",
            verificationStatus: "verified",
            segment_order: nextSlot,
            rejection_reason: null,
          },
        })
        .eq("id", item.id);

      if (updateErr) {
        return NextResponse.json(
          { error: `No se pudo seleccionar la noticia: ${updateErr.message}` },
          { status: 500 },
        );
      }

      await recompactSelectedOrder(db, episode.id);
      return NextResponse.json({
        ok: true,
        message: `Nota agregada a la escaleta (Segmento ${nextSlot}).`,
      });
    }

    if (payload.action === "unselect") {
      const { error: updateErr } = await db
        .from("news_items")
        .update({
          metadata: {
            ...currentMeta,
            status: "verified",
            segment_order: null,
          },
        })
        .eq("id", item.id);

      if (updateErr) {
        return NextResponse.json(
          { error: `No se pudo quitar la noticia: ${updateErr.message}` },
          { status: 500 },
        );
      }

      await recompactSelectedOrder(db, episode.id);
      return NextResponse.json({
        ok: true,
        message: "Nota retirada de la escaleta.",
      });
    }

    if (payload.action === "reject") {
      const reason = payload.reason?.trim() || null;
      const { error: updateErr } = await db
        .from("news_items")
        .update({
          metadata: {
            ...currentMeta,
            status: "rejected",
            segment_order: null,
            rejection_reason: reason,
          },
        })
        .eq("id", item.id);

      if (updateErr) {
        return NextResponse.json(
          { error: `No se pudo rechazar la noticia: ${updateErr.message}` },
          { status: 500 },
        );
      }

      await recompactSelectedOrder(db, episode.id);
      return NextResponse.json({
        ok: true,
        message: "Noticia marcada como rechazada.",
      });
    }

    if (payload.action === "toggle_tragic") {
      const nextTragic = Boolean(payload.isTragic);
      const { error: updateErr } = await db
        .from("news_items")
        .update({
          metadata: {
            ...currentMeta,
            is_tragic: nextTragic,
          },
        })
        .eq("id", item.id);

      if (updateErr) {
        return NextResponse.json(
          { error: `No se pudo actualizar la alerta de tono: ${updateErr.message}` },
          { status: 500 },
        );
      }

      return NextResponse.json({
        ok: true,
        message: nextTragic
          ? "Nota marcada como sensible · Tono sobrio obligatorio."
          : "Marca de nota sensible retirada.",
      });
    }

    if (payload.action === "reorder") {
      const { data: epNews } = await db
        .from("news_items")
        .select("id, metadata, collected_at")
        .eq("episode_id", episode.id);

      const selected = (epNews ?? [])
        .filter(
          (r) =>
            normalizeNewsStatus(r.metadata as NewsItemMetadata) === "selected",
        )
        .sort((a, b) => {
          const ordA =
            typeof (a.metadata as NewsItemMetadata)?.segment_order === "number"
              ? ((a.metadata as NewsItemMetadata).segment_order as number)
              : 99;
          const ordB =
            typeof (b.metadata as NewsItemMetadata)?.segment_order === "number"
              ? ((b.metadata as NewsItemMetadata).segment_order as number)
              : 99;
          if (ordA !== ordB) return ordA - ordB;
          return (
            new Date(a.collected_at).getTime() -
            new Date(b.collected_at).getTime()
          );
        });

      const currentIndex = selected.findIndex((r) => r.id === item.id);
      if (currentIndex === -1) {
        return NextResponse.json(
          { error: "Solo puedes reordenar noticias seleccionadas." },
          { status: 422 },
        );
      }

      const targetIndex =
        payload.direction === "up" ? currentIndex - 1 : currentIndex + 1;
      if (targetIndex < 0 || targetIndex >= selected.length) {
        return NextResponse.json({
          ok: true,
          message: "La nota ya está en el límite de la escaleta.",
        });
      }

      const swapped = [...selected];
      const temp = swapped[currentIndex];
      swapped[currentIndex] = swapped[targetIndex];
      swapped[targetIndex] = temp;

      await Promise.all(
        swapped.map((row, idx) =>
          db
            .from("news_items")
            .update({
              metadata: {
                ...((row.metadata ?? {}) as NewsItemMetadata),
                segment_order: idx + 1,
              },
            })
            .eq("id", row.id),
        ),
      );

      return NextResponse.json({
        ok: true,
        message: `Prioridad actualizada a Segmento ${targetIndex + 1}.`,
      });
    }

    return NextResponse.json(
      { error: "Acción editorial no soportada." },
      { status: 400 },
    );
  } catch (err) {
    console.error("[/api/noticias]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Error interno al procesar la acción editorial.",
      },
      { status: 500 },
    );
  }
}
