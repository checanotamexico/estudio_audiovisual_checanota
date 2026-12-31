import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { fetchPersonajesSnapshot } from "@/lib/supabase/personajes";
import { PersonajesCatalog } from "@/components/personajes/PersonajesCatalog";
import { PersonajesDemo } from "@/components/personajes/PersonajesDemo";
import { isDemoSessionActive } from "@/lib/demo-session-server";

export const dynamic = "force-dynamic";

export default async function PersonajesPage() {
  if (await isDemoSessionActive()) {
    return <PersonajesDemo />;
  }

  let snapshot: Awaited<
    ReturnType<typeof fetchPersonajesSnapshot>
  > | null = null;
  try {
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

    snapshot = await fetchPersonajesSnapshot(supabase, voiceByKey);
  } catch {
    snapshot = null;
  }

  if (!snapshot) return <PersonajesDemo />;
  return <PersonajesCatalog initialSnapshot={snapshot} />;
}
