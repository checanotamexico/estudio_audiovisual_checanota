# Capturas Comparativas de Interfaz y Renderizado · Antes vs. Después (v2.2)

## 1. Seis capturas autenticadas en `checanota-staging` (sesión autorizada, solo lectura)
Ubicación: `docs/homologacion-v2.2/capturas-ui/autenticadas/`
- `01-panel-desktop-1280x900.png` — `/` Panel principal en escritorio (`1280×900`)
- `02-panel-mobile-390x844.png` — `/` Panel principal en móvil (`390×844`)
- `03-personajes-desktop-1280x900.png` — `/personajes` Catálogo oficial en escritorio (`1280×900`)
- `04-personajes-mobile-390x844.png` — `/personajes` Catálogo oficial en móvil (`390×844`)
- `05-aprobacion-desktop-1280x900.png` — `/aprobacion` Centro de aprobación en escritorio (`1280×900`)
- `06-aprobacion-mobile-390x844.png` — `/aprobacion` Centro de aprobación en móvil (`390×844`)

> **Hallazgos visuales detectados en las capturas y corregidos en el mismo commit final:** contraste de `h1` en `PanelDashboard.tsx` y `AprobacionCenter.tsx` (`text-[#132238]` sobre Crema Papel), banner verde aprobado en `AprobacionCenter.tsx` (`text-[#157A52]` sobre `bg-[#1E9E6A]/12`), y `min-w-0 overflow-hidden` en las tarjetas de `PersonajesCatalog.tsx` para eliminar desbordamiento horizontal móvil.

## 2. Comparativa Antes vs. Después (Acceso y Renderizado)
- **Antes (`antes-panel-previo.png`, `antes-render-f3-seg01.png`):** Tema oscuro `#090d14` / `amber-500` / `Geist` y render F3 previo con `0x1d4ed8` y Arial.
- **Después (`despues-login-v2.2.png`, `despues-login-v2.2-mobile.png`, `../evidencias-render/P01..P02, R01..R09`):** Azul Noche `#132238`, Crema Papel `#F7F4EE`, fuentes TTF locales v03, 6 maestros PNG RGBA verificados y declaración D03.
