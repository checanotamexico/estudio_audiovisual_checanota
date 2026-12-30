# Matriz de Cierre Definitivo · Auditoría Independiente PR #2 (`IV-01` a `IV-12`)

**Rama:** `feat/homologacion-identidad-v2.2` · **PR:** `#2` (Borrador)  
**Despliegue Staging Preview:** `dpl_FcpYe7cqWwmVgB81wJA66HURLJfn` (`READY`, `target: null`, SSO activo) — https://checanota-staging-klc9sh20n-michis2.vercel.app  
**Restricciones vigentes:** PR en borrador · Sin fusión · Sin despliegue a producción · Sin migraciones en producción · Sin publicación · **D01 obligatorio** · **D07 pendiente** · **`CAT-09` inactiva y sin voz**.

## Cumplimiento de los 3 puntos finales de cierre

| # | Requerimiento de cierre final | Estado | Evidencia verificable |
|---|---|---|---|
| **1** | Garantizar que el productor renderice rutas reales de activos homologados, revalidar SHA-256 al reutilizar checkpoints y separar inequívocamente ensayos provisionales de salidas publicables. | **CUMPLIDO** | `resolveApprovedVisualAssets` en `apps/worker/src/render/episode-producer.ts` resuelve `scenarioPaths` y `characterLoopPaths` reales (usados directamente en Step 4), revalida SHA-256 de todos los `approvedStudioAssets` incluso al reutilizar checkpoints (`tamperedApprovedAssets` invalida y bloquea QA), y en Step 7 dirige todo ensayo provisional exclusivamente a `intermedios/.../ensayo-provisional-720p.mp4` (`storageKeys.maestro = null`, `storageKeys.final = null`, nunca `finales/`). Verificado en `episode-producer.test.ts` (**23/23 worker PASS**). |
| **2** | Prueba real de integridad en R2 de staging mediante el mecanismo productivo `verifyMaster`, sin exponer credenciales y verificando borrado del objeto temporal. | **IMPLEMENTADO Y DESPLEGADO EN STAGING (ejecución POST pendiente de disparo fuera del sandbox del navegador)** | `apps/web/src/app/api/staging/verify-r2-integrity/route.ts` desplegado en `dpl_FcpYe7cqWwmVgB81wJA66HURLJfn`: exige sesión `admin`, `VERCEL_ENV === "preview"` y `R2_BUCKET_NAME === "michinoticiero-staging"` (`STAGING_ONLY_GUARD`), ejecuta `verifyMaster` (`@/lib/master`) antes y después de alterar 1 byte, elimina con `DeleteObjectCommand` y confirma 404 con `HeadObjectCommand` sin exponer credenciales. El navegador sandboxed no soporta `page.request.post`; queda listo para invocarse con `POST https://checanota-staging-klc9sh20n-michis2.vercel.app/api/staging/verify-r2-integrity` desde la sesión autenticada. |
| **3** | Desplegar el nuevo commit en `checanota-staging` y regenerar las 6 capturas autenticadas demostrando corrección de contraste y desbordamiento móvil. | **CUMPLIDO** | Despliegue **`dpl_FcpYe7cqWwmVgB81wJA66HURLJfn`** (`READY`, `target: null`, commit `7da1bfcefc7b0f1492eba20e4df652de4fdd4696`) + **6 capturas autenticadas regeneradas** en `docs/homologacion-v2.2/capturas-ui/autenticadas/`: `h1` Azul Noche `#132238` sobre Crema Papel en `/` y `/aprobacion`, banner aprobado legible `#157A52` en `/aprobacion`, y **0 px de desbordamiento horizontal** en `/personajes` móvil `390×844` (tarjetas a `343px`, antes `699px`). |

## Resumen de verificación automatizada

- **Worker:** **23/23 PASS** (`tsc` build + lint 0 errores, `episode-producer.test.ts` con revalidación SHA-256 de activos homologados, `pixel-qa.test.ts` positivos + negativos, `visual-qa.test.ts`, `distribution.test.ts` con gate SHA-256 obligatorio).
- **Web:** **23/23 PASS** (`release.test.mjs` 12/12 + `d01-governance.test.mjs` 7/7 + `brand-v2-2.test.mjs` 4/4).
- **Postgres 15 real (Docker):** 20 migraciones + D01 integral (`d01-integral-postgres-test.json`) + 2 corridas idempotentes de migración v2.2 (`sql-migration-docker-test.json`).
- **Maestros PNG RGBA v03:** 6/6 verificados byte a byte (`png-masters-verification.json`).
