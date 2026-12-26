-- F2: Editorial cycle persistence, versioned scripts, claim-to-source links, and hold retention

-- 1. Editorial state columns on episodes
alter table public.episodes
  add column if not exists editorial_selection_mode text not null default 'pending'
    check (editorial_selection_mode in ('pending', 'human', 'auto_absence')),
  add column if not exists editorial_hold boolean not null default false,
  add column if not exists editorial_hold_reason text,
  add column if not exists editorial_cutoff_at timestamptz,
  add column if not exists editorial_selected_by uuid references auth.users(id) on delete set null,
  add column if not exists editorial_selected_at timestamptz;

-- 2. Versioned scripts: allow multiple versions per episode while keeping a single current version
alter table public.episode_scripts
  drop constraint if exists episode_scripts_episode_id_key;

alter table public.episode_scripts
  add column if not exists is_current boolean not null default true,
  add column if not exists selection_mode text not null default 'recommended'
    check (selection_mode in ('recommended', 'human', 'auto_absence')),
  add column if not exists total_duration_seconds integer
    check (total_duration_seconds is null or total_duration_seconds between 840 and 960),
  add column if not exists model text,
  add column if not exists input_hash text,
  add column if not exists output_hash text,
  add column if not exists tone_summary jsonb not null default '{}'::jsonb,
  add column if not exists metadata jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'episode_scripts_episode_id_version_key'
  ) then
    alter table public.episode_scripts
      add constraint episode_scripts_episode_id_version_key unique (episode_id, version);
  end if;
end $$;

create index if not exists episode_scripts_episode_id_version_idx
  on public.episode_scripts (episode_id, version desc);

create unique index if not exists episode_scripts_one_current_idx
  on public.episode_scripts (episode_id)
  where is_current;

-- 3. Editorial selections history (03:00 recommended, human selection, 04:30 auto_absence cutoff)
create table if not exists public.editorial_selections (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  version integer not null default 1 check (version > 0),
  mode text not null check (mode in ('recommended', 'human', 'auto_absence')),
  selected_news_ids uuid[] not null default '{}',
  rejected_news_ids uuid[] not null default '{}',
  decided_by uuid references auth.users(id) on delete set null,
  decision_reason text not null,
  hold_applied boolean not null default false,
  request_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (episode_id, version)
);

create index if not exists editorial_selections_episode_id_idx
  on public.editorial_selections (episode_id, version desc);

create index if not exists editorial_selections_request_id_idx
  on public.editorial_selections (request_id);

-- 4. Normalized 5 script segments per script version
create table if not exists public.script_segments (
  id uuid primary key default gen_random_uuid(),
  script_id uuid not null references public.episode_scripts(id) on delete cascade,
  episode_id uuid not null references public.episodes(id) on delete cascade,
  segment_number integer not null check (segment_number between 1 and 5),
  title text not null,
  primary_character text not null,
  characters text[] not null check (cardinality(characters) > 0),
  tone text not null check (
    tone in ('sobrio', 'informativo', 'informativo_agil', 'analitico', 'cercano', 'ludico', 'deportivo')
  ),
  is_tragic boolean not null default false,
  duration_seconds integer not null check (duration_seconds > 0),
  text text not null,
  dialogue jsonb not null default '[]'::jsonb,
  source_news_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (script_id, segment_number),
  check (not is_tragic or (primary_character = 'anchor_01' and tone = 'sobrio'))
);

create index if not exists script_segments_script_id_idx
  on public.script_segments (script_id, segment_number);

create index if not exists script_segments_episode_id_idx
  on public.script_segments (episode_id);

-- 5. Normalized claims linked to verified sources
create table if not exists public.script_claims (
  id uuid primary key default gen_random_uuid(),
  script_id uuid not null references public.episode_scripts(id) on delete cascade,
  segment_id uuid not null references public.script_segments(id) on delete cascade,
  episode_id uuid not null references public.episodes(id) on delete cascade,
  claim_order integer not null check (claim_order > 0),
  claim_type text not null check (
    claim_type in ('fact', 'statement', 'version', 'analysis', 'opinion')
  ),
  claim_text text not null,
  character_key text not null,
  source_refs jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (segment_id, claim_order),
  check (claim_type not in ('fact', 'statement') or jsonb_array_length(source_refs) > 0)
);

create index if not exists script_claims_script_id_idx
  on public.script_claims (script_id);

create index if not exists script_claims_segment_id_idx
  on public.script_claims (segment_id, claim_order);

create index if not exists script_claims_episode_id_idx
  on public.script_claims (episode_id);

-- 6. RLS & least-privilege grants
alter table public.editorial_selections enable row level security;
alter table public.script_segments enable row level security;
alter table public.script_claims enable row level security;

revoke all on table
  public.editorial_selections,
  public.script_segments,
  public.script_claims
from public, anon, authenticated;

grant select on table
  public.editorial_selections,
  public.script_segments,
  public.script_claims
to authenticated;

grant select, insert, update, delete on table
  public.editorial_selections,
  public.script_segments,
  public.script_claims
to service_role;

grant select, insert on table public.audit_logs to service_role;

do $$
declare
  tbl text;
  f2_tables text[] := array['editorial_selections', 'script_segments', 'script_claims'];
begin
  foreach tbl in array f2_tables loop
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public'
        and tablename = tbl
        and policyname = 'authenticated read ' || tbl
    ) then
      execute format(
        'create policy %I on public.%I for select to authenticated using (true)',
        'authenticated read ' || tbl,
        tbl
      );
    end if;
  end loop;
end $$;

-- 7. Enforce editorial_hold retention across production/QA and block auto-publish
create or replace function public.validate_episode_status_transition()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Conserve editorial_hold during automated production and QA stages
  if old.editorial_hold and not new.editorial_hold
     and new.status in ('scripted', 'rendering', 'qa_passed', 'qa_failed') then
    raise exception 'EDITORIAL_HOLD_RETENTION_VIOLATION: hold must be conserved during production and QA';
  end if;

  -- Never allow approval or publication while editorial_hold is active
  if new.editorial_hold and new.status in ('approved', 'published') then
    raise exception 'EDITORIAL_HOLD_ACTIVE: cannot transition to % while editorial_hold is true', new.status;
  end if;

  if old.status = new.status then
    return new;
  end if;

  if not (
    (old.status = 'draft' and new.status in ('researching', 'held'))
    or (old.status = 'researching' and new.status in ('scripted', 'held'))
    or (old.status = 'scripted' and new.status in ('rendering', 'held'))
    or (old.status = 'rendering' and new.status in ('qa_passed', 'qa_failed'))
    or (old.status = 'qa_failed' and new.status in ('rendering', 'held'))
    or (old.status = 'qa_passed' and new.status in ('pending_approval', 'held'))
    or (old.status = 'pending_approval' and new.status in ('approved', 'held'))
    or (old.status = 'held' and new.status = 'pending_approval')
    or (old.status = 'approved' and new.status = 'published')
  ) then
    raise exception
      'INVALID_STATUS_TRANSITION: % -> %',
      old.status,
      new.status;
  end if;

  return new;
end;
$$;

drop trigger if exists validate_episode_status_transition on public.episodes;

create trigger validate_episode_status_transition
before update of status, editorial_hold on public.episodes
for each row
execute function public.validate_episode_status_transition();

revoke all on function public.validate_episode_status_transition()
from public, anon, authenticated;

grant execute on function public.validate_episode_status_transition()
to service_role;
