import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const webRoot = resolve(process.cwd());
const pubBrand = resolve(webRoot, "public/brand/v03");

test("Brand Book 2.2: 13 activos SVG v03 y 5 fuentes TTF íntegros por SHA-256", () => {
  const manifest = JSON.parse(
    readFileSync(resolve(pubBrand, "manifest.json"), "utf8"),
  );
  assert.equal(manifest.activos.length, 13);
  assert.equal(manifest.fuentes_ficheros.length, 5);

  for (const a of manifest.activos) {
    const p = resolve(pubBrand, a.archivo);
    assert.ok(existsSync(p), `Falta activo público ${a.archivo}`);
    const hash = createHash("sha256").update(readFileSync(p)).digest("hex");
    assert.equal(hash, a.sha256, `SHA-256 distinto para ${a.id}`);
  }
  for (const f of manifest.fuentes_ficheros) {
    const p = resolve(pubBrand, f.archivo);
    assert.ok(existsSync(p), `Falta fuente pública ${f.archivo}`);
    const hash = createHash("sha256").update(readFileSync(p)).digest("hex");
    assert.equal(hash, f.sha256, `SHA-256 distinto para ${f.archivo}`);
  }
});

test("Brand Book 2.2: tipografía local Plus Jakarta Sans, Inter y JetBrains Mono sin Google Fonts", () => {
  const layout = readFileSync(resolve(webRoot, "src/app/layout.tsx"), "utf8");
  assert.ok(!layout.includes("next/font/google"), "No usar Google Fonts remotas");
  assert.ok(!layout.includes("Geist"), "No usar Geist");

  const css = readFileSync(resolve(webRoot, "src/app/globals.css"), "utf8");
  assert.ok(css.includes('"Plus Jakarta Sans"'));
  assert.ok(css.includes('"Inter"'));
  assert.ok(css.includes('"JetBrains Mono"'));
  assert.ok(css.includes("#132238"));
  assert.ok(css.includes("#F7F4EE"));
  assert.ok(css.includes("#2D3748"));
  assert.ok(css.includes("#FF6B2B"));
  assert.ok(css.includes("#1E9E6A"));
  assert.ok(css.includes("#C2410C"));
  assert.ok(css.includes("#157A52"));
});

test("Brand Book 2.2: declaración D03 autorizada y D07 abierto (Pendiente)", () => {
  const tokens = readFileSync(resolve(webRoot, "src/lib/brand/tokens.ts"), "utf8");
  assert.ok(
    tokens.includes(
      "MICHINOTICIERO utiliza personajes virtuales y herramientas de inteligencia artificial para la presentación y producción audiovisual de contenidos. La verificación de información, la supervisión editorial y la autorización final de publicación son responsabilidad humana.",
    ),
  );
  assert.ok(tokens.includes('D07: {\n    status: "Pendiente"'));
});

test("Character Book 1.0: 9 personajes CAT-01 a CAT-09 y Brisa Centella sin voiceId inventado", () => {
  const chars = readFileSync(
    resolve(webRoot, "src/lib/brand/characters.ts"),
    "utf8",
  );
  for (let i = 1; i <= 9; i++) {
    assert.ok(chars.includes(`catCode: "CAT-0${i}"`), `Falta CAT-0${i}`);
  }
  assert.ok(chars.includes('name: "Brisa Centella"'));
  assert.ok(chars.includes("voiceId: null"));
});
