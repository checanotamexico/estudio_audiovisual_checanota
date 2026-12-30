import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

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
} as const;

export const FFMPEG_BRAND_COLORS = {
  azulNoche: "0x132238",
  azulNocheSobrio: "0x0d1726",
  cremaPapel: "0xF7F4EE",
  grisPizarra: "0x2D3748",
  naranjaEditorial: "0xFF6B2B",
  verdeVerificado: "0x1E9E6A",
  naranjaTexto: "0xC2410C",
  verdeTexto: "0x157A52",
} as const;

export type EditorialMode = "estandar" | "sobrio";
export type VerificationVerdict =
  | "Confirmada"
  | "Falsa"
  | "Engañosa"
  | "No concluyente";

export const VALID_VERDICTS: readonly VerificationVerdict[] = [
  "Confirmada",
  "Falsa",
  "Engañosa",
  "No concluyente",
] as const;

export const VERDICT_FFMPEG_COLORS: Record<VerificationVerdict, string> = {
  Confirmada: FFMPEG_BRAND_COLORS.verdeTexto,
  Falsa: FFMPEG_BRAND_COLORS.grisPizarra,
  Engañosa: FFMPEG_BRAND_COLORS.naranjaTexto,
  "No concluyente": FFMPEG_BRAND_COLORS.grisPizarra,
};

export const AI_TRANSPARENCY_STATEMENT =
  "MICHINOTICIERO utiliza personajes virtuales y herramientas de inteligencia artificial para la presentación y producción audiovisual de contenidos. La verificación de información, la supervisión editorial y la autorización final de publicación son responsabilidad humana." as const;

export const BRAND_MIN_DIMENSIONS_PX = {
  isotipo: 36,
  cuadrado: 420,
  horizontal: 630,
} as const;

export const OFFICIAL_SAFE_ZONES = {
  "720p": {
    width: 1280,
    height: 720,
    pleca: { x: 73, y: 563, w: 640, h: 91 },
    safe: { minX: 64, minY: 36, maxX: 1216, maxY: 684 },
  },
  "1080p": {
    width: 1920,
    height: 1080,
    pleca: { x: 110, y: 845, w: 960, h: 136 },
    safe: { minX: 96, minY: 54, maxX: 1824, maxY: 1026 },
  },
  square: {
    width: 1080,
    height: 1080,
    gridMargin: 72,
    safe: { minX: 72, minY: 72, maxX: 1008, maxY: 1008 },
  },
  vertical: {
    width: 1080,
    height: 1920,
    reserveTop: 220,
    reserveRight: 160,
    reserveBottom: 400,
    reserveLeft: 72,
    safe: { minX: 72, minY: 220, maxX: 920, maxY: 1520 },
  },
  youtube_banner: {
    width: 2560,
    height: 1440,
    safe: { minX: 507, minY: 508, maxX: 2053, maxY: 931 },
  },
} as const;

export function resolveBrandRepoRoot(): string {
  const candidates = [
    resolve(__dirname, "../../../../packages/config/brand-v2.2"),
    resolve(__dirname, "../../../../../packages/config/brand-v2.2"),
    resolve(process.cwd(), "packages/config/brand-v2.2"),
    resolve(process.cwd(), "../../packages/config/brand-v2.2"),
  ];
  for (const c of candidates) {
    if (existsSync(resolve(c, "05_Validacion/manifest.json"))) {
      return c;
    }
  }
  return candidates[0];
}

export function resolveBrandFontsDir(): string {
  return resolve(resolveBrandRepoRoot(), "03_Fuentes/TTF");
}

