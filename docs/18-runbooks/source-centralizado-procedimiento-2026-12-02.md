# SOURCE centralizado: procedimiento ordinario y contratos — 02/12/2026

Referencia normativa: directriz PO del complemento G4.8; estándares `docs/23-standards/11-source-development-and-release.md` y `07-git.md`. Este documento contiene comandos para futuras actuaciones autorizadas. **No se ejecutaron durante este complemento documental.** Las operaciones de escritura requieren la autorización de su alcance; una lectura de este runbook no la concede.

## Directriz permanente PO — SOURCE centralizado — 02/12/2026

**VIGENTE. Prevalece sobre procedimientos históricos incompatibles.** SOURCE `main` es la fuente canónica acumulativa del código funcional. El único repositorio ordinario de desarrollo es `/home/loxi1/projects/apps/documental-platform`. Cada requerimiento empieza desde `main` actualizado y crea una rama mediante `git switch -c` en ese mismo repositorio. Se reutilizan pnpm, dependencias, lockfile e infraestructura DEV existentes; tras validación y autorización G3, el incremento vuelve a SOURCE `main`.

Enterprise `/home/loxi1/projects/apps/documental-platform-bbti-prod` recibe únicamente código y SQL ya integrados en SOURCE. No es un segundo proyecto de desarrollo. La promoción productiva sigue SOURCE → Enterprise → GHCR integrado 4/4 → EC2. Las migraciones RDS se ejecutan exclusivamente desde Enterprise local con runner institucional; el orden migración/deploy depende de compatibilidad y autorización, no de una receta fija.

Worktrees por requerimiento, candidatos o repositorios paralelos, LAB adicionales, releases aisladas, builds parciales productivos y parches independientes quedan SUPERADOS_COMO_METODO_ORDINARIO. Tampoco se desarrolla funcionalidad directamente en Enterprise ni se parchea código en EC2. Una excepción requiere justificación y autorización expresa PO. La custodia de worktrees y candidatos históricos se preserva: esta norma no autoriza limpieza, poda ni eliminación.

## 1. Inicio Git seguro, en el mismo repositorio

Ejecutar por etapas y revisar cada salida. No continuar mecánicamente ante un error.

```bash
cd /home/loxi1/projects/apps/documental-platform
git status --short
git branch --show-current
git rev-parse HEAD
git fetch origin main
git rev-parse origin/main
git ls-remote origin refs/heads/main
```

Comparar el SHA de tracking con la consulta remota. Si avanzó entre ambas, detener la etapa dependiente y reconciliar focalmente. Si hay modificaciones, commits pendientes o divergencia, preservarlos e identificar dueño y alcance antes del switch. No usar stash automático, reset destructivo, clean masivo ni otro checkout para evitar un conflicto legítimo. No auditar ramas históricas por rutina.

Solo después de acreditar trabajo previo conciliado y árbol limpio:

```bash
git switch main
git merge --ff-only origin/main
git rev-parse HEAD
git status --short
```

Si main local está adelantado, `merge --ff-only` puede no fallar: verificar expresamente igualdad con origin/main y con el remoto antes de crear la rama. No interpretar «Already up to date» como sincronización por sí solo. Si no hay igualdad, STOP y reconciliación focal. Con igualdad acreditada, usar un nombre focal decidido para el requerimiento:

```bash
git switch -c feat/nombre-del-requerimiento
```

El nombre anterior es un ejemplo parametrizado, no una rama que deba crearse al documentar. Desarrollo, validación y commit corresponden al alcance autorizado. Usar staging de rutas explícitas y revisar `git diff --cached --check` y el diff staged; no `git add .` ni `-A`. En G3, integrar la rama validada en SOURCE main con la estrategia autorizada y publicar mediante push normal, sin force. Para la alternativa fast-forward aprobada, desde árbol limpio:

