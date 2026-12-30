# Procedimiento de Reversión · Homologación Identidad Visual 2.2

**Rama afectada:** `feat/homologacion-identidad-v2.2`  
**Rama estable de respaldo:** `main`  

## 1. Reversión antes de fusión (estado actual en rama aislada)

Dado que ningún cambio se ha fusionado en `main` ni aplicado en producción, la reversión inmediata consiste simplemente en volver a `main` y descartar o archivar la rama:

```powershell
git checkout main
git status
```

No se requiere reversión de base de datos ni de despliegue en Vercel porque:
- La migración `supabase/migrations/20261230120000_homologacion_identidad_v2_2.sql` **no** ha sido ejecutada contra producción.
- No se han publicado contenidos ni modificado variables de entorno productivas.

## 2. Reversión posterior a una eventual fusión en `main`

Si tras la auditoría de ChatGPT y autorización de dirección se fusiona esta rama y posteriormente se requiere revertir:

### 2.1 Código fuente (Git)
```powershell
# Identificar el commit de merge en main
git log -n 5 --oneline main

# Revertir de forma segura conservando el historial (sin force-push)
git revert -m 1 <MERGE_COMMIT_SHA>
git push origin main
```

### 2.2 Despliegue Web (Vercel)
1. En el panel de Vercel del proyecto, seleccionar el último despliegue `READY` previo al merge y ejecutar **Promote to Production / Instant Rollback**.
2. Verificar `/login` y `/api/episodes/[id]/sign` (respuesta `401` sin sesión).

### 2.3 Base de datos (Supabase — solo si la migración se aplicó en staging/prod)
La migración `20261230120000_homologacion_identidad_v2_2.sql` es **100% aditiva y no destructiva** (no elimina filas ni columnas existentes). En caso de reversión de esquema:

```sql
-- Desactivar temporalmente CAT-09 sin borrar historial
update public.characters set is_active = false where slug = 'meteorology_01';
update public.voice_catalog set is_active = false where character_key = 'meteorology_01';

-- Si se requiere retirar índices nuevos (no afecta integridad histórica)
drop index if exists public.characters_cat_code_unique_idx;
drop index if exists public.voice_catalog_cat_code_unique_idx;
drop index if exists public.voice_catalog_voice_id_unique_idx;
```

## 3. Verificación posterior a la reversión
```powershell
npm --prefix apps/web test
npm --prefix apps/worker test
```
Confirmar que los controles D01 (`release.test.mjs`) y las pruebas del worker pasen al 100%.
