CREATE OR REPLACE FUNCTION public.approve_episode(p_episode_id uuid, p_reviewer_id uuid, p_notes text DEFAULT NULL::text)
 RETURNS episodes
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  approved_episode public.episodes;
begin
  if not exists (
    select 1
    from auth.users
    where id = p_reviewer_id
  ) then
    raise exception 'APPROVAL_REJECTED: reviewer does not exist';
  end if;

  insert into public.episode_approvals (
    episode_id,
    approved_by,
    decision,
    notes
  )
  values (
    p_episode_id,
    p_reviewer_id,
    'approved',
    p_notes
  );

  update public.episodes
  set
    status = 'approved',
    updated_at = now()
  where id = p_episode_id
    and status = 'pending_approval'
  returning * into approved_episode;

  if approved_episode.id is null then
    raise exception
      'APPROVAL_REJECTED: episode must be pending_approval';
  end if;

  return approved_episode;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.hold_unapproved_episodes(p_episode_date date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  affected_count integer;
begin
  update public.episodes
  set
    status = 'held',
    updated_at = now()
  where episode_date = p_episode_date
    and status = 'pending_approval'
    and not exists (
      select 1
      from public.episode_approvals
      where episode_id = episodes.id
        and decision = 'approved'
    );

  get diagnostics affected_count = row_count;
  return affected_count;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND role = 'admin'
      AND is_active = true
  );
$function$
;
CREATE OR REPLACE FUNCTION public.prevent_unsigned_publication()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  episode_status public.episode_status;
  signed_hash text;
  has_human_approval boolean;
begin
  select status
  into episode_status
  from public.episodes
  where id = new.episode_id;

  select exists (
    select 1
    from public.episode_approvals
    where episode_id = new.episode_id
      and decision = 'approved'
  )
  into has_human_approval;

  select artifact_sha256
  into signed_hash
  from public.publication_signatures
  where episode_id = new.episode_id;

  if episode_status <> 'approved' or not has_human_approval then
    raise exception 'PUBLICATION_BLOCKED: human approval is required';
  end if;

  if signed_hash is null or signed_hash <> new.artifact_sha256 then
    raise exception 'PUBLICATION_BLOCKED: invalid or missing SHA-256 signature';
  end if;

  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.queue_distribution(p_episode_id uuid, p_channel text, p_artifact_sha256 text, p_idempotency_key text)
 RETURNS distribution_jobs
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
;
CREATE OR REPLACE FUNCTION public.require_human_approval()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.status = 'approved'
     and not exists (
       select 1
       from public.episode_approvals
       where episode_id = new.id
         and decision = 'approved'
     )
  then
    raise exception 'APPROVAL_REQUIRED: no approved human review exists';
  end if;

  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.sign_episode(p_episode_id uuid, p_artifact_sha256 text, p_signed_by uuid)
 RETURNS publication_signatures
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  signed_record public.publication_signatures;
  episode_status public.episode_status;
  existing_master_hash text;
begin
  if p_artifact_sha256 !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'SIGNATURE_REJECTED: invalid SHA-256 format';
  end if;

  if not exists (
    select 1
    from auth.users
    where id = p_signed_by
  ) then
    raise exception 'SIGNATURE_REJECTED: signer does not exist';
  end if;

  select status, master_sha256
  into episode_status, existing_master_hash
  from public.episodes
  where id = p_episode_id
  for update;

  if episode_status is null then
    raise exception 'SIGNATURE_REJECTED: episode does not exist';
  end if;

  if episode_status <> 'approved' then
    raise exception 'SIGNATURE_REJECTED: episode is not approved';
  end if;

  if not exists (
    select 1
    from public.episode_approvals
    where episode_id = p_episode_id
      and decision = 'approved'
  ) then
    raise exception 'SIGNATURE_REJECTED: human approval is required';
  end if;

  if existing_master_hash is not null
     and lower(existing_master_hash) <> lower(p_artifact_sha256) then
    raise exception 'SIGNATURE_REJECTED: hash does not match master artifact';
  end if;

  update public.episodes
  set
    master_sha256 = lower(p_artifact_sha256),
    updated_at = now()
  where id = p_episode_id;

  insert into public.publication_signatures (
    episode_id,
    artifact_sha256,
    signed_by
  )
  values (
    p_episode_id,
    lower(p_artifact_sha256),
    p_signed_by
  )
  returning * into signed_record;

  return signed_record;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.start_job(p_job_type text, p_idempotency_key text, p_request_id text, p_provider text, p_operation text, p_model text DEFAULT NULL::text, p_episode_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(job_run_id uuid, cost_ledger_id uuid, already_exists boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
;
CREATE OR REPLACE FUNCTION public.validate_episode_status_transition()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if old.status = new.status then
    return new;
  end if;

  if not (
    (old.status = 'draft' and new.status = 'researching')
    or (old.status = 'researching' and new.status = 'scripted')
    or (old.status = 'scripted' and new.status = 'rendering')
    or (old.status = 'rendering' and new.status in ('qa_passed', 'qa_failed'))
    or (old.status = 'qa_failed' and new.status = 'rendering')
    or (old.status = 'qa_passed' and new.status = 'pending_approval')
    or (old.status = 'pending_approval' and new.status in ('approved', 'held'))
    or (old.status = 'approved' and new.status = 'published')
  ) then
    raise exception
      'INVALID_STATUS_TRANSITION: % -> %',
      old.status,
      new.status;
  end if;

  return new;
end;
$function$
;
