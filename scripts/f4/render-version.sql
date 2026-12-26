begin;
do $$
declare ep episodes; req panel_requests; job uuid; bound uuid;
begin
 select * into strict ep from episodes where panel_revision=3 and status='rendering' limit 1;
 select * into strict req from panel_requests where version_id=ep.panel_version and operation='regenerate' limit 1;
 insert into job_runs(job_type,idempotency_key,request_id) values('fixture',gen_random_uuid()::text,req.id::text) returning id into job;
 insert into render_jobs(episode_id,job_run_id) values(ep.id,job) returning panel_version into bound;
 if bound is distinct from ep.panel_version then raise exception 'binding failed'; end if;
 begin
  insert into render_jobs(episode_id,panel_version) values(ep.id,gen_random_uuid());
  raise exception 'stale version accepted';
 exception when raise_exception then if sqlerrm<>'VERSION_NOT_CURRENT' then raise; end if; end;
end $$;
rollback;
