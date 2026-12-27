# F0 · Disponibilidad de Staging, Proveedores, Maestros, Voces y Calendario de Turnos

**Actualización del 27/12/2026.** Héctor confirma calendario firmado, accesos individuales, capacidad disponible de Supabase, acceso a proveedores y aprobación de ocho personajes, voces y maestros. El inventario inferior corresponde al corte anterior. Falta comprobar los objetos de R2, staging y el recorrido operativo.

- **Versión:** 1.0 (2026-12-26)
- **Política de seguridad:** Este documento registra **solo referencias y estados**, nunca credenciales ni secretos.
- **Estado de comprobación:** Parcial — requiere verificación manual de accesos y carga de 8 maestros antes de iniciar F1/F3.

---

## 1. Disponibilidad de Ambiente Staging y Servicios Base

| Componente | Referencia esperada (Doc 15 / Auditoría) | Estado verificado (26/12/2026) | Acción pendiente / Responsable |
|---|---|---|---|
| **Vercel (Frontend)** | Vercel Preview / Staging separado de Prod | Producción `michis2/web` READY en `1e0de76`. No se ha verificado proyecto/entorno Staging aislado ni variables apuntando a BD staging. | Confirmar entorno Staging y mapeo de variables (Plataforma). |
| **Supabase (BD + Auth)** | Proyecto Supabase Staging separado | Proyecto `hxcijrfvdxfiziwfpdrl` ACTIVE_HEALTHY (15 tablas, RLS activo, **8 voces**, **4 personajes**, **2 perfiles administrativos activos con rol `admin`**). Falta confirmar si corresponde a Staging o Prod, crear/separar el faltante y comprobar permisos efectivos desde el panel. | Confirmar rol del proyecto, completar 8/8 personajes y verificar permisos efectivos (Plataforma BD). |
| **Cloudflare R2** | Bucket `michinoticiero-staging` (`maestros/` permanente, `intermedios/` lifecycle 90 días, `finales/` sin eliminación automática a 90 días) | **No verificado** (tests locales de R2 fallaron por falta de configuración). Política de retención unificada con Plan 13 (`PIL-09`/`PIL-10`). | Comprobar acceso, prefijos y regla lifecycle solo en `intermedios/` (Plataforma). |
| **Worker / GitHub Actions** | Cloud Run / GitHub Actions en staging | CI compila `apps/web` y `apps/worker`; workflow diario no invoca tareas desde `apps/worker`. | Verificar runner/entorno staging para worker (Plataforma). |

---

## 2. Proveedores de Prueba (Sandbox / Mocks / Cuentas de Prueba)

| Proveedor | Uso en Staging / Piloto | Estado (26/12/2026) | Responsable de comprobación |
|---|---|---|---|
| **Gemini API** | Investigación, verificación y guion (F2) | **Pendiente de comprobación** con clave de prueba | Editorial / Backend |
| **ElevenLabs** | Síntesis de 8 voces autorizadas (F3) | **Pendiente de comprobación** (test local falló por falta de API key) | Audiovisual / Worker |
| **YouTube Data API** | Canal/video privado de prueba (F5) | **Pendiente de comprobación** (OAuth de prueba) | Integraciones |
| **Web (sitio de prueba)** | Publicación en entorno Web staging (F5) | **Pendiente de comprobación** (separar de simulación) | Integraciones |
| **WhatsApp (Meta)** | Alerta 06:45 a ambos administradores (F5) | **Pendiente de comprobación** | Operaciones / Integraciones |
| **Resend** | Reporte diario 20:00 (F5) | **Pendiente de comprobación** | Operaciones / Integraciones |

---

## 3. Catálogo de Ocho Maestros y Voces Autorizadas (`10-manifiesto-activos.md`)

