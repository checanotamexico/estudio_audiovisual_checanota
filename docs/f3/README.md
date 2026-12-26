# F3 · Acta técnica de producción y medición 720p (actualizada tras atención de observaciones F3-OBS-01..06)

**Estado:** Integración vertical **F2 (Gemini vivo) → F3 (maestro 720p30 de 900 s)** completada con **193 entradas de subtítulos SRT temporizados sin corte de palabras**, **paquete reproducible conservado en disco** (`dist/f3-master-2026-12-30/`), SHA-256 recalculado independientemente, inyección de 3 fallos bloqueantes y recuperación desde checkpoints acreditadas. Quedan pendientes de insumos/entorno externo: locución real ElevenLabs (`F3-OBS-01`), arte definitivo de 8 personajes/escenarios del Brand & Motion Book (`F3-OBS-02`), y ramas Git + carga a Cloudflare R2 de staging (`F3-OBS-06`).

## 1. Atención a observaciones técnicas de validación F3

| ID | Severidad | Resolución aplicada | Evidencia |
|---|---|---|---|
| **F3-OBS-01** | 🔴 Crítica | Pipeline preparado para locución real ElevenLabs (`synthesizeSpeech` + validación voz–personaje + contraste de duración guion vs audio). **Pendiente externo:** ejecutar síntesis real de los 8 personajes con `ELEVENLABS_API_KEY` en staging y auditar pronunciación, sonoridad sobre voz hablada y sincronía labial. | [episode-producer.ts](../../apps/worker/src/render/episode-producer.ts), [voice-validator.ts](../../apps/worker/src/audio/voice-validator.ts) |
| **F3-OBS-02** | 🔴 Crítica | Plantilla técnica 720p funcional acreditada (5 escenarios diferenciados, loops de 8 personajes, barra sobria en segmento luctuoso). **Pendiente de activos:** integrar los 8 maestros visuales aprobados y gráficos finales del Brand & Motion Book. | [frames/seg-01.png](frames/seg-01.png) .. [frames/seg-05.png](frames/seg-05.png) |
| **F3-OBS-03** | 🔴 Crítica | **Resuelta:** se eliminó el `drawtext` truncado a 82 caracteres y se implementó división por palabras completas (`chunkCaptionLines`, máx. 44 caracteres × 2 líneas), subtítulos temporizados (`buildTimedSrtForSegments`) con **193 entradas SRT** cubriendo los 900 s completos, quemado en video con filtro `subtitles` de FFmpeg + pista `mov_text` (`spa`) y verificación QA `subtitles_incomplete_coverage`. Adicionalmente, tras revisión visual de los fotogramas de esta corrida se ajustó `FontSize=11, MarginV=16` (escala PlayResY=288 de `libass`) para eliminar cualquier traslape con el cintillo en el siguiente render. | [episode-producer.ts](../../apps/worker/src/render/episode-producer.ts), [episode-producer.test.ts](../../apps/worker/src/render/episode-producer.test.ts), `dist/f3-master-2026-12-30/subtitles.srt` |
| **F3-OBS-04** | 🟠 Alta | **Resuelta:** se conservó íntegro el paquete reproducible en `dist/f3-master-2026-12-30/` (sin borrar al finalizar): `master-720p.mp4` (`45,320,091` bytes), `episode-audio-master.m4a` (`14,526,561` bytes), `subtitles.srt` (`22,169` bytes, 193 cues), `asset-manifest.json`, `qa-report.json` y `master-720p.mp4.sha256`. | [master-linkage.json](master-linkage.json), [f3-from-f2-live.mjs](../../scripts/f3-from-f2-live.mjs) |
| **F3-OBS-05** | 🟠 Alta | **Resuelta:** integración vertical directa consumiendo [corrida-gemini-real.json](../f2/corrida-gemini-real.json) (`gemini-3.5-flash-lite`, `2,186` palabras, `918.81 s` estimados, 4 fuentes RSS reales) para producir el maestro 720p30 de `900.02 s`. | [master-linkage.json](master-linkage.json), [audio-measurements.json](audio-measurements.json), [ffprobe-master.json](ffprobe-master.json) |
| **F3-OBS-06** | 🟠 Media | **Pendiente de gobierno git/staging:** separar ramas por fase en Git y verificar subida/lectura real sobre bucket Cloudflare R2 de staging (no tocar `michinoticiero-prod`). | [r2.ts](../../apps/worker/src/storage/r2.ts) |

## 2. Maestro reproducible F2→F3 y mediciones (`2026-12-30`)

| Parámetro | Medido en maestro conservado (`dist/f3-master-2026-12-30/master-720p.mp4`) |
|---|---|
| Expediente origen F2 | [corrida-gemini-real.json](../f2/corrida-gemini-real.json) (`gemini-3.5-flash-lite`, `2,186` palabras, `918.81 s` estimados) |
| Duración / Formato | `900.021354 s`, `1280×720`, `30 FPS` constantes, `H.264 yuv420p`, `AAC 48000 Hz` |
| Sonoridad y silencio | **`−16.0 LUFS`**, pico verdadero **`−11.6 dBTP`**, silencio máximo `0 s` |
| Subtítulos temporizados | **`193` cues SRT** (palabras completas, pista `mov_text` `spa` + quemados) |
| Sincronía A/V y zonas seguras | Deriva `0.0213 s`, 4/4 elementos en zona segura (margen 5%) |
| **SHA-256 independiente (`Get-FileHash`)** | **`f98dd6ed7ab6877e8d56d9929672eefee16bd347c091f717b1fe96f6a2c5c32b`** (coincide bit a bit con `finales/2026-12-30/v1/episode-720p.mp4`) |
| Tiempo de render vertical completo | `540.5 s` (`9 min`) |

## 3. Fallos inyectados, recuperación y pruebas unitarias

- Evidencia de los 3 fallos bloqueantes (`VOICE_CHARACTER_MISMATCH`, silencio `4.16 s` en `190.027 s → 194.187 s`, archivo corrupto `moov atom not found`), rechazo de `sign_episode` (`SIGNATURE_REJECTED`) y recuperación desde checkpoints (`40.194 s`) en [faults-and-recovery.json](faults-and-recovery.json).
- Pruebas unitarias del worker (`npm run lint`, `npm run build`, `npm test`): **`20/20` aprobadas**.