export function escapeFfmpegFilterPath(filePath: string): string {
  return filePath.replace(/\\/g, "/").replace(":", "\\:").replace(/'/g, "\\'");
}

export type BrandFontRole = "display" | "body" | "mono";

/**
 * Resuelve estrictamente las fuentes TTF oficiales v03 (Plus Jakarta Sans, Inter, JetBrains Mono).
 * Nunca sustituye silenciosamente por Arial en flujo de marca.
 */
export function resolveBrandFontForFfmpeg(role: BrandFontRole = "display"): string {
  const repoRoot = resolveBrandRepoRoot();
  const fontMap: Record<BrandFontRole, string[]> = {
    display: [
      resolve(repoRoot, "03_Fuentes/TTF/PlusJakartaSans-ExtraBold.ttf"),
      resolve(repoRoot, "03_Fuentes/TTF/PlusJakartaSans-Bold.ttf"),
    ],
    body: [
      resolve(repoRoot, "03_Fuentes/TTF/Inter-VariableFont_opsz,wght.ttf"),
      resolve(repoRoot, "03_Fuentes/TTF/PlusJakartaSans-Bold.ttf"),
    ],
    mono: [
      resolve(repoRoot, "03_Fuentes/TTF/JetBrainsMono-Bold.ttf"),
      resolve(repoRoot, "03_Fuentes/TTF/JetBrainsMono-Medium.ttf"),
    ],
  };

  for (const candidate of fontMap[role]) {
    if (existsSync(candidate)) {
      return escapeFfmpegFilterPath(candidate);
    }
  }
  throw new Error(`BRAND_FONT_MISSING: no se encontró fuente TTF oficial v03 para rol "${role}"`);
}

export type IdentityAssetId = "BB-01" | "BB-02" | "BB-03" | "BB-04" | "BB-05" | "BB-06";

const IDENTITY_PNG_FILES: Record<IdentityAssetId, string> = {
  "BB-01": "01_Identidad_PNG/michinoticiero_isotipo_huella_512_v03.png",
  "BB-02": "01_Identidad_PNG/michinoticiero_isotipo_huella_positivo_512_v03.png",
  "BB-03": "01_Identidad_PNG/michinoticiero_logo_cuadrado_2400_v03.png",
  "BB-04": "01_Identidad_PNG/michinoticiero_logo_cuadrado_positivo_2400_v03.png",
  "BB-05": "01_Identidad_PNG/michinoticiero_logo_horizontal_2400_v03.png",
  "BB-06": "01_Identidad_PNG/michinoticiero_logo_horizontal_positivo_2400_v03.png",
};

/**
 * Resuelve el maestro PNG RGBA de 32 bits generado desde el SVG oficial v03 (Brand Book 2.2 p. 12).
 */
export function resolveBrandIdentityPng(id: IdentityAssetId): string {
  const fullPath = resolve(resolveBrandRepoRoot(), IDENTITY_PNG_FILES[id]);
  if (!existsSync(fullPath)) {
    throw new Error(`BRAND_ASSET_MISSING: falta maestro PNG RGBA v03 para ${id} (${fullPath})`);
  }
  return fullPath;
}

/**
 * Envuelve texto preservando el 100% de acentos y signos en español (UTF-8).
 * Rechaza desbordamientos en lugar de truncar silenciosamente o recortar a la derecha.
 */
export function wrapTextStrict(
  rawText: string,
  maxCharsPerLine: number,
  maxLines: number,
  fieldName: string,
): string {
  const clean = rawText.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  if (!clean) {
    throw new Error(`RENDER_TEXT_EMPTY: campo "${fieldName}" no puede estar vacío`);
  }

  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    if (word.length > maxCharsPerLine) {
      throw new Error(
        `RENDER_TEXT_OVERFLOW: palabra "${word}" excede ancho máximo (${maxCharsPerLine} chars) en "${fieldName}"`,
      );
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  if (lines.length > maxLines) {
    throw new Error(
      `RENDER_TEXT_OVERFLOW: campo "${fieldName}" requiere ${lines.length} líneas (máximo permitido: ${maxLines} líneas de ${maxCharsPerLine} caracteres)`,
    );
  }

  return lines.join("\n");
}

/**
 * Escribe texto UTF-8 en un archivo temporal para drawtext=textfile=... preservando acentos,
 * signos de puntuación (dos puntos, comillas, signos de interrogación) y saltos de línea.
 */
export function writeUtf8TextFile(dir: string, filename: string, content: string): string {
  const fullPath = resolve(dir, filename);
  writeFileSync(fullPath, content, "utf8");
  return escapeFfmpegFilterPath(fullPath);
}
