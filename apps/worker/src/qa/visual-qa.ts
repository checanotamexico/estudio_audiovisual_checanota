import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  AI_TRANSPARENCY_STATEMENT,
  BRAND_COLORS,
  BRAND_MIN_DIMENSIONS_PX,
  OFFICIAL_SAFE_ZONES,
  resolveBrandRepoRoot,
  type EditorialMode,
} from "../brand/brand-v2-2.js";

export type ManifestAsset = {
  id: string;
  nombre: string;
  archivo: string;
  dimensiones_px: [number, number];
  viewBox: string;
  sha256: string;
  texto_editable: number;
  safe_xyxy: [number, number, number, number];
  campos_editables: string[];
};

export type ManifestFont = {
  archivo: string;
  nombre: string;
  sha256: string;
};

export type BrandManifest = {
  version: string;
  activos: ManifestAsset[];
  fuentes_ficheros: ManifestFont[];
};

export type ManifestIntegrityResult = {
  passed: boolean;
  checkedAssets: number;
  checkedFonts: number;
  errors: string[];
  assetHashes: Record<string, string>;
  fontHashes: Record<string, string>;
};

export function sha256Buffer(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`INVALID_HEX_COLOR: ${hex}`);
  }
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const linear = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

/** Calcula el ratio de contraste sRGB WCAG 2.1 redondeado a 2 decimales */
export function computeContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(parseHexToRgb(fgHex));
  const l2 = relativeLuminance(parseHexToRgb(bgHex));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function validateBrandContrastPair(
  fgHex: string,
  bgHex: string,
  level: "normal_aa" | "large_aa" = "normal_aa",
): { passed: boolean; ratio: number; required: number } {
  const ratio = computeContrastRatio(fgHex, bgHex);
  const required = level === "large_aa" ? 3.0 : 4.5;
  return { passed: ratio >= required, ratio, required };
}

export function validateMinimumLogoSize(
  variant: "isotipo" | "cuadrado" | "horizontal",
  widthPx: number,
): { passed: boolean; minRequiredPx: number; actualPx: number; error?: string } {
  const minRequiredPx = BRAND_MIN_DIMENSIONS_PX[variant];
  const passed = Number.isFinite(widthPx) && widthPx >= minRequiredPx;
  return {
    passed,
    minRequiredPx,
    actualPx: widthPx,
    error: passed
      ? undefined
      : `LOGO_BELOW_MIN_SIZE:${variant}(actual=${widthPx}px,min=${minRequiredPx}px)`,
  };
}

export function validateFormatSafeZones(
  format: keyof typeof OFFICIAL_SAFE_ZONES,
  elements: Array<{ name: string; x: number; y: number; w: number; h: number }>,
): { passed: boolean; violations: string[]; bounds: { minX: number; minY: number; maxX: number; maxY: number } } {
  const spec = OFFICIAL_SAFE_ZONES[format];
  const bounds = spec.safe;
  const violations: string[] = [];

  for (const el of elements) {
    const inside =
      el.x >= bounds.minX &&
      el.y >= bounds.minY &&
      el.x + el.w <= bounds.maxX &&
      el.y + el.h <= bounds.maxY;
    if (!inside) {
      violations.push(
        `safe_zone_violation:${format}:${el.name}(x=${el.x},y=${el.y},w=${el.w},h=${el.h},bounds=[${bounds.minX}..${bounds.maxX},${bounds.minY}..${bounds.maxY}])`,
      );
    }
  }

  return { passed: violations.length === 0, violations, bounds };
}

