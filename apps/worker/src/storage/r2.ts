import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  assertProviderEnabled,
  loadOperationalLimits,
  loadProviderRuntimeConfig,
} from "../pipeline/runtime-config.js";

export const ALLOWED_R2_PREFIXES = ["maestros/", "intermedios/", "finales/"] as const;

export function assertValidR2Key(key: string): void {
  const valid = ALLOWED_R2_PREFIXES.some((prefix) => key.startsWith(prefix));
  if (!valid || key.includes("..")) {
    throw new Error(
      `R2_INVALID_PREFIX: key must start with maestros/, intermedios/, or finales/ (got "${key}")`,
    );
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

async function resolveR2Client(
  db?: Pick<SupabaseClient, "from"> | null,
): Promise<{ client: S3Client; bucket: string; maxAttempts: number }> {
  if (!db) {
    const base = getR2Client();
    return { ...base, maxAttempts: 3 };
  }

  const [{ limits }, r2Provider] = await Promise.all([
    loadOperationalLimits(db),
    loadProviderRuntimeConfig(db, "cloudflare_r2"),
  ]);
  assertProviderEnabled(r2Provider);

  const bucket =
    (typeof r2Provider.config.bucket_name === "string" &&
      r2Provider.config.bucket_name.trim()) ||
    required("R2_BUCKET_NAME");

  const secretAccessKey =
    r2Provider.customSecret || required("R2_SECRET_ACCESS_KEY");

  const client = r2Provider.customSecret
    ? new S3Client({
        region: "auto",
        endpoint: required("R2_ENDPOINT"),
        credentials: {
          accessKeyId: required("R2_ACCESS_KEY_ID"),
          secretAccessKey,
        },
      })
    : getR2Client().client;

  return {
    client,
    bucket,
    maxAttempts: Math.max(1, limits.maximo_reintentos_capsula),
  };
}

export async function putObject(
  key: string,
  body: string | Uint8Array,
  contentType: string,
  options?: { db?: Pick<SupabaseClient, "from"> | null },
): Promise<void> {
  assertValidR2Key(key);
  const { client, bucket, maxAttempts } = await resolveR2Client(options?.db);
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
        }),
      );
      return;
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 500));
      }
    }
  }
  throw lastErr;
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

export type ObjectStore = {
  kind: "r2" | "local_prefix_store";
  putFile: (key: string, filePath: string, contentType: string) => Promise<{ key: string; bytes: number }>;
  getSha256: (key: string) => Promise<string>;
  exists: (key: string) => Promise<boolean>;
};

async function hashFileStreaming(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}

export function createR2ObjectStore(): ObjectStore {
  return {
    kind: "r2",
    async putFile(key, filePath, contentType) {
      assertValidR2Key(key);
      const data = await readFile(filePath);
      await putObject(key, data, contentType);
      return { key, bytes: data.byteLength };
    },
    async getSha256(key) {
      assertValidR2Key(key);
      const { client, bucket } = getR2Client();
      const response = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key }),
      );
      if (!response.Body) {
        throw new Error(`R2_OBJECT_EMPTY: ${key}`);
      }
      const bytes = await response.Body.transformToByteArray();
      return createHash("sha256").update(bytes).digest("hex");
    },
    async exists(key) {
      try {
        await this.getSha256(key);
        return true;
      } catch {
        return false;
      }
    },
  };
}

export function createLocalPrefixObjectStore(rootDir: string): ObjectStore {
  return {
    kind: "local_prefix_store",
    async putFile(key, filePath, _contentType) {
      assertValidR2Key(key);
      const dest = join(rootDir, key);
      await mkdir(dirname(dest), { recursive: true });
      const data = await readFile(filePath);
      await writeFile(dest, data);
      return { key, bytes: data.byteLength };
    },
    async getSha256(key) {
      assertValidR2Key(key);
      const dest = join(rootDir, key);
      if (!existsSync(dest)) {
        throw new Error(`OBJECT_NOT_FOUND: ${key}`);
      }
      return hashFileStreaming(dest);
    },
    async exists(key) {
      assertValidR2Key(key);
      return existsSync(join(rootDir, key));
    },
  };
}

export async function readMaster(key:string){
 assertValidR2Key(key);
 if(!key.startsWith("maestros/elenco/"))throw Error("INVALID_CAST_KEY");
 const {client,bucket}=getR2Client();
 const res=await client.send(new GetObjectCommand({Bucket:bucket,Key:key}));
 if(!res.Body)throw Error("CAST_FILE_MISSING");
 return res.Body.transformToByteArray();
}
