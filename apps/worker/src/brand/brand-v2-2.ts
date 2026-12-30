import { existsSync } from "node:fs";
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

/**
 * Resuelve la ruta raíz de packages/config/brand-v2.2 tanto desde src/ (tsx) como desde dist/ (tsc).
 */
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

export type BrandFontRole = "display" | "body" | "mono";

/**
 * Resuelve primero las fuentes TTF oficiales del repositorio v03 (Plus Jakarta Sans, Inter, JetBrains Mono)
 * y solo recurre a fuentes del sistema si no existen en el entorno.
 */
export function resolveBrandFontForFfmpeg(role: BrandFontRole = "display"): string | null {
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

  const fallbacks = [
    "C:/Windows/Fonts/arial.ttf",
    "C:/Windows/Fonts/segoeui.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
  ];

  for (const candidate of [...fontMap[role], ...fallbacks]) {
    if (existsSync(candidate)) {
      return candidate.replace(/\\/g, "/").replace(":", "\\:");
    }
  }
  return null;
}