| ID | Rol / Segmento | Voz ElevenLabs autorizada | Maestro visual en R2 (`maestros/`) | Estado (26/12/2026) |
|---|---|---|---|---|
| `CHAR-01` | Conductor Principal (Apertura / Cierre) | Registrada en BD (8 voces) | `maestros/personajes/char-01-loop.mp4` | **Pendiente render real y carga R2** |
| `CHAR-02` | Co-conductora Nacional | Registrada en BD | `maestros/personajes/char-02-loop.mp4` | **Pendiente render real y carga R2** |
| `CHAR-03` | Analista Política y Gobierno | Registrada en BD | `maestros/personajes/char-03-loop.mp4` | **Pendiente render real y carga R2** |
| `CHAR-04` | Reportero Economía y Finanzas | Registrada en BD | `maestros/personajes/char-04-loop.mp4` | **Pendiente render real y carga R2** |
| `CHAR-05` | Especialista Regional / Local | Registrada en BD | `maestros/personajes/char-05-loop.mp4` | **Pendiente render real y carga R2** |
| `CHAR-06` | Corresponsal Internacional | Registrada en BD | `maestros/personajes/char-06-loop.mp4` | **Pendiente render real y carga R2** |
| `CHAR-07` | Ciencia, Tecnología y Cultura | Registrada en BD | `maestros/personajes/char-07-loop.mp4` | **Pendiente render real y carga R2** |
| `CHAR-08` | Deportes y Resumen Final | Registrada en BD | `maestros/personajes/char-08-loop.mp4` | **Pendiente render real y carga R2** |

> [!WARNING]
> **Brecha a escalar:** En Supabase ya existen **2 perfiles administrativos activos (`admin`)** y **8 voces**, pero solo **4 personajes** (faltan 4 para completar 8/8), queda pendiente comprobar permisos efectivos y acceso funcional desde el panel, y los **8 loops maestros** figuran como *Pendiente render real* en `10-manifiesto-activos.md`. Completar el catálogo 8/8 y verificar los accesos es requisito de salida de F1 y entrada de F3.

---

## 4. Calendario de Guardia Semanal y Confirmación Diaria (< 20:00 CDMX)

- **Administradores con paridad operativa:** **Héctor (Propietario)** y **Tisbe Ximena Lomelín**.
- **Ventana crítica de revisión y firma:** `06:30–07:45` (`America/Mexico_City`).
- **Protocolo diario obligatorio (< 20:00 CDMX):**
  1. Al recibir el reporte diario de Resend (o antes de las 20:00 mientras F5 se integra), el **guardia** y el **respaldo** confirman explícitamente su disponibilidad para la madrugada siguiente.
  2. Si el guardia no puede cubrir el turno, intercambia con el respaldo antes de las 20:00 y queda registrado.
  3. Si ambos están ausentes, el episodio queda en `retained_by_absence` (**nunca** se publica automáticamente).

### Rotación Semanal Propuesta (para firma)

| Semana | Guardia (titular 06:30–07:45) | Respaldo (escalamiento 06:45) | Confirmación diaria < 20:00 | Estado |
|---|---|---|---|---|
| **S1** (28/12/2026 – 03/01/2027) | Héctor (Propietario) | Tisbe Ximena Lomelín | Obligatoria < 20:00 CDMX | Firma confirmada por Héctor |
| **S2** (04/01/2027 – 10/01/2027) | Tisbe Ximena Lomelín | Héctor (Propietario) | Obligatoria < 20:00 CDMX | Firma confirmada por Héctor |
| **S3** (11/01/2027 – 17/01/2027) | Héctor (Propietario) | Tisbe Ximena Lomelín | Obligatoria < 20:00 CDMX | Firma confirmada por Héctor |
| **S4** (18/01/2027 – 24/01/2027) | Tisbe Ximena Lomelín | Héctor (Propietario) | Obligatoria < 20:00 CDMX | Firma confirmada por Héctor |

### Firmas de Aceptación de Turnos y Accesos

- **Héctor (Propietario):** __________________________ · Fecha: ____/____/2026
- **Tisbe Ximena Lomelín (Administradora):** __________________________ · Fecha: ____/____/2026
- **Coordinación Técnica / Plataforma:** __________________________ · Fecha: ____/____/2026
