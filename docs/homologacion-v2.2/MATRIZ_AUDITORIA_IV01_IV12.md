# Matriz de Cierre de Auditoría Independiente PR #2 (`IV-01` a `IV-12` + Orden de Cierre 1–8)

**Rama:** `feat/homologacion-identidad-v2.2` · **PR:** `#2` (Borrador)  
**Despliegue Staging Preview:** `dpl_3Kw5UD9XLasDVKVWotniXsseZ2Ka` (`READY`, `target: null`) — `https://checanota-staging-3hk25mhqm-michis2.vercel.app`  
**Política vigente:** PR en borrador · Sin fusión · Sin despliegue a producción · Sin migraciones en producción · Sin publicación · **D01 obligatorio** · **D07 permanece `Pendiente`** · **`CAT-09` inactiva y sin voz**.

## Cumplimiento de la Orden de Cierre (Puntos 1–8)

| # | Requerimiento de cierre | Resultado | Evidencia verificable |
|---|---|---|---|
| **1** | Pruebas integrales D01 sobre el flujo real de aprobación, firma, modificación del artefacto y bloqueo de publicación. | **CUMPLIDO** | `scripts/v2.2/test-d01-integral-postgres.mjs` ejecutado sobre Postgres 15 con las **20 migraciones reales** (`approve_episode`, `sign_episode`, `guard_release`, `queue_distribution`) + `dispatcher.ts`: 7/7 controles verificados (`logs/d01-integral-postgres-test.json`). |
| **2** | Integrar control de integridad SHA-256 y de activos publicables en el flujo efectivo del productor y de publicación. | **CUMPLIDO** | `validatePublishableArtifactGate` integrado en `apps/worker/src/render/episode-producer.ts` (Step 6 QA) y en `apps/worker/src/distribution/dispatcher.ts` (bloquea `DISTRIBUTION_PUBLISHABLE_GATE_BLOCKED` y `DISTRIBUTION_MISSING_D03_AI_NOTICE` antes de cualquier escritura o entrega). |
| **3** | Verificar zonas seguras, contraste, recortes y modo sobrio sobre los resultados audiovisuales reales (píxeles). | **CUMPLIDO** | `apps/worker/src/qa/pixel-qa.ts` + `pixel-qa.test.ts`: **0 píxeles naranja** en `P02`, `R02`, `R04`; **0 píxeles fugados** fuera de zona segura en `BB-09`..`BB-13`; contraste real medido en píxeles: pleca `13.59:1`, `BB-10` `7.27:1`, veredicto `BB-11` `6.54:1` (`logs/worker-d01-pixel-tests.txt`). |
| **4** | Validar migración SQL sobre fixtures históricos (coexistencia de alias, duplicados, conservación de UUID y 2 ejecuciones consecutivas). | **CUMPLIDO** | `scripts/v2.2/test-sql-migration-docker.mjs` en Postgres 15 real: 2 corridas consecutivas idempotentes, 3/3 UUIDs históricos preservados, coexistencia `anchor_01` + `conductora-principal` y `dona-ronroneo` -> `CAT-05`, 9 códigos `CAT` únicos y 4 rechazos reales por Postgres (`characters_cat09_d07_guard`, `voice_catalog_cat09_d07_guard`, `characters_cat_code_unique_idx`, `voice_catalog_voice_id_unique_idx`) (`logs/sql-migration-docker-test.json`). |
| **5** | Verificar los 6 maestros PNG contra los SVG oficiales y registrar sus hashes. | **CUMPLIDO** | `scripts/v2.2/verify-png-masters.mjs`: **6/6 PASS** byte a byte contra `05_Validacion/SHA256SUMS.txt` (renders oficiales Inkscape v03), canal alfa `rgba` 32-bit y dimensiones exactas (`evidencias-render/png-masters-verification.json`, `packages/config/brand-v2.2/01_Identidad_PNG/SHA256SUMS.txt`). |
| **6** | Capturas autenticadas de las vistas principales en escritorio y móvil con sesión autorizada de staging. | **PENDIENTE DE SESIÓN HUMANA EN STAGING** | `checanota-staging` (`dpl_3Kw5UD9XLasDVKVWotniXsseZ2Ka`) tiene Vercel SSO + Supabase Auth activos; por política de seguridad no se elude autenticación ni se usan credenciales sin inicio de sesión humano autorizado. Capturas `/login` desktop (`1280×900`) y móvil (`390×844`) ya incluidas en `capturas-ui/`. |
| **7** | Despliegue remoto exitoso en `checanota-staging` preservando aislamiento de producción. | **CUMPLIDO** | Despliegue Preview remoto **`READY`**: `dpl_3Kw5UD9XLasDVKVWotniXsseZ2Ka` en `checanota-staging` (`prj_AHbCB4Blb9J7X9wkvkKNHuIGmyIx`, `target: null`, SSO activo, candado `next.config.ts` intacto) (`logs/checanota-staging-deployment.json`). |
| **8** | Actualizar matriz de auditoría, adjuntar registros reproducibles y entregar nuevo SHA completo. | **CUMPLIDO** | Esta matriz, `PR_DESCRIPTION.md`, registros JSON/TXT en `docs/homologacion-v2.2/logs/` y nuevo SHA en PR #2 borrador. |

