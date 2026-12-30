import type { SupabaseClient } from "@supabase/supabase-js";
import { Agent, fetch } from "undici";
import {
  assertProviderEnabled,
  checkEpisodeBudgetGuard,
  loadOperationalLimits,
  loadProviderRuntimeConfig,
} from "../pipeline/runtime-config.js";

export type SpeechRequest = {
  text: string;
  voiceId?: string;
  modelId?: string;
  db?: Pick<SupabaseClient, "from">;
  episodeId?: string;
  maxRetries?: number;
};

export type SpeechResult = {
  audio: Uint8Array;
  contentType: string;
  requestId?: string;
};

const dispatcher = new Agent({
  connect: {
    timeout: 30000,
  },
});

function required(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`ELEVENLABS_CONFIG_MISSING: ${name}`);
  }

  return value;
}

export async function synthesizeSpeech(
  request: SpeechRequest,
): Promise<SpeechResult> {
  const text = request.text.trim();

  if (!text) {
    throw new Error("AUDIO_INVALID: text is required");
  }

  let providerSecret: string | null = null;
  let configuredModelId: string | undefined;
  let configuredVoiceId: string | undefined;
  let maxRetries = request.maxRetries ?? 3;

  if (request.db) {
    const [{ limits }, elProvider] = await Promise.all([
      loadOperationalLimits(request.db),
      loadProviderRuntimeConfig(request.db, "elevenlabs"),
    ]);
    assertProviderEnabled(elProvider);
    if (request.episodeId) {
      await checkEpisodeBudgetGuard(request.db, request.episodeId, {
        enforce: true,
        stage: "elevenlabs_tts",
      });
    }
    providerSecret = elProvider.customSecret;
    if (
      typeof elProvider.config.model_id === "string" &&
      elProvider.config.model_id.trim()
    ) {
      configuredModelId = elProvider.config.model_id.trim();
    }
    if (
      typeof elProvider.config.default_voice_id === "string" &&
      elProvider.config.default_voice_id.trim()
    ) {
      configuredVoiceId = elProvider.config.default_voice_id.trim();
    }
    if (request.maxRetries === undefined) {
      maxRetries = Math.max(1, limits.maximo_reintentos_capsula);
    }
  }

  const maxAttempts = Math.max(1, maxRetries);
  const apiKey = providerSecret ?? required("ELEVENLABS_API_KEY");
  const voiceId =
    request.voiceId ?? configuredVoiceId ?? required("ELEVENLABS_VOICE_ID");
  const modelId =
    request.modelId ??
    configuredModelId ??
    process.env.ELEVENLABS_MODEL ??
    "eleven_multilingual_v2";

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
        {
          method: "POST",
          dispatcher,
          headers: {
            accept: "audio/mpeg",
            "content-type": "application/json",
            "xi-api-key": apiKey,
          },
          body: JSON.stringify({
            text,
            model_id: modelId,
          }),
        },
      );

      if (!response.ok) {
        const detail = await response.text();
        throw new Error(
          `AUDIO_GENERATION_FAILED: ${response.status} ${detail}`,
        );
      }

      return {
        audio: new Uint8Array(await response.arrayBuffer()),
        contentType: response.headers.get("content-type") ?? "audio/mpeg",
        requestId: response.headers.get("request-id") ?? response.headers.get("x-request-id") ?? undefined,
      };
    } catch (error: unknown) {
      lastError = error;

      if (
        error instanceof Error &&
        error.message.startsWith("AUDIO_GENERATION_FAILED:")
      ) {
        throw error;
      }

      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
      }
    }
  }

  const failure = lastError as {
    cause?: {
      code?: string;
      message?: string;
    };
  };

  throw new Error(
    `AUDIO_REQUEST_FAILED: ${
      lastError instanceof Error ? lastError.message : "unknown"
    }; cause=${failure.cause?.code ?? "none"}:${
      failure.cause?.message ?? "none"
    }`,
  );
}
