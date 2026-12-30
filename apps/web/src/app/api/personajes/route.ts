import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import type { PersonajesMutationPayload } from "@/lib/supabase/personajes";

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

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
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

    const { data: profile } = await db
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile?.is_active || profile.role !== "admin") {
      return NextResponse.json(
        { error: "Se requiere un administrador activo." },
        { status: 403 },
      );
    }

    const payload = (await request.json()) as Partial<PersonajesMutationPayload>;

    if (payload.action === "create_character") {
      const name = payload.name?.trim() || "";
      const role = payload.role?.trim() || "";
      const voiceModel = payload.voiceModel?.trim() || "ElevenLabs · es-MX";
      const rigAssetKey =
        payload.rigAssetKey?.trim() || `maestros/rigs/${slugify(name)}.glb`;
      const slug = slugify(payload.slug?.trim() || name);

      if (!name || !role || !slug) {
        return NextResponse.json(
          { error: "Nombre y rol del personaje son obligatorios." },
          { status: 422 },
        );
      }

      const requestedCode = payload.code?.trim().toUpperCase() || "";
      const requestedVoiceId = payload.voiceId?.trim() || "";

      // Evitar identificadores duplicados (código CAT-XX o voice_id) preservando historial
      if (requestedCode || requestedVoiceId) {
        const { data: existingAudits } = await db
          .from("audit_logs")
          .select("entity_id, metadata")
          .eq("entity_type", "character")
          .in("action", ["create_character", "update_character", "update_character_governance"])
          .order("created_at", { ascending: false })
          .limit(200);

        const latestByChar = new Map<string, Record<string, unknown>>();
        for (const row of existingAudits ?? []) {
          if (!latestByChar.has(row.entity_id) && row.metadata && typeof row.metadata === "object") {
            latestByChar.set(row.entity_id, row.metadata as Record<string, unknown>);
          }
        }
        for (const meta of latestByChar.values()) {
          if (requestedCode && typeof meta.code === "string" && meta.code.trim().toUpperCase() === requestedCode) {
            return NextResponse.json(
              { error: `El código de catálogo ${requestedCode} ya está asignado a otro personaje.` },
              { status: 409 },
            );
          }
          if (requestedVoiceId && typeof meta.voice_id === "string" && meta.voice_id.trim() === requestedVoiceId) {
            return NextResponse.json(
              { error: `El Voice ID "${requestedVoiceId}" ya pertenece a otro personaje (duplicado bloqueado).` },
              { status: 409 },
            );
          }
        }
      }

      const { data: created, error: insErr } = await db
        .from("characters")
        .insert({
          slug,
          name,
          role,
          voice_model: voiceModel,
          rig_asset_key: rigAssetKey,
          is_active: true,
        })
        .select("id")
        .single();

      if (insErr || !created) {
        return NextResponse.json(
          {
            error: insErr?.message.includes("duplicate")
              ? "Ya existe un personaje con ese identificador (slug)."
              : `No se pudo crear el personaje: ${insErr?.message ?? "error"}`,
          },
          { status: 409 },
        );
      }

      await db.from("audit_logs").insert({
        request_id: requestId,
        actor_id: user.id,
        action: "create_character",
        entity_type: "character",
        entity_id: created.id,
        metadata: {
          code: payload.code?.trim() || "",
          voice_id: payload.voiceId?.trim() || voiceModel,
          allow_tragic: Boolean(payload.governance?.allowTragic),
          max_segments_per_episode: Math.max(
            1,
            Math.min(5, Number(payload.governance?.maxSegmentsPerEpisode) || 2),
          ),
          style_prompt: payload.governance?.stylePrompt?.trim() || "",
          restrictions: payload.governance?.restrictions?.trim() || "",
        },
      });

      return NextResponse.json(
        { ok: true, message: `Personaje "${name}" añadido al elenco.` },
        { status: 201 },
      );
    }

    if (payload.action === "update_character") {
      if (!payload.characterId || !UUID_REGEX.test(payload.characterId)) {
        return NextResponse.json(
          { error: "ID de personaje inválido." },
          { status: 400 },
        );
      }

      const name = payload.name?.trim() || "";
      const role = payload.role?.trim() || "";
      if (!name || !role) {
        return NextResponse.json(
          { error: "Nombre y rol son obligatorios." },
          { status: 422 },
        );
      }

      const { error: updErr } = await db
        .from("characters")
        .update({
          name,
          role,
          voice_model: payload.voiceModel?.trim() || "ElevenLabs · es-MX",
          rig_asset_key: payload.rigAssetKey?.trim() || "",
          is_active: Boolean(payload.isActive),
        })
        .eq("id", payload.characterId);

      if (updErr) {
        return NextResponse.json(
          { error: `No se pudo actualizar el personaje: ${updErr.message}` },
          { status: 500 },
        );
      }

      await db.from("audit_logs").insert({
        request_id: requestId,
        actor_id: user.id,
        action: "update_character_governance",
        entity_type: "character",
        entity_id: payload.characterId,
        metadata: {
          code: payload.code?.trim() || "",
          voice_id: payload.voiceId?.trim() || payload.voiceModel?.trim() || "",
          allow_tragic: Boolean(payload.governance?.allowTragic),
          max_segments_per_episode: Math.max(
            1,
            Math.min(5, Number(payload.governance?.maxSegmentsPerEpisode) || 2),
          ),
          style_prompt: payload.governance?.stylePrompt?.trim() || "",
          restrictions: payload.governance?.restrictions?.trim() || "",
        },
      });

      return NextResponse.json({
        ok: true,
        message: `Ficha y gobernanza de "${name}" actualizadas.`,
      });
    }

    if (payload.action === "toggle_active") {
      if (!payload.characterId || !UUID_REGEX.test(payload.characterId)) {
        return NextResponse.json(
          { error: "ID de personaje inválido." },
          { status: 400 },
        );
      }

      const { error: updErr } = await db
        .from("characters")
        .update({ is_active: Boolean(payload.isActive) })
        .eq("id", payload.characterId);

      if (updErr) {
        return NextResponse.json(
          { error: `No se pudo cambiar el estado: ${updErr.message}` },
          { status: 500 },
        );
      }

      await db.from("audit_logs").insert({
        request_id: requestId,
        actor_id: user.id,
        action: "toggle_character_active",
        entity_type: "character",
        entity_id: payload.characterId,
        metadata: { is_active: Boolean(payload.isActive) },
      });

      return NextResponse.json({
        ok: true,
        message: payload.isActive
          ? "Personaje activado en el elenco."
          : "Personaje puesto en pausa.",
      });
    }

    return NextResponse.json(
      { error: "Acción no soportada." },
      { status: 400 },
    );
  } catch (err) {
    console.error("[/api/personajes]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Error interno al actualizar personajes.",
      },
      { status: 500 },
    );
  }
}
