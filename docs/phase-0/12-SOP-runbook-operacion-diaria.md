# SOP y Runbook de Contingencias

## 1. Roles y cobertura

El Propietario y Tisbe Ximena Lomelín tienen paridad de permisos. Cada día se designa un **administrador de guardia** y un **respaldo** antes de las 20:00 del día anterior. Si el guardia no responde, el respaldo asume la revisión; ambos reciben alertas críticas.

La ausencia no autoriza publicar: la producción puede continuar, pero el episodio queda retenido.

## 2. Operación diaria

### 20:00 — Informe y preparación

1. Revisar correo de Resend: emisión, incidencias, costo y jobs pendientes.
2. Confirmar quién es guardia y quién respaldo para la mañana.
3. Verificar que los proveedores y credenciales no estén en alerta.
4. No modificar imágenes maestras, voces ni prompts sin control de versión.

### 03:00 — Investigación automática

1. Confirmar que la corrida editorial fue creada.
2. Revisar en el panel que haya propuestas, fuentes y puntajes.
3. Si el job falla, ejecutar el runbook de proveedor correspondiente.

### 04:30 — Corte editorial

1. Registrar selección humana si el guardia está disponible.
2. Si no hay selección, verificar que el avance automático esté etiquetado `retained_by_absence`.
3. No editar manualmente el resultado sin dejar nota en auditoría.

### 05:00 — Render

1. Confirmar cápsulas en cola y progreso del worker.
2. Revisar que cada job tenga `idempotency_key`.
3. Validar que el episodio llegue a `ready_for_final_approval` antes de 06:30.

### 06:30–07:45 — Aprobación humana

1. Abrir el Centro de Aprobación.
2. Revisar video, fuentes, guion, QA y adaptaciones.
3. Resolver bloqueos o crear corrección puntual.
4. Comparar hash de la versión con el activo mostrado.
5. Firmar solo si la versión es correcta.
6. Confirmar que el estado sea `approved_for_distribution`.

### 08:00 — Distribución

1. Confirmar que existe aprobación vigente.
2. Ejecutar distribución en prioridad Web → Facebook → TikTok → YouTube → Instagram.
3. Para canales sin API, descargar paquete y entregar al administrador.
4. Revisar `remote_post_id` y ausencia de duplicados.

## 3. Alerta WhatsApp a las 06:45

1. El guardia abre el panel y registra el incidente.
2. Identifica si el episodio está en render, QA, subida a R2 o ensamblaje.
3. Si el fallo es recuperable, reintenta desde el punto válido.
4. Si requiere regeneración, usa corrección puntual cuando sea posible.
5. Si no hay tiempo para una salida segura, marca `retained` y avisa al respaldo.
6. Nunca publica un archivo parcial ni omite QA para cumplir la hora.

## 4. Fallo de Cloud Run / GitHub Actions

1. Abrir job y copiar `request_id`, etapa, intento y error.
2. Comprobar si existe output válido en R2; no crear otro job sin revisar idempotencia.
3. Ejecutar retry con la misma clave de idempotencia.
4. Si falla dos veces en la misma etapa, pausar el job y escalar al respaldo.
5. Si el contenedor falla por recursos, cambiar al perfil piloto aprobado o reducir el alcance solo mediante corrección registrada.
6. Si el render queda corrupto, eliminar la referencia fallida, conservar logs y regenerar desde el último punto válido.

## 5. Caída de ElevenLabs

1. Confirmar el error en el job y el estado del proveedor.
2. Reintentar con backoff; no cambiar `voice_id` ni usar narrador externo.
3. Si se agotan reintentos, dejar cápsula en `provider_blocked`.
4. Notificar a ambos administradores y documentar la desviación.
5. Reanudar cuando el proveedor esté disponible; no publicar un episodio sin voz aprobada.

## 6. Caída de Gemini

1. Conservar las propuestas y fuentes ya almacenadas.
2. Reintentar la llamada con la misma entrada y nueva clave de job.
3. No generar guiones improvisados fuera del expediente.
4. Si no vuelve antes del corte, marcar producción retrasada o retenida.
5. Reanudar evaluación y guion cuando el servicio se recupere.

## 7. QA bloqueado por silencio mayor a 3 segundos

1. Abrir el marcador de QA y localizar el segundo exacto.
2. Determinar si el silencio es intencional, editorial o defecto técnico.
3. Si es defecto técnico, corregir la cápsula afectada y crear nueva versión.
4. Ejecutar QA de la cápsula y luego QA del episodio.
5. Comparar nuevo hash y revisar que no haya cambiado otra cápsula.
6. Firmar únicamente la versión que pasó QA.

## 8. Ediciones extraordinarias

1. Registrar motivo, alcance, hora objetivo y fuentes.
2. Obtener aprobación previa de un administrador.
3. Generar episodio separado o versión extraordinaria, sin sobrescribir la emisión diaria.
4. Ejecutar QA completo y aprobación final.
5. Distribuir solo con hash firmado; conservar expediente independiente.

## 9. Escalamiento y cierre

Se escala al segundo administrador cuando hay dos fallos consecutivos, riesgo legal, fuente contradictoria de alto impacto, ausencia de evidencia, fallo de seguridad o imposibilidad de firmar antes de las 08:00. El incidente se cierra con causa, impacto, acciones, hashes afectados y decisión de publicación o retención.
