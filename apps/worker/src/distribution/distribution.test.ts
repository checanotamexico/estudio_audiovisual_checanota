import { createChannelPackages } from "./channel-packager.js";
import { dispatchSignedPackages } from "./dispatcher.js";
import assert from "node:assert/strict";
import { sendDailyResendReport, sendGuardAlertWhatsApp } from "./notifications.js";

async function main() {
  const sha = "b".repeat(64);
  const packages = createChannelPackages({
    episodeDate: "2026-12-20",
    title: "Resumen Informativo Valle de Toluca",
    summary: "Principales noticias locales y nacionales de la jornada.",
    artifactSha256: sha,
    durationSeconds: 900,
    isMourning: false,
  });

  if (packages.length !== 5) {
    throw new Error(`TEST FAILED: expected 5 channel packages, got ${packages.length}`);
  }

  const socialWithR2 = packages.filter((p) => Boolean(p.r2PackageKey));
  if (socialWithR2.length !== 3) {
    throw new Error("TEST FAILED: expected 3 downloadable social packages (fb, tiktok, ig)");
  }

  let writes = 0;
  const rejected = {
    rpc: async () => ({ data: null, error: {message:"PUBLICATION_BLOCKED"} }),
    from: () => { writes++; throw Error("unexpected write"); },
  } as unknown as Parameters<typeof dispatchSignedPackages>[0];
  await assert.rejects(dispatchSignedPackages(rejected, "unsigned", packages), /PUBLICATION_BLOCKED/);
  assert.equal(writes, 0);

  const wa = await sendGuardAlertWhatsApp({
    episodeDate: "2026-12-20",
    episodeId: "00000000-0000-0000-0000-000000000001",
    status: "pending_approval",
    panelUrl: "https://vercel.app",
  });

  if (!wa.message.includes("06:45")) {
    throw new Error("TEST FAILED: WhatsApp guard message missing 06:45 alert");
  }

  const report = await sendDailyResendReport({
    episodeDate: "2026-12-20",
    status: "published",
    publishedChannels: ["web", "youtube"],
    totalCostUsd: 0.42,
  });

  if (!report.subject.includes("20:00")) {
    throw new Error("TEST FAILED: Resend report subject missing 20:00");
  }

  console.log("TEST PASSED: empaquetador multicanal y notificaciones 06:45 / 20:00");
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
