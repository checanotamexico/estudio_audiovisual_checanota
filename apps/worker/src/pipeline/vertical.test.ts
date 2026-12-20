import { createVerticalDraft } from "./vertical.js";

async function main() {
  const result = await createVerticalDraft([
    {
      sourceUrl: "https://example.com/noticia-vertical",
      headline: "Noticia de prueba del flujo vertical",
      summary: "Resumen verificado para el flujo vertical.",
      publishedAt: "2026-12-19T03:00:00-06:00",
      metadata: {
        source: "test",
      },
    },
  ]);

  if (result.news.length !== 1) {
    throw new Error("TEST FAILED: la noticia no fue normalizada");
  }

  if (result.script.segments.length !== 5) {
    throw new Error("TEST FAILED: el guion no tiene 5 segmentos");
  }

  if (result.promptVersion !== "script-v1") {
    throw new Error("TEST FAILED: versión de prompt incorrecta");
  }

  console.log("TEST PASSED: flujo noticia a guion funcional");
  console.log({
    news: result.news.length,
    segments: result.script.segments.length,
    promptVersion: result.promptVersion,
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});