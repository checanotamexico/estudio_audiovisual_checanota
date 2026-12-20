export type SpeechRequest = {
  text: string;
  voiceId?: string;
  modelId?: string;
};

export type SpeechResult = {
  audio: Uint8Array;
  contentType: string;
};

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

  const apiKey = required("ELEVENLABS_API_KEY");
  const voiceId = request.voiceId ?? required("ELEVENLABS_VOICE_ID");
  const modelId =
    request.modelId ??
    process.env.ELEVENLABS_MODEL ??
    "eleven_multilingual_v2";

  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
    {
      method: "POST",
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
    throw new Error(`AUDIO_GENERATION_FAILED: ${response.status} ${detail}`);
  }

  return {
    audio: new Uint8Array(await response.arrayBuffer()),
    contentType: response.headers.get("content-type") ?? "audio/mpeg",
  };
}