import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

export const ALLOWED_R2_PREFIXES = ["maestros/", "intermedios/", "finales/"] as const;

export function assertValidR2Key(key: string): void {
  const valid = ALLOWED_R2_PREFIXES.some((prefix) => key.startsWith(prefix));
  if (!valid || key.includes("..")) {
    throw new Error(`R2_INVALID_PREFIX: key must start with maestros/, intermedios/, or finales/ (got "${key}")`);
  }
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`R2_CONFIG_MISSING: ${name}`);
  }
  return value;
}

let cachedClient: S3Client | null = null;

function getR2Client(): { client: S3Client; bucket: string } {
  const bucket = required("R2_BUCKET_NAME");
  if (!cachedClient) {
    cachedClient = new S3Client({
      region: "auto",
      endpoint: required("R2_ENDPOINT"),
      credentials: {
        accessKeyId: required("R2_ACCESS_KEY_ID"),
        secretAccessKey: required("R2_SECRET_ACCESS_KEY"),
      },
    });
  }
  return { client: cachedClient, bucket };
}

export async function putObject(
  key: string,
  body: string | Uint8Array,
  contentType: string,
): Promise<void> {
  assertValidR2Key(key);
  const { client, bucket } = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );
}

export async function deleteObject(key: string): Promise<void> {
  assertValidR2Key(key);
  const { client, bucket } = getR2Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );
}