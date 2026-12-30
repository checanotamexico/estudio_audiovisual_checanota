# Proveedores y Límites Operativos (Presupuesto, Reintentos y Credenciales)

Este documento detalla la arquitectura de persistencia, seguridad, frontend y worker para la pestaña **Configuración > Proveedores y Límites** (`/configuracion` en `apps/web`).

---

## 1. Esquema de Base de Datos (Supabase)

- **Migración:** `supabase/migrations/20261230151000_providers_and_limits.sql` *(lista para aplicar con `supabase db push` o SQL Editor)*.
- **Tablas:**
  1. `public.operational_limits` (singleton `id = 'default'`):
     - `limite_diario_episodio_usd` (`numeric(10,4) > 0`, default `15.0000`)
     - `umbral_alerta_sobrecosto_pct` (`integer 1..100`, default `85`)
     - `maximo_reintentos_capsula` (`integer 0..10`, default `3`)
     - Auditoría: `updated_at`, `updated_by`.
  2. `public.provider_configs` (PK `provider_key` ∈ `supabase`, `cloudflare_r2`, `google_gemini`, `elevenlabs`, `resend`, `youtube_data_api`):
     - `status` (`habilitado` | `pausado` | `mantenimiento`)
     - `config` (`jsonb` con parámetros operativos no sensibles)
     - `credential_masked` (`text`, solo máscara tipo `sk_9••••6105`), `has_custom_credential`, `credential_updated_at`
     - `last_connection_status` (`ok` | `error` | `untested`), `last_connection_checked_at`, `last_connection_message`
     - Auditoría: `updated_at`, `updated_by`.
  3. `public.provider_credentials` (aislada exclusivamente para `service_role`):
     - `encrypted_secret` (`text` cifrado con AES-256-GCM en formato `v1:<iv>:<tag>:<ciphertext>`)
     - **Aislamiento de seguridad:** `REVOKE ALL` para `PUBLIC`, `anon` y `authenticated`, sin políticas RLS para usuarios de navegador. Ni siquiera una consulta directa a PostgREST con JWT puede leer secretos ni texto cifrado.

---

## 2. Validaciones, Triggers, Auditoría y RLS

- `trg_validate_operational_limits` (`BEFORE INSERT OR UPDATE`): valida rangos lógicos (`> 0`, `1..100`, `0..10`), rechaza con `ERRCODE = '22023'` y asigna `updated_at`/`updated_by`.
- `trg_audit_operational_limits` (`AFTER UPDATE`): inserta entrada `update_operational_limits` en `public.audit_logs` y emite `pg_notify('operational_limits_changed', ...)`.
- `trg_validate_provider_configs` y `trg_audit_provider_configs`: validan `status` y objeto `config`, auditan `update_provider_config` (sin incluir secretos) y emiten `pg_notify('provider_config_changed', ...)`.
- **RLS:** `SELECT` permitido a `authenticated` y `service_role` sobre `operational_limits` y `provider_configs`; `INSERT`/`UPDATE` restringido exclusivamente a administradores activos (`public.is_admin()`).

---

## 3. Cifrado y Rotación Segura de Credenciales

- Implementado en `apps/web/src/lib/server/provider-crypto.ts` (cifrado) y `apps/worker/src/pipeline/runtime-config.ts` (descifrado en worker).
- Algoritmo: **AES-256-GCM** con clave derivada mediante SHA-256 de `PROVIDER_SECRETS_ENCRYPTION_KEY` (recomendada en producción) o `SUPABASE_SERVICE_ROLE_KEY` como fallback consistente entre `apps/web` y `apps/worker`.
- Al rotar una credencial desde la UI:
  1. El navegador envía la nueva clave por HTTPS en `POST /api/configuracion` (`action: "save_provider_config"`).
  2. El servidor cifra el valor y lo guarda en `public.provider_credentials`.
  3. Solo la máscara (`xxxx••••yyyy`) se guarda en `public.provider_configs` y se devuelve al cliente.
  4. Si el campo se deja vacío al editar otros parámetros, se conserva la credencial existente (o las variables de entorno `.env` como fallback).

---

## 4. Integración en Frontend (`apps/web`)

- `apps/web/src/lib/supabase/providers-limits.ts`: catálogo de parámetros editables por proveedor, validador `validateOperationalLimits`, máscaras y lectores tipados.
- `apps/web/src/app/api/configuracion/route.ts`: maneja `save_limits`, `toggle_provider_status`, `save_provider_config` y `test_provider_connection`.
- `apps/web/src/components/configuracion/ConfiguracionPanel.tsx`: tarjetas con switch rápido Activo/Pausado, botón **Probar** (conectividad real), modal **Configurar** (parámetros + rotación opcional), gasto real (`cost_ledger`) y formulario de límites con validación en vivo.
- `apps/web/src/lib/supabase/panel.ts` + `PanelDashboard.tsx`: el KPI **Gasto del episodio** lee dinámicamente `limite_diario_episodio_usd` y escucha cambios Realtime en `operational_limits`.

---

## 5. Integración en Worker (`apps/worker`)

- `apps/worker/src/pipeline/runtime-config.ts`:
  - `loadOperationalLimits(db)` y `loadProviderRuntimeConfig(db, providerKey)` con fallback seguro a `.env`.
  - `assertProviderEnabled(cfg)` bloquea ejecuciones (`PROVIDER_PAUSED`) si un proveedor está `pausado` o en `mantenimiento`.
  - `checkEpisodeBudgetGuard(db, episodeId, { enforce })` suma `cost_ledger` del episodio, registra `budget_threshold_alert` al alcanzar `umbral_alerta_sobrecosto_pct` y detiene nuevas generaciones (`EPISODE_BUDGET_LIMIT_EXCEEDED`) al alcanzar `limite_diario_episodio_usd`.
- Conectado en `editorial-cycle.ts` (Gemini + presupuesto + reintentos), `elevenlabs.ts` (TTS + modelo/voz + presupuesto + reintentos), `r2.ts` (bucket/credencial/reintentos), `notifications.ts` (Resend + remitente + reintentos) y `index.ts` (`GET /runtime-config`).
