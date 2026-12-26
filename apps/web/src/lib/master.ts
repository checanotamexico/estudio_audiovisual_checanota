import { createHash } from "node:crypto";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";

export async function verifyMaster(key: string, expected: string) {
  const { R2_ENDPOINT: endpoint, R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey, R2_BUCKET_NAME: Bucket } = process.env;
  if (!endpoint || !accessKeyId || !secretAccessKey || !Bucket) throw Error("R2 unavailable");
  const client = new S3Client({region:"auto", endpoint, credentials:{accessKeyId, secretAccessKey}});
  try {
    const { Body } = await client.send(new GetObjectCommand({ Bucket, Key:key }));
    if (!Body) return false;
    const hash = createHash("sha256");
    for await (const chunk of Body as AsyncIterable<Uint8Array>) hash.update(chunk);
    return hash.digest("hex") === expected;
  } finally {
    client.destroy();
  }
}
