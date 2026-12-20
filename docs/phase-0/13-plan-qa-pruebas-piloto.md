# Plan de QA y Pruebas Piloto 720p → 1080p

## Objetivo de salida

Autorizar el paso a producción solo si los candados de publicación, trazabilidad, idempotencia, retención y ausencia de administradores funcionan en un entorno de prueba aislado.

## Criterios de entrada

- Build versionado de frontend, API y worker.
- Base de datos de staging con trigger de publicación habilitado.
- Bucket R2 de prueba separado.
- Credenciales sandbox o mocks para YouTube, Resend, Meta, Gemini y ElevenLabs.
- Episodio sintético de 5 segmentos y 8 personajes.

## Casos críticos

| ID | Prueba | Procedimiento | Resultado esperado |
|---|---|---|---|
| PIL-01 | Publicar sin firma | Crear episodio QA aprobado e invocar publicación sin `approvals` | `409 PUBLISH_BLOCKED`; no hay `remote_post_id` ni side effects |
| PIL-02 | Firma con hash incorrecto | Firmar v12 usando hash de v11 | `409 APPROVAL_HASH_MISMATCH`; episodio sigue retenido |
| PIL-03 | Firma correcta | Firmar v12 con hash de v12 y QA aprobado | Se crea aprobación inmutable y estado `approved_for_distribution` |
| PIL-04 | Bypass directo SQL | Intentar insertar distribución sin aprobación por ruta de servicio | Trigger rechaza transacción |
| PIL-05 | Versión obsoleta | Aprobar v11 después de generar v12 | `409 VERSION_NOT_CURRENT`; v11 no habilita publicación |
| PIL-06 | Reintento YouTube | Enviar dos veces mismo canal y `Idempotency-Key` | Una sola publicación; mismo `remote_post_id` |
| PIL-07 | Reintento con clave distinta | Repetir mismo contenido con otra clave | API detecta conflicto o crea operación explícita, nunca duplica silenciosamente |
| PIL-08 | Fallo posterior a Web | Web publica, YouTube falla | Web queda registrado; YouTube reintentable; no se repite Web |
| PIL-09 | Retención R2 90 días | Crear intermedio con `created_at` > 90 días y ejecutar lifecycle job | Se elimina intermedio y se conserva auditoría mínima |
| PIL-10 | R2 final | Crear final y maestro con antigüedad > 90 días | No se eliminan por la regla de intermedios |
| PIL-11 | Ausencia de ambos | Ejecutar corte sin presencia ni aprobación de administradores | Producción/QA pueden continuar, episodio queda retenido, no publica |
| PIL-12 | Regreso de administrador | Registrar disponibilidad después del corte | Puede revisar y firmar la versión vigente; queda auditoría de ausencia |
| PIL-13 | Silencio > 3 s | Inyectar silencio de 4.1 s | QA bloquea con segundo exacto; firma deshabilitada |
| PIL-14 | Render corrupto | Entregar archivo inválido al ensamblador | Job falla, no sube final válido, reintento seguro |
| PIL-15 | 720p piloto | Renderizar episodio completo | 1280×720, 30 FPS constante, audio -16 LUFS objetivo, hash presente |
| PIL-16 | 1080p producción | Renderizar mismo episodio en perfil producción | 1920×1080, 30 FPS constante, zonas seguras y subtítulos correctos |

## Pruebas de seguridad

- Usuario sin sesión: `401` y ningún metadato editorial.
- Usuario no administrador: `403` para firma, selección y distribución.
- Manipulación de hash: rechazo contra hash real de R2.
- Repetición de webhook: deduplicación por `event_id`.
- Acceso a bucket: solo URLs firmadas o servicio autorizado.
- RLS: un usuario no puede leer ni mutar entidades fuera de su ámbito futuro.

## Prueba de borrado R2

1. Crear un intermedio de prueba con timestamp controlado a 91 días.
2. Ejecutar el lifecycle rule en bucket de staging.
3. Confirmar que el objeto intermedio desapareció.
4. Confirmar que el registro de auditoría y el `media_asset` mínimo permanecen.
5. Crear final y maestro con el mismo timestamp.
6. Confirmar que ambos permanecen disponibles.

## Simulación de ausencia

1. Desactivar ambos administradores en staging antes de 04:30.
2. Ejecutar corte automático.
3. Verificar que se generan guion, render y QA si los jobs son saludables.
4. Verificar estado `retained_by_absence` o equivalente.
5. Intentar publicar: debe fallar por trigger.
6. Reactivar a un administrador y firmar manualmente.
7. Confirmar que la nueva publicación queda trazada con hora, usuario y hash.

## Criterios de promoción

- PIL-01 a PIL-12 y PIL-13 obligatorios: 100% aprobados.
- Cero defectos críticos de seguridad o publicación.
- Cero duplicados en prueba de idempotencia.
- Lifecycle R2 probado con evidencia de eliminación y conservación.
- Ausencia simultánea probada en dos ejecuciones consecutivas.
- Diferencias 720p/1080p limitadas a perfil de resolución y bitrate; sin cambios de layout o reglas editoriales.
- Evidencias: logs, hashes, capturas, payloads sanitizados, estados SQL, objetos R2 y resultados de API.
