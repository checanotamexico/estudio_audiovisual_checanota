import {productionCast} from "./cast.js";
import { loadProviderRuntimeConfig, assertProviderEnabled } from "./runtime-config.js";
import type { EpisodeScript } from "./script.js";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { synthesizeSpeech } from "../audio/elevenlabs.js";
import { produceEpisode720p } from "../render/episode-producer.js";
import { createR2ObjectStore } from "../storage/r2.js";
import { getMexicoCityTimeParts, isPastScheduleTime } from "./editorial-schedule.js";

export async function scheduledRender(db: SupabaseClient, date: string, time: string, now: Date) {
  if (date !== getMexicoCityTimeParts(now).dateStr || !isPastScheduleTime(time, now))
    return "pending_window";
  const {data: ep, error} = await db.from("episodes").select("id,status,panel_version")
    .eq("episode_date",date).maybeSingle();
  if (error) throw new Error(error.message);
  if (ep?.status !== "scripted") return "not_ready_or_started";
  const {data: script, error: scriptError} = await db.from("episode_scripts")
    .select("content,version,metadata").eq("episode_id",ep.id).eq("is_current",true).single();
  if (scriptError) throw new Error(scriptError.message);
  const {data: active,error: queryError} = await db.from("render_jobs").select("id")
    .eq("episode_id",ep.id).eq("panel_version",ep.panel_version)
    .in("status",["queued","processing","succeeded"]).limit(1);
  if (queryError) throw new Error(queryError.message);
  if (active.length) return "already_started";
  for (const key of ["R2_ENDPOINT","R2_BUCKET_NAME","R2_ACCESS_KEY_ID","R2_SECRET_ACCESS_KEY"])
    if (!process.env[key]) throw new Error("RENDER_CONFIG_MISSING: "+key);
  if(!script.metadata?.castVersions) throw Error("CAST_VERSION_MISSING: regenerar guion");
  const approvedStudioAssets=await productionCast(db,script.metadata.castVersions,join(process.cwd(),"dist","cast",ep.id));
  const provider = await loadProviderRuntimeConfig(db, "elevenlabs");
  assertProviderEnabled(provider);
  const apiKey = provider.customSecret || process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error("RENDER_CONFIG_MISSING: ELEVENLABS_API_KEY");
  const subscription = await fetch("https://api.elevenlabs.io/v1/user/subscription", {
    headers: { "xi-api-key": apiKey }, signal: AbortSignal.timeout(15000),
  });
  if (!subscription.ok) throw new Error("ELEVENLABS_QUOTA_CHECK_FAILED: " + subscription.status);
  const {character_limit, character_count} = await subscription.json() as {
    character_limit: number; character_count: number;
  };
  // Estimate at one credit per character for the current multilingual v2 catalog.
  const needed = (script.content as EpisodeScript).segments.flatMap(s => s.dialogue)
    .reduce((total,line) => total + line.text.trim().length, 0);
  const available = character_limit - character_count;
  if (!Number.isFinite(available) || available < needed)
    throw new Error("ELEVENLABS_QUOTA_INSUFFICIENT: " + available + " / " + needed);
  const result = await produceEpisode720p({
    db, episodeDate: date, episodeId: ep.id, script: script.content, scriptVersion: script.version,
    store: createR2ObjectStore(), workDir: join(process.cwd(),"dist","scheduled",date,ep.panel_version),
    idempotencyKey: "scheduled:720p:"+ep.id+":"+ep.panel_version+":v"+script.version,
    scheduledPanel: ep.panel_version,
    approvedStudioAssets,
    audioGenerator: (text,voiceId,modelId) => synthesizeSpeech({text,voiceId,modelId,db,episodeId:ep.id}),
  });
  if (!result.ok) throw new Error(result.failureReason ?? "RENDER_FAILED");
  return "executed";
}
