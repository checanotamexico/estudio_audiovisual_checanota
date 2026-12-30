import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { fetchPersonajesSnapshot } from "@/lib/supabase/personajes";
import { PersonajesCatalog } from "@/components/personajes/PersonajesCatalog";

export const dynamic = "force-dynamic";

export default async function PersonajesPage() {
  const supabase = await createSupabaseServerClient();

  // Enrich voice_id from voice_catalog on the server when service_role is available
  const voiceByKey = new Map<string, { voice_id: string; provider: string }>();
  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    try {
      const adminDb = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
        { auth: { persistSession: false, autoRefreshToken: false } },
      );
      const { data: voices } = await adminDb
        .from("voice_catalog")
        .select("character_key, voice_id, provider")
        .eq("is_active", true);
      for (const v of voices ?? []) {
        voiceByKey.set(v.character_key, {
          voice_id: v.voice_id,
          provider: v.provider,
        });
      }
    } catch {
      // ignore optional enrichment error
    }
  }

  const initialSnapshot = await fetchPersonajesSnapshot(supabase, voiceByKey);
  return <PersonajesCatalog initialSnapshot={initialSnapshot} />;
}
