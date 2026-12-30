import type { SupabaseClient } from "@supabase/supabase-js";

export const SCHEDULE_TIMEZONE = "America/Mexico_City";

export interface OperationalScheduleConfig {
  researchTime: string;
  editorialCutoffTime: string;
  renderStartTime: string;
  readyDeadlineTime: string;
  criticalAlertTime: string;
  publishTime: string;
  dailySummaryTime: string;
}

export interface OperationalScheduleRecord {
  schedule: OperationalScheduleConfig;
  timezone: string;
  updatedAt: string | null;
  updatedBy: string | null;
  source: "database" | "fallback";
}

export interface OperationalScheduleDbRow {
  id?: string;
  timezone?: string | null;
  investigacion_automatica?: string | null;
  corte_editorial?: string | null;
  inicio_renderizado?: string | null;
  limite_maestro_revision?: string | null;
  alerta_critica_retraso?: string | null;
  publicacion_programada?: string | null;
  resumen_diario_operativo?: string | null;
  updated_at?: string | null;
  updated_by?: string | null;
}

export const DEFAULT_OPERATIONAL_SCHEDULE: OperationalScheduleConfig = {
  researchTime: "03:00",
  editorialCutoffTime: "04:30",
  renderStartTime: "05:00",
  readyDeadlineTime: "06:30",
  criticalAlertTime: "06:45",
  publishTime: "08:00",
  dailySummaryTime: "20:00",
};

export const SCHEDULE_UPDATED_EVENT = "checanota:operational-schedule-updated";

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;

export function normalizeTimeHHMM(
  raw: string | null | undefined,
  fallback: string,
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  const match = HHMM_REGEX.exec(trimmed);
  if (!match) return fallback;
  return `${match[1]}:${match[2]}`;
}

export function isValidTimeHHMM(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== "string") return false;
  return HHMM_REGEX.test(raw.trim());
}

