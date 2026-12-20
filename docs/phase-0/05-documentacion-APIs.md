# Documentación de APIs

## Convenciones

- Base URL: `/api/v1`
- JSON UTF-8; fechas ISO-8601 en UTC, mostradas en Centro de México en UI.
- Auth: cookie de sesión de Supabase o `Authorization: Bearer <token>`.
- Errores: `{ "error": { "code": "...", "message": "...", "request_id": "..." } }`.
- Todas las mutaciones aceptan `Idempotency-Key` cuando crean jobs o distribución.

## Episodios

### `GET /episodes?date=YYYY-MM-DD`

Devuelve el resumen diario y sus estados.

```json
{ "data": [{ "id":"ep_123", "date":"2026-12-17", "status":"pending_final_approval", "duration_seconds":900, "qa":"passed", "publish_blocked":true, "deadline":"2026-12-17T08:00:00-06:00" }] }
```

### `GET /episodes/{episode_id}`

Devuelve expediente, segmentos, versiones, QA, aprobaciones y distribución.

### `POST /episodes/{episode_id}/select-news`

```json
{ "news_item_ids":["news_1","news_2"], "selection_note":"Cobertura prioritaria" }
```

Respuesta `202`:

```json
{ "episode_id":"ep_123", "status":"selected", "job_id":"job_script_1" }
```

### `POST /episodes/{episode_id}/generate`

Genera escaleta y guiones. Requiere selección o corte automático documentado.

### `POST /episodes/{episode_id}/assemble`

Encola ensamblaje final. Requiere todas las cápsulas con QA aprobado.

## Noticias

### `GET /news?region=queretaro&status=proposed`

Devuelve propuestas con fuente, clasificación, puntaje y verificación.

### `POST /news/{news_id}/verify`

```json
{ "status":"verified", "independent_sources":["https://fuente.example/a"], "editor_note":"Hecho confirmado" }
```

### `POST /news/{news_id}/approve`

Aprueba una noticia para el episodio. Solo administrador activo.

## Producción y QA

### `GET /episodes/{episode_id}/jobs`

Devuelve jobs, intentos, duración, error y siguiente acción.

### `POST /jobs/{job_id}/retry`

Reintenta desde el punto válido. Requiere `Idempotency-Key`.

### `POST /episodes/{episode_id}/regenerate`

```json
{ "scope":"segment", "segment_id":"seg_2", "reason":"Corrección editorial" }
```

Acepta `segment` o `full`; conserva la versión anterior.

### `GET /episodes/{episode_id}/qa`

```json
{ "status":"blocked", "checks":[{ "name":"silence", "status":"failed", "threshold_seconds":3, "observed_seconds":4.2, "blocking":true }] }
```

## Aprobación

### `POST /episodes/{episode_id}/approvals/final`

```json
{ "version_id":"ver_12", "sha256":"9f2a...c81d", "scope":["web","youtube","download_packages"], "confirm":true }
```

Respuesta `201`:

```json
{ "approval_id":"ap_77", "status":"approved_for_distribution", "signed_at":"2026-12-17T07:02:11Z", "sha256":"9f2a...c81d" }
```

Respuestas especiales: `409 APPROVAL_HASH_MISMATCH`, `409 QA_BLOCKED`, `409 VERSION_NOT_CURRENT`.

## Distribución

### `POST /episodes/{episode_id}/distribution/prepare`

Genera títulos, descripción, miniatura, subtítulos, copy y hashtags por canal.

### `POST /episodes/{episode_id}/distribution/publish`

```json
{ "channels":["web","youtube"], "scheduled_for":"2026-12-17T08:00:00-06:00" }
```

El backend vuelve a validar aprobación, hash y QA en la misma transacción. Si falta firma: `409 PUBLISH_BLOCKED`.

### `GET /episodes/{episode_id}/distribution`

Devuelve estado por canal, `remote_post_id`, `idempotency_key`, errores y enlaces.

## Webhooks internos

### `POST /webhooks/worker`

Autenticado mediante firma HMAC. Eventos: `job.started`, `job.progress`, `job.completed`, `job.failed`, `qa.completed`.

### `POST /webhooks/providers/{provider}`

Normaliza callbacks de servicios externos. Debe registrar payload original, timestamp, firma validada y resultado normalizado.

## Códigos de error mínimos

`401 UNAUTHENTICATED`, `403 ADMIN_REQUIRED`, `404 NOT_FOUND`, `409 QA_BLOCKED`, `409 PUBLISH_BLOCKED`, `409 IDEMPOTENCY_CONFLICT`, `422 VALIDATION_ERROR`, `429 PROVIDER_RATE_LIMIT`, `503 PROVIDER_UNAVAILABLE`.
