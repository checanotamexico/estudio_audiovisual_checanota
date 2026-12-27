import { createHash } from "node:crypto";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";

export async function verifyMaster(key: string, expected: string) {
  const { R2_ENDPOINT: endpoint, R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey, R2_BUCKET_NAME: Bucket } = process.env;
  if (!endpoint || !accessKeyId || !secretAccessKey || !Bucket) throw Error("R2 unavailable");
  const client = new S3Client({region:"auto", endpoint, credentials:{accessKeyId, secretAccessKey}});
  try {
    const command = new GetObjectCommand({ Bucket, Key:key });
    const { Body } = endpoint === "http://127.0.0.1:46200" && process.env.F4_LOCAL_MASTER==="1"
      ? await (async () => {
          const {getSignedUrl}=await import("@aws-sdk/s3-request-presigner");
          const response=await fetch(await getSignedUrl(client,command,{expiresIn:600}),{cache:"no-store",redirect:"error"});
          if(!response.ok)throw Error("Master unavailable");
          return {Body:response.body};
        })()
      : await client.send(command);
    if (!Body) return false;
    const hash = createHash("sha256");
    for await (const chunk of Body as AsyncIterable<Uint8Array>) hash.update(chunk);
    return hash.digest("hex") === expected;
  } finally {
    client.destroy();
  }
}
