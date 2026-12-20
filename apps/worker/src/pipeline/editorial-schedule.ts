import type { SupabaseClient } from "@supabase/supabase-js";

export function getMexicoCityTimeParts(date: Date = new Date()): {
  dateStr: string;
  hour: number;
  minute: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";

  return {
    dateStr: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

export function isPastEditorialCutoff(date: Date = new Date()): boolean {
  const { hour, minute } = getMexicoCityTimeParts(date);
  return hour > 4 || (hour === 4 && minute >= 30);
}

export async function enforceEditorialCutoff(
  db: Pick<SupabaseClient, "from">,
  episodeDate: string,
  now: Date = new Date(),
): Promise<{ held: boolean; reason?: string }> {
  if (!isPastEditorialCutoff(now)) {
    return { held: false };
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
    return { held: false };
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
      reason: "EDITORIAL_CUTOFF_0430: no script ready before 04:30 America/Mexico_City",
    };
  }

  return { held: false };
}
