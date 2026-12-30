import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  fetchConfiguracionSnapshot,
  maskSecret,
  type ServerEnvProviderSeed,
} from "@/lib/supabase/configuracion";
import { ConfiguracionPanel } from "@/components/configuracion/ConfiguracionPanel";

export const dynamic = "force-dynamic";

export default async function ConfiguracionPage() {
  const supabase = await createSupabaseServerClient();

  const serverEnvProviders: ServerEnvProviderSeed[] = [
    {
      id: "supabase",
      name: "Supabase",
      category: "Base de datos, Auth y Realtime",
      configured: Boolean(
        process.env.NEXT_PUBLIC_SUPABASE_URL &&
          process.env.SUPABASE_SERVICE_ROLE_KEY,
      ),
      maskedValue: maskSecret(process.env.NEXT_PUBLIC_SUPABASE_URL),
    },
    {
      id: "cloudflare_r2",
      name: "Cloudflare R2",
      category: "Almacenamiento de video y maestros",
      configured: Boolean(
        process.env.R2_ENDPOINT &&
          process.env.R2_ACCESS_KEY_ID &&
          process.env.R2_BUCKET_NAME,
      ),
      maskedValue: maskSecret(
        process.env.R2_SECRET_ACCESS_KEY ||
          process.env.R2_BUCKET_NAME ||
          process.env.R2_ENDPOINT,
      ),
    },
    {
      id: "google_gemini",
      name: "Google Gemini",
      category: "Investigación y generación de guiones",
      configured: Boolean(
        process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY,
      ),
      maskedValue: maskSecret(
        process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY,
      ),
    },
    {
      id: "elevenlabs",
      name: "ElevenLabs",
      category: "Síntesis de voz TTS del elenco",
      configured: Boolean(process.env.ELEVENLABS_API_KEY),
      maskedValue: maskSecret(process.env.ELEVENLABS_API_KEY),
    },
    {
      id: "resend",
      name: "Resend",
      category: "Notificaciones y alertas por correo",
      configured: Boolean(process.env.RESEND_API_KEY),
      maskedValue: maskSecret(process.env.RESEND_API_KEY),
    },
    {
      id: "youtube_data_api",
      name: "YouTube Data API",
      category: "Distribución automática de video",
      configured: Boolean(
        process.env.YOUTUBE_CLIENT_ID || process.env.YOUTUBE_REFRESH_TOKEN,
      ),
      maskedValue: maskSecret(
        process.env.YOUTUBE_REFRESH_TOKEN || process.env.YOUTUBE_CLIENT_ID,
      ),
    },
  ];

  const initialSnapshot = await fetchConfiguracionSnapshot(
    supabase,
    serverEnvProviders,
  );

  return <ConfiguracionPanel initialSnapshot={initialSnapshot} />;
}
