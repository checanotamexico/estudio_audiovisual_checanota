# Panel de ensayo · R2 y Vercel

El proyecto checanota-staging de Vercel tiene configurados R2_BUCKET_NAME y R2_ENDPOINT como variables cifradas. R2_ACCESS_KEY_ID y R2_SECRET_ACCESS_KEY son secretos. Las cuatro variables se verificaron en Preview exclusivamente. El bucket es michinoticiero-staging.

Desde el entorno local se probó un objeto temporal de texto en finales/verificacion/. El SDK del panel generó una URL firmada por 600 segundos. La lectura devolvió HTTP 200 y el contenido original. La función verifyMaster aceptó el SHA-256 correcto y rechazó uno incorrecto. Se retiró el objeto. Queda pendiente la prueba en Vercel con video completo.

## Tras el aprovisionamiento de Supabase

- [x] Supabase de staging amtqohtzvmfhxscilpcw verificado mediante consulta de solo lectura. 19 tablas públicas con RLS, 2 administradores activos, 8 personajes, 8 voces y cero episodios, firmas o trabajos de distribución. Preview tiene NEXT_PUBLIC_SUPABASE_URL y la clave publicable de staging en NEXT_PUBLIC_SUPABASE_ANON_KEY, nombre consumido por el panel.
- [x] SUPABASE_SERVICE_ROLE_KEY validada mediante GET de solo lectura a staging (200, dos administradores activos). Guardada como variable sensible solo en Preview.
- [x] [Preview](https://checanota-staging-ifqkfw0gp-michis2.vercel.app/login) READY desde apps/web con acceso por correo sin altas nuevas y opción de contraseña. Despliegue de archivos locales, sin commit. Sin acceso Vercel se recibe 302 a SSO. Con acceso Vercel, GET /login devuelve 200 y GET /api/v1/episodes sin sesión Supabase devuelve 401.
- [ ] Comprobar en Supabase Auth la URL de redirección exacta de esta Preview con /login, validar ambos accesos de ensayo y preparar un episodio antes del recorrido. No se enviaron correos.
- [ ] Verificar reproducción de 15 minutos, renovación del enlace, QA y comparación de hash desde el panel desplegado. No usar el dominio de producción para esa prueba.
