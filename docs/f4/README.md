# F4 · Operación desde el panel

**Actualización:** [Revisión con el expediente de F2 y el maestro de F3](maestro/README.md). El acta que sigue conserva las pruebas de regresión con medios sintéticos.

**Resultado local favorable. Cierre de guardia pendiente.** La ruta / carga Panel.tsx y consulta /api/v1 con la sesión de Supabase. La interfaz de demostración permanece fuera de la ruta operativa. Los ensayos usaron dos identidades de GoTrue local, PostgREST, PostgreSQL 17 y datos sintéticos. No se desplegó ni se publicó contenido externo.

## Recorrido de guardia y respaldo

[Guardia](guardia-firma.png) y [respaldo](respaldo-firma.png) entraron en contextos independientes de Chrome. El arnés inició sesión con contraseña y colocó las cookies de Supabase en cada contexto. No se validó el formulario de acceso. En cada recorrido se seleccionó la fecha de ensayo, se aprobó el episodio, se confirmó la firma web y se recargó la página. Las dos sesiones leyeron el mismo hash y estado firmado. Tras retener con motivo, la otra sesión actualizó el expediente y constató la retirada de la firma. [Resultados cruzados](sesiones.json).

Las fechas de las emisiones son de prueba. No se cronometró una guardia real entre 06:30 y 07:45 ni se utilizaron las cuentas de producción. Los recorridos fueron automatizados. La corrección y la regeneración se ejercitaron por API.

[Dos envíos simultáneos](acciones.json) devolvieron 201 y 409 ALREADY_SIGNED. La lectura posterior de ambas sesiones devolvió la misma firma. El bloqueo de fila en episodes serializa decisiones y la restricción única de publication_signatures impide dos firmas vigentes.

## Mapa de las 18 operaciones

Base /api/v1. E identifica un episodio, N una noticia, J una solicitud. Las lecturas devuelven el estado persistido. Las solicitudes de trabajo se consultan en panel_requests. Los comandos con 202 acreditan la entrada en cola. El procesamiento de trabajos externos sigue sujeto a la integración F2/F3.

| N.º | Método y ruta | Comprobación |
|---|---|---|
| 1 | GET episodes?date= | Fecha elegida por ambas sesiones, zona America/Mexico_City |
| 2 | GET episodes/E | panel_snapshot con versión, guion, fuentes, video, QA, costos y auditoría |
| 3 | POST episodes/E/select-news | editorial_selections y modo human en episodes |
| 4 | POST episodes/E/generate | Solicitud tras selección, intento 2 comprobado |
| 5 | POST episodes/E/assemble | En cola tras QA de cápsula informado por webhook |
| 6 | GET news?status=approved | Verificación del identificador aprobado |
| 7 | POST news/N/verify | Estado verified y fuente independiente persistidos |
| 8 | POST news/N/approve | Estado approved requerido para selección |
| 9 | GET episodes/E/jobs | Consulta de estado, intentos y resultado |
| 10 | POST jobs/J/retry | Solicitud fallida devuelta a la cola |
| 11 | POST episodes/E/regenerate | Alcance segment y full, motivo, historial, nueva revisión y firma invalidada |
| 12 | GET episodes/E/qa | QA del último render de la revisión vigente |
| 13 | POST episodes/E/approvals/final | Firma posterior a aprobación e inspección SHA-256 del cuerpo descargado |
| 14 | POST episodes/E/distribution/prepare | Alta de solicitud prepare comprobada por GET jobs |
| 15 | POST episodes/E/distribution/publish | 409 sin firma y reintento firmado con un único trabajo |
| 16 | GET episodes/E/distribution | Cola web sin identificador externo |
| 17 | POST webhooks/worker | Fallo, QA de cápsula y finalización con HMAC |
| 18 | POST webhooks/providers/test | 401 con firma inválida, dos 200 con la válida y un registro |

Evidencia por grupo en [editorial](editorial.json), [revisiones](revision.json), [distribución](distribucion.json) y [proveedor](proveedor.json). El 401 inicial de proveedor en editorial.json corresponde a la prueba sin secreto configurado. El reensayo con el secreto registrado se documenta en proveedor.json.

