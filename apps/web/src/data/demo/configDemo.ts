/**
 * Capa de datos demo · Configuración
 * -----------------------------------
 * Snapshot mínimo y tipado para que /configuracion también sea navegable
 * cuando Supabase no responde o las tablas de configuración están vacías.
 * La pestaña "Agentes IA y Prompts" vive en el store demo (localStorage).
 */

import {
  DEFAULT_STUDIO_SETTINGS,
  type ConfiguracionSnapshot,
  type ServerEnvProviderSeed,
  type ProviderStatusItem,
} from "@/lib/supabase/configuracion";

const nowIso = (): string => new Date().toISOString();

const DEMO_SPEND: Record<string, { spend: number; calls: number }> = {
  supabase: { spend: 0, calls: 1284 },
  cloudflare_r2: { spend: 0.18, calls: 96 },
  google_gemini: { spend: 2.42, calls: 312 },
  elevenlabs: { spend: 1.1, calls: 58 },
  resend: { spend: 0, calls: 21 },
  youtube_data_api: { spend: 0, calls: 14 },
};

export function createDemoConfiguracionSnapshot(
  envProviders: ServerEnvProviderSeed[] = [],
): ConfiguracionSnapshot {
  const providers: ProviderStatusItem[] = envProviders.map((seed) => {
    const usage = DEMO_SPEND[seed.id] ?? { spend: 0, calls: 0 };
    return {
      id: seed.id,
      name: seed.name,
      category: seed.category,
      configured: seed.configured,
      maskedValue: seed.maskedValue || "Sin configurar (demo)",
      status: "habilitado",
      config: { demo: true },
      hasCustomCredential: false,
      lastConnectionStatus: seed.configured ? "ok" : "untested",
      lastConnectionCheckedAt: nowIso(),
      lastConnectionMessage: seed.configured
        ? "Conexión verificada · datos demo"
        : "Sin credenciales en entorno · modo demo",
      monthSpendUsd: usage.spend,
      callsCount: usage.calls,
    };
  });

  return {
    fetchedAt: nowIso(),
    currentAdminId: "demo-admin",
    providers,
    settings: {
      ...DEFAULT_STUDIO_SETTINGS,
      updatedAt: nowIso(),
      updatedByName: "Operador Demo",
    },
    admins: [
      {
        id: "demo-admin",
        email: "operador@checanota.mx",
        fullName: "Operador Demo",
        role: "admin",
        isActive: true,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      },
      {
        id: "demo-editor",
        email: "editor@checanota.mx",
        fullName: "Editor Nocturno",
        role: "editor",
        isActive: true,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      },
    ],
    recentAudit: [
      {
        id: "demo-audit-1",
        action: "manual_stage_advance",
        entityType: "episodes",
        entityId: "demo-episode",
        actorName: "Operador Demo",
        createdAt: nowIso(),
      },
      {
        id: "demo-audit-2",
        action: "update_agent_prompt",
        entityType: "ai_agents",
        entityId: "guionista",
        actorName: "Operador Demo",
        createdAt: nowIso(),
      },
    ],
  };
}
