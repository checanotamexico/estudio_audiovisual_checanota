# F5 · Acta técnica de entregas, paquetes y avisos (actualizada tras atención de observaciones F5-OBS-01..06)

**Estado:** Observaciones críticas **`F5-OBS-01`**, **`F5-OBS-02`** y **`F5-OBS-03`** resueltas y acreditadas con todas las migraciones F1–F5 aplicadas conjuntamente sobre PostgreSQL 17 + PostgREST aislados y `20/20` pruebas unitarias del worker aprobadas. Quedan pendientes de diseño/entorno externo: adaptaciones verticales por plataforma (`F5-OBS-04`), credenciales externas reales en staging (`F5-OBS-05`) y separación de rama Git/CI (`F5-OBS-06`).

## 1. Atención a observaciones técnicas de validación F5

| ID | Severidad | Resolución aplicada | Evidencia |
|---|---|---|---|
| **F5-OBS-01** | 🔴 Crítica | **Resuelta:** se restauró `raise sqlstate 'PT409' using message = 'PUBLISH_BLOCKED'` en `queue_distribution()` ([20261226210000_fase5_distribution_receipts_and_dedup.sql](../../supabase/migrations/20261226210000_fase5_distribution_receipts_and_dedup.sql)). Se repitió **PIL-01** con todas las migraciones F1–F5 aplicadas: `POST /rpc/queue_distribution` sin firma devolvió exactamente **`HTTP 409`**, `code = "PT409"`, `message = "PUBLISH_BLOCKED"`. | [expediente-canales.json](expediente-canales.json) (`pil01Http409Verified`) |
| **F5-OBS-02** | 🔴 Crítica | **Resuelta:** `reconcile()` ahora distingue `404` (no publicado → `null`) de cualquier otro error HTTP (`503`, `500`, `429`, red → lanza `RECONCILE_UNAVAILABLE`). En ese caso `dispatchSignedPackages()` conserva `status = 'pending_reconciliation'` y **no reintenta `deliver()`**. Verificado el escenario de 5 pasos: POST YouTube aceptado con respuesta `503` → conciliación `503` conserva `pending_reconciliation` (`ytPosts=1`) → segunda conciliación `200` recupera `yt_priv_3a1c073e11` (`reconciled=true`, `ytPosts=1`, `ytReconciles=2`, cero duplicados). | [dispatcher.ts](../../apps/worker/src/distribution/dispatcher.ts), [expediente-canales.json](expediente-canales.json) (`attempt2_reconcile503Pending`, `attempt3_reconciledRecovery`) |
| **F5-OBS-03** | 🟠 Alta | **Resuelta:** cuando el Panel F4 ya encoló `(episode_id, channel, artifact_sha256)` con su convención `<panel_version>:<channel>`, el Worker F5 detecta y reutiliza automáticamente esa `idempotency_key` persistida sin conflicto (manteniendo el bloqueo `PT409` si alguien fuerza explícitamente otra clave distinta). Verificado en `f5-verify.mjs` pre-encolando Web con `${renderJob.id}:web`. | [dispatcher.ts](../../apps/worker/src/distribution/dispatcher.ts), [expediente-canales.json](expediente-canales.json) (`f4PanelKeyReused`) |
| **F5-OBS-04** | 🟠 Media | **Pendiente audiovisual:** los 3 ZIP conservados (`dist/f5-packages-2026-12-30/`) acreditan integridad MP4/SRT/PNG/copy/hashtags/hash contra el maestro 16:9 firmado; resta generar variantes verticales 9:16 y zonas seguras específicas por plataforma (TikTok/Reels) cuando se integren los activos finales del Brand & Motion Book. | [paquetes-zip-verificacion.json](paquetes-zip-verificacion.json) |
| **F5-OBS-05** | 🟠 Media | **Pendiente de credenciales externas de staging:** Web staging independiente, OAuth YouTube privado real, WhatsApp y Resend con entrega real y bucket R2 de staging. | [comprobantes-alertas-y-reporte.json](comprobantes-alertas-y-reporte.json) |
| **F5-OBS-06** | 🟠 Media | **Pendiente de gobierno Git/CI:** consolidar F5 en rama independiente (`f5/distribution-notifications`) y ejecutar GitHub Actions con todas las migraciones F1–F5. | Árbol local (`git status`) |

## 2. Resumen verificado de la corrida (`2026-12-30`)

- **Episodio:** `d14d231a-6fcc-4b50-9c5d-a66a4e79ef31` · **SHA-256 firmado:** `f98dd6ed7ab6877e8d56d9929672eefee16bd347c091f717b1fe96f6a2c5c32b`.
- **PIL-01 con migraciones F1–F5:** `HTTP 409` · `PT409` · `PUBLISH_BLOCKED`.
- **Web (clave F4 reutilizada):** `web_stg_2886e9d19a` (`webPosts=1`, `reused=true` en reintentos).
- **YouTube privado (fallo 503 + reconcile 503 + reconcile 200):** `yt_priv_3a1c073e11` (`private`, `reconciled=true`, `youtubePosts=1`, `youtubeReconciles=2`).
- **ZIPs Facebook, TikTok e Instagram:** 3/3 aprobados con `ffprobe`, `193` cues SRT, PNG válido y SHA-256 idéntico al maestro firmado.
- **WhatsApp `06:45` (ambos admins) y Resend `20:00`:** entregados con recuperación ante 5xx y costos en `cost_ledger`.
- **Pruebas unitarias del worker:** `20/20` aprobadas (`npm run lint`, `npm run build`, `npm test`).
