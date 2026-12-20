create or replace function public.hold_unapproved_episodes(
  p_episode_date date
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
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
$$;

revoke all on function public.hold_unapproved_episodes(date)
from public, anon, authenticated;

grant execute on function public.hold_unapproved_episodes(date)
to service_role;
