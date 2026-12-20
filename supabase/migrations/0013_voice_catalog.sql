create table public.voice_catalog (id uuid primary key default gen_random_uuid(), character_key text not null unique, display_name text not null, provider text not null check (provider = 'elevenlabs'), voice_id text not null, model_id text not null, language text not null default 'es-MX', is_active boolean not null default false, validated_at timestamptz, created_at timestamptz not null default now());
alter table public.voice_catalog enable row level security;
revoke all on public.voice_catalog from anon, authenticated;
grant select, insert, update, delete on public.voice_catalog to service_role;
