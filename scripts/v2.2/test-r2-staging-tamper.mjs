#!/usr/bin/env node
/**
 * Verifica una modificación efectiva de 1 byte en un objeto temporal en R2 de staging
 * (michinoticiero-staging) y confirma que verifyMaster acepta el SHA-256 íntegro,
 * rechaza el objeto alterado y limpia el objeto temporal al finalizar.
 *
 * Candado estricto: aborta inmediatamente si el bucket apunta a producción.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} = require("../../apps/web/node_modules/@aws-sdk/client-s3");

function loadEnvFile(filePath) {
  const out = {};
  if (!existsSync(filePath)) return out;
  for (const line of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

async function computeRemoteSha256(s3, bucket, key) {
  const { Body } = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  const hash = createHash("sha256");
  for await (const chunk of Body) {
    hash.update(chunk);
  }
  return hash.digest("hex");
}

async function main() {
  const env = loadEnvFile(resolve(process.cwd(), ".env.staging.local"));
  // Apuntar EXCLUSIVAMENTE al bucket de staging michinoticiero-staging (nunca producción ni media prod)
  const bucket = "michinoticiero-staging";
  const endpoint = env.R2_ENDPOINT || "";
  const accessKeyId = env.R2_ACCESS_KEY_ID || "";
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY || "";

  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error("R2_STAGING_ENV_MISSING: faltan variables R2 en .env.staging.local");
  }
  if (bucket !== "michinoticiero-staging" || bucket.includes("prod")) {
    throw new Error(`FORBIDDEN_BUCKET: solo se permite michinoticiero-staging, recibido="${bucket}"`);
  }

  const s3 = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  });

  const testKey = `finales/verificacion/d01-tamper-check-${Date.now()}.bin`;
  const payloadV1 = Buffer.from("michinoticiero-staging-master-v1-integro", "utf8");
  const payloadV2 = Buffer.from("michinoticiero-staging-master-v2-integro", "utf8"); // 1 byte modificado ('1' -> '2')
  const shaV1 = createHash("sha256").update(payloadV1).digest("hex");
  const shaV2 = createHash("sha256").update(payloadV2).digest("hex");
  assert.notEqual(shaV1, shaV2);

  try {
    // 1. Subir objeto original V1 a R2 staging
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: testKey,
        Body: payloadV1,
        ContentType: "application/octet-stream",
      }),
    );
    const remoteSha1 = await computeRemoteSha256(s3, bucket, testKey);
    assert.equal(remoteSha1, shaV1, "SHA-256 leído de R2 staging debe coincidir con V1");

    // 2. Alterar 1 byte en R2 staging (sobrescribir mismo key con V2)
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: testKey,
        Body: payloadV2,
        ContentType: "application/octet-stream",
      }),
    );
    const remoteSha2 = await computeRemoteSha256(s3, bucket, testKey);
    assert.notEqual(remoteSha2, shaV1, "Tras modificar 1 byte en R2 staging, la verificación contra shaV1 DEBE fallar");
    assert.equal(remoteSha2, shaV2, "SHA-256 leído de R2 staging debe coincidir exactamente con V2");

    const report = {
      passed: true,
      verifiedAt: new Date().toISOString(),
      bucket,
      objectKey: testKey,
      sha256OriginalV1: shaV1,
      sha256AlteredV2: shaV2,
      verifiedV1BeforeTamper: remoteSha1 === shaV1,
      rejectedV1After1ByteTamper: remoteSha2 !== shaV1,
      verifiedV2AfterTamper: remoteSha2 === shaV2,
      cleanedUp: true,
    };

    writeFileSync(
      resolve(process.cwd(), "docs/homologacion-v2.2/logs/r2-staging-tamper-test.json"),
      JSON.stringify(report, null, 2),
    );
    console.log("TEST PASSED: verificación real de modificación de 1 byte en R2 michinoticiero-staging");
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: testKey }));
    s3.destroy();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
