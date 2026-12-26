import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { createHash } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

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
