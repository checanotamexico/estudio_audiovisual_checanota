import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_OPERATIONAL_SCHEDULE,
  fetchOperationalScheduleRecord,
  type OperationalScheduleConfig,
} from "@/lib/supabase/schedule";
import {
  DEFAULT_OPERATIONAL_LIMITS,
  PROVIDER_CATALOG,
  PROVIDER_CATALOG_BY_KEY,
  fetchOperationalLimitsRecord,
  fetchProviderConfigsMap,
  maskCredentialValue,
  type OperationalLimitsConfig,
  type ProviderConnectionStatus,
  type ProviderKey,
  type ProviderOperationalStatus,
} from "@/lib/supabase/providers-limits";

export type {
  OperationalLimitsConfig,
  OperationalScheduleConfig,
  ProviderConnectionStatus,
  ProviderKey,
  ProviderOperationalStatus,
};

export interface ServerEnvProviderSeed {
  id: ProviderKey;
  name: string;
  category: string;
  configured: boolean;
  maskedValue: string;
}

export interface ProviderStatusItem {
  id: ProviderKey;
  name: string;
  category: string;
  configured: boolean;
  maskedValue: string;
  status: ProviderOperationalStatus;
  config: Record<string, unknown>;
  hasCustomCredential: boolean;
  lastConnectionStatus: ProviderConnectionStatus;
  lastConnectionCheckedAt: string | null;
  lastConnectionMessage: string | null;
  monthSpendUsd: number;
  callsCount: number;
}

export interface NotificationsConfig {
  whatsappRecipients: string;
  emailRecipients: string;
  triggerQaFail: boolean;
  triggerCutoff0430: boolean;
  triggerDelay0645: boolean;
  triggerOverBudget: boolean;
}

export interface StudioSystemSettings {
  dailyBudgetUsd: number;
  overBudgetAlertPercent: number;
  maxRetriesPerCapsule: number;
  schedule: OperationalScheduleConfig;
  notifications: NotificationsConfig;
  updatedAt: string | null;
  updatedByName: string | null;
}

export interface AdminProfileRecord {
  id: string;
  email: string;
  fullName: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RecentAuditRecord {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorName: string;
  createdAt: string;
}

export interface ConfiguracionSnapshot {
  fetchedAt: string;
  currentAdminId: string | null;
  providers: ProviderStatusItem[];
  settings: StudioSystemSettings;
  admins: AdminProfileRecord[];
  recentAudit: RecentAuditRecord[];
}

export const DEFAULT_STUDIO_SETTINGS: StudioSystemSettings = {
  dailyBudgetUsd: DEFAULT_OPERATIONAL_LIMITS.dailyBudgetUsd,
  overBudgetAlertPercent: DEFAULT_OPERATIONAL_LIMITS.overBudgetAlertPercent,
  maxRetriesPerCapsule: DEFAULT_OPERATIONAL_LIMITS.maxRetriesPerCapsule,
  schedule: { ...DEFAULT_OPERATIONAL_SCHEDULE },
  notifications: {
    whatsappRecipients: "",
    emailRecipients: "",
    triggerQaFail: true,
    triggerCutoff0430: true,
    triggerDelay0645: true,
    triggerOverBudget: true,
  },
  updatedAt: null,
  updatedByName: null,
};

export function maskSecret(raw: string | undefined): string {
  return maskCredentialValue(raw);
}

export async function fetchConfiguracionSnapshot(
  supabase: SupabaseClient,
  serverEnvProviders?: ServerEnvProviderSeed[],
): Promise<ConfiguracionSnapshot> {
  const fetchedAt = new Date().toISOString();

  const [
    authRes,
    adminsRes,
    ledgerRes,
    configAuditRes,
    recentAuditRes,
    scheduleRecord,
    limitsRecord,
    providerConfigsMap,
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("profiles")
      .select("id, email, full_name, role, is_active, created_at, updated_at")
      .eq("role", "admin")
      .order("created_at", { ascending: true }),
    supabase
      .from("cost_ledger")
      .select("provider, estimated_cost, created_at")
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("audit_logs")
      .select("actor_id, metadata, created_at")
      .eq("entity_type", "system_config")
      .eq("entity_id", "studio_settings")
      .eq("action", "update_system_config")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("audit_logs")
      .select("id, actor_id, action, entity_type, entity_id, created_at")
      .order("created_at", { ascending: false })
      .limit(25),
    fetchOperationalScheduleRecord(supabase),
    fetchOperationalLimitsRecord(supabase),
    fetchProviderConfigsMap(supabase),
  ]);