export function timeToMinutes(hhmm: string): number {
  const match = HHMM_REGEX.exec(hhmm.trim());
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatTime12hCST(hhmm: string): string {
  const match = HHMM_REGEX.exec(hhmm.trim());
  if (!match) return hhmm;
  const hour24 = Number(match[1]);
  const minute = match[2];
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hour12).padStart(2, "0")}:${minute} ${suffix}`;
}

export function mapDbRowToSchedule(
  row: OperationalScheduleDbRow | null | undefined,
): OperationalScheduleConfig {
  if (!row) return { ...DEFAULT_OPERATIONAL_SCHEDULE };
  return {
    researchTime: normalizeTimeHHMM(
      row.investigacion_automatica,
      DEFAULT_OPERATIONAL_SCHEDULE.researchTime,
    ),
    editorialCutoffTime: normalizeTimeHHMM(
      row.corte_editorial,
      DEFAULT_OPERATIONAL_SCHEDULE.editorialCutoffTime,
    ),
    renderStartTime: normalizeTimeHHMM(
      row.inicio_renderizado,
      DEFAULT_OPERATIONAL_SCHEDULE.renderStartTime,
    ),
    readyDeadlineTime: normalizeTimeHHMM(
      row.limite_maestro_revision,
      DEFAULT_OPERATIONAL_SCHEDULE.readyDeadlineTime,
    ),
    criticalAlertTime: normalizeTimeHHMM(
      row.alerta_critica_retraso,
      DEFAULT_OPERATIONAL_SCHEDULE.criticalAlertTime,
    ),
    publishTime: normalizeTimeHHMM(
      row.publicacion_programada,
      DEFAULT_OPERATIONAL_SCHEDULE.publishTime,
    ),
    dailySummaryTime: normalizeTimeHHMM(
      row.resumen_diario_operativo,
      DEFAULT_OPERATIONAL_SCHEDULE.dailySummaryTime,
    ),
  };
}

export function mapScheduleToDbPayload(schedule: OperationalScheduleConfig) {
  return {
    id: "default",
    timezone: SCHEDULE_TIMEZONE,
    investigacion_automatica: normalizeTimeHHMM(
      schedule.researchTime,
      DEFAULT_OPERATIONAL_SCHEDULE.researchTime,
    ),
    corte_editorial: normalizeTimeHHMM(
      schedule.editorialCutoffTime,
      DEFAULT_OPERATIONAL_SCHEDULE.editorialCutoffTime,
    ),
    inicio_renderizado: normalizeTimeHHMM(
      schedule.renderStartTime,
      DEFAULT_OPERATIONAL_SCHEDULE.renderStartTime,
    ),
    limite_maestro_revision: normalizeTimeHHMM(
      schedule.readyDeadlineTime,
      DEFAULT_OPERATIONAL_SCHEDULE.readyDeadlineTime,
    ),
    alerta_critica_retraso: normalizeTimeHHMM(
      schedule.criticalAlertTime,
      DEFAULT_OPERATIONAL_SCHEDULE.criticalAlertTime,
    ),
    publicacion_programada: normalizeTimeHHMM(
      schedule.publishTime,
      DEFAULT_OPERATIONAL_SCHEDULE.publishTime,
    ),
    resumen_diario_operativo: normalizeTimeHHMM(
      schedule.dailySummaryTime,
      DEFAULT_OPERATIONAL_SCHEDULE.dailySummaryTime,
    ),
  };
}

export function validateOperationalSchedule(
  schedule: OperationalScheduleConfig,
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  const fields: Array<[keyof OperationalScheduleConfig, string]> = [
    ["researchTime", "Investigación automática"],
    ["editorialCutoffTime", "Corte editorial"],
    ["renderStartTime", "Inicio de renderizado"],
    ["readyDeadlineTime", "Límite maestro listo para revisión"],
    ["criticalAlertTime", "Alerta crítica de retraso"],
    ["publishTime", "Publicación programada"],
    ["dailySummaryTime", "Resumen diario operativo"],
  ];

  for (const [key, label] of fields) {
    if (!isValidTimeHHMM(schedule[key])) {
      errors.push(`${label} debe tener un formato horario válido HH:MM (24h).`);
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const m = {
    research: timeToMinutes(schedule.researchTime),
    cutoff: timeToMinutes(schedule.editorialCutoffTime),
    render: timeToMinutes(schedule.renderStartTime),
    ready: timeToMinutes(schedule.readyDeadlineTime),
    alert: timeToMinutes(schedule.criticalAlertTime),
    publish: timeToMinutes(schedule.publishTime),
    summary: timeToMinutes(schedule.dailySummaryTime),
  };

  if (m.research >= m.cutoff) {
    errors.push(
      `Investigación automática (${schedule.researchTime}) debe ser anterior a Corte editorial (${schedule.editorialCutoffTime}).`,
    );
  }
  if (m.cutoff > m.render) {
    errors.push(
      `Corte editorial (${schedule.editorialCutoffTime}) debe ser anterior o igual a Inicio de renderizado (${schedule.renderStartTime}).`,
    );
  }
  if (m.render >= m.ready) {
    errors.push(
      `Inicio de renderizado (${schedule.renderStartTime}) debe ser anterior a Límite maestro listo para revisión (${schedule.readyDeadlineTime}).`,
    );
  }
  if (m.ready >= m.alert) {
    errors.push(
      `Límite maestro listo para revisión (${schedule.readyDeadlineTime}) debe ser anterior a Alerta crítica de retraso (${schedule.criticalAlertTime}).`,
    );
  }
  if (m.alert >= m.publish) {
    errors.push(
      `Alerta crítica de retraso (${schedule.criticalAlertTime}) debe ser anterior a Publicación programada (${schedule.publishTime}).`,
    );
  }
  if (m.publish >= m.summary) {
    errors.push(
      `Publicación programada (${schedule.publishTime}) debe ser anterior a Resumen diario operativo (${schedule.dailySummaryTime}).`,
    );
  }

  return { valid: errors.length === 0, errors };
}

export async function fetchOperationalScheduleRecord(
  supabase: SupabaseClient,
): Promise<OperationalScheduleRecord> {
  try {
    const { data, error } = await supabase
      .from("operational_schedule")
      .select(
        "timezone, investigacion_automatica, corte_editorial, inicio_renderizado, limite_maestro_revision, alerta_critica_retraso, publicacion_programada, resumen_diario_operativo, updated_at, updated_by",
      )
      .eq("id", "default")
      .maybeSingle();

    if (error || !data) {
      return {
        schedule: { ...DEFAULT_OPERATIONAL_SCHEDULE },
        timezone: SCHEDULE_TIMEZONE,
        updatedAt: null,
        updatedBy: null,
        source: "fallback",
      };
    }

    const row = data as OperationalScheduleDbRow;
    return {
      schedule: mapDbRowToSchedule(row),
      timezone: row.timezone || SCHEDULE_TIMEZONE,
      updatedAt: row.updated_at ?? null,
      updatedBy: row.updated_by ?? null,
      source: "database",
    };
  } catch {
    return {
      schedule: { ...DEFAULT_OPERATIONAL_SCHEDULE },
      timezone: SCHEDULE_TIMEZONE,
      updatedAt: null,
      updatedBy: null,
      source: "fallback",
    };
  }
}

export async function fetchOperationalSchedule(
  supabase: SupabaseClient,
): Promise<OperationalScheduleConfig> {
  const record = await fetchOperationalScheduleRecord(supabase);
  return record.schedule;
}
