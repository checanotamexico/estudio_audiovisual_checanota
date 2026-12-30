#!/usr/bin/env node
/**
 * Preflight automatizado de identidad visual Brand Book 2.2 / Activos v03.
 * Verifica integridad SHA-256 de los 13 SVG v03 y 5 fuentes TTF tanto en
 * packages/config/brand-v2.2 como en apps/web/public/brand/v03.
 *
 * Uso: node scripts/v2.2/preflight-brand.mjs
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const pkgRoot = resolve(root, "packages/config/brand-v2.2");
const pubRoot = resolve(root, "apps/web/public/brand/v03");
const manifestPath = resolve(pkgRoot, "05_Validacion/manifest.json");

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const errors = [];
const report = {
  version: manifest.version,
  checkedAt: new Date().toISOString(),
  assets: [],
  fonts: [],
};

function sha256(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

for (const asset of manifest.activos) {
  const pkgFile = resolve(pkgRoot, asset.archivo);
  const pubFile = resolve(pubRoot, asset.archivo);
  const pkgOk = existsSync(pkgFile) && sha256(pkgFile) === asset.sha256;
  const pubOk = existsSync(pubFile) && sha256(pubFile) === asset.sha256;
  if (!pkgOk) errors.push(`PKG mismatch: ${asset.id} (${asset.archivo})`);
  if (!pubOk) errors.push(`WEB PUBLIC mismatch: ${asset.id} (${asset.archivo})`);
  report.assets.push({
    id: asset.id,
    archivo: asset.archivo,
    sha256: asset.sha256,
    pkgOk,
    pubOk,
  });
}

for (const font of manifest.fuentes_ficheros) {
  const pkgFile = resolve(pkgRoot, font.archivo);
  const pubFile = resolve(pubRoot, font.archivo);
  const pkgOk = existsSync(pkgFile) && sha256(pkgFile) === font.sha256;
  const pubOk = existsSync(pubFile) && sha256(pubFile) === font.sha256;
  if (!pkgOk) errors.push(`PKG font mismatch: ${font.archivo}`);
  if (!pubOk) errors.push(`WEB PUBLIC font mismatch: ${font.archivo}`);
  report.fonts.push({
    archivo: font.archivo,
    sha256: font.sha256,
    pkgOk,
    pubOk,
  });
}

console.log(
  JSON.stringify(
    {
      passed: errors.length === 0,
      assetsChecked: report.assets.length,
      fontsChecked: report.fonts.length,
      errors,
    },
    null,
    2,
  ),
);

if (errors.length > 0) {
  process.exitCode = 1;
}
