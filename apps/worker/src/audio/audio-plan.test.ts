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
  const plan = createAudioPlan(script);

  if (plan.length !== 8) {
    throw new Error(`TEST FAILED: elementos esperados: 8, obtenidos: ${plan.length}`);
  }

  if (plan.some((item) => !item.voiceId || !item.text)) {
    throw new Error("TEST FAILED: plan con datos incompletos");
  }

  console.log("TEST PASSED: plan de audio creado");
  console.log({ items: plan.length });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});