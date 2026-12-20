import { LocalScriptGenerator } from "../pipeline/script-adapter.js";
import { normalizeNewsItem } from "../pipeline/news.js";
import { createAudioPlan } from "./audio-plan.js";
import { generateAudioPlan } from "./audio-generator.js";
import type { AudioGenerator } from "./character-audio.js";

async function main() {
  const news = normalizeNewsItem({
    sourceUrl: "https://example.com/audio-generation",
    headline: "Prueba de generación de audio",
    summary: "Resumen de prueba.",
  });

  const script = await new LocalScriptGenerator().generate([news]);
  const catalog = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { character_key: "anchor_01", voice_id: "test-voice", model_id: "test-model", is_active: true, validated_at: "2026-12-20T00:00:00.000Z" }, error: null }) }) }) }) } as any;
  const plan = await createAudioPlan(script, catalog);

  const fakeGenerator: AudioGenerator = async () => ({
    audio: new Uint8Array([1, 2, 3, 4]),
    contentType: "audio/mpeg",
  });

  const generated = await generateAudioPlan(plan, fakeGenerator, catalog);

  if (generated.length !== 8) {
    throw new Error(`TEST FAILED: audios esperados: 8, obtenidos: ${generated.length}`);
  }

  if (generated.some((item) => item.audio.length === 0)) {
    throw new Error("TEST FAILED: existe audio vacío");
  }

  if (generated.some((item) => item.contentType !== "audio/mpeg")) {
    throw new Error("TEST FAILED: tipo de audio incorrecto");
  }

  console.log("TEST PASSED: generador de audio por plan");
  console.log({
    generatedItems: generated.length,
    totalBytes: generated.reduce((total, item) => total + item.audio.length, 0),
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
