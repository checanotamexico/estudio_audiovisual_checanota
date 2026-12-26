-- Apply after editorial_cycle and enforce_release. No automatic publication.
alter table public.episodes add column panel_version uuid not null default gen_random_uuid(),
  add column panel_revision integer not null default 1;
alter table public.render_jobs add column panel_version uuid;
update public.render_jobs r set panel_version=e.panel_version from public.episodes e where e.id=r.episode_id;
create function public.panel_bind_render() returns trigger language plpgsql set search_path=public as $$
declare e episodes;
begin
 select * into strict e from episodes where id=new.episode_id for update;
 -- F3 carries the panel request UUID in job_runs.request_id. Never infer a
 -- later revision from the clock or bind an old job to the newest version.
 if new.panel_version is null and new.job_run_id is not null then
   select p.version_id into new.panel_version
   from job_runs j join panel_requests p on p.id::text=j.request_id
   where j.id=new.job_run_id and p.episode_id=e.id
     and p.operation in ('assemble','regenerate') and p.state in ('queued','running');
 end if;
 if new.panel_version is null and e.panel_revision=1 then new.panel_version=e.panel_version; end if;
 if new.panel_version is distinct from e.panel_version then raise exception 'VERSION_NOT_CURRENT'; end if;
 return new;
end $$;
create trigger panel_bind_render before insert or update on public.render_jobs for each row execute function public.panel_bind_render();

create table public.panel_requests(
 id uuid primary key default gen_random_uuid(), episode_id uuid not null references public.episodes on delete cascade,
 version_id uuid not null, actor uuid references auth.users, operation text not null,
 request_key text not null unique, payload jsonb not null, result jsonb not null default '{}',
 state text not null default 'done', attempt integer not null default 1,
 created_at timestamptz not null default clock_timestamp(), updated_at timestamptz not null default clock_timestamp());
alter table public.panel_requests enable row level security;
revoke all on public.panel_requests from public,anon,authenticated,service_role;
grant select on public.panel_requests to service_role;
grant select on public.script_segments,public.editorial_selections,public.episode_scripts to service_role;

create or replace function public.validate_episode_status_transition()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if old.editorial_hold and not new.editorial_hold and new.status in ('scripted','rendering','qa_passed','qa_failed')
 then raise exception 'EDITORIAL_HOLD_RETENTION_VIOLATION'; end if;
 if new.editorial_hold and new.status in ('approved','published') then raise exception 'EDITORIAL_HOLD_ACTIVE'; end if;
 if old.status=new.status or
 (new.status='rendering' and old.status in ('approved','pending_approval','held','qa_passed')
   and new.panel_version<>old.panel_version and new.master_sha256 is null)
 or (new.status='held' and old.status not in ('published','rendering'))
 or (old.status='draft' and new.status='researching')
 or (old.status='researching' and new.status='scripted')
 or (old.status='scripted' and new.status='rendering')
 or (old.status='rendering' and new.status in ('qa_passed','qa_failed'))
 or (old.status='qa_failed' and new.status='rendering')
 or (old.status in ('qa_passed','held') and new.status='pending_approval')
 or (old.status='pending_approval' and new.status='approved')
 or (old.status='approved' and new.status='published') then return new; end if;
 raise exception 'INVALID_STATUS_TRANSITION';
end $$;