## Matriz `IV-01` a `IV-12`

| ID | Estado | Evidencia principal |
|---|---|---|
| **IV-01** | Atendido (pendiente capturas autenticadas con sesión humana en `checanota-staging`) | `BrandMark.tsx`, `StudioShell.tsx`, `capturas-ui/despues-login-v2.2*.png`, `dpl_3Kw5UD9XLasDVKVWotniXsseZ2Ka` |
| **IV-02** | Resuelto | UTF-8 `textfile=` + `wrapTextStrict` + `Inter` `fontsdir` v03 (0% Arial), `P01`, `P02`, `R01`–`R09` |
| **IV-03** | Resuelto | Contraste real medido en píxeles (`pixel-qa.test.ts`: `13.59:1`, `7.27:1`, `6.54:1`) |
| **IV-04** | Resuelto (D07 abierto por política) | `test-sql-migration-docker.mjs` (Postgres 15 real: 2 corridas, UUIDs preservados, `CHECK` D07) |
| **IV-05** | Resuelto | 6/6 PNG RGBA v03 verificados (`verify-png-masters.mjs`) + composición `overlay` en `episode-producer.ts` y `episode-renderer.ts` |
| **IV-06** | Resuelto | `visual-qa.ts` fail-closed + `pixel-qa.ts` + gate SHA-256 integrado en `episode-producer.ts` y `dispatcher.ts` |
| **IV-07** | Resuelto | `P02-producer-720p-sobrio.png`, `R02`, `R04`: **0 píxeles naranja** medidos por `inspectSoberModePixels` |
| **IV-08** | Resuelto | Eliminados `Confirmada` y `"Fuente verificada"` por defecto (`RENDER_MISSING_VERDICT`, `RENDER_MISSING_SOURCE`) |
| **IV-09** | Resuelto en repo | 13/13 SVG + 5/5 TTF + 6/6 PNG RGBA verificados por SHA-256 |
| **IV-10** | Resuelto | Aviso D03 verbatim en web, `channel-packager.ts` y exigido fail-closed en `dispatcher.ts` |
| **IV-11** | Resuelto | `RENDER_TEMPLATE_PROFILE_MISMATCH` + `BB-09`..`BB-13` con 0 píxeles fugados fuera de zona segura |
| **IV-12** | Resuelto | `test-d01-integral-postgres.mjs` (20 migraciones reales Postgres 15) + `d01-governance.test.mjs` + `release.test.mjs` + `checanota-staging` `READY` |