```bash
git switch main
git merge --ff-only feat/nombre-del-requerimiento
git push origin main:refs/heads/main
git rev-parse HEAD
git ls-remote origin refs/heads/main
git status --short
```

Si existe divergencia no sustituir el método por merge/rebase sin la decisión correspondiente. No eliminar la rama histórica automáticamente. Enterprise recibe después el delta autorizado sobre su propia historia; no copiar todo SOURCE. Git documental no cambia el constructor de imágenes.

## 2. pnpm incremental: scripts efectivos y alcance

Fuentes leídas: package.json de `packages/{shared,config,database}` y `apps/{ms-auth,ms-documentos,api-gateway,web-admin}`, más manuales R3 02 y 09. La raíz tiene un nombre coincidente con database y **no posee script build**; por ello se prefieren rutas `--dir` inequívocas. No inventar `pnpm build` raíz ni asumir un script incremental inexistente. Shared/config/database usan `tsc`; los tres backends usan `nest build`; Web usa `next build`. «Incremental» significa seleccionar paquetes y consumidores afectados y reutilizar lo existente; no implica que todo tsc tenga incremental=true.

Ejecutar únicamente filas afectadas, primero el paquete compartido cambiado y después sus consumidores reales:

```bash
pnpm --dir packages/shared build
pnpm --dir packages/config build
pnpm --dir packages/database build
pnpm --dir apps/ms-auth build
pnpm --dir apps/ms-documentos build
pnpm --dir apps/api-gateway build
```

No son una secuencia universal. Auth y Documentos declaran shared/config/database; Gateway declara shared/config. La evidencia por importación y contrato concreta determina los consumidores, no solo una lista de dependencias. Comprobación TypeScript sin emisión:

```bash
pnpm --dir packages/shared check
pnpm --dir packages/config check
pnpm --dir packages/database check
pnpm --dir apps/ms-auth exec tsc --noEmit
pnpm --dir apps/ms-documentos exec tsc --noEmit
pnpm --dir apps/api-gateway exec tsc --noEmit
pnpm --dir apps/web-admin exec tsc --noEmit
```

Los backends declaran Jest como script test. Plantilla focal: sustituir la ruta por un spec existente del delta; repetir en otro servicio solo si fue afectado:

```bash
pnpm --dir apps/ms-documentos test --runInBand --runTestsByPath src/ruta/existente.spec.ts
```

La plantilla no acredita una prueba ejecutada. Respetar la configuración Jest de cada componente; no agregar dependencias ni corregir fixtures ajenos para completar un número. Regresión proporcional al contrato cambiado. Builds finales solo de aplicativos afectados; G4 construye siempre las cuatro imágenes integradas mediante GHCR. Reinstalar dependencias o regenerar lockfile no es una solución rutinaria.

## 3. Arranque y restablecimiento DEV existentes

Mantener Web3005, Gateway3000, Auth3001 y Documentos3002, PostgreSQL G2, R2 DEV directo, NAS DEV, NATS y OCR Python systemd. Usar las terminales ordinarias y su configuración efectiva. El apoyo `Material_de_apoyo/2026-11-30_COMPRAS_G4/levantar-comandos-2.txt` permanece como antecedente íntegro; no trasladar sus bloques antiguos por encima de la configuración vigente. Contrastar env raíz y excepciones por app; no imprimir valores ni hacer `source .env` indiscriminado.

El arranque documentado con parser seguro conserva el ambiente del proceso y superpone el env raíz. Tras acreditar equivalencia de configuración DEV, ejecutar en **una terminal por servicio**; cambiar únicamente APP entre los tres valores permitidos:

```bash
cd /home/loxi1/projects/apps/documental-platform
APP=ms-auth node -e 'const {parseEnv}=require("node:util");const {readFileSync}=require("node:fs");const {spawnSync}=require("node:child_process");const a=process.env.APP;if(!["ms-auth","ms-documentos","api-gateway"].includes(a))process.exit(2);const r=spawnSync("pnpm",["--dir","apps/"+a,"exec","node","dist/main.js"],{env:{...process.env,...parseEnv(readFileSync(".env","utf8"))},stdio:"inherit"});process.exit(r.status??1)'
```

