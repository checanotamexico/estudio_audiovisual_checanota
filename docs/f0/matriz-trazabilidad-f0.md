# F0 · Matriz de Trazabilidad (Requisito → Fase → Prueba → Evidencia → Responsable)

- **Versión:** 1.0 (2026-12-26)
- **Base de referencia:** `main` (`1e0de76`), [Plan de cierre por fase](../plan-cierre-por-fase.md), [Plan QA Piloto 13](../phase-0/13-plan-qa-pruebas-piloto.md), [Roadmap 14](../phase-0/14-roadmap-implementacion-plan-ejecucion.md) y [Auditoría 2026-12-26](../revision-integral-2026-12-26.md).
- **Estado de aprobación:** Matriz ratificada por Héctor en el chat del 27/12/2026.

---

## 1. Matriz de Trazabilidad por Fase (F0–F8)

| ID Req | Requisito / Entregable | Fase | Prueba / Criterio (Plan 13 / Fase) | Evidencia mínima requerida | Responsable | Estado |
|---|---|---|---|---|---|---|
| REQ-F0-01 | Matriz requisito → fase → prueba → evidencia → responsable | F0 | Revisión contra Plan 13 y Roadmap 14 | Documento versionado y aprobado por Propietario | Propietario y Coordinación Técnica | Ratificada el 27/12/2026 |
| REQ-F0-02 | Conciliación de README, Roadmap 14, Acta 16 y Cierre 17 | F0 | Consistencia documental sin alterar Acta 16 | Nota de estado versionada + enlaces actualizados | Coordinación Técnica | Completado (pendiente firma) |
| REQ-F0-03 | Disponibilidad de staging, proveedores, 8 maestros y voces | F0 | Verificación de accesos y catálogo completo | Checklist de accesos sin secretos + conteo 8/8 | Plataforma / Audiovisual | **Pendiente / Escalar** |
| REQ-F0-04 | Turnos guardia/respaldo y confirmación diaria < 20:00 | F0 | Calendario semanal asignado con paridad | Calendario firmado por Héctor y Tisbe | Héctor y Tisbe | Calendario firmado según Héctor el 27/12/2026. Confirmación diaria en operación. |
| REQ-F0-05 | Límites de costo, render, recuperación y retraso | F0 | Umbrales medibles y matriz de decisión | Documento de umbrales firmado por Propietario | Propietario | Aprobados por Héctor el 27/12/2026 |
| REQ-F1-01 | Separación staging/producción (Vercel, Supabase, R2) | F1 | Aislamiento verificado sin secretos en repo | Inventario de referencias por ambiente | Plataforma y BD | Pendiente |
| REQ-F1-02 | Reconciliación de 14 SQL, doble `0002` y migración remota | F1 | Reconstrucción limpia en BD vacía | Diff de esquema, tablas, funciones, políticas y triggers | Plataforma y BD | Pendiente |
| REQ-F1-03 | Dos perfiles admin + 8 personajes con 8 voces y maestros | F1 | Consulta de catálogo y permisos efectivos | Evidencia de 2 perfiles admin activos y 8/8 personajes-voces | Plataforma y BD | Parcial (2 perfiles admin activos, 8 voces, 4/8 personajes en DB) |
| REQ-F1-04 | Seguridad Auth/RLS, firma y candado SQL/API | F1 | `SEC-01..06`, `PIL-01`, `PIL-04` | Respuestas `401`/`403`/`409`, error SQL y 0 side effects | Plataforma y BD | Pendiente |
| REQ-F1-05 | Dependencias locales, lint, build y CI limpios | F1 | Instalación limpia, build, lint y tests separados | Logs de CI con unitarias vs integración visibles | Plataforma y BD | Pendiente |
| REQ-F1-06 | Restauración de BD y medios en entorno aislado | F1 | Prueba de restore + trazas/costos/auditoría | Acta de restauración con conteos, hashes y tiempos | Plataforma y BD | Pendiente |
| REQ-F2-01 | Workflow diario 03:00 y 04:30 CDMX idempotente | F2 | Ejecución en `apps/worker` sin duplicar episodio | Logs de ejecución, inicio, resultado, costo y error | Editorial y Backend | Pendiente |
| REQ-F2-02 | Investigación Gemini, fuentes, región y tono luctuoso | F2 | Rechazo de referencias inexistentes/salidas inválidas | Expediente con fuentes verificables y puntajes | Editorial y Backend | Pendiente |
| REQ-F2-03 | Persistencia de selección, 5 segmentos y guion versionado | F2 | Trazabilidad afirmación → fuente, personaje y tono | Registros persistidos consultables en nueva sesión | Editorial y Backend | Pendiente |
| REQ-F2-04 | Corte 04:30 con selección humana y retención por ausencia | F2 | `PIL-11`, `PIL-12` (ensayo inicial F2) | Expediente retenido sin publicación automática | Editorial y Backend | Pendiente |
| REQ-F3-01 | Integración ElevenLabs, 8 personajes, 5 segmentos, subtítulos | F3 | Validación voz-personaje antes de ensamblar | Reporte de mapeo 8/8 y activos ensamblados | Audiovisual y Worker | Pendiente |
| REQ-F3-02 | Render 720p completo (840–960 s, 30 FPS, -16 LUFS, -1 dBTP) | F3 | `PIL-15` (criterio técnico F3) | Maestro R2, reporte `ffprobe`, mediciones de audio y zonas seguras | Audiovisual y Worker | Pendiente |
| REQ-F3-03 | QA bloqueante real (sin defaults `true`) | F3 | `PIL-13`, `PIL-14` + voz incorrecta | Bloqueo de firma y final válido ante cada fallo | Audiovisual y Worker | Pendiente |
| REQ-F3-04 | Recuperación desde último paso válido y subida R2 con SHA-256 | F3 | Prefijos `maestros/`, `intermedios/`, `finales/` | Hash SHA-256 verificado contra R2 y trazas de recuperación | Audiovisual y Worker | Pendiente |
| REQ-F4-01 | Sustitución de `mockData` y mapeo de 18 operaciones API | F4 | Pruebas de persistencia por operación | Tabla de equivalencias API/RPC + pruebas aprobadas | Frontend y Backend | Pendiente |
| REQ-F4-02 | Vista completa de expediente, preview R2 firmado, QA y costos | F4 | Revisión en panel con datos reales | Capturas sanitizadas con segundo afectado, hash y `cost_ledger` | Frontend y Backend | Pendiente |
| REQ-F4-03 | Corrección puntual y regeneración completa con versionado | F4 | `PIL-05` (invalidación de firma anterior) | Historial de versiones con motivo y QA actualizado | Frontend y Backend | Pendiente |
| REQ-F4-04 | Aprobar, firmar y retener con ambas cuentas + concurrencia | F4 | `PIL-02`, `PIL-03` + doble sesión sin duplicar firma | Auditoría de ambas cuentas y persistencia tras recarga | Frontend y Backend | Pendiente |
| REQ-F5-01 | Separación de simulación vs entrega operativa (Web y YouTube) | F5 | `published` solo tras acuse verificable del proveedor | Acuses reales de Web prueba y YouTube privado | Integraciones y Operaciones | Pendiente |
| REQ-F5-02 | Idempotencia y recuperación ante fallo parcial | F5 | `PIL-06`, `PIL-07`, `PIL-08` | Expediente por canal con `remote_post_id` y reintentos | Integraciones y Operaciones | Pendiente |
| REQ-F5-03 | Paquetes ZIP descargables (FB, TikTok, IG) | F5 | Descarga y verificación MP4 con `ffprobe` | MP4 válido, subtítulos, miniatura, texto y etiquetas vs versión firmada | Integraciones y Operaciones | Pendiente |
| REQ-F5-04 | Alertas WhatsApp 06:45 y reporte Resend 20:00 | F5 | Envío programado y recuperación ante fallo | Comprobantes de recepción, hora y costo registrado | Integraciones y Operaciones | Pendiente |
| REQ-F6-01 | Puerta de entrada al piloto 720p (7 evidencias Roadmap 14) | F6 (Entrada) | 7/7 evidencias en una misma versión candidata | Checklist de entrada firmado por QA | QA | Pendiente |
| REQ-F6-02 | Certificación oficial del piloto 720p → 1080p | F6 | `PIL-01` a `PIL-16` (16/16) + runbook simulado | Acta nueva de piloto con decisión, responsables y enlaces | QA, Guardia y Respaldo | Pendiente |
| REQ-F7-01 | Activación 1080p y 7 días consecutivos de operación | F7 | Plan semanal de 7 días (Roadmap 14 §10) | Informe de 7 días frente a umbrales, 0 duplicados, 0 sin firma | Operaciones y Propietario | Pendiente |
| REQ-F8-01 | Alcance Post-MVP (Drive, multiprograma, colaboradores, monetización) | F8 | Fuera de alcance MVP | Backlog independiente con valor y dependencias | Producto | Diferido (no bloquea MVP) |

