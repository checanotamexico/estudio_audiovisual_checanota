create or replace function public.sign_episode(
  p_episode_id uuid,
  p_artifact_sha256 text,
  p_signed_by uuid
)
returns public.publication_signatures
language plpgsql
security definer
set search_path = public
as $$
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
$$;

revoke all on function public.sign_episode(uuid, text, uuid)
from public, anon, authenticated;

grant execute on function public.sign_episode(uuid, text, uuid)
to service_role;
