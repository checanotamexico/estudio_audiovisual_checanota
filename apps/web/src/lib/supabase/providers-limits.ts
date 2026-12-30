import type { SupabaseClient } from "@supabase/supabase-js";

export type ProviderKey =
  | "supabase"
  | "cloudflare_r2"
  | "google_gemini"
  | "elevenlabs"
  | "resend"
  | "youtube_data_api";

export type ProviderOperationalStatus =
  | "habilitado"
  | "pausado"
  | "mantenimiento";

export type ProviderConnectionStatus = "ok" | "error" | "untested";

export interface OperationalLimitsConfig {
  dailyBudgetUsd: number;
  overBudgetAlertPercent: number;
  maxRetriesPerCapsule: number;
}

export interface OperationalLimitsRecord {
  limits: OperationalLimitsConfig;
  updatedAt: string | null;
  updatedBy: string | null;
  source: "database" | "fallback";
}

export interface ProviderConfigDbRow {
  provider_key: ProviderKey;
  display_name: string;
  category: string;
  status: ProviderOperationalStatus;
  config: Record<string, unknown>;
  credential_masked: string | null;
  has_custom_credential: boolean;
  credential_updated_at: string | null;
  last_connection_status: ProviderConnectionStatus;
  last_connection_checked_at: string | null;
  last_connection_message: string | null;
  updated_at: string | null;
  updated_by: string | null;
}

export interface ProviderFieldSpec {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "boolean";
  placeholder?: string;
  options?: { value: string; label: string }[];
  step?: string;
  min?: number;
  max?: number;
}

export interface ProviderCatalogMeta {
  key: ProviderKey;
  name: string;
  category: string;
  credentialLabel: string;
  credentialPlaceholder: string;
  supportsCredentialRotation: boolean;
  defaultConfig: Record<string, unknown>;
  fields: ProviderFieldSpec[];
}

export const DEFAULT_OPERATIONAL_LIMITS: OperationalLimitsConfig = {
  dailyBudgetUsd: Number(process.env.NEXT_PUBLIC_EPISODE_BUDGET_USD || "15"),
  overBudgetAlertPercent: 85,
  maxRetriesPerCapsule: 3,
};

export const PROVIDER_CATALOG: ProviderCatalogMeta[] = [
  {
    key: "supabase",
    name: "Supabase",
    category: "Base de datos, Auth y Realtime",
    credentialLabel: "URL o Service Role (gestionado en entorno)",
    credentialPlaceholder: "Configurado en variables de servidor",
    supportsCredentialRotation: false,
    defaultConfig: { schema: "public", realtime_enabled: true },
    fields: [
      {
        key: "schema",
        label: "Esquema activo",
        type: "text",
        placeholder: "public",
      },
      {
        key: "realtime_enabled",
        label: "Sincronización Realtime habilitada",
        type: "boolean",
      },
    ],
  },
  {
    key: "cloudflare_r2",
    name: "Cloudflare R2",
    category: "Almacenamiento de video y maestros",
    credentialLabel: "Secret Access Key (rotación opcional)",
    credentialPlaceholder: "Escribe nueva R2 Secret Access Key...",
    supportsCredentialRotation: true,
    defaultConfig: { bucket_name: "", default_prefix: "finales/" },
    fields: [
      {
        key: "bucket_name",
        label: "Bucket R2",
        type: "text",
        placeholder: "michinoticiero-media",
      },
      {
        key: "default_prefix",
        label: "Prefijo de salida por defecto",
        type: "select",
        options: [
          { value: "finales/", label: "finales/" },
          { value: "intermedios/", label: "intermedios/" },
          { value: "maestros/", label: "maestros/" },
        ],
      },
    ],
  },
  {
    key: "google_gemini",
    name: "Google Gemini",
    category: "Investigación y generación de guiones",
    credentialLabel: "API Key de Google Gemini (rotación opcional)",
    credentialPlaceholder: "AIza...",
    supportsCredentialRotation: true,
    defaultConfig: { model: "gemini-3.5-flash-lite", temperature: 0.3 },
    fields: [
      {
        key: "model",
        label: "Modelo activo",
        type: "text",
        placeholder: "gemini-3.5-flash-lite",
      },
      {
        key: "temperature",
        label: "Temperatura creativa (0.0 - 1.0)",
        type: "number",
        step: "0.1",
        min: 0,
        max: 1,
      },
    ],
  },
  {
    key: "elevenlabs",
    name: "ElevenLabs",
    category: "Síntesis de voz TTS del elenco",
    credentialLabel: "API Key de ElevenLabs (rotación opcional)",
    credentialPlaceholder: "sk_...",
    supportsCredentialRotation: true,
    defaultConfig: { model_id: "eleven_multilingual_v2", default_voice_id: "" },
    fields: [
      {
        key: "model_id",
        label: "Modelo TTS por defecto",
        type: "text",
        placeholder: "eleven_multilingual_v2",
      },
      {
        key: "default_voice_id",
        label: "Voice ID por defecto (fallback)",
        type: "text",
        placeholder: "Opcional si cada personaje define voz",
      },
    ],
  },
  {
    key: "resend",
    name: "Resend",
    category: "Notificaciones y alertas por correo",
    credentialLabel: "API Key de Resend (rotación opcional)",
    credentialPlaceholder: "re_...",
    supportsCredentialRotation: true,
    defaultConfig: {
      from_email: "reportes@michinoticiero.local",
      test_recipient: "",
    },
    fields: [
      {
        key: "from_email",
        label: "Correo remitente",
        type: "text",
        placeholder: "reportes@checanota.com",
      },
      {
        key: "test_recipient",
        label: "Destinatario de prueba",
        type: "text",
        placeholder: "admin@checanota.com",
      },
    ],
  },
  {
    key: "youtube_data_api",
    name: "YouTube Data API",
    category: "Distribución automática de video",
    credentialLabel: "Refresh Token / API Key (rotación opcional)",
    credentialPlaceholder: "1//0g...",
    supportsCredentialRotation: true,
    defaultConfig: { default_privacy: "unlisted", default_category_id: "25" },
    fields: [
      {
        key: "default_privacy",
        label: "Privacidad por defecto",
        type: "select",
        options: [
          { value: "public", label: "Público" },
          { value: "unlisted", label: "No listado (unlisted)" },
          { value: "private", label: "Privado" },
        ],
      },
      {
        key: "default_category_id",
        label: "Categoría YouTube (ID)",
        type: "text",
        placeholder: "25 (Noticias y política)",
      },
    ],
  },
];

