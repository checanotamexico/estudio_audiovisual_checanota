/**
 * Brand Book 2.2 Master Edition · Tokens, dimensiones mínimas, zonas seguras y gobernanza.
 * Fuente única de verdad para la aplicación web de MICHINOTICIERO by Checa Nota México.
 */

export const BRAND_VERSION = "2.2 Master Edition" as const;
export const ASSETS_VERSION = "v03" as const;

export const BRAND_COLORS = {
  azulNoche: "#132238",
  cremaPapel: "#F7F4EE",
  grisPizarra: "#2D3748",
  naranjaEditorial: "#FF6B2B",
  verdeVerificado: "#1E9E6A",
  naranjaTexto: "#C2410C",
  verdeTexto: "#157A52",
  verdeFondo12: "rgba(30, 158, 106, 0.12)",
} as const;

export type EditorialMode = "estandar" | "sobrio";

export type VerificationVerdict =
  | "Confirmada"
  | "Falsa"
  | "Engañosa"
  | "No concluyente";

/** Matriz cromática de veredictos ratificada (D05 · Brand Book 2.2 p. 16) */
export const VERDICT_STYLES: Record<
  VerificationVerdict,
  { textHex: string; label: string; description: string }
> = {
  Confirmada: {
    textHex: BRAND_COLORS.verdeTexto,
    label: "Confirmada",
    description: "Evidencia suficiente respalda la afirmación.",
  },
  Falsa: {
    textHex: BRAND_COLORS.grisPizarra,
    label: "Falsa",
    description: "Evidencia suficiente contradice la afirmación.",
  },
  Engañosa: {
    textHex: BRAND_COLORS.naranjaTexto,
    label: "Engañosa",
    description: "Elementos reales distorsionan hechos o contexto.",
  },
  "No concluyente": {
    textHex: BRAND_COLORS.grisPizarra,
    label: "No concluyente",
    description: "No existe evidencia suficiente para concluir.",
  },
};

/** Declaración institucional autorizada de transparencia de IA (D03 · Brand Book 2.2 p. 17) */
export const AI_TRANSPARENCY_STATEMENT =
  "MICHINOTICIERO utiliza personajes virtuales y herramientas de inteligencia artificial para la presentación y producción audiovisual de contenidos. La verificación de información, la supervisión editorial y la autorización final de publicación son responsabilidad humana." as const;

export const BRAND_DESCRIPTOR = "BY CHECA NOTA MÉXICO" as const;
export const BRAND_TAGLINE = "Periodismo serio, personalidad felina." as const;

/** Dimensiones mínimas recomendadas en pantalla (Brand Book 2.2 p. 5) */
export const BRAND_MIN_DIMENSIONS_PX = {
  isotipo: 36,
  cuadrado: 420,
  horizontal: 630,
} as const;

/** Zonas seguras oficiales por plantilla v03 (Brand Book 2.2 pp. 5, 11-14, 19) */
export const OFFICIAL_SAFE_ZONES = {
  pleca1080p: {
    width: 1920,
    height: 1080,
    panel: { x: 110, y: 845, w: 960, h: 136 },
    textSafeRightEstandar: 934,
  },
  cuadrado1080: {
    width: 1080,
    height: 1080,
    gridMargin: 72,
    safe: { minX: 72, minY: 72, maxX: 1008, maxY: 1008 },
  },
  vertical9x16: {
    width: 1080,
    height: 1920,
    reserveTop: 220,
    reserveRight: 160,
    reserveBottom: 400,
    reserveLeft: 72,
    safe: { minX: 72, minY: 220, maxX: 920, maxY: 1520 },
  },
  portadaYoutube: {
    width: 2560,
    height: 1440,
    safe: { x: 507, y: 508, w: 1546, h: 423 },
  },
} as const;

/** Rutas estáticas de los 13 activos SVG v03 validados */
export const BRAND_SVG_ASSETS = {
  "BB-01": "/brand/v03/01_Identidad/michinoticiero_isotipo_huella_512_v03.svg",
  "BB-02":
    "/brand/v03/01_Identidad/michinoticiero_isotipo_huella_positivo_512_v03.svg",
  "BB-03": "/brand/v03/01_Identidad/michinoticiero_logo_cuadrado_2400_v03.svg",
  "BB-04":
    "/brand/v03/01_Identidad/michinoticiero_logo_cuadrado_positivo_2400_v03.svg",
  "BB-05": "/brand/v03/01_Identidad/michinoticiero_logo_horizontal_2400_v03.svg",
  "BB-06":
    "/brand/v03/01_Identidad/michinoticiero_logo_horizontal_positivo_2400_v03.svg",
  "BB-07":
    "/brand/v03/02_Plantillas/michinoticiero_pleca_estandar_1920x1080_v03.svg",
  "BB-08":
    "/brand/v03/02_Plantillas/michinoticiero_pleca_sobria_1920x1080_v03.svg",
  "BB-09":
    "/brand/v03/02_Plantillas/michinoticiero_noticia_cuadrada_1080x1080_v03.svg",
  "BB-10":
    "/brand/v03/02_Plantillas/michinoticiero_ultima_hora_1080x1080_v03.svg",
  "BB-11":
    "/brand/v03/02_Plantillas/michinoticiero_dato_verificado_1080x1080_v03.svg",
  "BB-12":
    "/brand/v03/02_Plantillas/michinoticiero_vertical_9x16_1080x1920_v03.svg",
  "BB-13":
    "/brand/v03/02_Plantillas/michinoticiero_portada_youtube_2560x1440_v03.svg",
} as const;

export type BrandAssetId = keyof typeof BRAND_SVG_ASSETS;

export const GOVERNANCE_DECISIONS = {
  D01: { status: "Aprobada", summary: "Aprobación humana obligatoria" },
  D02: { status: "Autorizada", summary: "Activos SVG v03 trazados" },
  D03: { status: "Autorizada", summary: "Declaración de IA y ubicación de avisos" },
  D04: { status: "Aprobado", summary: "Character Book 1.0 (9 personajes)" },
  D05: { status: "Ratificada", summary: "Matriz cromática de veredictos" },
  D06: { status: "Aprobada", summary: "Política de rectificación y fuentes" },
  D07: {
    status: "Pendiente",
    summary:
      "Validación independiente de set, referencias visuales, voces, audio, miniaturas y Brisa Centella (CAT-09)",
  },
  D08: { status: "Aprobada", summary: "Uso comercial y protección de marca" },
  D09: { status: "Asignado", summary: "Custodia asignada a Héctor Manuel" },
} as const;
