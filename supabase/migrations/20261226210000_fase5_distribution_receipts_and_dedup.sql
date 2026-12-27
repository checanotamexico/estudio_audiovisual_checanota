-- F5: Verifiable provider receipts, operational/simulation separation, and cross-key deduplication
-- Preserves F1 PIL-01 contract: HTTP 409 (SQLSTATE PT409) with message 'PUBLISH_BLOCKED'

alter table public.distribution_jobs
  add column if not exists delivery_mode text not null default 'operational'
    check (delivery_mode in ('operational', 'simulation')),
  add column if not exists provider_receipt jsonb,
  add column if not exists attempt_count integer not null default 0
    check (attempt_count >= 0),
  add column if not exists last_error text,
  add column if not exists updated_at timestamptz not null default now();

-- Prevent duplicate publications of the same signed content on the same channel even with a different idempotency_key
create unique index if not exists distribution_jobs_unique_episode_channel_hash_idx
  on public.distribution_jobs (episode_id, channel, artifact_sha256);

-- Enforce that operational published status requires a verifiable provider receipt and non-empty remote_post_id
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'distribution_jobs_published_requires_receipt_chk'
  ) then
    alter table public.distribution_jobs
      add constraint distribution_jobs_published_requires_receipt_chk
      check (
        status <> 'published'
        or (
          delivery_mode = 'operational'
          and remote_post_id is not null
          and length(trim(remote_post_id)) > 0
          and provider_receipt is not null
        )
      );
  end if;
end $$;

create or replace function public.queue_distribution(
  p_episode_id uuid,
  p_channel text,
  p_artifact_sha256 text,
  p_idempotency_key text
)
returns public.distribution_jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  job public.distribution_jobs;
  existing_by_content public.distribution_jobs;
  v_hash text := lower(p_artifact_sha256);
begin
  -- PIL-01 contract: unsigned or mismatched signature MUST return SQLSTATE PT409 / PUBLISH_BLOCKED (HTTP 409)
  if not exists (
    select 1
    from public.publication_signatures
    where episode_id = p_episode_id
      and artifact_sha256 = v_hash
  ) then
    raise sqlstate 'PT409' using message = 'PUBLISH_BLOCKED';
  end if;

  -- Detect different idempotency_key attempting to duplicate an already queued/published channel delivery
  select * into existing_by_content
  from public.distribution_jobs
  where episode_id = p_episode_id
    and channel = p_channel
    and artifact_sha256 = v_hash
    and idempotency_key <> p_idempotency_key;

  if found then
    raise sqlstate 'PT409' using
      message = 'PUBLISH_BLOCKED',
      detail = 'duplicate content with different idempotency_key (existing_job=' || existing_by_content.id::text || ')';
  end if;

  insert into public.distribution_jobs as d (
    episode_id,
    channel,
    artifact_sha256,
    idempotency_key,
    delivery_mode
  )
  values (
    p_episode_id,
    p_channel,
    v_hash,
    p_idempotency_key,
    'operational'
  )
  on conflict (idempotency_key) do update set
    status = d.status,
    updated_at = now()
  where d.episode_id = excluded.episode_id
    and d.channel = excluded.channel
    and d.artifact_sha256 = excluded.artifact_sha256
  returning * into job;

  if not found then
    raise sqlstate 'PT409' using
      message = 'PUBLISH_BLOCKED',
      detail = 'conflicting idempotency_key';
  end if;

  return job;
end;
$$;

revoke all on function public.queue_distribution(uuid, text, text, text)
from public, anon, authenticated;

grant execute on function public.queue_distribution(uuid, text, text, text)
to service_role;
