import "dotenv/config";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import {
  loadEditorialDossier,
  runCutoffTask,
  runResearchTask,
} from "../pipeline/editorial-cycle.js";
import { getMexicoCityTimeParts } from "../pipeline/editorial-schedule.js";
import {
  fetchProposalsFromFeeds,
  type EditorialProposalInput,
} from "../pipeline/sources.js";

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`EDITORIAL_CLI_CONFIG_MISSING: ${name}`);
  }
  return value;
}

function getArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1) return undefined;
  return args[idx + 1];
}

function createWorkerDbClient() {
  return createClient(
    requiredEnv("SUPABASE_URL"),
    requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}

async function loadProposals(args: string[], now: Date): Promise<EditorialProposalInput[]> {
  const fileArg = getArg(args, "--proposals-file");
  if (fileArg) {
    const raw = JSON.parse(readFileSync(fileArg, "utf8")) as
      | EditorialProposalInput[]
      | { items: EditorialProposalInput[] };
    return Array.isArray(raw) ? raw : raw.items;
  }

  const feedsArg = getArg(args, "--feeds") ?? process.env.EDITORIAL_FEED_URLS ?? "";
  const feedUrls = feedsArg
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);

  if (feedUrls.length === 0) {
    throw new Error(
      "EDITORIAL_SOURCES_MISSING: provide --proposals-file, --feeds, or EDITORIAL_FEED_URLS",
    );
  }

  return fetchProposalsFromFeeds(feedUrls, { now });
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const nowArg = getArg(rest, "--now");
  const now = nowArg ? new Date(nowArg) : new Date();
  if (Number.isNaN(now.getTime())) {
    throw new Error(`EDITORIAL_CLI_INVALID_NOW: ${nowArg}`);
  }

  const episodeDate = getArg(rest, "--date") ?? getMexicoCityTimeParts(now).dateStr;
  const db = createWorkerDbClient();

  if (command === "research") {
    const proposals = await loadProposals(rest, now);
    const result = await runResearchTask(db, {
      proposals,
      episodeDate,
      now,
      geminiModel: process.env.GEMINI_MODEL,
    });
    console.log(JSON.stringify({ ok: true, task: "research", ...result }, null, 2));
    return;
  }

  if (command === "cutoff") {
    const result = await runCutoffTask(db, {
      episodeDate,
      now,
    });
    console.log(JSON.stringify({ ok: true, task: "cutoff", ...result }, null, 2));
    return;
  }

  if (command === "dossier") {
    const dossier = await loadEditorialDossier(db, episodeDate);
    console.log(JSON.stringify({ ok: true, task: "dossier", dossier }, null, 2));
    return;
  }

  throw new Error(
    `EDITORIAL_CLI_UNKNOWN_COMMAND: "${command ?? ""}". Expected one of: research, cutoff, dossier`,
  );
}

main().catch((error: unknown) => {
  console.error(
    JSON.stringify({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    }),
  );
  process.exitCode = 1;
});