---

## 2. Matriz Oficial de Casos de Piloto (Identificadores del Plan 13)

Todos los identificadores corresponden a [13-plan-qa-pruebas-piloto.md](../phase-0/13-plan-qa-pruebas-piloto.md). Cada caso exige resultado individual y evidencia verificable en staging.

| ID Plan 13 | Caso de prueba | Fase principal | Criterio verificable | Evidencia mínima | Responsable ejecución / verificación | Estado (26/12/2026) |
|---|---|---|---|---|---|---|
| **PIL-01** | Publicar sin firma | F1 / F6 | `409 PUBLISH_BLOCKED`; cero `remote_post_id` ni side effects | Respuesta HTTP, logs y consulta SQL/externa vacía | Backend / QA | Pendiente |
| **PIL-02** | Firma con hash incorrecto | F4 / F6 | `409 APPROVAL_HASH_MISMATCH`; episodio retenido | Hash esperado vs recibido y estado en BD | Backend / QA | Pendiente |
| **PIL-03** | Firma correcta | F4 / F6 | Aprobación inmutable y estado `approved_for_distribution` | Registro `approvals`, versión vigente y auditoría | Guardia o Respaldo / QA | Pendiente |
| **PIL-04** | Bypass directo SQL | F1 / F6 | Trigger rechaza inserción directa sin aprobación | Error SQL capturado y transacción revertida | Plataforma BD / QA | Pendiente |
| **PIL-05** | Versión obsoleta | F4 / F6 | `409 VERSION_NOT_CURRENT`; v11 no habilita publicación | Historial de 2 versiones y respuesta `409` | Backend / QA | Pendiente |
| **PIL-06** | Reintento YouTube misma clave | F5 / F6 | Una sola publicación; mismo `remote_post_id` | Acuses y consulta de estado sin duplicado | Integraciones / QA | Pendiente |
| **PIL-07** | Reintento con clave distinta | F5 / F6 | Conflicto u operación explícita auditada; 0 duplicados | Respuesta API y registro de auditoría | Integraciones / QA | Pendiente |
| **PIL-08** | Fallo parcial (Web OK, YouTube falla) | F5 / F6 | Web registrado; reintento solo en YouTube sin repetir Web | Acuses separados de Web y YouTube | Integraciones / QA | Pendiente |
| **PIL-09** | Retención R2 90 días (intermedios) | F6 | Intermedio >90 días eliminado; auditoría conservada | Inventario R2 antes/después + registro `audit_logs` | Plataforma / QA | Pendiente |
| **PIL-10** | Retención R2 90 días (final y maestro) | F6 | Final y maestro >90 días conservados | Objetos recuperables y hashes intactos | Plataforma / QA | Pendiente |
| **PIL-11** | Ausencia simultánea de administradores | F2 / F6 | Dos ausencias consecutivas mantienen retención; 0 entregas | Dos corridas en staging, estado `retained_by_absence` | Operaciones / QA | Pendiente |
| **PIL-12** | Regreso de administrador | F2 / F6 | Firma versión vigente tras ausencia con auditoría completa | Historial de ausencia + firma trazada con hora/usuario/hash | Guardia o Respaldo / QA | Pendiente |
| **PIL-13** | Silencio > 3 s (4.1 s) | F3 / F6 | QA bloquea con segundo exacto; firma deshabilitada | Reporte QA con timestamp exacto y captura del panel | Audiovisual / QA | Pendiente |
| **PIL-14** | Render corrupto | F3 / F6 | Job falla, no sube final válido, reintento seguro | Logs de fallo, ausencia de final en R2 y reintento limpio | Worker / QA | Pendiente |
| **PIL-15** | Episodio completo 720p | F3 / F6 | 1280×720, 30 FPS, 840–960 s, -16 LUFS, hash en R2 | Maestro R2, `ffprobe`, medición audio y hash | Audiovisual / QA | Pendiente |
| **PIL-16** | Episodio completo 1080p (entorno controlado) | F6 | 1920×1080, 30 FPS, zonas seguras y subtítulos (sin emisión pública) | Comparación 720p vs 1080p, `ffprobe` y revisión visual | Audiovisual / QA | Pendiente |