export function inspectTemplateCandidateSvg(
  svgContent: string,
  assetId: string,
): { passed: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!svgContent.includes("http://www.w3.org/2000/svg")) {
    errors.push("Namespace SVG incorrecto");
  }
  if (/<(?:script|foreignObject)\b/i.test(svgContent)) {
    errors.push("Elemento no permitido (script/foreignObject)");
  }
  if (/\son[a-z]+\s*=/i.test(svgContent)) {
    errors.push("Manejador de eventos no permitido");
  }
  if (/(?:xlink:)?href\s*=\s*["']https?:\/\//i.test(svgContent)) {
    errors.push("Recurso externo no permitido");
  }
  if (/@import\b|url\(\s*["']?https?:\/\//i.test(svgContent)) {
    errors.push("Importación externa no permitida");
  }

  // Verificar ausencia de guías visibles
  const guideRegex = /<[^>]*id=["'](?:guias-|guia-)[^"']*["'][^>]*>/gi;
  for (const match of svgContent.matchAll(guideRegex)) {
    const tag = match[0];
    if (!/display\s*[:=]\s*["']?none|visibility\s*[:=]\s*["']?hidden/i.test(tag)) {
      errors.push("Guías visibles");
      break;
    }
  }

  // Verificar ausencia de rótulo EJEMPLO visible
  const ejemploRegex = /<[^>]*id=["'](?:rotulo-ejemplo|fondo-ejemplo)["'][^>]*>/gi;
  for (const match of svgContent.matchAll(ejemploRegex)) {
    const tag = match[0];
    if (!/display\s*[:=]\s*["']?none|visibility\s*[:=]\s*["']?hidden/i.test(tag)) {
      errors.push("Rótulo EJEMPLO visible: no publicar");
      break;
    }
  }

  // Verificar ausencia de marcadores de demostración en nodos <text>
  const textRegex = /<text\b[^>]*>([\s\S]*?)<\/text>/gi;
  for (const match of svgContent.matchAll(textRegex)) {
    const fullTag = match[0];
    if (/display\s*[:=]\s*["']?none|visibility\s*[:=]\s*["']?hidden/i.test(fullTag)) {
      continue;
    }
    const inner = match[1].replace(/<[^>]+>/g, "").trim();
    if (
      /\[[^\]]+\]|\bEJEMPLO\b|\bde muestra\b|No publicar como noticia real|Sustituir (?:únicamente )?por/i.test(
        inner,
      )
    ) {
      errors.push(`Marcador de demostración en ${assetId}: "${inner.slice(0, 48)}"`);
    }
  }

  return { passed: errors.length === 0, errors };
}

export function verifyV03ManifestIntegrity(
  repoRoot = resolveBrandRepoRoot(),
): ManifestIntegrityResult {
  const manifestPath = resolve(repoRoot, "05_Validacion/manifest.json");
  if (!existsSync(manifestPath)) {
    return {
      passed: false,
      checkedAssets: 0,
      checkedFonts: 0,
      errors: [`MANIFEST_NOT_FOUND: ${manifestPath}`],
      assetHashes: {},
      fontHashes: {},
    };
  }

  const manifest = JSON.parse(
    readFileSync(manifestPath, "utf8"),
  ) as BrandManifest;
  const errors: string[] = [];
  const assetHashes: Record<string, string> = {};
  const fontHashes: Record<string, string> = {};

  for (const asset of manifest.activos) {
    const fullPath = resolve(repoRoot, asset.archivo);
    if (!existsSync(fullPath)) {
      errors.push(`${asset.id}: archivo ausente (${asset.archivo})`);
      continue;
    }
    const buf = readFileSync(fullPath);
    const actualSha = sha256Buffer(buf);
    assetHashes[asset.id] = actualSha;
    if (actualSha !== asset.sha256) {
      errors.push(`${asset.id}: SHA-256 no coincide (esperado=${asset.sha256}, actual=${actualSha})`);
    }

    const svg = buf.toString("utf8");
    const [expW, expH] = asset.dimensiones_px;
    if (
      !svg.includes(`width="${expW}"`) ||
      !svg.includes(`height="${expH}"`) ||
      !svg.includes(`viewBox="${asset.viewBox}"`)
    ) {
      errors.push(`${asset.id}: dimensiones o viewBox distintos de la plantilla maestra`);
    }

    if (/<(?:script|foreignObject)\b/i.test(svg)) {
      errors.push(`${asset.id}: elemento no permitido`);
    }
    if (/@import\b|url\(\s*["']?https?:\/\//i.test(svg)) {
      errors.push(`${asset.id}: importación externa no permitida`);
    }

    // Identidades BB-01..BB-06 deben estar 100% trazadas (sin text, rect, ellipse)
    if (/^BB-0[1-6]$/.test(asset.id)) {
      if (/<(?:text|rect|ellipse)\b/i.test(svg)) {
        errors.push(`${asset.id}: identidad no convertida totalmente a trazados`);
      }
    }
  }

  for (const font of manifest.fuentes_ficheros) {
    const fullPath = resolve(repoRoot, font.archivo);
    if (!existsSync(fullPath)) {
      errors.push(`FUENTE ausente: ${font.archivo}`);
      continue;
    }
    const actualSha = sha256Buffer(readFileSync(fullPath));
    fontHashes[font.archivo] = actualSha;
    if (actualSha !== font.sha256) {
      errors.push(`FUENTE SHA-256 no coincide: ${font.archivo}`);
    }
  }

  return {
    passed: errors.length === 0,
    checkedAssets: Object.keys(assetHashes).length,
    checkedFonts: Object.keys(fontHashes).length,
    errors,
    assetHashes,
    fontHashes,
  };
}

export function validateAiTransparencyNotice(text: string): boolean {
  return text.includes(AI_TRANSPARENCY_STATEMENT);
}

export function validateSoberModeCompliance(params: {
  editorialMode: EditorialMode;
  primaryCharacter: string;
  allowHumor: boolean;
  accentHexUsed: string;
  templateId: string;
}): { passed: boolean; violations: string[] } {
  if (params.editorialMode !== "sobrio") {
    return { passed: true, violations: [] };
  }
  const violations: string[] = [];
  if (params.primaryCharacter !== "anchor_01") {
    violations.push(
      `SOBER_MODE_CHARACTER_VIOLATION: solo Gatalina Ríos (anchor_01) autorizada, recibido=${params.primaryCharacter}`,
    );
  }
  if (params.allowHumor) {
    violations.push("SOBER_MODE_HUMOR_VIOLATION: humor debe estar deshabilitado");
  }
  if (
    params.accentHexUsed.toUpperCase() === BRAND_COLORS.naranjaEditorial.toUpperCase()
  ) {
    violations.push(
      "SOBER_MODE_COLOR_VIOLATION: Naranja Editorial #FF6B2B prohibido en modo sobrio",
    );
  }
  if (params.templateId === "BB-07") {
    violations.push("SOBER_MODE_TEMPLATE_VIOLATION: usar pleca BB-08 en lugar de BB-07");
  }
  return { passed: violations.length === 0, violations };
}
