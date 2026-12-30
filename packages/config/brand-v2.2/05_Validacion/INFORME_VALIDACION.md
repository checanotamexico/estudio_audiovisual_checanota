# Informe de validación técnica · MICHINOTICIERO
**Brand Book 2.1 / Activos v03** · 30 de diciembre de 2026

## Dictamen técnico
Los 13 activos pasaron la validación local de XML, dimensiones, geometría y renderizado en Inkscape 1.4 con las fuentes originales suministradas por Héctor. Se entrega el repositorio maestro para integración y revisión formal de dirección. El pendiente técnico D02 queda atendido en cuanto a render y trazado; no se afirma que la dirección lo haya aprobado ni que el sistema productivo haya sido desplegado.

| Código | Activo | Dimensiones px | Textos editables | Textos marca trazados | Prueba |
|---|---|---:|---:|---:|---|
| BB-01 | Isotipo huella negativo | 512 × 512 | 0 | 0 | OK |
| BB-02 | Isotipo huella positivo | 512 × 512 | 0 | 0 | OK |
| BB-03 | Logotipo cuadrado negativo | 2400 × 2400 | 0 | 3 | OK |
| BB-04 | Logotipo cuadrado positivo | 2400 × 2400 | 0 | 3 | OK |
| BB-05 | Logotipo horizontal negativo | 2400 × 750 | 0 | 2 | OK |
| BB-06 | Logotipo horizontal positivo | 2400 × 750 | 0 | 2 | OK |
| BB-07 | Pleca de identificación estándar | 1920 × 1080 | 2 | 0 | OK |
| BB-08 | Pleca de identificación sobria | 1920 × 1080 | 2 | 0 | OK |
| BB-09 | Noticia cuadrada | 1080 × 1080 | 9 | 2 | OK |
| BB-10 | Alerta última hora | 1080 × 1080 | 8 | 2 | OK |
| BB-11 | Dato verificado | 1080 × 1080 | 13 | 2 | OK |
| BB-12 | Plantilla vertical 9:16 | 1080 × 1920 | 13 | 2 | OK |
| BB-13 | Portada YouTube | 2560 × 1440 | 2 | 2 | OK |

Los recuentos editables incluyen guías ocultas y rótulos de muestra. Los seis activos de identidad (dos isotipos y cuatro logotipos) están formados por trazados; no contienen elementos text, ellipse ni rect. Se trazaron también diez textos fijos de firma marcaria en BB-09–13, además de los diez textos de los cuatro logotipos. Se conservan editables los datos del contenido y las plecas. La geometría de origen se mantiene: comparación raster antes/después, error absoluto medio máximo 0.000039% de la escala de canales, atribuible a rasterización / redondeos. Las seis identidades se volvieron a renderizar con Fontconfig aislado sin fuentes: píxeles RGBA idénticos a sus renders con fuentes.

## Fuentes originales
- Plus Jakarta Sans v2.071: Bold 700 y ExtraBold 800.
- Inter v4.001: variable, peso 100–900; verificados 400, 500, 600, 700.
- JetBrains Mono v2.211: Medium 500 y Bold 700.

Archivos TTF del ZIP suministrado, sin cambios, y los textos OFL correspondientes. Fontconfig aislado resuelve únicamente las fuentes del paquete: ver registro y hashes. Se eliminaron importaciones remotas de Google Fonts. Las siete plantillas conservan text y contienen fuentes TTF embebidas por CSS; se adjuntan TTF locales para el editor y fonts.css para integración en la aplicación. Inkscape usa las familias instaladas. No se pudo ejecutar prueba Chromium local porque el binario no estaba disponible funcionalmente; verificar el comportamiento en el navegador/renderer objetivo antes de servir SVG editables como imágenes. Para un pipeline independiente de fuentes, usar logotipos trazados; para visualizar contenido final de las plantillas, exportar PNG o rasterizar en entorno con las fuentes instaladas.

