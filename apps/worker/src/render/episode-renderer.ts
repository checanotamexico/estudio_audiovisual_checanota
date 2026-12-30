import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import {
  FFMPEG_BRAND_COLORS,
  OFFICIAL_SAFE_ZONES,
  VERDICT_FFMPEG_COLORS,
  resolveBrandFontForFfmpeg,
  type EditorialMode,
  type VerificationVerdict,
} from "../brand/brand-v2-2.js";

const execFileAsync = promisify(execFile);

export type RenderProfile = "720p" | "1080p" | "square" | "vertical";
export type TemplateKind =
  | "pleca"
  | "noticia_cuadrada"
  | "ultima_hora"
  | "dato_verificado"
  | "vertical_9x16";

export type EpisodeRenderInput = {
  audioPath: string;
  outputPath: string;
  durationSeconds: number;
  profile?: RenderProfile;
  editorialMode?: EditorialMode;
  templateKind?: TemplateKind;
  verdict?: VerificationVerdict;
  category?: string;
  sourceLabel?: string;
  backgroundPath?: string;
  characterLoopPath?: string;
  headline?: string;
  characterLabel?: string;
  characterRole?: string;
  /** Compatibilidad histórica: isMourning=true fuerza editorialMode="sobrio" */
  isMourning?: boolean;
};

export type EpisodeRenderResult = {
  outputPath: string;
  artifactSha256: string;
  width: number;
  height: number;
  fps: number;
  profile: RenderProfile;
  editorialMode: EditorialMode;
  templateId: "BB-07" | "BB-08" | "BB-09" | "BB-10" | "BB-11" | "BB-12";
};

function escapeDrawtext(text: string, maxLen = 78): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "")
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export async function computeFileSha256(filePath: string): Promise<string> {
  const buffer = await readFile(filePath);
  return createHash("sha256").update(buffer).digest("hex");
}

function resolveDimensions(profile: RenderProfile): { width: number; height: number } {
  switch (profile) {
    case "1080p":
      return { width: 1920, height: 1080 };
    case "square":
      return { width: 1080, height: 1080 };
    case "vertical":
      return { width: 1080, height: 1920 };
    case "720p":
    default:
      return { width: 1280, height: 720 };
  }
}

function resolveTemplateId(
  profile: RenderProfile,
  mode: EditorialMode,
  templateKind?: TemplateKind,
): EpisodeRenderResult["templateId"] {
  if (profile === "vertical" || templateKind === "vertical_9x16") return "BB-12";
  if (profile === "square") {
    if (templateKind === "ultima_hora") return "BB-10";
    if (templateKind === "dato_verificado") return "BB-11";
    return "BB-09";
  }
  return mode === "sobrio" ? "BB-08" : "BB-07";
}

