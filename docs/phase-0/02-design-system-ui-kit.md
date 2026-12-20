# Design System / UI Kit

## Dirección visual

Una consola editorial sobria con acentos felinos. El color se usa para estado y prioridad, no para decorar noticias sensibles. Fondos oscuros para el espacio de trabajo audiovisual; tarjetas claras para lectura editorial.

## Tokens

```css
:root {
  --ink-950:#15131C; --ink-800:#292532; --ink-600:#615B6B; --ink-200:#E9E5EF;
  --paper:#FAF9FC; --violet:#6D4AFF; --violet-dark:#5030D1;
  --mint:#22B573; --amber:#E7A92B; --red:#D84A5A; --cyan:#2AA7C8;
  --radius-sm:8px; --radius-md:14px; --radius-lg:22px;
  --shadow-1:0 4px 16px rgba(21,19,28,.10);
  --font-ui:Inter, system-ui, sans-serif; --font-display:Georgia, serif;
}
```

## Tipografía

- Inter: navegación, tablas, estados, botones y datos.
- Georgia: titulares de noticias y nombres de segmentos, máximo dos líneas.
- Escala: 12, 14, 16, 20, 24, 32 px; cuerpo 16 px con line-height 1.5.

## Componentes

| Componente | Variantes | Comportamiento |
|---|---|---|
| Botón | Primario violeta, secundario neutro, peligro rojo, ghost | Primario solo para acción principal; peligro requiere confirmación |
| Badge de estado | Verde, ámbar, rojo, azul, gris | Incluye texto, no depende solo del color |
| Card de episodio | Estado, hora límite, duración, CTA | El CTA cambia según estado; muestra bloqueo visible |
| Timeline | Hora, tarea, responsable, resultado | Permite abrir el expediente del paso |
| Tabla editorial | Fuente, puntaje, verificación, decisión | Filtrable; nunca elimina fuentes del expediente |
| Player | Video, capítulos, marcadores QA | Un marcador lleva al segundo exacto del problema |
| Modal de firma | Versión, hash, alcance, confirmación | Confirmación explícita y registro inmutable |
| Toast | Éxito, aviso, error | Se acompaña de estado persistente en la vista |

## Reglas de interacción

- Deshabilitar “Publicar” cuando no existe firma final vigente.
- La regeneración completa exige explicar el motivo y conserva la versión anterior.
- La corrección puntual debe indicar qué cápsula, personaje y segundo serán afectados.
- Los estados de carga muestran progreso y última actualización; no simular que el render terminó.
- En teclado: foco visible, orden lógico, `Esc` cierra modal y `Enter` confirma solo en el último paso.

## Accesibilidad

Contraste mínimo WCAG AA, etiquetas visibles para controles, subtítulos en el player, texto alternativo para miniaturas y no usar color como único indicador. Los avisos críticos usan icono, etiqueta y descripción.

## Voz editorial

Clara, verificable y respetuosa. Usar “Pendiente de aprobación” en lugar de “casi listo”; “QA bloqueado” en lugar de “falló” cuando exista una acción de recuperación. No usar humor en alertas trágicas, datos o mensajes de seguridad.
