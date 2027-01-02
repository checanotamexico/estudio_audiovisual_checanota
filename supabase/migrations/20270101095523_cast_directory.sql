alter table public.cast_revisions
 drop constraint cast_revisions_cat_check,
 add constraint cast_revisions_cat_check check (cat ~ '^CAT-(0[1-9]|[1-9][0-9]{1,8})$'),
 add column archived boolean not null default false;

create sequence public.cast_number start 10 maxvalue 999999999;
revoke all on sequence public.cast_number from public,anon,authenticated;
grant usage on sequence public.cast_number to service_role;

create function public.new_cast_member(member_name text, member_role text, author uuid)
returns text language plpgsql security invoker set search_path='' as $$
declare code text;
begin
 if not exists(select 1 from public.profiles where id=author and is_active and role='admin')
 or length(trim(member_name)) not between 1 and 120 or length(trim(member_role)) not between 1 and 500
 then raise exception 'INVALID_MEMBER'; end if;
 code := 'CAT-' || nextval('public.cast_number');
 insert into public.cast_revisions(cat,revision,actor,approved,reason,payload)
 values(code,1,author,false,'Alta de personaje',jsonb_build_object(
 'name',trim(member_name),'role',trim(member_role),'key','cast_'||substring(code from 5),
 'bio','','voice','','direction','','imagePrompt','','voicePrompt','','origin','Alta desde Expedientes maestros','assets','[]'::jsonb));
 return code;
end $$;
revoke all on function public.new_cast_member(text,text,uuid) from public,anon,authenticated;
grant execute on function public.new_cast_member(text,text,uuid) to service_role;

create view public.cast_directory with (security_invoker=true) as
 select l.cat,l.revision,l.archived,l.payload as latest_payload,
 a.revision as live_revision,a.payload as live_payload
 from (select distinct on (cat) * from public.cast_revisions order by cat,revision desc) l
 left join lateral (select revision,payload from public.cast_revisions
 where cat=l.cat and approved and not archived order by revision desc limit 1) a on true;
revoke all on public.cast_directory from public,anon,authenticated;
grant select on public.cast_directory to service_role;
notify pgrst,'reload schema';
