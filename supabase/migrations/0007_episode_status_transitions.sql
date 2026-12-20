create or replace function public.validate_episode_status_transition()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
$$;

drop trigger if exists validate_episode_status_transition
on public.episodes;

create trigger validate_episode_status_transition
before update of status on public.episodes
for each row
execute function public.validate_episode_status_transition();

revoke all on function public.validate_episode_status_transition()
from public, anon, authenticated;

grant execute on function public.validate_episode_status_transition()
to service_role;