create function public.panel_action(p_episode uuid,p_actor uuid,p_operation text,p_body jsonb,p_key text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare e episodes; c release_candidate; req panel_requests; prior panel_requests; sig publication_signatures;
 reason text:=trim(coalesce(p_body->>'reason','')); ids uuid[]; channel_name text;
 result_data jsonb:='{}'; next_state text:='done'; latest_render uuid; script uuid;
begin
 if coalesce(length(p_key),0) not between 1 and 256 then raise exception 'VALIDATION_ERROR'; end if;
 if p_operation not in ('worker','provider') and not exists(select from profiles where id=p_actor and role='admin' and is_active)
 then raise exception 'ADMIN_REQUIRED'; end if;
 select * into strict e from episodes where id=p_episode for update;
 select * into prior from panel_requests where request_key=p_key;
 if found then
  if prior.actor is distinct from p_actor or prior.operation<>p_operation or prior.episode_id<>p_episode or prior.payload<>p_body
  then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
  return prior.result;
 end if;
 if (p_body->>'version_id') is distinct from e.panel_version::text then raise exception 'VERSION_NOT_CURRENT'; end if;
 if e.status='published' and p_operation not in ('provider','worker') then raise exception 'ALREADY_PUBLISHED'; end if;
 select * into sig from publication_signatures where episode_id=e.id;
 select id into latest_render from render_jobs where episode_id=e.id and panel_version=e.panel_version order by created_at desc,id desc limit 1;
 select * into c from release_candidate where id=e.id and render_id=latest_render;
 select id into script from episode_scripts where episode_id=e.id and is_current;
 insert into panel_requests(episode_id,version_id,actor,operation,request_key,payload)
 values(e.id,e.panel_version,p_actor,p_operation,p_key,p_body) returning * into req;
 if p_operation in ('approve','final','publish') then
  if p_operation='publish' and sig.id is null then raise exception 'PUBLISH_BLOCKED'; end if;
  if c.id is null or e.editorial_hold then raise exception 'QA_BLOCKED'; end if;
  if c.sha256 is distinct from (p_body->>'sha256') or c.render_id::text is distinct from (p_body->>'render_id')
   or c.storage_key is distinct from (p_body->>'storage_key') then raise exception 'APPROVAL_HASH_MISMATCH'; end if;
 end if;
 case
 when p_operation='approve' then
  if e.status='qa_passed' then update episodes set status='pending_approval' where id=e.id; end if;
  perform approve_episode(e.id,p_actor,reason);
 when p_operation='final' then
  if sig.id is not null then raise exception 'ALREADY_SIGNED'; end if;
  if e.status<>'approved' or (p_body->'confirm') is distinct from 'true'::jsonb then raise exception 'APPROVAL_REQUIRED'; end if;
  sig:=sign_episode(e.id,c.sha256,p_actor,c.render_id,c.storage_key);
  result_data:=jsonb_build_object('approval_id',sig.id,'signed_at',sig.signed_at,'sha256',sig.artifact_sha256);
 when p_operation in ('hold','regenerate') then
  if reason='' then raise exception 'REASON_REQUIRED'; end if;
  if exists(select from distribution_jobs where episode_id=e.id and status not in ('failed','cancelled')) then raise exception 'DISTRIBUTION_ACTIVE'; end if;
  result_data:=jsonb_build_object('previous_hash',e.master_sha256,'previous_signature',to_jsonb(sig),'previous_render',latest_render,'revision',e.panel_revision);
  delete from publication_signatures where episode_id=e.id;
  if p_operation='hold' then
   update episodes set status='held',editorial_hold=true,editorial_hold_reason=reason where id=e.id;
  else
   if coalesce(p_body->>'scope','') not in ('segment','full') or
    (p_body->>'scope'='segment' and not exists(select from script_segments where script_id=script and id::text=p_body->>'segment_id'))
    then raise exception 'INVALID_SCOPE'; end if;
   if e.status not in ('approved','held','pending_approval','qa_passed','qa_failed') then raise exception 'INVALID_STATUS'; end if;
   update episodes set status='rendering',panel_version=gen_random_uuid(),panel_revision=panel_revision+1,master_sha256=null
    where id=e.id returning * into e;
   next_state:='queued';
  end if;
 when p_operation='release' then
  if reason='' or not e.editorial_hold or e.status not in ('held','qa_passed') then raise exception 'INVALID_STATUS'; end if;
  update episodes set status='pending_approval',editorial_hold=false,editorial_hold_reason=null where id=e.id;
 when p_operation in ('verify','approve-news') then
  if e.status not in ('draft','researching') then raise exception 'EDITORIAL_LOCKED'; end if;
  if p_operation='verify' and (coalesce(p_body->>'status','')<>'verified' or
   coalesce(jsonb_array_length(p_body->'independent_sources'),0)<1) then raise exception 'VALIDATION_ERROR'; end if;
  update news_items set metadata=metadata||case when p_operation='verify' then
   jsonb_build_object('status','verified','independent_sources',p_body->'independent_sources','editor_note',p_body->>'editor_note')
   else '{"status":"approved"}'::jsonb end
   where episode_id=e.id and id::text=p_body->>'news_id' and (p_operation='verify' or metadata->>'status'='verified');
  if not found then raise exception 'NEWS_NOT_VERIFIED'; end if;
 when p_operation='select-news' then
  if e.status not in ('draft','researching') then raise exception 'EDITORIAL_LOCKED'; end if;
  select array_agg(id) into ids from news_items where episode_id=e.id and metadata->>'status'='approved' and (p_body->'news_item_ids') ? id::text;
  if ids is null or cardinality(ids)<>jsonb_array_length(p_body->'news_item_ids') then raise exception 'NEWS_NOT_APPROVED'; end if;
  insert into editorial_selections(episode_id,version,mode,selected_news_ids,decided_by,decision_reason,request_id)
   select e.id,coalesce(max(version),0)+1,'human',ids,p_actor,coalesce(p_body->>'selection_note','Panel'),req.id::text from editorial_selections where episode_id=e.id;
  update episodes set editorial_selection_mode='human',editorial_selected_at=now(),editorial_selected_by=p_actor where id=e.id;
 when p_operation in ('generate','assemble','prepare') then
  if p_operation='generate' and (e.editorial_selection_mode='pending' or e.status not in ('draft','researching')) then raise exception 'SELECTION_REQUIRED'; end if;
  if p_operation='assemble' and (e.status<>'scripted' or script is null or not exists(select from script_segments where script_id=script)
   or exists(select from script_segments s where s.script_id=script and not exists(
    select from panel_requests x where x.version_id=e.panel_version and x.operation='worker'
    and x.payload->>'event'='qa.completed' and x.payload->>'segment_id'=s.id::text and x.payload->>'passed'='true')))
   then raise exception 'QA_BLOCKED'; end if;
  if p_operation='prepare' and c.id is null then raise exception 'QA_BLOCKED'; end if;
  next_state:='queued';
 when p_operation='retry' then
  update panel_requests set state='queued',attempt=attempt+1,updated_at=now()
   where id::text=p_body->>'job_id' and version_id=e.panel_version and state='failed' returning * into prior;
  if not found then raise exception 'NOT_RETRYABLE'; end if;
  result_data:=jsonb_build_object('job_id',prior.id);
 when p_operation='publish' then
  if coalesce(jsonb_array_length(p_body->'channels'),0)=0 then raise exception 'VALIDATION_ERROR'; end if;
  for channel_name in select jsonb_array_elements_text(p_body->'channels') loop
   if not exists(select from panel_requests where version_id=e.panel_version and operation='final'
    and result->>'approval_id'=sig.id::text and (payload->'scope') ? channel_name) then raise exception 'PUBLISH_BLOCKED'; end if;
   perform queue_distribution(e.id,channel_name,c.sha256,e.panel_version::text||':'||channel_name);
  end loop;
 when p_operation in ('worker','provider') then
  if p_operation='worker' then
   update panel_requests set state=case p_body->>'event' when 'job.failed' then 'failed' when 'job.completed' then 'done'
    when 'job.started' then 'running' when 'job.progress' then 'running' when 'qa.completed' then state else null end,
    updated_at=now(),result=result||jsonb_build_object('progress',p_body->'progress','error',p_body->'error')
    where version_id=e.panel_version and id::text=p_body->>'job_id' and state in ('queued','running');
   if not found then raise exception 'JOB_NOT_ACTIVE'; end if;
  end if;
 else raise exception 'INVALID_OPERATION';
 end case;
 result_data:=jsonb_build_object('request_id',req.id,'episode_id',e.id,'version_id',e.panel_version,'job_id',case when next_state='queued' then req.id end,'status',next_state)||result_data;
 update panel_requests set state=next_state,version_id=e.panel_version,result=result_data where id=req.id;
 insert into audit_logs(request_id,actor_id,action,entity_type,entity_id,metadata)
 values(req.id::text,p_actor,p_operation,'episode',e.id,result_data||jsonb_build_object('reason',reason,'scope',p_body->'scope'));
 return result_data;
end $$;
revoke all on function public.panel_action(uuid,uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.panel_action(uuid,uuid,text,jsonb,text) to service_role;

create function public.panel_snapshot(p_id uuid) returns jsonb language sql stable security invoker set search_path=public as $$
select jsonb_build_object(
 'episode',to_jsonb(e),
 'news',(select jsonb_agg(n order by collected_at) from news_items n where episode_id=e.id),
 'scripts',(select jsonb_agg(s order by version desc) from episode_scripts s where episode_id=e.id),
 'segments',(select jsonb_agg(t order by segment_number) from script_segments t join episode_scripts s on s.id=t.script_id where t.episode_id=e.id and s.is_current),
 'render',to_jsonb(r),'master',to_jsonb(m),
 'qa',(select to_jsonb(q) from qa_results q where q.render_job_id=r.id and q.episode_id=e.id order by created_at desc,id desc limit 1),
 'approval',(select to_jsonb(a) from episode_approvals a where episode_id=e.id order by approved_at desc limit 1),
 'signature',(select to_jsonb(s) from publication_signatures s where episode_id=e.id),
 'jobs',(select jsonb_agg(to_jsonb(j)-'payload' order by created_at desc) from panel_requests j where episode_id=e.id and operation in ('assemble','generate','prepare','regenerate')),
 'costs',(select jsonb_agg(jsonb_build_object('provider',provider,'operation',operation,'amount',estimated_cost,'currency',currency)) from cost_ledger where episode_id=e.id),
 'distribution',(select jsonb_agg(d) from distribution_jobs d where episode_id=e.id),
 'history',(select jsonb_agg(a order by created_at desc) from audit_logs a where entity_type='episode' and entity_id=e.id::text)
)
from episodes e
left join lateral (select * from render_jobs where episode_id=e.id and panel_version=e.panel_version order by created_at desc,id desc limit 1) r on true
left join media_assets m on m.id=r.output_asset_id and m.episode_id=e.id and m.asset_type='master'
where e.id=p_id
$$;
revoke all on function public.panel_snapshot(uuid) from public,anon,authenticated;
grant execute on function public.panel_snapshot(uuid) to service_role;
