# F2 · Acta técnica del ciclo editorial (actualizada tras atención de observaciones F2-OBS-01..05)

**Estado:** Implementación local + integración viva con **Google Gemini (`gemini-3.5-flash-lite`) y feeds RSS reales** acreditadas sobre PostgreSQL 17 + PostgREST aislados y pruebas unitarias (`20/20`). Las observaciones `F2-OBS-01`, `F2-OBS-02`, `F2-OBS-03` y `F2-OBS-04` quedan cerradas. Resta únicamente `F2-OBS-05` (separar ramas por fase y ejecutar CI/cron en GitHub Actions).

## 1. Atención a observaciones técnicas de validación F2

| ID | Severidad | Resolución aplicada | Evidencia |
|---|---|---|---|
| **F2-OBS-01** | 🔴 Crítica | Estimación real de duración por personaje y diálogo (`CHARACTER_WORDS_PER_SECOND`, `estimateScriptDurationSeconds`), rechazo automático de guiones insuficientes (`EDITORIAL_INSUFFICIENT_SCRIPT_DURATION` / `EDITORIAL_SEGMENT_DURATION_MISMATCH`), contraste contra audio sintetizado en `episode-producer.ts` (`script_audio_duration_mismatch`) y diálogos completos de ~15 min (`2094` y `2050` palabras; `863–881 s` efectivos). | [script.ts](../../apps/worker/src/pipeline/script.ts), [episode-producer.ts](../../apps/worker/src/render/episode-producer.ts), [editorial-cycle.test.ts](../../apps/worker/src/pipeline/editorial-cycle.test.ts) |
| **F2-OBS-02** | 🟠 Alta | Validación de vínculo estricto `source_id ↔ news_id` del segmento (`EDITORIAL_SOURCE_MISMATCH`), rechazo de afirmaciones que contradicen su fuente (`EDITORIAL_CLAIM_CONTRADICTS_SOURCE` / `SOURCE_CONTRADICTED`), deduplicación de agencia/origen compartido (`originAgency` impide contar 2 portales de la misma agencia como 2 fuentes independientes) y verificación de accesibilidad HTTP (`verifySourceReachability` / `SOURCE_UNREACHABLE`). | [sources.ts](../../apps/worker/src/pipeline/sources.ts), [script.ts](../../apps/worker/src/pipeline/script.ts), [editorial-cycle.test.ts](../../apps/worker/src/pipeline/editorial-cycle.test.ts) |
| **F2-OBS-03** | 🟠 Alta | Corrida A con selección humana diferenciada: guardia descarta 1 noticia (`ddaef1ce-94f5-4703-bd8a-c5eb7b891a72`, *Feria artesanal*), registra `rejected_news_ids` y motivo editorial, conserva `v1` íntegra (`is_current=false`) y genera `v2` (`is_current=true`) excluyendo el contenido descartado y recalculando los 5 segmentos y la duración (`2094` palabras). | [corrida-humana.json](corrida-humana.json), [f2-verify.mjs](../../scripts/f2-verify.mjs) |
| **F2-OBS-04** | 🟠 Alta | **Resuelta con ejecución viva:** corrida real contra `@google/genai` (`gemini-3.5-flash-lite`) con feeds RSS públicos verificados (`verifySourceReachability`), `responseSchema` estructurado, `segmentPlan` luctuoso, `2091` tokens entrada / `5212` salida (`0.003441 USD`), **`2186` palabras (`918.81 s` estimados)**, 5 segmentos, 8 personajes y 100% de afirmaciones vinculadas, más recuperación ante `429/503` probada. | [corrida-gemini-real.json](corrida-gemini-real.json), [f2-live-gemini.mjs](../../scripts/f2-live-gemini.mjs), [gemini-script-adapter.ts](../../apps/worker/src/pipeline/gemini-script-adapter.ts) |
| **F2-OBS-05** | 🟠 Media | **Pendiente de gobierno git/CI:** los cambios de F1, F2 y F3 permanecen en el árbol local sin modificar historial remoto; separar en ramas independientes por fase (`feat/f1-plataforma`, `feat/f2-editorial`, `feat/f3-audiovisual`) y ejecutar GitHub Actions por rama antes de promover. | Árbol local (`git status`) |

## 2. Expedientes reconstruidos desde una sesión nueva

