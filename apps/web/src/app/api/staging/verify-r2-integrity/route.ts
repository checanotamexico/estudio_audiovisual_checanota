import { createHash } from "node:crypto";
import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { verifyMaster } from "@/lib/master";
import { createSupabaseServerClient } from "@/lib/supabase-server";

/**
 * Verificación controlada de integridad SHA-256 en R2 de staging usando
 * exactamente el mecanismo productivo `verifyMaster` (@/lib/master).
 *
 * Candados obligatorios:
 *  - Requiere sesión autenticada de administrador activo (401/403).
 *  - Solo opera en VERCEL_ENV === "preview" y R2_BUCKET_NAME === "michinoticiero-staging".
 *  - Nunca devuelve credenciales ni secretos.
 *  - Elimina el objeto temporal y verifica su ausencia con HeadObject (404).
 */
export async function POST() {
  const supabaseServer = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabaseServer.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const { data: profile } = await supabaseServer
    .from("profiles")
    .select("role,is_active")
    .eq("id", user.id)
    .single();
  if (!profile?.is_active || profile.role !== "admin") {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }

  const bucket = process.env.R2_BUCKET_NAME ?? "";
  const vercelEnv = process.env.VERCEL_ENV ?? "";
  if (vercelEnv !== "preview" || bucket !== "michinoticiero-staging") {
    return NextResponse.json(
      { ok: false, error: "STAGING_ONLY_GUARD" },
      { status: 403 },
    );
  }

  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!endpoint || !accessKeyId || !secretAccessKey) {
    return NextResponse.json({ ok: false, error: "r2_unavailable" }, { status: 503 });
  }

  const s3 = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  });

  const objectKey = `finales/verificacion/d01-verify-master-${Date.now()}.bin`;
  const payloadV1 = Buffer.from("michinoticiero-staging-master-v1-integro", "utf8");
  const payloadV2 = Buffer.from("michinoticiero-staging-master-v2-integro", "utf8"); // 1 byte modificado
  const shaV1 = createHash("sha256").update(payloadV1).digest("hex");
  const shaV2 = createHash("sha256").update(payloadV2).digest("hex");

  let verifiedV1BeforeTamper = false;
  let rejectedV1After1ByteTamper = false;
  let verifiedV2AfterTamper = false;
  let deletedConfirmed = false;

  try {
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        Body: payloadV1,
        ContentType: "application/octet-stream",
      }),
    );
    verifiedV1BeforeTamper = await verifyMaster(objectKey, shaV1);

    // Modificación efectiva de 1 byte en R2 de staging sobre la misma clave
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        Body: payloadV2,
        ContentType: "application/octet-stream",
      }),
    );
    const v1AfterTamper = await verifyMaster(objectKey, shaV1);
    rejectedV1After1ByteTamper = v1AfterTamper === false;
    verifiedV2AfterTamper = await verifyMaster(objectKey, shaV2);
  } finally {
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
    try {
      await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey }));
      deletedConfirmed = false;
    } catch {
      deletedConfirmed = true;
    }
    s3.destroy();
  }

  const passed =
    verifiedV1BeforeTamper &&
    rejectedV1After1ByteTamper &&
    verifiedV2AfterTamper &&
    deletedConfirmed;

  return NextResponse.json(
    {
      ok: passed,
      passed,
      verifiedAt: new Date().toISOString(),
      mechanism: "apps/web/src/lib/master.ts#verifyMaster",
      bucket,
      objectKey,
      sha256OriginalV1: shaV1,
      sha256AlteredV2: shaV2,
      verifiedV1BeforeTamper,
      rejectedV1After1ByteTamper,
      verifiedV2AfterTamper,
      deletedConfirmed,
    },
    { status: passed ? 200 : 500 },
  );
}