export async function renderEpisode(
  input: EpisodeRenderInput,
): Promise<EpisodeRenderResult> {
  if (!Number.isFinite(input.durationSeconds) || input.durationSeconds <= 0) {
    throw new Error("RENDER_INVALID: duration must be positive");
  }

  const profile: RenderProfile = input.profile ?? "720p";
  const editorialMode: EditorialMode =
    input.isMourning || input.editorialMode === "sobrio" ? "sobrio" : "estandar";
  const isSober = editorialMode === "sobrio";
  const templateId = resolveTemplateId(profile, editorialMode, input.templateKind);

  const { width, height } = resolveDimensions(profile);

  const displayFont = resolveBrandFontForFfmpeg("display");
  const bodyFont = resolveBrandFontForFfmpeg("body") ?? displayFont;
  const monoFont = resolveBrandFontForFfmpeg("mono") ?? bodyFont;

  const safeHeadline = escapeDrawtext(
    input.headline ?? "MICHINOTICIERO - EDICION DIARIA",
    72,
  );
  const safeCharacter = escapeDrawtext(
    input.characterLabel ?? "Gatalina Rios",
    44,
  );
  const safeRole = escapeDrawtext(
    input.characterRole ?? "Conductora principal - Michinoticiero by Checa Nota Mexico",
    68,
  );
  const safeCategory = escapeDrawtext(input.category ?? "INFORMATIVO", 28);
  const safeSource = escapeDrawtext(
    input.sourceLabel ?? "Fuente verificada - Checa Nota Mexico",
    64,
  );

  // Canvas base según plantilla oficial Brand Book 2.2
  let baseBgColor: string = isSober
    ? FFMPEG_BRAND_COLORS.azulNocheSobrio
    : FFMPEG_BRAND_COLORS.azulNoche;
  if (templateId === "BB-09" || templateId === "BB-11") {
    baseBgColor = FFMPEG_BRAND_COLORS.cremaPapel;
  } else if (templateId === "BB-10") {
    baseBgColor = isSober
      ? FFMPEG_BRAND_COLORS.grisPizarra
      : FFMPEG_BRAND_COLORS.naranjaEditorial;
  }

  const hasCustomBg = Boolean(
    input.backgroundPath && existsSync(input.backgroundPath),
  );
  const hasCharacterLoop = Boolean(
    input.characterLoopPath && existsSync(input.characterLoopPath),
  );

  const args: string[] = ["-y"];

  if (hasCustomBg && input.backgroundPath) {
    args.push("-loop", "1", "-i", input.backgroundPath);
  } else {
    args.push(
      "-f",
      "lavfi",
      "-i",
      `color=c=${baseBgColor}:s=${width}x${height}:r=30`,
    );
  }

  if (hasCharacterLoop && input.characterLoopPath) {
    args.push("-stream_loop", "-1", "-i", input.characterLoopPath);
  }

  args.push("-i", input.audioPath);

  const audioInputIdx = hasCharacterLoop ? 2 : 1;

  const filters: string[] = [
    `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},fps=30[bg]`,
  ];

  let currentVideo = "[bg]";

  if (profile === "720p" || profile === "1080p") {
    // Escala oficial respecto a lienzo maestro 1920x1080 (BB-07 / BB-08)
    const s = profile === "1080p" ? 1 : 2 / 3;
    const charSize = Math.round(620 * s);
    const boxW = Math.round(600 * s);
    const boxH = Math.round(520 * s);
    const boxX = Math.round((width - boxW) / 2);
    const boxY = Math.round(140 * s);

    if (hasCharacterLoop) {
      filters.push(
        `[1:v]scale=${charSize}:${charSize}:force_original_aspect_ratio=decrease[char]`,
      );
      filters.push(
        `${currentVideo}[char]overlay=(W-w)/2:(H-h)/2-${Math.round(40 * s)}[stage]`,
      );
      currentVideo = "[stage]";
    } else {
      const stageColor = isSober ? "0x1a2638@0.92" : "0x1b2e4b@0.92";
      filters.push(
        `${currentVideo}drawbox=x=${boxX}:y=${boxY}:w=${boxW}:h=${boxH}:color=${stageColor}:t=fill[stage]`,
      );
      currentVideo = "[stage]";
    }

    // Pleca oficial BB-07 (estándar) o BB-08 (sobria): x=110, y=845, w=960, h=136 en 1920x1080
    const pleca = OFFICIAL_SAFE_ZONES[profile].pleca;
    const accentW = Math.round(12 * s);
    const accentColor = isSober
      ? FFMPEG_BRAND_COLORS.grisPizarra
      : FFMPEG_BRAND_COLORS.naranjaEditorial;
    const panelBg = isSober
      ? `${FFMPEG_BRAND_COLORS.grisPizarra}@0.96`
      : `${FFMPEG_BRAND_COLORS.azulNoche}@0.94`;
    const wmX = Math.round(1690 * s);
    const wmY = Math.round(54 * s);

    const graphicChain = [
      `${currentVideo}drawbox=x=${pleca.x}:y=${pleca.y}:w=${pleca.w}:h=${pleca.h}:color=${panelBg}:t=fill`,
      `drawbox=x=${pleca.x}:y=${pleca.y}:w=${accentW}:h=${pleca.h}:color=${accentColor}:t=fill`,
    ];

    if (displayFont && bodyFont && monoFont) {
      graphicChain.push(
        `drawtext=fontfile='${displayFont}':text='${safeCharacter}':x=${pleca.x + Math.round(34 * s)}:y=${pleca.y + Math.round(24 * s)}:fontsize=${Math.round(40 * s)}:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}`,
        `drawtext=fontfile='${bodyFont}':text='${safeRole}':x=${pleca.x + Math.round(34 * s)}:y=${pleca.y + Math.round(78 * s)}:fontsize=${Math.round(22 * s)}:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}@0.88`,
        `drawtext=fontfile='${monoFont}':text='MICHINOTICIERO':x=${wmX}:y=${wmY}:fontsize=${Math.round(18 * s)}:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}@0.42`,
      );
      if (input.headline) {
        graphicChain.push(
          `drawtext=fontfile='${bodyFont}':text='${safeHeadline}':x=${Math.round(110 * s)}:y=${Math.round(54 * s)}:fontsize=${Math.round(24 * s)}:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}@0.92`,
        );
      }
    }
    filters.push(`${graphicChain.join(",")}[outv]`);
  } else if (profile === "square") {
    // Formatos editoriales cuadrados 1080x1080 (retícula interna 72px: BB-09, BB-10, BB-11)
    const m = OFFICIAL_SAFE_ZONES.square.gridMargin; // 72
    const innerW = width - m * 2; // 936
    const graphicChain: string[] = [];

    if (templateId === "BB-10") {
      // Alerta última hora: fondo Naranja Editorial + texto Azul Noche (5.63:1 AA)
      const textFg = isSober
        ? FFMPEG_BRAND_COLORS.cremaPapel
        : FFMPEG_BRAND_COLORS.azulNoche;
      const badgeBg = isSober
        ? FFMPEG_BRAND_COLORS.azulNoche
        : FFMPEG_BRAND_COLORS.azulNoche;
      graphicChain.push(
        `${currentVideo}drawbox=x=${m}:y=${m}:w=320:h=54:color=${badgeBg}:t=fill`,
        `drawbox=x=${m}:y=860:w=${innerW}:h=4:color=${textFg}:t=fill`,
      );
      if (displayFont && bodyFont && monoFont) {
        graphicChain.push(
          `drawtext=fontfile='${monoFont}':text='ULTIMA HORA':x=${m + 20}:y=${m + 14}:fontsize=24:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}`,
          `drawtext=fontfile='${displayFont}':text='${safeHeadline}':x=${m}:y=220:fontsize=46:fontcolor=${textFg}`,
          `drawtext=fontfile='${bodyFont}':text='${safeSource}':x=${m}:y=760:fontsize=24:fontcolor=${textFg}`,
          `drawtext=fontfile='${displayFont}':text='MICHINOTICIERO - BY CHECA NOTA MEXICO':x=${m}:y=920:fontsize=22:fontcolor=${textFg}`,
        );
      }
    } else if (templateId === "BB-11") {
      // Dato verificado: fondo Crema Papel + banda Verde Verificado con texto Azul Noche (4.68:1 AA) + veredicto D05
      const verdict: VerificationVerdict = input.verdict ?? "Confirmada";
      const verdictColor = VERDICT_FFMPEG_COLORS[verdict];
      graphicChain.push(
        `${currentVideo}drawbox=x=${m}:y=${m}:w=360:h=56:color=${FFMPEG_BRAND_COLORS.verdeVerificado}:t=fill`,
        `drawbox=x=${m}:y=420:w=${innerW}:h=120:color=0xEDE8DF:t=fill`,
        `drawbox=x=${m}:y=420:w=10:h=120:color=${verdictColor}:t=fill`,
      );
      if (displayFont && bodyFont && monoFont) {
        graphicChain.push(
          `drawtext=fontfile='${monoFont}':text='DATO VERIFICADO':x=${m + 20}:y=${m + 15}:fontsize=24:fontcolor=${FFMPEG_BRAND_COLORS.azulNoche}`,
          `drawtext=fontfile='${displayFont}':text='${safeHeadline}':x=${m}:y=210:fontsize=38:fontcolor=${FFMPEG_BRAND_COLORS.azulNoche}`,
          `drawtext=fontfile='${displayFont}':text='VEREDICTO - ${escapeDrawtext(verdict.toUpperCase(), 24)}':x=${m + 28}:y=462:fontsize=36:fontcolor=${verdictColor}`,
          `drawtext=fontfile='${bodyFont}':text='${safeSource}':x=${m}:y=760:fontsize=22:fontcolor=${FFMPEG_BRAND_COLORS.grisPizarra}`,
          `drawtext=fontfile='${displayFont}':text='MICHINOTICIERO - BY CHECA NOTA MEXICO':x=${m}:y=940:fontsize=22:fontcolor=${FFMPEG_BRAND_COLORS.azulNoche}`,
        );
      }
    } else {
      // Noticia cuadrada BB-09: Crema Papel + espacio de imagen Azul Noche (936x420)
      const accentBar = isSober
        ? FFMPEG_BRAND_COLORS.grisPizarra
        : FFMPEG_BRAND_COLORS.naranjaEditorial;
      graphicChain.push(
        `${currentVideo}drawbox=x=${m}:y=${m}:w=${innerW}:h=420:color=${FFMPEG_BRAND_COLORS.azulNoche}:t=fill`,
        `drawbox=x=${m}:y=900:w=${innerW}:h=4:color=${accentBar}:t=fill`,
      );
      if (displayFont && bodyFont && monoFont) {
        graphicChain.push(
          `drawtext=fontfile='${monoFont}':text='${safeCategory}':x=${m}:y=528:fontsize=20:fontcolor=${isSober ? FFMPEG_BRAND_COLORS.grisPizarra : FFMPEG_BRAND_COLORS.naranjaTexto}`,
          `drawtext=fontfile='${displayFont}':text='${safeHeadline}':x=${m}:y=574:fontsize=38:fontcolor=${FFMPEG_BRAND_COLORS.azulNoche}`,
          `drawtext=fontfile='${bodyFont}':text='${safeSource}':x=${m}:y=780:fontsize=22:fontcolor=${FFMPEG_BRAND_COLORS.grisPizarra}`,
          `drawtext=fontfile='${displayFont}':text='MICHINOTICIERO - BY CHECA NOTA MEXICO':x=${m}:y=932:fontsize=22:fontcolor=${FFMPEG_BRAND_COLORS.azulNoche}`,
        );
      }
    }
    filters.push(`${graphicChain.join(",")}[outv]`);
  } else {
    // Vertical 9:16 1080x1920 (BB-12): reserva superior 220px, derecha 160px, inferior 400px, izquierda 72px
    const safe = OFFICIAL_SAFE_ZONES.vertical.safe;
    const safeW = safe.maxX - safe.minX; // 848
    const accentColor = isSober
      ? FFMPEG_BRAND_COLORS.grisPizarra
      : FFMPEG_BRAND_COLORS.naranjaEditorial;

    const graphicChain = [
      `${currentVideo}drawbox=x=${safe.minX}:y=340:w=${safeW}:h=620:color=0x1b2e4b@0.92:t=fill`,
      `drawbox=x=${safe.minX}:y=1020:w=12:h=260:color=${accentColor}:t=fill`,
    ];
    if (displayFont && bodyFont && monoFont) {
      graphicChain.push(
        `drawtext=fontfile='${displayFont}':text='MICHINOTICIERO':x=${safe.minX}:y=${safe.minY + 12}:fontsize=30:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}`,
        `drawtext=fontfile='${monoFont}':text='BY CHECA NOTA MEXICO':x=${safe.minX}:y=${safe.minY + 52}:fontsize=18:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}@0.82`,
        `drawtext=fontfile='${monoFont}':text='${safeCategory}':x=${safe.minX + 28}:y=1030:fontsize=22:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}@0.85`,
        `drawtext=fontfile='${displayFont}':text='${safeHeadline}':x=${safe.minX + 28}:y=1075:fontsize=38:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}`,
        `drawtext=fontfile='${bodyFont}':text='${safeSource}':x=${safe.minX + 28}:y=1215:fontsize=22:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}@0.82`,
      );
    }
    filters.push(`${graphicChain.join(",")}[outv]`);
  }

  args.push(
    "-filter_complex",
    filters.join(";"),
    "-map",
    "[outv]",
    "-map",
    `${audioInputIdx}:a:0`,
    "-t",
    String(input.durationSeconds),
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-ar",
    "48000",
    "-shortest",
    input.outputPath,
  );

  await execFileAsync("ffmpeg", args);

  const artifactSha256 = await computeFileSha256(input.outputPath);

  return {
    outputPath: input.outputPath,
    artifactSha256,
    width,
    height,
    fps: 30,
    profile,
    editorialMode,
    templateId,
  };
}
