create table public.cast_revisions (
 cat text not null check(cat ~ '^CAT-0[1-9]$'),
 revision integer not null check(revision>0),
 approved boolean not null,
 actor uuid references auth.users(id),
 created_at timestamptz not null default now(),
 reason text not null check(length(trim(reason))>0),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 primary key(cat,revision),
 check(actor is not null or (revision=1 and approved))
);
alter table public.cast_revisions enable row level security;
revoke all on public.cast_revisions from public,anon,authenticated,service_role;
grant select,insert on public.cast_revisions to service_role;
notify pgrst,'reload schema';
