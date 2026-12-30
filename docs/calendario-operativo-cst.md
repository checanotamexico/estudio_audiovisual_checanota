# Calendario Operativo Diario Dinámico (`America/Mexico_City` · CST)

Este documento describe la arquitectura técnica y las reglas de negocio que gobiernan el calendario operativo diario configurable desde **Configuración > Calendario (CST)** (`/configuracion` en `apps/web`).

---

## 1. Modelo de Datos en Supabase

- **Migración:** `supabase/migrations/20261230150000_operational_schedule_cst.sql`
- **Tabla:** `public.operational_schedule` (registro único `id = 'default'`, `timezone = 'America/Mexico_City'`)

| Columna SQL (`time without time zone`) | Campo en Frontend | Valor base (CST) | Propósito operativo |
| :--- | :--- | :---: | :--- |
| `investigacion_automatica` | `researchTime` | `03:00` | Recolección de noticias y verificación de fuentes |
| `corte_editorial` | `editorialCutoffTime` | `04:30` | Límite de selección humana antes de auto-retención |
| `inicio_renderizado` | `renderStartTime` | `05:00` | Inicio de generación de audio, cápsulas y video |
| `limite_maestro_revision` | `readyDeadlineTime` | `06:30` | Hora límite para maestro ensamblado y aprobado por QA |
| `alerta_critica_retraso` | `criticalAlertTime` | `06:45` | Disparo de alerta crítica en Panel y aviso WhatsApp |
| `publicacion_programada` | `publishTime` | `08:00` | Emisión oficial en canales autorizados (sujeta a firma D01) |
| `resumen_diario_operativo` | `dailySummaryTime` | `20:00` | Envío del reporte consolidado diario por correo (Resend) |

Columnas de auditoría: `created_at`, `updated_at`, `updated_by` (`uuid` referenciando a `auth.users`).

---

## 2. Reglas de Negocio, Triggers y Notificación

1. **Validación cronológica (`trg_validate_operational_schedule_cst`, `BEFORE INSERT OR UPDATE`):**
   Exige que los 7 hitos mantengan una secuencia válida en `America/Mexico_City`:
   ```text
   investigacion_automatica
     < corte_editorial
     <= inicio_renderizado
     < limite_maestro_revision
     < alerta_critica_retraso
     < publicacion_programada
     < resumen_diario_operativo
   ```
   Si se viola cualquier regla, Postgres rechaza la transacción con `ERRCODE = '22023'` y un mensaje descriptivo en español que se propaga a la interfaz con estado HTTP `422`.
2. **Auditoría automática:** El trigger actualiza `NEW.updated_at := now()` y asigna `NEW.updated_by := COALESCE(NEW.updated_by, auth.uid())`. Adicionalmente, `/api/configuracion` registra un evento `update_operational_schedule` en `public.audit_logs`.
3. **Recarga dinámica (`trg_notify_operational_schedule_changed`, `AFTER INSERT OR UPDATE`):**
   Emite `pg_notify('operational_schedule_changed', payload)` con los 7 horarios vigentes y metadatos de actualización.
4. **Supabase Realtime:** La tabla `public.operational_schedule` está suscrita a la publicación `supabase_realtime` para sincronización en vivo con `StudioShell` y `PanelDashboard`.

---

## 3. Seguridad y Políticas RLS

- `SELECT`: permitido a `authenticated` y `service_role`.
- `INSERT` / `UPDATE`: restringido exclusivamente a usuarios con perfil activo de administrador (`public.is_admin()`).
- El endpoint `POST /api/configuracion` (`action: "save_schedule"`) valida autenticación, rol `admin` activo y secuencia cronológica antes de persistir en Supabase.

---

## 4. Integración en Frontend (`apps/web`)

- `apps/web/src/lib/supabase/schedule.ts`: contratos, normalización `HH:MM`, validador cronológico `validateOperationalSchedule` y lector `fetchOperationalSchedule`.
- `apps/web/src/components/configuracion/ConfiguracionPanel.tsx`: pestaña **Calendario (CST)** con validación en vivo en cliente, estados de carga (`Guardando...`), manejo de errores del trigger SQL y emisión de evento local `checanota:operational-schedule-updated`.
- **Componentes globales dinámicos:**
  - `StudioShell.tsx` + `app/layout.tsx`: muestra el ciclo diario (`researchTime–publishTime`) y el objetivo de publicación dinámicamente, con suscripción a Supabase Realtime.
  - `PanelDashboard.tsx` + `lib/supabase/panel.ts`: evalúa alertas prioritarias (umbral de `criticalAlertTime`, retención en `editorialCutoffTime`, límite de firma en `publishTime`), stepper y línea de tiempo con los horarios persistidos.
  - `NoticiasBoard.tsx` + `lib/supabase/noticias.ts`: calcula la cuenta regresiva del corte editorial usando `editorialCutoffTime`.

---

## 5. Integración en Worker (`apps/worker`)

- `apps/worker/src/pipeline/editorial-schedule.ts`: `loadOperationalSchedule(db)` consulta `public.operational_schedule` en Supabase y utiliza `DEFAULT_OPERATIONAL_SCHEDULE_CST` (`03:00` a `20:00`) únicamente como **fallback seguro** si la consulta falla o no hay conexión.
- `apps/worker/src/pipeline/editorial-cycle.ts`: `runResearchTask` y `runCutoffTask` consultan el calendario vigente para evaluar el corte editorial (`corte_editorial`) y registrar metadatos precisos.
- `apps/worker/src/distribution/notifications.ts`: `sendGuardAlertWhatsApp` y `sendDailyResendReport` evalúan sus ventanas operativas y textos contra `alerta_critica_retraso`, `publicacion_programada` y `resumen_diario_operativo`.
- `apps/worker/src/index.ts`: expone `GET /schedule` para inspeccionar el calendario CST activo cargado por el worker (`source: "database" | "fallback"`).
