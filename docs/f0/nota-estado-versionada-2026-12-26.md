# Nota de Estado Versionada — Conciliación Documental F0

**Actualización del 27/12/2026.** El propietario ratificó la matriz y aprobó umbrales, calendario, criterios, fuentes, personajes, voces y maestros. Confirmó accesos individuales y de proveedores. Continúan pendientes el entorno aislado, la verificación de R2 y el recorrido operativo. El resto de esta nota conserva el corte del 26/12/2026.

- **Versión:** 1.0
- **Fecha:** 2026-12-26 (CDMX)
- **Commit base:** `main` (`1e0de76`)
- **Dictamen vigente:** **NO-GO a piloto operativo 720p y producción 1080p.** Se mantiene suspendida la promoción hasta completar las fases F0–F6 conforme al [Plan de cierre por fase](../plan-cierre-por-fase.md).

---

## 1. Propósito de esta conciliación

Resolver las discrepancias detectadas en la [revisión integral del 26/12/2026](../revision-integral-2026-12-26.md) entre:
1. **`README.md` (raíz):** declaraba únicamente Fase 0 completada y omitía `10-manifiesto-activos.md` y documentos `15` a `17` en su índice.
2. **`14-roadmap-implementacion-plan-ejecucion.md`:** define los criterios de salida por fase y las puertas Go/No-Go (7 evidencias para piloto 720p y 16 casos `PIL-01..16` para 1080p).
3. **`16-acta-piloto-720p-go-nogo.md`:** dictamen histórico del 20/12/2026 con 5 pruebas sintéticas bajo numeración propia (`PIL-01` a `PIL-05`). **Se conserva íntegro como documento histórico sin modificaciones.**
4. **`17-cierre-implementacion-mvp.md`:** declaraba completadas las fases 0 a 7, pero sin evidencias operativas de staging, con integraciones simuladas y con un plan de 7 días redactado en futuro.

---

## 2. Estado real conciliado por fase (al 26/12/2026)

| Fase | Estado en Cierre 17 (histórico) | Estado real conciliado | Referencia de seguimiento |
|---|---|---|---|
| **F0 · Alineación** | Completada | **En cierre** (documentación conciliada; pendiente aprobación de matriz, comprobación de accesos y firma de turnos/umbrales) | [Matriz F0](matriz-trazabilidad-f0.md), [Accesos y Turnos](disponibilidad-accesos-y-turnos.md), [Umbrales](umbrales-operativos-y-costos.md) |
| **F1 · Plataforma y seguridad** | Completada | **Parcial** (pendiente aislamiento staging, reconciliación de 14 SQL + doble `0002`, validación de permisos efectivos de los 2 perfiles admin activos, pruebas negativas API/SQL y restauración) | [Plan de cierre §F1](../plan-cierre-por-fase.md) |
| **F2 · Núcleo editorial** | Completada | **Parcial** (pendiente workflow en `apps/worker`, investigación Gemini real, persistencia verificada y corte 04:30 con retención) | [Plan de cierre §F2](../plan-cierre-por-fase.md) |
| **F3 · Producción audiovisual y QA** | Completada | **Parcial** (pendiente episodio real 840–960 s con 8 personajes/5 segmentos, QA sin defaults `true` y hash verificado en R2) | [Plan de cierre §F3](../plan-cierre-por-fase.md) |
| **F4 · Panel y aprobación** | Completada | **Parcial** (pendiente sustituir `mockData`, cubrir 18 operaciones API/RPC, preview R2 firmado y firma persistente) | [Plan de cierre §F4](../plan-cierre-por-fase.md) |
| **F5 · Distribución y avisos** | Completada | **Parcial con simulación** (pendiente separar simulación de entrega real, acuses Web/YouTube, ZIPs válidos con `ffprobe`, WhatsApp 06:45 y Resend 20:00) | [Plan de cierre §F5](../plan-cierre-por-fase.md) |
| **F6 · Piloto operativo 720p** | Completada (Acta 16) | **Sin certificar** (Acta 16 se conserva como histórico; faltan 7 evidencias de entrada y 16/16 casos oficiales del Plan 13) | [Plan de cierre §F6](../plan-cierre-por-fase.md) |
| **F7 · Producción 1080p** | Completada | **Bloqueada hasta cierre de F6** (solo existe prueba sintética de 3 s; falta operación real de 7 días) | [Plan de cierre §F7](../plan-cierre-por-fase.md) |
| **F8 · Post-MVP** | Fuera de alcance | **Fuera de alcance MVP** (Drive, multiprograma, colaboradores y monetización diferidos) | [Plan de cierre §F8](../plan-cierre-por-fase.md) |

---

## 3. Pruebas pendientes de acreditar

1. **Puerta de entrada al piloto 720p (7 evidencias del Roadmap 14):**
   - Flujo completo en staging.
   - Rechazo SQL de publicación sin firma.
   - Bloqueo por silencio mayor de 3 segundos.
   - Coincidencia del hash firmado y el activo entregado.
   - Reintentos sin duplicar trabajos ni publicaciones.
   - Retención por ausencia simultánea.
   - Restauración de respaldos comprobada.
2. **Certificación oficial del piloto (16 casos del Plan 13):**
   - `PIL-01` a `PIL-16` completos en staging con evidencia individual por caso (ver [Matriz de Trazabilidad F0](matriz-trazabilidad-f0.md)).
3. **Pruebas de seguridad del Plan 13:**
   - `SEC-01` a `SEC-06` (sin sesión `401`, no admin `403`, hash manipulado, webhook duplicado, acceso R2 y RLS).
4. **Estabilización operativa (F7):**
   - Siete días consecutivos de operación 1080p tras nueva acta Go/No-Go.

---

## 4. Resoluciones de Validación F0 (26/12/2026)

- **OBS-01 (Retención R2 unificada):** Se corrigió [10-manifiesto-activos.md](../phase-0/10-manifiesto-activos.md) para alinearlo con `PIL-09` y `PIL-10` del Plan 13: `maestros/` permanente, `intermedios/` eliminación automática a 90 días (conservando auditoría), `finales/` sin eliminación automática a 90 días.
- **OBS-02 (Equivalencia de estados):** Registrada en [matriz-trazabilidad-f0.md](matriz-trazabilidad-f0.md) (`ready_for_final_approval` ↔ `pending_approval`, `retained_by_absence` ↔ `held`, `approved_for_distribution` ↔ `approved`), sujeta a verificación funcional en F1/F2/F4.
- **OBS-03 (Horario límite):** Propuesto en [umbrales-operativos-y-costos.md](umbrales-operativos-y-costos.md) (pendiente de firma del propietario): `07:45` cierre ordinario, `07:45–08:00` contingencia/escalamiento, `08:00` distribución solo con firma válida o retención (`held`).
- **Perfiles administrativos en Supabase:** Actualizado a **2 perfiles administrativos activos (`admin`)**; pendiente validar permisos efectivos desde el panel y completar 8/8 personajes.
