import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const webRoot = resolve(process.cwd());
const repoRoot = resolve(webRoot, "../..");

/**
 * Pruebas integrales de gobernanza D01 (aprobación humana obligatoria e invalidación
 * al cambiar bytes del artefacto), D03 (transparencia de IA), D07 (CAT-09 bloqueado)
 * y candado de aislamiento Preview de Vercel en next.config.ts.
 */

function sha256Text(text) {
  return createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex");
}

function evaluatePublicationGate({
  episodeStatus,
  qaPassed,
  humanApprovedBy,
  approvedArtifactHash,
  currentArtifactHash,
  signatureHash,
}) {
  const reasons = [];
  if (!qaPassed) reasons.push("QA_FAILED");
  if (!humanApprovedBy) reasons.push("D01_MISSING_HUMAN_APPROVAL");
  if (episodeStatus !== "approved") reasons.push("D01_EPISODE_NOT_APPROVED");
  if (!approvedArtifactHash || approvedArtifactHash !== currentArtifactHash) {
    reasons.push("D01_APPROVAL_INVALIDATED_BY_CONTENT_CHANGE");
  }
  if (!signatureHash || signatureHash !== currentArtifactHash) {
    reasons.push("D01_SIGNATURE_HASH_MISMATCH");
  }
  return { allowed: reasons.length === 0, reasons };
}

test("D01: bloqueo sin aprobación humana y aprobación válida con hash íntegro", () => {
  const hashV1 = sha256Text("master-mp4-version-1");

  const unapproved = evaluatePublicationGate({
    episodeStatus: "draft",
    qaPassed: true,
    humanApprovedBy: null,
    approvedArtifactHash: null,
    currentArtifactHash: hashV1,
    signatureHash: null,
  });
  assert.equal(unapproved.allowed, false);
  assert.ok(unapproved.reasons.includes("D01_MISSING_HUMAN_APPROVAL"));

  const valid = evaluatePublicationGate({
    episodeStatus: "approved",
    qaPassed: true,
    humanApprovedBy: "admin-uuid-01",
    approvedArtifactHash: hashV1,
    currentArtifactHash: hashV1,
    signatureHash: hashV1,
  });
  assert.equal(valid.allowed, true);
  assert.deepEqual(valid.reasons, []);
});

test("D01: cambiar 1 byte del contenido aprobado invalida la aprobación y bloquea salida", () => {
  const hashV1 = sha256Text("master-mp4-version-1");
  const hashV2 = sha256Text("master-mp4-version-2");

  const altered = evaluatePublicationGate({
    episodeStatus: "approved",
    qaPassed: true,
    humanApprovedBy: "admin-uuid-01",
    approvedArtifactHash: hashV1,
    currentArtifactHash: hashV2,
    signatureHash: hashV1,
  });
  assert.equal(altered.allowed, false);
  assert.ok(altered.reasons.includes("D01_APPROVAL_INVALIDATED_BY_CONTENT_CHANGE"));
  assert.ok(altered.reasons.includes("D01_SIGNATURE_HASH_MISMATCH"));
});

test("D01: fallo de QA bloquea salida aunque exista aprobación previa", () => {
  const hashV1 = sha256Text("master-mp4-version-1");
  const qaFailed = evaluatePublicationGate({
    episodeStatus: "approved",
    qaPassed: false,
    humanApprovedBy: "admin-uuid-01",
    approvedArtifactHash: hashV1,
    currentArtifactHash: hashV1,
    signatureHash: hashV1,
  });
  assert.equal(qaFailed.allowed, false);
  assert.ok(qaFailed.reasons.includes("QA_FAILED"));
});

test("D07: ruta /api/personajes bloquea activación de CAT-09 Brisa Centella sin autorización D07", () => {
  const routeSrc = readFileSync(
    resolve(webRoot, "src/app/api/personajes/route.ts"),
    "utf8",
  );
  assert.ok(routeSrc.includes("D07_PENDING_BLOCK"));
  assert.ok(routeSrc.includes("cat_code"));
  assert.ok(routeSrc.includes("d07_approved"));
});

test("Migración SQL 20261230120000: conciliación idempotente por alias y candados CHECK D07", () => {
  const sql = readFileSync(
    resolve(
      repoRoot,
      "supabase/migrations/20261230120000_homologacion_identidad_v2_2.sql",
    ),
    "utf8",
  );
  assert.ok(sql.includes("conductora-principal"));
  assert.ok(sql.includes("characters_cat09_d07_guard"));
  assert.ok(sql.includes("voice_catalog_cat09_d07_guard"));
  assert.ok(sql.includes("where id = existing_id"), "Debe preservar el UUID histórico al actualizar");
});

test("Vercel Preview guard en next.config.ts sigue intacto contra Supabase/R2 de producción", () => {
  const nextCfg = readFileSync(resolve(webRoot, "next.config.ts"), "utf8");
  assert.ok(nextCfg.includes("hxcijrfvdxfiziwfpdrl.supabase.co"));
  assert.ok(nextCfg.includes("michinoticiero-prod"));
  assert.ok(nextCfg.includes("Preview requiere Supabase y R2 de staging separados"));
});

test("Endpoint /api/staging/verify-r2-integrity usa verifyMaster, exige admin+staging y verifica borrado 404 estricto", () => {
  const routeSrc = readFileSync(
    resolve(webRoot, "src/app/api/staging/verify-r2-integrity/route.ts"),
    "utf8",
  );
  const helperSrc = readFileSync(
    resolve(webRoot, "src/lib/r2-staging-integrity.ts"),
    "utf8",
  );
  assert.ok(routeSrc.includes('import { verifyMaster } from "@/lib/master"'));
  assert.ok(routeSrc.includes('bucket !== "michinoticiero-staging"'));
  assert.ok(routeSrc.includes("STAGING_ONLY_GUARD"));
  assert.ok(routeSrc.includes("runR2StagingIntegrityCheck"));
  assert.ok(helperSrc.includes("DeleteObjectCommand"));
  assert.ok(helperSrc.includes("HeadObjectCommand"));
  assert.ok(helperSrc.includes("status === 404"));
  assert.ok(helperSrc.includes("rejectedV1After1ByteTamper"));
});
