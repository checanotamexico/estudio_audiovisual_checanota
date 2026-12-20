create or replace function public.approve_episode(
  p_episode_id uuid,
  p_reviewer_id uuid,
  p_notes text default null
)
returns public.episodes
language plpgsql
security definer
set search_path = public
as $$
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
$$;

revoke all on function public.approve_episode(uuid, uuid, text)
from public, anon, authenticated;

grant execute on function public.approve_episode(uuid, uuid, text)
to service_role;
