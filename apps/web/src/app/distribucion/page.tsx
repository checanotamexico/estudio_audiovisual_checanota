import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getOperationalDateCST } from "@/lib/supabase/panel";
import { fetchDistribucionSnapshot } from "@/lib/supabase/distribucion";
import { DistribucionHub } from "@/components/distribucion/DistribucionHub";

export const dynamic = "force-dynamic";

interface DistribucionPageProps {
  searchParams: Promise<{ date?: string }>;
}

async function signDownloadKey(key: string): Promise<string | null> {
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

export default async function DistribucionPage({
  searchParams,
}: DistribucionPageProps) {
  const params = await searchParams;
  const requestedDate =
    typeof params.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? params.date
      : getOperationalDateCST();

  const supabase = await createSupabaseServerClient();
  const initialSnapshot = await fetchDistribucionSnapshot(
    supabase,
    requestedDate,
  );

  // Sign unique downloadable storage keys once on the server
  const uniqueKeys = new Set<string>();
  for (const pkg of initialSnapshot.socialPackages) {
    for (const asset of pkg.assets) {
      if (!asset.downloadUrl) uniqueKeys.add(asset.storageKey);
    }
  }

  if (uniqueKeys.size > 0) {
    const signedEntries = await Promise.all(
      Array.from(uniqueKeys).map(async (key) => [
        key,
        await signDownloadKey(key),
      ] as const),
    );
    const signedMap = new Map<string, string | null>(signedEntries);

    for (const pkg of initialSnapshot.socialPackages) {
      for (const asset of pkg.assets) {
        if (!asset.downloadUrl) {
          asset.downloadUrl = signedMap.get(asset.storageKey) ?? null;
        }
      }
    }
  }

  return <DistribucionHub initialSnapshot={initialSnapshot} />;
}
