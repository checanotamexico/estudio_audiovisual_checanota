create extension if not exists pgcrypto;

create type public.episode_status as enum (
  'draft','researching','scripted','rendering','qa_failed',
  'qa_passed','pending_approval','approved','held','published'
);

create table public.episodes (
  id uuid primary key default gen_random_uuid(),
  episode_date date not null unique,
  status public.episode_status not null default 'draft',
  title text,
  master_sha256 text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.episode_approvals (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  approved_by uuid not null references auth.users(id),
  approved_at timestamptz not null default now(),
  decision text not null check (decision in ('approved','rejected')),
  notes text
);

create table public.publication_signatures (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null unique references public.episodes(id) on delete cascade,
  artifact_sha256 text not null,
  signed_by uuid not null references auth.users(id),
  signed_at timestamptz not null default now()
);

create table public.distribution_jobs (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  channel text not null check (channel in ('youtube','web','facebook','tiktok','instagram')),
  artifact_sha256 text not null,
  status text not null default 'queued',
  remote_post_id text,
  created_at timestamptz not null default now()
);

create or replace function public.prevent_unsigned_publication()
returns trigger
language plpgsql
as $$
declare
  episode_status public.episode_status;
  signed_hash text;
begin
  select status into episode_status
  from public.episodes
  where id = new.episode_id;

  select artifact_sha256 into signed_hash
  from public.publication_signatures
  where episode_id = new.episode_id;

  if episode_status <> 'approved' then
    raise exception 'PUBLICATION_BLOCKED: episode is not approved';
  end if;

  if signed_hash is null or signed_hash <> new.artifact_sha256 then
    raise exception 'PUBLICATION_BLOCKED: invalid or missing SHA-256 signature';
  end if;

  return new;
end;
$$;

create trigger enforce_unsigned_publication
before insert or update on public.distribution_jobs
for each row execute function public.prevent_unsigned_publication();

alter table public.episodes enable row level security;
alter table public.episode_approvals enable row level security;
alter table public.publication_signatures enable row level security;
alter table public.distribution_jobs enable row level security;

create policy "authenticated read episodes"
on public.episodes for select to authenticated using (true);

create policy "authenticated read approvals"
on public.episode_approvals for select to authenticated using (true);

create policy "authenticated read distributions"
on public.distribution_jobs for select to authenticated using (true);
