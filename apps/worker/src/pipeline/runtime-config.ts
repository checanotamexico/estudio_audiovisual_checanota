import { createDecipheriv, createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export type WorkerProviderKey =
  | "supabase"
  | "cloudflare_r2"
  | "google_gemini"
  | "elevenlabs"
  | "resend"
  | "youtube_data_api";

export type WorkerProviderStatus = "habilitado" | "pausado" | "mantenimiento";

export interface OperationalLimitsRuntime {
  limite_diario_episodio_usd: number;
  umbral_alerta_sobrecosto_pct: number;
  maximo_reintentos_capsula: number;
}

export interface ProviderRuntimeConfig {
  provider_key: WorkerProviderKey;
  status: WorkerProviderStatus;
  config: Record<string, unknown>;
  customSecret: string | null;
  source: "database" | "fallback";
}

export interface EpisodeBudgetGuardResult {
  allowed: boolean;
  spentUsd: number;
  limitUsd: number;
  thresholdPct: number;
  percentUsed: number;
  alertTriggered: boolean;
  exceeded: boolean;
}

export const DEFAULT_OPERATIONAL_LIMITS_RUNTIME: OperationalLimitsRuntime = {
  limite_diario_episodio_usd: Math.max(
    0.01,
    Number(process.env.EPISODE_BUDGET_USD || "15") || 15,
  ),
  umbral_alerta_sobrecosto_pct: 85,
  maximo_reintentos_capsula: 3,
};

function deriveAesKey(): Buffer | null {
  const secretSource =
    process.env.PROVIDER_SECRETS_ENCRYPTION_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!secretSource) return null;
  return createHash("sha256")
    .update(`checanota:provider-secrets:v1:${secretSource}`, "utf8")
    .digest();
}

function decryptSecretSafe(payload: string | null | undefined): string | null {
  if (!payload) return null;
  try {
    const parts = payload.split(":");
    if (parts.length !== 4 || parts[0] !== "v1") return null;
    const key = deriveAesKey();
    if (!key) return null;
    const iv = Buffer.from(parts[1], "base64");
    const authTag = Buffer.from(parts[2], "base64");
    const encrypted = Buffer.from(parts[3], "base64");
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString(
      "utf8",
    );
  } catch {
    return null;
  }
}

