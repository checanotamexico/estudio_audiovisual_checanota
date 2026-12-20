import { evaluateNewsItem } from "./editorial-evaluator.js";
import { isPastEditorialCutoff } from "./editorial-schedule.js";
import { buildGeminiRules } from "./gemini-script-adapter.js";

const localItem = evaluateNewsItem({
  sourceUrl: "https://edomex.gob.mx",
  headline: "Obras de movilidad avanzan en San Mateo Atenco y Toluca",
  summary: "Autoridades estatales presentaron el avance vial para el Valle de Toluca.",
  publishedAt: "2026-12-20T03:00:00-06:00",
});

if (localItem.evaluation.region !== "local_edomex") {
  throw new Error(`TEST FAILED: expected local_edomex, got ${localItem.evaluation.region}`);
}

if (localItem.evaluation.isMourning !== false || localItem.evaluation.editorialScore < 90) {
  throw new Error("TEST FAILED: unexpected score or mourning flag on local news");
}

const mourningItem = evaluateNewsItem({
  sourceUrl: "https://ejemplo.mx",
  headline: "Fallece destacado cronista cultural en Toluca tras accidente vial",
  summary: "La comunidad cultural decretó luto por el deceso.",
});

if (!mourningItem.evaluation.isMourning || mourningItem.evaluation.tone !== "sobrio") {
  throw new Error("TEST FAILED: mourning detection failed");
}

const rules = buildGeminiRules([localItem, mourningItem]);
if (!rules.some((r) => r.includes("ALERTA LUCTUOSA ACTIVA"))) {
  throw new Error("TEST FAILED: Gemini rules missing mourning directive");
}

const beforeCutoff = new Date("2026-12-20T10:15:00.000Z");
const atCutoff = new Date("2026-12-20T10:30:00.000Z");

if (isPastEditorialCutoff(beforeCutoff) !== false) {
  throw new Error("TEST FAILED: 04:15 CST should not trigger cutoff");
}
if (isPastEditorialCutoff(atCutoff) !== true) {
  throw new Error("TEST FAILED: 04:30 CST must trigger cutoff");
}

console.log("TEST PASSED: evaluacion editorial, regionalizacion, luto y corte 04:30");
