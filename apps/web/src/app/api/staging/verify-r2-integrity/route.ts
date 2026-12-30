import { S3Client } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { verifyMaster } from "@/lib/master";
import { runR2StagingIntegrityCheck } from "@/lib/r2-staging-integrity";
import { createSupabaseServerClient } from "@/lib/supabase-server";

/**
 * Verificación controlada de integridad SHA-256 en R2 de staging usando
 * exactamente el mecanismo productivo `verifyMaster` (@/lib/master).
 *
 * Candados obligatorios:
 *  - Requiere sesión autenticada de administrador activo (401/403).
 *  - Solo opera en VERCEL_ENV === "preview" y R2_BUCKET_NAME === "michinoticiero-staging".
 *  - Nunca devuelve credenciales ni secretos.
 *  - Confirma borrado ÚNICAMENTE mediante HTTP 404 de HeadObjectCommand
 *    (errores 403, 500, timeouts o red devuelven deletedConfirmed=false y HTTP 500).
 */
async function handleVerifyR2Integrity() {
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

  try {
    const result = await runR2StagingIntegrityCheck({
      s3,
      bucket,
      verifyMasterFn: verifyMaster,
    });
    return NextResponse.json(result, { status: result.passed ? 200 : 500 });
  } finally {
    s3.destroy();
  }
}

export async function POST() {
  return handleVerifyR2Integrity();
}

export async function GET() {
  return handleVerifyR2Integrity();
}
