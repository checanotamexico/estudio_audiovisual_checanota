# El Michinoticiero · Plan de cierre por fase

**Estado inicial al 26/12/2026 · main 1e0de76 · Propuesta para aprobación**

Mantener suspendida la promoción a piloto operativo y producción 1080p. El primer hito es reconstruir staging, demostrar el bloqueo de publicación y restaurar un respaldo. El segundo es completar un episodio de 15 minutos desde la investigación hasta la distribución de prueba. La promoción depende de los resultados registrados.

## Calendario propuesto

Las semanas cuentan desde el inicio acordado. Son estimaciones de planificación para un equipo con trabajo simultáneo de plataforma, panel y audiovisual, acceso a servicios de prueba y disponibilidad de ambos administradores. Reestimar al cerrar F1. Si una prueba falla, la fecha de calendario no autoriza el avance.

| Fase | Ventana | Depende de | Responsable propuesto | Resultado para aceptar |
|---|---|---|---|---|
| 0. Alineación | S1 | Auditoría | Propietario y coordinación técnica | Alcance, turnos y criterios ratificados |
| 1. Plataforma | S1–2 | F0 | Plataforma y base de datos | Staging reproducible, protegido y restaurable |
| 2. Editorial | S3–4 | F1 | Editorial y backend | Expediente editorial persistente |
| 3. Audiovisual | S4–6 | F2 para cierre | Audiovisual y worker | Episodio 720p completo con QA y hash |
| 4. Panel | S3–6 | F1 para inicio, F2–3 para cierre | Frontend y backend | Revisión, corrección y firma desde el panel |
| 5. Distribución | S6–7 | F3–4 | Integraciones y operaciones | Entregas verificables y reintentos seguros |
| 6. Piloto | S8–9 | F1–5 y autorización de piloto | QA, guardia y respaldo | Acta sustentada en los 16 casos |
| 7. Estabilización | S10–11 | Autorización de F6 | Operaciones y propietario | Emisiones 1080p y primera semana evaluada |
| 8. Post-MVP | Sin fecha | Cierre del MVP | Producto | Backlog independiente |

## Ejecución y aceptación

Las casillas representan trabajo pendiente de ejecutar o acreditar. El responsable de cada fila reúne las evidencias. QA verifica los resultados y registra los defectos. Se propone que el propietario ratifique el cierre de producto y las promociones. Héctor y Tisbe conservan paridad para aprobar episodios individualmente.

### F0 · Reconciliar alcance y documentación

- [ ] Crear una matriz requisito → fase → prueba → evidencia → responsable. Usar los identificadores del plan 13 y registrar por separado las cinco pruebas históricas del acta 16. *(Redactada en [matriz-trazabilidad-f0.md](f0/matriz-trazabilidad-f0.md); pendiente aprobación del propietario.)*
- [x] Conciliar README, roadmap y cierre 17 mediante una nota de estado versionada. Conservar el acta histórica y señalar las pruebas pendientes. *(Completado en [nota-estado-versionada-2026-12-26.md](f0/nota-estado-versionada-2026-12-26.md), `README.md`, `14-roadmap` y `17-cierre`; `16-acta` conservada intacta.)*
- [ ] Confirmar disponibilidad de staging, proveedores de prueba, ocho maestros y voces autorizadas. Asignar guardia semanal y confirmar guardia y respaldo diariamente antes de las 20:00. *(Inventario y calendario propuestos en [disponibilidad-accesos-y-turnos.md](f0/disponibilidad-accesos-y-turnos.md); escalado por accesos staging/proveedores sin comprobar, 8 maestros pendientes y firmas.)*
- [ ] Acordar y registrar límites de costo por episodio, tiempo de render, recuperación y retraso tolerable. Fijar cómo medirlos y quién decide ante un exceso. *(Propuesta registrada en [umbrales-operativos-y-costos.md](f0/umbrales-operativos-y-costos.md); pendiente firma del propietario.)*

**Cierre:** matriz aprobada, accesos comprobados, calendario de turnos y umbrales firmados. Escalar cualquier requisito crítico sin dueño o criterio medible.

### F1 · Hacer reproducible la plataforma

- [ ] Identificar qué proyecto Supabase y bucket R2 usa cada despliegue de Vercel. Separar staging y producción, documentando solo referencias sin secretos.
- [ ] Respaldar el esquema y conciliar los 14 SQL, el doble prefijo 0002 y la migración remota ausente del repositorio. Reconstruir una base vacía, comparar tablas, funciones, permisos, políticas y triggers. Evitar reaplicar SQL a producción sin comparación.
- [ ] Habilitar y verificar los dos perfiles administrativos. Completar la correspondencia de ocho personajes con ocho voces y maestros aprobados.
- [ ] Aplicar autorización en servidor y base de datos. Exigir QA válido, versión vigente y hash del maestro comprobado contra R2. Rechazar firma sin maestro, sin aprobación o con hash distinto. Probar rechazo sin sesión, con usuario ordinario y ante distribución sin firma por API y SQL.
- [ ] Corregir dependencias locales, lint y CI. Ejecutar instalación limpia por aplicación, compilación, lint y pruebas. Separar pruebas unitarias de integración y hacer visible toda omisión por falta de configuración.
- [ ] Probar restauración de base y medios en entorno aislado. Comparar conteos y hashes. Confirmar trazas por solicitud, registro de errores, costos y auditoría.

