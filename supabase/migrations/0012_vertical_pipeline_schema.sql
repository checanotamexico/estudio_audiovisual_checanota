create table public.news_items (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  source_url text not null,
  headline text not null,
  summary text,
  published_at timestamptz,
  collected_at timestamptz not null default now(),
  content_hash text not null,
  metadata jsonb not null default '{}'::jsonb,
  unique (episode_id, content_hash)
);

create table public.episode_scripts (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null unique references public.episodes(id) on delete cascade,
  version integer not null default 1 check (version > 0),
  content jsonb not null,
  prompt_version text not null,
  status text not null default 'draft'
    check (status in ('draft','approved','rejected')),
  created_at timestamptz not null default now()
);

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  asset_type text not null
    check (asset_type in ('audio','character','background','graphic','master')),
  storage_key text not null,
  sha256 text not null,
  duration_seconds numeric(10,3),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (episode_id, storage_key)
);

create table public.render_jobs (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  job_run_id uuid references public.job_runs(id) on delete set null,
  resolution text not null default '1280x720',
  status text not null default 'queued'
    check (status in ('queued','processing','succeeded','failed')),
  output_asset_id uuid references public.media_assets(id) on delete set null,
  error_message text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create table public.qa_results (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  render_job_id uuid not null references public.render_jobs(id) on delete cascade,
  passed boolean not null,
  blocking_failures jsonb not null default '[]'::jsonb,
  metrics jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.news_items enable row level security;
alter table public.episode_scripts enable row level security;
alter table public.media_assets enable row level security;
alter table public.render_jobs enable row level security;
alter table public.qa_results enable row level security;

grant usage on schema public to service_role;

grant select, insert, update, delete
on table
  public.news_items,
  public.episode_scripts,
  public.media_assets,
  public.render_jobs,
  public.qa_results
to service_role;

grant usage, select
on all sequences in schema public
to service_role;