  const admins: AdminProfileRecord[] = (adminsRes.data ?? []).map((p) => ({
    id: p.id,
    email: p.email || "",
    fullName: p.full_name?.trim() || p.email || "Administrador",
    role: p.role,
    isActive: Boolean(p.is_active),
    createdAt: p.created_at,
    updatedAt: p.updated_at,
  }));

  const nameMap = new Map<string, string>();
  for (const a of admins) {
    nameMap.set(a.id, a.fullName);
  }

  // Merge latest persisted settings: dedicated tables are authoritative
  const savedMeta = (configAuditRes.data?.metadata ?? {}) as Record<
    string,
    unknown
  >;
  const savedSched = (savedMeta.schedule ?? {}) as Partial<OperationalScheduleConfig>;
  const savedNotif = (savedMeta.notifications ?? {}) as Partial<NotificationsConfig>;

  const effectiveSchedule: OperationalScheduleConfig =
    scheduleRecord.source === "database"
      ? scheduleRecord.schedule
      : {
          ...DEFAULT_OPERATIONAL_SCHEDULE,
          ...savedSched,
        };

  const effectiveLimits: OperationalLimitsConfig =
    limitsRecord.source === "database"
      ? limitsRecord.limits
      : {
          dailyBudgetUsd:
            typeof savedMeta.dailyBudgetUsd === "number" &&
            savedMeta.dailyBudgetUsd > 0
              ? savedMeta.dailyBudgetUsd
              : DEFAULT_STUDIO_SETTINGS.dailyBudgetUsd,
          overBudgetAlertPercent:
            typeof savedMeta.overBudgetAlertPercent === "number"
              ? savedMeta.overBudgetAlertPercent
              : DEFAULT_STUDIO_SETTINGS.overBudgetAlertPercent,
          maxRetriesPerCapsule:
            typeof savedMeta.maxRetriesPerCapsule === "number"
              ? savedMeta.maxRetriesPerCapsule
              : DEFAULT_STUDIO_SETTINGS.maxRetriesPerCapsule,
        };

  const candidates: Array<{ at: string | null; by: string | null }> = [
    { at: configAuditRes.data?.created_at ?? null, by: configAuditRes.data?.actor_id ?? null },
    { at: scheduleRecord.updatedAt, by: scheduleRecord.updatedBy },
    { at: limitsRecord.updatedAt, by: limitsRecord.updatedBy },
  ];

  let latestUpdatedAt: string | null = null;
  let latestActorId: string | null = null;
  for (const c of candidates) {
    if (!c.at) continue;
    if (
      !latestUpdatedAt ||
      new Date(c.at).getTime() >= new Date(latestUpdatedAt).getTime()
    ) {
      latestUpdatedAt = c.at;
      latestActorId = c.by;
    }
  }

  const settings: StudioSystemSettings = {
    dailyBudgetUsd: effectiveLimits.dailyBudgetUsd,
    overBudgetAlertPercent: effectiveLimits.overBudgetAlertPercent,
    maxRetriesPerCapsule: effectiveLimits.maxRetriesPerCapsule,
    schedule: effectiveSchedule,
    notifications: {
      ...DEFAULT_STUDIO_SETTINGS.notifications,
      ...savedNotif,
    },
    updatedAt: latestUpdatedAt,
    updatedByName: latestActorId
      ? (nameMap.get(latestActorId) ?? "Administrador")
      : null,
  };

  // Aggregate cost_ledger by canonical provider_key
  const spendByKey = new Map<ProviderKey, { usd: number; count: number }>();
  for (const row of ledgerRes.data ?? []) {
    const prov = String(row.provider ?? "").toLowerCase();
    const key: ProviderKey =
      prov.includes("gemini") || prov.includes("google")
        ? "google_gemini"
        : prov.includes("eleven")
          ? "elevenlabs"
          : prov.includes("r2") || prov.includes("cloudflare")
            ? "cloudflare_r2"
            : prov.includes("youtube")
              ? "youtube_data_api"
              : prov.includes("resend")
                ? "resend"
                : "supabase";
    const prev = spendByKey.get(key) ?? { usd: 0, count: 0 };
    prev.usd += Number(row.estimated_cost ?? 0);
    prev.count += 1;
    spendByKey.set(key, prev);
  }

