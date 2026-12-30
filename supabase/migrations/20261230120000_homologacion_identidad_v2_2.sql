-- Homologación de Identidad Visual 2.2 · Catálogo de 9 personajes (Character Book 1.0)
-- Restricciones:
--   1. NO eliminar registros históricos en characters ni voice_catalog.
--   2. Evitar identificadores duplicados (cat_code y voice_id no nulo).
--   3. NO inventar voice_id para CAT-09 (Brisa Centella); mantener pendiente D07 (is_active = false, validated_at = null).

-- 1. Agregar columna cat_code a public.characters sin alterar filas históricas
alter table public.characters
  add column if not exists cat_code text;

-- Asignar cat_code a claves históricas conocidas si aún no tienen valor
update public.characters set cat_code = 'CAT-01' where slug in ('anchor_01', 'gatalina-rios', 'conductora-principal') and cat_code is null;
update public.characters set cat_code = 'CAT-02' where slug in ('reporter_01', 'michi-reportero') and cat_code is null;
update public.characters set cat_code = 'CAT-03' where slug in ('analyst_01', 'lic-garras') and cat_code is null;
update public.characters set cat_code = 'CAT-04' where slug in ('comic_01', 'michelle-michi') and cat_code is null;
update public.characters set cat_code = 'CAT-05' where slug in ('guest_01', 'don-ronroneo') and cat_code is null;
update public.characters set cat_code = 'CAT-06' where slug in ('narrator_01', 'la-checadora') and cat_code is null;
update public.characters set cat_code = 'CAT-07' where slug in ('anchor_02', 'madame-miaurora') and cat_code is null;
update public.characters set cat_code = 'CAT-08' where slug in ('reporter_02', 'mimoso') and cat_code is null;
update public.characters set cat_code = 'CAT-09' where slug in ('meteorology_01', 'brisa-centella') and cat_code is null;

-- Índice único parcial para evitar códigos CAT-XX duplicados
create unique index if not exists characters_cat_code_unique_idx
  on public.characters (cat_code)
  where cat_code is not null;

-- 2. Conciliar los 9 personajes oficiales del Character Book 1.0 en public.characters (upsert no destructivo)
insert into public.characters (slug, cat_code, name, role, voice_model, rig_asset_key, is_active)
values
  ('anchor_01',      'CAT-01', 'Gatalina Ríos',   'Conductora principal',    'eleven_multilingual_v2', 'maestros/personajes/cat-01-gatalina-rios.png',   true),
  ('reporter_01',    'CAT-02', 'Michi Reportero', 'Reporte de calle',        'eleven_multilingual_v2', 'maestros/personajes/cat-02-michi-reportero.png', true),
  ('analyst_01',     'CAT-03', 'Lic. Garras',     'Análisis político',       'eleven_multilingual_v2', 'maestros/personajes/cat-03-lic-garras.png',      true),
  ('comic_01',       'CAT-04', 'Michelle Michi',  'Espectáculos',            'eleven_multilingual_v2', 'maestros/personajes/cat-04-michelle-michi.png',  true),
  ('guest_01',       'CAT-05', 'Don Ronroneo',    'Cultura y vida regional', 'eleven_multilingual_v2', 'maestros/personajes/cat-05-don-ronroneo.png',    true),
  ('narrator_01',    'CAT-06', 'La Checadora',    'Verificación de datos',   'eleven_multilingual_v2', 'maestros/personajes/cat-06-la-checadora.png',    true),
  ('anchor_02',      'CAT-07', 'Madame Miaurora', 'Clima / horóscopo',       'eleven_multilingual_v2', 'maestros/personajes/cat-07-madame-miaurora.png', true),
  ('reporter_02',    'CAT-08', 'Mimoso',          'Deportes',                'eleven_multilingual_v2', 'maestros/personajes/cat-08-mimoso.png',          true),
  ('meteorology_01', 'CAT-09', 'Brisa Centella',  'Meteorología',            'pendiente_d07',          'maestros/personajes/cat-09-brisa-centella.png',  false)
on conflict (slug) do update set
  cat_code = coalesce(public.characters.cat_code, excluded.cat_code),
  name     = excluded.name,
  role     = excluded.role;

-- 3. Conciliar public.voice_catalog: permitir voice_id NULL para CAT-09 (sin inventar ID) y evitar duplicados
alter table public.voice_catalog
  add column if not exists cat_code text,
  alter column voice_id drop not null;

create unique index if not exists voice_catalog_cat_code_unique_idx
  on public.voice_catalog (cat_code)
  where cat_code is not null;

create unique index if not exists voice_catalog_voice_id_unique_idx
  on public.voice_catalog (voice_id)
  where voice_id is not null and btrim(voice_id) <> '';

-- Actualizar cat_code en las 8 voces existentes e insertar CAT-09 con voice_id = NULL (pendiente D07)
insert into public.voice_catalog
  (character_key, cat_code, display_name, provider, voice_id, model_id, language, is_active, validated_at)
values
  ('anchor_01',      'CAT-01', 'Gatalina Ríos',   'elevenlabs', 'pxGHiVl2LzEGISY8DEjS', 'eleven_multilingual_v2', 'es-MX', false, null),
  ('reporter_01',    'CAT-02', 'Michi Reportero', 'elevenlabs', 'vS8gx61s3wgJ2GfbZS9e', 'eleven_multilingual_v2', 'es-MX', false, null),
  ('analyst_01',     'CAT-03', 'Lic. Garras',     'elevenlabs', 'a15741q1YXGyUPWVqhnI', 'eleven_multilingual_v2', 'es-MX', false, null),
  ('comic_01',       'CAT-04', 'Michelle Michi',  'elevenlabs', 'xEghm3A7XnMx6PRjNkrq', 'eleven_multilingual_v2', 'es-MX', false, null),
  ('guest_01',       'CAT-05', 'Don Ronroneo',    'elevenlabs', 'dcJb2yl7Kmp8FyWq8nON', 'eleven_multilingual_v2', 'es-MX', false, null),
  ('narrator_01',    'CAT-06', 'La Checadora',    'elevenlabs', 'HZFCxk6ltvlvoqHUkt7C', 'eleven_multilingual_v2', 'es-MX', false, null),
  ('anchor_02',      'CAT-07', 'Madame Miaurora', 'elevenlabs', 'QJPdSXYrFtHhXDnDxHFA', 'eleven_multilingual_v2', 'es-MX', false, null),
  ('reporter_02',    'CAT-08', 'Mimoso',          'elevenlabs', '8ATCrd1TLpRypiJABl8g', 'eleven_multilingual_v2', 'es-MX', false, null),
  ('meteorology_01', 'CAT-09', 'Brisa Centella',  'elevenlabs', null,                   'eleven_multilingual_v2', 'es-MX', false, null)
on conflict (character_key) do update set
  cat_code     = excluded.cat_code,
  display_name = excluded.display_name,
  voice_id     = coalesce(public.voice_catalog.voice_id, excluded.voice_id);
