import "dotenv/config";
import { execFile } from "node:child_process";
import { existsSync, unlinkSync } from "node:fs";
import { promisify } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { createChannelPackages } from "../distribution/channel-packager.js";
import { createRequestLogger } from "../observability/logger.js";
import { createVerticalDraft, isPastEditorialCutoff } from "../pipeline/vertical.js";
import { validateRenderedEpisode } from "../qa/episode-qa.js";
import { renderEpisode } from "../render/episode-renderer.js";

const execFileAsync = promisify(execFile);

async function main() {
  const log = createRequestLogger();
  const tempAudio = "pilot-720p-audio.wav";
  const tempVideo = "pilot-720p-master.mp4";
  const tempSilentAudio = "pilot-720p-silent.wav";
  const tempSilentVideo = "pilot-720p-silent.mp4";

  try {
    const draft = await createVerticalDraft([
      {
        sourceUrl: "https://edomex.gob.mx",
        headline: "Modernizacion vial en San Mateo Atenco y Valle de Toluca",
        summary: "Se concluyeron obras de drenaje y movilidad en el corredor Toluca - San Mateo Atenco.",
        publishedAt: "2026-12-20T03:00:00-06:00",
      },
    ]);

    if (draft.news[0]?.evaluation.region !== "local_edomex") {
      throw new Error("PIL-01 FAILED: local_edomex classification failed");
    }

    await execFileAsync("ffmpeg", [
      "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=4",
      "-ar", "48000", "-ac", "2", tempAudio,
    ]);

    const renderRes = await renderEpisode({
      audioPath: tempAudio,
      outputPath: tempVideo,
      durationSeconds: 4,
      headline: draft.news[0].headline,
      characterLabel: "ANCHOR_01",
      isMourning: draft.hasMourning,
    });

    if (!/^[0-9a-f]{64}$/.test(renderRes.artifactSha256)) {
      throw new Error("PIL-01 FAILED: invalid master SHA-256");
    }

    await execFileAsync("ffmpeg", [
      "-y", "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
      "-t", "4", tempSilentAudio,
    ]);
    await renderEpisode({
      audioPath: tempSilentAudio,
      outputPath: tempSilentVideo,
      durationSeconds: 4,
    });
    const qaBad = await validateRenderedEpisode(tempSilentVideo);
    if (qaBad.passed || !qaBad.blockingFailures.includes("silence_over_3_seconds")) {
      throw new Error("PIL-03 FAILED: QA did not block >3s silence");
    }

    if (!isPastEditorialCutoff(new Date("2026-12-20T10:30:00.000Z"))) {
      throw new Error("PIL-04 FAILED: cutoff 04:30 CST not enforced");
    }

    const packages = createChannelPackages({
      episodeDate: "2026-12-20",
      title: draft.news[0].headline,
      summary: draft.news[0].summary ?? "",
      artifactSha256: renderRes.artifactSha256,
      durationSeconds: 900,
      isMourning: draft.hasMourning,
    });
    if (packages.length !== 5) {
      throw new Error("PIL-05 FAILED: expected 5 channel packages");
    }

    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw Error("PIL-02 OMITIDA: falta configuración Supabase");
    {
      const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
      const { error: pubErr } = await db.rpc("queue_distribution", {
        p_episode_id: "00000000-0000-0000-0000-000000000099",
        p_channel: "web",
        p_artifact_sha256: renderRes.artifactSha256,
        p_idempotency_key: `pilot-block-check-${Date.now()}`,
      });
      if (pubErr?.code !== "PT409" || pubErr.message !== "PUBLISH_BLOCKED") {
        throw new Error("PIL-02 FAILED: SQL trigger allowed unsigned distribution");
      }
    }

    log.info("pilot_720p_smoke_test", {
      sha256: renderRes.artifactSha256,
      channels: packages.map((p) => p.channel),
    });
    console.log("Prueba sintética 720p completada. Certificación operativa pendiente.");
  } finally {
    for (const file of [tempAudio, tempVideo, tempSilentAudio, tempSilentVideo]) {
      if (existsSync(file)) unlinkSync(file);
    }
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
