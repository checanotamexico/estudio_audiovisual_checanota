import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { OFFICIAL_SAFE_ZONES } from "../brand/brand-v2-2.js";

const execFileAsync = promisify(execFile);

export type DecodedFrameRgb = {
  width: number;
  height: number;
  rgb: Buffer;
};

/**
 * Decodifica un fotograma PNG/imagen real a buffer RGB24 usando FFmpeg/FFprobe.
 */
export async function decodeImageToRgb24(imagePath: string): Promise<DecodedFrameRgb> {
  const { stdout: probeOut } = await execFileAsync("ffprobe", [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "stream=width,height",
    "-of",
    "json",
    imagePath,
  ]);
  const parsed = JSON.parse(probeOut) as { streams?: Array<{ width: number; height: number }> };
  const stream = parsed.streams?.[0];
  if (!stream || !stream.width || !stream.height) {
    throw new Error(`PIXEL_QA_PROBE_FAILED: ${imagePath}`);
  }

  const { stdout } = await execFileAsync(
    "ffmpeg",
    ["-v", "error", "-i", imagePath, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
    { encoding: "buffer", maxBuffer: stream.width * stream.height * 3 + 1024 * 1024 },
  );

  const expectedLen = stream.width * stream.height * 3;
  if (stdout.length < expectedLen) {
    throw new Error(
      `PIXEL_QA_DECODE_SHORT: expected=${expectedLen}, got=${stdout.length} (${imagePath})`,
    );
  }

  return { width: stream.width, height: stream.height, rgb: stdout };
}

function relativeLuminanceRgb(r: number, g: number, b: number): number {
  const lin = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

/**
 * Escanea el 100% de los píxeles de un fotograma en modo sobrio y verifica
 * ausencia absoluta de Naranja Editorial (#FF6B2B) o tonos naranja saturados.
 */
export async function inspectSoberModePixels(imagePath: string): Promise<{
  passed: boolean;
  orangePixelCount: number;
  totalPixels: number;
}> {
  const { width, height, rgb } = await decodeImageToRgb24(imagePath);
  const totalPixels = width * height;
  let orangePixelCount = 0;

  for (let i = 0; i < totalPixels * 3; i += 3) {
    const r = rgb[i];
    const g = rgb[i + 1];
    const b = rgb[i + 2];
    // Detecta Naranja Editorial (#FF6B2B -> 255,107,43) y naranja saturado
    const isOrange = r >= 175 && g >= 50 && g <= 160 && b <= 95 && r - b >= 100;
    if (isOrange) orangePixelCount++;
  }

  return {
    passed: orangePixelCount === 0,
    orangePixelCount,
    totalPixels,
  };
}

/**
 * Escanea los márgenes exteriores prohibidos fuera de la zona segura oficial
 * del formato (detectando fugas de texto o recortes reales en píxeles).
 */
export async function inspectSafeZoneMarginsPixels(
  imagePath: string,
  format: keyof typeof OFFICIAL_SAFE_ZONES,
  tolerance = 14,
): Promise<{
  passed: boolean;
  leakedPixels: number;
  marginPixelsChecked: number;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}> {
  const { width, height, rgb } = await decodeImageToRgb24(imagePath);
  const spec = OFFICIAL_SAFE_ZONES[format];
  if (width !== spec.width || height !== spec.height) {
    throw new Error(
      `PIXEL_QA_DIMENSION_MISMATCH: expected=${spec.width}x${spec.height}, got=${width}x${height}`,
    );
  }
  const bounds = spec.safe;
  const bgR = rgb[0];
  const bgG = rgb[1];
  const bgB = rgb[2];

  let leakedPixels = 0;
  let marginPixelsChecked = 0;

  for (let y = 0; y < height; y++) {
    const outsideY = y < bounds.minY || y >= bounds.maxY;
    for (let x = 0; x < width; x++) {
      const outsideX = x < bounds.minX || x >= bounds.maxX;
      if (!outsideY && !outsideX) continue;
      marginPixelsChecked++;
      const idx = (y * width + x) * 3;
      const dr = Math.abs(rgb[idx] - bgR);
      const dg = Math.abs(rgb[idx + 1] - bgG);
      const db = Math.abs(rgb[idx + 2] - bgB);
      if (Math.max(dr, dg, db) > tolerance) {
        leakedPixels++;
      }
    }
  }

  return {
    passed: leakedPixels === 0,
    leakedPixels,
    marginPixelsChecked,
    bounds,
  };
}

/**
 * Mide el contraste sRGB real (WCAG 2.1) entre los píxeles de texto y fondo
 * efectivamente renderizados dentro de una región del fotograma.
 */
export async function measureRenderedRegionContrast(
  imagePath: string,
  region: { x: number; y: number; w: number; h: number },
): Promise<{
  contrastRatio: number;
  minLuminance: number;
  maxLuminance: number;
  passedAA: boolean;
}> {
  const { width, height, rgb } = await decodeImageToRgb24(imagePath);
  const x0 = Math.max(0, Math.floor(region.x));
  const y0 = Math.max(0, Math.floor(region.y));
  const x1 = Math.min(width, Math.ceil(region.x + region.w));
  const y1 = Math.min(height, Math.ceil(region.y + region.h));

  let minLum = 1;
  let maxLum = 0;

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = (y * width + x) * 3;
      const lum = relativeLuminanceRgb(rgb[idx], rgb[idx + 1], rgb[idx + 2]);
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
    }
  }

  const contrastRatio = Number(((maxLum + 0.05) / (minLum + 0.05)).toFixed(2));
  return {
    contrastRatio,
    minLuminance: Number(minLum.toFixed(4)),
    maxLuminance: Number(maxLum.toFixed(4)),
    passedAA: contrastRatio >= 4.5,
  };
}
