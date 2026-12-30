# [DRAFT] Homologación de Identidad Visual 2.2 Master Edition · Cierre Final Auditoría PR #2

**Rama origen:** `feat/homologacion-identidad-v2.2`  
**Rama destino:** `main`  
**Modalidad:** Draft Pull Request (cierre final para auditoría independiente por ChatGPT)  
**Despliegue Preview Aislado (`checanota-staging`):** `READY` · **`dpl_FcpYe7cqWwmVgB81wJA66HURLJfn`** · https://checanota-staging-klc9sh20n-michis2.vercel.app  
**Restricciones vigentes:** No fusionar · No desplegar a producción · No ejecutar migraciones en producción · No publicar contenidos · **D01 obligatorio** · **D07 pendiente** · **`CAT-09` inactiva y sin voz**.

---

## Cierre de los 3 puntos finales

1. **Rutas reales homologadas, revalidación SHA-256 en checkpoints y separación inequívoca de ensayos (`episode-producer.ts`):**
   - `resolveApprovedVisualAssets` resuelve rutas reales de `approvedStudioAssets` (usadas en Step 4), revalida sus hashes SHA-256 al reutilizar checkpoints y envía cualquier ensayo provisional exclusivamente a `intermedios/.../ensayo-provisional-720p.mp4` (`storageKeys.maestro = null`, `storageKeys.final = null`). Probado en `episode-producer.test.ts` (**23/23 worker PASS**).
2. **Verificación R2 staging mediante `verifyMaster` sin exponer credenciales:**
   - Endpoint staging-only [`apps/web/src/app/api/staging/verify-r2-integrity/route.ts`](apps/web/src/app/api/staging/verify-r2-integrity/route.ts) desplegado en `dpl_FcpYe7cqWwmVgB81wJA66HURLJfn` (exige sesión `admin`, `VERCEL_ENV === "preview"`, `R2_BUCKET_NAME === "michinoticiero-staging"`, verifica `verifyMaster` antes/después de alterar 1 byte y confirma borrado 404 con `HeadObjectCommand`).
3. **Despliegue `dpl_FcpYe7cqWwmVgB81wJA66HURLJfn` + 6 capturas autenticadas regeneradas:**
   - [`docs/homologacion-v2.2/capturas-ui/autenticadas/`](docs/homologacion-v2.2/capturas-ui/README.md) demuestran contraste corregido en `/` y `/aprobacion` (`#132238` / `#157A52`) y **0 px de desbordamiento móvil** en `/personajes` (`390×844`).
   - Registro de despliegue: [`docs/homologacion-v2.2/logs/checanota-staging-deployment.json`](docs/homologacion-v2.2/logs/checanota-staging-deployment.json)
   - Matriz actualizada: [`docs/homologacion-v2.2/MATRIZ_AUDITORIA_IV01_IV12.md`](docs/homologacion-v2.2/MATRIZ_AUDITORIA_IV01_IV12.md)

> **Aviso de alcance:** Este Pull Request borrador se limita a la revisión por auditoría independiente y **no constituye autorización de liberación ni cierre de D07**.