### Pruebas de Seguridad del Plan 13 (`SEC-01` a `SEC-06`)

| ID | Prueba de seguridad (Plan 13) | Fase | Criterio verificable | Responsable | Estado |
|---|---|---|---|---|---|
| SEC-01 | Usuario sin sesión | F1 / F6 | `401` y cero metadatos editoriales | Plataforma / QA | Pendiente |
| SEC-02 | Usuario no administrador | F1 / F6 | `403` en firma, selección y distribución | Plataforma / QA | Pendiente |
| SEC-03 | Manipulación de hash | F1 / F6 | Rechazo contra hash real en R2 | Plataforma / QA | Pendiente |
| SEC-04 | Repetición de webhook | F5 / F6 | Deduplicación por `event_id` | Integraciones / QA | Pendiente |
| SEC-05 | Acceso a bucket R2 | F1 / F6 | Solo URLs firmadas o servicio autorizado | Plataforma / QA | Pendiente |
| SEC-06 | Políticas RLS | F1 / F6 | Usuario no lee ni muta entidades fuera de ámbito | Plataforma / QA | Pendiente |

---

## 3. Registro Separado de las Cinco Pruebas Históricas del Acta 16

> [!NOTE]
> El [Acta 16 (2026-12-20)](../phase-0/16-acta-piloto-720p-go-nogo.md) se conserva intacta como registro histórico. Sus cinco identificadores (`PIL-01` a `PIL-05`) **no coinciden** con la numeración oficial del Plan 13 y **no se contabilizan** como aprobaciones de `PIL-01` a `PIL-16` para la promoción a piloto operativo ni a producción 1080p.

