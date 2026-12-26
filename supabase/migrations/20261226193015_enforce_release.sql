-- A render is the release version. Existing approvals carry no evidence.
alter table public.episode_approvals add column release_render uuid, add column release_hash text;
alter table public.publication_signatures add column release_render uuid;
grant select on public.profiles to authenticated, service_role;
revoke insert,update,delete,truncate,trigger,references on public.audit_logs,public.profiles, public.episode_approvals,
  public.publication_signatures, public.distribution_jobs, public.qa_results,
  public.media_assets, public.render_jobs, public.episodes from public,anon,authenticated;
revoke insert,update,delete on public.publication_signatures from service_role;

create view public.release_candidate with (security_invoker=true) as
select e.id, e.status, r.id render_id, m.storage_key, m.sha256
from public.episodes e
cross join lateral (select * from public.render_jobs where episode_id=e.id
  order by created_at desc,id desc limit 1) r
join public.media_assets m on m.id=r.output_asset_id and m.episode_id=e.id
cross join lateral (select * from public.qa_results where render_job_id=r.id
  order by created_at desc,id desc limit 1) q
where r.status='succeeded' and q.episode_id=e.id and q.passed and q.blocking_failures='[]'
  and m.asset_type='master' and m.sha256=e.master_sha256 and m.sha256 ~ '^[a-f0-9]{64}$'
  and m.storage_key ~ '^(maestros|finales)/.+' and m.storage_key not like '%..%';
revoke all on public.release_candidate from public,anon,authenticated;
grant select on public.release_candidate to service_role;

create function public.guard_release() returns trigger language plpgsql set search_path=public as $$
declare c public.release_candidate;
begin
  if tg_table_name='episode_approvals' then
    if not exists(select from profiles where id=new.approved_by and role='admin' and is_active)
      then raise exception 'ADMIN_REQUIRED'; end if;
    if new.decision <> 'approved' then return new; end if;
  end if;
  perform 1 from episodes where id=new.episode_id for update;
  select * into c from release_candidate where id=new.episode_id;
  if not found then raise exception 'PUBLICATION_BLOCKED: current master and QA required'; end if;
  if tg_table_name='episode_approvals' then
    if c.status <> 'pending_approval' then raise exception 'INVALID_STATE'; end if;
    new.release_render=c.render_id;
    new.release_hash=c.sha256;
    return new;
  end if;
  if c.status not in ('approved','published') or new.artifact_sha256 is distinct from c.sha256
    or not exists(select from episode_approvals a join profiles p on p.id=a.approved_by
      where a.episode_id=c.id and a.decision='approved' and a.release_render=c.render_id
      and a.release_hash=c.sha256 and p.role='admin' and p.is_active)
    then raise exception 'PUBLICATION_BLOCKED: approval or digest'; end if;
  if tg_table_name='publication_signatures' then
    if new.release_render is distinct from c.render_id or not exists
      (select from profiles where id=new.signed_by and role='admin' and is_active)
      then raise exception 'SIGNATURE_REJECTED'; end if;
  elsif not exists(select from publication_signatures where episode_id=c.id
    and release_render=c.render_id and artifact_sha256=c.sha256)
    then raise exception 'PUBLICATION_BLOCKED: signature'; end if;
  return new;
end $$;
create trigger guard_approval before insert or update on public.episode_approvals for each row execute function public.guard_release();
create trigger guard_signature before insert or update on public.publication_signatures for each row execute function public.guard_release();
create trigger guard_distribution before insert or update on public.distribution_jobs for each row execute function public.guard_release();

drop function public.sign_episode(uuid,text,uuid);
create function public.sign_episode(p_episode_id uuid,p_artifact_sha256 text,p_signed_by uuid,p_render_id uuid,p_storage_key text)
returns public.publication_signatures language plpgsql security definer set search_path=public as $$
declare s public.publication_signatures;
begin
  perform 1 from episodes where id=p_episode_id for update;
  if not exists(select from release_candidate where id=p_episode_id and render_id=p_render_id
    and storage_key=p_storage_key and status='approved' and sha256=p_artifact_sha256)
    then raise exception 'SIGNATURE_REJECTED: stale or invalid master'; end if;
  insert into publication_signatures(episode_id,artifact_sha256,signed_by,release_render)
    values(p_episode_id,p_artifact_sha256,p_signed_by,p_render_id) returning * into s;
  return s;
end $$;
revoke all on function public.sign_episode(uuid,text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.sign_episode(uuid,text,uuid,uuid,text) to service_role;

-- Revalidate the signature even on a retry. A conflicting key cannot return
-- another episode's job. The no-op update runs the same checks as an insert.
create or replace function public.queue_distribution(p_episode_id uuid,p_channel text,
  p_artifact_sha256 text,p_idempotency_key text)
returns public.distribution_jobs language plpgsql security definer set search_path=public as $$
declare job public.distribution_jobs;
begin
  if not exists (select from public.publication_signatures
    where episode_id=p_episode_id and artifact_sha256=lower(p_artifact_sha256)) then
    raise sqlstate 'PT409' using message='PUBLISH_BLOCKED';
  end if;
  insert into distribution_jobs as d(episode_id,channel,artifact_sha256,idempotency_key)
  values(p_episode_id,p_channel,lower(p_artifact_sha256),p_idempotency_key)
  on conflict(idempotency_key) do update set status=d.status
    where d.episode_id=excluded.episode_id and d.channel=excluded.channel
      and d.artifact_sha256=excluded.artifact_sha256
  returning * into job;
  if not found then raise exception 'PUBLICATION_BLOCKED: conflicting key'; end if;
  return job;
end $$;
revoke all on function public.queue_distribution(uuid,text,text,text) from public,anon,authenticated;

create function public.audit_signature() returns trigger language plpgsql set search_path=public as $$
begin
  insert into audit_logs(request_id,actor_id,action,entity_type,entity_id,metadata)
  values(new.id::text,new.signed_by,'sign_episode','episode',new.episode_id::text,
    jsonb_build_object('render',new.release_render,'sha256',new.artifact_sha256));
  return new;
end $$;
create trigger audit_signature after insert on public.publication_signatures
for each row execute function public.audit_signature();

-- Normalize grants even when Supabase default privileges differ from vanilla PostgreSQL.
do $$
declare t text;
begin
  foreach t in array array['profiles','characters','audit_logs','episodes','episode_approvals',
    'publication_signatures','distribution_jobs','job_runs','cost_ledger','media_assets',
    'episode_scripts','news_items','render_jobs','qa_results','voice_catalog'] loop
    execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
    if t <> 'voice_catalog' then
      execute format('grant select on public.%I to authenticated',t);
    end if;
    if t in ('profiles','publication_signatures','audit_logs') then
      execute format('grant select on public.%I to service_role',t);
    else
      execute format('grant select,insert,update,delete on public.%I to service_role',t);
    end if;
  end loop;
end $$;
