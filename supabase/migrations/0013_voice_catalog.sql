create table public.voice_catalog (id uuid primary key default gen_random_uuid(), character_key text not null unique, display_name text not null, provider text not null check (provider = 'elevenlabs'), voice_id text not null, model_id text not null, language text not null default 'es-MX', is_active boolean not null default false, validated_at timestamptz, created_at timestamptz not null default now());
alter table public.voice_catalog enable row level security;
revoke all on public.voice_catalog from anon, authenticated;
grant select, insert, update, delete on public.voice_catalog to service_role;

insert into public.voice_catalog
  (character_key, display_name, provider, voice_id, model_id, language, is_active)
values
  ('anchor_01', 'Gatalina Ríos', 'elevenlabs', 'pxGHiVl2LzEGISY8DEjS', 'eleven_multilingual_v2', 'es-MX', false),
  ('reporter_01', 'Michi Reportero', 'elevenlabs', 'vS8gx61s3wgJ2GfbZS9e', 'eleven_multilingual_v2', 'es-MX', false),
  ('analyst_01', 'Lic. Garras', 'elevenlabs', 'a15741q1YXGyUPWVqhnI', 'eleven_multilingual_v2', 'es-MX', false),
  ('comic_01', 'Michelle Michi', 'elevenlabs', 'xEghm3A7XnMx6PRjNkrq', 'eleven_multilingual_v2', 'es-MX', false),
  ('guest_01', 'Don Ronroneo', 'elevenlabs', 'dcJb2yl7Kmp8FyWq8nON', 'eleven_multilingual_v2', 'es-MX', false),
  ('narrator_01', 'La Checadora', 'elevenlabs', 'HZFCxk6ltvlvoqHUkt7C', 'eleven_multilingual_v2', 'es-MX', false),
  ('anchor_02', 'Madame Miaurora', 'elevenlabs', 'QJPdSXYrFtHhXDnDxHFA', 'eleven_multilingual_v2', 'es-MX', false),
  ('reporter_02', 'Mimoso', 'elevenlabs', '8ATCrd1TLpRypiJABl8g', 'eleven_multilingual_v2', 'es-MX', false)
on conflict (character_key) do update set
  display_name = excluded.display_name,
  voice_id = excluded.voice_id,
  model_id = excluded.model_id,
  language = excluded.language,
  is_active = false,
  validated_at = null;
