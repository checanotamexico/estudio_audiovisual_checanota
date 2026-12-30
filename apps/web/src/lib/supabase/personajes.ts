import type { SupabaseClient } from "@supabase/supabase-js";
import {
  OFFICIAL_CHARACTER_BY_CODE,
  OFFICIAL_CHARACTER_BY_KEY,
  OFFICIAL_CHARACTERS_V2_2,
} from "@/lib/brand/characters";

export type CharacterRoleFilter =
  | "all"
  | "conductor"
  | "reportero"
  | "analista"
  | "invitado";

export interface CharacterGovernanceRules {
  allowTragic: boolean;
  maxSegmentsPerEpisode: number;
  stylePrompt: string;
  restrictions: string;
}

export interface CharacterRecord {
  id: string;
  slug: string;
  code: string;
  name: string;
  role: string;
  roleCategory: Exclude<CharacterRoleFilter, "all">;
  voiceModel: string;
  voiceId: string | null;
  voiceProvider: string;
  rigAssetKey: string;
  imageUrl: string | null;
  voiceSampleUrl: string | null;
  isActive: boolean;
  createdAt: string;
  d07PendingNote: string;
  voicePendingD07: boolean;
  governance: CharacterGovernanceRules;
}

export interface PersonajesSnapshot {
  fetchedAt: string;
  characters: CharacterRecord[];
  activeCount: number;
  pausedCount: number;
}

function classifyRole(role: string): Exclude<CharacterRoleFilter, "all"> {
  const lower = role.toLowerCase();
  if (lower.includes("conduct") || lower.includes("titular") || lower.includes("anchor")) {
    return "conductor";
  }
  if (lower.includes("report") || lower.includes("calle")) {
    return "reportero";
  }
  if (lower.includes("analis") || lower.includes("econ") || lower.includes("dato")) {
    return "analista";
  }
  return "invitado";
}

function deriveCharacterCode(slug: string, index: number): string {
  const match = slug.match(/(\d{1,2})/);
  if (match) {
    return `CAT-${match[1].padStart(2, "0")}`;
  }
  return `CAT-${String(index + 1).padStart(2, "0")}`;
}

