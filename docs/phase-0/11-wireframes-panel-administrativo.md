# Wireframes del Panel Administrativo

## Ventana crítica 06:30–07:45

### 1. Tablero de control

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ EL MICHINOTICIERO   Mié 17 dic, 06:32     [WhatsApp] [Administrador]     │
├──────────────┬───────────────────────────────────────────────────────────┤
│ Panel        │ EPISODIO DE HOY                         15:00 · v12       │
│ Noticias     │ [PENDIENTE DE APROBACIÓN]     Límite 08:00               │
│ Personajes   │ [Abrir Centro de Aprobación]                             │
│ Guiones      │                                                           │
│ Producción   │ QA       8/8 cápsulas  ✓                                  │
│ Edición      │ Firma    0/1 aprobaciones                                │
│ Aprobación   │ Distribución  Bloqueada                                  │
│ Distribución │                                                           │
│ Archivos     │ 06:30 listo ✓   06:45 alerta si no listo   08:00 publicar │
│ Costos       │                                                           │
└──────────────┴───────────────────────────────────────────────────────────┘
```

### 2. Centro de Aprobación Final

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ ← Panel  Centro de Aprobación                 RETENIDO HASTA FIRMA       │
├──────────────────────────────┬───────────────────────────────────────────┤
│ [▶ VIDEO R2 15:00]            │ Expediente editorial                      │
│ [0:00 ━━━━━━━ 15:00]          │ Fuentes verificadas                 8 ✓   │
│ Capítulos: apertura, política │ Guion / escaleta                    v12   │
│ calle, local, cierre          │ QA automático                       PASÓ  │
│ [Descargar preview]           │ SHA-256 9f2a…c81d        [Copiar hash]   │
│                               │ Versión aprobable: v12                  │
│ [Ver QA] [Ver versiones]      │ [Corregir] [Regenerar] [Firmar final]    │
└──────────────────────────────┴───────────────────────────────────────────┘
```

### 3. Modal de firma

Debe mostrar versión, hash completo, fecha, administrador activo, canales alcanzados y una confirmación explícita. El botón queda deshabilitado si el hash no coincide con el activo de R2 o si QA no está aprobado.

### 4. Corrección puntual / regeneración

```text
Corrección de episodio v12
[ ] Cápsula específica  Segmento [2]  Personaje [Michi Reportero]
[ ] Regeneración completa
Motivo obligatorio: [________________________________________]
Se conservará la versión anterior y se creará v13.
[Cancelar] [Crear job]
```

La corrección puntual debe mostrar el segundo afectado, assets usados, impacto esperado y estado del job. La regeneración completa exige confirmación adicional.

### 5. Descarga de paquetes

```text
Distribución híbrida
Web       [Preparado] [Publicar tras firma]
YouTube   [Preparado] [Publicar tras firma]
Facebook  [Paquete listo: video + copy + hashtags + miniatura] [Descargar]
TikTok    [Paquete listo: video vertical + copy + hashtags]      [Descargar]
Instagram [Paquete listo: Reel + miniatura]                      [Descargar]
```

### 6. Tablero de gastos

Mostrar costo acumulado, costo por episodio, proveedor, cápsula, reintentos y almacenamiento. El costo es informativo: nunca detiene automáticamente la producción.

## Estados interactivos obligatorios

- `QA bloqueado`: botón de firma deshabilitado y enlace al segundo del problema.
- `Retenido por ausencia`: producción puede estar completa, distribución sigue bloqueada.
- `Aprobado para publicar`: mostrar administrador, timestamp, versión y hash.
- `Error de canal`: permitir reintentar solo ese canal con la misma idempotency key.

## Criterios de aceptación UI

1. La revisión completa del expediente se inicia con un clic desde el tablero.
2. El video rápido reproduce un activo real de R2 o indica claramente que es preview.
3. La firma nunca aparece disponible con QA bloqueado o hash inconsistente.
4. El usuario puede corregir una cápsula sin perder la versión anterior.
5. Un paquete social se descarga en un clic y contiene los cuatro artefactos esperados.
6. El tablero de gastos identifica el proveedor responsable de cada costo.