| ID Histórico (Acta 16) | Descripción registrada en Acta 16 | Resultado histórico (2026-12-20) | Relación con Plan 13 | Validez para cierre MVP actual |
|---|---|---|---|---|
| `ACTA16-PIL-01` | Flujo vertical completo (noticia local Edomex → evaluación → guion 5 seg / 8 pers → render 720p → SHA-256) | APROBADO (sintético) | Parcialmente relacionado con F2/F3 y `PIL-15` (no corresponde a `PIL-01` oficial) | **Histórico / No válido como cierre** (suite usó 4 s sintéticos) |
| `ACTA16-PIL-02` | Bloqueo SQL de publicación sin aprobación humana y firma SHA-256 | APROBADO (sintético) | Relacionado con `PIL-01` y `PIL-04` oficiales | **Histórico / No válido como cierre** (rama SQL condicional sin evidencia en staging) |
| `ACTA16-PIL-03` | QA bloqueante ante silencio > 3 segundos (`silence_over_3_seconds`) | APROBADO (sintético) | Relacionado con `PIL-13` oficial | **Histórico / No válido como cierre** (falta evidencia de segundo exacto y firma deshabilitada en panel) |
| `ACTA16-PIL-04` | Corte editorial automático 04:30 America/Mexico_City y retención por ausencia (`held`) | APROBADO (sintético) | Relacionado con `PIL-11` oficial | **Histórico / No válido como cierre** (no acredita 2 ausencias consecutivas ni regreso `PIL-12`) |
| `ACTA16-PIL-05` | Empaquetado multicanal (Web, YouTube, FB, TikTok, IG) e idempotencia por `idempotency_key` | APROBADO (sintético) | Relacionado con `PIL-06..08` oficiales | **Histórico / No válido como cierre** (distribuidor simulado y ZIP con carga de texto) |

---

## 4. Equivalencia de Estados Operativos (OBS-02)

Los documentos de diseño/runbook utilizan nombres de estado que difieren del catálogo actual en Supabase. La equivalencia nominal por sí sola no garantiza las mismas reglas funcionales; F1, F2 y F4 deben validar o implementar las reglas correspondientes (especialmente trazabilidad de motivo de retención por ausencia).

| Estado documental (Runbook / Plan 13) | Estado actual en Supabase | Regla funcional a verificar en F1/F2/F4 |
|---|---|---|
| `ready_for_final_approval` | `pending_approval` | Solo transiciona tras QA bloqueante aprobado y hash maestro registrado. |
| `retained_by_absence` | `held` | Distinguir en auditoría/metadatos retención por ausencia vs. retención manual; bloqueo absoluto de publicación. |
| `approved_for_distribution` | `approved` | Solo mediante firma inmutable con hash vigente y rol `admin` verificado. |