Ambas corridas fueron abiertas desde un proceso independiente (`node apps/worker/dist/cli/editorial.js dossier --date <fecha>`) conectado a PostgREST sin estado en memoria.

### Corrida A · Selección humana diferenciada (`2026-12-27`) — [corrida-humana.json](corrida-humana.json)

| Campo | Valor verificado |
|---|---|
| `episode_id` | `7ecbc00b-f93f-4108-a676-1a91f8c8d653` |
| Estado final / modo / retención | `pending_approval` · `human` · `editorial_hold = false` |
| Palabras de diálogo (`v2`) / duración declarada | **`2094` palabras** · `900 s` declarados (intervalo efectivo `840–960 s`) |
| Selecciones | v1 `recommended` (`8d83ceab-ab82-4bc2-a89b-14a94e350f9c`, 5 noticias) · v2 `human` (`85292c2c-38b6-403a-9f66-46695f33f3d1`, 4 seleccionadas, 1 descartada: `ddaef1ce-94f5-4703-bd8a-c5eb7b891a72`) |
| Guiones versionados (`script-v2`, `gemini-2.5-flash`) | v1 `cee19938-dd3e-40e9-bd0f-3aaa3d644143` (`is_current = false`) · v2 `ad4e42e7-a449-4b29-b6be-b51eb4308931` (`is_current = true`, excluye noticia descartada) |
| Integridad editorial | 5 segmentos, 8 personajes, 5/5 afirmaciones vinculadas a `source_refs`, 0 `distribution_jobs` |

### Corrida B · Ausencia humana (`2026-12-28`) — [corrida-ausencia.json](corrida-ausencia.json)

| Campo | Valor verificado |
|---|---|
| `episode_id` | `6b5d3a51-a027-4e02-97f1-4335df4842c9` |
| Estado final / modo / retención | `held` · `auto_absence` · `editorial_hold = true` (conservada en producción, QA y tras reintento) |
| Palabras de diálogo / duración estimada | **`2050` palabras** · **`863.32 s` estimados** (`900 s` declarados, 8 personajes con desglose en `metadata.durationEstimate`) |
| Selecciones | v1 `recommended` (`c25b7949-4c75-4909-9fd5-bbc000253484`) · v2 `auto_absence` (`9b7436e6-2e54-43b3-8c14-9a35417c2745`, `hold_applied = true`) |
| Guion versionado (`script-v2`, `gemini-2.5-flash`) | v1 `9ee0520f-c885-4ca2-a6c6-d66740f394bc` (`is_current = true`) |
| Integridad editorial | 5 segmentos, 8 personajes, 5/5 afirmaciones vinculadas a `source_refs`, 0 `distribution_jobs` |

### Corrida C · Integración viva con Google Gemini y feeds RSS reales (`2026-12-30`) — [corrida-gemini-real.json](corrida-gemini-real.json)

| Campo | Valor verificado |
|---|---|
| Proveedor / modelo | `@google/genai` (vivo) · `gemini-3.5-flash-lite` (actualizado desde `gemini-2.5-flash`, deprecado con 404 para cuentas nuevas) |
| `episode_id` / `script_id` | `f2920965-1c48-419d-930b-b7833d0cea6b` · `223ee9db-bc0b-4063-a529-c4105ffaa8c9` (`v1`, `script-v2`) |
| `job_run_id` / `cost_ledger_id` | `69b0419f-0e67-4c54-8040-8c515cbc3bf1` (`18457 ms`) · `7c1f1cef-6ebf-4190-ac00-bb84bc2e853e` |
| Consumo y costo real | `2091` input tokens / `5212` output tokens · **`0.003441 USD`** |
| Extensión efectiva | **`2186` palabras** · **`918.81 s` estimados** (`840–960 s`), 5 segmentos, 8 personajes, 4 fuentes RSS reales alcanzables, 100% afirmaciones vinculadas |

## 3. Pruebas reproducidas

- `npm run lint` + `npm run build` + `npm test` en `apps/worker`: **`20/20` aprobadas, 0 fallidas** (incluyendo casos negativos de `F2-OBS-01`, `F2-OBS-02` y `F2-OBS-04`).
- `scripts/f2-verify.mjs` sobre PostgreSQL 17 + PostgREST aislados: aprobado con apertura de ambos expedientes desde sesión nueva, rechazo de publicación/distribución en retención y reintento sin duplicados ([rechazos-y-reintentos.json](rechazos-y-reintentos.json)).
