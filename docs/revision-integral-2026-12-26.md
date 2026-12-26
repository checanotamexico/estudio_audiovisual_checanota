# El Michinoticiero · revisión del 26 de diciembre de 2026

**Dictamen propuesto para el responsable del producto — NO-GO a piloto operativo y producción 1080p.** Continuar con integración y pruebas controladas. La fase 0 tiene la base documental más completa. La primera salida técnica pendiente es la 1. Hay desarrollos parciales hasta la 7. No se modificó la decisión histórica del acta.

## Base de comparación

Se tomó como criterio la salida de cada fase y los dos controles de promoción del [roadmap](phase-0/14-roadmap-implementacion-plan-ejecucion.md). Un entregable puede estar documentado, implementado, probado aisladamente o demostrado en operación. Para acreditar el cierre se exige el último nivel que pide cada fase. No se asignan porcentajes de esfuerzo sin estimaciones ni pesos acordados.

Se revisaron ambos README y el conjunto de 18 documentos de phase-0. El README raíz solo reconoce fase 0 y omite el manifiesto en su índice. El [cierre](phase-0/17-cierre-implementacion-mvp.md) declara 0–7 completas. Su plan de siete días describe actividades futuras y no contiene resultados diarios.

| Documentos | Qué se contrastó |
|---|---|
| 00, 14 y 15 | MVP de 15 minutos, guardia y respaldo, ambientes, backlog, dependencias y salidas |
| 01–03 y 11 | Navegación, componentes, estados, expediente, corrección y firma frente al panel principal |
| 04–06 | Arquitectura, contratos, trabajos, migraciones y QA frente a rutas, worker y CI |
| 07–08 | Fuentes, tono luctuoso, clasificación y cinco prompts frente al evaluador, adaptadores y guion |
| 09–10 | Ocho personajes, activos, zonas seguras, audio y perfiles frente al catálogo y render |
| 12–13 y 16–17 | Turnos, incidentes, recuperación, piloto y correspondencia entre pruebas y acta |

## Evidencia remota y reproducibilidad

