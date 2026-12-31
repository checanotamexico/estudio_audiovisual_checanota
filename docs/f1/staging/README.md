# F1 · Acta de aprovisionamiento de Supabase Staging (`checanota-staging`)

**Fecha:** 27 de diciembre de 2026 · **Organización:** `checanotamexico` (`bfpjpzbfujdtvwkojhvt`) · **Plan:** Free (`USD 0`) · **Región:** `us-west-2` · **Estado:** `ACTIVE_HEALTHY`

> [!IMPORTANT]
> **Aislamiento y seguridad:** Producción (`hxcijrfvdxfiziwfpdrl`) **no fue modificada**, no se eliminó ni pausó ningún proyecto existente, no se sobrescribió `.env.local` y ningún secreto aparece en este documento ni en Git.

## 1. Proyecto aprovisionado y configuración local

| Campo | Valor (solo referencias, sin secretos) |
|---|---|
| Proyecto Staging | `checanota-staging` (`ref: amtqohtzvmfhxscilpcw`) |
| URL API | `https://amtqohtzvmfhxscilpcw.supabase.co` |
| Motor PostgreSQL | `17.12.0.012` (`us-west-2`) |
| Plan / Costo adicional | `tier_free` (`USD 0`, cupo 2 de 2 proyectos gratuitos) |
| Proyecto Producción (intacto) | `estudio_audiovisual_checanota` (`ref: hxcijrfvdxfiziwfpdrl`, sin cambios) |
| Archivo local de entorno | `.env.staging.local` (ignorado por `.gitignore`, conserva variables R2 existentes y deja `SUPABASE_SERVICE_ROLE_KEY=` pendiente de copia manual desde el panel de API Keys de `amtqohtzvmfhxscilpcw`) |