## Geometría, proporciones y área segura
Todas las cajas de tinta de los textos visibles de muestra fueron medidas con Inkscape: dentro de sus zonas y sin solapamiento entre textos. Ver mediciones_geometria.csv. Se conservaron dimensiones y viewBox.
- Logotipos cuadrados: área alfa visible deja márgenes mínimos de 450 px sobre el lienzo de 2400 px; altura del texto mayúsculo M ≈ 177 px.
- Logotipos horizontales: márgenes alfa mínimos de 135 px sobre archivo de 2400 × 750 px; altura del texto mayúsculo M ≈ 125 px. Se conserva la zona libre equivalente a M.
- Isotipos: 512 × 512, transparencia intacta.
- Plecas: 1920 × 1080; posición x:110 / y:845; ancho 960, alto 136. Borde de modo sobrio sobresale ≈2 px por el trazo centrado (sin recorte); contenido interno dentro del panel.
- Cuadradas: 1080 × 1080, área 936 × 936 entre x/y=72 y x/y=1008.
- Vertical: 1080 × 1920, área conservadora (72,220) a (920,1520), guías ocultas por defecto.
- YouTube: 2560 × 1440, caja central de referencia 1546 × 423 (507,508) a (2053,931), guías ocultas por defecto.

### Hallazgo de tamaño reducido
La regla del Brand Book fija mínimo de 140 px o 35 mm para logo completo. En lienzo reducido a 140 px de ancho, el descriptor tiene solo ~4.01 px de altura en logo cuadrado y ~2.67 px en horizontal. No es una prueba de legibilidad satisfactoria. Propuesta conservadora para revisión: ~420 px de ancho cuadrado y ~630 px de ancho horizontal para que la altura de tinta del descriptor sea próxima a 12 px. Estos son mínimos de referencia para pantalla, no requisitos WCAG ni sustitución automática del manual. A tamaños más pequeños, priorizar isotipo cuando el contexto lo permita y visible identificación institucional por otra vía. Para uso impreso, hacer prueba a tamaño real con sistema de impresión objetivo. No se modificó geometría para resolver este hallazgo.

## Contraste
Ratios sRGB de pares sólidos comprobados, no una auditoría completa de accesibilidad:
| Texto / fondo | Ratio |
|---|---:|
| Azul Noche / Crema Papel | 14.56:1 |
| Gris Pizarra / Crema Papel | 10.92:1 |
| Azul Noche / Naranja Editorial | 5.63:1 |
| Azul Noche / Verde Verificado | 4.68:1 |
| Naranja Texto / Crema Papel | 4.72:1 |
| Verde Texto / Crema Papel | 4.86:1 |

Se mantiene el panel neutro provisional de BB-11; la matriz de colores de veredictos depende de D05. El contraste sobre video, transparencias y texto real debe revisarse en la salida final. No se cambió la identidad cromática.

## Prueba del preflight
- 13/13 hashes, estructura, dimensiones y recuento de textos coinciden.
- BB-09 con EJEMPLO y campos de demostración: bloqueado correctamente.
- BB-07 de referencia: comprobación geométrica satisfactoria.
- Copia de prueba de BB-07 con nombre deliberadamente extenso: bloqueada por salir de la zona segura.

## Condiciones de liberación
1. Ratificar D02 mediante la dirección y comunicar esta revisión al equipo.
2. Verificar renderer objetivo (navegador, editor y exportador automatizado) con un episodio representativo, incluidos titulares largos, fuentes, subtítulos, transparencias y recorte.
3. Mantener el guardado de datos modificables y verificar cada pieza nueva. Los PNG de referencia no son noticias publicables; contienen ejemplos.
4. La aprobación editorial explícita del administrador humano sigue siendo obligatoria y separada de toda comprobación técnica. No se alteraron Brand Book 2.1, Character Book ni repositorios externos.
