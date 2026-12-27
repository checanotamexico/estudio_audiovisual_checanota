import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { crc32 } from "node:zlib";
import { probeMedia, type MediaMetrics } from "../qa/media-probe.js";
import type { ObjectStore } from "../storage/r2.js";

const execFileAsync = promisify(execFile);

export type SocialChannel = "facebook" | "tiktok" | "instagram";

export type ZipEntryInput = {
  name: string;
  data: Buffer;
};

/**
 * Pure Node.js standard ZIP archive writer (Store method 0, CRC-32).
 * Zero external dependencies, handles large MP4s cleanly, readable by tar/unzip/Expand-Archive/JSZip.
 */
export function buildZipBuffer(entries: ZipEntryInput[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const data = entry.data;
    const checksum = crc32(data) >>> 0;
    const size = data.length;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // local file header signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(0, 8); // compression method: 0 (store)
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0, 12); // mod date
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(size, 18);
    localHeader.writeUInt32LE(size, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localParts.push(localHeader, nameBuf, data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // central dir signature
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(0, 10); // compression method: store
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(size, 20);
    centralHeader.writeUInt32LE(size, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk number
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // relative offset

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + data.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // EOCD signature
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function sha256Buf(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

export type SocialZipBuildInput = {
  channel: SocialChannel;
  episodeId: string;
  episodeDate: string;
  scriptVersion: number;
  title: string;
  copyText: string;
  hashtags: string[];
  signedMasterPath: string;
  signedMasterSha256: string;
  srtPath: string;
  thumbnailPath: string;
  outputZipPath: string;
  store?: ObjectStore;
};

export type SocialZipBuildResult = {
  channel: SocialChannel;
  zipPath: string;
  zipSha256: string;
  storageKey: string | null;
  files: string[];
  manifest: Record<string, unknown>;
};

export async function buildSocialZipPackage(
  input: SocialZipBuildInput,
): Promise<SocialZipBuildResult> {
  const mp4Buf = await readFile(input.signedMasterPath);
  const actualMp4Sha = sha256Buf(mp4Buf);
  if (actualMp4Sha !== input.signedMasterSha256.toLowerCase()) {
    throw new Error(
      `SOCIAL_ZIP_HASH_MISMATCH (${input.channel}): master file sha256=${actualMp4Sha} != signed=${input.signedMasterSha256}`,
    );
  }

  const srtBuf = await readFile(input.srtPath);
  const thumbBuf = await readFile(input.thumbnailPath);
  const copyBuf = Buffer.from(input.copyText, "utf8");
  const hashtagsBuf = Buffer.from(input.hashtags.join(" "), "utf8");

  const mp4Name = `video_${input.channel}.mp4`;
  const srtName = `subtitles_${input.channel}.srt`;
  const thumbName = `miniatura_${input.channel}.png`;
  const copyName = `copy_${input.channel}.txt`;
  const hashtagsName = `hashtags_${input.channel}.txt`;

  const manifest = {
    channel: input.channel,
    episodeId: input.episodeId,
    episodeDate: input.episodeDate,
    scriptVersion: input.scriptVersion,
    title: input.title,
    signedMasterSha256: input.signedMasterSha256.toLowerCase(),
    artifacts: {
      video: { file: mp4Name, sha256: actualMp4Sha, bytes: mp4Buf.length },
      subtitles: { file: srtName, sha256: sha256Buf(srtBuf), bytes: srtBuf.length },
      thumbnail: { file: thumbName, sha256: sha256Buf(thumbBuf), bytes: thumbBuf.length },
      copy: { file: copyName, sha256: sha256Buf(copyBuf), bytes: copyBuf.length },
      hashtags: { file: hashtagsName, sha256: sha256Buf(hashtagsBuf), bytes: hashtagsBuf.length },
    },
    generatedAt: new Date().toISOString(),
  };

  const manifestBuf = Buffer.from(JSON.stringify(manifest, null, 2), "utf8");
  const entries: ZipEntryInput[] = [
    { name: mp4Name, data: mp4Buf },
    { name: srtName, data: srtBuf },
    { name: thumbName, data: thumbBuf },
    { name: copyName, data: copyBuf },
    { name: hashtagsName, data: hashtagsBuf },
    { name: "manifest.json", data: manifestBuf },
  ];

  const zipBuf = buildZipBuffer(entries);
  await writeFile(input.outputZipPath, zipBuf);
  const zipSha256 = sha256Buf(zipBuf);

  let storageKey: string | null = null;
  if (input.store) {
    storageKey = `finales/${input.episodeDate}/paquetes/${input.channel}-v${input.scriptVersion}.zip`;
    await input.store.putFile(storageKey, input.outputZipPath, "application/zip");
  }

  return {
    channel: input.channel,
    zipPath: input.outputZipPath,
    zipSha256,
    storageKey,
    files: entries.map((e) => e.name),
    manifest,
  };
}

export type SocialZipVerificationResult = {
  channel: SocialChannel;
  zipPath: string;
  extractedDir: string;
  mp4Sha256: string;
  matchesSignedHash: boolean;
  ffprobe: Omit<MediaMetrics, "rawFfprobe">;
  srtCueCount: number;
  thumbnailValidPng: boolean;
  thumbnailBytes: number;
  copyLength: number;
  hashtagsCount: number;
  manifestMatchesSignedVersion: boolean;
  passed: boolean;
  failures: string[];
};

export async function extractAndVerifySocialZip(params: {
  channel: SocialChannel;
  zipPath: string;
  extractDir: string;
  expectedSignedSha256: string;
  expectedScriptVersion: number;
}): Promise<SocialZipVerificationResult> {
  await mkdir(params.extractDir, { recursive: true });
  // Use standard system tar (bsdtar on Windows 10/11 & Linux) to open/extract the ZIP
  await execFileAsync("tar", ["-xf", params.zipPath, "-C", params.extractDir]);

  const failures: string[] = [];
  const mp4Path = join(params.extractDir, `video_${params.channel}.mp4`);
  const srtPath = join(params.extractDir, `subtitles_${params.channel}.srt`);
  const thumbPath = join(params.extractDir, `miniatura_${params.channel}.png`);
  const copyPath = join(params.extractDir, `copy_${params.channel}.txt`);
  const hashtagsPath = join(params.extractDir, `hashtags_${params.channel}.txt`);
  const manifestPath = join(params.extractDir, "manifest.json");

  for (const p of [mp4Path, srtPath, thumbPath, copyPath, hashtagsPath, manifestPath]) {
    if (!existsSync(p)) {
      failures.push(`missing_artifact:${p}`);
    }
  }

  const mp4Buf = await readFile(mp4Path);
  const mp4Sha256 = sha256Buf(mp4Buf);
  const matchesSignedHash = mp4Sha256 === params.expectedSignedSha256.toLowerCase();
  if (!matchesSignedHash) failures.push("mp4_sha256_mismatch");

  const probed = await probeMedia(mp4Path);
  const { rawFfprobe: _raw, ...ffprobeSummary } = probed;
  if (probed.videoCodec !== "h264" || probed.audioCodec !== "aac") {
    failures.push("mp4_invalid_codecs");
  }

  const srtText = await readFile(srtPath, "utf8");
  const srtCueCount = (srtText.match(/\d{2}:\d{2}:\d{2},\d{3}\s*-->\s*\d{2}:\d{2}:\d{2},\d{3}/g) ?? []).length;
  if (srtCueCount < 1) failures.push("srt_empty");

  const thumbBuf = await readFile(thumbPath);
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const thumbnailValidPng = thumbBuf.length >= 8 && thumbBuf.subarray(0, 8).equals(pngSig);
  if (!thumbnailValidPng) failures.push("thumbnail_invalid_png");

  const copyText = (await readFile(copyPath, "utf8")).trim();
  if (!copyText) failures.push("copy_empty");

  const hashtagsText = (await readFile(hashtagsPath, "utf8")).trim();
  const hashtagsList = hashtagsText.split(/\s+/).filter((h) => h.startsWith("#"));
  if (hashtagsList.length === 0) failures.push("hashtags_empty");

  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as {
    scriptVersion?: number;
    signedMasterSha256?: string;
    channel?: string;
  };
  const manifestMatchesSignedVersion =
    manifest.channel === params.channel &&
    manifest.scriptVersion === params.expectedScriptVersion &&
    manifest.signedMasterSha256 === params.expectedSignedSha256.toLowerCase();
  if (!manifestMatchesSignedVersion) failures.push("manifest_mismatch");

  return {
    channel: params.channel,
    zipPath: params.zipPath,
    extractedDir: params.extractDir,
    mp4Sha256,
    matchesSignedHash,
    ffprobe: ffprobeSummary,
    srtCueCount,
    thumbnailValidPng,
    thumbnailBytes: thumbBuf.length,
    copyLength: copyText.length,
    hashtagsCount: hashtagsList.length,
    manifestMatchesSignedVersion,
    passed: failures.length === 0,
    failures,
  };
}
