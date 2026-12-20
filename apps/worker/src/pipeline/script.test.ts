import { validateScript, type EpisodeScript } from "./script.js";

const script: EpisodeScript = {
  version: "script-v1",
  title: "Edición de prueba",
  segments: [
    {
      number: 1,
      title: "Segmento 1",
      text: "Texto de prueba.",
      durationSeconds: 180,
      characters: ["anchor_01", "anchor_02"], dialogue: [{ character: "anchor_01", text: "Línea uno." }, { character: "anchor_02", text: "Línea dos." }],
    },
    {
      number: 2,
      title: "Segmento 2",
      text: "Texto de prueba.",
      durationSeconds: 180,
      characters: ["reporter_01", "reporter_02"], dialogue: [{ character: "reporter_01", text: "Línea tres." }, { character: "reporter_02", text: "Línea cuatro." }],
    },
    {
      number: 3,
      title: "Segmento 3",
      text: "Texto de prueba.",
      durationSeconds: 180,
      characters: ["analyst_01", "comic_01"], dialogue: [{ character: "analyst_01", text: "Línea cinco." }, { character: "comic_01", text: "Línea seis." }],
    },
    {
      number: 4,
      title: "Segmento 4",
      text: "Texto de prueba.",
      durationSeconds: 180,
      characters: ["guest_01"], dialogue: [{ character: "guest_01", text: "Línea siete." }],
    },
    {
      number: 5,
      title: "Segmento 5",
      text: "Texto de prueba.",
      durationSeconds: 180,
      characters: ["narrator_01"], dialogue: [{ character: "narrator_01", text: "Línea ocho." }],
    },
  ],
};

validateScript(script);
console.log("TEST PASSED: guion válido");
