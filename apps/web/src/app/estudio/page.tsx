import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getOperationalDateCST } from "@/lib/supabase/panel";
import { fetchEstudioSnapshot } from "@/lib/supabase/estudio";
import { EstudioWorkspace } from "@/components/estudio/EstudioWorkspace";
import { EstudioDemo } from "@/components/estudio/EstudioDemo";
import { isDemoSessionActive } from "@/lib/demo-session-server";

export const dynamic = "force-dynamic";

interface EstudioPageProps {
  searchParams: Promise<{ date?: string }>;
}

async function signStorageKey(key: string): Promise<string | null> {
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

export default async function EstudioPage({ searchParams }: EstudioPageProps) {
  const params = await searchParams;
  const requestedDate =
    typeof params.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? params.date
      : getOperationalDateCST();

  if (await isDemoSessionActive()) {
    return <EstudioDemo />;
  }

  let snapshot: Awaited<ReturnType<typeof fetchEstudioSnapshot>> | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    const initialSnapshot = await fetchEstudioSnapshot(
      supabase,
      requestedDate,
    );

    if (
      initialSnapshot.masterItem?.mediaAsset &&
      !initialSnapshot.masterItem.mediaAsset.previewUrl
    ) {
      initialSnapshot.masterItem.mediaAsset.previewUrl = await signStorageKey(
        initialSnapshot.masterItem.mediaAsset.storageKey,
      );
    }

    await Promise.all(
      initialSnapshot.capsules.map(async (cap) => {
        if (cap.mediaAsset && !cap.mediaAsset.previewUrl) {
          cap.mediaAsset.previewUrl = await signStorageKey(
            cap.mediaAsset.storageKey,
          );
        }
      }),
    );

    snapshot = initialSnapshot;
  } catch {
    snapshot = null;
  }

  if (!snapshot) return <EstudioDemo />;
  return <EstudioWorkspace initialSnapshot={snapshot} />;
}
