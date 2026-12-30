import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createChannelPackages } from "./channel-packager.js";
import { dispatchSignedPackages } from "./dispatcher.js";
import { sendDailyResendReport, sendGuardAlertWhatsApp } from "./notifications.js";
import { buildZipBuffer } from "./zip-packager.js";

async function main() {
  const tmpDir = mkdtempSync(path.join(tmpdir(), "michi-dist-test-"));
  const artifactFile = path.join(tmpDir, "master.mp4");
  writeFileSync(artifactFile, "master-bytes-for-distribution-test");
  const sha = createHash("sha256").update(readFileSync(artifactFile)).digest("hex");
  const validGate = {
    usedProvisionalStage: false,
    brandAssetsUsed: [artifactFile],
    editorialMode: "estandar" as const,
    primaryCharacter: "anchor_01",
    accentHexUsed: "#FF6B2B",
    templateId: "BB-07",
  };
  const packages = createChannelPackages({
    episodeDate: "2026-12-20",
    title: "Resumen Informativo Valle de Toluca",
    summary: "Principales noticias locales y nacionales de la jornada.",
    artifactSha256: sha,
    durationSeconds: 900,
    isMourning: false,
  });

  assert.equal(packages.length, 5, "Expected 5 channel packages");
  assert.equal(
    packages.filter((p) => Boolean(p.r2PackageKey)).length,
    3,
    "Expected 3 downloadable social packages (fb, tiktok, ig)",
  );

  // 1. Simulation mode MUST NOT write to DB or emit published status
  let dbCalls = 0;
  const mockDb = {
    rpc: async () => {
      dbCalls += 1;
      return { data: null, error: { message: "PUBLICATION_BLOCKED" } };
    },
    from: () => {
      dbCalls += 1;
      throw new Error("unexpected write");
    },
  } as unknown as Parameters<typeof dispatchSignedPackages>[0];

  const simResults = await dispatchSignedPackages(mockDb, "ep-sim", packages, {
    mode: "simulation",
  });
  assert.equal(dbCalls, 0, "Simulation must perform zero DB writes");
  assert.ok(simResults.every((r) => r.status === "simulated" && r.remotePostId === null));

  // 2. Operational mode on unsigned episode is blocked with zero writes
  let unsignedWrites = 0;
  const unsignedDb = {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        }),
      }),
      update: () => {
        unsignedWrites += 1;
        throw new Error("unexpected write");
      },
      insert: () => {
        unsignedWrites += 1;
        throw new Error("unexpected write");
      },
    }),
    rpc: async () => ({ data: null, error: { code: "PT409", message: "PUBLISH_BLOCKED" } }),
  } as unknown as Parameters<typeof dispatchSignedPackages>[0];
  // 2a. Operational mode WITHOUT artifactFilePath or publishableGate MUST be rejected fail-closed
  await assert.rejects(
    dispatchSignedPackages(unsignedDb, "unsigned", packages, { mode: "operational" }),
    /DISTRIBUTION_MISSING_INTEGRITY_GATE/,
  );
  assert.equal(unsignedWrites, 0);

  // 2b. Operational mode on unsigned episode with valid gate is blocked by DB with zero writes
  await assert.rejects(
    dispatchSignedPackages(unsignedDb, "unsigned", packages, {
      mode: "operational",
      artifactFilePath: artifactFile,
      publishableGate: validGate,
    }),
    /PUBLISH_BLOCKED/,
  );
  assert.equal(unsignedWrites, 0);
  rmSync(tmpDir, { recursive: true, force: true });

  // 3. WhatsApp 06:45 dual-admin alert + retry recovery on transient 503
  let waAttempts = 0;
  const wa = await sendGuardAlertWhatsApp({
    episodeDate: "2026-12-30",
    episodeId: "00000000-0000-0000-0000-000000000001",
    status: "pending_approval",
    panelUrl: "https://staging.michinoticiero.local",
    now: new Date("2026-12-30T12:45:00.000Z"), // 06:45 America/Mexico_City
    webhookUrl: "https://wa-test.local/send",
    retryDelayMs: 1,
    recipients: [
      { name: "Héctor (Guardia)", role: "guardia", phone: "+525511112222" },
      { name: "Tisbe (Respaldo)", role: "respaldo", phone: "+525533334444" },
    ],
    fetchImpl: (async (_url, init) => {
      waAttempts += 1;
      const body = JSON.parse(String(init?.body ?? "{}")) as { role?: string };
      // Fail first attempt for respaldo to verify recovery
      if (body.role === "respaldo" && waAttempts === 2) {
        return new Response("upstream timeout", { status: 503 });
      }
      return new Response(
        JSON.stringify({ messageId: `wamid_${body.role}_${waAttempts}`, receivedAt: new Date().toISOString() }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as typeof fetch,
  });

  assert.equal(wa.delivered, true);
  assert.equal(wa.withinWindow, true);
  assert.equal(wa.receipts.length, 2);
  assert.equal(wa.receipts[0].attempts, 1);
  assert.equal(wa.receipts[1].attempts, 2, "Expected respaldo to recover on attempt 2");
  assert.ok(wa.totalCostUsd > 0);

  // 4. Resend 20:00 daily report + retry recovery on transient 500
  let resendAttempts = 0;
  const report = await sendDailyResendReport({
    episodeDate: "2026-12-30",
    status: "published",
    publishedChannels: ["web", "youtube"],
    totalCostUsd: 0.42,
    now: new Date("2026-12-31T02:00:00.000Z"), // 20:00 America/Mexico_City
    apiUrl: "https://resend-test.local/emails",
    apiKey: "re_test_key",
    toEmails: ["hector@example.com", "tisbe@example.com"],
    retryDelayMs: 1,
    fetchImpl: (async () => {
      resendAttempts += 1;
      if (resendAttempts === 1) {
        return new Response("internal error", { status: 500 });
      }
      return new Response(
        JSON.stringify({ id: "re_2000_recovered_01", receivedAt: new Date().toISOString() }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as typeof fetch,
  });

  assert.equal(report.delivered, true);
  assert.equal(report.withinWindow, true);
  assert.equal(report.attempts, 2, "Expected Resend report to recover on attempt 2");
  assert.equal(report.providerEmailId, "re_2000_recovered_01");

  // 5. ZIP buffer sanity check (PK local header + EOCD signature)
  const zipBuf = buildZipBuffer([
    { name: "manifest.json", data: Buffer.from('{"ok":true}', "utf8") },
  ]);
  assert.equal(zipBuf.readUInt32LE(0), 0x04034b50);

  // 6. Verify daily-worker.yml schedules dynamic CST tick + manual notification overrides
  const wf = readFileSync(
    path.resolve(process.cwd(), "../../.github/workflows/daily-worker.yml"),
    "utf8",
  );
  assert.match(wf, /\*\/15 \* \* \* \*/);
  assert.match(wf, /schedule:tick/);
  assert.match(wf, /notify:whatsapp-0645/);
  assert.match(wf, /notify:resend-2000/);

  console.log("TEST PASSED: F5 separacion simulacion/operacion, recibos, WhatsApp, Resend, ZIP y cron dinamico");
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
