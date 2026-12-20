import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { createRequestLogger } from "../observability/logger.js";
import { assertValidR2Key } from "../storage/r2.js";

async function main() {
  const log = createRequestLogger();
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_CONFIG_MISSING");

  let invalidPrefixBlocked = false;
  try {
    assertValidR2Key("otros/archivo.mp4");
  } catch {
    invalidPrefixBlocked = true;
  }
  if (!invalidPrefixBlocked) {
    throw new Error("TEST FAILED: R2 no bloqueó prefijo inválido");
  }

  const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const testDate = "2099-12-31";

  await db.from("episodes").delete().eq("episode_date", testDate);

  const { data: ep, error: insertErr } = await db
    .from("episodes")
    .insert({ episode_date: testDate, title: "Test Trigger Guard" })
    .select("id")
    .single();

  if (insertErr || !ep) {
    throw new Error(`TEST FAILED: no se pudo crear episodio temporal: ${insertErr?.message}`);
  }

  try {
    const fakeHash = "a".repeat(64);
    const { error: pubErr } = await db.from("distribution_jobs").insert({
      episode_id: ep.id,
      channel: "web",
      artifact_sha256: fakeHash,
    });

    if (!pubErr || !pubErr.message.includes("PUBLICATION_BLOCKED")) {
      throw new Error(`TEST FAILED: el trigger no bloqueó publicación sin firma (${pubErr?.message ?? "sin error"})`);
    }

    log.info("trigger_sql_verified", { episodeId: ep.id, blockedReason: pubErr.message });
    console.log("TEST PASSED: trigger SQL bloqueó publicación sin aprobación ni firma SHA-256");
  } finally {
    await db.from("episodes").delete().eq("id", ep.id);
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
