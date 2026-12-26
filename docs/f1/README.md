# F1 · Acta técnica del 26 de diciembre de 2026

**Estado parcial. Distribución pendiente de autorización operativa.** En producción únicamente se activaron los dos perfiles autorizados. Sin promoción de migraciones ni del panel.

## Seguimiento de observaciones

- Se creó el proyecto Vercel checanota-staging (prj_AHbCB4Blb9J7X9wkvkKNHuIGmyIx) sin conectar datos de producción. Supabase rechazó otro proyecto gratuito al alcanzar el límite de dos. No se provisionó R2.
- [PIL-01 local](http.json) usa PostgREST en loopback sin red externa. La prueba crea un render terminado, maestro de prueba y QA aprobado. Comprueba ausencia de aprobación, firma, trabajos, identificadores remotos y auditorías del episodio antes y después. La RPC devuelve HTTP 409 con mensaje PUBLISH_BLOCKED y SQLSTATE PT409. Falta homologación en staging. El rol de servicio anónimo del contenedor es exclusivo de esta prueba sin red.
- [Concesiones propuestas](target-grants.json) tras la migración. Se retiran privilegios heredados de los roles API sobre las 15 tablas de F1 y se reasignan explícitamente. Se conserva el diferencial previo en diff.json. Requiere revisión de privilegios efectivos en Supabase antes de promover.
- El último ensayo local restauró **13 de 15 tablas con datos sintéticos**. Solo news_items y episode_scripts permanecieron vacías. Respaldo de 6,113 s y creación de base más restauración de 22,288 s. El control firmado y su trabajo se conservan intencionalmente para el ensayo. El episodio HTTP sin firma no generó trabajos. [Registro local de las aplicaciones](ci-local.txt).

## Entornos

| Origen | Supabase | R2 | Evidencia |
|---|---|---|---|
| Vercel web, prj_GbTP8n2zHMnaIW6q5Zndj4UeRGGc, producción actual | hxcijrfvdxfiziwfpdrl | Sin variables R2 en el proyecto | Bundle público de web-mauve-two-73.vercel.app y configuración Vercel |
| 27 registros de producción READY, incluido el activo | Referencia histórica por versión sin confirmar | Sin referencia histórica verificable | [Inventario](vercel.json) |
| Preview | Comparte las tres variables Supabase de producción | Sin bucket configurado | Sin despliegues preview en la consulta. La nueva compilación rechaza preview sin aislamiento |
| Configuración local raíz | Sin atribuir a un despliegue | michinoticiero-prod | Solo referencia local. Faltan credenciales de lectura R2 |

No existe evidencia de un staging provisionado. Para habilitar preview, separar URL y ambas claves de Supabase por destino y configurar R2_ENDPOINT, R2_BUCKET_NAME, R2_ACCESS_KEY_ID y R2_SECRET_ACCESS_KEY propios de staging. Verificar que los secretos pertenecen a ese entorno antes de probar. La firma necesita lectura de objetos en el servidor.

## Esquema y alcance del respaldo

Se consolidó el doble 0002 conservando grant_api_roles. Ambos repetían las mismas concesiones. De los 14 archivos quedaron 13 pasos originales. Se recuperó 20261226183358 directamente de schema_migrations, única fila del historial remoto. Se agregó 20261226193015 como cambio candidato local. **No ejecutar db push contra producción** con el historial actual. Comparar primero los objetos y conciliar el historial de los pasos ya presentes.

El respaldo lógico parcial comprende [tablas y restricciones](tables.json), [funciones](functions.sql), [catálogo](remote.json) y el SQL recuperado. No equivale a pg_dump remoto ni incluye usuarios o medios. La [comparación previa al cambio](diff.json) cubre nombres y RLS de tablas, definiciones de funciones mediante huella, políticas, triggers y concesiones de tabla a roles API. Coinciden las 15 tablas por nombre y RLS, las nueve funciones de aplicación, las políticas y los tres triggers. Quedan 43 filas de permisos exclusivas del catálogo remoto y 16 del local, además de 36 funciones de pgcrypto visibles en public localmente. Revisar privilegios por defecto y de ejecución antes de promover. No se certifica igualdad de columnas, índices, propietarios o configuración Auth.

