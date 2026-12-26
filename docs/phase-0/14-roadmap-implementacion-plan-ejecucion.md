# Roadmap de Implementación y Plan de Ejecución por Fases

> [!NOTE]
> **Nota de estado (2026-12-26):** Este roadmap define los criterios vigentes de salida por fase y las puertas Go/No-Go. Para el estado real de avance y pruebas pendientes, consultar la [Nota de estado versionada](../f0/nota-estado-versionada-2026-12-26.md) y el [Plan de cierre por fase](../plan-cierre-por-fase.md).

**Producto:** El Michinoticiero · **Versión:** 1.0 · **Objetivo:** llevar el MVP desde arquitectura aprobada hasta operación diaria estable y salida 1080p.

## 1. Resultado esperado

Un estudio audiovisual automatizado capaz de investigar, evaluar, guionizar, producir, validar y preparar la distribución de un noticiero diario de 15 minutos, manteniendo aprobación humana expresa, trazabilidad de versiones y candado técnico de publicación.

## 2. Principios de ejecución

- Entregar primero el flujo vertical completo: noticia → guion → render → QA → aprobación → distribución.
- Mantener la publicación bloqueada hasta que el trigger SQL y la firma SHA-256 estén probados.
- Usar 720p para validar el sistema y 1080p únicamente después del piloto.
- Automatizar observabilidad desde el primer job: estado, costo, duración, error y reintento.
- No incluir Google Drive ni monetización en el MVP.

## 3. Fases

### Fase 0 — Alineación y preparación

**Objetivo:** dejar lista la base de trabajo.

Entregables:

- PRD v1.0 congelado y requisitos trazables.
- Biblia Editorial y prompts Gemini versionados.
- Brand & Motion Book y manifiesto de activos.
- Backlog priorizado, ambientes y convenciones de repositorio.
- Definición de administradores de guardia y respaldo.

Salida: criterios de aceptación aprobados, accesos disponibles y ningún requisito crítico ambiguo.

### Fase 1 — Plataforma y seguridad

**Objetivo:** construir el esqueleto confiable del producto.

Entregables:

- Next.js en Vercel con navegación del panel.
- Supabase Auth, PostgreSQL, migraciones y RLS.
- Tablas de usuarios, episodios, personajes, noticias, jobs, assets, QA, aprobaciones y auditoría.
- Cloudflare R2 con prefijos `maestros/`, `intermedios/` y `finales/`.
- Trigger SQL que rechaza publicaciones sin aprobación vigente.
- Logs estructurados, request IDs y secretos administrados.

Salida: usuarios autorizados pueden operar staging; un intento de publicación sin firma falla de forma verificable.

### Fase 2 — Núcleo editorial

**Objetivo:** llevar las noticias a una escaleta aprobable.

Entregables:

- Investigación programada de las 03:00.
- Integración Gemini mediante adaptadores.
- Evaluación, verificación, clasificación regional y detección luctuosa.
- Bandeja de propuestas, selección y expediente editorial.
- Generación de escaleta de cinco segmentos y guiones versionados.
- Corte automático de 04:30 con estado de retención por ausencia.

Salida: un episodio de prueba tiene fuentes, puntajes, guion, personaje, tono y trazabilidad.

### Fase 3 — Producción audiovisual y QA

**Objetivo:** generar cápsulas y episodio ensamblado.

Entregables:

- Worker Node.js + FFmpeg en Cloud Run/GitHub Actions.
- Adaptadores ElevenLabs, escenarios, loops, cintillos y subtítulos.
- Ensamblaje de 8 personajes y 5 segmentos.
- QA de silencio, audio, FPS, resolución, duración, assets y lip-sync.
- Reintentos idempotentes y persistencia de estados.
- Perfil piloto 720p.

Salida: episodio 720p completo, con reporte QA, hash y objetos R2.

### Fase 4 — Panel y Centro de Aprobación

**Objetivo:** habilitar la revisión humana 06:30–07:45.

Entregables:

- Tablero diario y línea de tiempo operativa.
- Reproductor preview desde R2.
- Expediente con fuentes, guion, QA, versiones y hash.
- Corrección puntual y regeneración completa.
- Modal de firma final y estado de retención/publicación.
- Tablero `cost_ledger`.

Salida: un administrador puede revisar, corregir, firmar y dejar evidencia sin usar herramientas técnicas.

### Fase 5 — Distribución y notificaciones

**Objetivo:** preparar salidas seguras por canal.

Entregables:

- Adaptaciones, subtítulos, miniaturas, copys y hashtags.
- Publicación Web y YouTube después de la firma.
- Paquetes descargables para Facebook, TikTok e Instagram.
- Idempotencia por canal con `remote_post_id`.
- Alertas WhatsApp a las 06:45 y reporte Resend de las 20:00.

Salida: cada canal tiene estado, evidencia y ruta de recuperación sin duplicados.

### Fase 6 — Piloto operativo 720p

**Objetivo:** validar la operación real antes de escalar resolución.

Entregables:

- Ejecuciones piloto con episodio sintético y episodios controlados.
- Pruebas del trigger SQL, hash, ausencia, R2 90 días e idempotencia.
- Turnos guardia/respaldo entre administradores.
- Runbook validado con incidentes simulados.
- Correcciones de usabilidad y estabilidad.

