import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import {
  sendDailyResendReport,
  sendGuardAlertWhatsApp,
} from "../distribution/notifications.js";
import { getMexicoCityTimeParts } from "../pipeline/editorial-schedule.js";

function getArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx === -1 ? undefined : args[idx + 1];
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const nowArg = getArg(rest, "--now");
  const now = nowArg ? new Date(nowArg) : new Date();
  const episodeDate = getArg(rest, "--date") ?? getMexicoCityTimeParts(now).dateStr;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("NOTIFY_CLI_CONFIG_MISSING: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required");
  }
  const db = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: ep, error: epErr } = await db
    .from("episodes")
    .select("id, status")
    .eq("episode_date", episodeDate)
    .single();
  if (epErr || !ep) {
    throw new Error(`NOTIFY_EPISODE_NOT_FOUND: ${epErr?.message ?? episodeDate}`);
  }
  const episode = ep as { id: string; status: string };

  if (command === "whatsapp-0645") {
    const res = await sendGuardAlertWhatsApp({
      episodeDate,
      episodeId: episode.id,
      status: episode.status,
      panelUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
      now,
      db,
    });
    console.log(JSON.stringify({ ok: res.delivered, ...res }, null, 2));
    if (!res.delivered) process.exitCode = 1;
    return;
  }

  if (command === "resend-2000") {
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
    const publishedChannels = ((distRes.data ?? []) as Array<{ channel: string }>).map(
      (r) => r.channel,
    );
    const totalCostUsd = ((costRes.data ?? []) as Array<{ estimated_cost: number }>).reduce(
      (sum, r) => sum + Number(r.estimated_cost ?? 0),
      0,
    );

    const res = await sendDailyResendReport({
      episodeDate,
      episodeId: episode.id,
      status: episode.status,
      publishedChannels,
      totalCostUsd,
      now,
      db,
    });
    console.log(JSON.stringify({ ok: res.delivered, ...res }, null, 2));
    if (!res.delivered) process.exitCode = 1;
    return;
  }

  throw new Error(`NOTIFY_CLI_UNKNOWN_COMMAND: "${command ?? ""}"`);
}

main().catch((err: unknown) => {
  console.error(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
  process.exitCode = 1;
});
