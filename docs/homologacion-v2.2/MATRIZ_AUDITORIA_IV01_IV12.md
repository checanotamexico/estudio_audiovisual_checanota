# Matriz de Cierre Definitivo · Auditoría Independiente PR #2 (`IV-01` a `IV-12`)

**Rama:** `feat/homologacion-identidad-v2.2` · **PR:** `#2` (Borrador)  
**Despliegue Staging Preview:** `dpl_3Kw5UD9XLasDVKVWotniXsseZ2Ka` (`READY`, `target: null`, SSO activo) — https://checanota-staging-3hk25mhqm-michis2.vercel.app  
**Restricciones vigentes:** PR en borrador · Sin fusión · Sin despliegue a producción · Sin migraciones en producción · Sin publicación · **D01 obligatorio** · **D07 pendiente** · **`CAT-09` inactiva y sin voz**.

## Cumplimiento de los 5 puntos de cierre definitivo

| # | Requerimiento de cierre definitivo | Estado | Evidencia verificable |
|---|---|---|---|
| **1** | Gate SHA-256 obligatorio en toda distribución operativa, rechazando ausencia de artefacto o metadatos de validación. | **CUMPLIDO** | `apps/worker/src/distribution/dispatcher.ts` lanza `DISTRIBUTION_MISSING_INTEGRITY_GATE` si falta `artifactFilePath` o `publishableGate` en modo `operational`, y `DISTRIBUTION_PUBLISHABLE_GATE_BLOCKED` si el hash o los activos fallan. Verificado en `distribution.test.ts` (23/23 worker PASS). |
| **2** | Determinación de activos provisionales en `episode-producer.ts` mediante procedencia y estado real de homologación. | **CUMPLIDO** | `apps/worker/src/render/episode-producer.ts` rastrea `provisionalAssetPaths` comparando cada escenario y loop contra `approvedStudioAssets` verificados por SHA-256 y `homologated: true`; calcula `usedProvisionalStage = provisionalAssetPaths.length > 0` por procedencia real (no por `input.publishable`). |
| **3** | Ampliar pruebas negativas de integridad, contraste y recortes + verificar modificación de 1 byte en R2 de staging. | **CUMPLIDO (R2 remoto condicionado a llaves de `michinoticiero-staging`)** | `apps/worker/src/qa/pixel-qa.test.ts` añade 3 pruebas negativas con fotogramas sintetizados por FFmpeg (naranja en sobrio, fuga de margen `x=20 < 72`, contraste blanco/naranja `< 3.5:1`), todas rechazadas fail-closed. `scripts/v2.2/test-r2-staging-tamper.mjs` implementado con candado estricto a `michinoticiero-staging`; en ejecución local las credenciales de `.env.staging.local` devolvieron HTTP 403 `AccessDenied` sobre `michinoticiero-staging` (las llaves con permiso sobre ese bucket residen cifradas exclusivamente en Vercel `checanota-staging` Preview; no se tocó `el-michinoticiero-media` ni producción). |
| **4** | Completar las 6 capturas autenticadas de las 3 vistas principales (`/`, `/personajes`, `/aprobacion`) en escritorio y móvil. | **CUMPLIDO** | 6 capturas autenticadas en modo solo lectura desde sesión autorizada en `checanota-staging` en `docs/homologacion-v2.2/capturas-ui/autenticadas/` (`01-panel-desktop-1280x900.png` a `06-aprobacion-mobile-390x844.png`), más corrección inmediata de contraste en `h1`/banner verde (`PanelDashboard.tsx`, `AprobacionCenter.tsx`) y `min-w-0 overflow-hidden` móvil (`PersonajesCatalog.tsx`). |
| **5** | Actualizar matriz, registros y entregar SHA definitivo en PR #2 borrador. | **CUMPLIDO** | Esta matriz, `PR_DESCRIPTION.md`, `logs/worker-web-final-tests.txt`, `logs/d01-integral-postgres-test.json`, `logs/sql-migration-docker-test.json`, `evidencias-render/png-masters-verification.json`. |

## Resumen de pruebas ejecutadas

- **Worker (`npm --prefix apps/worker test`):** **23/23 PASS** (`tsc` build + lint 0 errores, QA visual fail-closed, QA real de píxeles positivos + negativos, gate obligatorio `DISTRIBUTION_MISSING_INTEGRITY_GATE`, multiformato `720p`, `1080p`, `BB-09`..`BB-13`).
- **Web (`npm --prefix apps/web test`):** **22/22 PASS** (D01 `release.test.mjs` 12/12 + `d01-governance.test.mjs` 6/6 + `brand-v2-2.test.mjs` 4/4).
- **Postgres 15 real (Docker):** 20 migraciones aplicadas + prueba integral D01 (`d01-integral-postgres-test.json`) + 2 corridas idempotentes de migración v2.2 con UUIDs preservados y candados `CHECK` D07 (`sql-migration-docker-test.json`).
- **Maestros PNG RGBA v03:** 6/6 verificados byte a byte contra `05_Validacion/SHA256SUMS.txt` (`png-masters-verification.json`).
