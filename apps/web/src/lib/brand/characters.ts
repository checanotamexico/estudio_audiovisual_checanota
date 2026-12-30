/**
 * Catálogo oficial de 9 personajes · Character Book 1.0 / Brand Book 2.2 Master Edition.
 * Preserva las claves históricas (anchor_01..narrator_01) e integra CAT-09 (Brisa Centella)
 * sin inventar voice_id ni cerrar D07.
 */

export interface OfficialCharacterProfile {
  catCode:
    | "CAT-01"
    | "CAT-02"
    | "CAT-03"
    | "CAT-04"
    | "CAT-05"
    | "CAT-06"
    | "CAT-07"
    | "CAT-08"
    | "CAT-09";
  legacyKey: string;
  slug: string;
  name: string;
  role: string;
  section: string;
  voiceId: string | null;
  voiceStatus: "registrada_pendiente_d07" | "pendiente_sin_id_d07";
  allowTragic: boolean;
  soberWardrobeNote: string;
  catchphrase: string;
  editorialLimits: string;
  d07PendingNote: string;
}

export const OFFICIAL_CHARACTERS_V2_2: readonly OfficialCharacterProfile[] = [
  {
    catCode: "CAT-01",
    legacyKey: "anchor_01",
    slug: "anchor_01",
    name: "Gatalina Ríos",
    role: "Conductora principal",
    section: "Notas serias y resumen del día",
    voiceId: "pxGHiVl2LzEGISY8DEjS",
    voiceStatus: "registrada_pendiente_d07",
    allowTragic: true,
    soberWardrobeNote:
      "Saco Azul Noche #132238, blusa negra, sin prendedor ni aros llamativos; pleca BB-08.",
    catchphrase: "Miau-tención, México.",
    editorialLimits:
      "Conducción principal; única voz autorizada en notas trágicas y alertas de protección civil en modo sobrio.",
    d07PendingNote: "Validación audiovisual de set, sincronía labial y audio final (D07).",
  },
  {
    catCode: "CAT-02",
    legacyKey: "reporter_01",
    slug: "reporter_01",
    name: "Michi Reportero",
    role: "Reporte de calle",
    section: "Marchas, baches, filas, inauguraciones y mercados",
    voiceId: "vS8gx61s3wgJ2GfbZS9e",
    voiceStatus: "registrada_pendiente_d07",
    allowTragic: false,
    soberWardrobeNote:
      "No aparece en notas trágicas, violencia ni emergencias (las da Gatalina).",
    catchphrase: "¡Aquí, en vivo y con bigotes!",
    editorialLimits:
      "Cobertura de calle; preguntas equitativas y protección de personas vulnerables.",
    d07PendingNote: "Rotular micrófono y boina en postproducción; validar muestra D07.",
  },
  {
    catCode: "CAT-03",
    legacyKey: "analyst_01",
    slug: "analyst_01",
    name: "Lic. Garras",
    role: "Análisis político",
    section: "Política, gobierno, presupuestos, leyes y elecciones",
    voiceId: "a15741q1YXGyUPWVqhnI",
    voiceStatus: "registrada_pendiente_d07",
    allowTragic: false,
    soberWardrobeNote:
      "No aparece en notas trágicas. En notas serias de su sección mantiene vestuario base sin frase firma.",
    catchphrase: "Aquí hay gato encerrado.",
    editorialLimits:
      "Análisis político y de presupuestos; fuentes primarias y neutralidad; sin credenciales jurídicas reales.",
    d07PendingNote: "Confirmar diferenciación de voz respecto a Don Ronroneo (D07).",
  },
  {
    catCode: "CAT-04",
    legacyKey: "comic_01",
    slug: "comic_01",
    name: "Michelle Michi",
    role: "Espectáculos",
    section: "Farándula, redes sociales, conciertos, series y tendencias",
    voiceId: "xEghm3A7XnMx6PRjNkrq",
    voiceStatus: "registrada_pendiente_d07",
    allowTragic: false,
    soberWardrobeNote:
      "No aparece en notas trágicas; ante muerte o enfermedad de celebridad informa Gatalina.",
    catchphrase: "El chisme, con pelos y bigotes.",
    editorialLimits:
      "Espectáculos y tendencias; verificar rumores y respetar privacidad.",
    d07PendingNote: "Confirmar referencia maestra de retrato y muestra de voz (D07).",
  },
  {
    catCode: "CAT-05",
    legacyKey: "guest_01",
    slug: "guest_01",
    name: "Don Ronroneo",
    role: "Cultura y vida regional",
    section: "Comida, tradiciones, mercados, historia local y canasta básica",
    voiceId: "dcJb2yl7Kmp8FyWq8nON",
    voiceStatus: "registrada_pendiente_d07",
    allowTragic: false,
    soberWardrobeNote:
      "No aparece en notas trágicas. En notas serias de precios mantiene vestuario base sin muletilla.",
    catchphrase: "¡En mis tiempos, mijo…!",
    editorialLimits:
      "Cultura y precios regionales (INEGI/Profeco); separar nostalgia y leyenda de evidencia.",
    d07PendingNote: "Diferenciar timbre y ritmo frente a Lic. Garras (D07).",
  },
  {
    catCode: "CAT-06",
    legacyKey: "narrator_01",
    slug: "narrator_01",
    name: "La Checadora",
    role: "Verificación de datos",
    section: "Dato verificado y desmentido",
    voiceId: "HZFCxk6ltvlvoqHUkt7C",
    voiceStatus: "registrada_pendiente_d07",
    allowTragic: false,
    soberWardrobeNote:
      "No aparece en notas trágicas; desmentidos sobrios sin sello animado ni muletilla.",
    catchphrase: "Antes de compartir, ¡checa la nota!",
    editorialLimits:
      "Verificar afirmaciones, no personas; aplicar veredictos ratificados D05 (Confirmada, Falsa, Engañosa, No concluyente).",
    d07PendingNote: "Ajustar ritmo de locución y homologación de sellos (D07).",
  },
  {
    catCode: "CAT-07",
    legacyKey: "anchor_02",
    slug: "anchor_02",
    name: "Madame Miaurora",
    role: "Clima / horóscopo",
    section: "Horóscopo felino (entretenimiento) y apoyo de clima según ficha",
    voiceId: "QJPdSXYrFtHhXDnDxHFA",
    voiceStatus: "registrada_pendiente_d07",
    allowTragic: false,
    soberWardrobeNote:
      "No aparece en alertas de protección civil ni notas trágicas (las da Gatalina).",
    catchphrase: "Las nubes y los astros no mienten… casi.",
    editorialLimits:
      "El horóscopo debe rotularse siempre como entretenimiento; sin teatro ante alertas.",
    d07PendingNote:
      "Corregir lectura de acotaciones en grabación y ratificar división Brisa/Madame (D07).",
  },
  {
    catCode: "CAT-08",
    legacyKey: "reporter_02",
    slug: "reporter_02",
    name: "Mimoso",
    role: "Deportes",
    section: "Liga MX, Selección, box, lucha libre y deporte de barrio",
    voiceId: "8ATCrd1TLpRypiJABl8g",
    voiceStatus: "registrada_pendiente_d07",
    allowTragic: false,
    soberWardrobeNote:
      "No aparece en notas trágicas, lesiones graves ni violencia en estadios (las da Gatalina).",
    catchphrase: "¡Gooool… y que tiemble el arenero!",
    editorialLimits:
      "Deportes; datos confirmados, neutralidad deportiva y respeto de derechos de terceros.",
    d07PendingNote: "Validar neutralidad de utilería y mezcla de voz (D07).",
  },
  {
    catCode: "CAT-09",
    legacyKey: "meteorology_01",
    slug: "meteorology_01",
    name: "Brisa Centella",
    role: "Meteorología",
    section: "Pronóstico factual, mapas satelitales y recomendaciones prácticas",
    voiceId: null,
    voiceStatus: "pendiente_sin_id_d07",
    allowTragic: false,
    soberWardrobeNote:
      "No aparece en notas trágicas ni alertas graves de protección civil (las da Gatalina).",
    catchphrase: "¡Que ni la lluvia ni los nubarrones apaguen tu brillo hoy!",
    editorialLimits:
      "Meteorología con mapas y datos reales (SMN). Alertas graves corresponden a Gatalina.",
    d07PendingNote:
      "PENDIENTE D07: resolver vestuario, paleta HEX, set, ID y prompt de voz. NO inventar ID.",
  },
] as const;

export const OFFICIAL_CHARACTER_BY_CODE = new Map(
  OFFICIAL_CHARACTERS_V2_2.map((c) => [c.catCode, c]),
);

export const OFFICIAL_CHARACTER_BY_KEY = new Map(
  OFFICIAL_CHARACTERS_V2_2.map((c) => [c.legacyKey, c]),
);
