# Wireframes y prototipo

## Baja fidelidad: Panel

```text
┌────────────────────────────────────────────────────────────────────┐
│ EL MICHINOTICIERO     Hoy, 17 dic       [Alertas 2]   [Perfil]     │
├──────────────┬─────────────────────────────────────────────────────┤
│ Panel        │ Buenos días. 1 acción requerida antes de 08:00     │
│ Noticias     │                                                     │
│ Personajes   │ [Episodio de hoy]  Pendiente de aprobación          │
│ Guiones      │ 15:00  · 8 personajes · QA aprobado                 │
│ Producción   │ [Abrir centro de aprobación]                        │
│ Edición      │                                                     │
│ Aprobación   │ Línea de tiempo: 03:00 ✓  04:30 ✓  05:00 ✓  06:30 ✓ │
│ Distribución │                                                     │
│ Archivos     │ Bloqueos: 0     Cápsulas: 8/8     Hash: listo       │
│ Configuración│                                                     │
└──────────────┴─────────────────────────────────────────────────────┘
```

## Baja fidelidad: Centro de aprobación

```text
┌──────────────────────────────────────────────────────────────┐
│ ← Panel   Centro de aprobación     Retenido hasta firma      │
├──────────────────────┬───────────────────────────────────────┤
│ Video del episodio   │ Expediente editorial                  │
│ [ player 15:00 ]     │ Fuentes verificadas       8            │
│ [capítulos]          │ Escaleta 5 segmentos       ✓           │
│                      │ QA automático               ✓           │
│                      │ Adaptaciones Web/YT/Redes   ✓           │
│                      │ Versión v12 · SHA-256       [copiar]   │
│                      │ [Ver incidencias] [Firmar aprobación]  │
└──────────────────────┴───────────────────────────────────────┘
```

## Alta fidelidad: comportamiento previsto

- El panel usa fondo `--paper`, navegación `--ink-950` y tarjetas con borde suave.
- El Centro de aprobación fija la columna de firma a la derecha en escritorio.
- En móvil, el video aparece primero; la firma se convierte en una barra inferior persistente.
- La firma abre un modal con checkbox de confirmación y resumen de alcance.
- Después de firmar, el CTA cambia a “Ver distribución” y el estado se actualiza en toda la aplicación.

## Prototipo

Abrir `prototipo-michinoticiero.html` en un navegador. El prototipo incluye navegación entre Panel, Aprobación, QA y Distribución, además de una simulación de firma final. Está diseñado para probar la comprensión del estado y del candado de publicación; no envía datos reales.
