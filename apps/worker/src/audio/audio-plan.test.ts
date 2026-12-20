import { LocalScriptGenerator } from "../pipeline/script-adapter.js";
import { normalizeNewsItem } from "../pipeline/news.js";
import { createAudioPlan } from "./audio-plan.js";

async function main() {
  const news = normalizeNewsItem({
    sourceUrl: "https://example.com/audio-plan",
    headline: "Prueba de plan de audio",
    summary: "Resumen de prueba.",
  });

  const script = await new LocalScriptGenerator().generate([news]);
  const catalog = { from: () => ({ select: () => ({ eq: (_field: string, key: string) => ({ maybeSingle: async () => ({ data: { character_key: key, voice_id: `test-${key}`, model_id: "test-model", is_active: true, validated_at: "2026-12-20T00:00:00.000Z" }, error: null }) }) }) }) } as any;
  const plan = await createAudioPlan(script, catalog);

  if (plan.length !== 8) {
    throw new Error(`TEST FAILED: elementos esperados: 8, obtenidos: ${plan.length}`);
  }

  if (plan.some((item) => !item.voiceId || !item.text)) {
    throw new Error("TEST FAILED: plan con datos incompletos");
  }

  if (plan.some((item) => !script.segments[item.segmentNumber - 1].dialogue.some((line) => line.character === item.character && line.text === item.text))) {
    throw new Error("TEST FAILED: línea asignada al personaje incorrecto");
  }

  console.log("TEST PASSED: plan de audio creado");
  console.log({ items: plan.length });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
