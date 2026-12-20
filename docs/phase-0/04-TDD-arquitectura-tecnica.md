# TDD — Arquitectura técnica de El Michinoticiero

## 1. Propósito y alcance

Este documento convierte el PRD v1.0 en una arquitectura implementable para el MVP. El sistema coordina investigación editorial, guiones, producción audiovisual, QA, aprobación humana y distribución. Google Drive queda fuera del MVP y, cuando se integre, será únicamente de lectura.

## 2. Principios técnicos

- La aprobación humana dual es una regla de negocio y un candado técnico.
- Los workers audiovisuales son desacoplados, reintentables e idempotentes.
- Toda salida audiovisual queda vinculada a un episodio, versión, expediente y hash SHA-256.
- Los proveedores se consumen detrás de adaptadores para permitir sustitución.
- La automatización no publica por sí sola: solo prepara y deja el material retenido.

## 3. Stack aprobado

| Capa | Tecnología | Responsabilidad |
|---|---|---|
| Frontend y API | Next.js 16, App Router, TypeScript, Vercel | Panel, endpoints, auth de sesión, vistas dinámicas |
| Datos y autenticación | Supabase Auth, PostgreSQL 17, RLS | Usuarios, expedientes, estados, auditoría y candado SQL |
| Medios | Cloudflare R2 | Maestros y finales indefinidos; intermedios con retención de 90 días |
| Workers | Node.js, FFmpeg, Cloud Run Jobs / GitHub Actions | Voz, lip-sync, composición, render y ensamblaje |
| IA editorial | Google Gemini 2.5 Flash | Evaluación, verificación asistida y guiones estructurados |
| Voz | ElevenLabs Flash v2.5 | Ocho `voice_id` fijos |
| Notificaciones | Resend, Meta Cloud API | Reporte diario y alertas críticas WhatsApp |
| Observabilidad | Logs estructurados, métricas en Supabase, alertas | Costos, errores, reintentos, tiempos y audiencia |

## 4. Arquitectura lógica

```mermaid
flowchart LR
  U[Administrador] --> V[Vercel / Next.js]
  V --> A[API de dominio]
  A --> DB[(Supabase PostgreSQL + RLS)]
  A --> R2[(Cloudflare R2)]
  A --> Q[Cola de jobs / estado de ejecución]
  Q --> W[Cloud Run Job: Node + FFmpeg]
  W --> EL[ElevenLabs]
  W --> R2
  A --> G[Gemini]
  A --> N[Resend / Meta Cloud API]
  A --> D[Web / YouTube / paquetes descargables]
  DB -. trigger: aprobación final vigente .-> D
```

## 5. Flujo de ejecución

1. Cron de las 03:00 crea una corrida editorial y obtiene propuestas.
2. Gemini devuelve evaluación estructurada; el sistema registra fuentes y puntuación.
3. Antes de las 04:30 se registra la selección humana. Si falta, se seleccionan las notas de mayor puntaje y el episodio queda `retenido_por_ausencia`.
4. Se generan escaleta y guiones versionados.
5. El worker produce cápsulas y sube intermedios a `intermedios/{episode_id}/`.
6. QA valida silencio, desfase, duración, resolución, audio y presencia de activos.
7. El ensamblaje final se sube a `finales/{episode_id}/{version_id}/`.
8. El Centro de Aprobación permite firmar el hash de la versión.
9. Un trigger PostgreSQL rechaza cualquier publicación sin firma vigente.

## 6. Modelo de datos mínimo

| Tabla | Campos principales | Notas |
|---|---|---|
| `users` | `id`, `email`, `role`, `active` | MVP: dos administradores con paridad |
| `characters` | `id`, `code`, `name`, `master_asset_uri`, `voice_id`, `doc06_status` | No modificar activos aprobados sin nueva aprobación |
| `news_items` | `id`, `title`, `source_url`, `region`, `classification`, `score`, `verification_status` | Expediente de fuente y verificación |
| `episodes` | `id`, `date`, `status`, `cutoff_applied`, `target_seconds` | Objetivo 900 segundos |
| `segments` | `id`, `episode_id`, `order`, `character_id`, `duration_target` | Cinco segmentos |
| `scripts` | `id`, `segment_id`, `version`, `body`, `status`, `created_by` | Versionado inmutable |
| `jobs` | `id`, `episode_id`, `type`, `status`, `attempt`, `idempotency_key`, `error_code` | Reintentos seguros |
| `media_assets` | `id`, `episode_id`, `kind`, `uri`, `sha256`, `retention_until` | R2 y hash |
| `qa_results` | `id`, `episode_id`, `asset_id`, `checks`, `status`, `blocking_reason` | Un bloqueo impide aprobación |
| `approvals` | `id`, `episode_id`, `version_id`, `admin_id`, `scope`, `sha256`, `signed_at` | Registro de firma |
| `distribution_runs` | `id`, `episode_id`, `channel`, `status`, `remote_post_id`, `idempotency_key` | Evita publicaciones duplicadas |
| `cost_ledger` | `id`, `provider`, `episode_id`, `job_id`, `units`, `usd` | Monitoreo, no apagado automático |
| `audit_events` | `id`, `actor_id`, `action`, `entity`, `entity_id`, `metadata`, `created_at` | Trazabilidad append-only |

## 7. Candado de publicación

La función de publicación debe validar en transacción:

```sql
approval.version_id = requested_version_id
AND approval.sha256 = asset.sha256
AND approval.signed_at IS NOT NULL
AND episode.status = 'approved_for_distribution'
AND qa.status = 'passed'
```

Si la condición falla, la operación responde `409 PUBLISH_BLOCKED` y no crea ningún `remote_post_id`.

## 8. Seguridad y resiliencia

- RLS: únicamente administradores activos pueden leer o mutar información editorial.
- Secretos en variables de entorno administradas; nunca en el repositorio.
- Firmas, auditoría y hashes no se editan; se agregan nuevas versiones.
- Reintentos exponenciales con clave de idempotencia por job y canal.
- Backups diarios de configuración, fichas, guiones y expedientes; pruebas de restauración periódicas.
- Alertas WhatsApp a ambos administradores si el episodio no está listo a las 06:45.

## 9. No funcionales

- Render piloto: 720p; producción: 1080p.
- Operación diaria 365 días; los jobs deben poder reanudarse desde el último punto válido.
- El panel debe mostrar estado actualizado y última modificación.
- Los medios finales y maestros tienen retención indefinida; intermedios, 90 días.
- Publicación: Web → Facebook → TikTok → YouTube → Instagram, respetando API directa o paquete descargable.
