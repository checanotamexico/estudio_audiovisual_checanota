# Brand & Motion Book — El Michinoticiero

**Versión:** 1.0 · **MVP:** 720p piloto, 1080p producción · **Destino:** Node.js + FFmpeg

## 1. Propósito

Este manual define las reglas visuales y audiovisuales para que el worker ensamble cápsulas y episodios sin intervención manual. Las imágenes maestras y los `voice_id` aprobados de los ocho personajes son activos bloqueados: el sistema puede componerlos, pero no rediseñarlos.

## 2. Especificaciones de salida

| Perfil | Resolución | Relación | FPS | Códec video | Audio |
|---|---:|---:|---:|---|---|
| Piloto | 1280 × 720 | 16:9 | 30 fps constante | H.264, High, CRF 18–22 | AAC, 48 kHz, 192 kbps, estéreo |
| Producción | 1920 × 1080 | 16:9 | 30 fps constante | H.264, High, CRF 18–20 | AAC, 48 kHz, 256 kbps, estéreo |

Reglas: pixel format `yuv420p`; duración de audio y video idéntica; timebase constante; loudness objetivo -16 LUFS para salida web, true peak máximo -1 dBTP; no interpolar FPS entre segmentos. El worker debe rechazar un render con resolución o FPS incorrectos.

## 3. Zonas seguras y composición

Para 16:9, usar márgenes internos mínimos del 5% horizontal y vertical. En verticales y adaptaciones, aplicar la zona segura equivalente al 8% del ancho.

```text
┌──────────────────────────────────────────────┐
│ 5%  margen superior                           │
│     LOGO / hora / etiqueta                    │
│                                              │
│     PERSONAJE + escenario                     │
│                                              │
│  [CINTILLO: 18% inferior, máximo 2 líneas]   │
│  5% margen inferior                           │
└──────────────────────────────────────────────┘
```

### Posiciones estándar

| Elemento | Posición | Regla |
|---|---|---|
| Logo | Superior izquierda, dentro de zona segura | 6% del ancho máximo; opacidad 92% |
| Hora / etiqueta | Superior derecha | No competir con logo |
| Personaje | Centro o tercio derecho | Rostro libre de cintillos; ojos entre 35–45% de altura |
| Cintillo principal | Inferior, 18% de alto máximo | Título de 1–2 líneas, sin cubrir rostro |
| Fuente | Debajo del cintillo | URL corta o nombre de fuente, 1 línea |
| Subtítulos | Inferior, sobre caja semitransparente | 2 líneas máximo; nunca debajo del safe area |
| Marca de sección | Esquina superior o transición | Duración máxima 2 s |

## 4. Tipografía, color y gráficos

- Titulares: **Inter ExtraBold**, 42 px en 1080p, 28 px en 720p.
- Cuerpo y fuente: **Inter Medium**, 28 px en 1080p, 19 px en 720p.
- Subtítulos: Inter SemiBold, alto de línea 1.15, sombra suave y contraste AA.
- Cintillo institucional: `#15131C` al 92% de opacidad.
- Acento primario: `#6D4AFF`.
- Éxito/verificación: `#22B573`; alerta: `#E7A92B`; bloqueo: `#D84A5A`.
- El color rojo no debe usarse como dramatización de una nota luctuosa; solo para alertas funcionales.

## 5. Movimiento y audio

- Entrada de cortinilla: 12 frames; salida: 10 frames; easing suave.
- Cintillo: entra desde abajo en 8 frames, permanece mínimo 3 s y sale en 8 frames.
- Transición entre cápsulas: corte limpio o disolvencia de 8–12 frames; no usar efectos estridentes en notas serias.
- Loop de fondo: 8–12 s, seamless, sin parpadeos ni cambios de exposición.
- Música: solo en cortinillas y segmentos aprobados; nunca sobre una nota trágica sin autorización editorial.
- Voz: ducking de música a -24 dB bajo locución; conservar inteligibilidad.
- Silencio mayor a 3 s activa QA bloqueante, salvo pausa editorial declarada y marcada.

## 6. Escenarios base y loops reutilizables

Los escenarios deben existir como composiciones maestras con capas separadas: `background`, `desk_or_prop`, `character_anchor`, `lower_third_safe`, `logo_safe`, `light_fx`.

