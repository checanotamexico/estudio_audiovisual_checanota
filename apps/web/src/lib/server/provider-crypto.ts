import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProviderKey } from "@/lib/supabase/providers-limits";

function deriveAesKey(): Buffer {
  const secretSource =
    process.env.PROVIDER_SECRETS_ENCRYPTION_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!secretSource) {
    throw new Error(
      "Falta clave de cifrado de servidor (PROVIDER_SECRETS_ENCRYPTION_KEY o SUPABASE_SERVICE_ROLE_KEY).",
    );
  }

  return createHash("sha256")
    .update(`checanota:provider-secrets:v1:${secretSource}`, "utf8")
    .digest();
}

export function encryptProviderSecret(plaintext: string): string {
  const trimmed = plaintext.trim();
  if (!trimmed) {
    throw new Error("La credencial no puede estar vacía.");
  }

  const key = deriveAesKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(trimmed, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `v1:${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptProviderSecret(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Formato de credencial cifrada no soportado.");
  }

  const key = deriveAesKey();
  const iv = Buffer.from(parts[1], "base64");
  const authTag = Buffer.from(parts[2], "base64");
  const encrypted = Buffer.from(parts[3], "base64");

  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

async function resolveProviderSecret(
  db: SupabaseClient,
  providerKey: ProviderKey,
): Promise<string | null> {
  try {
    const { data } = await db
      .from("provider_credentials")
      .select("encrypted_secret")
      .eq("provider_key", providerKey)
      .maybeSingle();

    if (data?.encrypted_secret) {
      return decryptProviderSecret(String(data.encrypted_secret));
    }
  } catch {
    // Fallback to environment variables if table or decryption unavailable
  }
  return null;
}

export async function testProviderConnection(
  db: SupabaseClient,
  providerKey: ProviderKey,
  config: Record<string, unknown>,
): Promise<{ ok: boolean; message: string }> {
  const customSecret = await resolveProviderSecret(db, providerKey);

  try {
    switch (providerKey) {
      case "supabase": {
        const { error } = await db
          .from("operational_limits")
          .select("id")
          .limit(1);
        if (error) {
          return {
            ok: false,
            message: `Error consultando Supabase: ${error.message}`,
          };
        }
        return {
          ok: true,
          message: "Conexión a Supabase verificada correctamente.",
        };
      }

      case "google_gemini": {
        const apiKey =
          customSecret ||
          process.env.GEMINI_API_KEY ||
          process.env.GOOGLE_GENERATIVE_AI_API_KEY;
        if (!apiKey) {
          return {
            ok: false,
            message: "No hay API Key de Google Gemini configurada.",
          };
        }
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=${encodeURIComponent(apiKey)}`,
          { method: "GET", signal: AbortSignal.timeout(8000) },
        );
        if (!res.ok) {
          return {
            ok: false,
            message: `Google Gemini respondió HTTP ${res.status}. Verifica tu API Key.`,
          };
        }
        const activeModel =
          typeof config.model === "string" && config.model.trim()
            ? config.model.trim()
            : process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
        return {
          ok: true,
          message: `Google Gemini accesible (modelo activo: ${activeModel}).`,
        };
      }

      case "elevenlabs": {
        const apiKey = customSecret || process.env.ELEVENLABS_API_KEY;
        if (!apiKey) {
          return {
            ok: false,
            message: "No hay API Key de ElevenLabs configurada.",
          };
        }
        const res = await fetch("https://api.elevenlabs.io/v1/user", {
          method: "GET",
          headers: { "xi-api-key": apiKey },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) {
          return {
            ok: false,
            message: `ElevenLabs respondió HTTP ${res.status}. Verifica tu API Key.`,
          };
        }
        return {
          ok: true,
          message: "Conexión con ElevenLabs verificada correctamente.",
        };
      }

      case "resend": {
        const apiKey = customSecret || process.env.RESEND_API_KEY;
        if (!apiKey) {
          return {
            ok: false,
            message: "No hay API Key de Resend configurada.",
          };
        }
        const res = await fetch("https://api.resend.com/domains", {
          method: "GET",
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) {
          return {
            ok: false,
            message: `Resend respondió HTTP ${res.status}. Verifica tu API Key.`,
          };
        }
        return {
          ok: true,
          message: "Conexión con Resend API verificada correctamente.",
        };
      }

      case "cloudflare_r2": {
        const endpoint = process.env.R2_ENDPOINT;
        const accessKeyId = process.env.R2_ACCESS_KEY_ID;
        const secretAccessKey = customSecret || process.env.R2_SECRET_ACCESS_KEY;
        const bucket =
          (typeof config.bucket_name === "string" && config.bucket_name.trim()) ||
          process.env.R2_BUCKET_NAME;

        if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
          return {
            ok: false,
            message:
              "Faltan parámetros de Cloudflare R2 (endpoint, access key, secret key o bucket).",
          };
        }

        const client = new S3Client({
          region: "auto",
          endpoint,
          credentials: { accessKeyId, secretAccessKey },
        });
        await client.send(new HeadBucketCommand({ Bucket: bucket }));
        return {
          ok: true,
          message: `Bucket Cloudflare R2 "${bucket}" verificado correctamente.`,
        };
      }

      case "youtube_data_api": {
        const clientId = process.env.YOUTUBE_CLIENT_ID;
        const refreshToken = customSecret || process.env.YOUTUBE_REFRESH_TOKEN;
        if (!clientId && !refreshToken) {
          return {
            ok: false,
            message:
              "YouTube Data API no cuenta con Client ID ni Refresh Token configurados.",
          };
        }
        if (process.env.YOUTUBE_CLIENT_SECRET && clientId && refreshToken) {
          const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              client_id: clientId,
              client_secret: process.env.YOUTUBE_CLIENT_SECRET,
              refresh_token: refreshToken,
              grant_type: "refresh_token",
            }),
            signal: AbortSignal.timeout(8000),
          });
          if (!tokenRes.ok) {
            return {
              ok: false,
              message: `YouTube OAuth rechazó el refresh token (HTTP ${tokenRes.status}).`,
            };
          }
          return {
            ok: true,
            message: "Credenciales OAuth de YouTube Data API verificadas.",
          };
        }
        return {
          ok: true,
          message:
            "Credenciales parciales de YouTube detectadas (agrega YOUTUBE_CLIENT_SECRET para validación OAuth completa).",
        };
      }

      default:
        return { ok: false, message: "Proveedor no soportado." };
    }
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Fallo de conexión: ${err.message}`
          : "Error desconocido al probar la conexión.",
    };
  }
}