**Cierre:** adjuntar comparación de esquema, matriz de permisos, ejecución de CI, rechazos sin efectos externos y acta de restauración con tiempos. El trigger instalado por sí solo no acredita el bloqueo.

### F2 · Ejecutar el ciclo editorial

- [ ] Corregir el workflow para instalar desde apps/worker e invocar tareas distintas de investigación y corte en horario America/Mexico_City. Registrar inicio, resultado, costo y error. Repetir una tarea sin duplicar el episodio.
- [ ] A las 03:00 obtener propuestas con fuentes identificables. Integrar Gemini, verificar fuentes, clasificar región, asignar puntaje y aplicar tratamiento luctuoso. Rechazar referencias inexistentes y salidas inválidas.
- [ ] Persistir selección, cinco segmentos, guion versionado, personaje, tono y duración. Conservar vínculo entre cada afirmación y sus fuentes.
- [ ] A las 04:30 ensayar selección humana y ausencia. En ausencia conservar la retención durante producción y QA, sin publicación automática.

**Cierre:** abrir desde una sesión nueva los expedientes de ambas corridas, reconstruir sus decisiones y verificar la retención tras un reintento. Adjuntar IDs, fuentes, tiempos y versiones.

### F3 · Producir y medir el episodio 720p

- [ ] Integrar audio de ElevenLabs, ocho personajes, cinco segmentos, escenarios, loops, cintillos y subtítulos. Validar correspondencia de voz y personaje antes de ensamblar.
- [ ] Renderizar 840–960 segundos a 1280×720, 30 FPS constantes, H.264 yuv420p, AAC 48 kHz. Medir objetivo de −16 LUFS y pico verdadero máximo de −1 dBTP. Comprobar zonas seguras y sincronía audiovisual.
- [ ] Sustituir indicadores de activos y sincronía válidos por defecto por verificaciones registradas. Inyectar silencio de 4,1 segundos, archivo corrupto y voz incorrecta. Bloquear firma y final válido ante cada fallo.
- [ ] Probar recuperación desde el último paso válido. Subir a los prefijos maestros/, intermedios/ y finales/ según corresponda. Verificar SHA-256 del objeto final y enlazar versión, QA, costos y trabajo.

**Cierre:** entregar un maestro reproducible, reporte ffprobe, mediciones de audio, revisión visual, hash verificado y trazas de fallos y recuperación. Los clips sintéticos breves quedan como pruebas unitarias.

### F4 · Operar íntegramente desde el panel

- [ ] Sustituir mockData en la ruta operativa. Mapear las 18 operaciones del contrato API a rutas, RPC o servicios equivalentes y probar la persistencia de cada acción.
- [ ] Mostrar episodio del día, avance, fuentes, guion, preview con URL firmada, QA con segundo afectado, historial, hash y costos reales.
- [ ] Ejecutar corrección puntual y regeneración completa, registrar motivo y generar versión nueva. Invalidar la firma anterior y exigir QA actualizado.
- [ ] Probar aprobar, firmar y retener con ambas cuentas por separado. Validar que el estado persista tras recarga y sea idéntico desde otra sesión. Comprobar que dos acciones simultáneas no dupliquen la firma.

**Cierre:** guardia y respaldo completan el recorrido entre 06:30 y 07:45 sin consola ni intervención técnica. Adjuntar grabación o capturas sanitizadas, registros de auditoría y comparación de versiones.

### F5 · Comprobar entregas y avisos

- [ ] Separar simulaciones de entregas operativas. Registrar published únicamente tras acuse verificable del proveedor. Usar Web de prueba y YouTube privado con autorización de prueba.
- [ ] Repetir solicitudes con la misma clave y otra distinta. Simular éxito Web y fallo YouTube. Recuperar solo el canal pendiente y conciliar el identificador externo antes de reintentar.
- [ ] Descargar y abrir los ZIP de Facebook, TikTok e Instagram. Verificar MP4 con ffprobe, subtítulos, miniatura, texto y etiquetas contra la versión firmada.
- [ ] Programar y comprobar WhatsApp a las 06:45 para ambos administradores y reporte Resend a las 20:00. Verificar hora, recepción, costos y recuperación ante fallo.

**Cierre:** expediente por canal con versión, hash, estado, acuse, identificador real cuando corresponda y registro de reintentos. Cero publicaciones sin firma o duplicadas. Adjuntar comprobantes de alertas y reporte.

### Autorización de entrada al piloto 720p

Antes de F6, QA reúne en una misma versión candidata las siete evidencias del roadmap. Registrar cada una como aprobada, fallida o pendiente.

- [ ] Flujo completo en staging.
- [ ] Rechazo SQL de publicación sin firma.
- [ ] Bloqueo por silencio mayor de tres segundos.
- [ ] Coincidencia del hash firmado y el activo entregado.
- [ ] Reintentos sin duplicar trabajos ni publicaciones.
- [ ] Retención por ausencia simultánea.
- [ ] Restauración de respaldos comprobada.

