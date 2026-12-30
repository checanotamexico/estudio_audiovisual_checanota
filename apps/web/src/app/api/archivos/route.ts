import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createSupabaseServerClient } from "@/lib/supabase-server";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Faltan variables de servidor de Supabase.");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(request: Request) {
  try {
    const authClient = await createSupabaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sesión no autenticada." },
        { status: 401 },
      );
    }

    const db = createServiceClient();

    const { data: profile } = await db
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile?.is_active || profile.role !== "admin") {
      return NextResponse.json(
        { error: "Se requiere un administrador activo." },
        { status: 403 },
      );
    }

    const body = (await request.json()) as {
      assetId?: string;
      disposition?: "inline" | "attachment";
    };

    if (!body.assetId || !UUID_REGEX.test(body.assetId)) {
      return NextResponse.json(
        { error: "Identificador de archivo inválido." },
        { status: 400 },
      );
    }

    const { data: asset, error: assetErr } = await db
      .from("media_assets")
      .select("id, storage_key")
      .eq("id", body.assetId)
      .maybeSingle();

    if (assetErr || !asset) {
      return NextResponse.json(
        { error: "Archivo no encontrado en media_assets." },
        { status: 404 },
      );
    }

    const fileName = asset.storage_key.split("/").pop() || "archivo";

    if (/^https?:\/\//i.test(asset.storage_key)) {
      return NextResponse.json({ url: asset.storage_key, fileName });
    }

    const {
      R2_ENDPOINT: endpoint,
      R2_ACCESS_KEY_ID: accessKeyId,
      R2_SECRET_ACCESS_KEY: secretAccessKey,
      R2_BUCKET_NAME: Bucket,
    } = process.env;

    if (
      !endpoint ||
      !accessKeyId ||
      !secretAccessKey ||
      !Bucket ||
      asset.storage_key.includes("..")
    ) {
      return NextResponse.json(
        {
          error:
            "Cloudflare R2 no está configurado en este entorno para firmar enlaces de descarga.",
        },
        { status: 503 },
      );
    }

    const s3 = new S3Client({
      region: "auto",
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
    });

    try {
      const command = new GetObjectCommand({
        Bucket,
        Key: asset.storage_key,
        ...(body.disposition === "attachment"
          ? { ResponseContentDisposition: `attachment; filename="${fileName}"` }
          : {}),
      });
      const url = await getSignedUrl(s3, command, { expiresIn: 900 });
      return NextResponse.json({ url, fileName });
    } finally {
      s3.destroy();
    }
  } catch (err) {
    console.error("[/api/archivos]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Error interno al firmar el archivo.",
      },
      { status: 500 },
    );
  }
}
