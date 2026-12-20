import { LocalScriptGenerator } from "./script-adapter.js";
import { normalizeNewsItem } from "./news.js";

async function main() {
  const news = normalizeNewsItem({
    sourceUrl: "https://example.com/script-inspection",
    headline: "Inspección de duración del guion",
    summary: "Resumen de prueba para revisar el texto generado.",
  });

  const script = await new LocalScriptGenerator().generate([news]);

  console.log({
    segments: script.segments.length,
    durationSeconds: script.segments.reduce(
      (total, segment) => total + segment.durationSeconds,
      0,
    ),
    characters: script.segments.reduce(
      (total, segment) => total + segment.text.length,
      0,
    ),
    textLengths: script.segments.map((segment) => segment.text.length),
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