El panel añade POST episodes/E/approve, hold y release. Las mutaciones llevan version_id. Las de cola requieren Idempotency-Key. Las devoluciones internas requieren event_id, episode_id, version_id y cabeceras X-Timestamp en segundos y X-Signature en hexadecimal HMAC-SHA256 sobre el timestamp, un punto y el cuerpo original. Secretos exclusivos de servidor F4_WORKER_SECRET y F4_PROVIDER_<PROVEEDOR>_SECRET. El contrato genérico de proveedores necesita adaptación a cada proveedor real. La distribución desde el panel se limita a la cola web inmediata. La programación futura se rechaza explícitamente.

## Versiones y auditoría

| Revisión | Evidencia | Decisión |
|---|---|---|
| V1 | Maestro 04365c39…ed2382, QA válido y firma | Retención elimina la firma vigente y conserva referencia en historial |
| V2 | Corrección puntual, maestro 386f69df…086a38 de prueba | QA fallido, aprobación bloqueada |
| V3 | Regeneración completa registrada | Sin maestro ni QA heredado, sin firma |

[Comparación completa](versiones.json) · [Auditoría por actor y solicitud](auditoria.json) · [Historial de versiones](respaldo-historial.png) · [Salto al segundo afectado](qa-bloqueado.png).

El segundo maestro y su resultado QA se inyectaron como fixtures. La reproducción utilizó un servidor de objetos local con archivos de seis segundos y enlaces generados por el SDK S3. No se acreditó validación criptográfica de esos enlaces en Cloudflare. Los costos se leyeron de cost_ledger con un importe de ensayo. La prueba de QA reprodujo un fallo registrado de silencio, sin certificar la medición del motor de F3.

## Dependencias para operar

Aplicar la migración de panel solo en una base de ensayo con F1 y el esquema editorial F2 conciliados. F2/F3 deberán consumir las solicitudes pendientes, conservar el identificador de panel_requests.id como job_runs.request_id, producir el nuevo render y registrar su QA. La prueba render-version.sql valida el vínculo y rechaza renders de otra revisión. El pedido de corrección conserva segmento y motivo. Una petición en cola no demuestra que se haya producido una nueva cápsula. Faltan la generación real de materiales, la prueba de R2, sesiones operativas, costos de proveedor y recorrido humano en la ventana requerida.

## Repetición aislada

Los scripts en scripts/f4 se ejecutan desde la raíz usando copias en dist, que está excluido de Git. Requieren Docker con contenedores nuevos, FFmpeg, Chrome, Node 24 y dependencias instaladas del panel. No usar URLs ni credenciales de producción. Los valores efímeros se generan en dist.

```powershell
New-Item -ItemType Directory -Force dist
Copy-Item scripts/f4/*.cjs dist
npm install --prefix dist/f4-tools playwright
docker network create --internal checa-f4
docker run --network checa-f4 --name checa-f4-db -d -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
# Esperar a que pg_isready indique disponibilidad
docker exec checa-f4-db pg_isready -U postgres
node dist/f4-setup.cjs
# Esperar al arranque de GoTrue
node dist/f4-db.cjs
ffmpeg -f lavfi -i testsrc2=size=640x360:duration=6 -c:v libx264 -pix_fmt yuv420p dist/f4video.mp4
ffmpeg -f lavfi -i smptebars=size=640x360:duration=6 -c:v libx264 -pix_fmt yuv420p dist/f4v2.mp4
# En procesos locales separados, mantener f4-proxy.cjs y f4-next.cjs activos
node dist/f4-seed.cjs
node dist/f4-flow.cjs
node dist/f4-browser.cjs guardia
node dist/f4-extra.cjs
node dist/f4-distribute.cjs
node dist/f4-revisions.cjs
node dist/f4-browser.cjs respaldo
node scripts/f4-browser.cjs
node dist/f4-qa.cjs
Get-Content scripts/f4/render-version.sql -Raw | docker exec -i checa-f4-db psql -U postgres -v ON_ERROR_STOP=1
# Para el reensayo de proveedor, compilar y mantener f4-build.cjs sin argumentos en otro proceso
node dist/f4-build.cjs build
node dist/f4-provider.cjs
```

El proxy usa exclusivamente la interfaz local y conecta con la red interna mediante docker exec. El arnés requiere una base vacía y no repite el alta de actores. En los reensayos cambian fechas, identificadores y huellas. Las pruebas escriben nuevos resultados en docs/f4.
