begin;
do $$
declare e uuid; r text;
begin
 insert into episodes(episode_date) values(current_date) returning id into e;
 foreach r in array array['anon','authenticated'] loop
 if has_function_privilege(r,'sign_episode(uuid,text,uuid,uuid,text)','execute')
 or has_function_privilege(r,'queue_distribution(uuid,text,text,text)','execute')
 or has_table_privilege(r,'publication_signatures','insert') then raise exception 'unexpected grant'; end if;
 end loop;
 begin
 perform queue_distribution(e,'web',repeat('a',64),'f1-test');
 raise exception 'unexpected distribution';
 exception when sqlstate 'PT409' then if sqlerrm <> 'PUBLISH_BLOCKED' then raise; end if;
 end;
 begin
 perform sign_episode(e,repeat('a',64),gen_random_uuid(),gen_random_uuid(),'finales/test');
 raise exception 'unexpected signature';
 exception when raise_exception then if sqlerrm not like 'SIGNATURE_REJECTED%' then raise; end if;
 end;
 if exists(select from distribution_jobs) or exists(select from publication_signatures) then raise exception 'side effect'; end if;
end $$;
do $$
declare
  u uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); a uuid:=gen_random_uuid();
  r uuid:=gen_random_uuid(); h text:=repeat('a',64); k text:='finales/test.mp4';
begin
  insert into auth.users(id) values(u);
  insert into profiles(id,role) values(u,'viewer');
  insert into episodes(id,episode_date,status,master_sha256) values(e,current_date+1,'pending_approval',h);
  insert into media_assets(id,episode_id,asset_type,storage_key,sha256) values(a,e,'master',k,h);
  insert into render_jobs(id,episode_id,status,output_asset_id) values(r,e,'succeeded',a);
  begin
    perform approve_episode(e,u);
    raise exception 'viewer approved';
  exception when raise_exception then if sqlerrm <> 'ADMIN_REQUIRED' then raise; end if; end;
  update profiles set role='admin' where id=u;
  begin
    perform approve_episode(e,u);
    raise exception 'missing QA accepted';
  exception when raise_exception then if sqlerrm not like 'PUBLICATION_BLOCKED%' then raise; end if; end;
  insert into qa_results(episode_id,render_job_id,passed) values(e,r,true);
  begin
    perform sign_episode(e,h,u,r,k);
    raise exception 'unsigned approval';
  exception when raise_exception then if sqlerrm not like 'SIGNATURE_REJECTED%' then raise; end if; end;
  perform approve_episode(e,u);
  begin
    perform sign_episode(e,repeat('b',64),u,r,k);
    raise exception 'bad hash';
  exception when raise_exception then if sqlerrm not like 'SIGNATURE_REJECTED%' then raise; end if; end;
  begin
    perform sign_episode(e,h,u,gen_random_uuid(),k);
    raise exception 'stale render';
  exception when raise_exception then if sqlerrm not like 'SIGNATURE_REJECTED%' then raise; end if; end;
  begin
    perform queue_distribution(e,'web',h,'unsigned');
    raise exception 'queued unsigned';
  exception when sqlstate 'PT409' then if sqlerrm <> 'PUBLISH_BLOCKED' then raise; end if; end;
  if exists(select from distribution_jobs) or exists(select from publication_signatures) then raise exception 'side effect'; end if;
  perform sign_episode(e,h,u,r,k);
  if not exists(select from audit_logs where actor_id=u and entity_id=e::text) then raise exception 'missing audit'; end if;
  insert into job_runs(job_type,idempotency_key,request_id,status,error_message)
    select 'fixture','job-1',request_id,'failed','synthetic error' from audit_logs where actor_id=u;
  insert into cost_ledger(job_run_id,provider,operation,request_id,idempotency_key,estimated_cost)
    select id,'fixture','test',request_id,'cost-1',0.01 from job_runs where idempotency_key='job-1';
  if not exists(select from job_runs j join cost_ledger l using(request_id)
    join audit_logs al using(request_id) where al.actor_id=u and j.error_message='synthetic error'
    and l.estimated_cost=0.01 and l.job_run_id=j.id) then raise exception 'trace'; end if;
  perform queue_distribution(e,'web',h,'signed');
  perform queue_distribution(e,'web',h,'signed');
  if (select count(*) from distribution_jobs)<>1 then raise exception 'duplicate'; end if;
  if not exists(select from distribution_jobs where episode_id=e) then raise exception 'positive control'; end if;
end $$;
\if :{?retain_fixtures}
commit;
\else
rollback;
\endif