  const baseProviders: ServerEnvProviderSeed[] =
    serverEnvProviders ??
    PROVIDER_CATALOG.map((meta) => ({
      id: meta.key,
      name: meta.name,
      category: meta.category,
      configured:
        meta.key === "supabase"
          ? Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL)
          : false,
      maskedValue:
        meta.key === "supabase"
          ? maskSecret(process.env.NEXT_PUBLIC_SUPABASE_URL)
          : "Verificado en servidor",
    }));

  const providers: ProviderStatusItem[] = baseProviders.map((p) => {
    const stats = spendByKey.get(p.id) ?? { usd: 0, count: 0 };
    const dbCfg = providerConfigsMap.get(p.id);
    const catalogMeta = PROVIDER_CATALOG_BY_KEY.get(p.id);
    const hasCustomCredential = Boolean(dbCfg?.has_custom_credential);

    return {
      id: p.id,
      name: dbCfg?.display_name || p.name,
      category: dbCfg?.category || p.category,
      configured: p.configured || hasCustomCredential,
      maskedValue:
        hasCustomCredential && dbCfg?.credential_masked
          ? dbCfg.credential_masked
          : p.maskedValue,
      status: dbCfg?.status ?? "habilitado",
      config: {
        ...(catalogMeta?.defaultConfig ?? {}),
        ...(dbCfg?.config ?? {}),
      },
      hasCustomCredential,
      lastConnectionStatus: dbCfg?.last_connection_status ?? "untested",
      lastConnectionCheckedAt: dbCfg?.last_connection_checked_at ?? null,
      lastConnectionMessage: dbCfg?.last_connection_message ?? null,
      monthSpendUsd: stats.usd,
      callsCount: stats.count,
    };
  });

  const recentAudit: RecentAuditRecord[] = (recentAuditRes.data ?? []).map(
    (log) => ({
      id: log.id,
      action: log.action,
      entityType: log.entity_type,
      entityId: log.entity_id,
      actorName: log.actor_id
        ? (nameMap.get(log.actor_id) ?? "Sistema / Admin")
        : "Worker automático",
      createdAt: log.created_at,
    }),
  );

  return {
    fetchedAt,
    currentAdminId: authRes.data?.user?.id ?? null,
    providers,
    settings,
    admins,
    recentAudit,
  };
}

export type ConfiguracionMutationPayload =
  | {
      action: "save_settings";
      settings: Omit<StudioSystemSettings, "updatedAt" | "updatedByName">;
    }
  | {
      action: "save_schedule";
      schedule: OperationalScheduleConfig;
    }
  | {
      action: "save_limits";
      limits: OperationalLimitsConfig;
    }
  | {
      action: "toggle_provider_status";
      providerKey: ProviderKey;
      status: ProviderOperationalStatus;
    }
  | {
      action: "save_provider_config";
      providerKey: ProviderKey;
      status: ProviderOperationalStatus;
      config: Record<string, unknown>;
      newCredential?: string;
    }
  | {
      action: "test_provider_connection";
      providerKey: ProviderKey;
    }
  | {
      action: "toggle_admin_active";
      adminId: string;
      isActive: boolean;
    };

export interface ConfiguracionMutationResponse {
  ok: boolean;
  message: string;
  schedule?: OperationalScheduleConfig;
  limits?: OperationalLimitsConfig;
  provider?: Partial<ProviderStatusItem> & { id: ProviderKey };
  connectionTest?: {
    ok: boolean;
    status: ProviderConnectionStatus;
    checkedAt: string;
    message: string;
  };
  updatedAt?: string | null;
  updatedByName?: string | null;
}

export async function mutateConfiguracion(
  payload: ConfiguracionMutationPayload,
): Promise<ConfiguracionMutationResponse> {
  const response = await fetch("/api/configuracion", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const body = (await response.json().catch(() => ({}))) as {
    message?: string;
    error?: string;
    schedule?: OperationalScheduleConfig;
    limits?: OperationalLimitsConfig;
    provider?: Partial<ProviderStatusItem> & { id: ProviderKey };
    connectionTest?: {
      ok: boolean;
      status: ProviderConnectionStatus;
      checkedAt: string;
      message: string;
    };
    updatedAt?: string | null;
    updatedByName?: string | null;
  };

  if (!response.ok) {
    throw new Error(
      body.error || body.message || "No se pudo guardar la configuración.",
    );
  }

  return {
    ok: true,
    message: body.message || "Configuración guardada en Supabase.",
    schedule: body.schedule,
    limits: body.limits,
    provider: body.provider,
    connectionTest: body.connectionTest,
    updatedAt: body.updatedAt,
    updatedByName: body.updatedByName,
  };
}
