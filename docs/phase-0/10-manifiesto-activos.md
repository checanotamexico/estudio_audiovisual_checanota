# Manifiesto de Activos Audiovisuales — El Michinoticiero v1.0

## 1. Catálogo de Personajes y Voces (8 Personajes)

| ID | Rol / Segmento | Voz ElevenLabs | Archivo Visual Base (R2 maestros/) | Estado MVP |
|---|---|---|---|---|
| CHAR-01 | Conductor Principal (Apertura / Cierre) | Configurada en catálogo | maestros/personajes/char-01-loop.mp4 | Pendiente render real |
| CHAR-02 | Co-conductora Nacional | Configurada en catálogo | maestros/personajes/char-02-loop.mp4 | Pendiente render real |
| CHAR-03 | Analista Política y Gobierno | Configurada en catálogo | maestros/personajes/char-03-loop.mp4 | Pendiente render real |
| CHAR-04 | Reportero Economía y Finanzas | Configurada en catálogo | maestros/personajes/char-04-loop.mp4 | Pendiente render real |
| CHAR-05 | Especialista Regional / Local | Configurada en catálogo | maestros/personajes/char-05-loop.mp4 | Pendiente render real |
| CHAR-06 | Corresponsal Internacional | Configurada en catálogo | maestros/personajes/char-06-loop.mp4 | Pendiente render real |
| CHAR-07 | Ciencia, Tecnología y Cultura | Configurada en catálogo | maestros/personajes/char-07-loop.mp4 | Pendiente render real |
| CHAR-08 | Deportes y Resumen Final | Configurada en catálogo | maestros/personajes/char-08-loop.mp4 | Pendiente render real |

## 2. Escenarios, Gráficos y Plantillas FFmpeg
- **Escenario Principal Estudio:** maestros/escenarios/estudio-principal-720p.png (1280x720)
- **Escenario Nota Luctuosa (tono sobrio):** maestros/escenarios/estudio-luctuoso-720p.png (1280x720)
- **Cintillo Inferior (Lower Third):** maestros/graficos/cintillo-base.png (canal alfa)
- **Cortinilla de Segmento (5 segmentos):** maestros/graficos/cortinilla-segmento.mp4 (30 FPS)
- **Subtítulos:** Burn-in SRT/ASS generado por worker en zona segura (margen inferior >= 10%)

## 3. Convención de Almacenamiento en Cloudflare R2
- `maestros/`: activos base permanentes sin expiración automática.
- `intermedios/`: audios ElevenLabs, cápsulas por segmento y SRT (eliminación automática a los 90 días; se conserva auditoría mínima).
- `finales/`: episodio ensamblado 720p/1080p, miniatura y reporte QA con hash SHA-256 (conservación sin eliminación automática a los 90 días, alineado con `PIL-10` del Plan 13).
