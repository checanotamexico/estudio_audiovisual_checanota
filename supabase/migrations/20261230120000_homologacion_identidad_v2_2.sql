-- Homologación de Identidad Visual 2.2 · Catálogo de 9 personajes (Character Book 1.0)
-- Migración idempotente y segura sobre fixtures históricos:
--   1. Preserva 100% de UUIDs históricos (sin eliminar filas ni crear duplicados por alias).
--   2. Reconcilia por cat_code / slug canónico / alias histórico ANTES de crear índices únicos.
--   3. Bloquea a nivel de base de datos la activación de CAT-09 (Brisa Centella) sin autorización D07.

-- 1. Columnas aditivas en public.characters
alter table public.characters
  add column if not exists cat_code text,
  add column if not exists d07_approved boolean not null default false;

-- 2. Conciliación idempotente preservando UUIDs históricos (sin duplicar códigos CAT ni slugs)
do $$
declare
  rec record;
  existing_id uuid;
begin
  for rec in
    select * from (values
      ('CAT-01', 'anchor_01',      array['anchor_01','gatalina-rios','conductora-principal','michi-catalina'], 'Gatalina Ríos',   'Conductora principal',    'eleven_multilingual_v2', 'maestros/personajes/cat-01-gatalina-rios.png',   true),
      ('CAT-02', 'reporter_01',    array['reporter_01','michi-reportero'],                                     'Michi Reportero', 'Reporte de calle',        'eleven_multilingual_v2', 'maestros/personajes/cat-02-michi-reportero.png', true),
      ('CAT-03', 'analyst_01',     array['analyst_01','lic-garras'],                                           'Lic. Garras',     'Análisis político',       'eleven_multilingual_v2', 'maestros/personajes/cat-03-lic-garras.png',      true),
      ('CAT-04', 'comic_01',       array['comic_01','michelle-michi'],                                         'Michelle Michi',  'Espectáculos',            'eleven_multilingual_v2', 'maestros/personajes/cat-04-michelle-michi.png',  true),
      ('CAT-05', 'guest_01',       array['guest_01','don-ronroneo','dona-ronroneo'],                           'Don Ronroneo',    'Cultura y vida regional', 'eleven_multilingual_v2', 'maestros/personajes/cat-05-don-ronroneo.png',    true),
      ('CAT-06', 'narrator_01',    array['narrator_01','la-checadora'],                                        'La Checadora',    'Verificación de datos',   'eleven_multilingual_v2', 'maestros/personajes/cat-06-la-checadora.png',    true),
      ('CAT-07', 'anchor_02',      array['anchor_02','madame-miaurora'],                                       'Madame Miaurora', 'Clima / horóscopo',       'eleven_multilingual_v2', 'maestros/personajes/cat-07-madame-miaurora.png', true),
      ('CAT-08', 'reporter_02',    array['reporter_02','mimoso'],                                              'Mimoso',          'Deportes',                'eleven_multilingual_v2', 'maestros/personajes/cat-08-mimoso.png',          true),
      ('CAT-09', 'meteorology_01', array['meteorology_01','brisa-centella'],                                   'Brisa Centella',  'Meteorología',            'pendiente_d07',          'maestros/personajes/cat-09-brisa-centella.png',  false)
    ) as t(cat_code, canonical_slug, aliases, display_name, role_label, voice_model, rig_key, default_active)
  loop
    -- Buscar fila existente por cat_code, slug canónico o alias histórico (priorizando el registro más antiguo)
    select id into existing_id
    from public.characters
    where cat_code = rec.cat_code
       or slug = rec.canonical_slug
       or slug = any(rec.aliases)
    order by
      case when slug = rec.canonical_slug then 0 else 1 end,
      created_at asc
    limit 1;

    if existing_id is not null then
      -- Actualizar en sitio preservando el UUID histórico y sin crear filas duplicadas
      update public.characters
      set cat_code     = rec.cat_code,
          name         = rec.display_name,
          role         = rec.role_label,
          is_active    = case when rec.cat_code = 'CAT-09' then false else is_active end,
          d07_approved = case when rec.cat_code = 'CAT-09' then false else d07_approved end
      where id = existing_id;
    else
      insert into public.characters (slug, cat_code, name, role, voice_model, rig_asset_key, is_active, d07_approved)
      values (
        rec.canonical_slug,
        rec.cat_code,
        rec.display_name,
        rec.role_label,
        rec.voice_model,
        rec.rig_key,
        case when rec.cat_code = 'CAT-09' then false else rec.default_active end,
        false
      );
    end if;
  end loop;