Salida: cero fallas críticas abiertas y aprobación formal para producción 1080p.

### Fase 7 — Producción 1080p y estabilización

**Objetivo:** cambiar el perfil de salida sin alterar las reglas editoriales.

Entregables:

- Perfil 1920×1080 con 30 FPS y audio aprobado.
- Pruebas de rendimiento, tamaño, tiempos y calidad.
- Monitoreo de costos y almacenamiento.
- Operación diaria 365 días.
- Revisión de métricas después de las primeras emisiones.

Salida: operación estable con distribución controlada y reporte diario.

### Fase 8 — Post-MVP

No bloquea el MVP: Google Drive de solo lectura, multi-programa, colaboradores, monetización y funciones comerciales.

## 4. Dependencias críticas

```text
Arquitectura + seguridad
          ↓
Modelo de datos + API
          ↓
Editorial ─────────────┐
          ↓            │
Worker + QA            │
          ↓            │
Panel de aprobación ←──┘
          ↓
Trigger + firma
          ↓
Distribución + notificaciones
          ↓
Piloto 720p → Go/No-Go → Producción 1080p
```

## 5. Priorización del backlog

### Must have para MVP

Auth/RLS, personajes y voces, investigación, verificación, guiones, worker, FFmpeg, QA bloqueante, R2, aprobación SHA-256, trigger SQL, distribución Web/YouTube, paquetes sociales, notificaciones, costos, backups y runbook.

### Should have

Métricas de audiencia, propuestas de respuesta institucional, detección de actualizaciones y mejoras de preview.

### Post-MVP

Google Drive, colaboradores, multi-programa y monetización.

## 6. Responsabilidades

| Área | Responsable primario | Aprobación / apoyo |
|---|---|---|
| Decisión editorial | Administrador de guardia | Segundo administrador |
| Aprobación final | Propietario o Tisbe Ximena Lomelín | Cualquiera con paridad |
| Arquitectura y código | Equipo técnico | Propietario |
| Prompts y estilo | Responsable editorial | Administradores |
| Activos visuales y voces | Responsable audiovisual | Aprobación DOC-06 |
| Operación de madrugada | Guardia | Respaldo |
| Incidente crítico | Técnico de guardia | Ambos administradores |

## 7. Criterios de Go/No-Go

### Go a piloto 720p

- Flujo vertical completo ejecutado en staging.
- Trigger bloquea publicación sin firma.
- QA bloquea silencio mayor a 3 segundos.
- Hash de aprobación coincide con activo publicado.
- Reintentos no duplican jobs ni publicaciones.
- Ausencia simultánea deja el episodio retenido.
- Backups y restauración probados.

### Go a producción 1080p

- Casos PIL-01 a PIL-16 aprobados, especialmente publicación, idempotencia, R2 y ausencia.
- Cero defectos críticos o altos en candados de seguridad.
- Perfil 1080p validado en resolución, FPS, audio, subtítulos y zonas seguras.
- Runbook ejecutado por guardia y respaldo.
- Costos y tiempos dentro de los umbrales acordados por el propietario.

### No-Go

Detener la promoción si existe cualquier bypass de publicación, duplicación de contenido, pérdida de auditoría, hash inconsistente, voz/personaje incorrecto, QA no bloqueante o restauración fallida.

## 8. Métricas de ejecución

- Porcentaje de episodios listos antes de 06:30.
- Tiempo de render por cápsula y episodio.
- Tasa de QA bloqueado por causa.
- Tiempo medio de recuperación de un job.
- Publicaciones duplicadas: objetivo cero.
- Episodios publicados sin firma: objetivo cero absoluto.
- Costo por episodio y por proveedor.
- Disponibilidad de guardia durante 06:30–07:45.
- Porcentaje de backups restaurables.

## 9. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Caída de Gemini o ElevenLabs | Adaptadores, reintentos, retención y runbook |
| Render largo o fallido | Worker desacoplado, checkpoints y perfil 720p |
| Error editorial de IA | Prompts versionados, fuentes obligatorias y revisión humana |
| Publicación accidental | Trigger SQL + validación transaccional + firma hash |
| Ausencia de administradores | Producción retenida, guardia/respaldo y alerta doble |
| Costos inesperados | `cost_ledger`, reportes y límites informativos sin apagado automático |
| Pérdida de medios | R2, backups y hashes |

## 10. Plan de los primeros siete días de operación

1. Día 1: ejecutar episodio controlado y revisar expediente.
2. Día 2: simular caída de proveedor y reintento.
3. Día 3: simular QA por silencio y corrección puntual.
4. Día 4: simular ausencia de ambos administradores.
5. Día 5: probar distribución e idempotencia.
6. Día 6: probar lifecycle R2 y restauración.
7. Día 7: revisión de métricas, incidencias y decisión de continuidad.

## 11. Cierre de implementación

El proyecto se considera implementado cuando existe una operación diaria reproducible, el episodio queda bloqueado sin firma, el administrador puede revisar y corregir desde el panel, los canales no duplican publicaciones, los medios respetan retención y el equipo puede responder a una alerta de las 06:45 siguiendo el runbook sin intervención del desarrollador.