### F6 · Certificar el piloto con la numeración oficial

Ejecutar episodio sintético y episodios controlados. Registrar un resultado individual por ID del [plan 13](phase-0/13-plan-qa-pruebas-piloto.md), incluso cuando compartan una corrida.

| Caso | Criterio verificable | Evidencia mínima |
|---|---|---|
| PIL-01 | Sin firma, publicación rechazada con 409 | Respuesta y cero efectos externos |
| PIL-02 | Hash incorrecto rechazado con 409 | Hash esperado, recibido y estado retenido |
| PIL-03 | Firma válida e inmutable | Aprobación, versión y estado habilitado |
| PIL-04 | Trigger rechaza distribución directa sin aprobación | Error SQL y transacción revertida |
| PIL-05 | Versión anterior rechazada con 409 | Historial de dos versiones |
| PIL-06 | Reintento YouTube conserva una publicación | Mismo identificador remoto |
| PIL-07 | Otra clave no duplica contenido | Conflicto u operación explícita auditada |
| PIL-08 | Fallo parcial reintenta solo YouTube | Acuses separados de ambos canales |
| PIL-09 | Intermedio de 91 días eliminado | Inventario antes y después, auditoría conservada |
| PIL-10 | Maestro y final de 91 días conservados | Objetos recuperables y hashes iguales |
| PIL-11 | Dos ausencias consecutivas mantienen retención | Dos corridas y cero entregas |
| PIL-12 | El administrador regresa y firma la versión vigente | Historial de ausencia y firma |
| PIL-13 | Silencio de 4,1 s bloquea QA y firma | Segundo exacto y estado del panel |
| PIL-14 | Archivo corrupto no genera final válido | Fallo y reintento seguro |
| PIL-15 | Episodio completo 720p cumple F3 | Maestro, QA y hash |
| PIL-16 | Mismo episodio a 1080p en entorno controlado | Comparación de FPS, audio, subtítulos y zonas seguras |

**Cierre y autorización de 1080p:** 16/16 aprobados, cero defectos críticos abiertos y cero altos en controles de seguridad. Ambos turnos ejecutan el runbook con incidentes simulados. Costos y tiempos dentro de límites. Adjuntar acta nueva con decisión, responsables y enlaces. PIL-16 se realiza sin emisión pública.

### F7 · Estabilizar la operación diaria

- [ ] Activar el perfil 1920×1080 a 30 FPS tras autorización. Conservar una versión recuperable del despliegue y del perfil 720p.
- [ ] Registrar siete días consecutivos de operación. Revisar cada día disponibilidad antes de 06:30, duración de render, errores y recuperación, QA, firma, duplicados, almacenamiento, costo por proveedor y reporte de las 20:00.
- [ ] Seguir el plan semanal del roadmap. Día 1, expediente completo. Día 2, reintento de proveedor. Día 3, QA y corrección. Día 4, ausencia. Día 5, distribución. Día 6, R2 y restauración. Día 7, revisión de métricas. Mantener las inyecciones de fallos en staging.
- [ ] Definir calendario continuo de guardias, revisión periódica de restauración y seguimiento de incidentes durante todo el año.

**Cierre:** informe de siete días con resultados frente a límites, incidencias resueltas, cero duplicados y cero publicaciones sin firma. El propietario registra continuidad o reversión. La semana inicial establece la línea base para seguimiento anual.

### F8 · Separar el alcance posterior

- [ ] Registrar Drive de solo lectura, multiprograma, colaboradores y monetización en un backlog aparte. Definir valor, dependencias y estimación antes de priorizar. No condicionan el cierre del MVP.

## Control de decisiones

**Ante un fallo crítico:** detener la promoción y retener la distribución afectada. Conservar registros, asignar responsable, corregir y repetir el caso y sus dependencias. Si afecta la integridad de la firma, la auditoría o la restauración, mantener bloqueada la salida hasta nueva autorización. Cambiar resolución no resuelve esos fallos.

**Registro reutilizable por fase o prueba**

| Campo | Completar en cada ejecución |
|---|---|
| Identificación | Fase, requisito o PIL, fecha y hora CDMX, ambiente, commit y despliegue |
| Trazabilidad | Episodio, versión, hash, ID de trabajo y canal cuando aplique |
| Evaluación | Resultado esperado, observado y estado aprobado, fallido o pendiente |
| Respaldo | Enlaces a logs, capturas, acuses, consultas y reportes sin credenciales |
| Decisión | Defecto, gravedad, responsable, fecha de corrección, repetición, verificador y autorización |

## Referencias

[Auditoría de partida](revision-integral-2026-12-26.md) · [Roadmap](phase-0/14-roadmap-implementacion-plan-ejecucion.md) · [Gobierno](phase-0/15-gobierno-backlog-criterios-fase0.md) · [Runbook](phase-0/12-SOP-runbook-operacion-diaria.md) · [Acta histórica](phase-0/16-acta-piloto-720p-go-nogo.md) · [Cierre declarado](phase-0/17-cierre-implementacion-mvp.md)
