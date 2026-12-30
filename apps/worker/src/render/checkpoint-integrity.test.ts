import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import {
  PRODUCER_RENDER_CONFIG,
  buildSegmentDependencyManifest,
  isCheckpointValidForDependencies,
  type ProductionCheckpoint,
} from "./episode-producer.js";

function sha256Buf(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

function flipLastByte(filePath: string): void {
  const buf = Buffer.from(readFileSync(filePath));
  buf[buf.length - 1] = buf[buf.length - 1] ^ 0x01;
  writeFileSync(filePath, buf);
}

function createFixtureFiles(dir: string) {
  const scenarioPath = join(dir, "scenario-homologado-v1.png");
  const loopPath = join(dir, "loop-anchor_01-v1.mp4");
  const audioPath = join(dir, "seg-01.m4a");
  const srtPath = join(dir, "seg-01.srt");
  const isotipoPath = join(dir, "BB-01-isotipo.png");
  const logoPath = join(dir, "BB-05-logo.png");
  const v03ManifestPath = join(dir, "manifest-v03.json");
  const segmentOutputPath = join(dir, "seg-01.mp4");

  writeFileSync(scenarioPath, Buffer.from("SCENARIO_HOMOLOGADO_V1_BYTES"));
  writeFileSync(loopPath, Buffer.from("CHAR_LOOP_ANCHOR01_V1_BYTES"));
  writeFileSync(audioPath, Buffer.from("AUDIO_AAC_48KHZ_SEG01_BYTES"));
  writeFileSync(srtPath, "1\n00:00:00,000 --> 00:00:02,000\nGatalina Ríos: Hola.\n", "utf8");
  writeFileSync(isotipoPath, Buffer.from("PNG_BB01_ISOTIPO_V03_RGBA"));
  writeFileSync(logoPath, Buffer.from("PNG_BB05_LOGO_V03_RGBA"));
  writeFileSync(v03ManifestPath, JSON.stringify({ version: "v03", assets: 13 }), "utf8");
  writeFileSync(segmentOutputPath, Buffer.from("RENDERED_SEGMENT_01_MP4_V1"));

  return {
    scenarioPath,
    loopPath,
    audioPath,
    srtPath,
    isotipoPath,
    logoPath,
    v03ManifestPath,
    segmentOutputPath,
  };
}

test("Checkpoint: reutilización válida cuando todas las 8 dependencias permanecen intactas", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cp-intact-"));
  try {
    const f = createFixtureFiles(dir);
    const { manifest, dependenciesHash } = await buildSegmentDependencyManifest({
      scenarioPath: f.scenarioPath,
      scenarioVersion: "v2.2-homologado",
      scenarioHomologated: true,
      characterKey: "anchor_01",
      characterLoopPath: f.loopPath,
      characterLoopVersion: "v2.2-homologado",
      characterLoopHomologated: true,
      audioPath: f.audioPath,
      srtPath: f.srtPath,
      scriptVersion: 1,
      segmentNumber: 1,
      segmentTitle: "Apertura editorial",
      segmentContent: { number: 1, dialogue: [{ character: "anchor_01", text: "Bienvenidos." }] },
      isotipoPath: f.isotipoPath,
      logoHorizontalPath: f.logoPath,
      v03ManifestPath: f.v03ManifestPath,
      editorialMode: "estandar",
      renderConfig: { ...PRODUCER_RENDER_CONFIG },
    });

    assert.equal(manifest.usedProvisionalAssets, false);
    assert.equal(manifest.templateId, "BB-07");

    const cp: ProductionCheckpoint = {
      step: "segment_render_01",
      completedAt: new Date().toISOString(),
      files: { [f.segmentOutputPath]: sha256Buf(readFileSync(f.segmentOutputPath)) },
      dependenciesHash,
      dependencies: manifest as unknown as Record<string, unknown>,
    };

    const valid = await isCheckpointValidForDependencies(cp, dependenciesHash, {
      requireHomologated: true,
    });
    assert.equal(valid, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Checkpoint: modificar 1 byte en cualquier dependencia o en el segmento invalida la reutilización", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cp-1byte-"));
  try {
    const f = createFixtureFiles(dir);
    const baseInput = {
      scenarioPath: f.scenarioPath,
      scenarioVersion: "v2.2",
      scenarioHomologated: true,
      characterKey: "anchor_01",
      characterLoopPath: f.loopPath,
      characterLoopVersion: "v2.2",
      characterLoopHomologated: true,
      audioPath: f.audioPath,
      srtPath: f.srtPath,
      scriptVersion: 1,
      segmentNumber: 1,
      segmentTitle: "Titular de prueba",
      segmentContent: { number: 1, dialogue: [{ character: "anchor_01", text: "Texto inicial." }] },
      isotipoPath: f.isotipoPath,
      logoHorizontalPath: f.logoPath,
      v03ManifestPath: f.v03ManifestPath,
      editorialMode: "estandar" as const,
      renderConfig: { ...PRODUCER_RENDER_CONFIG },
    };

    const initial = await buildSegmentDependencyManifest(baseInput);
    const cp: ProductionCheckpoint = {
      step: "segment_render_01",
      completedAt: new Date().toISOString(),
      files: { [f.segmentOutputPath]: sha256Buf(readFileSync(f.segmentOutputPath)) },
      dependenciesHash: initial.dependenciesHash,
      dependencies: initial.manifest as unknown as Record<string, unknown>,
    };

    const filesToTamper: Array<{ label: string; path: string }> = [
      { label: "escenario homologado", path: f.scenarioPath },
      { label: "loop del personaje", path: f.loopPath },
      { label: "audio", path: f.audioPath },
      { label: "subtítulos SRT", path: f.srtPath },
      { label: "isotipo BB-01", path: f.isotipoPath },
      { label: "logotipo BB-05", path: f.logoPath },
      { label: "manifiesto v03", path: f.v03ManifestPath },
    ];

    for (const target of filesToTamper) {
      const backup = Buffer.from(readFileSync(target.path));
      flipLastByte(target.path);
      const afterTamper = await buildSegmentDependencyManifest(baseInput);
      assert.notEqual(
        afterTamper.dependenciesHash,
        initial.dependenciesHash,
        `1 byte en ${target.label} debe cambiar dependenciesHash`,
      );
      const valid = await isCheckpointValidForDependencies(cp, afterTamper.dependenciesHash, {
        requireHomologated: true,
      });
      assert.equal(valid, false, `1 byte en ${target.label} debe invalidar el checkpoint`);
      writeFileSync(target.path, backup);
    }

    // Cambiar 1 byte del segmento ya renderizado también invalida
    flipLastByte(f.segmentOutputPath);
    const validAfterSegmentTamper = await isCheckpointValidForDependencies(
      cp,
      initial.dependenciesHash,
      { requireHomologated: true },
    );
    assert.equal(validAfterSegmentTamper, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Checkpoint: cambiar guion, modo editorial o configuración de renderizado invalida el checkpoint", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cp-meta-"));
  try {
    const f = createFixtureFiles(dir);
    const baseInput = {
      scenarioPath: f.scenarioPath,
      scenarioVersion: "v2.2",
      scenarioHomologated: true,
      characterKey: "anchor_01",
      characterLoopPath: f.loopPath,
      characterLoopVersion: "v2.2",
      characterLoopHomologated: true,
      audioPath: f.audioPath,
      srtPath: f.srtPath,
      scriptVersion: 1,
      segmentNumber: 1,
      segmentTitle: "Titular estándar",
      segmentContent: { number: 1, dialogue: [{ character: "anchor_01", text: "Versión 1." }] },
      isotipoPath: f.isotipoPath,
      logoHorizontalPath: f.logoPath,
      v03ManifestPath: f.v03ManifestPath,
      editorialMode: "estandar" as const,
      renderConfig: { ...PRODUCER_RENDER_CONFIG },
    };

    const initial = await buildSegmentDependencyManifest(baseInput);
    const cp: ProductionCheckpoint = {
      step: "segment_render_01",
      completedAt: new Date().toISOString(),
      files: { [f.segmentOutputPath]: sha256Buf(readFileSync(f.segmentOutputPath)) },
      dependenciesHash: initial.dependenciesHash,
      dependencies: initial.manifest as unknown as Record<string, unknown>,
    };

    // Cambio en versión del guion
    const v2Script = await buildSegmentDependencyManifest({ ...baseInput, scriptVersion: 2 });
    assert.equal(await isCheckpointValidForDependencies(cp, v2Script.dependenciesHash), false);

    // Cambio en modo editorial (estandar -> sobrio, BB-07 -> BB-08)
    const sober = await buildSegmentDependencyManifest({ ...baseInput, editorialMode: "sobrio" });
    assert.equal(sober.manifest.templateId, "BB-08");
    assert.equal(await isCheckpointValidForDependencies(cp, sober.dependenciesHash), false);

    // Cambio en configuración de renderizado (ej. fps 30 -> 60)
    const altRender = await buildSegmentDependencyManifest({
      ...baseInput,
      renderConfig: { ...PRODUCER_RENDER_CONFIG, fps: 60 },
    });
    assert.equal(await isCheckpointValidForDependencies(cp, altRender.dependenciesHash), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Checkpoint: sustituir un activo por una nueva versión homologada invalida el segmento obsoleto", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cp-upgrade-"));
  try {
    const f = createFixtureFiles(dir);
    const scenarioV2Path = join(dir, "scenario-homologado-v2.png");
    writeFileSync(scenarioV2Path, Buffer.from("SCENARIO_HOMOLOGADO_V2_APPROVED_BYTES"));

    const v1 = await buildSegmentDependencyManifest({
      scenarioPath: f.scenarioPath,
      scenarioVersion: "v2.2.0",
      scenarioHomologated: true,
      characterKey: "anchor_01",
      characterLoopPath: f.loopPath,
      characterLoopVersion: "v2.2.0",
      characterLoopHomologated: true,
      audioPath: f.audioPath,
      srtPath: f.srtPath,
      scriptVersion: 1,
      segmentNumber: 1,
      segmentTitle: "Bloque 1",
      segmentContent: { number: 1 },
      isotipoPath: f.isotipoPath,
      logoHorizontalPath: f.logoPath,
      v03ManifestPath: f.v03ManifestPath,
      editorialMode: "estandar",
    });

    const cpV1: ProductionCheckpoint = {
      step: "segment_render_01",
      completedAt: new Date().toISOString(),
      files: { [f.segmentOutputPath]: sha256Buf(readFileSync(f.segmentOutputPath)) },
      dependenciesHash: v1.dependenciesHash,
      dependencies: v1.manifest as unknown as Record<string, unknown>,
    };

    const v2 = await buildSegmentDependencyManifest({
      scenarioPath: scenarioV2Path,
      scenarioVersion: "v2.2.1",
      scenarioHomologated: true,
      characterKey: "anchor_01",
      characterLoopPath: f.loopPath,
      characterLoopVersion: "v2.2.0",
      characterLoopHomologated: true,
      audioPath: f.audioPath,
      srtPath: f.srtPath,
      scriptVersion: 1,
      segmentNumber: 1,
      segmentTitle: "Bloque 1",
      segmentContent: { number: 1 },
      isotipoPath: f.isotipoPath,
      logoHorizontalPath: f.logoPath,
      v03ManifestPath: f.v03ManifestPath,
      editorialMode: "estandar",
    });

    assert.notEqual(v1.dependenciesHash, v2.dependenciesHash);
    assert.equal(
      await isCheckpointValidForDependencies(cpV1, v2.dependenciesHash, {
        requireHomologated: true,
      }),
      false,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Checkpoint: imposible promover un segmento provisional antiguo como salida homologada (y rechazo fail-closed sin dependenciesHash)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cp-provisional-"));
  try {
    const f = createFixtureFiles(dir);
    const provisional = await buildSegmentDependencyManifest({
      scenarioPath: f.scenarioPath,
      scenarioVersion: "provisional",
      scenarioHomologated: false,
      characterKey: "anchor_01",
      characterLoopPath: f.loopPath,
      characterLoopVersion: "provisional",
      characterLoopHomologated: false,
      audioPath: f.audioPath,
      srtPath: f.srtPath,
      scriptVersion: 1,
      segmentNumber: 1,
      segmentTitle: "Ensayo provisional",
      segmentContent: { number: 1 },
      isotipoPath: f.isotipoPath,
      logoHorizontalPath: f.logoPath,
      v03ManifestPath: f.v03ManifestPath,
      editorialMode: "estandar",
    });

    assert.equal(provisional.manifest.usedProvisionalAssets, true);

    const provisionalCp: ProductionCheckpoint = {
      step: "segment_render_01",
      completedAt: new Date().toISOString(),
      files: { [f.segmentOutputPath]: sha256Buf(readFileSync(f.segmentOutputPath)) },
      dependenciesHash: provisional.dependenciesHash,
      dependencies: provisional.manifest as unknown as Record<string, unknown>,
    };

    // Incluso si se pasara el mismo hash, requireHomologated=true bloquea la promoción
    assert.equal(
      await isCheckpointValidForDependencies(provisionalCp, provisional.dependenciesHash, {
        requireHomologated: true,
      }),
      false,
    );

    // Checkpoint legado sin dependenciesHash siempre se invalida (fail-closed)
    const legacyCp: ProductionCheckpoint = {
      step: "segment_render_01",
      completedAt: new Date().toISOString(),
      files: { [f.segmentOutputPath]: sha256Buf(readFileSync(f.segmentOutputPath)) },
    };
    assert.equal(
      await isCheckpointValidForDependencies(legacyCp, provisional.dependenciesHash),
      false,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Productor conserva separación estricta entre intermedios/, maestros/ y finales/ y reensambla maestro tras invalidación", () => {
  const producerSrc = readFileSync(
    resolve(__dirname, "episode-producer.ts"),
    "utf8",
  );
  assert.ok(producerSrc.includes("buildSegmentDependencyManifest("));
  assert.ok(producerSrc.includes("isCheckpointValidForDependencies("));
  assert.ok(producerSrc.includes("requireHomologated: !segDepManifest.usedProvisionalAssets"));
  assert.ok(producerSrc.includes("intermedios/${input.episodeDate}/v${input.scriptVersion}/ensayo-provisional-master-720p.mp4"));
  assert.ok(producerSrc.includes("maestros/${input.episodeDate}/v${input.scriptVersion}/master-720p.mp4"));
  assert.ok(producerSrc.includes("finales/${input.episodeDate}/v${input.scriptVersion}/episode-720p.mp4"));
  assert.ok(producerSrc.includes("storageKeys.maestro = null;"));
  assert.ok(producerSrc.includes("storageKeys.final = null;"));
});
