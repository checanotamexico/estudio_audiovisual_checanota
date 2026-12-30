import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_OPERATIONAL_SCHEDULE,
  fetchOperationalScheduleRecord,
  type OperationalScheduleConfig,
} from "@/lib/supabase/schedule";

export type { OperationalScheduleConfig };

export interface ProviderStatusItem {
  id: string;
  name: string;
  category: string;
  configured: boolean;
  maskedValue: string;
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
  dailyBudgetUsd: Number(process.env.NEXT_PUBLIC_EPISODE_BUDGET_USD || "15"),
  overBudgetAlertPercent: 85,
  maxRetriesPerCapsule: 3,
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
  if (!raw || !raw.trim()) return "No configurado";
  const val = raw.trim();
  if (val.length <= 8) return "••••••••";
  return `${val.slice(0, 4)}••••${val.slice(-4)}`;
}

export async function fetchConfiguracionSnapshot(
  supabase: SupabaseClient,
  serverEnvProviders?: {
    id: string;
    name: string;
    category: string;
    configured: boolean;
    maskedValue: string;
  }[],
): Promise<ConfiguracionSnapshot> {
  const fetchedAt = new Date().toISOString();

  const [
    authRes,
    adminsRes,
    ledgerRes,
    configAuditRes,
    recentAuditRes,
    scheduleRecord,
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
      .limit(500),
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

  // Merge latest persisted settings: operational_schedule is authoritative for schedule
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

  const auditUpdatedAt = configAuditRes.data?.created_at ?? null;
  const scheduleUpdatedAt = scheduleRecord.updatedAt;
  const useScheduleMeta =
    Boolean(scheduleUpdatedAt) &&
    (!auditUpdatedAt ||
      new Date(scheduleUpdatedAt!).getTime() >=
        new Date(auditUpdatedAt).getTime());

  const latestUpdatedAt = useScheduleMeta ? scheduleUpdatedAt : auditUpdatedAt;
  const latestActorId = useScheduleMeta
    ? scheduleRecord.updatedBy
    : (configAuditRes.data?.actor_id ?? null);

  const settings: StudioSystemSettings = {
    dailyBudgetUsd:
      typeof savedMeta.dailyBudgetUsd === "number" && savedMeta.dailyBudgetUsd > 0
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

  // Aggregate cost_ledger by provider keyword
  const spendByKey = new Map<string, { usd: number; count: number }>();
  for (const row of ledgerRes.data ?? []) {
    const prov = String(row.provider ?? "").toLowerCase();
    const key = prov.includes("gemini") || prov.includes("google")
      ? "gemini"
      : prov.includes("eleven")
        ? "elevenlabs"
        : prov.includes("r2") || prov.includes("cloudflare")
          ? "r2"
          : prov.includes("youtube")
            ? "youtube"
            : prov.includes("resend")
              ? "resend"
              : "supabase";
    const prev = spendByKey.get(key) ?? { usd: 0, count: 0 };
    prev.usd += Number(row.estimated_cost ?? 0);
    prev.count += 1;
    spendByKey.set(key, prev);
  }

  const baseProviders = serverEnvProviders ?? [
    {
      id: "supabase",
      name: "Supabase",
      category: "Base de datos, Auth y Realtime",
      configured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
      maskedValue: maskSecret(process.env.NEXT_PUBLIC_SUPABASE_URL),
    },
    {
      id: "r2",
      name: "Cloudflare R2",
      category: "Almacenamiento de video y maestros",
      configured: false,
      maskedValue: "Verificado en servidor",
    },
    {
      id: "gemini",
      name: "Google Gemini",
      category: "Investigación y generación de guiones",
      configured: false,
      maskedValue: "Verificado en servidor",
    },
    {
      id: "elevenlabs",
      name: "ElevenLabs",
      category: "Síntesis de voz TTS del elenco",
      configured: false,
      maskedValue: "Verificado en servidor",
    },
    {
      id: "resend",
      name: "Resend",
      category: "Notificaciones y alertas por correo",
      configured: false,
      maskedValue: "Verificado en servidor",
    },
    {
      id: "youtube",
      name: "YouTube Data API",
      category: "Distribución automática de video",
      configured: false,
      maskedValue: "Verificado en servidor",
    },
  ];

  const providers: ProviderStatusItem[] = baseProviders.map((p) => {
    const stats = spendByKey.get(p.id) ?? { usd: 0, count: 0 };
    return {
      ...p,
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
      action: "toggle_admin_active";
      adminId: string;
      isActive: boolean;
    };

export interface ConfiguracionMutationResponse {
  ok: boolean;
  message: string;
  schedule?: OperationalScheduleConfig;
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
    updatedAt: body.updatedAt,
    updatedByName: body.updatedByName,
  };
}
