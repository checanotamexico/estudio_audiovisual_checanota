import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * 8 claves operativas con voice_id registrado (CAT-01 a CAT-08).
 * Se conservan intactas para compatibilidad con historial y episodios existentes.
 */
export const CHARACTER_KEYS = [
  "anchor_01",
  "anchor_02",
  "reporter_01",
  "reporter_02",
  "analyst_01",
  "comic_01",
  "guest_01",
  "narrator_01",
] as const;

/**
 * Catálogo completo de 9 claves del Character Book 1.0 (incluye CAT-09 Brisa Centella,
 * cuyo voice_id permanece null/pendiente hasta validación independiente D07).
 */
export const ALL_CHARACTER_KEYS = [
  ...CHARACTER_KEYS,
  "meteorology_01",
] as const;

export type CharacterKey = (typeof CHARACTER_KEYS)[number];
export type ExtendedCharacterKey = (typeof ALL_CHARACTER_KEYS)[number];

export type CharacterCatalogEntry = {
  catCode:
    | "CAT-01"
    | "CAT-02"
    | "CAT-03"
    | "CAT-04"
    | "CAT-05"
    | "CAT-06"
    | "CAT-07"
    | "CAT-08"
    | "CAT-09";
  characterKey: ExtendedCharacterKey;
  displayName: string;
  role: string;
  allowTragic: boolean;
  registeredVoiceId: string | null;
  d07Pending: boolean;
};

export const CHARACTER_CATALOG_V2_2: readonly CharacterCatalogEntry[] = [
  {
    catCode: "CAT-01",
    characterKey: "anchor_01",
    displayName: "Gatalina Ríos",
    role: "Conductora principal",
    allowTragic: true,
    registeredVoiceId: "pxGHiVl2LzEGISY8DEjS",
    d07Pending: true,
  },
  {
    catCode: "CAT-02",
    characterKey: "reporter_01",
    displayName: "Michi Reportero",
    role: "Reporte de calle",
    allowTragic: false,
    registeredVoiceId: "vS8gx61s3wgJ2GfbZS9e",
    d07Pending: true,
  },
  {
    catCode: "CAT-03",
    characterKey: "analyst_01",
    displayName: "Lic. Garras",
    role: "Análisis político",
    allowTragic: false,
    registeredVoiceId: "a15741q1YXGyUPWVqhnI",
    d07Pending: true,
  },
  {
    catCode: "CAT-04",
    characterKey: "comic_01",
    displayName: "Michelle Michi",
    role: "Espectáculos",
    allowTragic: false,
    registeredVoiceId: "xEghm3A7XnMx6PRjNkrq",
    d07Pending: true,
  },
  {
    catCode: "CAT-05",
    characterKey: "guest_01",
    displayName: "Don Ronroneo",
    role: "Cultura y vida regional",
    allowTragic: false,
    registeredVoiceId: "dcJb2yl7Kmp8FyWq8nON",
    d07Pending: true,
  },
  {
    catCode: "CAT-06",
    characterKey: "narrator_01",
    displayName: "La Checadora",
    role: "Verificación de datos",
    allowTragic: false,
    registeredVoiceId: "HZFCxk6ltvlvoqHUkt7C",
    d07Pending: true,
  },
  {
    catCode: "CAT-07",
    characterKey: "anchor_02",
    displayName: "Madame Miaurora",
    role: "Clima / horóscopo",
    allowTragic: false,
    registeredVoiceId: "QJPdSXYrFtHhXDnDxHFA",
    d07Pending: true,
  },
  {
    catCode: "CAT-08",
    characterKey: "reporter_02",
    displayName: "Mimoso",
    role: "Deportes",
    allowTragic: false,
    registeredVoiceId: "8ATCrd1TLpRypiJABl8g",
    d07Pending: true,
  },
  {
    catCode: "CAT-09",
    characterKey: "meteorology_01",
    displayName: "Brisa Centella",
    role: "Meteorología",
    allowTragic: false,
    registeredVoiceId: null,
    d07Pending: true,
  },
] as const;

export type VoiceCatalogReader = Pick<SupabaseClient, "from">;

export function createWorkerSupabaseClient(): VoiceCatalogReader {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("VOICE_CATALOG_CONFIG_MISSING");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function getVoiceForCharacter(
  characterKey: string,
  client?: VoiceCatalogReader,
  allowInactive = false,
) {
  if (!ALL_CHARACTER_KEYS.includes(characterKey as ExtendedCharacterKey)) {
    throw new Error(`VOICE_CATALOG_NOT_FOUND: ${characterKey}`);
  }

  // Candado independiente D07 para CAT-09 (Brisa Centella):
  // Ninguna ruta (ni siquiera allowInactive=true o filas activas en DB) puede resolver
  // CAT-09 sin aprobación explícita d07_approved=true y voice_id válido.
  const db = client ?? createWorkerSupabaseClient();
  const { data, error } = await db
    .from("voice_catalog")
    .select("character_key, voice_id, model_id, is_active, validated_at, d07_approved")
    .eq("character_key", characterKey)
    .maybeSingle();
  if (error) throw new Error("VOICE_CATALOG_LOOKUP_FAILED");

  if (characterKey === "meteorology_01") {
    const row = data as {
      voice_id?: string | null;
      d07_approved?: boolean | null;
      is_active?: boolean | null;
      validated_at?: string | null;
    } | null;
    const hasD07Approval = Boolean(row?.d07_approved === true);
    const hasVoiceId = typeof row?.voice_id === "string" && row.voice_id.trim().length > 0;
    if (!hasD07Approval || !hasVoiceId) {
      throw new Error(
        "VOICE_CATALOG_PENDING_D07: meteorology_01 (CAT-09 Brisa Centella bloqueada hasta autorización independiente D07)",
      );
    }
  }

  if (!data) {
    throw new Error(`VOICE_CATALOG_NOT_FOUND: ${characterKey}`);
  }
  if (typeof data.voice_id !== "string" || !data.voice_id.trim()) {
    throw new Error(`VOICE_CATALOG_MISSING_ID: ${characterKey}`);
  }
  if (!data.is_active && !allowInactive) {
    throw new Error(`VOICE_CATALOG_INACTIVE: ${characterKey}`);
  }
  if (
    !allowInactive &&
    (typeof data.validated_at !== "string" ||
      !data.validated_at.trim() ||
      Number.isNaN(Date.parse(data.validated_at)))
  ) {
    throw new Error(`VOICE_CATALOG_UNVALIDATED: ${characterKey}`);
  }
  return data as {
    character_key: CharacterKey;
    voice_id: string;
    model_id: string;
    is_active: boolean;
    validated_at: string | null;
  };
}