export async function loadOperationalLimits(
  db?: Pick<SupabaseClient, "from"> | null,
): Promise<{
  limits: OperationalLimitsRuntime;
  source: "database" | "fallback";
  error?: string;
}> {
  if (!db) {
    return {
      limits: { ...DEFAULT_OPERATIONAL_LIMITS_RUNTIME },
      source: "fallback",
    };
  }

  try {
    const { data, error } = await db
      .from("operational_limits")
      .select(
        "limite_diario_episodio_usd, umbral_alerta_sobrecosto_pct, maximo_reintentos_capsula",
      )
      .eq("id", "default")
      .maybeSingle();

    if (error || !data) {
      return {
        limits: { ...DEFAULT_OPERATIONAL_LIMITS_RUNTIME },
        source: "fallback",
        error: error?.message,
      };
    }

    const row = data as Partial<OperationalLimitsRuntime>;
    const budget = Number(row.limite_diario_episodio_usd);
    const threshold = Number(row.umbral_alerta_sobrecosto_pct);
    const retries = Number(row.maximo_reintentos_capsula);

    return {
      limits: {
        limite_diario_episodio_usd:
          Number.isFinite(budget) && budget > 0
            ? budget
            : DEFAULT_OPERATIONAL_LIMITS_RUNTIME.limite_diario_episodio_usd,
        umbral_alerta_sobrecosto_pct:
          Number.isInteger(threshold) && threshold >= 1 && threshold <= 100
            ? threshold
            : DEFAULT_OPERATIONAL_LIMITS_RUNTIME.umbral_alerta_sobrecosto_pct,
        maximo_reintentos_capsula:
          Number.isInteger(retries) && retries >= 0 && retries <= 10
            ? retries
            : DEFAULT_OPERATIONAL_LIMITS_RUNTIME.maximo_reintentos_capsula,
      },
      source: "database",
    };
  } catch (err: unknown) {
    return {
      limits: { ...DEFAULT_OPERATIONAL_LIMITS_RUNTIME },
      source: "fallback",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function loadProviderRuntimeConfig(
  db: Pick<SupabaseClient, "from"> | null | undefined,
  providerKey: WorkerProviderKey,
): Promise<ProviderRuntimeConfig> {
  if (!db) {
    return {
      provider_key: providerKey,
      status: "habilitado",
      config: {},
      customSecret: null,
      source: "fallback",
    };
  }

  try {
    const [cfgRes, credRes] = await Promise.all([
      db
        .from("provider_configs")
        .select("provider_key, status, config, has_custom_credential")
        .eq("provider_key", providerKey)
        .maybeSingle(),
      db
        .from("provider_credentials")
        .select("encrypted_secret")
        .eq("provider_key", providerKey)
        .maybeSingle(),
    ]);

    if (cfgRes.error || !cfgRes.data) {
      return {
        provider_key: providerKey,
        status: "habilitado",
        config: {},
        customSecret: null,
        source: "fallback",
      };
    }

    const row = cfgRes.data as {
      status?: WorkerProviderStatus;
      config?: Record<string, unknown>;
      has_custom_credential?: boolean;
    };

    const customSecret =
      row.has_custom_credential && credRes.data
        ? decryptSecretSafe(
            (credRes.data as { encrypted_secret?: string }).encrypted_secret,
          )
        : null;

    return {
      provider_key: providerKey,
      status: row.status ?? "habilitado",
      config:
        row.config && typeof row.config === "object"
          ? row.config
          : {},
      customSecret,
      source: "database",
    };
  } catch {
    return {
      provider_key: providerKey,
      status: "habilitado",
      config: {},
      customSecret: null,
      source: "fallback",
    };
  }
}

export async function loadAllProvidersStatus(
  db?: Pick<SupabaseClient, "from"> | null,
): Promise<
  Array<{
    provider_key: string;
    status: string;
    config: Record<string, unknown>;
    has_custom_credential: boolean;
  }>
> {
  if (!db) return [];
  try {
    const { data } = await db
      .from("provider_configs")
      .select("provider_key, status, config, has_custom_credential")
      .order("provider_key", { ascending: true });
    return (
      (data as Array<{
        provider_key: string;
        status: string;
        config: Record<string, unknown>;
        has_custom_credential: boolean;
      }>) ?? []
    );
  } catch {
    return [];
  }
}

export function assertProviderEnabled(cfg: ProviderRuntimeConfig): void {
  if (cfg.status !== "habilitado") {
    throw new Error(
      `PROVIDER_PAUSED (${cfg.provider_key}): el proveedor se encuentra en estado "${cfg.status}" en Configuración.`,
    );
  }
}

export async function checkEpisodeBudgetGuard(
  db: Pick<SupabaseClient, "from"> | null | undefined,
  episodeId: string | null | undefined,
  options: {
    enforce?: boolean;
    requestId?: string;
    stage?: string;
  } = {},
): Promise<EpisodeBudgetGuardResult> {
  const { limits } = await loadOperationalLimits(db);
  const limitUsd = limits.limite_diario_episodio_usd;
  const thresholdPct = limits.umbral_alerta_sobrecosto_pct;

  if (!db || !episodeId) {
    return {
      allowed: true,
      spentUsd: 0,
      limitUsd,
      thresholdPct,
      percentUsed: 0,
      alertTriggered: false,
      exceeded: false,
    };
  }

  let spentUsd = 0;
  try {
    const { data } = await db
      .from("cost_ledger")
      .select("estimated_cost")
      .eq("episode_id", episodeId);
    for (const row of (data ?? []) as Array<{ estimated_cost?: number }>) {
      spentUsd += Number(row.estimated_cost ?? 0);
    }
  } catch {
    spentUsd = 0;
  }

  spentUsd = Number(spentUsd.toFixed(6));
  const percentUsed =
    limitUsd > 0 ? Number(((spentUsd / limitUsd) * 100).toFixed(2)) : 0;
  const exceeded = spentUsd >= limitUsd;
  const alertTriggered = percentUsed >= thresholdPct;

  if (alertTriggered) {
    try {
      await db.from("audit_logs").insert({
        request_id: options.requestId ?? randomUUID(),
        action: exceeded ? "budget_limit_exceeded" : "budget_threshold_alert",
        entity_type: "episode",
        entity_id: episodeId,
        metadata: {
          stage: options.stage ?? "worker_guard",
          spentUsd,
          limitUsd,
          thresholdPct,
          percentUsed,
        },
      });
    } catch {
      // Non-blocking audit write
    }
  }

  if (exceeded && options.enforce) {
    throw new Error(
      `EPISODE_BUDGET_LIMIT_EXCEEDED: gasto acumulado $${spentUsd.toFixed(4)} USD alcanzó/superó el límite diario de $${limitUsd.toFixed(2)} USD (${percentUsed}%).`,
    );
  }

  return {
    allowed: !exceeded,
    spentUsd,
    limitUsd,
    thresholdPct,
    percentUsed,
    alertTriggered,
    exceeded,
  };
}