En modo watch, el mismo wrapper puede invocar `run,start:dev` en lugar de `exec,node,dist/main.js`: el script existe en los tres backends. No iniciar ambas modalidades ni procesos duplicados. Los flags de NAS, aislamiento, NATS, carga segura y DB se conservan; el wrapper por sí solo no prueba su equivalencia. Un proceso Node dist necesita build y arranque posterior si cambió TS; no reiniciar componentes no afectados. El PO controla Ctrl+C de las terminales.

Web ordinaria:

```bash
env NODE_ENV=development NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1 NEXT_PUBLIC_AUTH_API_URL=http://localhost:3000/api/v1 NEXT_TELEMETRY_DISABLED=1 pnpm --dir apps/web-admin dev
```

Build formal DEV, solo con T4 detenido y configuración pública DEV contrastada:

```bash
env NODE_ENV=production NEXT_PUBLIC_APP_URL=http://localhost:3005 NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1 NEXT_PUBLIC_AUTH_API_URL=http://localhost:3000/api/v1 NEXT_PUBLIC_ALLOW_LOCAL_API_FOR_TESTS=true NEXT_TELEMETRY_DISABLED=1 pnpm --dir apps/web-admin build
```

El flag de API local es exclusivo de validación DEV, no de producción. Tras un build o un cambio que justifique limpiar caché, T4 debe estar detenido. Preservar `.next` mediante renombrado focal antes de volver a Next dev; no borrar carpetas por rutina:

```bash
python3 - <<'CLEAN_NEXT'
from pathlib import Path
from datetime import datetime, timezone
p = Path('/home/loxi1/projects/apps/documental-platform/apps/web-admin/.next')
if p.is_symlink():
    raise SystemExit('STOP: .next es un enlace')
if p.exists():
    q = p.with_name('.next.before-dev-' + datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ'))
    if q.exists():
        raise SystemExit('STOP: destino ya existe')
    p.rename(q)
CLEAN_NEXT
```

Este bloque no verifica por sí solo que T4 esté detenido: esa es una precondición obligatoria, junto con espacio y alcance autorizados. Conservar el respaldo hasta decisión expresa. Restablecer T4 con el comando dev anterior y comprobar READY/puertos de los componentes afectados; READY no reemplaza aceptación visual. No introducir PID, timers, supervisores, MinIO ni OCR paralelo. Ninguno de estos comandos se ejecutó en G4.8.

## 4. Contratos Auth y responsabilidades — lectura focal acreditada

`apps/ms-auth/src/auth/auth.service.ts` define IdentityPayload (`sub`, `authVersion`, purpose identity) y AccessPayload contextual con workspaceId, empresa, clienteDestinoId, sistema, perfilId/perfil, permissionVersion, authVersion, sessionContextId y permisos. Login emite identidad; selectWorkspace valida acceso al contexto y emite el JWT contextual. Auth valida firma/vigencia y authVersion actual; recuperar el servicio o cambiar una imagen no vuelve válidos tokens revocados.

`auth.repository.ts:changePasswordAndRevokeSessions` bloquea el usuario en transacción, compara auth_version esperado, verifica contraseña actual y solo ante éxito incrementa auth_version y registra auditoría. permissionVersion es independiente: no sustituye revocación global por usuario. Contraseña actual incorrecta produce HTTP401/CURRENT_PASSWORD_INCORRECT sin incrementar auth_version. La Web conserva la sesión legítima en ese caso; otros401 siguen el manejo de sesión inválida.

