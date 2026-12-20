create or replace function public.require_human_approval()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
$$;

drop trigger if exists require_human_approval_on_episode
on public.episodes;

create trigger require_human_approval_on_episode
before insert or update of status on public.episodes
for each row
execute function public.require_human_approval();

create or replace function public.prevent_unsigned_publication()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
$$;

revoke all on function public.require_human_approval()
from public, anon, authenticated;

grant execute on function public.require_human_approval()
to service_role;