**Acción manual única pendiente para completar `.env.staging.local`:** copiar la clave `service_role` / secret key desde [Supabase Dashboard → API Keys (`checanota-staging`)](https://supabase.com/dashboard/project/amtqohtzvmfhxscilpcw/settings/api-keys) en la variable `SUPABASE_SERVICE_ROLE_KEY=` de `.env.staging.local`.

## 2. Migraciones acumuladas F1–F5 aplicadas y comparación de esquema

Se aplicaron en orden las 18 migraciones acumuladas F1–F5 más el endurecimiento de funciones `SECURITY DEFINER` y catálogo 8/8:
1. `base_schema_0001_to_0013` (`0001`–`0013`)
2. `fase1_profiles_characters_audit_and_rls` (`20261226183358`)
3. `enforce_release` (`20261226193015`)
4. `fase2_editorial_cycle` (`20261226200000`)
5. `panel_operations` (`20261226201904`)
6. `fase5_distribution_receipts_and_dedup` (`20261226210000`)
7. `staging_security_admins_and_8_characters` (revocación de `EXECUTE` a `anon` en `prevent_unsigned_publication()` e `is_admin()`, 2 administradores y 8 personajes/voces)

| Objeto | Producción (`hxcijrfvdxfiziwfpdrl`, corte F1) | Staging (`amtqohtzvmfhxscilpcw`, F1–F5) | Diferencia explicada |
|---|---:|---:|---|
| Tablas en `public` | 15 | **19** | +4 tablas F2/F4: `editorial_selections`, `script_segments`, `script_claims`, `panel_requests` |
| Tablas con RLS habilitado | 15/15 | **19/19** | 100% RLS activo |
| Funciones de aplicación | 9 | **14** | +5 funciones F1/F4/F5 (`guard_release`, `audit_signature`, `panel_bind_render`, `panel_action`, `panel_snapshot`) |
| Triggers en `public` | 3 | **14** | Incluye `guard_approval`, `guard_signature`, `guard_distribution`, `audit_signature`, `panel_bind_render`, `validate_episode_status_transition` |
| Políticas RLS | 19 | **21** | +3 lectura autenticada F2 (`editorial_selections`, `script_segments`, `script_claims`); `panel_requests` solo vía `service_role`/RPC |
| Administradores activos | 2 | **2** | `checanota.hemalo@gmail.com` (Hector Lomelin) y `tisbelomelin@gmail.com` (Tisbe Lomelin), sin contraseñas estáticas (acceso seguro vía Magic Link / OTP / recuperación) |
| Catálogo de personajes / voces | 4 / 8 | **8 / 8** | 8/8 personajes (`anchor_01`, `anchor_02`, `reporter_01`, `reporter_02`, `analyst_01`, `comic_01`, `guest_01`, `narrator_01`) enlazados a 8/8 voces validadas |

## 3. Matriz de permisos verificada

| Rol / Identidad | Tablas `public` | RPC sensibles (`approve_episode`, `sign_episode`, `queue_distribution`, `panel_action`) | Evidencia |
|---|---|---|---|
| `anon` (sin sesión) | **Denegado (`HTTP 401`, `42501`)** en `episodes`, `profiles`, etc. | **Denegado (`HTTP 401`, `42501`)** | [anon-http-checks.json](anon-http-checks.json) |
| `authenticated` (`viewer`) | Solo `SELECT` sujeto a RLS (sin `INSERT`/`UPDATE`/`DELETE`) | Sin `EXECUTE`; intento de aprobación rechazado con `ADMIN_REQUIRED` | Pruebas SQL staging |
| `authenticated` (`admin`) | `SELECT` en tablas editoriales/auditoría y `profiles` vía `is_admin()` | Invoca acciones desde el servidor autenticado (`service_role` + validación de sesión y perfil activo) | Pruebas SQL staging |
| `service_role` | Lectura/escritura operativa (sin escritura directa en `publication_signatures`) | `EXECUTE` en RPC; triggers y constraints verifican perfil, versión, QA, aprobación, firma y recibos | Pruebas SQL staging |

## 4. Pruebas negativas, PIL-01 (`409 PUBLISH_BLOCKED`) y cero efectos secundarios

Ejecutadas directamente contra `checanota-staging` (`amtqohtzvmfhxscilpcw`) con limpieza completa posterior:

| Prueba | Resultado observado | Efectos secundarios |
|---|---|---|
| 1. `viewer` intenta aprobar episodio | Rechazado: `ADMIN_REQUIRED` | 0 |
| 2. `admin` intenta aprobar sin maestro ni QA | Rechazado: `PUBLICATION_BLOCKED` | 0 |
| 3. **PIL-01** (`queue_distribution` sin firma) | Rechazado: **`SQLSTATE PT409` / `PUBLISH_BLOCKED`** (`HTTP 409`) | 0 filas en `distribution_jobs` |
| 4. Firma antes de aprobación | Rechazado: `SIGNATURE_REJECTED` | 0 filas en `publication_signatures` |
| 5. Firma con hash SHA-256 incorrecto | Rechazado: `SIGNATURE_REJECTED` | 0 filas en `publication_signatures` |
| 6. **PIL-01** aprobado sin firma | Rechazado: **`SQLSTATE PT409` / `PUBLISH_BLOCKED`** (`HTTP 409`) | 0 filas en `distribution_jobs` |
| 7. Idempotencia misma clave + clave distinta | Misma clave → 1 fila; clave distinta → **`SQLSTATE PT409` / `PUBLISH_BLOCKED`** | 0 duplicados |
| 8. Estado final de tablas tras limpieza | `episodes=0`, `distribution_jobs=0`, `publication_signatures=0`, `admins=2`, `characters=8`, `voices=8` | **Cero efectos secundarios** |

## 5. Restauración aislada (`pg_dump -Fc` + `pg_restore`, 19 tablas F1–F5)

Evidencia en [restore-f1-f5.json](restore-f1-f5.json):
- Reconstrucción limpia en contenedor `postgres:17-alpine` sin red con las 18 migraciones acumuladas F1–F5.
- Ciclo completo `pg_dump -Fc` → `createdb` → `pg_restore`: **`2.963 s`**.
- Comparación de conteos y huellas SHA-256 de las **19 tablas**: **`hashesIdentical = true`**.

## 6. Avisos de seguridad (`get_advisors`)

- Se resolvió la advertencia de `prevent_unsigned_publication()` ejecutable por `anon`/`authenticated` y de `is_admin()` ejecutable por `anon`.
- Quedan 2 avisos informativos/recomendación en el panel de Auth/DB: `panel_requests` sin política pública (intencional: acceso exclusivo vía `service_role`/RPC) y habilitar *Leaked Password Protection* en [Auth Settings](https://supabase.com/dashboard/project/amtqohtzvmfhxscilpcw/auth/providers) (solo disponible si se activan contraseñas; actualmente los dos admins usan acceso sin contraseña estática).
