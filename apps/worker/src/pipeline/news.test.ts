import { normalizeNewsItem } from "./news.js";

const input = {
  sourceUrl: "https://example.com/noticia-1",
  headline: "Noticia de prueba",
  summary: "Resumen de prueba",
  publishedAt: "2026-12-19T03:00:00-06:00",
  metadata: {
    category: "local",
  },
};

const first = normalizeNewsItem(input);
const second = normalizeNewsItem(input);

if (first.contentHash !== second.contentHash) {
  throw new Error("TEST FAILED: el hash no es determinista");
}

if (!/^[0-9a-f]{64}$/.test(first.contentHash)) {
  throw new Error("TEST FAILED: el hash no tiene formato SHA-256");
}

if (first.publishedAt !== "2026-12-19T09:00:00.000Z") {
  throw new Error("TEST FAILED: la fecha no se normalizó correctamente");
}

console.log("TEST PASSED: noticia normalizada correctamente");
console.log(first);