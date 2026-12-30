import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import {
  FFMPEG_BRAND_COLORS,
  OFFICIAL_SAFE_ZONES,
  VALID_VERDICTS,
  VERDICT_FFMPEG_COLORS,
  resolveBrandFontForFfmpeg,
  resolveBrandIdentityPng,
  wrapTextStrict,
  writeUtf8TextFile,
  type EditorialMode,
  type VerificationVerdict,
} from "../brand/brand-v2-2.js";

const execFileAsync = promisify(execFile);

export type RenderProfile = "720p" | "1080p" | "square" | "vertical" | "youtube_banner";
export type TemplateKind =
  | "pleca"
  | "noticia_cuadrada"
  | "ultima_hora"
  | "dato_verificado"
  | "vertical_9x16"
  | "portada_youtube";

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
  /** Si true, exige activos aprobados reales (sin cajas provisionales ni rótulos de prueba). */
  publishable?: boolean;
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
  templateId: "BB-07" | "BB-08" | "BB-09" | "BB-10" | "BB-11" | "BB-12" | "BB-13";
  brandAssetsUsed: string[];
  usedProvisionalStage: boolean;
};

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
    case "youtube_banner":
      return { width: 2560, height: 1440 };
    case "720p":
    default:
      return { width: 1280, height: 720 };
  }
}

/**
 * Valida estrictamente la compatibilidad entre perfil de resolución y plantilla oficial.
 * Rechaza cualquier combinación incompatible (p. ej. square + vertical_9x16).
 */
export function resolveAndValidateTemplate(
  profile: RenderProfile,
  mode: EditorialMode,
  templateKind?: TemplateKind,
): EpisodeRenderResult["templateId"] {
  if (profile === "720p" || profile === "1080p") {
    if (templateKind && templateKind !== "pleca") {
      throw new Error(
        `RENDER_TEMPLATE_PROFILE_MISMATCH: profile="${profile}" solo acepta templateKind="pleca", recibido="${templateKind}"`,
      );
    }
    return mode === "sobrio" ? "BB-08" : "BB-07";
  }

  if (profile === "square") {
    const kind = templateKind ?? "noticia_cuadrada";
    if (kind === "noticia_cuadrada") return "BB-09";
    if (kind === "ultima_hora") return "BB-10";
    if (kind === "dato_verificado") return "BB-11";
    throw new Error(
      `RENDER_TEMPLATE_PROFILE_MISMATCH: profile="square" solo acepta noticia_cuadrada|ultima_hora|dato_verificado, recibido="${kind}"`,
    );
  }

  if (profile === "vertical") {
    const kind = templateKind ?? "vertical_9x16";
    if (kind !== "vertical_9x16") {
      throw new Error(
        `RENDER_TEMPLATE_PROFILE_MISMATCH: profile="vertical" solo acepta templateKind="vertical_9x16", recibido="${kind}"`,
      );
    }
    return "BB-12";
  }

  if (profile === "youtube_banner") {
    const kind = templateKind ?? "portada_youtube";
    if (kind !== "portada_youtube") {
      throw new Error(
        `RENDER_TEMPLATE_PROFILE_MISMATCH: profile="youtube_banner" solo acepta templateKind="portada_youtube", recibido="${kind}"`,
      );
    }
    return "BB-13";
  }

  throw new Error(`RENDER_UNSUPPORTED_PROFILE: ${String(profile)}`);
}