Gateway `auth.controller.ts` expone REST POST `/api/v1/auth/change-password` y hace request/reply NATS con `auth.change-password`. El controller NATS de Auth conserva errores RPC y códigos; `packages/shared/src/nats/subjects.ts` declara los subjects. SOURCE puede resolver un namespace DEV autorizado mediante AUTH_NATS_NAMESPACE; no copiar `dev.source.auth` a producción: las adaptaciones Enterprise preservan subjects `auth.*` y su perfil institucional. No afirmar que todos los endpoints documentales usan el mismo transporte: contrastar controller/RPC concreto.

Web `services/auth-api.ts` distingue CURRENT_PASSWORD_INCORRECT; `app/mi-perfil/page.tsx` borra acceso local, refresca sesión y limpia caché inmediatamente tras éxito, antes de cualquier botón del modal. La protección contra rollback Auth incompatible ya existente en manuales 00/01/04/05/06 continúa vigente; se referencia, no se redefine.

Gateway expone/valida frontera HTTP y delega; Auth es autoridad de identidad/contexto/revocación; Documentos aplica autorización contextual y contratos documentales/storage/OCR; Web presenta y consume la API. Reutilizar componentes, writers, adapters, factories y servicios existentes. ERP y GIS son independientes: no conectar ni modificar sus bases por un requerimiento documental. Estas conclusiones son lectura del código y contratos existentes, no una nueva prueba funcional.

## 5. Futuras migraciones y aprovisionamiento

DEV se ejecuta exclusivamente desde SOURCE principal; RDS PROD exclusivamente desde Enterprise local, nunca EC2. Identificar repo/HEAD, servidor, puerto, DB, usuario, TLS, env protegido y SQL/checksum autorizado antes de escribir. SQL aplicado, checksums históricos y ledger son inmutables; una nueva necesidad se versiona en nueva migración aprobada, no editando historia. Seeds/aprovisionamiento también se versionan y autorizan; no ejecutar seeds iniciales indiscriminadamente sobre DB operativa.

Si el manifest contiene nombres relativos al directorio de migraciones, la verificación de archivos es:

```bash
(
  cd infra/postgres/migrations &&
  sha256sum -c manifest.sha256
)
```

No `sha256sum -c infra/postgres/migrations/manifest.sha256` desde raíz con esas entradas. El runner real está en packages/database y sus scripts encadenan build tsc y CLI. `verify/status` no se presumen operaciones universalmente inocuas: confirmar identidad, autorización y comportamiento antes de invocarlos. Ejemplos institucionales ya existentes:

```bash
pnpm --dir packages/database db:migrate:verify
pnpm --dir packages/database db:migrate:status
```

La ejecución de una migración futura requiere target aprobado, respaldo, recuperación y compatibilidad acreditados; no se proporciona un target ficticio ejecutable. SQL0029 ya aplicada no se repite. Analizar compatibilidad runtime anterior/nuevo con esquema anterior/nuevo en ambas direcciones, y determinar orden migración/deploy, pausa de escritores y retorno autorizado. Rollback antes de COMMIT no equivale a recuperación estructural posterior; rollback de imágenes no es restore RDS. Preservar escrituras posteriores. La ventana SQL0029 y el GRANT SELECT excepcional no son requisitos de cada release.

## 6. Gobernanza y precedencia

NORMAL es el modo predeterminado; RECOVERY exige anomalía real y alcance autorizado. Máximo cuatro gates: pasos internos no añaden gates ni autorizaciones administrativas. Codex es opcional; MSE3.1 no es dependencia permanente. Reutilizar evidencia acreditada y escalar solo impedimentos reales, autorización indispensable o decisión funcional. No repetir aprobaciones, tests, builds, auditorías o etapas cerradas sin delta que lo justifique.

Manual00 clasifica vigencia; los procedimientos G4 anteriores mantienen valor como evidencia de lo ejecutado, no como rutina general. Se preservan RENDICION, aliases/versiones OP, NULL legítimo, almacenamiento histórico, evolución Almacén, reasignaciones y observaciones Compras diferidos por PO. No fabricar catálogos ni limpiar testigos.
