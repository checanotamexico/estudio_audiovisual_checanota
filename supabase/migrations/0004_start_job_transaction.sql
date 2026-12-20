create or replace function public.start_job(
  p_job_type text,
  p_idempotency_key text,
  p_request_id text,
  p_provider text,
  p_operation text,
  p_model text default null,
  p_episode_id uuid default null
)
returns table (
  job_run_id uuid,
  cost_ledger_id uuid,
  already_exists boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job_id uuid;
  v_ledger_id uuid;
  v_existing boolean := false;
begin
  select id into v_job_id
  from public.job_runs
  where idempotency_key = p_idempotency_key;

  if v_job_id is not null then
    v_existing := true;
  else
    insert into public.job_runs (
      job_type,
      idempotency_key,
      request_id,
      status
    )
    values (
      p_job_type,
      p_idempotency_key,
      p_request_id,
      'started'
    )
    returning id into v_job_id;
  end if;

  select id into v_ledger_id
  from public.cost_ledger
  where idempotency_key = p_idempotency_key || ':cost';

  if v_ledger_id is null then
    insert into public.cost_ledger (
      episode_id,
      job_run_id,
      provider,
      model,
      operation,
      request_id,
      idempotency_key
    )
    values (
      p_episode_id,
      v_job_id,
      p_provider,
      p_model,
      p_operation,
      p_request_id,
      p_idempotency_key || ':cost'
    )
    returning id into v_ledger_id;
  end if;

  return query
  select v_job_id, v_ledger_id, v_existing;
end;
$$;

revoke all on function public.start_job(
  text, text, text, text, text, text, uuid
) from public, anon, authenticated;

grant execute on function public.start_job(
  text, text, text, text, text, text, uuid
) to service_role;
