alter table public.distribution_jobs
add column if not exists idempotency_key text;

update public.distribution_jobs
set idempotency_key = episode_id::text || ':' || channel || ':' || artifact_sha256
where idempotency_key is null;

alter table public.distribution_jobs
alter column idempotency_key set not null;

create unique index if not exists distribution_jobs_idempotency_key_idx
on public.distribution_jobs(idempotency_key);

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
  existing_job public.distribution_jobs;
  queued_job public.distribution_jobs;
begin
  select *
  into existing_job
  from public.distribution_jobs
  where idempotency_key = p_idempotency_key;

  if existing_job.id is not null then
    return existing_job;
  end if;

  insert into public.distribution_jobs (
    episode_id,
    channel,
    artifact_sha256,
    idempotency_key,
    status
  )
  values (
    p_episode_id,
    p_channel,
    lower(p_artifact_sha256),
    p_idempotency_key,
    'queued'
  )
  returning * into queued_job;

  return queued_job;
end;
$$;

revoke all on function public.queue_distribution(uuid, text, text, text)
from public, anon, authenticated;

grant execute on function public.queue_distribution(uuid, text, text, text)
to service_role;
