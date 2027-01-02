import {loadCast,castForScript} from "./cast.js";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createRequestLogger } from "../observability/logger.js";
import {
  getMexicoCityTimeParts,
  isPastEditorialCutoff,
  loadOperationalSchedule,
} from "./editorial-schedule.js";
import {
  createGoogleGenAiTransport,
  GeminiScriptGenerator,
  type GeminiTransport,
} from "./gemini-script-adapter.js";
import {
  assertProviderEnabled,
  checkEpisodeBudgetGuard,
  loadOperationalLimits,
  loadProviderRuntimeConfig,
} from "./runtime-config.js";
import { saveEpisodeScript, saveNewsItems } from "./persistence.js";
import type { EpisodeScript } from "./script.js";
import {
  verifyAndEvaluateProposals,
  type EditorialProposalInput,
  type IdentifiableSource,
  type RejectedProposal,
  type VerifiedProposal,
} from "./sources.js";

type StartJobRow = {
  job_run_id: string;
  cost_ledger_id: string;
  already_exists: boolean;
};

type JobRunRow = {
  id: string;
  job_type: string;
  idempotency_key: string;
  request_id: string;
  status: "started" | "succeeded" | "failed" | "retrying";
  attempt: number;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
};

async function startOrResumeJob(
  db: SupabaseClient,
  params: {
    jobType: string;
    idempotencyKey: string;
    requestId: string;
    provider: string;
    operation: string;
    model?: string | null;
    episodeId?: string | null;
  },
): Promise<{
  jobRunId: string;
  costLedgerId: string;
  alreadySucceeded: boolean;
  attempt: number;
}> {
  const { data, error } = await db.rpc("start_job", {
    p_job_type: params.jobType,
    p_idempotency_key: params.idempotencyKey,
    p_request_id: params.requestId,
    p_provider: params.provider,
    p_operation: params.operation,
    p_model: params.model ?? null,
    p_episode_id: params.episodeId ?? null,
  });

  if (error) {
    throw new Error(`JOB_START_FAILED: ${error.message}`);
  }

  const row = (Array.isArray(data) ? data[0] : data) as StartJobRow | undefined;
  if (!row) {
    throw new Error("JOB_START_FAILED: empty start_job response");
  }

  const { data: existingJob, error: readErr } = await db
    .from("job_runs")
    .select("*")
    .eq("id", row.job_run_id)
    .single();

  if (readErr || !existingJob) {
    throw new Error(`JOB_READ_FAILED: ${readErr?.message ?? "not found"}`);
  }

  const job = existingJob as JobRunRow;

  if (row.already_exists && job.status === "succeeded") {
    return {
      jobRunId: row.job_run_id,
      costLedgerId: row.cost_ledger_id,
      alreadySucceeded: true,
      attempt: job.attempt,
    };
  }

  if (row.already_exists && job.status === "failed") {
    const nextAttempt = job.attempt + 1;
    const { error: retryErr } = await db
      .from("job_runs")
      .update({
        status: "retrying",
        attempt: nextAttempt,
        request_id: params.requestId,
        error_message: null,
        finished_at: null,
      })
      .eq("id", row.job_run_id);

    if (retryErr) {
      throw new Error(`JOB_RETRY_UPDATE_FAILED: ${retryErr.message}`);
    }

    return {
      jobRunId: row.job_run_id,
      costLedgerId: row.cost_ledger_id,
      alreadySucceeded: false,
      attempt: nextAttempt,
    };
  }

  return {
    jobRunId: row.job_run_id,
    costLedgerId: row.cost_ledger_id,
    alreadySucceeded: false,
    attempt: job.attempt,
  };
}

