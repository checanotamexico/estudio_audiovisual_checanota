create table public.job_runs (
  id uuid primary key default gen_random_uuid(),
  job_type text not null,
  idempotency_key text not null unique,
  request_id text not null,
  status text not null default 'started'
    check (status in ('started','succeeded','failed','retrying')),
  attempt integer not null default 1
    check (attempt > 0),
  error_message text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create table public.cost_ledger (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid references public.episodes(id) on delete set null,
  job_run_id uuid references public.job_runs(id) on delete set null,
  provider text not null,
  model text,
  operation text not null,
  request_id text not null,
  idempotency_key text not null unique,
  input_units integer not null default 0
    check (input_units >= 0),
  output_units integer not null default 0
    check (output_units >= 0),
  estimated_cost numeric(12,6) not null default 0
    check (estimated_cost >= 0),
  currency text not null default 'USD',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index job_runs_request_id_idx
on public.job_runs(request_id);

create index cost_ledger_episode_id_idx
on public.cost_ledger(episode_id);

create index cost_ledger_request_id_idx
on public.cost_ledger(request_id);

alter table public.job_runs enable row level security;
alter table public.cost_ledger enable row level security;

grant usage on schema public to service_role;

grant select, insert, update, delete
on table public.job_runs, public.cost_ledger
to service_role;

grant usage, select
on all sequences in schema public
to service_role;
