import { LocalScriptGenerator } from "../pipeline/script-adapter.js";
import { normalizeNewsItem } from "../pipeline/news.js";
import { createRenderManifest } from "./manifest.js";

async function main() {
  const news = normalizeNewsItem({
    sourceUrl: "https://example.com/render-test",
    headline: "Prueba de manifiesto 720p",
    summary: "Resumen de prueba.",
  });

  const script = await new LocalScriptGenerator().generate([news]);
  const manifest = createRenderManifest(script);

  if (manifest.width !== 1280 || manifest.height !== 720) {
    throw new Error("TEST FAILED: resolución incorrecta");
  }

  if (manifest.fps !== 30) {
    throw new Error("TEST FAILED: FPS incorrectos");
  }

  if (manifest.durationSeconds !== 900) {
    throw new Error("TEST FAILED: duración incorrecta");
  }

  if (manifest.segments.length !== 5) {
    throw new Error("TEST FAILED: segmentos incorrectos");
  }

  console.log("TEST PASSED: manifiesto de render 720p");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});