const PROVISIONAL_TEXT_REGEX =
  /\[[^\]]+\]|\bEJEMPLO\b|\bde muestra\b|\bSIMULACRO\b|\bPRUEBA INTERNA\b|No publicar como noticia real|Sustituir (?:únicamente )?por/i;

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
  const templateId = resolveAndValidateTemplate(profile, editorialMode, input.templateKind);

  // Regla editorial: nunca asignar veredicto favorable ni "Fuente verificada" por defecto
  if (templateId === "BB-11") {
    if (!input.verdict || !VALID_VERDICTS.includes(input.verdict)) {
      throw new Error(
        `RENDER_MISSING_VERDICT: plantilla BB-11 requiere veredicto explícito (${VALID_VERDICTS.join(" | ")})`,
      );
    }
  }

  const requiresSource =
    templateId === "BB-09" ||
    templateId === "BB-10" ||
    templateId === "BB-11" ||
    templateId === "BB-12";
  const trimmedSource = input.sourceLabel?.trim() ?? "";
  if (requiresSource && !trimmedSource) {
    throw new Error(
      `RENDER_MISSING_SOURCE: plantilla ${templateId} requiere sourceLabel explícito (no se asigna "Fuente verificada" por defecto)`,
    );
  }

  const hasCustomBg = Boolean(input.backgroundPath && existsSync(input.backgroundPath));
  const hasCharacterLoop = Boolean(
    input.characterLoopPath && existsSync(input.characterLoopPath),
  );
  const usedProvisionalStage =
    (profile === "720p" || profile === "1080p") && (!hasCustomBg || !hasCharacterLoop);

  if (input.publishable) {
    if (usedProvisionalStage) {
      throw new Error(
        "RENDER_PROVISIONAL_ASSETS_FORBIDDEN: salida publicable requiere backgroundPath y characterLoopPath aprobados",
      );
    }
    const textFields = [
      input.headline,
      input.characterLabel,
      input.characterRole,
      input.sourceLabel,
      input.category,
    ].filter((v): v is string => typeof v === "string");
    for (const tf of textFields) {
      if (PROVISIONAL_TEXT_REGEX.test(tf)) {
        throw new Error(
          `RENDER_PROVISIONAL_TEXT_FORBIDDEN: contenido provisional detectado en salida publicable ("${tf.slice(0, 48)}")`,
        );
      }
    }
  }

  const { width, height } = resolveDimensions(profile);
  const displayFont = resolveBrandFontForFfmpeg("display");
  const bodyFont = resolveBrandFontForFfmpeg("body");
  const monoFont = resolveBrandFontForFfmpeg("mono");

  const isotipoNegPng = resolveBrandIdentityPng("BB-01");
  const logoHorizNegPng = resolveBrandIdentityPng("BB-05");
  const logoHorizPosPng = resolveBrandIdentityPng("BB-06");

  // Envolver textos en UTF-8 preservando acentos y rechazando desbordamientos
  const rawHeadline = input.headline?.trim() || "MICHINOTICIERO · Edición diaria";
  const rawCharacter = input.characterLabel?.trim() || "Gatalina Ríos";
  const rawRole =
    input.characterRole?.trim() ||
    "Conductora principal · Michinoticiero by Checa Nota México";
  const rawCategory = (input.category?.trim() || "INFORMATIVO").toUpperCase();

  let wrappedHeadline: string;
  if (profile === "vertical") {
    wrappedHeadline = wrapTextStrict(rawHeadline, 30, 3, "headline");
  } else if (profile === "square") {
    wrappedHeadline = wrapTextStrict(rawHeadline, 34, 2, "headline");
  } else if (profile === "youtube_banner") {
    wrappedHeadline = wrapTextStrict(
      input.headline?.trim() || "Periodismo serio, personalidad felina · Información verificada",
      68,
      1,
      "lema",
    );
  } else {
    wrappedHeadline = wrapTextStrict(rawHeadline, 54, 2, "headline");
  }

  const wrappedCharacter = wrapTextStrict(rawCharacter, 34, 1, "characterLabel");
  const wrappedRole = wrapTextStrict(rawRole, 62, 1, "characterRole");
  const wrappedCategory = wrapTextStrict(rawCategory, 28, 1, "category");
  const wrappedSource = trimmedSource
    ? wrapTextStrict(trimmedSource, profile === "vertical" ? 44 : 56, 2, "sourceLabel")
    : "";

  const textTmpDir = mkdtempSync(join(tmpdir(), "michi-drawtext-"));

  try {
    const headlineTxt = writeUtf8TextFile(textTmpDir, "headline.txt", wrappedHeadline);
    const charTxt = writeUtf8TextFile(textTmpDir, "character.txt", wrappedCharacter);
    const roleTxt = writeUtf8TextFile(textTmpDir, "role.txt", wrappedRole);
    const categoryTxt = writeUtf8TextFile(textTmpDir, "category.txt", wrappedCategory);
    const sourceTxt = wrappedSource
      ? writeUtf8TextFile(textTmpDir, "source.txt", wrappedSource)
      : "";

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

    const brandOverlayPng =
      templateId === "BB-09" || templateId === "BB-10" || templateId === "BB-11"
        ? logoHorizPosPng
        : templateId === "BB-12" || templateId === "BB-13"
          ? logoHorizNegPng
          : isotipoNegPng;

    const brandAssetsUsed = [brandOverlayPng];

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

    args.push("-loop", "1", "-i", brandOverlayPng);
    args.push("-i", input.audioPath);

    const brandInputIdx = hasCharacterLoop ? 2 : 1;
    const audioInputIdx = hasCharacterLoop ? 3 : 2;

    const filters: string[] = [
      `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},fps=30[bg]`,
    ];

    let currentVideo = "[bg]";

    if (profile === "720p" || profile === "1080p") {
      const s = profile === "1080p" ? 1 : 2 / 3;
      const charSize = Math.round(620 * s);
      const boxW = Math.round(600 * s);
      const boxH = Math.round(520 * s);
      const boxX = Math.round((width - boxW) / 2);
      const boxY = Math.round(140 * s);

      if (hasCharacterLoop) {
        filters.push(
          `[1:v]scale=${charSize}:${charSize}:force_original_aspect_ratio=decrease[char]`,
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

      // Marca de agua oficial BB-01 (huella Crema Papel en esquina superior derecha al 38% en estándar; omitida en sobrio)
      if (!isSober) {
        const wmSize = Math.round(78 * s);
        const wmX = Math.round(1740 * s);
        const wmY = Math.round(54 * s);
        filters.push(
          `[${brandInputIdx}:v]scale=${wmSize}:${wmSize},format=rgba,colorchannelmixer=aa=0.38[wm]`,
          `${currentVideo}[wm]overlay=${wmX}:${wmY}[stage_wm]`,
        );
        currentVideo = "[stage_wm]";
      }

      const pleca = OFFICIAL_SAFE_ZONES[profile].pleca;
      const accentW = Math.round(12 * s);
      const accentColor = isSober
        ? FFMPEG_BRAND_COLORS.grisPizarra
        : FFMPEG_BRAND_COLORS.naranjaEditorial;
      const panelBg = isSober
        ? `${FFMPEG_BRAND_COLORS.grisPizarra}@0.96`
        : `${FFMPEG_BRAND_COLORS.azulNoche}@0.94`;

      const graphicChain = [
        `${currentVideo}drawbox=x=${pleca.x}:y=${pleca.y}:w=${pleca.w}:h=${pleca.h}:color=${panelBg}:t=fill`,
        `drawbox=x=${pleca.x}:y=${pleca.y}:w=${accentW}:h=${pleca.h}:color=${accentColor}:t=fill`,
        `drawtext=fontfile='${displayFont}':textfile='${charTxt}':x=${pleca.x + Math.round(34 * s)}:y=${pleca.y + Math.round(22 * s)}:fontsize=${Math.round(38 * s)}:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}`,
        `drawtext=fontfile='${bodyFont}':textfile='${roleTxt}':x=${pleca.x + Math.round(34 * s)}:y=${pleca.y + Math.round(76 * s)}:fontsize=${Math.round(20 * s)}:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}@0.88`,
      ];

      if (input.headline) {
        graphicChain.push(
          `drawtext=fontfile='${displayFont}':textfile='${headlineTxt}':x=${Math.round(110 * s)}:y=${Math.round(54 * s)}:fontsize=${Math.round(26 * s)}:line_spacing=${Math.round(6 * s)}:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}@0.94`,
        );
      }

      filters.push(`${graphicChain.join(",")}[outv]`);
    } else if (profile === "square") {
      const m = OFFICIAL_SAFE_ZONES.square.gridMargin; // 72
      const innerW = width - m * 2; // 936

      // Firma institucional oficial v03 (BB-06 logotipo horizontal positivo) dentro de la retícula 72px
      filters.push(
        `[${brandInputIdx}:v]scale=320:-1[brand_sig]`,
        `${currentVideo}[brand_sig]overlay=${m}:908[sq_branded]`,
      );
      currentVideo = "[sq_branded]";

      const graphicChain: string[] = [];

      if (templateId === "BB-10") {
        const textFg = isSober
          ? FFMPEG_BRAND_COLORS.cremaPapel
          : FFMPEG_BRAND_COLORS.azulNoche;
        const badgeTxt = writeUtf8TextFile(textTmpDir, "badge.txt", "ÚLTIMA HORA");
        graphicChain.push(
          `${currentVideo}drawbox=x=${m}:y=${m}:w=300:h=54:color=${FFMPEG_BRAND_COLORS.azulNoche}:t=fill`,
          `drawbox=x=${m}:y=878:w=${innerW}:h=4:color=${textFg}:t=fill`,
          `drawtext=fontfile='${monoFont}':textfile='${badgeTxt}':x=${m + 22}:y=${m + 14}:fontsize=24:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}`,
          `drawtext=fontfile='${displayFont}':textfile='${headlineTxt}':x=${m}:y=220:fontsize=44:line_spacing=12:fontcolor=${textFg}`,
          `drawtext=fontfile='${bodyFont}':textfile='${sourceTxt}':x=${m}:y=740:fontsize=22:line_spacing=8:fontcolor=${textFg}`,
        );
      } else if (templateId === "BB-11") {
        const verdict = input.verdict!;
        const verdictColor = VERDICT_FFMPEG_COLORS[verdict];
        const badgeTxt = writeUtf8TextFile(textTmpDir, "badge.txt", "DATO VERIFICADO");
        const verdictTxt = writeUtf8TextFile(
          textTmpDir,
          "verdict.txt",
          `VEREDICTO · ${verdict.toUpperCase()}`,
        );
        graphicChain.push(
          `${currentVideo}drawbox=x=${m}:y=${m}:w=340:h=56:color=${FFMPEG_BRAND_COLORS.verdeVerificado}:t=fill`,
          `drawbox=x=${m}:y=430:w=${innerW}:h=120:color=0xEDE8DF:t=fill`,
          `drawbox=x=${m}:y=430:w=10:h=120:color=${verdictColor}:t=fill`,
          `drawtext=fontfile='${monoFont}':textfile='${badgeTxt}':x=${m + 20}:y=${m + 15}:fontsize=24:fontcolor=${FFMPEG_BRAND_COLORS.azulNoche}`,
          `drawtext=fontfile='${displayFont}':textfile='${headlineTxt}':x=${m}:y=200:fontsize=38:line_spacing=10:fontcolor=${FFMPEG_BRAND_COLORS.azulNoche}`,
          `drawtext=fontfile='${displayFont}':textfile='${verdictTxt}':x=${m + 28}:y=470:fontsize=34:fontcolor=${verdictColor}`,
          `drawtext=fontfile='${bodyFont}':textfile='${sourceTxt}':x=${m}:y=740:fontsize=22:line_spacing=8:fontcolor=${FFMPEG_BRAND_COLORS.grisPizarra}`,
        );
      } else {
        const accentBar = isSober
          ? FFMPEG_BRAND_COLORS.grisPizarra
          : FFMPEG_BRAND_COLORS.naranjaEditorial;
        graphicChain.push(
          `${currentVideo}drawbox=x=${m}:y=${m}:w=${innerW}:h=410:color=${FFMPEG_BRAND_COLORS.azulNoche}:t=fill`,
          `drawbox=x=${m}:y=882:w=${innerW}:h=4:color=${accentBar}:t=fill`,
          `drawtext=fontfile='${monoFont}':textfile='${categoryTxt}':x=${m}:y=516:fontsize=20:fontcolor=${isSober ? FFMPEG_BRAND_COLORS.grisPizarra : FFMPEG_BRAND_COLORS.naranjaTexto}`,
          `drawtext=fontfile='${displayFont}':textfile='${headlineTxt}':x=${m}:y=560:fontsize=38:line_spacing=10:fontcolor=${FFMPEG_BRAND_COLORS.azulNoche}`,
          `drawtext=fontfile='${bodyFont}':textfile='${sourceTxt}':x=${m}:y=760:fontsize=22:line_spacing=8:fontcolor=${FFMPEG_BRAND_COLORS.grisPizarra}`,
        );
      }

      filters.push(`${graphicChain.join(",")}[outv]`);
    } else if (profile === "vertical") {
      // BB-12: 1080x1920 · zona segura estricta (72, 220) a (920, 1520)
      const safe = OFFICIAL_SAFE_ZONES.vertical.safe;
      const safeW = safe.maxX - safe.minX; // 848
      const accentColor = isSober
        ? FFMPEG_BRAND_COLORS.grisPizarra
        : FFMPEG_BRAND_COLORS.naranjaEditorial;

      filters.push(
        `[${brandInputIdx}:v]scale=340:-1[brand_vert]`,
        `${currentVideo}[brand_vert]overlay=${safe.minX}:${safe.minY}[vert_branded]`,
      );
      currentVideo = "[vert_branded]";

      const graphicChain = [
        `${currentVideo}drawbox=x=${safe.minX}:y=350:w=${safeW}:h=600:color=0x1b2e4b@0.92:t=fill`,
        `drawbox=x=${safe.minX}:y=1010:w=12:h=340:color=${accentColor}:t=fill`,
        `drawtext=fontfile='${monoFont}':textfile='${categoryTxt}':x=${safe.minX + 28}:y=1020:fontsize=22:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}@0.85`,
        `drawtext=fontfile='${displayFont}':textfile='${headlineTxt}':x=${safe.minX + 28}:y=1066:fontsize=36:line_spacing=12:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}`,
        `drawtext=fontfile='${bodyFont}':textfile='${sourceTxt}':x=${safe.minX + 28}:y=1270:fontsize=22:line_spacing=8:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}@0.85`,
      ];
      filters.push(`${graphicChain.join(",")}[outv]`);
    } else {
      // BB-13: Portada YouTube 2560x1440 · área segura universal 1546x423 (507, 508) a (2053, 931)
      filters.push(
        `[${brandInputIdx}:v]scale=960:-1[brand_yt]`,
        `${currentVideo}[brand_yt]overlay=(W-w)/2:548[yt_branded]`,
      );
      currentVideo = "[yt_branded]";
      const graphicChain = [
        `${currentVideo}drawtext=fontfile='${bodyFont}':textfile='${headlineTxt}':x=(w-text_w)/2:y=870:fontsize=28:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}@0.90`,
      ];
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
      brandAssetsUsed,
      usedProvisionalStage,
    };
  } finally {
    rmSync(textTmpDir, { recursive: true, force: true });
  }
}
