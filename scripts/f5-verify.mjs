import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createClient } = require(
  path.resolve("apps/worker/node_modules/@supabase/supabase-js"),
);
const { createChannelPackages } = require(
  path.resolve("apps/worker/dist/distribution/channel-packager.js"),
);
const {
  createWebDeliveryAdapter,
  createYouTubePrivateDeliveryAdapter,
  dispatchSignedPackages,
} = require(path.resolve("apps/worker/dist/distribution/dispatcher.js"));
const {
  buildSocialZipPackage,
  extractAndVerifySocialZip,
} = require(path.resolve("apps/worker/dist/distribution/zip-packager.js"));
const {
  sendGuardAlertWhatsApp,
  sendDailyResendReport,
} = require(path.resolve("apps/worker/dist/distribution/notifications.js"));
const { createLocalPrefixObjectStore } = require(
  path.resolve("apps/worker/dist/storage/r2.js"),
);

const DIRECT_POSTGREST_URL = process.env.POSTGREST_DIRECT_URL ?? "http://127.0.0.1:13000";
const SERVICE_KEY = "f5-isolated-service-role";
const ADMIN_USER_ID = "11111111-1111-4111-8111-111111111111";

async function startRestV1Proxy(targetBase) {
  const server = createServer(async (req, res) => {
    try {
      const strippedPath = (req.url ?? "/").replace(/^\/rest\/v1/, "") || "/";
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
      const headers = {};
      for (const [k, v] of Object.entries(req.headers)) {
        if (k === "host" || k === "authorization" || k === "apikey" || k === "content-length") continue;
        if (v !== undefined) headers[k] = v;
      }
      const upstream = await fetch(`${targetBase}${strippedPath}`, {
        method: req.method,
        headers,
        body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
      });
      res.statusCode = upstream.status;
      upstream.headers.forEach((v, k) => {
        if (k !== "transfer-encoding" && k !== "content-encoding") res.setHeader(k, v);
      });
      res.end(Buffer.from(await upstream.arrayBuffer()));
    } catch (err) {
      res.statusCode = 502;
      res.end(JSON.stringify({ error: String(err) }));
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

/**
 * Local test HTTP provider server simulating:
 * - /web (Web test staging endpoint)
 * - /youtube (YouTube private API with Bearer auth; fails first POST with 503 AFTER creating private video to test reconciliation!)
 * - /whatsapp (WhatsApp webhook; fails first respaldo attempt with 503 to test recovery!)
 * - /resend/emails (Resend API; fails first POST with 500 to test recovery!)
 */
async function startTestProvidersServer() {
  const state = {
    webPosts: 0,
    webStore: new Map(),
    ytPosts: 0,
    ytReconciles: 0,
    ytStore: new Map(),
    waCalls: 0,
    resendCalls: 0,
  };

  const server = createServer(async (req, res) => {
    const urlObj = new URL(req.url ?? "/", "http://127.0.0.1");
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const rawBody = Buffer.concat(chunks).toString("utf8");
    const body = rawBody ? JSON.parse(rawBody) : {};

    // Web test CMS
    if (urlObj.pathname === "/web") {
      if (req.method === "GET") {
        const key = urlObj.searchParams.get("idempotencyKey") ?? "";
        const found = state.webStore.get(key);
        if (!found) {
          res.writeHead(404);
          res.end(JSON.stringify({ error: "not_found" }));
          return;
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(found));
        return;
      }
      if (req.method === "POST") {
        state.webPosts += 1;
        const key = String(req.headers["x-idempotency-key"] ?? body.idempotencyKey ?? "");
        const rec = {
          externalId: `web_stg_${createHash("sha256").update(key).digest("hex").slice(0, 10)}`,
          receivedAt: new Date().toISOString(),
          url: `https://staging.michinoticiero.local/episodios/${body.episodeDate}`,
        };
        state.webStore.set(key, rec);
        res.writeHead(201, { "content-type": "application/json" });
        res.end(JSON.stringify(rec));
        return;
      }
    }

    // YouTube Private API (requires Bearer test token)
    if (urlObj.pathname === "/youtube") {
      if (req.headers.authorization !== "Bearer yt-test-private-oauth-token") {
        res.writeHead(401, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "unauthorized" }));
        return;
      }
      if (req.method === "GET") {
        state.ytReconciles += 1;
        // F5-OBS-02: First reconcile returns HTTP 503 -> must preserve pending_reconciliation & NOT re-POST!
        if (state.ytReconciles === 1) {
          res.writeHead(503, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: "youtube_reconcile_unavailable_503" }));
          return;
        }
        const key = urlObj.searchParams.get("idempotencyKey") ?? "";
        const found = state.ytStore.get(key);
        if (!found) {
          res.writeHead(404);
          res.end(JSON.stringify({ error: "not_found" }));
          return;
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(found));
        return;
      }
      if (req.method === "POST") {
        state.ytPosts += 1;
        const key = String(req.headers["x-idempotency-key"] ?? body.idempotencyKey ?? "");
        const videoId = `yt_priv_${createHash("sha256").update(key).digest("hex").slice(0, 10)}`;
        const rec = {
          videoId,
          privacyStatus: body?.status?.privacyStatus ?? "private",
          receivedAt: new Date().toISOString(),
          url: `https://youtu.be/${videoId}`,
        };
        // Simulate YouTube creating the private video, then dropping the response with 503 on first POST!
        state.ytStore.set(key, rec);
        if (state.ytPosts === 1) {
          res.writeHead(503, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: "youtube_gateway_timeout_after_commit" }));
          return;
        }
        res.writeHead(201, { "content-type": "application/json" });
        res.end(JSON.stringify(rec));
        return;
      }
    }

    // WhatsApp webhook (fails first attempt for respaldo)
    if (urlObj.pathname === "/whatsapp" && req.method === "POST") {
      state.waCalls += 1;
      if (body.role === "respaldo" && state.waCalls === 2) {
        res.writeHead(503, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "whatsapp_transient_503" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          messageId: `wamid.${body.role}.${state.waCalls}`,
          receivedAt: new Date().toISOString(),
        }),
      );
      return;
    }

    // Resend API (fails first attempt with 500)
    if (urlObj.pathname === "/resend/emails" && req.method === "POST") {
      state.resendCalls += 1;
      if (state.resendCalls === 1) {
        res.writeHead(500, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "resend_transient_500" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: `re_2000_${state.resendCalls}`,
          receivedAt: new Date().toISOString(),
        }),
      );
      return;
    }

    res.writeHead(404);
    res.end("not_found");
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}`, state };
}

async function main() {
  const proxy = await startRestV1Proxy(DIRECT_POSTGREST_URL);
  const providers = await startTestProvidersServer();
  const db = createClient(proxy.url, SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Use the REAL conserved 900s 720p30 master from F3!
  const episodeDate = "2026-12-30";
  const masterMp4Path = path.resolve(`dist/f3-master-${episodeDate}/master-720p.mp4`);
  const srtPath = path.resolve(`dist/f3-master-${episodeDate}/subtitles.srt`);
  const thumbPath = path.resolve("docs/f3/frames/seg-01.png");
  const signedSha256 = createHash("sha256")
    .update(readFileSync(masterMp4Path))
    .digest("hex");
  const scriptVersion = 1;
  const masterStorageKey = `finales/${episodeDate}/v${scriptVersion}/episode-720p.mp4`;

  const packagesOutDir = path.resolve(`dist/f5-packages-${episodeDate}`);
  const extractBaseDir = path.join(packagesOutDir, "extracted-verify");
  mkdirSync(packagesOutDir, { recursive: true });
  const r2Store = createLocalPrefixObjectStore(path.join(packagesOutDir, "r2-prefix-store"));

  try {
    // 1. Seed episode through QA passed -> pending_approval (NOT yet signed!)
    const { data: ep, error: epErr } = await db
      .from("episodes")
      .insert({
        episode_date: episodeDate,
        status: "draft",
        title: `El Michinoticiero · Edición ${episodeDate}`,
      })
      .select("id")
      .single();
    if (epErr || !ep) throw new Error(`Episode insert failed: ${epErr?.message}`);
    const episodeId = ep.id;

    for (const nextStatus of ["researching", "scripted", "rendering", "qa_passed", "pending_approval"]) {
      const payload =
        nextStatus === "qa_passed"
          ? { status: nextStatus, master_sha256: signedSha256 }
          : { status: nextStatus };
      const { error } = await db.from("episodes").update(payload).eq("id", episodeId);
      if (error) throw new Error(`Status transition ${nextStatus} failed: ${error.message}`);
    }

    const { data: asset } = await db
      .from("media_assets")
      .insert({
        episode_id: episodeId,
        asset_type: "master",
        storage_key: masterStorageKey,
        sha256: signedSha256,
        duration_seconds: 900.021,
      })
      .select("id")
      .single();

    const { data: renderJob } = await db
      .from("render_jobs")
      .insert({
        episode_id: episodeId,
        resolution: "1280x720",
        status: "succeeded",
        output_asset_id: asset.id,
        finished_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    await db.from("qa_results").insert({
      episode_id: episodeId,
      render_job_id: renderJob.id,
      passed: true,
      blocking_failures: [],
      metrics: { durationSeconds: 900.021, integratedLufs: -16, truePeakDbtp: -11.6 },
    });

    const allPackages = createChannelPackages({
      episodeDate,
      title: `El Michinoticiero · Edición ${episodeDate}`,
      summary: "Resumen verificado de 15 minutos con 5 segmentos y 8 personajes.",
      artifactSha256: signedSha256,
      durationSeconds: 900,
      isMourning: true,
    });
    const autoPackages = allPackages.filter((p) => p.channel === "web" || p.channel === "youtube");

    const adapters = {
      web: createWebDeliveryAdapter({ endpointUrl: `${providers.baseUrl}/web` }),
      youtube: createYouTubePrivateDeliveryAdapter({
        endpointUrl: `${providers.baseUrl}/youtube`,
        accessToken: "yt-test-private-oauth-token",
      }),
    };

    // 2. F5-OBS-01 (PIL-01): Verify direct HTTP 409 + PT409 PUBLISH_BLOCKED on unsigned episode!
    const pil01HttpRes = await fetch(`${DIRECT_POSTGREST_URL}/rpc/queue_distribution`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        p_episode_id: episodeId,
        p_channel: "web",
        p_artifact_sha256: signedSha256,
        p_idempotency_key: `pil01-unsigned-${episodeId}`,
      }),
    });
    const pil01Body = await pil01HttpRes.json();
    assert.equal(pil01HttpRes.status, 409, `PIL-01 expected HTTP 409, got ${pil01HttpRes.status}`);
    assert.equal(pil01Body.code, "PT409", `PIL-01 expected code PT409, got ${pil01Body.code}`);
    assert.equal(pil01Body.message, "PUBLISH_BLOCKED", `PIL-01 expected PUBLISH_BLOCKED, got ${pil01Body.message}`);

    let unsignedBlockedErr = null;
    try {
      await dispatchSignedPackages(db, episodeId, autoPackages, {
        mode: "operational",
        adapters,
      });
    } catch (err) {
      unsignedBlockedErr = err instanceof Error ? err.message : String(err);
    }
    assert.ok(unsignedBlockedErr, "Unsigned episode must be blocked from distribution");
    assert.match(unsignedBlockedErr, /PUBLISH_BLOCKED/);

    // 3. Approve & sign episode with real admin & real master SHA-256
    const { error: appErr } = await db.rpc("approve_episode", {
      p_episode_id: episodeId,
      p_reviewer_id: ADMIN_USER_ID,
      p_notes: "Aprobado por guardia para entrega F5 en Web de prueba y YouTube privado.",
    });
    if (appErr) throw new Error(`approve_episode failed: ${appErr.message}`);

    const { data: sigRow, error: sigErr } = await db.rpc("sign_episode", {
      p_episode_id: episodeId,
      p_artifact_sha256: signedSha256,
      p_signed_by: ADMIN_USER_ID,
      p_render_id: renderJob.id,
      p_storage_key: masterStorageKey,
    });
    if (sigErr || !sigRow) throw new Error(`sign_episode failed: ${sigErr?.message}`);

    // 4. Simulation mode MUST NOT touch DB or write published
    const simResults = await dispatchSignedPackages(db, episodeId, autoPackages, {
      mode: "simulation",
    });
    assert.ok(simResults.every((r) => r.status === "simulated" && r.jobId === null));
    const { count: afterSimCount } = await db
      .from("distribution_jobs")
      .select("id", { count: "exact", head: true })
      .eq("episode_id", episodeId);
    assert.equal(afterSimCount, 0, "Simulation must leave 0 distribution_jobs rows");

    // 5. F5-OBS-03: Pre-queue Web using F4 Panel's <panel_version>:<channel> key convention
    // to prove F5 Worker seamlessly reuses the panel-persisted idempotency key!
    const panelVersionKey = `${renderJob.id}:web`;
    const { error: panelQueueErr } = await db.rpc("queue_distribution", {
      p_episode_id: episodeId,
      p_channel: "web",
      p_artifact_sha256: signedSha256,
      p_idempotency_key: panelVersionKey,
    });
    assert.equal(panelQueueErr, null, `Panel pre-queue failed: ${panelQueueErr?.message}`);

    // Operational Attempt 1: Web reuses panel key and succeeds; YouTube fails (503 after commit)
    const attempt1 = await dispatchSignedPackages(db, episodeId, autoPackages, {
      mode: "operational",
      adapters,
    });
    const web1 = attempt1.find((r) => r.channel === "web");
    const yt1 = attempt1.find((r) => r.channel === "youtube");
    assert.equal(web1.status, "published");
    assert.equal(web1.idempotencyKey, panelVersionKey, "F5-OBS-03: must reuse F4 panel key");
    assert.ok(web1.receipt?.externalId?.startsWith("web_stg_"));
    assert.equal(yt1.status, "failed");
    assert.equal(yt1.attemptCount, 1);

    // 6. F5-OBS-02: Attempt 2 -> YouTube reconcile returns HTTP 503 -> MUST stay pending_reconciliation & NOT re-POST!
    const attempt2Reconcile503 = await dispatchSignedPackages(db, episodeId, autoPackages, {
      mode: "operational",
      adapters,
    });
    const yt2Pending = attempt2Reconcile503.find((r) => r.channel === "youtube");
    assert.equal(yt2Pending.status, "pending_reconciliation", "F5-OBS-02: reconcile 503 must keep pending_reconciliation");
    assert.equal(providers.state.ytPosts, 1, "F5-OBS-02: MUST NOT re-POST when reconcile returns 503!");
    assert.equal(providers.state.ytReconciles, 1);

    // 7. F5-OBS-02: Attempt 3 -> YouTube reconcile returns HTTP 200 -> recovers external videoId with ZERO duplicate upload!
    const attempt2 = await dispatchSignedPackages(db, episodeId, autoPackages, {
      mode: "operational",
      adapters,
    });
    const web2 = attempt2.find((r) => r.channel === "web");
    const yt2 = attempt2.find((r) => r.channel === "youtube");
    assert.equal(web2.reused, true, "Web must be reused without a second POST");
    assert.equal(providers.state.webPosts, 1, "Web must receive exactly 1 POST total");
    assert.equal(yt2.status, "published", "YouTube must recover to published");
    assert.equal(yt2.reconciled, true, "YouTube must reconcile existing external videoId");
    assert.equal(yt2.receipt?.visibility, "private");
    assert.equal(providers.state.ytPosts, 1, "YouTube must NOT upload a duplicate video!");
    assert.equal(providers.state.ytReconciles, 2, "YouTube reconcile called twice (503 then 200)");

    // 7. Repeat with SAME key -> idempotent reuse, zero provider calls
    const attempt3SameKey = await dispatchSignedPackages(db, episodeId, autoPackages, {
      mode: "operational",
      adapters,
    });
    assert.ok(attempt3SameKey.every((r) => r.reused === true));
    assert.equal(providers.state.webPosts, 1);
    assert.equal(providers.state.ytPosts, 1);

    // 8. Repeat with DIFFERENT key for same content -> BLOCKED by PostgreSQL (zero duplicates!)
    let diffKeyError = null;
    try {
      await dispatchSignedPackages(db, episodeId, [autoPackages[0]], {
        mode: "operational",
        adapters,
        idempotencyKeyBuilder: (epId, pkg) => `${epId}:${pkg.channel}:different-key-retry`,
      });
    } catch (err) {
      diffKeyError = err instanceof Error ? err.message : String(err);
    }
    assert.ok(diffKeyError, "Different idempotency key for same content must be rejected");
    assert.match(diffKeyError, /duplicate content with different idempotency_key/);

    const { data: distRows } = await db
      .from("distribution_jobs")
      .select("*")
      .eq("episode_id", episodeId)
      .order("created_at", { ascending: true });
    assert.equal((distRows ?? []).length, 2, "Expected exactly 2 distribution_jobs (web + youtube), zero duplicates");

    // 9. Build, open, and verify REAL Social ZIPs (Facebook, TikTok, Instagram) with ffprobe
    const socialChannels = ["facebook", "tiktok", "instagram"];
    const zipVerifications = [];
    for (const channel of socialChannels) {
      const pkg = allPackages.find((p) => p.channel === channel);
      const zipPath = path.join(packagesOutDir, `michinoticiero_${episodeDate}_v${scriptVersion}_${channel}.zip`);
      const built = await buildSocialZipPackage({
        channel,
        episodeId,
        episodeDate,
        scriptVersion,
        title: pkg.title,
        copyText: pkg.caption,
        hashtags: pkg.hashtags,
        signedMasterPath: masterMp4Path,
        signedMasterSha256: signedSha256,
        srtPath,
        thumbnailPath: thumbPath,
        outputZipPath: zipPath,
        store: r2Store,
      });

      const verified = await extractAndVerifySocialZip({
        channel,
        zipPath: built.zipPath,
        extractDir: path.join(extractBaseDir, channel),
        expectedSignedSha256: signedSha256,
        expectedScriptVersion: scriptVersion,
      });
      assert.equal(verified.passed, true, `ZIP verification failed for ${channel}: ${verified.failures.join(",")}`);
      assert.equal(verified.matchesSignedHash, true);
      assert.equal(verified.srtCueCount, 193);
      assert.equal(verified.thumbnailValidPng, true);
      zipVerifications.push({
        channel,
        zipPath: `dist/f5-packages-${episodeDate}/${path.basename(zipPath)}`,
        zipSha256: built.zipSha256,
        storageKey: built.storageKey,
        ...verified,
      });
    }
    // Clean up extracted temp copies (keep the actual .zip archives!)
    rmSync(extractBaseDir, { recursive: true, force: true });

    // 10. WhatsApp 06:45 (both admins + recovery) & Resend 20:00 (report + recovery)
    const waResult = await sendGuardAlertWhatsApp({
      episodeDate,
      episodeId,
      status: "pending_approval",
      panelUrl: "https://staging.michinoticiero.local",
      now: new Date("2026-12-30T12:45:00.000Z"), // 06:45 America/Mexico_City
      webhookUrl: `${providers.baseUrl}/whatsapp`,
      retryDelayMs: 5,
      recipients: [
        { name: "Héctor (Guardia)", role: "guardia", phone: "+525511112222" },
        { name: "Tisbe (Respaldo)", role: "respaldo", phone: "+525533334444" },
      ],
      db,
    });
    assert.equal(waResult.delivered, true);
    assert.equal(waResult.withinWindow, true);
    assert.equal(waResult.receipts.length, 2);
    assert.equal(waResult.receipts[1].attempts, 2, "Expected respaldo WhatsApp recovery on attempt 2");

    const resendResult = await sendDailyResendReport({
      episodeDate,
      episodeId,
      status: "approved",
      publishedChannels: ["web", "youtube"],
      totalCostUsd: Number((0.003441 + waResult.totalCostUsd).toFixed(6)),
      now: new Date("2026-12-31T02:00:00.000Z"), // 20:00 America/Mexico_City
      apiUrl: `${providers.baseUrl}/resend/emails`,
      apiKey: "re_f5_test_key",
      toEmails: ["hector@michinoticiero.local", "tisbe@michinoticiero.local"],
      retryDelayMs: 5,
      db,
    });
    assert.equal(resendResult.delivered, true);
    assert.equal(resendResult.withinWindow, true);
    assert.equal(resendResult.attempts, 2, "Expected Resend report recovery on attempt 2");

    const { data: costs } = await db
      .from("cost_ledger")
      .select("*")
      .eq("episode_id", episodeId)
      .order("created_at", { ascending: true });

    // Write F5 closure evidence files
    mkdirSync("docs/f5", { recursive: true });
    writeFileSync(
      "docs/f5/expediente-canales.json",
      JSON.stringify(
        {
          verifiedAt: new Date().toISOString(),
          episodeId,
          episodeDate,
          scriptVersion,
          renderJobId: renderJob.id,
          signatureId: sigRow.id,
          signedMasterSha256: signedSha256,
          pil01Http409Verified: {
            httpStatus: pil01HttpRes.status,
            code: pil01Body.code,
            message: pil01Body.message,
          },
          f4PanelKeyReused: panelVersionKey,
          unsignedBlockedError: unsignedBlockedErr,
          simulationResults: simResults,
          attempt1_partialFailure: attempt1,
          attempt2_reconcile503Pending: attempt2Reconcile503,
          attempt3_reconciledRecovery: attempt2,
          attempt4_sameKeyReplay: attempt3SameKey,
          differentKeyBlockedError: diffKeyError,
          providerCallCounts: {
            webPosts: providers.state.webPosts,
            youtubePosts: providers.state.ytPosts,
            youtubeReconciles: providers.state.ytReconciles,
          },
          persistedDistributionJobs: distRows,
        },
        null,
        2,
      ),
    );
    writeFileSync(
      "docs/f5/paquetes-zip-verificacion.json",
      JSON.stringify(
        {
          verifiedAt: new Date().toISOString(),
          episodeId,
          episodeDate,
          scriptVersion,
          signedMasterSha256: signedSha256,
          packages: zipVerifications,
        },
        null,
        2,
      ),
    );
    writeFileSync(
      "docs/f5/comprobantes-alertas-y-reporte.json",
      JSON.stringify(
        {
          verifiedAt: new Date().toISOString(),
          episodeId,
          episodeDate,
          whatsapp0645: waResult,
          resend2000: resendResult,
          costLedger: costs,
        },
        null,
        2,
      ),
    );

    console.log(
      JSON.stringify(
        {
          ok: true,
          episodeId,
          signedMasterSha256: signedSha256,
          webExternalId: web2.remotePostId,
          youtubeExternalId: yt2.remotePostId,
          youtubeReconciled: yt2.reconciled,
          providerCalls: {
            webPosts: providers.state.webPosts,
            youtubePosts: providers.state.ytPosts,
            youtubeReconciles: providers.state.ytReconciles,
          },
          zipsVerified: zipVerifications.map((z) => ({
            channel: z.channel,
            passed: z.passed,
            srtCueCount: z.srtCueCount,
            matchesSignedHash: z.matchesSignedHash,
          })),
          whatsapp0645Delivered: waResult.delivered,
          resend2000Delivered: resendResult.delivered,
        },
        null,
        2,
      ),
    );
  } finally {
    proxy.server.close();
    providers.server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
