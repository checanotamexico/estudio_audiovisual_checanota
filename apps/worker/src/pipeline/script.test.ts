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
      characters: ["Personaje 1", "Personaje 2"],
    },
    {
      number: 2,
      title: "Segmento 2",
      text: "Texto de prueba.",
      durationSeconds: 180,
      characters: ["Personaje 3", "Personaje 4"],
    },
    {
      number: 3,
      title: "Segmento 3",
      text: "Texto de prueba.",
      durationSeconds: 180,
      characters: ["Personaje 5", "Personaje 6"],
    },
    {
      number: 4,
      title: "Segmento 4",
      text: "Texto de prueba.",
      durationSeconds: 180,
      characters: ["Personaje 7"],
    },
    {
      number: 5,
      title: "Segmento 5",
      text: "Texto de prueba.",
      durationSeconds: 180,
      characters: ["Personaje 8"],
    },
  ],
};

validateScript(script);
console.log("TEST PASSED: guion válido");