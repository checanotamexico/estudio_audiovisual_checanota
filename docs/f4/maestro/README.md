# F2 y F3 en el panel de F4

La emisión del 30 de diciembre de 2026 está cargada en una instalación local aislada. El perfil de revisión usa el expediente conservado y el archivo original de 15 minutos. El ensayo sintético anterior queda separado para regresiones. La ruta de medios de este perfil solo sirve la clave del maestro de F3.

## Abrir la emisión

En Windows, desde la raíz del repositorio, con Docker Desktop iniciado y la instalación local existente:

```powershell
.\scripts\f4\abrir-maestro.ps1
```

El lanzador comprueba el entorno Docker, reinicia los servicios locales si es necesario y abre Chrome con la identidad de guardia de ensayo. Cerrar la ventana finaliza esa sesión del navegador. La revisión está en http://127.0.0.1:46203/ y requiere autenticación. Las credenciales efímeras de desarrollo permanecen en dist/f4-master, que Git ignora. Las claves iniciales de API local tienen 24 horas de vigencia. El entorno no depende de credenciales de producción.

## Correspondencia de datos

- [Expediente F2](../../f2/corrida-gemini-real.json) con cuatro noticias de verificación parcial, cinco cápsulas, 20 intervenciones, 2.186 palabras y 15 afirmaciones. El costo estimado registrado de Gemini fue 0,003441 USD. No se imputó un importe de render.
- [Enlace de F3](../../f3/master-linkage.json) con referencia al episodio de F2. Los identificadores originales de F3 se conservan como procedencia. Se usa el episodio F2 como expediente canónico. La importación comprueba fecha, modelo, versión del guion, referencias y hash antes de insertar.
- [Maestro MP4 local](../../../dist/f3-master-2026-12-30/master-720p.mp4) de 1280 × 720, 30 FPS y 900,021354 segundos. Se conservan sus bytes. Se expone una pista seleccionable de subtítulos a partir del SRT original. [Informe de QA de F3](../../../dist/f3-master-2026-12-30/qa-report.json).
- El QA aprobado procede del informe de F3. La emisión no se aprobó editorialmente, no se firmó y no se envió a distribución en este entorno. No se copiaron firmas ni identificadores de entregas de F5. Persisten las limitaciones de locución y arte descritas en el [acta de F3](../../f3/README.md).

## Pruebas

[Resultado de Chrome](verificacion.json) · [Panel](panel.png) · [Guion](guion.png) · [Fuentes](fuentes.png) · [Costos](costos.png).

La verificación descarga el objeto mediante la URL firmada devuelta al reproductor, calcula SHA-256 en streaming y compara contra el manifiesto. Prueba HTTP 403 sin firma y salta a las cinco cápsulas. Se ejecutó con autenticación GoTrue, PostgreSQL y PostgREST locales. El almacenamiento de revisión es de solo lectura y valida los enlaces temporales con el SDK S3. No se cargó a Cloudflare R2 ni se desplegó a Vercel.

## Reproducir en un equipo nuevo

Se necesitan el paquete conservado en dist, Node 24, Chrome, Docker, ffprobe, npm ci en apps/web y Playwright en dist/f4-tools. Ejecutar desde la raíz en una instalación vacía. Esperar disponibilidad de PostgreSQL y de Auth antes de aplicar el esquema. No ejecutar la inicialización sobre la instalación existente.

```powershell
docker network create --internal checa-master
docker run --network checa-master --name checa-master-db -d -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec checa-master-db pg_isready -U postgres
node scripts/f4/f4-setup.cjs --master
node scripts/f4/f4-db.cjs --master
node scripts/f4/import-master.cjs --master
# En otro proceso mantener activo el proxy
node scripts/f4/f4-proxy.cjs --master
# En el proceso principal
node scripts/f4/f4-seed.cjs --master
.\scripts\f4\abrir-maestro.ps1
```

Para repetir la comprobación con los servicios activos, ejecutar `node scripts/f4/verify-master.cjs`. La importación es específica de este paquete conservado. Las rutas de datos y el reproductor del panel admiten otras emisiones seleccionadas por fecha. No se conectó un proceso de render continuo.
