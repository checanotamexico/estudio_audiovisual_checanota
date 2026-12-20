DOCUMENTO DE DISEÑO DE PRODUCTO (LÍNEA BASE APROBADA)
PRD — Estudio de producción audiovisual inteligente para El Michinoticiero
Versión 1.0 · Línea Base Consolidada y Aprobada · 17 de diciembre de 2026
Idioma: Español · Zona horaria: Centro de México (America/Mexico_City)
Consolida el alcance completo, la arquitectura técnica de costo mínimo y las 26 decisiones confirmadas por el propietario del producto y la administradora adjunta. Este documento sustituye a la versión 0.6 y constituye la línea base aprobada para implementación y pruebas operativas.
Control del documento
Campo
Descripción
Producto
Estudio de producción audiovisual impulsado por IA; inicialmente para El Michinoticiero.
Tipo
Product Requirements Document (PRD) / Documento de Diseño de Producto.
Versión y estado
1.0 — Línea base consolidada y aprobada para diseño, implementación y pruebas.
Fecha de actualización
17 de diciembre de 2026.
Titulares / Propietarios
Propietario del producto / Administrador y Tisbe Ximena Lomelín (Administradora Adjunta con paridad total de derechos y obligaciones).
Modelo operativo
Automatización integral con intervención manual, bloqueos técnicos de seguridad y aprobaciones humanas obligatorias.
1. Resumen ejecutivo
El producto es un estudio digital de producción audiovisual impulsado por IA para El Michinoticiero. Coordina investigación y evaluación editorial, generación de guiones, producción de cápsulas con los ocho personajes oficiales, ensamblaje de un noticiero diario de 15 minutos, control de calidad automático (QA) y preparación de adaptaciones para el portal web y redes sociales. La IA ejecuta tareas operativas y propone decisiones; cualquiera de los dos administradores activos conserva la aprobación de las noticias y la autorización final expresa de publicación.
El MVP prioriza el núcleo del estudio bajo una arquitectura de costo mínimo (aprovechamiento de capas gratuitas en Cloudflare R2, Google Gemini, Google Cloud Run / GitHub Actions, Resend y Meta Cloud API): administración del elenco, investigación y selección de noticias, guiones y escaleta, producción audiovisual, ensamblaje, control de calidad y distribución híbrida autorizada. La integración con Google Drive queda oficialmente diferida a una etapa post-MVP. Si ninguno de los administradores está disponible a la hora de corte, la producción continúa pero el contenido permanece bloqueado y no se publica.
2. Visión, objetivos y principios
2.1 Visión
Disponer de una herramienta práctica, económica y ampliable que reduzca el trabajo manual de producción y convierta noticias verificadas en contenidos audiovisuales y multiplataforma, manteniendo el control editorial y la identidad canónica de los personajes.
2.2 Objetivos
• Automatizar el flujo desde la investigación editorial hasta el ensamblaje audiovisual en 720p (piloto) y 1080p (producción).
• Mantener la selección de noticias, decisiones editoriales y aprobación final bajo control humano dual (Propietario y Administradora Adjunta).
• Producir un noticiero diario con duración objetivo de 15 minutos (900 segundos) estructurado en 5 segmentos con participación de los ocho personajes.
• Preservar la identidad visual (imágenes maestras aprobadas) y vocal fija (8 voice_id en ElevenLabs) de cada personaje.
• Generar adaptaciones específicas por plataforma con distribución híbrida (API directa + paquetes descargables en 1 clic).
• Proporcionar trazabilidad editorial, control de calidad, versionado con hash SHA-256 y métricas operativas y económicas.
• Preparar la arquitectura para otros programas y futuras funciones comerciales.
2.3 Principios no negociables
• No publicar sin aprobación editorial y aprobación final expresa del Propietario o de la Administradora Adjunta.
• No alterar los diseños visuales definitivos y aprobados por iniciativa de la IA.
• Cada personaje mantiene una voz fija en ElevenLabs creada por prompt (sin narrador externo); los ajustes requieren muestra y aprobación.
• No inventar noticias, fuentes ni datos; distinguir estrictamente hechos, declaraciones, versiones y opiniones.
• No rellenar secciones con contenido irrelevante; redistribuir tiempos dentro de los rangos flexibles aprobados.
• La integración con Google Drive queda fuera del MVP; cuando se habilite en fases posteriores, operará únicamente en modo de solo lectura sin modificar ni eliminar originales.
• Permitir pausa, intervención, corrección puntual y regeneración completa.
3. Usuarios y permisos
En la etapa MVP la operación recae en dos titulares con control total y paridad absoluta de permisos y obligaciones. Cualquiera de los dos administradores puede aprobar noticias, guiones, fichas de personajes (DOC-06) y autorizar la publicación final de las 08:00 AM. La arquitectura permitirá incorporar colaboradores posteriormente mediante roles diferenciados.
Rol
Titulares asignados
Permisos y obligaciones
Administrador (MVP)
Propietario del producto; Tisbe Ximena Lomelín (Administradora Adjunta)
Acceso total y paridad de facultades; seleccionan noticias, aprueban guiones y materiales, firman aprobaciones iniciales y cambios de personajes (DOC-06), configuran proveedores, autorizan excepciones y otorgan la aprobación final de publicación.
Colaborador (futuro)
Por asignar en etapa posterior
Roles y responsabilidades configurables en una fase posterior.
4. Alcance
4.1 Incluido en el MVP
• Panel principal sencillo y tablero de seguimiento en Next.js 16 desplegado en Vercel.
• Administración de los ocho personajes oficiales (CAT-01 a CAT-08), imágenes maestras en Cloudflare R2, voces fijas en ElevenLabs y gobernanza DOC-06.
• Investigación, clasificación, evaluación editorial y verificación de noticias mediante Google Gemini.
• Selección y aprobación de noticias por cualquiera de los dos administradores (con corte automático a las 04:30 AM para avanzar guiones en ausencia humana).
• Generación de guiones, escaleta flexible de 5 segmentos (15 minutos) y expedientes editoriales trazables.
• Generación de escenarios adecuados a cada noticia y reutilización de activos.
• Producción de cápsulas completas en worker desacoplado (Google Cloud Run Jobs / GitHub Actions con FFmpeg): voz (ElevenLabs Flash v2.5), animación/lip-sync, cintillos gráficos, cortinillas y edición.
• Control automático de calidad (QA) con bloqueo ante silencios > 3s, desfase crítico o fallas técnicas, y ensamblaje del noticiero de 15 minutos.
• Centro de Aprobación Final con firma de hash SHA-256; correcciones puntuales o regeneración completa.
• Distribución híbrida por prioridad (Web → Facebook → TikTok → YouTube → Instagram): API directa donde esté disponible (Web y YouTube Data API) y paquete descargable en 1 clic (video adaptado, copy, hashtags y miniatura) para redes sujetas a revisión de API empresarial.
• Almacenamiento audiovisual gestionado en Cloudflare R2 (capa gratuita 10 GB, sin costo de salida): finales indefinidos e intermedios con borrado automático a 90 días.
• Métricas operativas, económicas (cost_ledger en Supabase sin detención automática por gasto), almacenamiento y audiencia.
• Respaldos diarios, reintentos idempotentes y notificaciones automáticas vía Resend (correo) y Meta Cloud API directa (WhatsApp Business).
4.2 Preparado para etapas posteriores
• Integración con Google Drive en modo de solo lectura para inventario y respaldo externo.
• Administración de múltiples programas con identidades, elencos, secciones y calendarios independientes.
• Colaboradores y permisos diferenciados.
• Módulo comercial para anunciantes, patrocinios, campañas, menciones e ingresos.
4.3 Fuera de alcance / no autorizado
• Publicación sin aprobación final expresa de alguno de los dos administradores.
• Respuestas automáticas a comentarios o mensajes en redes sociales.
• Integración efectiva con Google Drive dentro del MVP, o modificar/eliminar originales cuando se conecte en el futuro.
• Rediseñar automáticamente personajes aprobados.
• Detener procesos automáticamente por límites de gasto (solo monitoreo y reporte).
• Desarrollar monetización dentro del MVP.
5. Requisitos funcionales
ID
Módulo
Requisito funcional
Etapa
FR-01
Panel y tablero
Panel con Noticias, Personajes, Guiones, Producción, Edición, Aprobación, Distribución, Archivos y Configuración.
MVP
FR-02
Personajes
Administrar ocho personajes oficiales, fichas, imágenes maestras en R2, voice_id de ElevenLabs y aprobaciones DOC-06.
MVP
FR-03
Identidad visual
Usar imágenes maestras aprobadas como referencia obligatoria sin alterar rasgos, colores HEX ni vestuario.
MVP
FR-04
Voces
Mantener una voz fija por personaje en ElevenLabs (Voice Design por prompt, sin narrador externo).
MVP
FR-05
Escenarios
Seleccionar y generar escenarios, fondos y utilería según la noticia; reutilizarlos cuando convenga.
MVP
FR-06
Animación
Flujo híbrido de loops base 3D reutilizables + lip-sync + composición dinámica (cintillos y gráficos) en FFmpeg.
MVP
FR-07
Noticias
Buscar y proponer noticias de México, Querétaro, CDMX, Estado de México e internacional.
MVP
FR-08
Evaluación
Evaluar con Google Gemini impacto social, relevancia, urgencia, actualidad, interés público y confiabilidad.
MVP
FR-09
Verificación
Contrastar noticias importantes con fuentes independientes; distinguir hechos, declaraciones, versiones y opiniones.
MVP
FR-10
Cobertura
Ante falta de noticias en una sección, buscar contexto/seguimiento o redistribuir tiempo; prohibido crear relleno.
MVP
FR-11
Guiones y escaleta
Generar guiones y escaleta de 5 segmentos (15 min objetivo) con tiempos flexibles (45s–120s por cápsula).
MVP
FR-12
Cápsulas
Producir cápsulas completas con voz, animación, cintillos, cortinillas y edición en worker desacoplado.
MVP
FR-13
Ensamblaje
Ensamblar noticiero de 15 minutos con los ocho personajes y Gatalina Ríos en apertura y cierre.
MVP
FR-14
Aprobación dual
Permitir aprobación individual o global por el Propietario o Tisbe Ximena Lomelín con firma de hash SHA-256.
MVP
FR-15
Versiones
Permitir corrección puntual o regeneración completa conservando historial y versiones aprobadas.
MVP
FR-16
Distribución híbrida
Prioridad: Web → Facebook → TikTok → YouTube → Instagram (API directa + paquete descargable en 1 clic).
MVP
FR-17
Bloqueo técnico
Trigger en PostgreSQL que impide técnicamente cualquier publicación sin aprobación final vigente.
MVP
FR-18
Adaptaciones
Generar títulos, descripciones, miniaturas, subtítulos, copys, hashtags y formatos por canal.
MVP
FR-19
Idempotencia
Registrar remote_post_id e idempotency_key para reintentar envíos sin duplicar publicaciones exitosas.
MVP
FR-20
Ausencia
Si ningún administrador está disponible, continuar producción y QA, pero dejar todo bloqueado sin publicar.
MVP
FR-21
Expediente editorial
Guardar fuentes, enlaces, fechas, verificaciones, evaluaciones, guiones, versiones y aprobaciones.
MVP
FR-22
Actualizaciones
Detectar información nueva y proponer correcciones; aplicar cambios solo tras aprobación.
MVP
FR-23
Audiencia
Monitorear comentarios y reacciones cuando las APIs lo permitan y proponer respuestas para aprobación.
MVP
FR-24
Identidad respuesta
Proponer respuesta institucional o mediante personaje respetando su identidad.
MVP
FR-25
Archivos
Organizar medios en R2 por prefijos (maestros/, intermedios/, finales/) y relación con episodios.
MVP
FR-26
Google Drive
Diferido a etapa post-MVP (operará solo como lectura/respaldo externo cuando se active).
Post-MVP
FR-27
Almacenamiento R2
Retención indefinida para finales/maestros y borrado automático a 90 días para intermedios.
MVP
FR-28
Indicadores
Mostrar tiempos, costos, almacenamiento, errores, reintentos y métricas de audiencia disponibles.
MVP
FR-29
Costos
Registrar consumo y costo USD por proveedor, cápsula y emisión en cost_ledger sin detener procesos.
MVP
FR-30
Respaldos
Realizar copias diarias de configuraciones, fichas, guiones y expedientes con pruebas de restauración.
MVP
FR-31
Resiliencia
Detectar fallos, reintentar desde punto válido y alertar si requiere intervención humana.
MVP
FR-32
Multiproveedor
Conectores desacoplados para LLM, voz, lip-sync, render y notificaciones.
MVP
FR-33
Automatización
Reloj operativo diario automatizado mediante GitHub Actions / Cron.
MVP
FR-34
Notificaciones
Correo vía Resend (informe 20:00 PM) y WhatsApp vía Meta Cloud API (alerta crítica 06:45 AM).
MVP
FR-35
Multi-programa
Arquitectura preparada para programas independientes en fases futuras.
Preparación
FR-36
Monetización
Estructura prevista para futura gestión de anunciantes, patrocinios e ingresos.
Futuro
6. Personajes oficiales y escaleta base (15 minutos)
Los ocho diseños visuales están aprobados y sus voces fijas están creadas en ElevenLabs mediante Voice Design por prompt (sin narrador externo). Los ocho personajes participan en cada emisión bajo una estructura aprobada de 5 segmentos (900 segundos objetivo), con rangos flexibles de 45s a 120s por intervención para redistribuir tiempo sin crear relleno.
Código
Personaje
Función / Sección
Cobertura
Segmentos
Tiempo objetivo
CAT-01
Gatalina Ríos
Conductora; apertura, cierre y notas serias/trágicas
CDMX / Nacional
1, 4, 5
240s (4:00 min)
CAT-02
Michi Reportero
Calle y vida urbana
Edomex / Valle de Méx. / Qro
2, 5
90s (1:30 min)
CAT-03
Lic. Garras
Análisis político
Edomex / Nacional
1, 3
150s (2:30 min)
CAT-04
Michelle Michi
Espectáculos y tendencias
CDMX
2
90s (1:30 min)
CAT-05
Don Ronroneo
Costumbres y vida local
Querétaro
4, 5
90s (1:30 min)
CAT-06
La Checadora
Verificación «¿Neta o fake?»
CDMX / Nacional
2, 3, 5
90s (1:30 min)
CAT-07
Madame Miaurora
Clima y horóscopo
Edomex / Valle de México
1, 4
90s (1:30 min)
CAT-08
Mimoso
Deportes
Valle de México / Nacional
2, 5
90s (1:30 min)
Reglas editoriales y audiovisuales del elenco
• Humor en los personajes, nunca en los datos ni en temas trágicos.
• Las notas trágicas o luctuosas (is_tragic = true) se asignan obligatoriamente a Gatalina Ríos (CAT-01) con tratamiento sobrio, o no se producen en video.
• Frase firma o muletilla: máximo una vez por video/personaje y prohibida en temas graves.
• Los dos administradores (Propietario y Tisbe Ximena Lomelín) firman las 4 aprobaciones iniciales de DOC-06 (visual, editorial, ética/diversidad y legal) para habilitar la producción diaria.
7. Calendario y operación intradía (Hora Centro de México)
Horario (CST)
Proceso automatizado / humano
Regla operativa
03:00 AM
Investigación y evaluación editorial (Gemini)
Busca, clasifica, verifica fuentes y calcula puntaje editorial de noticias.
04:30 AM
Corte de selección de noticias
Si no hay selección humana previa, la IA avanza guiones con las notas de mayor puntaje para no retrasar el render, manteniendo bloqueada la publicación.
05:00 AM
Síntesis de voz y ensamblaje (Worker FFmpeg)
Genera audios en ElevenLabs (Flash v2.5), aplica lip-sync/gráficos, corre QA automático y sube final a Cloudflare R2.
06:30 AM
Noticiero listo en Centro de Aprobación
El episodio pasa a estado 'pendiente_aprobacion_final' disponible en el panel web.
06:45 AM
Verificación matutina y alerta WhatsApp
Si el episodio NO está listo a esta hora, se envía alerta inmediata por WhatsApp (Meta Cloud API) a ambos administradores.
06:30 – 07:45 AM
Ventana de revisión y firma humana
Cualquiera de los dos administradores revisa el video desde R2 y firma la aprobación final (hash SHA-256).
08:00 AM
Publicación autorizada (365 días)
Ejecuta distribución híbrida únicamente si existe aprobación final expresa. Si no hay firma, el material queda retenido.
20:00 PM
Informe diario consolidado (Resend)
Envía correo electrónico a ambos administradores con estado de emisión, incidencias y gasto acumulado en USD.
8. Arquitectura tecnológica aprobada (Estrategia Costo Mínimo)
Componente
Tecnología / Proveedor
Responsabilidad y configuración MVP
Frontend y API
Next.js 16 (App Router) en Vercel
Panel administrativo, Centro de Aprobación Final, vistas dinámicas (force-dynamic) y endpoints de Cron.
Base de datos y Auth
PostgreSQL 17 y Auth en Supabase
Persistencia, RLS estricto para administradores activos y trigger SQL que bloquea publicaciones sin firma final.
Almacenamiento Medios
Cloudflare R2 (Capa gratuita 10 GB)
Prefijos maestros/, intermedios/ (regla de borrado automático a 90 días) y finales/ (indefinido). Cero costo de salida.
Worker Audiovisual
Node.js + FFmpeg (Cloud Run / GitHub Actions)
Procesamiento de video desacoplado de Vercel. Exportación en 720p durante piloto y 1080p en producción.
Inteligencia Editorial
Google Gemini (gemini-2.5-flash)
Evaluación objetiva con salida JSON estructurada, detección de notas trágicas y redacción de guiones.
Síntesis Vocal
ElevenLabs (eleven_flash_v2_5)
8 voice_id fijos generados por prompt sin narrador externo.
Distribución
Híbrida (API directa + Paquete 1 clic)
Publicación directa en Web y YouTube Data API; descarga lista con copy/hashtags/miniatura para FB, TikTok e IG.
Notificaciones
Resend + Meta Cloud API (WhatsApp)
Resend (3,000 correos/mes gratis) para reportes de 20:00 PM; Meta Cloud API directa para alertas críticas de 06:45 AM.
9. Registro consolidado de decisiones confirmadas (v1.0)
N.º
Tema
Decisión aprobada (v1.0)
1
Ediciones extraordinarias
La IA detecta sucesos de alto impacto y propone edición especial; requiere aprobación previa y aprobación final.
2
Días festivos
Operación los 365 días; en festivos la IA propone edición temática sujeta a aprobación previa y final.
3
Calendario intradía
03:00 investigación, 04:30 corte, 05:00 render, 06:30 listo, 06:45 alerta WhatsApp, 08:00 publicación, 20:00 reporte.
4
Prioridad de canales
Web → Facebook → TikTok → YouTube → Instagram.
5
Distribución híbrida
API directa en Web y YouTube; paquete descargable en 1 clic en el panel para redes con revisión de API pendiente.
6
Proveedores de IA
Google Gemini (editorial/guiones), ElevenLabs Flash v2.5 (8 voces fijas por prompt) y flujo híbrido de animación/FFmpeg.
7
Plataforma base
GitHub + Supabase + Vercel para panel web; render audiovisual desacoplado en worker contenedorizado.
8
Google Drive
Fuera del MVP; diferido a etapa post-MVP en modo de solo lectura.
9
Notificaciones
Resend (correo electrónico) y Meta Cloud API directa (WhatsApp Business) aprovechando capas gratuitas.
10
Umbrales de QA y alertas
Bloqueo automático ante silencios > 3s, desfase labial crítico o error de render. WhatsApp inmediato solo si a las 06:45 AM no está listo.
11
Escaleta de 15 minutos
5 segmentos (900s objetivo) con los 8 personajes y rangos flexibles de 45s–120s para evitar relleno.
12
Almacenamiento y retención
Cloudflare R2: videos finales e imágenes maestras indefinidos; intermedios con borrado automático a 90 días.
13
Resolución de video
720p durante desarrollo y piloto técnico; 1080p Full HD para salida a producción.
14
Gobernanza de personajes
Imágenes maestras aprobadas; ambos administradores firman las 4 aprobaciones DOC-06 (visual, editorial, ética, legal).
15
Gobernanza dual
Se incorpora a Tisbe Ximena Lomelín como Administradora Adjunta con paridad total de derechos y obligaciones.
16
Candado técnico de salida
Trigger SQL en PostgreSQL + hash SHA-256 de versión que impiden publicar sin autorización humana vigente.
10. Validación y firmas de línea base (v1.0)
Este documento constituye la línea base aprobada del producto El Michinoticiero para su operación y validación técnica.
Rol
Nombre
Firma
Fecha
Propietario del Producto / Administrador
____________________________________
________________________
17 / 12 / 2026
Administradora Adjunta
Tisbe Ximena Lomelín
________________________
17 / 12 / 2026
