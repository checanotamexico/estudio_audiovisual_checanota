import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getOperationalDateCST } from "@/lib/supabase/panel";
import { fetchAprobacionSnapshot } from "@/lib/supabase/aprobacion";
import { AprobacionCenter } from "@/components/aprobacion/AprobacionCenter";
import { AprobacionDemo } from "@/components/aprobacion/AprobacionDemo";
import { isDemoSessionActive } from "@/lib/demo-session-server";

export const dynamic = "force-dynamic";

interface AprobacionPageProps {
  searchParams: Promise<{ date?: string }>;
}

async function signMasterKey(key: string): Promise<string | null> {
  if (/^https?:\/\//i.test(key)) return key;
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
    key.includes("..")
  ) {
    return null;
  }

  const client = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  });

  try {
    return await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket, Key: key }),
      { expiresIn: 900 },
    );
  } catch {
    return null;
  } finally {
    client.destroy();
  }
}

export default async function AprobacionPage({
  searchParams,
}: AprobacionPageProps) {
  const params = await searchParams;
  const requestedDate =
    typeof params.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? params.date
      : getOperationalDateCST();

  if (await isDemoSessionActive()) {
    return <AprobacionDemo />;
  }

  let snapshot: Awaited<
    ReturnType<typeof fetchAprobacionSnapshot>
  > | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    const initialSnapshot = await fetchAprobacionSnapshot(
      supabase,
      requestedDate,
    );

    if (
      initialSnapshot.episode?.masterStorageKey &&
      !initialSnapshot.episode.masterPreviewUrl
    ) {
      initialSnapshot.episode.masterPreviewUrl = await signMasterKey(
        initialSnapshot.episode.masterStorageKey,
      );
    }

    snapshot = initialSnapshot;
  } catch {
    snapshot = null;
  }

  if (!snapshot) return <AprobacionDemo />;
  return <AprobacionCenter initialSnapshot={snapshot} />;
}
