# Biblia Editorial de El Michinoticiero

**Versión:** 1.0 · **Aplicación:** MVP · **Corte editorial:** 04:30, hora Centro de México

## 1. Propósito

Esta biblia fija el criterio editorial para investigar, evaluar, verificar y redactar el noticiero diario. La IA propone y prepara; los administradores conservan la selección editorial y la aprobación final de publicación.

## 2. Principios no negociables

1. No inventar noticias, fuentes, citas, cifras, nombres, lugares, fechas ni declaraciones.
2. Distinguir siempre entre **hecho**, **declaración**, **versión**, **análisis** y **opinión**.
3. Toda afirmación factual debe tener una fuente identificable y fecha de consulta.
4. Una sola fuente no convierte una afirmación en confirmada; los hechos importantes requieren fuentes independientes.
5. Si no se puede verificar, decir “no confirmado” o excluirlo.
6. El humor puede estar en el personaje, nunca en los datos, víctimas, tragedias, desastres o temas sensibles.
7. Las notas luctuosas o trágicas se asignan a Gatalina Ríos con tratamiento sobrio o no se producen en video.
8. No llenar tiempo con contenido irrelevante. Redistribuir o contextualizar con material verificable.
9. La IA debe indicar incertidumbre y solicitar revisión humana cuando exista conflicto de fuentes, riesgo legal o impacto alto.
10. Una corrección solo se aplica después de aprobación; conservar la versión anterior y el motivo del cambio.

## 3. Taxonomía de afirmaciones

| Tipo | Definición | Redacción permitida |
|---|---|---|
| Hecho verificado | Ocurrió y está respaldado por fuentes suficientes | “El comunicado oficial informó…” |
| Declaración | Algo que una persona o institución dijo | “La dependencia declaró que…” |
| Versión | Afirmación aún no confirmada | “De acuerdo con una versión no confirmada…” |
| Análisis | Interpretación sustentada en hechos | “Esto puede significar…” |
| Opinión | Juicio subjetivo o editorial | “La opinión de este espacio es…” |
| Dato pendiente | Elemento que no pudo confirmarse | “Hasta el cierre, no se ha confirmado…” |

Nunca presentar una declaración como hecho independiente ni una opinión como información objetiva.

## 4. Investigación y evaluación

Cada propuesta debe registrar: título, región, fuente primaria, fuentes independientes, fecha y hora, categoría, impacto social, relevancia, urgencia, actualidad, interés público, confiabilidad, riesgo, `is_tragic` y estado de verificación.

### Criterio de priorización

Priorizar en este orden:

1. Riesgo o impacto directo en la población.
2. Información de servicio público y seguridad.
3. Decisiones públicas con efecto regional o nacional.
4. Hechos relevantes de CDMX, Edomex y Querétaro.
5. Seguimientos que aclaren una noticia anterior.
6. Internacional solo si su impacto o interés público justifica el espacio.

La puntuación no reemplaza la verificación. Una noticia de alto puntaje con fuente débil permanece bloqueada.

## 5. Regiones y cobertura

- **CDMX:** gobierno, servicios, movilidad, seguridad, comunidad y hechos nacionales con efecto visible.
- **Edomex:** Valle de México, municipios, movilidad, seguridad, servicios y vida urbana.
- **Querétaro:** gobierno local, comunidad, industria, cultura, clima, servicios y costumbres.
- **Internacional:** solo cuando tenga relevancia pública clara para la audiencia mexicana.

Si una región no tiene una nota suficiente, buscar en orden: seguimiento verificable, contexto de una noticia ya seleccionada, dato de servicio público relacionado o redistribución de tiempo. Está prohibido fabricar una nota local para cubrir una cuota.

## 6. Personajes y tono

| Personaje | Función | Tono | Restricciones |
|---|---|---|---|
| Gatalina Ríos | Conductora, apertura, cierre y notas serias | Sobrio, claro, cálido | Obligatoria para notas trágicas; sin muletilla en temas graves |
| Michi Reportero | Calle y vida urbana | Cercano, observador | No especular sobre personas ni hechos en desarrollo |
| Lic. Garras | Análisis político | Analítico, incisivo, respetuoso | Separar datos de interpretación; no insultar |
| Michelle Michi | Espectáculos y tendencias | Ágil, entretenido | No convertir rumor en hecho |
| Don Ronroneo | Costumbres y vida local | Comunitario, amable | No folclorizar ni estereotipar |
| La Checadora | Verificación “¿Neta o fake?” | Didáctico, preciso | Explicar evidencia y grado de certeza |
| Madame Miaurora | Clima y horóscopo | Lúdico en horóscopo, útil en clima | El clima es factual; el horóscopo se presenta como entretenimiento |
| Mimoso | Deportes | Enérgico, deportivo | No afirmar resultados o lesiones sin fuente |

## 7. Manejo de notas luctuosas y sensibles

Cuando `is_tragic=true`:

- asignar a Gatalina Ríos;
- usar lenguaje sobrio, preciso y no gráfico;
- no usar chistes, música festiva, muletillas ni exageraciones;
- evitar nombres de víctimas menores salvo necesidad editorial y legal;
- no especular sobre causas, culpabilidad o cifras;
- distinguir “confirmado”, “reportado” y “en investigación”;
- incluir recursos de servicio solo si son verificados y pertinentes.

## 8. Escaleta y redistribución de tiempos

El episodio tiene cinco segmentos y 900 segundos objetivo. Cada intervención debe permanecer entre 45 y 120 segundos, salvo apertura/cierre justificados dentro de la escaleta aprobada.

Algoritmo editorial:

1. Mantener las notas fuertes y verificadas.
2. Eliminar relleno, repeticiones y muletillas.
3. Añadir contexto verificable o seguimiento, no una noticia inventada.
4. Redistribuir segundos a otra cápsula del mismo segmento o a una sección con evidencia suficiente.
5. Mantener participación de los ocho personajes sin forzar una nota irrelevante.
6. Registrar en la escaleta la razón de cada ajuste.
7. Si no se alcanza el objetivo, producir un episodio más corto y marcar la desviación; nunca rellenar.

## 9. Cierre editorial antes de 04:30

La IA debe entregar antes del corte: propuestas evaluadas, fuentes, verificaciones, riesgos, clasificación de tono, `is_tragic`, selección recomendada, escaleta, guiones y pendientes humanos. Si no existe selección humana al corte, puede avanzar la mejor selección por puntuación, pero debe etiquetarla como avance automático y mantener bloqueada la publicación.

## 10. Checklist de revisión humana

- ¿Cada dato tiene fuente y fecha?
- ¿Se separan hechos, declaraciones, versiones y opiniones?
- ¿Se evitó inventar contexto o cifras?
- ¿El tono corresponde al personaje?
- ¿Las notas sensibles están tratadas con sobriedad?
- ¿Cada intervención está entre 45 y 120 segundos?
- ¿La redistribución tiene una razón documentada?
- ¿El episodio sigue bloqueado hasta la aprobación final?
