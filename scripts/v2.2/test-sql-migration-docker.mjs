#!/usr/bin/env node
/**
 * Valida la migración SQL 20261230120000_homologacion_identidad_v2_2.sql en un
 * contenedor Postgres 15 efímero (Docker) sobre fixtures históricos reales:
 *  - Coexistencia simultánea de alias históricos ('conductora-principal' + 'anchor_01')
 *  - Alias sin slug canónico ('dona-ronroneo')
 *  - Preservación de 100% de UUIDs históricos
 *  - Dos ejecuciones consecutivas (idempotencia)
 *  - Bloqueo por CHECK constraint al intentar activar CAT-09 Brisa Centella sin D07
 *  - Bloqueo por índice único al intentar duplicar cat_code o voice_id
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const CONTAINER = `michi-pg-mig-test-${Date.now()}`;
const migrationSql = readFileSync(
  resolve(process.cwd(), "supabase/migrations/20261230120000_homologacion_identidad_v2_2.sql"),
  "utf8",
);

function psql(sql, expectFail = false) {
  try {
    return execFileSync(
      "docker",
      ["exec", "-i", CONTAINER, "psql", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres", "-t", "-A"],
      { input: sql, encoding: "utf8" },
    ).trim();
  } catch (err) {
    if (expectFail) {
      return String(err.stderr || err.message);
    }
    throw err;
  }
}

try {
  // 1. Iniciar Postgres 15 efímero
  execFileSync(
    "docker",
    ["run", "-d", "--rm", "--name", CONTAINER, "-e", "POSTGRES_PASSWORD=test", "postgres:15-alpine"],
    { stdio: "pipe" },
  );

  // Esperar a que Postgres acepte conexiones
  let ready = false;
  for (let i = 0; i < 30; i++) {
    try {
      execFileSync("docker", ["exec", CONTAINER, "pg_isready", "-U", "postgres"], { stdio: "pipe" });
      ready = true;
      break;
    } catch {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
    }
  }
  assert.ok(ready, "Postgres container did not become ready");

  // 2. Crear esquema base histórico + fixtures con coexistencia de alias y UUIDs conocidos
  const uuidAnchor = "11111111-1111-4111-8111-111111111111";
  const uuidAlias = "22222222-2222-4222-8222-222222222222";
  const uuidDona = "33333333-3333-4333-8333-333333333333";

  psql(`
    create extension if not exists pgcrypto;
    create table public.characters (
      id uuid primary key default gen_random_uuid(),
      slug text not null unique,
      name text not null,
      role text not null,
      voice_model text not null,
      rig_asset_key text not null,
      is_active boolean not null default true,
      created_at timestamptz not null default now()
    );
    create table public.voice_catalog (
      id uuid primary key default gen_random_uuid(),
      character_key text not null unique,
      display_name text not null,
      provider text not null check (provider = 'elevenlabs'),
      voice_id text not null,
      model_id text not null,
      language text not null default 'es-MX',
      is_active boolean not null default false,
      validated_at timestamptz,
      created_at timestamptz not null default now()
    );

    -- Fixture 1: Coexistencia simultánea de 'anchor_01' y alias histórico 'conductora-principal'
    insert into public.characters (id, slug, name, role, voice_model, rig_asset_key, is_active, created_at) values
      ('${uuidAnchor}', 'anchor_01', 'Gatalina Antigua', 'Conductora', 'eleven_multilingual_v2', 'old/anchor.glb', true, '2026-12-01T00:00:00Z'),
      ('${uuidAlias}', 'conductora-principal', 'Michi Catalina Histórica', 'Conductora histórica', 'eleven_multilingual_v2', 'old/catalina.glb', false, '2026-11-01T00:00:00Z'),
      ('${uuidDona}', 'dona-ronroneo', 'Doña Ronroneo', 'Cultura', 'eleven_multilingual_v2', 'old/dona.glb', true, '2026-12-05T00:00:00Z');

    -- Fixture 2: Intento previo de tener CAT-09 activo con voz inventada en voice_catalog
    insert into public.voice_catalog (character_key, display_name, provider, voice_id, model_id, is_active, validated_at) values
      ('meteorology_01', 'Brisa Previa', 'elevenlabs', 'fake-preexisting-id', 'eleven_multilingual_v2', true, '2026-12-29T00:00:00Z');
  `);

  // 3. Ejecución #1 de la migración
  psql(migrationSql);

  // 4. Ejecución #2 consecutiva (prueba de idempotencia)
  psql(migrationSql);

  // 5. Verificar conservación de 100% de UUIDs históricos
  const preservedUuids = psql(
    `select count(*) from public.characters where id in ('${uuidAnchor}','${uuidAlias}','${uuidDona}');`,
  );
  assert.equal(preservedUuids, "3", "Deben conservarse los 3 UUIDs históricos intactos");

  // 6. Verificar exactamente 9 códigos CAT únicos (CAT-01..CAT-09) y 0 duplicados
  const catCount = psql(`select count(distinct cat_code) from public.characters where cat_code is not null;`);
  const catTotal = psql(`select count(*) from public.characters where cat_code is not null;`);
  assert.equal(catCount, "9");
  assert.equal(catTotal, "9", "No debe haber códigos CAT duplicados");

  // Verificar que 'dona-ronroneo' conservó su UUID histórico al recibir CAT-05
  const donaCat = psql(`select cat_code from public.characters where id = '${uuidDona}';`);
  assert.equal(donaCat, "CAT-05");

  // Verificar que 'anchor_01' recibió CAT-01 y 'conductora-principal' se conservó sin colisión (cat_code NULL)
  const anchorCat = psql(`select cat_code from public.characters where id = '${uuidAnchor}';`);
  const aliasCat = psql(`select coalesce(cat_code, 'NULL') from public.characters where id = '${uuidAlias}';`);
  assert.equal(anchorCat, "CAT-01");
  assert.equal(aliasCat, "NULL");

  // 7. Verificar que CAT-09 fue forzada a inactiva, sin voice_id y d07_approved=false
  const cat09Char = psql(`select is_active || '|' || d07_approved from public.characters where cat_code = 'CAT-09';`);
  const cat09Voice = psql(
    `select coalesce(voice_id, 'NULL') || '|' || is_active || '|' || d07_approved from public.voice_catalog where character_key = 'meteorology_01';`,
  );
  assert.equal(cat09Char, "false|false");
  assert.equal(cat09Voice, "NULL|false|false");

  // 8. Pruebas NEGATIVAS en Postgres real:
  const errActivateChar = psql(
    `update public.characters set is_active = true where cat_code = 'CAT-09';`,
    true,
  );
  assert.match(errActivateChar, /characters_cat09_d07_guard/, "Postgres debe bloquear activación de CAT-09 sin D07");

  const errActivateVoice = psql(
    `update public.voice_catalog set is_active = true where character_key = 'meteorology_01';`,
    true,
  );
  assert.match(errActivateVoice, /voice_catalog_cat09_d07_guard/, "Postgres debe bloquear activación de voz CAT-09 sin D07");

  const errDupCat = psql(
    `insert into public.characters (slug, cat_code, name, role, voice_model, rig_asset_key) values ('dup-slug', 'CAT-01', 'Dup', 'Test', 'm', 'k');`,
    true,
  );
  assert.match(errDupCat, /characters_cat_code_unique_idx/, "Postgres debe rechazar cat_code duplicado");

  const errDupVoice = psql(
    `insert into public.voice_catalog (character_key, display_name, provider, voice_id, model_id) values ('dup_key', 'Dup', 'elevenlabs', 'pxGHiVl2LzEGISY8DEjS', 'eleven_multilingual_v2');`,
    true,
  );
  assert.match(errDupVoice, /voice_catalog_voice_id_unique_idx/, "Postgres debe rechazar voice_id duplicado");

  const summary = {
    passed: true,
    verifiedAt: new Date().toISOString(),
    postgresImage: "postgres:15-alpine",
    consecutiveRuns: 2,
    historicalUuidsPreserved: 3,
    coexistingAliasVerified: true,
    uniqueCatCodes: 9,
    cat09ForcedInactiveAndNullVoice: true,
    negativeChecksBlockedByPostgres: [
      "characters_cat09_d07_guard",
      "voice_catalog_cat09_d07_guard",
      "characters_cat_code_unique_idx",
      "voice_catalog_voice_id_unique_idx",
    ],
  };

  writeFileSync(
    resolve(process.cwd(), "docs/homologacion-v2.2/logs/sql-migration-docker-test.json"),
    JSON.stringify(summary, null, 2),
  );
  console.log("TEST PASSED: migración SQL validada en Postgres 15 real (2 corridas idempotentes, UUIDs preservados, alias coexistentes, candados D07/unicidad)");
  console.log(JSON.stringify(summary, null, 2));
} finally {
  try {
    execFileSync("docker", ["rm", "-f", CONTAINER], { stdio: "pipe" });
  } catch {
    // ignore
  }
}
