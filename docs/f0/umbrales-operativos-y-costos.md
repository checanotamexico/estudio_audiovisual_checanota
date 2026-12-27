# F0 · Umbrales Operativos, Límites de Costo y Matriz de Decisión

- **Versión:** 1.1 (2026-12-26 — ajustado por validación F0: OBS-03)
- **Estado:** **Objetivos aprobados por Héctor en el chat del 27/12/2026, sin autorización de gasto adicional.** Su viabilidad económica y técnica requiere mediciones reales en F3, F6 y F7.
- **Principio rector:** Los límites de costo son informativos y de alerta (sin apagado automático que corrompa un episodio en curso), pero **ningún exceso de tiempo o costo autoriza omitir QA ni publicar sin firma humana**.

---

## 1. Límites Operativos y Cómo Medirlos

| Dimensión | Métrica | Límite aprobado (720p Piloto / 1080p Prod) | Fuente de medición (verificable) |
|---|---|---|---|
| **Costo por episodio** | Costo total diario (Gemini + ElevenLabs + Worker/R2/Notificaciones) | **Alerta:** > USD \$8.00 / episodio<br>**Techo diario:** USD \$12.00 / episodio (incluyendo 1 regeneración) | Tabla `cost_ledger` (agregado por `episode_id` y `provider`) + reporte Resend 20:00 |
| **Tiempo de render (cápsula)** | Duración de síntesis + ensamblaje por segmento | **720p:** ≤ 12 min / segmento<br>**1080p:** ≤ 18 min / segmento | `job_runs` (`finished_at - started_at` por etapa) |
| **Tiempo de render (episodio)** | Episodio completo (840–960 s) + QA + subida R2 | **720p:** ≤ 60 min (listo antes de `06:15`)<br>**1080p:** ≤ 75 min (listo antes de `06:30`) | `job_runs` + timestamp de transición a `ready_for_final_approval` |
| **Tiempo de recuperación (RTO)** | Reintento de job fallido / restauración de BD y medios | **Job recuperable:** ≤ 15 min (máx. 2 reintentos idempotentes)<br>**Restauración BD + R2:** ≤ 60 min | Logs de `job_runs` / Acta de restauración de respaldo |
| **Retraso tolerable** | Desviación respecto al horario operativo (`America/Mexico_City`) | **Investigación (03:00):** +15 min<br>**Corte (04:30):** +10 min<br>**Listo para revisión (06:30):** +15 min (dispara alerta `06:45`)<br>**07:45:** cierre ordinario de aprobación<br>**07:45–08:00:** ventana exclusiva de contingencia y escalamiento<br>**08:00:** distribución únicamente con firma válida; de lo contrario, retención (`held` / `retained_by_absence`) | Timestamps en `episodes`, `audit_logs` y comprobante de alerta WhatsApp `06:45` |

---

## 2. Quién Decide Ante un Exceso (Matriz de Escalamiento)

| Condición de exceso | Alerta / Detección | Quién decide | Acción obligatoria |
|---|---|---|---|
| **Costo > USD \$8.00** (alerta) o **> USD \$12.00** (techo) | `cost_ledger` + reporte Resend 20:00 | **Propietario (Héctor)** | Revisar desglose por proveedor y regeneraciones; ajustar prompts/reintentos antes de la siguiente emisión. No interrumpir episodio ya firmado. |
| **Render excede `06:30`** (no llega a `ready_for_final_approval`) | Alerta WhatsApp `06:45` a guardia y respaldo | **Administrador de guardia** (apoyo: **Técnico de guardia**) | Ejecutar Runbook §3/§4. Si es recuperable antes de `07:45`, reintentar desde último paso válido. |
| **Dos fallos consecutivos de job o caída de proveedor (Gemini/ElevenLabs)** | `job_runs` en estado `failed` / `provider_blocked` | **Guardia + Respaldo + Técnico de guardia** | Pausar job, conservar logs, no sustituir voz ni omitir fuentes. Evaluar retención (`held`). |
| **Imposibilidad de firmar antes de `07:45` / `08:00`** | Ventana de aprobación vencida | **Administrador de guardia** (notifica a **Respaldo**) | Marcar episodio como `held` y posponer/cancelar emisión del día. **Prohibido** publicar archivo parcial o sin firma. |
| **Fallo de seguridad, hash inconsistente o restauración fallida** | QA / Auditoría / Trigger SQL | **Propietario (Héctor)** + **Coordinación Técnica** | **Bloqueo inmediato (NO-GO).** Mantener distribución detenida hasta corrección y repetición de pruebas. |

---

## 3. Firmas de Acuerdo de Umbrales

- **Propietario (Héctor):** aprobación expresa por chat el 27/12/2026.
- **Administradora (Tisbe Ximena Lomelín):** __________________________ · Fecha: ____/____/2026
- **Coordinación Técnica:** __________________________ · Fecha: ____/____/2026
