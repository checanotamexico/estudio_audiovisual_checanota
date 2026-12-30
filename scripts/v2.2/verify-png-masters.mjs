#!/usr/bin/env node
/**
 * Verifica los 6 maestros PNG RGBA de 32 bits (BB-01..BB-06) en
 * packages/config/brand-v2.2/01_Identidad_PNG/ contra los SVG oficiales v03,
 * sus dimensiones, canal alfa RGBA y los hashes oficiales de 05_Validacion/SHA256SUMS.txt.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const PAIRS = [
  {
    id: "BB-01",
    svg: "01_Identidad/michinoticiero_isotipo_huella_512_v03.svg",
    png: "01_Identidad_PNG/michinoticiero_isotipo_huella_512_v03.png",
    officialPreviewKey: "04_Previews_PNG/michinoticiero_isotipo_huella_512_v03.png",
    expectedW: 512,
    expectedH: 512,
  },
  {
    id: "BB-02",
    svg: "01_Identidad/michinoticiero_isotipo_huella_positivo_512_v03.svg",
    png: "01_Identidad_PNG/michinoticiero_isotipo_huella_positivo_512_v03.png",
    officialPreviewKey: "04_Previews_PNG/michinoticiero_isotipo_huella_positivo_512_v03.png",
    expectedW: 512,
    expectedH: 512,
  },
  {
    id: "BB-03",
    svg: "01_Identidad/michinoticiero_logo_cuadrado_2400_v03.svg",
    png: "01_Identidad_PNG/michinoticiero_logo_cuadrado_2400_v03.png",
    officialPreviewKey: "04_Previews_PNG/michinoticiero_logo_cuadrado_2400_v03.png",
    expectedW: 2400,
    expectedH: 2400,
  },
  {
    id: "BB-04",
    svg: "01_Identidad/michinoticiero_logo_cuadrado_positivo_2400_v03.svg",
    png: "01_Identidad_PNG/michinoticiero_logo_cuadrado_positivo_2400_v03.png",
    officialPreviewKey: "04_Previews_PNG/michinoticiero_logo_cuadrado_positivo_2400_v03.png",
    expectedW: 2400,
    expectedH: 2400,
  },
  {
    id: "BB-05",
    svg: "01_Identidad/michinoticiero_logo_horizontal_2400_v03.svg",
    png: "01_Identidad_PNG/michinoticiero_logo_horizontal_2400_v03.png",
    officialPreviewKey: "04_Previews_PNG/michinoticiero_logo_horizontal_2400_v03.png",
    expectedW: 2400,
    expectedH: 750,
  },
  {
    id: "BB-06",
    svg: "01_Identidad/michinoticiero_logo_horizontal_positivo_2400_v03.svg",
    png: "01_Identidad_PNG/michinoticiero_logo_horizontal_positivo_2400_v03.png",
    officialPreviewKey: "04_Previews_PNG/michinoticiero_logo_horizontal_positivo_2400_v03.png",
    expectedW: 2400,
    expectedH: 750,
  },
];

function sha256(p) {
  return createHash("sha256").update(readFileSync(p)).digest("hex");
}

async function main() {
  const pkgRoot = resolve(process.cwd(), "packages/config/brand-v2.2");
  const officialSumsRaw = readFileSync(resolve(pkgRoot, "05_Validacion/SHA256SUMS.txt"), "utf8");
  const officialSums = new Map();
  for (const line of officialSumsRaw.split(/\r?\n/)) {
    const m = line.match(/^([a-f0-9]{64})\s+(.+)$/);
    if (m) officialSums.set(m[2].trim(), m[1]);
  }

  const results = [];
  const pngShaLines = [];
  const errors = [];

  for (const item of PAIRS) {
    const svgPath = resolve(pkgRoot, item.svg);
    const pngPath = resolve(pkgRoot, item.png);
    const svgSha = sha256(svgPath);
    const pngSha = sha256(pngPath);
    const expectedSvgSha = officialSums.get(item.svg);
    const expectedPngSha = officialSums.get(item.officialPreviewKey);

    const { stdout } = await execFileAsync("ffprobe", [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=width,height,pix_fmt",
      "-of",
      "json",
      pngPath,
    ]);
    const st = JSON.parse(stdout).streams?.[0];
    const dimsOk = st?.width === item.expectedW && st?.height === item.expectedH;
    const alphaOk = typeof st?.pix_fmt === "string" && st.pix_fmt.includes("rgba");
    const svgMatch = svgSha === expectedSvgSha;
    const pngMatch = pngSha === expectedPngSha;

    if (!dimsOk) errors.push(`${item.id}: dimensiones PNG inválidas (${st?.width}x${st?.height})`);
    if (!alphaOk) errors.push(`${item.id}: sin canal alfa RGBA (${st?.pix_fmt})`);
    if (!svgMatch) errors.push(`${item.id}: SVG SHA-256 no coincide con oficial`);
    if (!pngMatch) errors.push(`${item.id}: PNG SHA-256 no coincide con render Inkscape v03 oficial`);

    results.push({
      id: item.id,
      svgFile: item.svg,
      svgSha256: svgSha,
      svgMatchesOfficialV03: svgMatch,
      pngFile: item.png,
      pngSha256: pngSha,
      pngMatchesOfficialInkscapeV03: pngMatch,
      width: st?.width,
      height: st?.height,
      pixFmt: st?.pix_fmt,
      alphaChannelPreserved: alphaOk,
    });
    pngShaLines.push(`${pngSha}  ${item.png}`);
  }

  writeFileSync(
    resolve(pkgRoot, "01_Identidad_PNG/SHA256SUMS.txt"),
    `${pngShaLines.join("\n")}\n`,
  );
  writeFileSync(
    resolve(process.cwd(), "docs/homologacion-v2.2/evidencias-render/png-masters-verification.json"),
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        passed: errors.length === 0,
        checkedCount: results.length,
        errors,
        masters: results,
      },
      null,
      2,
    ),
  );

  console.log(JSON.stringify({ passed: errors.length === 0, checkedCount: results.length, errors }, null, 2));
  if (errors.length > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