export async function fetchPersonajesSnapshot(
  supabase: SupabaseClient,
  voiceByKey?: Map<string, { voice_id: string; provider: string }>,
): Promise<PersonajesSnapshot> {
  const fetchedAt = new Date().toISOString();

  const [charsRes, auditRes] = await Promise.all([
    supabase
      .from("characters")
      .select(
        "id, slug, cat_code, name, role, voice_model, rig_asset_key, is_active, created_at",
      )
      .order("created_at", { ascending: true }),
    supabase
      .from("audit_logs")
      .select("entity_id, metadata, created_at")
      .eq("entity_type", "character")
      .in("action", ["update_character_governance", "create_character", "update_character"])
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  let rows: Array<Record<string, unknown>> = (charsRes.data ?? []) as Array<Record<string, unknown>>;
  if (charsRes.error) {
    // Fallback si la columna cat_code aún no se ha migrado en el entorno remoto
    const fallbackRes = await supabase
      .from("characters")
      .select("id, slug, name, role, voice_model, rig_asset_key, is_active, created_at")
      .order("created_at", { ascending: true });
    if (fallbackRes.error) {
      throw new Error(
        `No se pudo cargar el catálogo de personajes: ${fallbackRes.error.message}`,
      );
    }
    rows = (fallbackRes.data ?? []) as Array<Record<string, unknown>>;
  }

  // Map latest governance metadata per character id
  const govMap = new Map<string, Record<string, unknown>>();
  for (const row of auditRes.data ?? []) {
    if (!govMap.has(row.entity_id) && row.metadata && typeof row.metadata === "object") {
      govMap.set(row.entity_id, row.metadata as Record<string, unknown>);
    }
  }

  const characters: CharacterRecord[] = rows.map((raw, idx) => {
    const row = {
      id: String(raw.id),
      slug: String(raw.slug),
      cat_code: typeof raw.cat_code === "string" ? raw.cat_code : null,
      name: String(raw.name),
      role: String(raw.role),
      voice_model: String(raw.voice_model ?? ""),
      rig_asset_key: String(raw.rig_asset_key ?? ""),
      is_active: Boolean(raw.is_active),
      created_at: String(raw.created_at ?? ""),
    };
    const gov = govMap.get(row.id) ?? {};
    const voiceEntry = voiceByKey?.get(row.slug);
    const derivedCode =
      (row.cat_code && row.cat_code.trim()) ||
      (typeof gov.code === "string" && gov.code.trim()) ||
      deriveCharacterCode(row.slug, idx);
    const official =
      OFFICIAL_CHARACTER_BY_KEY.get(row.slug) ??
      OFFICIAL_CHARACTER_BY_CODE.get(
        derivedCode as (typeof OFFICIAL_CHARACTERS_V2_2)[number]["catCode"],
      );
    const isMainAnchor =
      official?.allowTragic ??
      (row.slug.includes("conductora") || row.slug === "anchor_01");

    // Nunca usar voice_model (p. ej. "eleven_multilingual_v2") como fallback de voiceId
    const rawVoiceId =
      (typeof gov.voice_id === "string" && gov.voice_id.trim()) ||
      voiceEntry?.voice_id ||
      official?.voiceId ||
      null;

    const resolvedPortrait =
      /^(?:https?:\/\/|\/brand\/)/i.test(row.rig_asset_key)
        ? row.rig_asset_key
        : null;

    return {
      id: row.id,
      slug: row.slug,
      code: official?.catCode ?? derivedCode,
      name: row.name,
      role: row.role,
      roleCategory: classifyRole(row.role),
      voiceModel: row.voice_model,
      voiceId: rawVoiceId,
      voiceProvider: voiceEntry?.provider || "ElevenLabs",
      rigAssetKey: row.rig_asset_key,
      imageUrl: resolvedPortrait,
      voiceSampleUrl:
        typeof gov.voice_sample_url === "string" &&
        /^https?:\/\//i.test(gov.voice_sample_url)
          ? gov.voice_sample_url
          : null,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
      d07PendingNote:
        official?.d07PendingNote ??
        "Validación audiovisual y de voz sujeta a control D07.",
      voicePendingD07: !rawVoiceId || official?.voiceStatus === "pendiente_sin_id_d07",
      governance: {
        allowTragic:
          typeof gov.allow_tragic === "boolean"
            ? gov.allow_tragic
            : isMainAnchor,
        maxSegmentsPerEpisode:
          typeof gov.max_segments_per_episode === "number" &&
          gov.max_segments_per_episode >= 1
            ? gov.max_segments_per_episode
            : isMainAnchor
              ? 5
              : 2,
        stylePrompt:
          typeof gov.style_prompt === "string"
            ? gov.style_prompt
            : official?.editorialLimits ??
              `Voz clara, ritmo noticioso y apego a fuentes verificadas (${row.role}).`,
        restrictions:
          typeof gov.restrictions === "string"
            ? gov.restrictions
            : official?.soberWardrobeNote ??
              (isMainAnchor
                ? "Habilitado para cobertura sobria de notas sensibles sin remates cómicos."
                : "Sin participación en notas marcadas como sensibles/trágicas."),
      },
    };
  });

  return {
    fetchedAt,
    characters,
    activeCount: characters.filter((c) => c.isActive).length,
    pausedCount: characters.filter((c) => !c.isActive).length,
  };
}

export type PersonajesMutationPayload =
  | {
      action: "create_character";
      slug: string;
      code: string;
      name: string;
      role: string;
      voiceModel: string;
      voiceId: string;
      rigAssetKey: string;
      governance: CharacterGovernanceRules;
    }
  | {
      action: "update_character";
      characterId: string;
      code: string;
      name: string;
      role: string;
      voiceModel: string;
      voiceId: string;
      rigAssetKey: string;
      isActive: boolean;
      governance: CharacterGovernanceRules;
    }
  | {
      action: "toggle_active";
      characterId: string;
      isActive: boolean;
    };

export async function mutatePersonajes(
  payload: PersonajesMutationPayload,
): Promise<{ ok: boolean; message: string }> {
  const response = await fetch("/api/personajes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const body = (await response.json().catch(() => ({}))) as {
    message?: string;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(
      body.error || body.message || "No se pudo guardar el personaje.",
    );
  }

  return {
    ok: true,
    message: body.message || "Catálogo de personajes actualizado.",
  };
}
