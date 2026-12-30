import { scheduledRender } from "../pipeline/scheduled-render.js";
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import {
  sendDailyResendReport,
  sendGuardAlertWhatsApp,
} from "../distribution/notifications.js";
import { runCutoffTask, runResearchTask } from "../pipeline/editorial-cycle.js";
import {
  getMexicoCityTimeParts,
  isPastScheduleTime,
  parseTimeToMinutes,
  loadOperationalSchedule,
} from "../pipeline/editorial-schedule.js";
import { fetchProposalsFromFeeds } from "../pipeline/sources.js";

function getArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx === -1 ? undefined : args[idx + 1];
}

async function main() {
  const args = process.argv.slice(2);
  const nowArg = getArg(args, "--now");
  const now = nowArg ? new Date(nowArg) : new Date();
  if (Number.isNaN(now.getTime())) {
    throw new Error(`SCHEDULE_TICK_INVALID_NOW: ${nowArg}`);
  }

  const cdmx = getMexicoCityTimeParts(now);
  const episodeDate = getArg(args, "--date") ?? cdmx.dateStr;
  const currentHHMM = `${String(cdmx.hour).padStart(2, "0")}:${String(cdmx.minute).padStart(2, "0")}`;

  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error(
      "SCHEDULE_TICK_CONFIG_MISSING: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required",
    );
  }

  const db = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { schedule, source: scheduleSource } = await loadOperationalSchedule(db);

  if (args.includes("--render-only")) {
    if (scheduleSource !== "database") throw new Error("RENDER_SCHEDULE_UNAVAILABLE");
    const status = await scheduledRender(db, episodeDate, schedule.inicio_renderizado, now);
    console.log(JSON.stringify({ phase: "render", episodeDate, status }));
    return;
  }

  const [jobsRes, epRes, costKeysRes] = await Promise.all([
    db
      .from("job_runs")
      .select("idempotency_key, status")
      .in("idempotency_key", [
        `editorial:research:${episodeDate}`,
        `editorial:cutoff:${episodeDate}`,
      ]),
    db
      .from("episodes")
      .select("id, status")
      .eq("episode_date", episodeDate)
      .maybeSingle(),
    db
      .from("cost_ledger")
      .select("idempotency_key")
      .in("idempotency_key", [
        `notify:wa-0645:${episodeDate}`,
        `notify:resend-2000:${episodeDate}`,
      ]),
  ]);

  const succeededJobs = new Set(
    ((jobsRes.data ?? []) as Array<{ idempotency_key: string; status: string }>)
      .filter((r) => r.status === "succeeded")
      .map((r) => r.idempotency_key),
  );
  const sentNotifications = new Set(
    ((costKeysRes.data ?? []) as Array<{ idempotency_key: string }>).map(
      (r) => r.idempotency_key,
    ),
  );

  let episode = (epRes.data as { id: string; status: string } | null) ?? null;
  const actions: Array<{ phase: string; status: string; detail?: unknown }> = [];

  // 1. Investigación automática (investigacion_automatica)
  if (
    isPastScheduleTime(schedule.investigacion_automatica, now) &&
    !succeededJobs.has(`editorial:research:${episodeDate}`)
  ) {
    const feedUrls = (process.env.EDITORIAL_FEED_URLS ?? "")
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);

    if (feedUrls.length === 0) {
      actions.push({
        phase: "research",
        status: "skipped_missing_feeds",
        detail: "EDITORIAL_FEED_URLS no está configurado.",
      });
    } else {
      const proposals = [];
      const feedErrors: Array<{ url: string; error: string }> = [];
      for (const feedUrl of feedUrls) {
        try {
          const items = await fetchProposalsFromFeeds([feedUrl], { now });
          proposals.push(...items);
        } catch (feedErr: unknown) {
          feedErrors.push({
            url: feedUrl,
            error: feedErr instanceof Error ? feedErr.message : String(feedErr),
          });
        }
      }

      if (proposals.length === 0) {
        throw new Error(
          `EDITORIAL_ALL_FEEDS_EMPTY_OR_FAILED: ${JSON.stringify(feedErrors)}`,
        );
      }

      const res = await runResearchTask(db, {
        proposals,
        episodeDate,
        now,
        geminiModel: process.env.GEMINI_MODEL,
      });
      episode = { id: res.episodeId, status: "scripted" };
      actions.push({
        phase: "research",
        status: res.idempotentReplay ? "replayed" : "executed",
        detail: {
          episodeId: res.episodeId,
          verifiedCount: res.verifiedCount,
          scriptVersion: res.scriptVersion,
          feedErrors,
        },
      });
    }
  } else {
    actions.push({
      phase: "research",
      status: succeededJobs.has(`editorial:research:${episodeDate}`)
        ? "already_done"
        : "pending_window",
      detail: { scheduled: schedule.investigacion_automatica },
    });
  }

  // 2. Corte editorial (corte_editorial)
  if (
    episode &&
    isPastScheduleTime(schedule.corte_editorial, now) &&
    !succeededJobs.has(`editorial:cutoff:${episodeDate}`)
  ) {
    const res = await runCutoffTask(db, { episodeDate, now });
    episode = { id: res.episodeId, status: res.status };
    actions.push({
      phase: "cutoff",
      status: res.idempotentReplay ? "replayed" : "executed",
      detail: { outcome: res.outcome, editorialHold: res.editorialHold },
    });
  } else {
    actions.push({
      phase: "cutoff",
      status: succeededJobs.has(`editorial:cutoff:${episodeDate}`)
        ? "already_done"
        : "pending_window",
      detail: { scheduled: schedule.corte_editorial },
    });
  }

  // 3. Alerta crítica de retraso (alerta_critica_retraso)
  if (
    episode &&
    isPastScheduleTime(schedule.alerta_critica_retraso, now) &&
    !sentNotifications.has(`notify:wa-0645:${episodeDate}`) &&
    episode.status !== "approved" &&
    episode.status !== "published"
  ) {
    const res = await sendGuardAlertWhatsApp({
      episodeDate,
      episodeId: episode.id,
      status: episode.status,
      panelUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
      now,
      db,
    });
    actions.push({
      phase: "critical_alert",
      status: res.delivered ? "executed" : "skipped_or_failed",
      detail: { scheduled: schedule.alerta_critica_retraso, delivered: res.delivered },
    });
  } else {
    actions.push({
      phase: "critical_alert",
      status: sentNotifications.has(`notify:wa-0645:${episodeDate}`)
        ? "already_done"
        : "pending_window",
      detail: { scheduled: schedule.alerta_critica_retraso },
    });
  }

  // 4. Resumen diario operativo (resumen_diario_operativo)
  if (
    episode &&
    isPastScheduleTime(schedule.resumen_diario_operativo, now) &&
    !sentNotifications.has(`notify:resend-2000:${episodeDate}`)
  ) {
    const [distRes, costRes] = await Promise.all([
      db
        .from("distribution_jobs")
        .select("channel")
        .eq("episode_id", episode.id)
        .eq("status", "published"),
      db
        .from("cost_ledger")
        .select("estimated_cost")
        .eq("episode_id", episode.id),
    ]);
    const publishedChannels = (
      (distRes.data ?? []) as Array<{ channel: string }>
    ).map((r) => r.channel);
    const totalCostUsd = (
      (costRes.data ?? []) as Array<{ estimated_cost: number }>
    ).reduce((sum, r) => sum + Number(r.estimated_cost ?? 0), 0);

    const res = await sendDailyResendReport({
      episodeDate,
      episodeId: episode.id,
      status: episode.status,
      publishedChannels,
      totalCostUsd,
      now,
      db,
    });
    actions.push({
      phase: "daily_summary",
      status: res.delivered ? "executed" : "skipped_or_failed",
      detail: {
        scheduled: schedule.resumen_diario_operativo,
        delivered: res.delivered,
        error: res.error,
      },
    });
  } else {
    actions.push({
      phase: "daily_summary",
      status: sentNotifications.has(`notify:resend-2000:${episodeDate}`)
        ? "already_done"
        : "pending_window",
      detail: { scheduled: schedule.resumen_diario_operativo },
    });
  }

  if (scheduleSource !== "database") throw new Error("RENDER_SCHEDULE_UNAVAILABLE");
  // Keep the preceding runner warm, then refresh the calendar before claiming work.
  if (args.includes("--wait-render") && !nowArg && episodeDate === cdmx.dateStr) {
    const delay = (parseTimeToMinutes(schedule.inicio_renderizado).totalMinutes -
      cdmx.hour * 60 - cdmx.minute) * 60000 - now.getSeconds()*1000 - now.getMilliseconds();
    if (delay > 0 && delay <= 15 * 60000 && process.env.R2_ENDPOINT)
      await new Promise(resolve => setTimeout(resolve, delay));
  }
  const refreshed = await loadOperationalSchedule(db);
  if (refreshed.source !== "database") throw new Error("RENDER_SCHEDULE_UNAVAILABLE");
  const renderTime = refreshed.schedule.inicio_renderizado;
  const status = args.includes("--wait-render") && !process.env.R2_ENDPOINT
    ? "missing_remote_storage_config"
    : await scheduledRender(db, episodeDate, renderTime, nowArg ? now : new Date());
  actions.push({ phase: "render", status, detail: { scheduled: renderTime } });

  console.log(
    JSON.stringify(
      {
        ok: true,
        episodeDate,
        currentCdmx: currentHHMM,
        timezone: schedule.timezone,
        scheduleSource,
        schedule,
        actions,
      },
      null,
      2,
    ),
  );
}

main().catch((err: unknown) => {
  console.error(
    JSON.stringify({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    }),
  );
  process.exitCode = 1;
});
