#!/usr/bin/env node
/**
 * Prueba integral D01 en Postgres 15 real (Docker) aplicando TODAS las migraciones
 * de supabase/migrations/ (incluyendo 20261226193015_enforce_release.sql y
 * 20261230120000_homologacion_identidad_v2_2.sql):
 *  1. Bloqueo de firma y publicación sin aprobación humana.
 *  2. Bloqueo de aprobación por usuario no administrador.
 *  3. Bloqueo de aprobación con QA fallido.
 *  4. Flujo válido: QA OK -> aprobación humana -> firma -> auditoría -> cola de distribución.
 *  5. Invalidación efectiva al modificar 1 byte del artefacto (hash V1 -> hash V2):
 *     bloquea distribución con hash antiguo, distribución con hash nuevo y firma sin re-aprobación.
 *  6. Validación del gate de dispatcher.ts (SHA-256 real en disco + aviso D03).
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const CONTAINER = `michi-pg-d01-test-${Date.now()}`;
const migrationsDir = resolve(process.cwd(), "supabase/migrations");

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

async function main() {
  const tmpDir = mkdtempSync(join(tmpdir(), "michi-d01-art-"));
  try {
    execFileSync(
      "docker",
      ["run", "-d", "--rm", "--name", CONTAINER, "-e", "POSTGRES_PASSWORD=test", "postgres:15-alpine"],
      { stdio: "pipe" },
    );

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

    // Roles mínimos de Supabase requeridos por las migraciones
    psql(`
      create extension if not exists pgcrypto;
      create schema if not exists auth;
      create table if not exists auth.users (id uuid primary key, email text);
      do $$
      begin
        if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
        if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
        if not exists (select from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
      end $$;
      create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
      create or replace function auth.role() returns text language sql stable as $$ select 'service_role'::text $$;
    `);

    // Aplicar todas las migraciones SQL reales en orden
    const sqlFiles = readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    for (const file of sqlFiles) {
      const content = readFileSync(join(migrationsDir, file), "utf8");
      psql(content);
    }

    const adminId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const viewerId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const epId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const assetId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const renderId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const qaId = "ffffffff-ffff-4fff-8fff-ffffffffffff";

    const hashV1 = createHash("sha256").update("master-video-v1").digest("hex");
    const hashV2 = createHash("sha256").update("master-video-v2-altered-1-byte").digest("hex");

    psql(`
      insert into auth.users (id, email) values
        ('${adminId}', 'admin@staging.local'),
        ('${viewerId}', 'viewer@staging.local');
      insert into public.profiles (id, email, full_name, role, is_active) values
        ('${adminId}', 'admin@staging.local', 'Admin Guardia', 'admin', true),
        ('${viewerId}', 'viewer@staging.local', 'Usuario Consulta', 'viewer', true);
      insert into public.episodes (id, episode_date, status, master_sha256) values
        ('${epId}', '2026-12-30', 'pending_approval', '${hashV1}');
      insert into public.media_assets (id, episode_id, asset_type, storage_key, sha256) values
        ('${assetId}', '${epId}', 'master', 'finales/2026-12-30/master-v1.mp4', '${hashV1}');
      insert into public.render_jobs (id, episode_id, status, output_asset_id) values
        ('${renderId}', '${epId}', 'succeeded', '${assetId}');
      insert into public.qa_results (id, episode_id, render_job_id, passed, blocking_failures) values
        ('${qaId}', '${epId}', '${renderId}', false, '["silence_over_3_seconds"]'::jsonb);
    `);

    // 1. Sin aprobación humana -> firma y distribución bloqueadas
    const errSignUnapproved = psql(
      `select public.sign_episode('${epId}', '${hashV1}', '${adminId}', '${renderId}', 'finales/2026-12-30/master-v1.mp4');`,
      true,
    );
    assert.match(errSignUnapproved, /SIGNATURE_REJECTED/);

    const errQueueUnsigned = psql(
      `select public.queue_distribution('${epId}', 'youtube', '${hashV1}', 'key-1');`,
      true,
    );
    assert.match(errQueueUnsigned, /PUBLISH_BLOCKED/);

    // 2. Usuario no administrador -> aprobación bloqueada
    const errNonAdmin = psql(
      `insert into public.episode_approvals (episode_id, approved_by, decision) values ('${epId}', '${viewerId}', 'approved');`,
      true,
    );
    assert.match(errNonAdmin, /ADMIN_REQUIRED/);

    // 3. QA fallido -> aprobación bloqueada incluso por administrador
    const errQaFailed = psql(
      `insert into public.episode_approvals (episode_id, approved_by, decision) values ('${epId}', '${adminId}', 'approved');`,
      true,
    );
    assert.match(errQaFailed, /PUBLICATION_BLOCKED: current master and QA required/);

    // 4. QA aprobado -> aprobación humana -> firma -> auditoría -> cola de distribución OK
    psql(`
      update public.qa_results set passed = true, blocking_failures = '[]'::jsonb where id = '${qaId}';
      insert into public.episode_approvals (episode_id, approved_by, decision) values ('${epId}', '${adminId}', 'approved');
      update public.episodes set status = 'approved' where id = '${epId}';
      select public.sign_episode('${epId}', '${hashV1}', '${adminId}', '${renderId}', 'finales/2026-12-30/master-v1.mp4');
    `);

    const auditCount = psql(
      `select count(*) from public.audit_logs where action = 'sign_episode' and entity_id = '${epId}';`,
    );
    assert.equal(auditCount, "1", "La firma debe quedar registrada en audit_logs");

    const queuedId = psql(
      `select id from public.queue_distribution('${epId}', 'youtube', '${hashV1}', 'key-valid-v1');`,
    );
    assert.ok(queuedId.length > 10, "Cola de distribución debe aceptar episodio aprobado y firmado");

    // 5. MODIFICACIÓN DEL ARTEFACTO (hashV1 -> hashV2): invalida aprobación y firma previas
    psql(`
      update public.media_assets set sha256 = '${hashV2}' where id = '${assetId}';
      update public.episodes set master_sha256 = '${hashV2}' where id = '${epId}';
    `);

    const errQueueOldHash = psql(
      `select public.queue_distribution('${epId}', 'web', '${hashV1}', 'key-old-hash');`,
      true,
    );
    assert.match(errQueueOldHash, /PUBLICATION_BLOCKED: approval or digest/);

    const errQueueNewHash = psql(
      `select public.queue_distribution('${epId}', 'web', '${hashV2}', 'key-new-hash');`,
      true,
    );
    assert.match(errQueueNewHash, /PUBLISH_BLOCKED/);

    const errSignNewWithoutReapproval = psql(
      `select public.sign_episode('${epId}', '${hashV2}', '${adminId}', '${renderId}', 'finales/2026-12-30/master-v1.mp4');`,
      true,
    );
    assert.match(errSignNewWithoutReapproval, /PUBLICATION_BLOCKED: approval or digest/);

    // 6. Verificar gate efectivo en apps/worker/dist/distribution/dispatcher.js
    const { dispatchSignedPackages } = await import("../../apps/worker/dist/distribution/dispatcher.js");
    const { createChannelPackages } = await import("../../apps/worker/dist/distribution/channel-packager.js");
    const artFile = join(tmpDir, "master.mp4");
    writeFileSync(artFile, "master-video-v2-altered-1-byte");

    const pkgsV1 = createChannelPackages({
      episodeDate: "2026-12-30",
      title: "Prueba D01 integral",
      summary: "Verificación de integridad.",
      artifactSha256: hashV1,
      durationSeconds: 900,
    });
    const dummyDb = {
      from: () => { throw new Error("should not reach DB"); },
      rpc: () => { throw new Error("should not reach RPC"); },
    };

    await assert.rejects(
      () =>
        dispatchSignedPackages(dummyDb, epId, [pkgsV1[0]], {
          mode: "operational",
          artifactFilePath: artFile,
          publishableGate: {
            usedProvisionalStage: false,
            brandAssetsUsed: [artFile],
            editorialMode: "estandar",
            primaryCharacter: "anchor_01",
            accentHexUsed: "#FF6B2B",
            templateId: "BB-07",
          },
        }),
      /DISTRIBUTION_PUBLISHABLE_GATE_BLOCKED.*ARTIFACT_HASH_MISMATCH/,
    );

    const noD03Pkg = { ...pkgsV1[0], caption: "Texto sin aviso de IA" };
    await assert.rejects(
      () => dispatchSignedPackages(dummyDb, epId, [noD03Pkg], { mode: "operational" }),
      /DISTRIBUTION_MISSING_D03_AI_NOTICE/,
    );

    const summary = {
      passed: true,
      verifiedAt: new Date().toISOString(),
      migrationsApplied: sqlFiles.length,
      checks: {
        unapprovedSignBlocked: true,
        unsignedDistributionBlocked: true,
        nonAdminApprovalBlocked: true,
        failedQaApprovalBlocked: true,
        validApprovalSignAuditQueuePassed: true,
        postApproval1ByteModificationInvalidatedOldAndNewHash: true,
        dispatcherDiskSha256AndD03GateEnforced: true,
      },
    };
    writeFileSync(
      resolve(process.cwd(), "docs/homologacion-v2.2/logs/d01-integral-postgres-test.json"),
      JSON.stringify(summary, null, 2),
    );
    console.log("TEST PASSED: flujo integral D01 en Postgres 15 real + dispatcher.ts");
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
    try {
      execFileSync("docker", ["rm", "-f", CONTAINER], { stdio: "pipe" });
    } catch {
      // ignore
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