| ID | Sección / personaje | Escenario | Loop 3D reutilizable | Paleta | Tratamiento |
|---|---|---|---|---|---|
| `SET_SERIOUS_01` | Gatalina Ríos | Escritorio de noticiero sobrio con pantallas discretas | Paneles de datos respirando, 10 s | Ink, violeta, blanco | Sobrio, sin humor |
| `SET_STREET_01` | Michi Reportero | Calle urbana con profundidad y señalética neutra | Tráfico suave, 8 s | Azul, ámbar | Cercano, observador |
| `SET_POLITICS_01` | Lic. Garras | Mesa de análisis con mapas y columnas | Gráficas lentas, 12 s | Ink, cyan | Analítico |
| `SET_TRENDS_01` | Michelle Michi | Set de tendencias con pantallas coloridas | Bokeh y paneles, 8 s | Magenta, violeta | Ágil, no sensacionalista |
| `SET_LOCAL_01` | Don Ronroneo | Plaza/localidad de Querétaro estilizada | Banderines y luz ambiente, 10 s | Terracota, crema | Comunitario |
| `SET_CHECK_01` | La Checadora | Mesa de verificación con lupa y tarjetas | Tarjetas comparativas, 10 s | Verde, blanco | Didáctico |
| `SET_WEATHER_01` | Madame Miaurora | Observatorio meteorológico | Nubes lentas y mapa, 12 s | Cyan, lavanda | Útil para clima; lúdico solo en horóscopo |
| `SET_SPORTS_01` | Mimoso | Estudio deportivo con marcador | Luces y marcador, 8 s | Verde, naranja | Enérgico, factual |
| `SET_BREAK_01` | Todos | Cortinilla de transición | Logo y huellas, 2 s | Ink, violeta | No usar en noticia luctuosa como gag |

### Reglas de reutilización

- Mantener la misma escala, ancla y dirección de luz del personaje.
- No cambiar colores HEX, vestuario ni rasgos de las imágenes maestras.
- Variar solo cámara, gráficos, utilería y datos de la noticia.
- Si un loop se repite, aplicar variación de encuadre o usar una segunda variante, nunca acelerar artificialmente.
- Registrar `asset_id`, versión y hash en el expediente del episodio.

## 7. Estructura de archivos para R2

```text
maestros/
  characters/CAT-01/master.png
  characters/CAT-01/voice.json
  sets/SET_SERIOUS_01/v1/background.mp4
  motion/SET_BREAK_01/v1/transition.mov
intermedios/{episode_id}/{version_id}/
  segments/seg-01.mp4
  audio/seg-01.wav
  qa/qa-report.json
finales/{episode_id}/{version_id}/
  master-1080p.mp4
  subtitles.vtt
  thumbnail-youtube.jpg
  thumbnail-vertical.jpg
```

## 8. Plantillas de miniaturas

### YouTube

- Tamaño: 1280 × 720, JPG o PNG, máximo 2 MB.
- Composición: personaje dominante en tercio derecho; titular de 3–6 palabras en tercio izquierdo; etiqueta de sección arriba.
- Logo pequeño en esquina superior izquierda; no tapar rostro.
- Contraste alto y una sola idea visual.

### TikTok

- Tamaño: 1080 × 1920, 9:16.
- Zona segura: evitar 12% superior e inferior por controles de la plataforma.
- Personaje centrado en tercio medio; titular de 2–4 palabras; subtítulo de apoyo opcional.

### Facebook

- Tamaño base: 1200 × 630, 1.91:1.
- Usar composición horizontal con titular de 4–7 palabras, personaje a la derecha y etiqueta regional.

### Instagram

- Feed: 1080 × 1350, 4:5; Reels/Stories: 1080 × 1920, 9:16.
- Mantener titular dentro del centro seguro; logo y fuente no deben quedar bajo controles.

### Reglas de copy

- No usar clickbait que contradiga el contenido.
- No afirmar como confirmado lo que el expediente marca como versión.
- No usar imágenes o colores alarmistas para notas sensibles.
- Generar una miniatura por canal desde el mismo `thumbnail_spec`, con composición adaptada.

## 9. Especificación declarativa de composición

```json
{
  "profile":"production_1080p",
  "fps":30,
  "character":"CAT-01",
  "set":"SET_SERIOUS_01",
  "lower_third":{"x":"5%","y":"76%","w":"90%","h":"18%","max_lines":2},
  "subtitles":{"safe_bottom":"8%","max_lines":2},
  "transition":"SET_BREAK_01",
  "audio":{"sample_rate":48000,"target_lufs":-16,"true_peak_db":-1},
  "qa":{"max_silence_seconds":3,"require_constant_fps":true}
}
```

## 10. Checklist del worker

- ¿Resolución, FPS, pixel format y audio coinciden con el perfil?
- ¿El personaje usa el asset maestro y `voice_id` correctos?
- ¿El escenario y loop pertenecen a la sección?
- ¿Cintillo, fuente y subtítulos están dentro de zona segura?
- ¿Se respeta el tono de la nota y el tratamiento de notas luctuosas?
- ¿La salida tiene hash, manifiesto de assets y reporte QA?
- ¿El audio no contiene silencios mayores a 3 s ni clipping?
