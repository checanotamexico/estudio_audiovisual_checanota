import { AI_TRANSPARENCY_STATEMENT } from "../brand/brand-v2-2.js";
import { putObject } from "../storage/r2.js";

export type DistributionChannel = "web" | "youtube" | "facebook" | "tiktok" | "instagram";

export type ChannelPackage = {
  channel: DistributionChannel;
  episodeDate: string;
  title: string;
  caption: string;
  hashtags: string[];
  srtContent: string;
  artifactSha256: string;
  r2PackageKey?: string;
};

export function buildSrtContent(headline: string, durationSeconds: number): string {
  const endSec = Math.max(5, Math.min(30, Math.floor(durationSeconds)));
  const pad = (n: number) => String(n).padStart(2, "0");
  return [
    "1",
    `00:00:00,000 --> 00:00:${pad(endSec)},000`,
    headline.trim(),
    "",
  ].join("\n");
}

export function createChannelPackages(params: {
  episodeDate: string;
  title: string;
  summary: string;
  artifactSha256: string;
  durationSeconds: number;
  isMourning?: boolean;
}): ChannelPackage[] {
  const channels: DistributionChannel[] = ["web", "youtube", "facebook", "tiktok", "instagram"];
  const hashtags = params.isMourning
    ? ["#ElMichinoticiero", "#NoticiasEdomex", "#Informacion"]
    : ["#ElMichinoticiero", "#NoticiasHoy", "#Edomex", "#ValleDeToluca", "#ResumenDiario"];

  const srtContent = buildSrtContent(params.title, params.durationSeconds);

  return channels.map((channel) => {
    const caption =
      channel === "web" || channel === "youtube"
        ? `${params.title} | Edición ${params.episodeDate}\n\n${params.summary}\n\n${AI_TRANSPARENCY_STATEMENT}\n\n${hashtags.join(" ")}`
        : `[Paquete ${channel.toUpperCase()}] ${params.title} (${params.episodeDate})\n${params.summary}\n\n${AI_TRANSPARENCY_STATEMENT}\n${hashtags.join(" ")}`;

    const isSocialDownloadable = channel === "facebook" || channel === "tiktok" || channel === "instagram";

    return {
      channel,
      episodeDate: params.episodeDate,
      title: params.title,
      caption,
      hashtags,
      srtContent,
      artifactSha256: params.artifactSha256,
      r2PackageKey: isSocialDownloadable
        ? `finales/${params.episodeDate}/paquetes/${channel}-package.json`
        : undefined,
    };
  });
}

export async function uploadSocialPackagesToR2(packages: ChannelPackage[]): Promise<string[]> {
  const uploadedKeys: string[] = [];
  for (const pkg of packages) {
    if (!pkg.r2PackageKey) continue;
    await putObject(pkg.r2PackageKey, JSON.stringify(pkg, null, 2), "application/json");
    uploadedKeys.push(pkg.r2PackageKey);
  }
  return uploadedKeys;
}