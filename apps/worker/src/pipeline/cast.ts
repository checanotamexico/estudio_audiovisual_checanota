import type { SupabaseClient } from "@supabase/supabase-js";
import { CHARACTER_KEYS, getVoiceForCharacter } from "../audio/voices.js";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { readMaster } from "../storage/r2.js";
import type { ApprovedStudioAsset } from "../render/episode-producer.js";
type Asset = { kind: string; sha: string; key: string };
type Entry = {
  cat: string;
  revision: number;
  payload: {
    key: string;
    name: string;
    role: string;
    bio: string;
    direction: string;
    voice: string;
    assets: Asset[];
  };
};
export async function loadCast(
  db: SupabaseClient,
  versions?: Record<string, number>,
) {
  if (!versions) {
    const { data, error } = await db
      .from("cast_directory")
      .select("cat,live_revision,live_payload")
      .eq("archived", false)
      .not("live_revision", "is", null);
    if (error || !data) throw Error("CAST_DIRECTORY_UNAVAILABLE");
    const active: Entry[] = data.map((d) => ({
      cat: d.cat,
      revision: d.live_revision,
      payload: d.live_payload,
    }));
    for (const key of CHARACTER_KEYS)
      if (!active.some((r) => r.payload.key === key))
        throw Error("CAST_REQUIRED_MEMBER_INACTIVE " + key);
    return active.sort((a, b) =>
      a.cat.localeCompare(b.cat, "en", { numeric: true }),
    );
  }
  const rows = await Promise.all(
    Object.entries(versions).map(async ([cat, v]) => {
      if (!Number.isInteger(v)) throw Error("CAST_VERSION_MISSING " + cat);
      const { data, error } = await db
        .from("cast_revisions")
        .select("cat,revision,payload")
        .eq("cat", cat)
        .eq("revision", v)
        .eq("archived", false)
        .eq("approved", true)
        .single();
      if (error || !data) throw Error("CAST_NOT_APPROVED " + cat);
      return data as Entry;
    }),
  );
  if (!CHARACTER_KEYS.every((k) => rows.some((r) => r.payload.key === k)))
    throw Error("CAST_KEY_MISMATCH");
  return rows;
}
export function castForScript(rows: Entry[]) {
  return rows.map(({ cat, revision, payload: p }) => ({
    cat,
    revision,
    character: p.key,
    name: p.name,
    role: p.role,
    biography: p.bio.slice(0, 1800),
    direction: p.direction,
  }));
}
export function productionPlan(rows: Entry[]) {
  const plan = new Map<string, Asset>();
  for (const key of CHARACTER_KEYS) {
    const row = rows.find((r) => r.payload.key === key);
    const loop = row?.payload.assets.find((a) => a.kind === "loop");
    if (!loop) throw Error("CAST_LOOP_MISSING " + key);
    plan.set(key, loop);
  }
  for (let i = 1; i <= 5; i++) {
    const scene = rows
      .find((r) => r.cat === "CAT-01")
      ?.payload.assets.find((a) => a.kind === "scene" + i);
    if (!scene) throw Error("CAST_SCENE_MISSING " + i);
    plan.set(String(i), scene);
  }
  return plan;
}
export async function productionCast(
  db: SupabaseClient,
  versions: Record<string, number>,
  dir: string,
) {
  const rows = await loadCast(db, versions),
    plan = productionPlan(rows);
  for (const key of CHARACTER_KEYS) {
    const p = rows.find((r) => r.payload.key === key)!.payload;
    if ((await getVoiceForCharacter(key, db)).voice_id !== p.voice)
      throw Error("CAST_VOICE_MISMATCH " + key);
  }
  const characterLoops: Record<string, ApprovedStudioAsset> = {},
    scenarios: Record<number, ApprovedStudioAsset> = {};
  await mkdir(dir, { recursive: true });
  for (const [key, a] of plan) {
    const bytes = await readMaster(a.key);
    if (createHash("sha256").update(bytes).digest("hex") !== a.sha)
      throw Error("CAST_INTEGRITY " + key);
    const path = join(dir, a.sha + (a.kind === "loop" ? ".mp4" : ".png"));
    await writeFile(path, bytes);
    const asset: ApprovedStudioAsset = {
      path,
      sha256: a.sha,
      homologated: true,
      version: a.sha,
    };
    if (a.kind === "loop") characterLoops[key] = asset;
    else scenarios[Number(key)] = asset;
  }
  return { characterLoops, scenarios };
}
