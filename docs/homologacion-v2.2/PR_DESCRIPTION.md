# Pull Request: Homologación de Identidad Visual 2.2 Master Edition

**Rama origen:** `feat/homologacion-identidad-v2.2`  
**Rama destino:** `main`  
**Estado:** Listo para auditoría independiente (ChatGPT) y revisión de Dirección  
**Autorización de publicación / cierre de D07:** **NO OTORGADA** (D07 permanece `Pendiente`)

## Resumen de cambios

Homologación integral del Estudio de Producción de **MICHINOTICIERO by Checa Nota México** con el **Brand Book 2.2 Master Edition**, **Character Book 1.0** y el repositorio de activos validados **v03**, sin alterar la identidad aprobada ni debilitar los controles de aprobación humana (D01).

### 1. Activos SVG v03 y fuentes locales oficiales
- Integración íntegra de los 13 activos SVG v03 (`BB-01` a `BB-13`) y las 5 fuentes TTF oficiales (`Plus Jakarta Sans` 700/800, `Inter` variable 100–900, `JetBrains Mono` 500/700) junto con `manifest.json` y `SHA256SUMS.txt` en `packages/config/brand-v2.2/` y `apps/web/public/brand/v03/`.
- Eliminación de `Geist`, `Geist_Mono` y `next/font/google` en `apps/web/src/app/layout.tsx`; carga local por `@font-face` en `apps/web/src/app/globals.css`.
- Ajuste del matcher de `apps/web/src/middleware.ts` para servir recursos estáticos bajo `/brand/v03/` y fuentes `.ttf` sin debilitar la autenticación de ninguna ruta operativa o API.

### 2. Paleta cromática 2.2, dimensiones mínimas, modo sobrio y aviso D03
- Tokens oficiales en `apps/web/src/lib/brand/tokens.ts` y `apps/web/src/app/globals.css`: Azul Noche `#132238`, Crema Papel `#F7F4EE`, Gris Pizarra `#2D3748`, Naranja Editorial `#FF6B2B`, Verde Verificado `#1E9E6A`, Naranja Texto `#C2410C` y Verde Texto `#157A52`.
- Componente `<BrandMark />` con aplicación de mínimos de pantalla (`36px` isotipo, `420px` cuadrado, `630px` horizontal) y respaldo institucional visible `BY CHECA NOTA MÉXICO`.
- Homologación de `StudioShell.tsx` (navegación Azul Noche, superficie de lectura Crema Papel, selector interactivo **Modo Estándar / Modo Sobrio** con supresión de `#FF6B2B` en modo sobrio) y `login/page.tsx` (contraste AA `5.63:1` Azul Noche sobre Naranja Editorial).
- Componente `<AiTransparencyNotice />` con el texto verbatim autorizado **D03** en pie institucional, pantalla de acceso y en todas las descripciones generadas por `apps/worker/src/distribution/channel-packager.ts`.

### 3. Conciliación del catálogo de 9 personajes (Character Book 1.0)
- Registro canónico `CAT-01` a `CAT-09` en `apps/web/src/lib/brand/characters.ts` y `apps/worker/src/audio/voices.ts`, conservando las claves históricas (`anchor_01`..`narrator_01`).
- Integración de `CAT-09` (**Brisa Centella**, `meteorology_01`) con `voice_id = null` (**sin inventar ID**); el worker bloquea con `VOICE_CATALOG_PENDING_D07` cualquier intento de síntesis sin validación D07.
- Migración SQL no destructiva `supabase/migrations/20261230120000_homologacion_identidad_v2_2.sql` (no aplicada en producción) con índices únicos parciales sobre `cat_code` y `voice_id`, y validación HTTP 409 contra duplicados en `apps/web/src/app/api/personajes/route.ts`.

### 4. Renderizador audiovisual multiformato y QA visual automatizado
- Adaptación de `apps/worker/src/render/episode-renderer.ts` y `episode-producer.ts` a fuentes TTF locales, paleta 2.2, plantillas oficiales `BB-07` (estándar), `BB-08` (sobrio), `BB-09` (noticia cuadrada), `BB-10` (última hora), `BB-11` (dato verificado con matriz D05) y `BB-12` (vertical 9:16 con zona segura `72..920 × 220..1520`).
- Controles automatizados en `apps/worker/src/qa/visual-qa.ts`, `scripts/v2.2/preflight-brand.mjs`, `apps/worker/src/qa/visual-qa.test.ts`, `apps/worker/src/render/multiformat-v2-2.test.ts` y `apps/web/tests/brand-v2-2.test.mjs`.

## Pruebas ejecutadas
- `node scripts/v2.2/preflight-brand.mjs`: **13/13 SVG v03 + 5/5 TTF SHA-256 OK**
- `npm --prefix apps/worker run build && lint`: **0 errores**
- `npm --prefix apps/worker test`: **22/22 aprobadas** (incluye QA visual y validación multiformato 720p, 1080p, 1080×1080, 1080×1920)
- `npm --prefix apps/web test`: **16/16 aprobadas** (incluye controles D01 `release.test.mjs` 12/12 + `brand-v2-2.test.mjs` 4/4)
- `npm --prefix apps/web run build`: **Compilación y TypeScript OK**

## Documentación y evidencias adjuntas
- [Informe de implementación para auditoría independiente](docs/homologacion-v2.2/INFORME_IMPLEMENTACION_V2.2.md)
- [Matriz de resolución de los 12 hallazgos](docs/homologacion-v2.2/MATRIZ_12_HALLAZGOS.md)
- [Procedimiento de reversión](docs/homologacion-v2.2/PROCEDIMIENTO_REVERSION.md)
- [Evidencias de renderizado y hashes SHA-256](docs/homologacion-v2.2/evidencias-render/render-evidence.json)
