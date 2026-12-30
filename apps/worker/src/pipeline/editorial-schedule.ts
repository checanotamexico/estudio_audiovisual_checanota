import type { SupabaseClient } from "@supabase/supabase-js";

export const OPERATIONAL_TIMEZONE_CST = "America/Mexico_City";

export interface OperationalScheduleCST {
  timezone: string;
  investigacion_automatica: string;
  corte_editorial: string;
  inicio_renderizado: string;
  limite_maestro_revision: string;
  alerta_critica_retraso: string;
  publicacion_programada: string;
  resumen_diario_operativo: string;
}

export const DEFAULT_OPERATIONAL_SCHEDULE_CST: OperationalScheduleCST = {
  timezone: OPERATIONAL_TIMEZONE_CST,
  investigacion_automatica: "03:00",
  corte_editorial: "04:30",
  inicio_renderizado: "05:00",
  limite_maestro_revision: "06:30",
  alerta_critica_retraso: "06:45",
  publicacion_programada: "08:00",
  resumen_diario_operativo: "20:00",
};

const HHMM_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;

function normalizeScheduleTime(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const match = HHMM_PATTERN.exec(raw.trim());
  if (!match) return fallback;
  return `${match[1]}:${match[2]}`;
}

export function parseTimeToMinutes(
  hhmm: string,
  fallbackHHMM: string = "00:00",
): { hour: number; minute: number; totalMinutes: number } {
  const normalized = normalizeScheduleTime(hhmm, fallbackHHMM);
  const [hStr, mStr] = normalized.split(":");
  const hour = Number(hStr);
  const minute = Number(mStr);
  return {
    hour,
    minute,
    totalMinutes: hour * 60 + minute,
  };
}

export function getMexicoCityTimeParts(date: Date = new Date()): {
  dateStr: string;
  hour: number;
  minute: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: OPERATIONAL_TIMEZONE_CST,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "00";

  return {
    dateStr: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

export async function loadOperationalSchedule(
  db?: Pick<SupabaseClient, "from"> | null,
): Promise<{
  schedule: OperationalScheduleCST;
  source: "database" | "fallback";
  error?: string;
}> {
  if (!db) {
    return {
      schedule: { ...DEFAULT_OPERATIONAL_SCHEDULE_CST },
      source: "fallback",
    };
  }

  try {
    const { data, error } = await db
      .from("operational_schedule")
      .select(
        "timezone, investigacion_automatica, corte_editorial, inicio_renderizado, limite_maestro_revision, alerta_critica_retraso, publicacion_programada, resumen_diario_operativo",
      )
      .eq("id", "default")
      .maybeSingle();

    if (error || !data) {
      return {
        schedule: { ...DEFAULT_OPERATIONAL_SCHEDULE_CST },
        source: "fallback",
        error: error?.message,
      };
    }

    const row = data as Partial<OperationalScheduleCST>;
    return {
      schedule: {
        timezone: row.timezone || OPERATIONAL_TIMEZONE_CST,
        investigacion_automatica: normalizeScheduleTime(
          row.investigacion_automatica,
          DEFAULT_OPERATIONAL_SCHEDULE_CST.investigacion_automatica,
        ),
        corte_editorial: normalizeScheduleTime(
          row.corte_editorial,
          DEFAULT_OPERATIONAL_SCHEDULE_CST.corte_editorial,
        ),
        inicio_renderizado: normalizeScheduleTime(
          row.inicio_renderizado,
          DEFAULT_OPERATIONAL_SCHEDULE_CST.inicio_renderizado,
        ),
        limite_maestro_revision: normalizeScheduleTime(
          row.limite_maestro_revision,
          DEFAULT_OPERATIONAL_SCHEDULE_CST.limite_maestro_revision,
        ),
        alerta_critica_retraso: normalizeScheduleTime(
          row.alerta_critica_retraso,
          DEFAULT_OPERATIONAL_SCHEDULE_CST.alerta_critica_retraso,
        ),
        publicacion_programada: normalizeScheduleTime(
          row.publicacion_programada,
          DEFAULT_OPERATIONAL_SCHEDULE_CST.publicacion_programada,
        ),
        resumen_diario_operativo: normalizeScheduleTime(
          row.resumen_diario_operativo,
          DEFAULT_OPERATIONAL_SCHEDULE_CST.resumen_diario_operativo,
        ),
      },
      source: "database",
    };
  } catch (err: unknown) {
    return {
      schedule: { ...DEFAULT_OPERATIONAL_SCHEDULE_CST },
      source: "fallback",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function isPastScheduleTime(
  targetHHMM: string,
  date: Date = new Date(),
): boolean {
  const { hour, minute } = getMexicoCityTimeParts(date);
  const currentMinutes = hour * 60 + minute;
  const target = parseTimeToMinutes(targetHHMM);
  return currentMinutes >= target.totalMinutes;
}

export function isWithinScheduleWindow(
  targetHHMM: string,
  date: Date = new Date(),
  windowMinutes: number = 60,
): boolean {
  const { hour, minute } = getMexicoCityTimeParts(date);
  const currentMinutes = hour * 60 + minute;
  const target = parseTimeToMinutes(targetHHMM);
  return (
    currentMinutes >= target.totalMinutes &&
    currentMinutes < target.totalMinutes + Math.max(1, windowMinutes)
  );
}

export function isPastEditorialCutoff(
  date: Date = new Date(),
  cutoffHHMM: string = DEFAULT_OPERATIONAL_SCHEDULE_CST.corte_editorial,
): boolean {
  return isPastScheduleTime(cutoffHHMM, date);
}

export async function enforceEditorialCutoff(
  db: Pick<SupabaseClient, "from">,
  episodeDate: string,
  now: Date = new Date(),
): Promise<{ held: boolean; reason?: string; cutoffTime?: string }> {
  const { schedule } = await loadOperationalSchedule(db);
  const cutoffTime = schedule.corte_editorial;

  if (!isPastEditorialCutoff(now, cutoffTime)) {
    return { held: false, cutoffTime };
  }

  const { data: episode, error } = await db
    .from("episodes")
    .select("id, status")
    .eq("episode_date", episodeDate)
    .maybeSingle();

  if (error) {
    throw new Error(`EDITORIAL_CUTOFF_CHECK_FAILED: ${error.message}`);
  }

  if (!episode) {
    return { held: false, cutoffTime };
  }

  if (episode.status === "draft" || episode.status === "researching") {
    const { error: updateErr } = await db
      .from("episodes")
      .update({ status: "held", updated_at: new Date().toISOString() })
      .eq("id", episode.id);

    if (updateErr) {
      throw new Error(`EDITORIAL_CUTOFF_HOLD_FAILED: ${updateErr.message}`);
    }

    return {
      held: true,
      cutoffTime,
      reason: `EDITORIAL_CUTOFF_${cutoffTime.replace(":", "")}: no script ready before ${cutoffTime} ${schedule.timezone}`,
    };
  }

  return { held: false, cutoffTime };
}
