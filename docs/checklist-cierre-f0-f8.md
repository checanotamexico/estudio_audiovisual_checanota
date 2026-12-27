# El Michinoticiero · Checklist de cierre F0–F8

**Corte de revisión** · [main eeed316](https://github.com/checanotamexico/estudio_audiovisual_checanota/commit/eeed3166976fa703ff560e554ba3f1fd560b6c9d) y cambios locales de F4 y F5. **NO-GO para piloto operativo y producción.** Presupuesto adicional autorizado de USD 0. Las pruebas externas requieren cuentas de ensayo autorizadas y cobertura sin gasto adicional. No guardar secretos en este documento.

## Cómo usar la lista

Marcar cada casilla una sola vez, al contar con evidencia. Añadir junto a ella fecha, responsable y enlace al resultado. Si algo falla, registrar causa, siguiente acción y responsable. Los códigos H identifican decisiones o pruebas humanas. Las tareas de cada fase remiten a esos códigos para evitar duplicar el seguimiento.

**Orden recomendado.** Resolver H01–H05 mientras el agente técnico recupera la CI y corrige la integración F4–F5. Después completar H06–H10 y demostrar un episodio íntegro en staging. H11–H13 corresponden a decisiones posteriores. Las responsabilidades son propuestas y mantienen la paridad de ambos administradores para firmar episodios.

## 1. Pendientes del equipo humano

### Héctor · Propietario y titular de cuentas

- [ ] **H01 · F0.** Ratificar con coordinación técnica la [matriz de requisitos](f0/matriz-trazabilidad-f0.md). Registrar versión, fecha y aprobación.
- [ ] **H02 · F0.** Aprobar o ajustar los [umbrales](f0/umbrales-operativos-y-costos.md). La propuesta contempla alerta de USD 8 y techo de USD 12 por episodio, render de 60/75 minutos, recuperación de trabajo en 15 minutos y restauración en 60 minutos. Acordar tolerancias y escalamiento. Estos valores no autorizan gasto.
- [ ] **H03 · F1.** Resolver con plataforma la capacidad de Supabase para staging. Confirmar una opción aislada sin costo y quién administra los accesos. Si no hay capacidad, mantener el bloqueo y el entorno local. No eliminar, pausar ni reutilizar proyectos activos sin autorización.
- [ ] **H04 · F1 y F3.** Habilitar acceso al bucket de prueba R2 y a los ocho maestros autorizados. Entregar referencias de entorno por el gestor de secretos y confirmar que ninguna clave pertenece a producción.
- [ ] **H05 · F2, F3 y F5.** Habilitar las cuentas de ensayo para Gemini, ElevenLabs, Web, YouTube privado, WhatsApp y Resend. Confirmar cuota disponible, remitentes, dos destinatarios de prueba y alcance autorizado antes de cualquier envío.

### Héctor y Tisbe · Guardia, respaldo y revisión editorial

- [ ] **H06 · F0.** Firmar y actualizar el [calendario](f0/disponibilidad-accesos-y-turnos.md). Identificar al técnico de guardia y confirmar diariamente titular y respaldo antes de las 20:00 CDMX.
- [ ] **H07 · F1 y F4.** Cada administrador ingresa por el formulario, comprueba permisos, cierra sesión y vuelve a entrar con su propia cuenta. Registrar ambos resultados sin datos sensibles.
- [ ] **H08 · F2.** Revisar la correspondencia entre noticias, fuentes y afirmaciones. Decidir qué material parcialmente verificado se excluye o contextualiza. Aprobar la selección, el tono y la versión del guion de ensayo.
- [ ] **H09 · F1 y F3.** Con el responsable audiovisual, aprobar las ocho correspondencias personaje–voz–maestro, escenarios y gráficos. Revisar dicción, sincronía labial, legibilidad, zonas seguras y tratamiento luctuoso del episodio completo. Adjuntar catálogo firmado y observaciones por segundo.
- [ ] **H10 · F4 y F5.** Alternar guardia y respaldo en ensayos de 06:30 a 07:45. Revisar, corregir, retener y firmar desde el panel sin consola. Confirmar WhatsApp de las 06:45 en ambos destinos, reporte de las 20:00 y apertura de entregas privadas y paquetes. Registrar horas y acuses.

### Propietario, QA y operaciones · Autorizaciones

- [ ] **H11 · Entrada F6.** Revisar las siete evidencias de entrada indicadas abajo y firmar la decisión de piloto 720p para un commit y ambiente concretos.
- [ ] **H12 · Salida F6.** Guardia y respaldo ejecutan el [runbook](phase-0/12-SOP-runbook-operacion-diaria.md) ante incidentes simulados. QA presenta los 16 casos y el propietario registra GO o NO-GO de producción. Conservar el acta histórica.
- [ ] **H13 · F7.** Revisar el informe de siete días, aprobar continuidad o reversión y asignar cobertura anual.

## 2. Pendientes del agente técnico por fase

### F0 · Alineación — documentación publicada, ratificación pendiente

- [ ] Incorporar H01–H06 y la disponibilidad de activos de H09 al inventario. Distinguir acceso concedido, comprobado y pendiente. Mantener los datos históricos separados del estado actual.
- [ ] Actualizar README, nota de estado y plan con el dictamen vigente, fechas, dependencias y enlaces. Cerrar únicamente con matriz, calendario, umbrales y disponibilidad acreditados.

### F1 · Plataforma — restauración local acreditada, aislamiento pendiente

- [ ] **Prioridad inmediata.** Recuperar la [CI de main](https://github.com/checanotamexico/estudio_audiovisual_checanota/actions/runs/52027685301). Docker informó «Data limit exceeded» en el paso PostgreSQL. Resolver acceso a la imagen sin costo o reintentar al renovarse la cuota. Adjuntar ejecución verde y artefactos de restauración.
- [ ] Tras H03–H04, comprobar Vercel, Supabase y R2 de staging con recursos independientes. Confirmar que preview rechaza referencias de producción y registrar el mapa de entornos sin credenciales.
- [ ] Reconstruir una base vacía con las migraciones acumuladas F1–F5. Conciliar historial, privilegios de tablas y funciones, políticas RLS, triggers y permisos efectivos. Documentar cada diferencia antes de promover.
- [ ] Tras H07 y H09, probar ambos perfiles activos desde el panel y completar los cuatro personajes faltantes. Verificar ocho asociaciones únicas con voz y maestro.
- [ ] Ejecutar las cinco suites separadas de integración en entorno aislado y autorizado. Adjuntar resultados de ElevenLabs, persistencia, trigger, R2 y piloto. Identificar explícitamente cualquier omisión.
- [ ] Restaurar BD y medios representativos en un destino aislado, incluyendo noticias y guiones. Comparar conteos, hashes, tiempos y trazas de trabajo, costos y auditoría. Validar recuperación frente a H02.

### F2 · Editorial — Gemini y RSS ensayados, automatización pendiente

- [ ] Persistir la estimación de duración al regenerar por selección humana. Verificar que V2 conserva desglose por segmento y personaje, motivo y exclusión de noticias descartadas.
- [ ] Aplicar al flujo diario la comprobación de disponibilidad de fuentes usada en el ensayo. Probar referencia cruzada, contradicción, origen duplicado y fuente inaccesible. Distinguir enlace disponible de corroboración editorial según H08.
- [ ] Verificar en staging las corridas programadas de 03:00 y 04:30 CDMX, selección humana y ausencia. Demostrar retención tras reintento, expediente persistente, consumo y costo contrastado con proveedor. Conservar IDs y logs.

### F3 · Audiovisual — maestro técnico conservado, activos definitivos pendientes

- [ ] Tras H04, H05 y H09, producir desde el guion vigente con locución real de las ocho voces y arte aprobado. Comparar duración estimada y hablada. Comprobar cobertura de subtítulos durante el episodio.
- [ ] Validar 840–960 s, 1280×720, 30 FPS constantes, H.264 yuv420p, AAC 48 kHz, objetivo −16 LUFS y pico ≤ −1 dBTP. Adjuntar mediciones, revisión visual y verificación labial.
- [ ] Subir y recuperar el maestro desde R2 de staging. Comparar SHA-256 con BD, panel y activo firmado. Repetir voz incorrecta, silencio y archivo corrupto. Acreditar rechazo, recuperación y costo sin publicar.

### F4 · Panel — controles locales acreditados, recorrido operativo pendiente

- [ ] Añadir confirmación adicional para regeneración completa con versión, alcance e invalidación de firma. Mostrar segundo, activos, impacto y estado en corrección puntual.
- [ ] Conectar las solicitudes de segmento y episodio con F2/F3. Demostrar solicitud → trabajo → render nuevo → QA → panel actualizado → firma nueva. Comprobar rechazo de versión anterior y firma simultánea.
- [ ] Probar reproducción completa de 15 minutos con enlace firmado de 10 minutos, renovación sin perder posición y salto al segundo de QA en R2. Contrastar costos del panel con el registro real.
- [ ] Documentar H07 y H10 con inicio interactivo, expiración de sesión, recarga, visibilidad cruzada y auditoría por administrador. Repetir las 18 operaciones contra el esquema integrado.

### F5 · Distribución — ZIP comprobados, entregas externas pendientes

- [ ] **Prioridad inmediata.** Con todas las migraciones, confirmar que la RPC y la API conservan el contrato de F1. Episodio con QA válido sin firma → HTTP 409 PUBLISH_BLOCKED, cero trabajos y cero efectos externos. Corregir cualquier regresión.
- [ ] Unificar la clave de idempotencia entre panel y worker o reutilizar la de la cola. Probar solicitudes simultáneas, misma clave y distinta clave para el mismo contenido.
- [ ] Diferenciar «no encontrado» de «conciliación no disponible». Simular entrega aceptada, respuesta perdida y consulta posterior 503. Mantener pendiente sin reenviar hasta confirmar el identificador y visibilidad privada.
- [ ] Con H05, validar Web de prueba y YouTube privado con carga efectiva, acuse externo, versión y recuperación parcial. Comprobar WhatsApp y Resend con recepción de H10, reintento, horario, costo y alerta ante fallo.
- [ ] Completar adaptaciones verticales y zonas seguras cuando correspondan. Validar ZIP descargados desde R2, trazabilidad al maestro y hash propio de cada derivado.
- [ ] Revisar los cambios locales de F4 y F5, separar el alcance pendiente, versionar sin secretos ni medios pesados y ejecutar CI acumulada. F2–F4 ya tienen documentación versionada en main. Conservar un commit candidato y un expediente integrado de extremo a extremo.

### F6 · Piloto — entrada bloqueada

**Antes de H11**, adjuntar las siete evidencias de la misma versión en staging.

- [ ] Flujo completo con episodio, revisión, render, hash y solicitudes correlacionados.
- [ ] Rechazo SQL de publicación sin firma.
- [ ] QA bloqueante por silencio superior a tres segundos.
- [ ] Hash firmado coincidente con el maestro entregado.
- [ ] Reintentos sin duplicar trabajos ni entregas.
- [ ] Retención por ausencia simultánea.
- [ ] Restauración de respaldos comprobada.

**Después de H11**, registrar individualmente los resultados del [Plan 13](phase-0/13-plan-qa-pruebas-piloto.md). Cada casilla requiere evidencia de staging.

- [ ] PIL-01 · Publicación sin firma rechazada por API.
- [ ] PIL-02 · Hash incorrecto rechazado.
- [ ] PIL-03 · Firma válida, inmutable y trazable.
- [ ] PIL-04 · Inserción SQL sin autorización rechazada.
- [ ] PIL-05 · Versión obsoleta rechazada.
- [ ] PIL-06 · Reintento YouTube con el mismo identificador.
- [ ] PIL-07 · Clave distinta sin duplicar contenido.
- [ ] PIL-08 · Recuperación de YouTube sin repetir Web.
- [ ] PIL-09 · Intermedio de 91 días eliminado con auditoría.
- [ ] PIL-10 · Maestro y final de 91 días conservados.
- [ ] PIL-11 · Ausencia simultánea en dos corridas consecutivas.
- [ ] PIL-12 · Regreso, revisión y firma con historial de ausencia.
- [ ] PIL-13 · Silencio de 4,1 segundos localizado y firma deshabilitada.
- [ ] PIL-14 · Archivo corrupto bloqueado y reintento seguro.
- [ ] PIL-15 · Episodio completo 720p validado.
- [ ] PIL-16 · Mismo episodio 1080p controlado, sin emisión pública.
- [ ] Adjuntar SEC-01 a SEC-06 de la [matriz](f0/matriz-trazabilidad-f0.md). Para H12, acreditar 16/16, cero defectos críticos y cero altos en controles de seguridad, runbook y límites de costo y tiempo cumplidos.

### F7 · Producción — condicionada a H12 favorable

- [ ] Preparar reversión probada y activar 1080p a 30 FPS solo con autorización de producción. Verificar calidad, rendimiento, almacenamiento y distribución controlada.
- [ ] Registrar siete días consecutivos según el [roadmap](phase-0/14-roadmap-implementacion-plan-ejecucion.md). Medir disponibilidad antes de 06:30, tiempos, costos, fallos, recuperación, firmas, duplicados y reporte de las 20:00. Ensayar fallos únicamente en staging.
- [ ] Presentar informe a H13 con cero publicaciones sin firma y cero duplicados. Programar seguimiento de guardias y restauración durante el año.

### F8 · Post-MVP — diferida

- [ ] Producto y agente técnico estiman por separado Drive de solo lectura, multiprograma, colaboradores y monetización. Priorizar tras el cierre del MVP.

## Evidencia y control

Usar una fila por resultado en la bitácora. Mantener el bloqueo si falla una condición de promoción. Repetir el caso y los controles afectados tras corregirlo.

| ID | Responsable | Fecha CDMX | Entorno y commit | Evidencia o incidencia | Resultado y aprobación |
|---|---|---|---|---|---|
| | | | | | |

Referencias de seguimiento · [Plan de cierre](plan-cierre-por-fase.md) · [F1](f1/README.md) · [F2](f2/README.md) · [F3](f3/README.md) · [F4](f4/README.md) · [F5 local](f5/README.md)
