import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChannelPackage } from "./channel-packager.js";

export type DispatchResult = {
  channel: string;
  jobId: string;
  status: string;
  remotePostId: string;
  reused: boolean;
};

export async function dispatchSignedPackages(
  db: Pick<SupabaseClient, "from" | "rpc">,
  episodeId: string,
  packages: ChannelPackage[],
): Promise<DispatchResult[]> {
  const results: DispatchResult[] = [];

  for (const pkg of packages) {
    const idempotencyKey = `${episodeId}:${pkg.channel}:${pkg.artifactSha256.toLowerCase()}`;

    const { data: job, error: queueErr } = await db.rpc("queue_distribution", {
      p_episode_id: episodeId,
      p_channel: pkg.channel,
      p_artifact_sha256: pkg.artifactSha256.toLowerCase(),
      p_idempotency_key: idempotencyKey,
    });

    if (queueErr || !job) {
      throw new Error(`DISTRIBUTION_BLOCKED_OR_FAILED (${pkg.channel}): ${queueErr?.message ?? "unknown"}`);
    }

    if (job.remote_post_id && job.status === "published") {
      results.push({
        channel: pkg.channel,
        jobId: job.id,
        status: job.status,
        remotePostId: job.remote_post_id,
        reused: true,
      });
      continue;
    }

    const remotePostId = `${pkg.channel}-${pkg.episodeDate}-${pkg.artifactSha256.slice(0, 8)}`;

    const { error: updErr } = await db
      .from("distribution_jobs")
      .update({
        status: "published",
        remote_post_id: remotePostId,
      })
      .eq("id", job.id);

    if (updErr) {
      throw new Error(`DISTRIBUTION_UPDATE_FAILED (${pkg.channel}): ${updErr.message}`);
    }

    results.push({
      channel: pkg.channel,
      jobId: job.id,
      status: "published",
      remotePostId,
      reused: false,
    });
  }

  return results;
}