end $$;

-- 3. Restricciones de unicidad y candado D07 para CAT-09 en public.characters
create unique index if not exists characters_cat_code_unique_idx
  on public.characters (cat_code)
  where cat_code is not null;

alter table public.characters
  drop constraint if exists characters_cat09_d07_guard;
alter table public.characters
  add constraint characters_cat09_d07_guard
  check (cat_code <> 'CAT-09' or d07_approved = true or is_active = false);

-- 4. Conciliar public.voice_catalog (voice_id nullable para CAT-09, unicidad y candado D07)
alter table public.voice_catalog
  add column if not exists cat_code text,
  add column if not exists d07_approved boolean not null default false,
  alter column voice_id drop not null;

create unique index if not exists voice_catalog_cat_code_unique_idx
  on public.voice_catalog (cat_code)
  where cat_code is not null;

create unique index if not exists voice_catalog_voice_id_unique_idx
  on public.voice_catalog (voice_id)
  where voice_id is not null and btrim(voice_id) <> '';

insert into public.voice_catalog
  (character_key, cat_code, display_name, provider, voice_id, model_id, language_code, is_active, validated_at, d07_approved)
values
  ('anchor_01',      'CAT-01', 'Gatalina Ríos',   'elevenlabs', 'pxGHiVl2LzEGISY8DEjS', 'eleven_multilingual_v2', 'es-MX', false, null, false),
  ('reporter_01',    'CAT-02', 'Michi Reportero', 'elevenlabs', 'vS8gx61s3wgJ2GfbZS9e', 'eleven_multilingual_v2', 'es-MX', false, null, false),
  ('analyst_01',     'CAT-03', 'Lic. Garras',     'elevenlabs', 'a15741q1YXGyUPWVqhnI', 'eleven_multilingual_v2', 'es-MX', false, null, false),
  ('comic_01',       'CAT-04', 'Michelle Michi',  'elevenlabs', 'xEghm3A7XnMx6PRjNkrq', 'eleven_multilingual_v2', 'es-MX', false, null, false),
  ('guest_01',       'CAT-05', 'Don Ronroneo',    'elevenlabs', 'dcJb2yl7Kmp8FyWq8nON', 'eleven_multilingual_v2', 'es-MX', false, null, false),
  ('narrator_01',    'CAT-06', 'La Checadora',    'elevenlabs', 'HZFCxk6ltvlvoqHUkt7C', 'eleven_multilingual_v2', 'es-MX', false, null, false),
  ('anchor_02',      'CAT-07', 'Madame Miaurora', 'elevenlabs', 'QJPdSXYrFtHhXDnDxHFA', 'eleven_multilingual_v2', 'es-MX', false, null, false),
  ('reporter_02',    'CAT-08', 'Mimoso',          'elevenlabs', '8ATCrd1TLpRypiJABl8g', 'eleven_multilingual_v2', 'es-MX', false, null, false),
  ('meteorology_01', 'CAT-09', 'Brisa Centella',  'elevenlabs', null,                   'eleven_multilingual_v2', 'es-MX', false, null, false)
on conflict (character_key) do update set
  cat_code     = excluded.cat_code,
  display_name = excluded.display_name,
  voice_id     = case when excluded.character_key = 'meteorology_01' then null else coalesce(public.voice_catalog.voice_id, excluded.voice_id) end,
  is_active    = case when excluded.character_key = 'meteorology_01' then false else public.voice_catalog.is_active end,
  validated_at = case when excluded.character_key = 'meteorology_01' then null else public.voice_catalog.validated_at end,
  d07_approved = case when excluded.character_key = 'meteorology_01' then false else public.voice_catalog.d07_approved end;

alter table public.voice_catalog
  drop constraint if exists voice_catalog_cat09_d07_guard;
alter table public.voice_catalog
  add constraint voice_catalog_cat09_d07_guard
  check (character_key <> 'meteorology_01' or (d07_approved = true and voice_id is not null) or is_active = false);
