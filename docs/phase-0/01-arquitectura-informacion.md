# Arquitectura de la información

## Sitemap MVP

```text
Panel
├── Resumen diario
├── Alertas y tareas pendientes
├── Línea de tiempo operativa
Noticias
├── Bandeja de propuestas
├── Evaluación y verificación
└── Selección / aprobación editorial
Personajes
├── CAT-01 a CAT-08
├── Ficha y gobernanza DOC-06
└── Imagen maestra y voice_id
Guiones
├── Escaleta de 5 segmentos
├── Guion por cápsula
└── Versiones y cambios
Producción
├── Cola de cápsulas
├── Render y composición
└── QA automático
Edición
├── Ensamblaje del episodio
├── Corrección puntual
└── Regeneración completa
Aprobación
├── Expediente editorial
├── Revisión de video
├── Firma SHA-256
└── Historial de aprobaciones
Distribución
├── Canales y adaptaciones
├── Publicación web / YouTube
└── Paquetes descargables para redes
Archivos
├── Finales
├── Intermedios
└── Maestros
Configuración
├── Proveedores
├── Calendario operativo
├── Notificaciones
└── Administradores
```

## Flujo diario principal

```mermaid
flowchart LR
  A[03:00 Investigación] --> B[Evaluación y verificación]
  B --> C{Selección humana antes de 04:30}
  C -- Sí --> D[Generar guion y escaleta]
  C -- No --> E[Avance automático con nota de retención]
  E --> D
  D --> F[Render de cápsulas 05:00]
  F --> G[QA automático]
  G -- Bloqueo --> H[Intervención / regeneración]
  H --> F
  G -- Aprobado --> I[Centro de aprobación 06:30]
  I --> J{Firma final vigente}
  J -- No --> K[Retenido, no publicar]
  J -- Sí --> L[Distribución 08:00]
```

## User flow: aprobación final

1. El administrador entra al Panel y ve el episodio con estado `Pendiente de aprobación`.
2. Abre el expediente y revisa resumen, fuentes, escaleta, video, QA y adaptaciones.
3. Si hay un bloqueo, entra a QA y elige corregir puntualmente o regenerar.
4. Si todo está conforme, revisa el hash de la versión actual.
5. Selecciona “Firmar aprobación final” y confirma la versión, el hash y el alcance de canales.
6. El sistema registra administrador, fecha, versión y hash.
7. El estado cambia a `Aprobado para publicar`; la distribución puede ejecutarse a las 08:00.

## Estados de dominio

| Objeto | Estados principales | Regla UX |
|---|---|---|
| Episodio | En producción, QA bloqueado, Pendiente de aprobación, Aprobado para publicar, Retenido, Publicado | Mostrar estado de producción y publicación por separado |
| Noticia | Propuesta, Verificada, Seleccionada, Rechazada | Nunca ocultar fuente o nivel de confiabilidad |
| Cápsula | En cola, Renderizando, QA aprobado, QA bloqueado, Regenerando | El bloqueo explica causa y siguiente acción |
| Versión | Borrador, Aprobada, Firmada, Obsoleta | La firma siempre apunta a una versión concreta |
| Canal | Preparado, API pendiente, Publicado, Error | Los paquetes descargables son una salida válida del MVP |

## Alertas prioritarias

- Crítica: episodio no listo a las 06:45; enviar WhatsApp a ambos administradores.
- Bloqueante: silencio mayor a 3 segundos, desfase labial crítico o error de render.
- Acción requerida: falta aprobación final antes de las 08:00.
- Informativa: avance automático por corte de las 04:30.
