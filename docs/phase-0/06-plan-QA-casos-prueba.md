# Plan de QA y casos de prueba

## Objetivo

Asegurar que el MVP produce episodios trazables, que las fallas audiovisuales bloquean correctamente y que ningún canal publica sin aprobación final vigente.

## Estrategia

| Nivel | Cobertura | Criterio |
|---|---|---|
| Unitario | Reglas de estados, cálculo de duración, hash, idempotencia, adaptadores | 100% de reglas críticas |
| Integración | Supabase/RLS, R2, Gemini, ElevenLabs, worker, notificaciones | Contratos y errores controlados |
| E2E | Flujo completo 03:00–08:00 | Episodio de prueba reproducible |
| Audio/video | Silencio, duración, resolución, lip-sync, activos | QA bloqueante fiable |
| Seguridad | Auth, RLS, secretos, candado SQL | Cero bypass de publicación |
| Operación | Reintentos, caída de proveedor, ausencia humana, backup/restore | Recuperación sin duplicados |

## Entrada de prueba estándar

- Episodio de prueba con 5 segmentos, 8 personajes y duración objetivo de 900 s.
- Noticias con al menos una fuente independiente y una nota marcada `is_tragic=true`.
- Versiones `v11` y `v12`, hash distinto y activos en R2.
- Dos administradores activos; un escenario adicional sin disponibilidad humana.

## Casos funcionales

| ID | Escenario | Pasos | Resultado esperado | Prioridad |
|---|---|---|---|---|
| QA-01 | Investigación programada | Ejecutar cron 03:00 | Se crean propuestas, evaluaciones y fuentes | Alta |
| QA-02 | Corte con selección humana | Seleccionar noticias antes de 04:30 | Se generan guion y escaleta con selección registrada | Alta |
| QA-03 | Corte sin administrador | No registrar selección y ejecutar 04:30 | Continúa producción, queda `retenido_por_ausencia` y no publica | Crítica |
| QA-04 | Nota trágica | Marcar `is_tragic=true` | Se asigna a Gatalina o se bloquea producción de video | Alta |
| QA-05 | Ocho voces fijas | Generar una cápsula por personaje | Cada cápsula usa su `voice_id`; no aparece narrador externo | Alta |
| QA-06 | QA por silencio | Inyectar silencio de 4 s | QA bloquea, explica segundo y no permite aprobación | Crítica |
| QA-07 | QA aprobado | Ejecutar cápsulas válidas | Todas pasan y se habilita ensamblaje | Alta |
| QA-08 | Corrección puntual | Regenerar segmento 2 | Se crea nueva versión, la anterior permanece trazable | Alta |
| QA-09 | Regeneración completa | Regenerar episodio | Se crea job completo sin borrar historial | Alta |
| QA-10 | Hash correcto | Firmar v12 con hash de v12 | Se registra aprobación y estado `approved_for_distribution` | Crítica |
| QA-11 | Hash incorrecto | Firmar v12 con hash de v11 | Responde `409 APPROVAL_HASH_MISMATCH`; no cambia estado | Crítica |
| QA-12 | Publicación sin firma | Invocar endpoint de publicación | Trigger/API responde `409 PUBLISH_BLOCKED`; cero posts | Crítica |
| QA-13 | Distribución idempotente | Repetir solicitud con misma clave | No duplica publicación; devuelve resultado original | Crítica |
| QA-14 | Paquete social | Preparar Facebook/TikTok/Instagram | Se descarga video adaptado, copy, hashtags y miniatura | Media |
| QA-15 | Alerta 06:45 | Episodio no listo | WhatsApp llega a ambos administradores | Alta |
| QA-16 | Reporte 20:00 | Ejecutar cron de reporte | Resend envía estado, incidencias y costos | Media |

## Casos de seguridad

| ID | Prueba | Resultado esperado |
|---|---|---|
| SEC-01 | Usuario no autenticado solicita episodio | `401`; no se filtran datos |
| SEC-02 | Usuario no administrador muta una noticia | `403 ADMIN_REQUIRED` |
| SEC-03 | Administrador intenta leer otro tenant futuro | RLS deniega acceso |
| SEC-04 | Alterar hash en request | Se compara contra activo real en R2; operación rechazada |
| SEC-05 | Repetir webhook | Evento deduplicado por proveedor/event_id |
| SEC-06 | Inyectar HTML/URL maliciosa en fuente | Validación y sanitización; no XSS |

## Casos de resiliencia

| ID | Falla | Resultado esperado |
|---|---|---|
| RES-01 | ElevenLabs devuelve 429 | Backoff, reintento y alerta si agota intentos |
| RES-02 | Worker termina a mitad de render | Reanuda o reencola desde último punto válido |
| RES-03 | R2 temporalmente no disponible | Job no marca éxito; conserva error y reintenta |
| RES-04 | YouTube falla después de Web | Web queda publicado, YouTube queda error reintentable, sin duplicar Web |
| RES-05 | Restaurar backup | Se recuperan fichas, guiones y expedientes de prueba |

## Criterios de aceptación de salida

- Cero fallas abiertas de severidad crítica o alta en seguridad, publicación, aprobación, QA y recuperación.
- 100% de casos QA-06, QA-10, QA-11, QA-12 y QA-13 aprobados.
- El flujo E2E completo deja evidencia en `audit_events`, `cost_ledger`, `media_assets`, `qa_results` y `approvals`.
- La publicación sin aprobación es imposible por API y por trigger de base de datos.
- El panel muestra estado correcto tras refresh y tras reintento.
- La prueba de restauración recupera un episodio sin romper referencias ni hashes.

## Evidencias requeridas

Logs con `request_id`, capturas del panel, payloads sanitizados, hashes, resultados de QA, registros de aprobación, `remote_post_id` y reporte de costos. No guardar secretos ni tokens en las evidencias.

## Matriz de trazabilidad

| Requisito PRD | Casos |
|---|---|
| FR-07 a FR-10 | QA-01, QA-02, QA-04 |
| FR-11 a FR-15 | QA-05, QA-07, QA-08, QA-09, QA-10 |
| FR-16 a FR-20 | QA-03, QA-12, QA-13, QA-14 |
| FR-21 a FR-24 | QA-01, QA-04, QA-10 |
| FR-25 a FR-31 | QA-06, QA-15, QA-16, RES-02, RES-05 |
| FR-32 a FR-34 | RES-01, RES-03, QA-15, QA-16 |
