import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const CHARACTER_KEYS = ["anchor_01", "anchor_02", "reporter_01", "reporter_02", "analyst_01", "comic_01", "guest_01", "narrator_01"] as const;
export type CharacterKey = (typeof CHARACTER_KEYS)[number];
export type VoiceCatalogReader = Pick<SupabaseClient, "from">;

export function createWorkerSupabaseClient(): VoiceCatalogReader {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("VOICE_CATALOG_CONFIG_MISSING");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function getVoiceForCharacter(characterKey: string, client?: VoiceCatalogReader, allowInactive = false) {
  if (!CHARACTER_KEYS.includes(characterKey as CharacterKey)) throw new Error(`VOICE_CATALOG_NOT_FOUND: ${characterKey}`);
  const db = client ?? createWorkerSupabaseClient();
  const { data, error } = await db.from("voice_catalog").select("character_key, voice_id, model_id, is_active, validated_at").eq("character_key", characterKey).maybeSingle();
  if (error) throw new Error("VOICE_CATALOG_LOOKUP_FAILED");
  if (!data) throw new Error(`VOICE_CATALOG_NOT_FOUND: ${characterKey}`);
  if (!data.is_active && !allowInactive) throw new Error(`VOICE_CATALOG_INACTIVE: ${characterKey}`);
  if (!allowInactive && (typeof data.validated_at !== "string" || !data.validated_at.trim() || Number.isNaN(Date.parse(data.validated_at)))) {
    throw new Error(`VOICE_CATALOG_UNVALIDATED: ${characterKey}`);
  }
  if (typeof data.voice_id !== "string" || !data.voice_id.trim()) throw new Error(`VOICE_CATALOG_MISSING_ID: ${characterKey}`);
  return data as { character_key: CharacterKey; voice_id: string; model_id: string; is_active: boolean; validated_at: string | null };
}