export const PROVIDER_CATALOG_BY_KEY = new Map<ProviderKey, ProviderCatalogMeta>(
  PROVIDER_CATALOG.map((item) => [item.key, item]),
);

export function maskCredentialValue(raw: string | undefined | null): string {
  if (!raw || !raw.trim()) return "No configurado";
  const val = raw.trim();
  if (val.length <= 8) return "••••••••";
  return `${val.slice(0, 4)}••••${val.slice(-4)}`;
}

export function validateOperationalLimits(
  limits: OperationalLimitsConfig,
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (
    !Number.isFinite(limits.dailyBudgetUsd) ||
    limits.dailyBudgetUsd <= 0
  ) {
    errors.push("El límite diario por episodio (USD) debe ser mayor a 0.");
  }

  if (
    !Number.isFinite(limits.overBudgetAlertPercent) ||
    !Number.isInteger(limits.overBudgetAlertPercent) ||
    limits.overBudgetAlertPercent < 1 ||
    limits.overBudgetAlertPercent > 100
  ) {
    errors.push(
      "El umbral de alerta de sobrecosto (%) debe ser un entero entre 1 y 100.",
    );
  }

  if (
    !Number.isFinite(limits.maxRetriesPerCapsule) ||
    !Number.isInteger(limits.maxRetriesPerCapsule) ||
    limits.maxRetriesPerCapsule < 0 ||
    limits.maxRetriesPerCapsule > 10
  ) {
    errors.push(
      "El máximo de reintentos por cápsula debe ser un entero entre 0 y 10.",
    );
  }

  return { valid: errors.length === 0, errors };
}

export async function fetchOperationalLimitsRecord(
  supabase: SupabaseClient,
): Promise<OperationalLimitsRecord> {
  try {
    const { data, error } = await supabase
      .from("operational_limits")
      .select(
        "limite_diario_episodio_usd, umbral_alerta_sobrecosto_pct, maximo_reintentos_capsula, updated_at, updated_by",
      )
      .eq("id", "default")
      .maybeSingle();

    if (error || !data) {
      return {
        limits: { ...DEFAULT_OPERATIONAL_LIMITS },
        updatedAt: null,
        updatedBy: null,
        source: "fallback",
      };
    }

    return {
      limits: {
        dailyBudgetUsd: Number(
          data.limite_diario_episodio_usd ??
            DEFAULT_OPERATIONAL_LIMITS.dailyBudgetUsd,
        ),
        overBudgetAlertPercent: Number(
          data.umbral_alerta_sobrecosto_pct ??
            DEFAULT_OPERATIONAL_LIMITS.overBudgetAlertPercent,
        ),
        maxRetriesPerCapsule: Number(
          data.maximo_reintentos_capsula ??
            DEFAULT_OPERATIONAL_LIMITS.maxRetriesPerCapsule,
        ),
      },
      updatedAt: data.updated_at ?? null,
      updatedBy: data.updated_by ?? null,
      source: "database",
    };
  } catch {
    return {
      limits: { ...DEFAULT_OPERATIONAL_LIMITS },
      updatedAt: null,
      updatedBy: null,
      source: "fallback",
    };
  }
}

export async function fetchProviderConfigsMap(
  supabase: SupabaseClient,
): Promise<Map<ProviderKey, ProviderConfigDbRow>> {
  const map = new Map<ProviderKey, ProviderConfigDbRow>();
  try {
    const { data, error } = await supabase
      .from("provider_configs")
      .select(
        "provider_key, display_name, category, status, config, credential_masked, has_custom_credential, credential_updated_at, last_connection_status, last_connection_checked_at, last_connection_message, updated_at, updated_by",
      );

    if (error || !data) return map;
    for (const row of data as ProviderConfigDbRow[]) {
      map.set(row.provider_key, row);
    }
  } catch {
    // Fallback to empty map if table not migrated yet
  }
  return map;
}