async function finishJobSuccess(
  db: SupabaseClient,
  params: {
    jobRunId: string;
    costLedgerId: string;
    episodeId: string | null;
    inputUnits?: number;
    outputUnits?: number;
    estimatedCost?: number;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const finishedAt = new Date().toISOString();

  const { error: jobErr } = await db
    .from("job_runs")
    .update({
      status: "succeeded",
      error_message: null,
      finished_at: finishedAt,
    })
    .eq("id", params.jobRunId);

  if (jobErr) {
    throw new Error(`JOB_FINISH_FAILED: ${jobErr.message}`);
  }

  const { error: costErr } = await db
    .from("cost_ledger")
    .update({
      episode_id: params.episodeId,
      input_units: params.inputUnits ?? 0,
      output_units: params.outputUnits ?? 0,
      estimated_cost: params.estimatedCost ?? 0,
      metadata: params.metadata ?? {},
    })
    .eq("id", params.costLedgerId);

  if (costErr) {
    throw new Error(`COST_LEDGER_UPDATE_FAILED: ${costErr.message}`);
  }
}

async function finishJobFailure(
  db: SupabaseClient,
  params: {
    jobRunId: string;
    costLedgerId: string;
    episodeId: string | null;
    errorMessage: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const finishedAt = new Date().toISOString();

  await db
    .from("job_runs")
    .update({
      status: "failed",
      error_message: params.errorMessage,
      finished_at: finishedAt,
    })
    .eq("id", params.jobRunId);

  await db
    .from("cost_ledger")
    .update({
      episode_id: params.episodeId,
      metadata: {
        ...(params.metadata ?? {}),
        error: params.errorMessage,
      },
    })
    .eq("id", params.costLedgerId);
}

async function writeAuditLog(
  db: SupabaseClient,
  params: {
    requestId: string;
    actorId?: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const { error } = await db.from("audit_logs").insert({
    request_id: params.requestId,
    actor_id: params.actorId ?? null,
    action: params.action,
    entity_type: params.entityType,
    entity_id: params.entityId,
    metadata: params.metadata ?? {},
  });

  if (error) {
    throw new Error(`AUDIT_LOG_FAILED: ${error.message}`);
  }
}

async function ensureEpisodeByDate(
  db: SupabaseClient,
  episodeDate: string,
  title: string,
): Promise<{
  id: string;
  episode_date: string;
  status: string;
  editorial_selection_mode: string;
  editorial_hold: boolean;
}> {
  const { error: upsertErr } = await db
    .from("episodes")
    .upsert(
      {
        episode_date: episodeDate,
        status: "draft",
        title,
      },
      {
        onConflict: "episode_date",
        ignoreDuplicates: true,
      },
    );

  if (upsertErr) {
    throw new Error(`EPISODE_ENSURE_FAILED: ${upsertErr.message}`);
  }

  const { data, error: selectErr } = await db
    .from("episodes")
    .select("id, episode_date, status, editorial_selection_mode, editorial_hold")
    .eq("episode_date", episodeDate)
    .single();

  if (selectErr || !data) {
    throw new Error(`EPISODE_READ_FAILED: ${selectErr?.message ?? "not found"}`);
  }

  return data as {
    id: string;
    episode_date: string;
    status: string;
    editorial_selection_mode: string;
    editorial_hold: boolean;
  };
}

async function persistScriptSegmentsAndClaims(
  db: SupabaseClient,
  params: {
    episodeId: string;
    scriptId: string;
    script: EpisodeScript;
    newsIdToDbId: Map<string, string>;
    sourceCatalog: Map<string, IdentifiableSource & { newsId: string; contentHash: string }>;
  },
): Promise<{ segmentCount: number; claimCount: number }> {
  // Replace segments for this specific script version idempotently
  await db.from("script_segments").delete().eq("script_id", params.scriptId);

  let claimCount = 0;

  for (const segment of params.script.segments) {
    const sourceNewsIds = (segment.newsIds ?? [])
      .map((newsId) => params.newsIdToDbId.get(newsId))
      .filter((id): id is string => Boolean(id));

    const { data: segRow, error: segErr } = await db
      .from("script_segments")
      .insert({
        script_id: params.scriptId,
        episode_id: params.episodeId,
        segment_number: segment.number,
        title: segment.title,
        primary_character: segment.primaryCharacter ?? segment.characters[0],
        characters: segment.characters,
        tone: segment.tone ?? "informativo",
        is_tragic: Boolean(segment.isTragic),
        duration_seconds: segment.durationSeconds,
        text: segment.text,
        dialogue: segment.dialogue,
        source_news_ids: sourceNewsIds,
      })
      .select("id")
      .single();

    if (segErr || !segRow) {
      throw new Error(`SCRIPT_SEGMENT_PERSIST_FAILED: ${segErr?.message ?? "no data"}`);
    }

    const segmentId = (segRow as { id: string }).id;
    const claims = segment.claims ?? [];

    const claimRows = claims.map((claim, idx) => {
      const resolvedRefs = claim.sourceIds.map((sourceId) => {
        const src = params.sourceCatalog.get(sourceId);
        if (!src) {
          throw new Error(`CLAIM_SOURCE_MISSING: ${sourceId}`);
        }
        return {
          sourceId: src.sourceId,
          newsId: src.newsId,
          newsItemId: params.newsIdToDbId.get(src.newsId) ?? null,
          url: src.url,
          publisher: src.publisher,
          domain: src.domain,
          sourceType: src.sourceType,
          publishedAt: src.publishedAt,
          accessedAt: src.accessedAt,
        };
      });

      return {
        script_id: params.scriptId,
        segment_id: segmentId,
        episode_id: params.episodeId,
        claim_order: idx + 1,
        claim_type: claim.type,
        claim_text: claim.text,
        character_key: claim.character,
        source_refs: resolvedRefs,
      };
    });

    if (claimRows.length > 0) {
      const { error: claimErr } = await db.from("script_claims").insert(claimRows);
      if (claimErr) {
        throw new Error(`SCRIPT_CLAIM_PERSIST_FAILED: ${claimErr.message}`);
      }
      claimCount += claimRows.length;
    }
  }

  return { segmentCount: params.script.segments.length, claimCount };
}

export type ResearchTaskResult = {
  episodeId: string;
  episodeDate: string;
  jobRunId: string;
  costLedgerId: string;
  requestId: string;
  idempotentReplay: boolean;
  attempt: number;
  verifiedCount: number;
  rejectedCount: number;
  rejectedProposals: RejectedProposal[];
  scriptId: string | null;
  scriptVersion: number | null;
  selectionId: string | null;
  hasMourning: boolean;
  estimatedCostUsd: number;
  elapsedMs: number;
};

export async function runResearchTask(
  db: SupabaseClient,
  params: {
    proposals: EditorialProposalInput[];
    episodeDate?: string;
    now?: Date;
    requestId?: string;
    geminiTransport?: GeminiTransport;
    geminiModel?: string;
  },
): Promise<ResearchTaskResult> {
  const startedMs = Date.now();
  const now = params.now ?? new Date();
  const episodeDate = params.episodeDate ?? getMexicoCityTimeParts(now).dateStr;
  const requestId = params.requestId ?? randomUUID();
  const model = params.geminiModel ?? process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
  const idempotencyKey = `editorial:research:${episodeDate}`;
  const logger = createRequestLogger(requestId);

  const { schedule, source: scheduleSource } = await loadOperationalSchedule(db);
  const researchTime = schedule.investigacion_automatica;

  logger.info("editorial_research_start", {
    episodeDate,
    idempotencyKey,
    model,
    researchTime,
    scheduleSource,
  });

  const job = await startOrResumeJob(db, {
    jobType: "editorial_research",
    idempotencyKey,
    requestId,
    provider: "gemini",
    operation: "research_and_script",
    model,
  });

  if (job.alreadySucceeded) {
    const { data: existingEp } = await db
      .from("episodes")
      .select("id")
      .eq("episode_date", episodeDate)
      .maybeSingle();

    const existingEpisodeId = (existingEp as { id: string } | null)?.id ?? "";
    const { data: existingScript } = existingEpisodeId
      ? await db
          .from("episode_scripts")
          .select("id, version")
          .eq("episode_id", existingEpisodeId)
          .eq("is_current", true)
          .maybeSingle()
      : { data: null };

    logger.info("editorial_research_idempotent_replay", {
      episodeDate,
      episodeId: existingEpisodeId,
      jobRunId: job.jobRunId,
    });

    if (existingEpisodeId) {
      await writeAuditLog(db, {
        requestId,
        action: "editorial_research_replay",
        entityType: "episode",
        entityId: existingEpisodeId,
        metadata: { episodeDate, jobRunId: job.jobRunId, idempotencyKey },
      });
    }

    return {
      episodeId: existingEpisodeId,
      episodeDate,
      jobRunId: job.jobRunId,
      costLedgerId: job.costLedgerId,
      requestId,
      idempotentReplay: true,
      attempt: job.attempt,
      verifiedCount: 0,
      rejectedCount: 0,
      rejectedProposals: [],
      scriptId: (existingScript as { id: string } | null)?.id ?? null,
      scriptVersion: (existingScript as { version: number } | null)?.version ?? null,
      selectionId: null,
      hasMourning: false,
      estimatedCostUsd: 0,
      elapsedMs: Date.now() - startedMs,
    };
  }

  let episodeId: string | null = null;

  try {
    const episode = await ensureEpisodeByDate(
      db,
      episodeDate,
      `El Michinoticiero · ${episodeDate}`,
    );
    episodeId = episode.id;

    if (episode.status === "draft") {
      const { error: researchErr } = await db
        .from("episodes")
        .update({ status: "researching", updated_at: now.toISOString() })
        .eq("id", episode.id);
      if (researchErr) {
        throw new Error(`EPISODE_TRANSITION_FAILED: ${researchErr.message}`);
      }
    }

    const { verified, rejected, sourceCatalog } = verifyAndEvaluateProposals(
      params.proposals,
      { now },
    );

    if (verified.length === 0) {
      throw new Error(
        `EDITORIAL_NO_VERIFIED_PROPOSALS: all ${params.proposals.length} proposal(s) rejected`,
      );
    }

    const persistedNews = await saveNewsItems(episode.id, verified, db);
    const hashToDbId = new Map(persistedNews.map((n) => [n.content_hash, n.id]));
    const newsIdToDbId = new Map<string, string>();
    for (const item of verified) {
      const dbId = hashToDbId.get(item.contentHash);
      if (dbId) newsIdToDbId.set(item.newsId, dbId);
    }

    const [{ limits }, geminiProvider] = await Promise.all([
      loadOperationalLimits(db),
      loadProviderRuntimeConfig(db, "google_gemini"),
    ]);

    assertProviderEnabled(geminiProvider);
    await checkEpisodeBudgetGuard(db, episode.id, {
      enforce: true,
      requestId,
      stage: "editorial_research",
    });

    const configuredModel =
      typeof geminiProvider.config.model === "string" &&
      geminiProvider.config.model.trim()
        ? geminiProvider.config.model.trim()
        : model;

    const resolvedTransport =
      params.geminiTransport ??
      (geminiProvider.customSecret
        ? createGoogleGenAiTransport(geminiProvider.customSecret)
        : undefined);

    const generator = new GeminiScriptGenerator({
      transport: resolvedTransport,
      model: configuredModel,
      maxAttempts: Math.max(1, limits.maximo_reintentos_capsula),
    });

    const cast = castForScript(await loadCast(db));
    const generated = await generator.generateEditorial(verified, {
      cast,
      episodeDate,
      selectionMode: "recommended",
    });

    const selectedDbNewsIds = verified
      .map((item) => newsIdToDbId.get(item.newsId))
      .filter((id): id is string => Boolean(id));

    const { data: selectionRow, error: selErr } = await db
      .from("editorial_selections")
      .upsert(
        {
          episode_id: episode.id,
          version: 1,
          mode: "recommended",
          selected_news_ids: selectedDbNewsIds,
          rejected_news_ids: [],
          decided_by: null,
          decision_reason: `Selección recomendada ${researchTime} ${schedule.timezone} (${verified.length} verificadas, ${rejected.length} rechazadas).`,
          hold_applied: false,
          request_id: requestId,
          metadata: {
            rejectedProposals: rejected,
            hasMourning: verified.some((v) => v.isTragic),
            regions: verified.map((v) => v.editorialRegion),
          },
        },
        { onConflict: "episode_id,version" },
      )
      .select("id")
      .single();

    if (selErr || !selectionRow) {
      throw new Error(`EDITORIAL_SELECTION_PERSIST_FAILED: ${selErr?.message ?? "no data"}`);
    }

    const savedScript = await saveEpisodeScript(episode.id, generated.script, {
      version: 1,
      selectionMode: "recommended",
      model: generated.model,
      inputHash: generated.inputHash,
      outputHash: generated.outputHash,
      metadata: {
        castVersions: Object.fromEntries(cast.map(c=>[c.cat,c.revision])),
        promptId: generated.promptId,
        requestId,
        usage: generated.usage,
        durationEstimate: generated.durationEstimate,
        providerAttempts: generated.providerAttempts,
      },
      db,
    });

    const { segmentCount, claimCount } = await persistScriptSegmentsAndClaims(db, {
      episodeId: episode.id,
      scriptId: savedScript.id,
      script: generated.script,
      newsIdToDbId,
      sourceCatalog,
    });

    const { error: scriptedErr } = await db
      .from("episodes")
      .update({
        status: "scripted",
        title: generated.script.title,
        updated_at: new Date().toISOString(),
      })
      .eq("id", episode.id);

    if (scriptedErr) {
      throw new Error(`EPISODE_SCRIPTED_TRANSITION_FAILED: ${scriptedErr.message}`);
    }

    const elapsedMs = Date.now() - startedMs;

    await finishJobSuccess(db, {
      jobRunId: job.jobRunId,
      costLedgerId: job.costLedgerId,
      episodeId: episode.id,
      inputUnits: generated.usage.inputTokens,
      outputUnits: generated.usage.outputTokens,
      estimatedCost: generated.usage.estimatedCostUsd,
      metadata: {
        episodeDate,
        promptId: generated.promptId,
        promptVersion: generated.promptVersion,
        inputHash: generated.inputHash,
        outputHash: generated.outputHash,
        verifiedCount: verified.length,
        rejectedCount: rejected.length,
        segmentCount,
        claimCount,
        elapsedMs,
      },
    });

    await writeAuditLog(db, {
      requestId,
      action: "editorial_research_completed",
      entityType: "episode",
      entityId: episode.id,
      metadata: {
        episodeDate,
        jobRunId: job.jobRunId,
        scriptId: savedScript.id,
        scriptVersion: savedScript.version,
        selectionId: (selectionRow as { id: string }).id,
        verifiedCount: verified.length,
        rejectedCount: rejected.length,
        hasMourning: verified.some((v) => v.isTragic),
        elapsedMs,
      },
    });

    await checkEpisodeBudgetGuard(db, episode.id, {
      enforce: false,
      requestId,
      stage: "editorial_research_post_cost",
    });

    logger.info("editorial_research_succeeded", {
      episodeId: episode.id,
      scriptId: savedScript.id,
      scriptVersion: savedScript.version,
      verifiedCount: verified.length,
      rejectedCount: rejected.length,
      elapsedMs,
    });

    return {
      episodeId: episode.id,
      episodeDate,
      jobRunId: job.jobRunId,
      costLedgerId: job.costLedgerId,
      requestId,
      idempotentReplay: false,
      attempt: job.attempt,
      verifiedCount: verified.length,
      rejectedCount: rejected.length,
      rejectedProposals: rejected,
      scriptId: savedScript.id,
      scriptVersion: savedScript.version,
      selectionId: (selectionRow as { id: string }).id,
      hasMourning: verified.some((v) => v.isTragic),
      estimatedCostUsd: generated.usage.estimatedCostUsd,
      elapsedMs,
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error("editorial_research_failed", { episodeDate, episodeId, error: message });

    await finishJobFailure(db, {
      jobRunId: job.jobRunId,
      costLedgerId: job.costLedgerId,
      episodeId,
      errorMessage: message,
      metadata: { episodeDate, elapsedMs: Date.now() - startedMs },
    });

    if (episodeId) {
      await writeAuditLog(db, {
        requestId,
        action: "editorial_research_failed",
        entityType: "episode",
        entityId: episodeId,
        metadata: { episodeDate, jobRunId: job.jobRunId, error: message },
      });
    }

    throw error;
  }
}

export type HumanSelectionResult = {
  episodeId: string;
  selectionId: string;
  selectionVersion: number;
  scriptId: string;
  scriptVersion: number;
  requestId: string;
  elapsedMs: number;
};

export async function recordHumanSelection(
  db: SupabaseClient,
  params: {
    episodeDate: string;
    adminUserId: string;
    selectedNewsItemIds: string[];
    decisionReason: string;
    proposalsForRegeneration: EditorialProposalInput[];
    now?: Date;
    requestId?: string;
    geminiTransport?: GeminiTransport;
    geminiModel?: string;
  },
): Promise<HumanSelectionResult> {
  const startedMs = Date.now();
  const now = params.now ?? new Date();
  const requestId = params.requestId ?? randomUUID();
  const model = params.geminiModel ?? process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";

  const { data: episode, error: epErr } = await db
    .from("episodes")
    .select("id, episode_date, status")
    .eq("episode_date", params.episodeDate)
    .single();

  if (epErr || !episode) {
    throw new Error(`HUMAN_SELECTION_EPISODE_NOT_FOUND: ${epErr?.message ?? params.episodeDate}`);
  }

  const episodeId = (episode as { id: string }).id;

  const { data: latestSel } = await db
    .from("editorial_selections")
    .select("version")
    .eq("episode_id", episodeId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextSelectionVersion = ((latestSel as { version: number } | null)?.version ?? 0) + 1;

  const { data: latestScript } = await db
    .from("episode_scripts")
    .select("version")
    .eq("episode_id", episodeId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextScriptVersion = ((latestScript as { version: number } | null)?.version ?? 0) + 1;

  const { verified, sourceCatalog } = verifyAndEvaluateProposals(
    params.proposalsForRegeneration,
    { now },
  );

  const persistedNews = await saveNewsItems(episodeId, verified, db);
  const hashToDbId = new Map(persistedNews.map((n) => [n.content_hash, n.id]));
  const newsIdToDbId = new Map<string, string>();
  for (const item of verified) {
    const dbId = hashToDbId.get(item.contentHash);
    if (dbId) newsIdToDbId.set(item.newsId, dbId);
  }

  const selectedSet = new Set(params.selectedNewsItemIds);
  const selectedProposals: VerifiedProposal[] = verified.filter((v) => {
    const dbId = newsIdToDbId.get(v.newsId);
    return dbId ? selectedSet.has(dbId) : false;
  });

  if (selectedProposals.length === 0) {
    throw new Error("HUMAN_SELECTION_INVALID: no verified proposals matched selectedNewsItemIds");
  }

  const rejectedDbIds = persistedNews
    .map((n) => n.id)
    .filter((id) => !selectedSet.has(id));

  const [{ limits }, geminiProvider] = await Promise.all([
    loadOperationalLimits(db),
    loadProviderRuntimeConfig(db, "google_gemini"),
  ]);

  assertProviderEnabled(geminiProvider);
  await checkEpisodeBudgetGuard(db, episodeId, {
    enforce: true,
    requestId,
    stage: "human_selection_regeneration",
  });

  const configuredModel =
    typeof geminiProvider.config.model === "string" &&
    geminiProvider.config.model.trim()
      ? geminiProvider.config.model.trim()
      : model;

  const resolvedTransport =
    params.geminiTransport ??
    (geminiProvider.customSecret
      ? createGoogleGenAiTransport(geminiProvider.customSecret)
      : undefined);

  const generator = new GeminiScriptGenerator({
    transport: resolvedTransport,
    model: configuredModel,
    maxAttempts: Math.max(1, limits.maximo_reintentos_capsula),
  });

  const cast = castForScript(await loadCast(db));
  const generated = await generator.generateEditorial(selectedProposals, {
      cast,
    episodeDate: params.episodeDate,
    selectionMode: "human",
  });

  const { data: selectionRow, error: selErr } = await db
    .from("editorial_selections")
    .insert({
      episode_id: episodeId,
      version: nextSelectionVersion,
      mode: "human",
      selected_news_ids: params.selectedNewsItemIds,
      rejected_news_ids: rejectedDbIds,
      decided_by: params.adminUserId,
      decision_reason: params.decisionReason,
      hold_applied: false,
      request_id: requestId,
      metadata: { selectedCount: selectedProposals.length },
    })
    .select("id")
    .single();

  if (selErr || !selectionRow) {
    throw new Error(`HUMAN_SELECTION_PERSIST_FAILED: ${selErr?.message ?? "no data"}`);
  }

  const savedScript = await saveEpisodeScript(episodeId, generated.script, {
    version: nextScriptVersion,
    selectionMode: "human",
    model: generated.model,
    inputHash: generated.inputHash,
    outputHash: generated.outputHash,
    metadata: {
      castVersions: Object.fromEntries(cast.map(c=>[c.cat,c.revision])),
        promptId: generated.promptId,
      requestId,
      decidedBy: params.adminUserId,
      decisionReason: params.decisionReason,
      usage: generated.usage,
    },
    db,
  });

  await persistScriptSegmentsAndClaims(db, {
    episodeId,
    scriptId: savedScript.id,
    script: generated.script,
    newsIdToDbId,
    sourceCatalog,
  });

  const { error: epUpdateErr } = await db
    .from("episodes")
    .update({
      editorial_selection_mode: "human",
      editorial_hold: false,
      editorial_hold_reason: null,
      editorial_selected_by: params.adminUserId,
      editorial_selected_at: now.toISOString(),
      title: generated.script.title,
      updated_at: now.toISOString(),
    })
    .eq("id", episodeId);

  if (epUpdateErr) {
    throw new Error(`HUMAN_SELECTION_EPISODE_UPDATE_FAILED: ${epUpdateErr.message}`);
  }

  await writeAuditLog(db, {
    requestId,
    actorId: params.adminUserId,
    action: "editorial_human_selection",
    entityType: "episode",
    entityId: episodeId,
    metadata: {
      selectionId: (selectionRow as { id: string }).id,
      selectionVersion: nextSelectionVersion,
      scriptId: savedScript.id,
      scriptVersion: savedScript.version,
      selectedNewsItemIds: params.selectedNewsItemIds,
      decisionReason: params.decisionReason,
    },
  });

  return {
    episodeId,
    selectionId: (selectionRow as { id: string }).id,
    selectionVersion: nextSelectionVersion,
    scriptId: savedScript.id,
    scriptVersion: savedScript.version,
    requestId,
    elapsedMs: Date.now() - startedMs,
  };
}

export type CutoffTaskResult = {
  episodeId: string;
  episodeDate: string;
  jobRunId: string;
  costLedgerId: string;
  requestId: string;
  idempotentReplay: boolean;
  attempt: number;
  outcome: "before_cutoff" | "human_selected" | "auto_advanced_with_hold";
  editorialHold: boolean;
  holdReason: string | null;
  status: string;
  selectionId: string | null;
  elapsedMs: number;
};

export async function runCutoffTask(
  db: SupabaseClient,
  params: {
    episodeDate?: string;
    now?: Date;
    requestId?: string;
  } = {},
): Promise<CutoffTaskResult> {
  const startedMs = Date.now();
  const now = params.now ?? new Date();
  const episodeDate = params.episodeDate ?? getMexicoCityTimeParts(now).dateStr;
  const requestId = params.requestId ?? randomUUID();
  const idempotencyKey = `editorial:cutoff:${episodeDate}`;
  const logger = createRequestLogger(requestId);

  const { schedule, source: scheduleSource } = await loadOperationalSchedule(db);
  const cutoffTime = schedule.corte_editorial;
  const cutoffCode = cutoffTime.replace(":", "");

  logger.info("editorial_cutoff_start", {
    episodeDate,
    idempotencyKey,
    cutoffTime,
    scheduleSource,
  });

  const job = await startOrResumeJob(db, {
    jobType: "editorial_cutoff",
    idempotencyKey,
    requestId,
    provider: "worker",
    operation: "editorial_cutoff_0430",
    model: null,
  });

  if (job.alreadySucceeded) {
    const { data: ep } = await db
      .from("episodes")
      .select("id, status, editorial_selection_mode, editorial_hold, editorial_hold_reason")
      .eq("episode_date", episodeDate)
      .single();

    const row = ep as {
      id: string;
      status: string;
      editorial_selection_mode: string;
      editorial_hold: boolean;
      editorial_hold_reason: string | null;
    };

    await writeAuditLog(db, {
      requestId,
      action: "editorial_cutoff_replay",
      entityType: "episode",
      entityId: row.id,
      metadata: {
        episodeDate,
        jobRunId: job.jobRunId,
        editorialHold: row.editorial_hold,
        status: row.status,
      },
    });

    return {
      episodeId: row.id,
      episodeDate,
      jobRunId: job.jobRunId,
      costLedgerId: job.costLedgerId,
      requestId,
      idempotentReplay: true,
      attempt: job.attempt,
      outcome:
        row.editorial_selection_mode === "human"
          ? "human_selected"
          : "auto_advanced_with_hold",
      editorialHold: row.editorial_hold,
      holdReason: row.editorial_hold_reason,
      status: row.status,
      selectionId: null,
      elapsedMs: Date.now() - startedMs,
    };
  }

  let episodeId: string | null = null;

  try {
    if (!isPastEditorialCutoff(now, cutoffTime)) {
      throw new Error(
        `EDITORIAL_CUTOFF_TOO_EARLY: ${now.toISOString()} is before ${cutoffTime} ${schedule.timezone}`,
      );
    }

    const { data: ep, error: epErr } = await db
      .from("episodes")
      .select("id, status, editorial_selection_mode, editorial_hold, editorial_hold_reason")
      .eq("episode_date", episodeDate)
      .single();

    if (epErr || !ep) {
      throw new Error(`EDITORIAL_CUTOFF_EPISODE_NOT_FOUND: ${epErr?.message ?? episodeDate}`);
    }

    const episode = ep as {
      id: string;
      status: string;
      editorial_selection_mode: string;
      editorial_hold: boolean;
      editorial_hold_reason: string | null;
    };
    episodeId = episode.id;

    let outcome: "human_selected" | "auto_advanced_with_hold";
    let editorialHold: boolean;
    let holdReason: string | null;
    let finalStatus = episode.status;
    let selectionId: string | null = null;

    if (episode.editorial_selection_mode === "human") {
      outcome = "human_selected";
      editorialHold = false;
      holdReason = null;

      const { error: updErr } = await db
        .from("episodes")
        .update({
          editorial_cutoff_at: now.toISOString(),
          updated_at: now.toISOString(),
        })
        .eq("id", episode.id);

      if (updErr) {
        throw new Error(`EDITORIAL_CUTOFF_UPDATE_FAILED: ${updErr.message}`);
      }
    } else {
      outcome = "auto_advanced_with_hold";
      editorialHold = true;
      holdReason =
        `EDITORIAL_ABSENCE_${cutoffCode}: sin selección humana al corte de las ${cutoffTime} ${schedule.timezone}; avance automático con retención obligatoria durante producción y QA`;

      const { data: newsRows } = await db
        .from("news_items")
        .select("id")
        .eq("episode_id", episode.id);

      const { data: latestSel } = await db
        .from("editorial_selections")
        .select("version")
        .eq("episode_id", episode.id)
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle();

      const nextSelVersion = ((latestSel as { version: number } | null)?.version ?? 0) + 1;

      const { data: selRow, error: selErr } = await db
        .from("editorial_selections")
        .insert({
          episode_id: episode.id,
          version: nextSelVersion,
          mode: "auto_absence",
          selected_news_ids: ((newsRows ?? []) as Array<{ id: string }>).map((n) => n.id),
          rejected_news_ids: [],
          decided_by: null,
          decision_reason: holdReason,
          hold_applied: true,
          request_id: requestId,
          metadata: { cutoffAt: now.toISOString() },
        })
        .select("id")
        .single();

      if (selErr || !selRow) {
        throw new Error(`EDITORIAL_CUTOFF_SELECTION_FAILED: ${selErr?.message ?? "no data"}`);
      }
      selectionId = (selRow as { id: string }).id;

      // If episode was stuck in draft/researching or already finished QA/pending_approval, transition to held.
      // If it is in scripted, keep status=scripted WITH editorial_hold=true so production & QA run while conserving hold!
      const updatePayload: Record<string, unknown> = {
        editorial_selection_mode: "auto_absence",
        editorial_hold: true,
        editorial_hold_reason: holdReason,
        editorial_cutoff_at: now.toISOString(),
        updated_at: now.toISOString(),
      };

      if (
        episode.status === "draft" ||
        episode.status === "researching" ||
        episode.status === "qa_passed" ||
        episode.status === "pending_approval"
      ) {
        updatePayload.status = "held";
        finalStatus = "held";
      }

      const { error: updErr } = await db
        .from("episodes")
        .update(updatePayload)
        .eq("id", episode.id);

      if (updErr) {
        throw new Error(`EDITORIAL_CUTOFF_HOLD_FAILED: ${updErr.message}`);
      }
    }

    const elapsedMs = Date.now() - startedMs;

    await finishJobSuccess(db, {
      jobRunId: job.jobRunId,
      costLedgerId: job.costLedgerId,
      episodeId: episode.id,
      estimatedCost: 0,
      metadata: {
        episodeDate,
        outcome,
        editorialHold,
        finalStatus,
        elapsedMs,
      },
    });

    await writeAuditLog(db, {
      requestId,
      action:
        outcome === "human_selected"
          ? "editorial_cutoff_human_confirmed"
          : "editorial_cutoff_absence_held",
      entityType: "episode",
      entityId: episode.id,
      metadata: {
        episodeDate,
        jobRunId: job.jobRunId,
        outcome,
        editorialHold,
        holdReason,
        finalStatus,
        selectionId,
      },
    });

    return {
      episodeId: episode.id,
      episodeDate,
      jobRunId: job.jobRunId,
      costLedgerId: job.costLedgerId,
      requestId,
      idempotentReplay: false,
      attempt: job.attempt,
      outcome,
      editorialHold,
      holdReason,
      status: finalStatus,
      selectionId,
      elapsedMs,
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error("editorial_cutoff_failed", { episodeDate, episodeId, error: message });

    await finishJobFailure(db, {
      jobRunId: job.jobRunId,
      costLedgerId: job.costLedgerId,
      episodeId,
      errorMessage: message,
      metadata: { episodeDate, elapsedMs: Date.now() - startedMs },
    });

    if (episodeId) {
      await writeAuditLog(db, {
        requestId,
        action: "editorial_cutoff_failed",
        entityType: "episode",
        entityId: episodeId,
        metadata: { episodeDate, jobRunId: job.jobRunId, error: message },
      });
    }

    throw error;
  }
}

export async function advanceProductionAndQaWithRetention(
  db: SupabaseClient,
  params: {
    episodeId: string;
    requestId?: string;
  },
): Promise<{
  renderJobId: string;
  qaResultId: string;
  observedHoldDuringRendering: boolean;
  observedHoldDuringQa: boolean;
  finalStatus: string;
  finalEditorialHold: boolean;
}> {
  const requestId = params.requestId ?? randomUUID();

  // 1. Transition scripted -> rendering
  const { data: renderingEp, error: renderTransErr } = await db
    .from("episodes")
    .update({ status: "rendering", updated_at: new Date().toISOString() })
    .eq("id", params.episodeId)
    .select("status, editorial_hold")
    .single();

  if (renderTransErr || !renderingEp) {
    throw new Error(`RENDER_TRANSITION_FAILED: ${renderTransErr?.message ?? "no data"}`);
  }
  const observedHoldDuringRendering = Boolean(
    (renderingEp as { editorial_hold: boolean }).editorial_hold,
  );

  const { data: renderJob, error: rjErr } = await db
    .from("render_jobs")
    .insert({
      episode_id: params.episodeId,
      resolution: "1280x720",
      status: "succeeded",
      finished_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (rjErr || !renderJob) {
    throw new Error(`RENDER_JOB_INSERT_FAILED: ${rjErr?.message ?? "no data"}`);
  }
  const renderJobId = (renderJob as { id: string }).id;

  // 2. Transition rendering -> qa_passed
  const { data: qaEp, error: qaTransErr } = await db
    .from("episodes")
    .update({ status: "qa_passed", updated_at: new Date().toISOString() })
    .eq("id", params.episodeId)
    .select("status, editorial_hold")
    .single();

  if (qaTransErr || !qaEp) {
    throw new Error(`QA_TRANSITION_FAILED: ${qaTransErr?.message ?? "no data"}`);
  }
  const observedHoldDuringQa = Boolean(
    (qaEp as { editorial_hold: boolean }).editorial_hold,
  );

  const { data: qaRow, error: qaErr } = await db
    .from("qa_results")
    .insert({
      episode_id: params.episodeId,
      render_job_id: renderJobId,
      passed: true,
      blocking_failures: [],
      metrics: {
        editorialHoldConserved: observedHoldDuringQa,
        durationSeconds: 900,
        profile: "720p",
      },
    })
    .select("id")
    .single();

  if (qaErr || !qaRow) {
    throw new Error(`QA_RESULT_INSERT_FAILED: ${qaErr?.message ?? "no data"}`);
  }
  const qaResultId = (qaRow as { id: string }).id;

  // 3. Post-QA transition: if editorial_hold is true -> held; else -> pending_approval (never auto-publish!)
  const nextStatus = observedHoldDuringQa ? "held" : "pending_approval";
  const { data: finalEp, error: finalErr } = await db
    .from("episodes")
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq("id", params.episodeId)
    .select("status, editorial_hold")
    .single();

  if (finalErr || !finalEp) {
    throw new Error(`POST_QA_TRANSITION_FAILED: ${finalErr?.message ?? "no data"}`);
  }

  await writeAuditLog(db, {
    requestId,
    action: observedHoldDuringQa
      ? "production_qa_completed_hold_conserved"
      : "production_qa_completed_pending_approval",
    entityType: "episode",
    entityId: params.episodeId,
    metadata: {
      renderJobId,
      qaResultId,
      observedHoldDuringRendering,
      observedHoldDuringQa,
      finalStatus: (finalEp as { status: string }).status,
      finalEditorialHold: (finalEp as { editorial_hold: boolean }).editorial_hold,
    },
  });

  return {
    renderJobId,
    qaResultId,
    observedHoldDuringRendering,
    observedHoldDuringQa,
    finalStatus: (finalEp as { status: string }).status,
    finalEditorialHold: (finalEp as { editorial_hold: boolean }).editorial_hold,
  };
}

export async function loadEditorialDossier(
  db: SupabaseClient,
  episodeDate: string,
) {
  const { data: episode, error: epErr } = await db
    .from("episodes")
    .select("*")
    .eq("episode_date", episodeDate)
    .single();

  if (epErr || !episode) {
    throw new Error(`DOSSIER_NOT_FOUND: ${epErr?.message ?? episodeDate}`);
  }

  const episodeId = (episode as { id: string }).id;

  const [
    newsRes,
    selectionsRes,
    scriptsRes,
    segmentsRes,
    claimsRes,
    jobsRes,
    costsRes,
    auditRes,
    rendersRes,
    qaRes,
    distRes,
  ] = await Promise.all([
    db.from("news_items").select("*").eq("episode_id", episodeId).order("collected_at", { ascending: true }),
    db.from("editorial_selections").select("*").eq("episode_id", episodeId).order("version", { ascending: true }),
    db.from("episode_scripts").select("*").eq("episode_id", episodeId).order("version", { ascending: true }),
    db.from("script_segments").select("*").eq("episode_id", episodeId).order("segment_number", { ascending: true }),
    db.from("script_claims").select("*").eq("episode_id", episodeId).order("claim_order", { ascending: true }),
    db.from("job_runs").select("*").like("idempotency_key", `editorial:%:${episodeDate}`).order("started_at", { ascending: true }),
    db.from("cost_ledger").select("*").eq("episode_id", episodeId).order("created_at", { ascending: true }),
    db.from("audit_logs").select("*").eq("entity_id", episodeId).order("created_at", { ascending: true }),
    db.from("render_jobs").select("*").eq("episode_id", episodeId).order("created_at", { ascending: true }),
    db.from("qa_results").select("*").eq("episode_id", episodeId).order("created_at", { ascending: true }),
    db.from("distribution_jobs").select("*").eq("episode_id", episodeId),
  ]);

  const scripts = (scriptsRes.data ?? []) as Array<{ id: string; version: number; is_current: boolean }>;
  const currentScript = scripts.find((s) => s.is_current) ?? scripts[scripts.length - 1] ?? null;
  const segments = (segmentsRes.data ?? []) as Array<{ script_id: string; segment_number: number }>;
  const claims = (claimsRes.data ?? []) as Array<{
    script_id: string;
    claim_type: string;
    source_refs: Array<{ sourceId: string; url: string }>;
  }>;

  const currentSegments = currentScript
    ? segments.filter((s) => s.script_id === currentScript.id)
    : [];
  const currentClaims = currentScript
    ? claims.filter((c) => c.script_id === currentScript.id)
    : [];

  const allClaimsLinked = currentClaims.every(
    (c) =>
      (c.claim_type !== "fact" && c.claim_type !== "statement") ||
      (Array.isArray(c.source_refs) && c.source_refs.length > 0 && c.source_refs.every((r) => Boolean(r.sourceId && r.url))),
  );

  return {
    episode,
    newsItems: newsRes.data ?? [],
    editorialSelections: selectionsRes.data ?? [],
    scripts,
    currentScriptId: currentScript?.id ?? null,
    segments,
    currentSegments,
    claims,
    currentClaims,
    jobRuns: jobsRes.data ?? [],
    costLedger: costsRes.data ?? [],
    auditLogs: auditRes.data ?? [],
    renderJobs: rendersRes.data ?? [],
    qaResults: qaRes.data ?? [],
    distributionJobs: distRes.data ?? [],
    integrity: {
      segmentCount: currentSegments.length,
      claimCount: currentClaims.length,
      allClaimsLinked,
      scriptVersionCount: scripts.length,
      distributionJobCount: (distRes.data ?? []).length,
    },
  };
}