- Árbol limpio al inicio. HEAD local y [main de GitHub](https://github.com/checanotamexico/estudio_audiovisual_checanota/commit/1e0de7657d2b5b96b676261e47f40dc7c96aff16) coincidían. [Vercel web](https://vercel.com/michis2/web/6C5ezCQtheNvLuxoxma5mr3VG8q4) mostró production READY para ese SHA. Esto acredita despliegue del frontend.
- GitHub Actions registró CI exitosa por push. [CI](../.github/workflows/ci.yml) instala y compila ambas apps sin ejecutar lint ni pruebas. Para este SHA no aparecieron ejecuciones programadas ni manuales en la consulta. No se extrapola al historial anterior.
- [Supabase del proyecto](https://supabase.com/dashboard/project/hxcijrfvdxfiziwfpdrl) ACTIVE_HEALTHY. Consultas de solo lectura mostraron 15 tablas públicas con RLS habilitada y trigger enforce_unsigned_publication para distribución. Conteos exactos de 8 voces, 4 personajes y 0 perfiles. Cero filas en episodes, job_runs, media_assets, qa_results, publication_signatures, distribution_jobs, cost_ledger y audit_logs. Es una instantánea. No prueba que nunca se hayan hecho ensayos. No se confirmó que Vercel apunte a esta base.
- El historial de Supabase lista solo 20261226183358, fase1_profiles_characters_audit_and_rls. Los [14 SQL locales](../supabase/migrations) incluyen dos prefijos 0002 y no contienen esa migración. Sí existen objetos remotos de fases posteriores. Conciliar esquema efectivo e historial y reconstruir una base desechable antes de aplicar cambios.

## Avance por etapa

| Fase | Evidencia disponible | Condición de cierre pendiente |
|---|---|---|
| 0 · Avanzada documentalmente | PRD, biblia, prompts, diseño, manifiesto, roles y backlog | Unificar la matriz de aceptación y acreditar accesos de guardia y respaldo en staging |
| 1 · Parcial | Next desplegado, Auth, RLS, RPC, trigger, cliente R2 y registro de jobs | Reconstrucción SQL, permisos efectivos de ambos administradores, prueba negativa de publicación y aislamiento de staging |
| 2 · Parcial | Evaluador, reglas regionales y luctuosas, corte y generadores. [Flujo vertical](../apps/worker/src/pipeline/vertical.ts) usa generador local | Ejecutar investigación real, verificación y selección con fuentes, puntajes y guion versionado. Demostrar corte automático con persistencia |
| 3 · Parcial | ElevenLabs, FFmpeg, manifiesto, hash, sondas de audio y video, R2 | Ensamblar cinco segmentos con ocho personajes durante 840–960 s. Medir audio, subtítulos, activos y sincronía. Conservar QA y objeto final. [QA](../apps/worker/src/qa/episode-qa.ts) acepta activos y sincronía como indicadores que por defecto valen true |
| 4 · Parcial | Panel navegable, rutas de detalle y costos, tres POST de aprobar, retener y firmar | [Panel raíz](../apps/web/src/App.tsx) usa mockData y cambia la firma en memoria. Integrar preview R2, corrección, jobs y firma persistente. Verificar tras recargar y desde otra sesión |
| 5 · Parcial con simulación | Empaquetado, cola SQL, claves de idempotencia y código de notificaciones | Confirmación real de Web y YouTube, paquetes válidos y comprobantes de entrega a las 06:45 y 20:00 |
| 6 · Sin certificar | Suite sintética y acta de cinco pruebas | Repetir matriz oficial en staging, restauración, ciclo R2 y simulaciones con ambos turnos |
| 7 · Perfil técnico | Prueba breve de 1920×1080 a 30 FPS | Medir episodio completo, costos, tiempos, calidad, distribución y reportes diarios después del piloto |
| 8 · Fuera del MVP | Drive, colaboradores, multiprograma y monetización diferidos | Excluir de la evaluación del MVP |

## Bloqueos prioritarios

1. **Evidencia falsa de publicación.** El [distribuidor](../apps/worker/src/distribution/dispatcher.ts) construye remote_post_id con canal, fecha y parte del hash y escribe published sin recibir respuesta de un proveedor. El [ZIP del panel](../apps/web/src/utils/packageDownload.ts) codifica texto como carga de video y la vista previa se descarga como TXT. Separar simulación y operación. Exigir acuse externo y comprobar el MP4 con ffprobe.
2. **Firma sin trazabilidad completa demostrada.** La ruta de firma comprueba sesión y usa un cliente privilegiado. La función remota sign_episode comprueba usuario existente, estado y aprobación, y compara el hash si ya existe un hash maestro. No se acreditó validación integral de administrador, versión vigente, QA y contenido en R2. Exigir pruebas de rechazo y auditoría antes de habilitar canales. No se intentó publicar ni modificar datos remotos.
3. **Automatización incompleta.** El [workflow diario](../.github/workflows/daily-worker.yml) programa dos horas, instala en la raíz sin lockfile raíz y termina en build y test. No invoca investigación ni corte. El [servidor](../apps/worker/src/index.ts) inicia registros mediante start_job. Demostrar ejecución hasta estado terminal y reintento. Separar pruebas de tareas diarias y programar alertas y reporte.
4. **Contrato incompleto.** [API](phase-0/05-documentacion-APIs.md) especifica 18 operaciones. Las tres rutas web no cubren noticias, generación, regeneración, consulta de QA, distribución y webhooks. Registrar equivalencias si parte del contrato se sustituye por RPC o lectura desde servidor.

## Pruebas reproducidas

- Web local, npm run build satisfactorio tras repetir por restricción de procesos. Next advierte sobre middleware obsoleto. npm run lint falla en ApprovalCenterView.tsx línea 55 por react-hooks/set-state-in-effect.
- Worker local, faltaban dotenv, undici, @google/genai y @aws-sdk/client-s3. En copia temporal de git archive HEAD con npm ci --ignore-scripts y npm run build compiló. No se sustituyeron las dependencias del usuario.
- npm test en copia sin credenciales operativas dio **19 de 23 aprobadas**. Fallaron elevenlabs, persistence, trigger-guard y r2 por configuración ausente. Esto deja las integraciones sin acreditar y no implica caída de esos servicios. La [suite piloto](../apps/worker/src/pilot/pilot-suite.test.ts) imprimió certificación aun sin ejecutar la rama SQL condicional. El resultado agregado no mide avance del MVP.

## Conciliación del piloto

El [plan 13](phase-0/13-plan-qa-pruebas-piloto.md) y el [acta 16](phase-0/16-acta-piloto-720p-go-nogo.md) usan identificadores incompatibles. Por ejemplo, PIL-01 exige rechazo de publicación sin firma y el acta lo asigna al flujo editorial. No se puede contar el acta como cinco de dieciséis aprobaciones.

| Casos oficiales | Evidencia y prueba que falta conservar |
|---|---|
| 01 y 04 | Existe trigger. Rechazo por API y SQL en staging con causa específica y sin efectos externos |
| 02, 03 y 05 | Probar hash equivocado, firma válida y versión obsoleta sobre dos versiones reales. Conservar estados y auditoría |
| 06–08 | Probar reintento con misma y distinta clave y fallo parcial Web/YouTube con acuses del proveedor |
| 09–10 | Verificar a 91 días eliminación solo de intermedios, auditoría y conservación de maestros y finales |
| 11–12 | El cálculo de corte no acredita dos ausencias consecutivas, retención y regreso con firma trazada |
| 13 | Hay bloqueo sintético por silencio. Conservar instante exacto y evidencia de firma deshabilitada |
| 14 | Inyectar archivo corrupto, demostrar ausencia de final válido y reintento seguro |
| 15 | La suite usa cuatro segundos de audio sintético. Falta episodio completo, 30 FPS, -16 LUFS y hash en R2 |
| 16 | La [prueba 1080p](../apps/worker/src/render/production-1080p.test.ts) usa tres segundos y excluye el fallo de duración. Comparar el mismo episodio completo, zonas seguras y subtítulos |

## Orden recomendado de recuperación

1. Equipo técnico y administradores verifican staging, migraciones, permisos, backups y restauración. Conservar reporte de restauración y comprobar rechazo sin firma antes de conectar distribución.
2. Integrar un episodio trazable desde investigación hasta R2, revisión, corrección y firma persistente. Guardar ID, versión, hash, QA, costos y tiempos. Repetir con ausencia y con reintento.
3. Validar canales de prueba y alertas con acuses reales sin publicar al público. Cumplir la puerta de entrada de 720p del roadmap antes del piloto operativo.
4. Ejecutar PIL-01 a PIL-16 con acta corregida, evidencias por caso, guardia y respaldo, límites de costo y tiempo acordados. Reservar 1080p para validación controlada hasta nuevo dictamen. Después registrar siete días de operación y revisar métricas.

**Límites.** No se verificaron directamente el contenido o lifecycle de R2, restauraciones, sesiones de administradores, Cloud Run, facturación ni entregas externas. No se alteraron esquemas, despliegues, actas ni código fuente.
