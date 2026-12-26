select coalesce(json_agg(t),'[]') from (select 'table' kind,tablename name,rowsecurity::text detail from pg_tables where schemaname='public'
union all select 'function',proname,md5(pg_get_functiondef(oid)) from pg_proc where pronamespace='public'::regnamespace and prokind='f'
union all select 'policy',tablename||':'||policyname,concat_ws('/',cmd,roles,qual,with_check) from pg_policies where schemaname='public'
union all select 'trigger',tgname,pg_get_triggerdef(oid) from pg_trigger where not tgisinternal and tgrelid in(select oid from pg_class where relnamespace='public'::regnamespace)
union all select 'grant',table_name||':'||grantee,string_agg(privilege_type,',' order by privilege_type) from information_schema.table_privileges where table_schema='public' and grantee in ('authenticated','anon','service_role','PUBLIC') group by table_name,grantee order by 1,2) t;
