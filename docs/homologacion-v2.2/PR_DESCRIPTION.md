# [DRAFT] Homologación de Identidad Visual 2.2 Master Edition · Reentrega Auditoría PR #2

**Rama origen:** `feat/homologacion-identidad-v2.2`  
**Rama destino:** `main`  
**Modalidad:** Draft Pull Request (reentrega para auditoría independiente por ChatGPT tras dictamen NO-GO condicional)  
**Restricciones vigentes:** No fusionar · No desplegar a producción · No ejecutar migraciones en producción · No publicar contenidos · **No cerrar D07** (permanece `Pendiente`).

---

## Correcciones aplicadas sobre el Dictamen PR #2 (`IV-01` a `IV-12`)

1. **`episode-producer.ts` homologado (IV-01, IV-02, IV-05, IV-07):** Composición real de maestros PNG RGBA v03 (`BB-01`, `BB-05`), pleca oficial `BB-07`/`BB-08`, paleta Brand Book 2.2, subtítulos `Inter` con `fontsdir` local (0% Arial), modo sobrio con logo monocromo (0% naranja) y bloqueo `PRODUCER_SOBER_VIOLATION` fuera de `CAT-01`, QA Step 6 fail-closed (sin `verified: true` fijo).
2. **Preservación de acentos y cero truncamiento silencioso (IV-02, IV-05):** Uso de archivos UTF-8 `textfile=` + `wrapTextStrict` con rechazo explícito `RENDER_TEXT_OVERFLOW`.
3. **Compatibilidad perfil-plantilla y cero valores favorables por defecto (IV-08, IV-11):** `resolveAndValidateTemplate` lanza `RENDER_TEMPLATE_PROFILE_MISMATCH`; `BB-11` exige veredicto explícito (`RENDER_MISSING_VERDICT`); `BB-09`/`BB-10`/`BB-11`/`BB-12` exigen `sourceLabel` explícito (`RENDER_MISSING_SOURCE`); soporte y evidencia de portada YouTube `BB-13` (`2560×1440`).
4. **QA visual fail-closed ligado al SHA-256 (IV-06):** `verifyV03ManifestIntegrity` rechaza manifiestos vacíos/incompletos (`13` SVG + `5` TTF obligatorios); `validateFormatSafeZones` rechaza listas vacías y geometrías negativas o `<= 0`; `validatePublishableArtifactGate` verifica hash real y rechaza activos provisionales.
5. **Migración SQL idempotente y candados D07 para CAT-09 (IV-04):** Reconciliación por `cat_code`/slug/alias preservando UUID históricos (`WHERE id = existing_id`); restricciones `CHECK` `characters_cat09_d07_guard` y `voice_catalog_cat09_d07_guard`; bloqueo independiente `VOICE_CATALOG_PENDING_D07` en `voices.ts` (incluso con `allowInactive=true`) y HTTP 403 `D07_PENDING_BLOCK` en `/api/personajes`.
6. **Aclaración del estado fallido de Vercel (IV-12):** Inspección directa del despliegue `dpl_GG4NUuGvrbg22WcuMW8eSTVavcr5` confirmó que `next.config.ts:8` bloqueó intencionalmente el Preview en el proyecto productivo `web` (`Error: Preview requiere Supabase y R2 de staging separados`). Se conservó intacto el candado y se verificó `next build` exitoso con `VERCEL_ENV=preview` + variables de `checanota-staging`.
7. **Pruebas integrales D01 / D03 y capturas desktop + móvil (IV-01, IV-10, IV-12):** `apps/web/tests/d01-governance.test.mjs` + `release.test.mjs` (22/22 PASS), `apps/worker` (22/22 PASS) y capturas reales en `1280×900` y `390×844`.

---

## Paquete completo de evidencias

- **Matriz de resolución IV-01 a IV-12:** [`docs/homologacion-v2.2/MATRIZ_AUDITORIA_IV01_IV12.md`](docs/homologacion-v2.2/MATRIZ_AUDITORIA_IV01_IV12.md)
- **Informe de implementación y riesgos/pendientes:** [`docs/homologacion-v2.2/INFORME_IMPLEMENTACION_V2.2.md`](docs/homologacion-v2.2/INFORME_IMPLEMENTACION_V2.2.md)
- **Procedimiento de reversión:** [`docs/homologacion-v2.2/PROCEDIMIENTO_REVERSION.md`](docs/homologacion-v2.2/PROCEDIMIENTO_REVERSION.md)
- **Evidencias de renderizado real (`episode-producer.ts` P01–P02 + multiformato R01–R09) y SHA-256:** [`render-evidence.json`](docs/homologacion-v2.2/evidencias-render/render-evidence.json) · [`SHA256SUMS.txt`](docs/homologacion-v2.2/evidencias-render/SHA256SUMS.txt)
- **Registros completos de compilación y pruebas:** [`preflight-brand.txt`](docs/homologacion-v2.2/logs/preflight-brand.txt) · [`worker-build-lint-test.txt`](docs/homologacion-v2.2/logs/worker-build-lint-test.txt) · [`web-test-and-preview-build.txt`](docs/homologacion-v2.2/logs/web-test-and-preview-build.txt)
- **Capturas UI (escritorio y móvil):** [`docs/homologacion-v2.2/capturas-ui/README.md`](docs/homologacion-v2.2/capturas-ui/README.md)
- **Migración SQL propuesta (no ejecutada en producción):** [`supabase/migrations/20261230120000_homologacion_identidad_v2_2.sql`](supabase/migrations/20261230120000_homologacion_identidad_v2_2.sql)

> **Aviso de alcance:** Esta reentrega se limita a la revisión técnica por auditoría independiente y **no constituye autorización de liberación ni cierre de D07**.
