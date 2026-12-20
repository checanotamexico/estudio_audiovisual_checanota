import { normalizeNewsItem } from "./news.js";
import {
  LocalScriptGenerator,
  SCRIPT_PROMPT_VERSION,
} from "./script-adapter.js";
import { validateScript } from "./script.js";

async function main() {
  const news = normalizeNewsItem({
    sourceUrl: "https://example.com/noticia-prueba",
    headline: "Noticia principal de prueba",
    summary: "Resumen verificado de la noticia.",
  });

  const generator = new LocalScriptGenerator();
  const script = await generator.generate([news]);

  validateScript(script);

  if (script.version !== SCRIPT_PROMPT_VERSION) {
    throw new Error("TEST FAILED: prompt version mismatch");
  }

  console.log("TEST PASSED: adaptador de guion funcional");
  console.log({
    version: script.version,
    segments: script.segments.length,
    durationSeconds: script.segments.reduce(
      (total, segment) => total + segment.durationSeconds,
      0,
    ),
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});