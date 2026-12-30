# MICHINOTICIERO by Checa Nota México
## Repositorio maestro de producción · Brand Book 2.1 / Activos v03

**Estado:** validación técnica local completada; preparado para integración controlada. Aprobación formal D02 y prueba en renderer de destino pendientes.

### Estructura
- **01_Identidad/** — seis SVG maestros: 2 isotipos y 4 logotipos positivo/negativo, cuadrado/horizontal. Todos a trazados; transparentes; no necesitan fuentes.
- **02_Plantillas/** — siete SVG de producción editables: 2 plecas, 3 cuadradas, formato vertical y portada YouTube. Firmas de marca trazadas, contenido editable. Fuentes embebidas (TTF); instalar también las fuentes oficiales para editores locales.
- **03_Fuentes/** — TTF originales, sus licencias OFL y fonts.css para web (rutas relativas; mantener estructura).
- **04_Previews_PNG/** — 13 renders de comprobación a dimensiones originales; transparentes donde el SVG lo es. Los ejemplos no son publicaciones.
- **05_Validacion/** — informe, inventario CSV, manifest con SHA-256, mediciones, revisión visual y preflight.py.
- **06_Fuentes_Editables_Identidad/** — 4 fuentes de diseño con texto de los logotipos, para custodia; NO usar como activos maestros en producción ni alterar sin aprobación.

### Integración
1. Descomprimir manteniendo las carpetas. Usar únicamente los SVG v03 en 01_Identidad y 02_Plantillas como maestros.
2. Cargar las familias locales de 03_Fuentes; para app web importar fonts.css o registrar equivalentes; mantener las licencias. Verificar fuentes del entorno de render automatizado; la instalación en la laptop no las instala en el servidor.
3. Copiar la plantilla a una carpeta de trabajo. Sustituir sus nodos <text> identificados semánticamente (manifest.json lista campos disponibles). No modificar firmas de marca. Incorporar imágenes autorizadas, fuente y fecha. Las guías se mantienen ocultas y el conjunto fondo-ejemplo/rotulo-ejemplo se retira únicamente tras sustituir contenido de muestra.
4. Controlar ancho real, salto de líneas y zona segura. El SVG no envuelve texto automáticamente. Si se requiere más espacio, ajustar redacción o usar líneas disponibles; no reducir tamaño indiscriminadamente.
5. Ejecutar desde la carpeta del repositorio:
   - `python 05_Validacion/preflight.py` (verifica integridad de maestros).
   - `python 05_Validacion/preflight.py --asset BB-09 --candidate "ruta/a/pieza.svg" --inkscape "C:/Program Files/Inkscape/bin/inkscape.exe"` (verifica copia final antes de exportar; ajustar ruta y código). Python 3 e Inkscape instalados; el renderer debe tener las fuentes.
6. Revisar el PNG o video a resolución de publicación y en móvil. Exportar en dimensiones del manifest; preservar alfa para identidad y plecas. Revisar permisos de recursos, fuentes, contexto y trazabilidad. El preflight no acredita veracidad, licencias, presencia de imágenes documentales ni calidad artística; no sustituye la aprobación humana de la pieza.
7. Publicar solo después de la aprobación explícita del administrador humano de la versión final.

### Estado y limitaciones
Los 13 SVG fueron probados con las fuentes reales en Inkscape aislado. Las 6 identidades se verificaron adicionalmente sin fuentes. No se probó la aplicación web ni Chromium local por falta de binario funcional; revisar renderer objetivo. La legibilidad del descriptor a ancho 140 px es insuficiente; ver recomendación de dimensión en el informe. No se han modificado archivos originales ni declarado decisiones editoriales aprobadas.

**Versionado:** v03 deriva del paquete v02 de Brand Book 2.1. Cualquier cambio posterior requiere revisión, nuevo hash, nueva versión y aprobación.