## Permisos y pruebas

| Identidad | API aprobar, retener y firmar | SQL de firma y cola |
|---|---|---|
| Sin sesión | 401 | anon sin EXECUTE |
| Usuario ordinario o inactivo | 403 | authenticated sin EXECUTE ni INSERT de firma |
| Administrador activo | Requiere sesión verificada y perfil activo | Sin RPC directa con su JWT |
| Servidor | Lee R2 y calcula SHA-256 en streaming | service_role invoca RPC, la base comprueba perfil, versión, QA, aprobación y hash |

Se activaron dos perfiles confirmados y se probó is_admin() con cada identidad SQL. Falta inicio interactivo. El servidor de confianza da fe de la lectura R2. Una clave service_role comprometida podría omitir esa lectura. El criterio adoptado para versión es el render más reciente por created_at e id. La aprobación previa sin evidencia de versión no sirve para firmar. No se probó concurrencia de cambios en R2.

[Pruebas SQL](../../scripts/f1-negative.sql) en transacción con ROLLBACK. Se rechazaron maestro ausente, aprobación por viewer, QA ausente, firma previa a aprobación, hash y render incorrectos y distribución sin firma incluso con aprobación. Cero firmas y trabajos tras los rechazos. Control positivo con firma, auditoría y dos llamadas de cola para un solo trabajo. Se enlazaron un error y un costo sintéticos con la auditoría por request_id. La consulta remota devolvió cero filas en job_runs, cost_ledger, audit_logs y cero maestros en media_assets. Faltan pruebas HTTP con sesiones reales, PostgREST y telemetría operacional.

## Personajes

Ocho voces activas y validadas en voice_catalog, cuatro personajes en characters. Las referencias de voz son anchor_01 Gatalina Ríos, anchor_02 Madame Miaurora, reporter_01 Michi Reportero, reporter_02 Mimoso, analyst_01 Lic. Garras, comic_01 Michelle Michi, guest_01 Don Ronroneo y narrator_01 La Checadora. Falta la correspondencia aprobada con los ocho maestros. Los nombres por sí solos no acreditan esa aprobación.

## Restauración aislada

Dos instancias PostgreSQL 17 sin red, roles de prueba y auth.users mínimo. Reconstrucción desde cero, pg_dump -Fc, creación de otra base, pg_restore y comparación de filas ordenadas mediante SHA-256. Primer ciclo de respaldo y restauración en 13,855 s. Segundo ciclo en 29,591 s con las verificaciones ampliadas. Los tiempos excluyen arranque, migraciones y comparación. [Conteos y hashes](restore.json) de las 15 tablas, con cuatro personajes y ocho voces de semilla. La mayoría de tablas están vacías. [Medio local](media.json) generado con FFmpeg, una copia restaurada en 17,70 ms con hash idéntico. Falta restaurar datos y medios de operación.

Para repetir en un contenedor nuevo, ejecutar desde la raíz con Docker, Node 24 y FFmpeg:

```sh
docker run --name checa-f1-verify --network none -d -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
# Esperar a que el siguiente comando indique que acepta conexiones
docker exec checa-f1-verify pg_isready -h 127.0.0.1 -U postgres
node scripts/f1-db.mjs
node scripts/f1-media.mjs
```

El script exige un contenedor vacío. Las huellas de filas con UUID y marcas de tiempo se comparan dentro de una misma ejecución. [CI](../../.github/workflows/ci.yml) ejecuta las verificaciones locales. Las integraciones con Supabase, R2 y ElevenLabs requieren credenciales aisladas. No usar credenciales de producción.
