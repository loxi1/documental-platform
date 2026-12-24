# Manifest vigente reportado — R2

## Candidato aceptado G3 — Finanzas período, observados y tests, 27/10/2026

Acción: `BBTI_FINANZAS_TESTS_RELEASE_CLOSURE_R1`. **G3=ACCEPTED_BY_PO; PO_VISUAL_ACCEPTANCE=PASS. Candidato preparado; no integrado, publicado ni desplegado por esta orden.** Este registro es el único manifiesto candidato; los parches, hashes y resultados externos son evidencias, no otro manifiesto rector. Prevalece sobre las fases preparatorias anteriores conservadas abajo.

### Identidad y composición pendiente

- SOURCE base publicado: `a393932aea98c5e1b0736694b980997ebd4b0f98`, árbol `34fd8c0ad68bf8a404224d95c7d4065e3e45d959`.
- Rama: `feat/test-failures-finanzas-filter`; worktree `/home/loxi1/projects/apps/documental-platform-test-failures-finanzas-filter`; HEAD base, cambios aún sin commit.
- Commit documental SOURCE, commit funcional y SOURCE main objetivo: **PENDING_AUTHORIZED_INTEGRATION**. No inventar SHA de un commit futuro ni confundir el HEAD base con el candidato dirty. Después de la integración registrar SHA/árbol efectivos en evidencia y en Enterprise, sin exigir igualdad de hashes entre repositorios ni ciclos de commits para autorreferenciar este archivo.
- Enterprise base local: `d60b6af89a99e6a4bdb2a48e7d6891d7ee4b59ac`, árbol `2ae8d7af78d889a9c247f7c6285f26ce2af78425`, limpio en esta preparación; frescura remota no reconsultada. Enterprise objetivo/árbol: **PENDING_PROMOTION**.
- GHCR: **PENDING_PUBLICATION**, sin tags ni digests nuevos acreditados. EC2 objetivo/runtime: **PENDING_PROMOTION**; R2 anterior permanece como referencia productiva, no como imagen del candidato nuevo.
- Composición funcional/test: 13 rutas. Cierre documental separado: `docs/06-database/05-seeds.md`, `docs/29-operations-manual/README.md`, `docs/31-governance/BRANCH_INVENTORY.md`, `docs/31-governance/README.md`, este manifiesto. Total previsto SOURCE: 18 rutas en dos commits focales; ningún otro código, lockfile, secreto o artefacto de build.

| Ruta del candidato funcional | Clasificación |
|---|---|
| `apps/api-gateway/src/documental-v2/documental-v2-gateway.controller.spec.ts` | Test |
| `apps/api-gateway/src/documental-v2/documental-v2-gateway.controller.ts` | Funcional |
| `apps/api-gateway/src/documental-v2/orden-pago-gateway.spec.ts` | Test |
| `apps/api-gateway/src/documentos/documentos.controller.spec.ts` | Test |
| `apps/api-gateway/src/documentos/documentos.financial-exception.spec.ts` | Test |
| `apps/ms-documentos/src/documental-v2/finanzas/evaluar-correspondencia-pago-factura.controller.spec.ts` | Test |
| `apps/ms-documentos/src/documental-v2/finanzas/orden-pago.controller.ts` | Funcional |
| `apps/ms-documentos/src/documental-v2/finanzas/orden-pago.detalle.spec.ts` | Test |
| `apps/ms-documentos/src/documental-v2/finanzas/orden-pago.periodo.spec.ts` | Test |
| `apps/ms-documentos/src/expedientes/expedientes.repository.revision-contable.spec.ts` | Test |
| `apps/ms-documentos/src/expedientes/expedientes.repository.ts` | Funcional |
| `apps/web-admin/src/components/finanzas/FinanzasBandeja.periodo.test.cjs` | Test |
| `apps/web-admin/src/components/finanzas/FinanzasBandeja.tsx` | Funcional |

No copiar el worktree completo a Enterprise. Materializar exclusivamente las rutas aprobadas desde el SOURCE integrado. Conciliar este manifiesto aditivamente con Enterprise conservando Actions #28, R2 y sus registros propios; no sustituirlo por el archivo SOURCE completo. Las evidencias externas y enlaces `node_modules` no son contenido Git.

### Tests históricos y resultado vigente

1. `apps/ms-documentos/src/documental-v2/finanzas/orden-pago.detalle.spec.ts`, suite **Detalle OP READ ONLY**, caso **detalle válido sin archivo devuelve IDs, metadata y numeración visual**: expectativa corregida con `conceptoClasificacion: null`; PASS en la suite actual.
2. `apps/api-gateway/src/documentos/documentos.controller.spec.ts`, suite **DocumentosGatewayController - auditoría OCR**, caso **propaga identidad y correlación al confirmar OCR con expediente**: expectativa corregida con `x-finanzas-correspondencia-autorizar-excepcion: "false"`; PASS actual. No se retiraron campos ni headers del producto.

El antecedente R2 122 PASS / 2 FAIL procede del informe `ENTERPRISE_R2_INTEGRATION_MANIFEST_20261023/`, base reconstruida `cd823203…` con patch; no contiene una identidad definitiva de commit de aquella ejecución. PO ratifica su resolución por estas expectativas. No identificar esas dos diferencias con las incidencias Guía versionada/OCR archivo 8 ni afirmar que esas incidencias se implementaron en esta release.

Resultado Jest vigente: **19 suites, 282 PASS / 0 FAIL** (216 backend Finanzas, 66 Gateway). Correcciones adicionales de specs: rutas independientes de cwd, dos casos antes inalcanzables dentro del mock Axios, tipado de headers y contrato de período/búsqueda/paginación del Gateway. Pruebas de interacción frontend vigentes tras ajuste visual: **3 PASS**, separadas de los 282 Jest. El resultado inicial G2 74 PASS es antecedente de otro alcance, no se suma a los 282.

Build frontend: PASS; compilación productiva Gateway/ms-documentos con `tsconfig.build.json --noEmit`: PASS; typecheck frontend: PASS. Typecheck global incluyendo todos los specs: errores preexistentes fuera del alcance corregido; no afirmar PASS global. Builds de código funcional acreditados antes de correcciones exclusivamente de tests; no requieren nuevas imágenes por esas correcciones.

### Aceptación y LAB

PO confirma visualmente en 3007: período obligatorio (factura OC/OS; emisión OP), observados ambos orígenes, regresión Contabilidad y disposición final aceptados. El período inicia en el mes actual, sin carga automática antes de Consultar; búsqueda automática desde tres caracteres tras la consulta inicial. Un solo botón Consultar; Agregar OP junto al subtítulo; Observados y filtros en una fila de escritorio. La aceptación visual es **PO_REPORTED_PASS**, no observación automática de Browser.

LAB aislado: frontend 3007, Gateway 3107, ms-documentos 3207; identidad de archivos verificada, health HTTP 200, PostgreSQL `gestion_documental_lab` con `default_transaction_read_only=on` y `transaction_read_only=on`; LAB 3005 y dependencias conservados. Consultas reales READ ONLY de período/búsqueda/paginación, OC/OS y OP y ruta contable: PASS; observados OP acreditados con datos existentes. Caso observado OC/OS: no encontrado en los meses consultados por el ejecutor; cobertura por pruebas y aceptación visual PO, sin fabricar registros. Browser automático no disponible. `.next` del worktree eliminado; los contenedores tienen su build propio. Esas identidades LAB no son artefactos GHCR productivos.

### Promoción, rollback y límites

Secuencia obligatoria: **SOURCE main → Enterprise main → GHCR → EC2**. Preparación de comandos y verificaciones en `/home/loxi1/evidencias/documental-platform/finanzas-tests-release-closure-r1/release-plan.md`; no añade gates a G1–G4. G3 aceptado; autorizaciones de commits/publicación SOURCE, promoción Enterprise, GHCR y ejecución productiva deben quedar expresamente registradas antes de cruzar cada frontera. Esta orden prepara, no ejecuta dichas operaciones.

Imágenes necesarias: `api-gateway`, `ms-documentos`, `web-admin`; `ms-auth` runtime, NATS, Traefik, OCR y RDS deben conservarse. El workflow Enterprise `build-images.yml` es manual y publica cuatro imágenes incluyendo ms-auth: requiere decisión PO sobre publicar las cuatro sin cambiar runtime auth, o autorizar publicación selectiva acreditada de las tres. No modificar workflow ni ejecutar publicación por inferencia.

Antes de mutar EC2 fijar commit Enterprise, run CI y tres digests inmutables, freeze, Compose base/override y rollback. Mantener `ms-auth` en su digest anterior; recrear exclusivamente los tres servicios de esta release. Comprobar witness técnico y smoke funcional posterior. Rollback: tres referencias R2 previas y override autorizado conservados más abajo; confirmar su identidad/provenance y disponibilidad antes de deploy. No usar latest, no construir en EC2, no down global ni reiniciar OCR. Sin migraciones, DB_WRITE, usuarios o credenciales en esta release. Ledger no revalidado por este cierre; no reconstruir manifiestos históricos.

Evidencia durable base: `/home/loxi1/evidencias/documental-platform/`. Expedientes `finanzas-period-observados-g2-r1/`, `finanzas-jest-correction-r1/`, `finanzas-g3-local3007-r1/` (incluido `ui-adjustment/`), `post-deploy-continuity-r1/` y `finanzas-tests-release-closure-r1/`. Este último conserva snapshots, parches separados, inventario SHA-256 y plan operativo. No contiene env privados, contraseñas, hashes de autenticación ni materiales de recuperación.

---

## Cierre vigente — R2 y administración PO_MANAGED, 26/10/2026

Acción: `BBTI_POST_DEPLOY_CONTINUITY_AND_NEXT_BRANCH_R1`. Verificación focal `2026-10-26T22:52:56.914616+00:00`. Las secciones anteriores de preparación conservadas más abajo son antecedentes; el candidato administrativo está promovido. La promoción administrativa no construyó ni sustituyó imágenes R2.

- SOURCE main `a393932aea98c5e1b0736694b980997ebd4b0f98`, árbol `34fd8c0ad68bf8a404224d95c7d4065e3e45d959`; remoto consultado igual.
- Enterprise main `d60b6af89a99e6a4bdb2a48e7d6891d7ee4b59ac`, árbol `2ae8d7af78d889a9c247f7c6285f26ce2af78425`; remoto consultado igual.
- Checkout EC2 `d60b6af89a99e6a4bdb2a48e7d6891d7ee4b59ac`, árbol `2ae8d7af78d889a9c247f7c6285f26ce2af78425`, main limpio. Este checkout administrativo no identifica por sí solo el código construido dentro de las imágenes R2.
- Release de servicios: **R2**, referencia institucional `r2-e1f099fa-r1`; identidad observada por referencias inmutables de Config.Image. No se reconsultaron manifests OCI ni attestations GHCR; no confundir referencia configurada, Image ID y digest de manifest remoto.

| Servicio | Referencia configurada observada | Estado |
|---|---|---|
| /dp_api_gateway | `ghcr.io/bbti-sac/documental-platform-bbti-prod/api-gateway@sha256:4ba59c185f52d308cffd163179819b26bbfa4b8b27968be1864c65eccb11ec0a` | running |
| /dp_ms_auth | `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-auth@sha256:e299d52aa019c9d76e37618641ba2bce61b740b2df9c4523e8935e2df4a726b5` | running |
| /dp_ms_documentos | `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-documentos@sha256:949f9510bdc00c03842bb1218ffa817f941076d5eebc3bfa700a5a355ee7541f` | running |
| /dp_web_admin | `ghcr.io/bbti-sac/documental-platform-bbti-prod/web-admin@sha256:bab1a81e88262ac89d0c15bef87f20e1e80c6e5f1d370693e3f562fcf6ff49ad` | running |

Compose efectivo de las cuatro aplicaciones, según labels Docker: proyecto `docker`; base `/home/ubuntu/apps/documental-platform-bbti-prod/deployment/docker/docker-compose.production.yml`; override `/home/ubuntu/releases/documental-platform-bbti/r2-e1f099fa-r1/release.images.yml`; EnvironmentFile `/home/ubuntu/apps/documental-platform-bbti-prod/deployment/env/.env.production` (contenido secreto no leído). NATS/Traefik usan la misma base con `deployment/docker/docker-compose.ec2.yml`; no extrapolarles el override de aplicaciones. No se ejecutó `compose config` ni se volcó el entorno.

- Override release presente, SHA-256 `6895811e0dacdd2e0a22f4b34898e827a804e6a62fe9f03ba4c00d803651e07a`.
- Rollback preparado presente: `/home/ubuntu/releases/documental-platform-bbti/r2-e1f099fa-r1/rollback.images.yml`, SHA-256 `5232b404f7cfa046286caadd5b51be3eb20a8404366a58432f0061f0fcdd6776`; no ejecutado ni ensayado aquí.
- Smoke observado: web HTTP 200; API health HTTP 200; seis contenedores running; OCR active/running, NRestarts=0. No equivale a aceptación funcional integral.
- Migraciones nuevas: N/A, cambio administrativo sin esquema. Ledger LAB/producción actual: NOT_VERIFIED en este cierre; no se consultó RDS ni ejecutó runner. 0023/0024 y antecedentes conservados; no reservar/reutilizar 0025.
- Pruebas PO_MANAGED heredadas: 9 PASS / 21 comprobaciones PASS, snapshot aprobado, sin nueva ejecución. LAB previo conservado. Tests R2 heredados: 122 PASS / 2 FAIL en su ejecución histórica. Son diferencias de expectativa independientes de las incidencias Guía/OCR y del nuevo filtro. Su resolución actual está acreditada por los casos Jest corregidos y la aceptación PO; no se reescribe el resultado histórico como PASS. Build: N/A para este cierre documental y ajuste administrativo sin servicios modificados; build histórico R2 no repetido.
- Digest administrativo vigente `5b65b19d9e36d7f3e1744b1f5415cd23fa544e36bd13e3e79209b99d949ebdea`; no es manifiesto de migraciones.
- Autoridad: órdenes PO de promoción SOURCE/Enterprise/EC2 y PO_MANAGED acreditadas en la sesión; cierre de aprovisionamiento y resolución de claves **PASS_REPORTED** por orden MI/PO adjunta, no reejecutados ni revalidados en RDS. Acuses firmados NOT_YET_VERIFIED. No reejecutar aprovisionamiento ni cambios de contraseña desde estas instrucciones.

Evidencia institucional: `/home/loxi1/evidencias/documental-platform/`, expedientes `auth-users-po-managed-release-r1/`, `auth-users-po-managed-r1/`, `auth-users-option-a-final-preflight-r1/` y `post-deploy-continuity-r1/`. El resultado local `auth-users-password-change-r1/result.json` acredita un intento anterior BLOCKED/NOT_EXECUTED, no el cierre posterior reportado; falta evidencia material posterior de ese cambio. Esta diferencia se registra sin reabrir RDS ni invalidar por inferencia el reporte del PO.

Continuidad funcional y siguientes decisiones: [Operations Manual](../29-operations-manual/README.md#continuidad-vigente--26102026). Historia Actions #28 y R2 íntegra a continuación.

---

## Antecedente histórico — preparación del candidato administrativo usuarios BBTI/BBTEC R1

Acción: `BBTI_AUTH_USERS_FINAL_IMPLEMENTATION_AND_RELEASE_PREPARATION_R1`.
Estado: **PREPARADO PARA REVISIÓN; NO PROMOVIDO NI EJECUTADO EN PRODUCCIÓN**.
Este candidato es independiente de la release R2 reportada más abajo; no modifica sus
imágenes, digests o aceptación. No se crea un segundo manifiesto de release.

- Rama SOURCE: `feat/auth-users-standard-g2-r1`; base `88305c864df33368c47e770e45a05c29355735c7`.
- Commit definitivo SOURCE: PENDING; commit Enterprise y checkout EC2: PENDING.
- Artefacto: [procedimiento administrativo](../../packages/database/admin/auth-users-r1/README.md).
- Integridad: [SHA256SUMS administrativo](../../packages/database/admin/auth-users-r1/SHA256SUMS),
  distinto del manifiesto institucional de migraciones; no se escriben versiones en el ledger.
- SHA-256 de `provision.mjs`: `3d272d9a8b26a88c98b6160e0cecc37ddbec0fea5de29e54670a479341a35bf3`.
- SHA-256 de `SHA256SUMS`: `d33adeb49c1ab3f92c73bae71e2e85a1fbaf38617a3d3283ed94fd46f6330eb4`.

Composición exacta propuesta SOURCE/Enterprise (sin evidencias externas ni secretos):

```text
docs/06-database/05-seeds.md
docs/31-governance/RELEASE_MANIFEST.md
packages/database/admin/auth-users-r1/provision.mjs
packages/database/admin/auth-users-r1/provision.test.mjs
packages/database/admin/auth-users-r1/isolated.test.mjs
packages/database/admin/auth-users-r1/README.md
packages/database/admin/auth-users-r1/rotation-proposal.md
packages/database/admin/auth-users-r1/private-delivery.mjs
packages/database/admin/auth-users-r1/production-entrypoint.mjs
packages/database/admin/auth-users-r1/production.test.mjs
packages/database/admin/auth-users-r1/SHA256SUMS
```

Ruta de aprobación y promoción: rama focal → aceptación/commit SOURCE → SOURCE main
validado/publicado → materialización focal Enterprise main validada/publicada → checkout
Enterprise EC2 fijado al commit aprobado → preflight READ ONLY → DB_WRITE específico
4 usuarios/8 workspaces → postcheck productivo y acuses privados individuales.
No desarrollar en Enterprise ni copiar worktrees completos. Preservar su historia y
los trabajos ajenos; si existe conflicto material, detener la promoción. Comparar el
manifiesto administrativo y bytes con SOURCE; no asumir igualdad de hashes Git entre
repositorios. La evidencia LAB/O3 previa se reutiliza como antecedente fechado.

GHCR = N/A; imágenes modificadas = ninguna; recreación de servicios = N/A.
La actualización futura del checkout no autoriza ejecutar el aprovisionamiento.
`production-entrypoint.mjs` requiere main limpio/commit/ruta aprobados, digest aprobado,
configuración productiva local, base/rol/servidor verificados, custodia fuera de Git y
huellas públicas verificadas. Producción no se habilita por la mera existencia del script.
Aprobación externa de responsables/canal/rotación, claves reales y directorios privados:
PENDING; no hay credenciales productivas generadas por esta preparación.

Controles previos: identidad RDS y estado histórico 5 usuarios/11 workspaces, claves
naturales y conflictos, custodia disponible, acuses, autorización y digest exacto.
Controles posteriores: 4 usuarios/8 relaciones, permisos/favoritos exactos, históricos
intactos, auditoría y entrega confirmada. Ante incertidumbre, conservar operationId y
verificar READ ONLY antes de recuperar; no repetir creación ni resetear contraseñas.
Rollback DB: transacción antes de COMMIT; después, no eliminar usuarios automáticamente.
Entrega pendiente: recuperar los mismos sobres/operación sin regeneración. Toda
compensación o rotación posterior requiere autorización propia.

Evidencia focal: `~/evidencias/documental-platform/auth-users-final-components-r1/`.
Las claves sintéticas de pruebas no son claves verificadas de destinatarios productivos.
La promoción, escritura productiva, commits, push y despliegue no se ejecutaron en esta orden.


## Nota de uso — estándar R1, 26/10/2026

Consultar el [estándar canónico R1](../23-standards/11-source-development-and-release.md), aprobado por PO, ratificado por MI e integrado en SOURCE. Este sigue siendo el registro canónico para RELEASE; NORMAL no exige un manifiesto histórico. Los estados SOURCE pendientes descritos el 23/10 son antecedentes superados por el cierre de reconciliación acreditado por PO. No se actualiza ni revalida aquí la identidad productiva reportada. Para una nueva promoción registrar commit SOURCE, commit Enterprise, identidades GHCR/EC2, pruebas de aceptación, rollback y autorización PO en este mismo manifiesto, sin duplicarlo.


Fecha de continuidad: 23/10/2026. **CURRENT_PRODUCTION=R2**, **DEPLOY_TECHNICAL_PASS=REPORTED_BY_PO_MSII**, **MVP_FUNCTIONAL_ACCEPTANCE=PENDING**. Sustituye como referencia actual al registro Actions #28 conservado más abajo; no se revalidó producción en esta orden.

Enterprise local comprobado: `e1f099faeb4dfdc9f2b49b9984fe211935875ff3`; main y origin/main local apuntan al mismo commit. La rama activa es `integration/enterprise-r2-po-20261023`. SOURCE tiene identidad distinta y cambios pendientes: [inventario](BRANCH_INVENTORY.md).

| Servicio | Referencia GHCR R2 reportada en Config.Image |
|---|---|
| api-gateway | `ghcr.io/bbti-sac/documental-platform-bbti-prod/api-gateway@sha256:4ba59c185f52d308cffd163179819b26bbfa4b8b27968be1864c65eccb11ec0a` |
| ms-auth | `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-auth@sha256:e299d52aa019c9d76e37618641ba2bce61b740b2df9c4523e8935e2df4a726b5` |
| ms-documentos | `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-documentos@sha256:949f9510bdc00c03842bb1218ffa817f941076d5eebc3bfa700a5a355ee7541f` |
| web-admin | `ghcr.io/bbti-sac/documental-platform-bbti-prod/web-admin@sha256:bab1a81e88262ac89d0c15bef87f20e1e80c6e5f1d370693e3f562fcf6ff49ad` |

Las cuatro referencias fueron reportadas running; frontend y gateway HTTP 200; OCR activo, NATS y Traefik running. Finanzas: confirmación visual PO. Esto no acredita aceptación integral. Pruebas previas: 122 PASS / 2 FAIL de expectativas de contrato, no bloqueantes según reconciliación previa; no convertir los fallos en PASS ni afirmar nueva ejecución.

Checkout EC2 reportado: `/home/ubuntu/apps/documental-platform-bbti-prod`; proyecto Compose `docker`; base `deployment/docker/docker-compose.production.yml`; entorno `deployment/env/.env.production`. Override release `/home/ubuntu/releases/documental-platform-bbti/r2-e1f099fa-r1/release.images.yml`; rollback C1 en el mismo directorio, `rollback.images.yml`. No confundir estas rutas EC2 con los repositorios locales.

Fuentes: paquete MSII y actualización ME del 23/10/2026 en `/home/loxi1/Descargas/`. [Deploy R2](../18-runbooks/DEPLOYMENT_RUNBOOK.md), [verificación](../18-runbooks/DEPLOYMENT_VERIFICATION.md), [rollback](../18-runbooks/ROLLBACK_RUNBOOK.md). Rollback preparado, no ensayado. Los digests históricos de abajo pertenecen a otros expedientes; no usarlos como override C1 R2 sin acreditar el archivo correspondiente.


---

## Registro histórico anterior (conservado)

# Manifest de release MVP — Actions #28

Control: `MVP-RELEASE-DOCUMENTARY-CONSOLIDATION-R11-FINAL`. Fecha: 2026-10-16. Estado: **CONSOLIDADO PARA REVISIÓN FINAL Y PUBLICACIÓN DOCUMENTAL CONTROLADA**. Despliegue NO autorizado.

## Cadena de identidad

- SOURCE main: `ca49e734393d370087b490568ac28c5b00e36368`, tree `807c428e9948e7102be912cd4a0f7ea32689fcf4`.
- Enterprise main: `6a61551420a18a041b732db10b2f56f84b7147b5`, parent `32b0a2b9fa536c7e71c315529f8e4278d64b7e22`, tree `275e826a561430469d1c0d039010fb47f6edaa8f`.
- Actions #28: run `38974113305`, evento PUSH, rama main, commit Enterprise anterior, conclusión SUCCESS. Fuente: resumen oficial aportado por el PO en R11; no se presenta como nueva verificación API (R9C recibió 403).
- GHCR: manifests y configs verificados en R9C. Registros oficiales aportados por PO, inspeccionados en R10B, vinculan servicio, tag, revisión VCS y config exacto con cada manifest GHCR. Los registros no contienen el digest manifest literal ni conclusión global; esta última procede del resumen PO. No afirmar attestation criptográfica firmada del workflow.

| Servicio | Referencia GHCR inmutable | Registro de build | Plataforma |
|---|---|---|---|
| api-gateway | `ghcr.io/bbti-sac/documental-platform-bbti-prod/api-gateway@sha256:f60b6928b1f92efcd3247b1e60f9ba62a154ddcfd897f6a0ecf33be06bbaac10` | `BBTI-SAC~documental-platform-bbti-prod~IXMZE4.dockerbuild.zip` | linux/amd64 |
| ms-documentos | `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-documentos@sha256:48191dcbfb2283abd53d90566588167061534fe67a7e122280a9411fd091e721` | `BBTI-SAC~documental-platform-bbti-prod~EZTXUQ.dockerbuild.zip` | linux/amd64 |
| ms-auth | `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-auth@sha256:d54b28f426c0ddd0f5ccc46c031bfe3310f5beb6d519b8158a4a95e7024671d7` | `BBTI-SAC~documental-platform-bbti-prod~NSX5IO.dockerbuild.zip` | linux/amd64 |
| web-admin | `ghcr.io/bbti-sac/documental-platform-bbti-prod/web-admin@sha256:2d224d284e0136e3c3a3b034c6872f0a2b405bc3cef9835d877ee827e25b3547` | `BBTI-SAC~documental-platform-bbti-prod~2LEFZE.dockerbuild.zip` | linux/amd64 |

## Frontend productivo

Argumentos efectivos acreditados en el registro web-admin:

```text
NEXT_PUBLIC_APP_URL=https://bbtecnologia.com
NEXT_PUBLIC_API_URL=https://api.bbtecnologia.com/api/v1
NEXT_PUBLIC_AUTH_API_URL=https://api.bbtecnologia.com/api/v1
NEXT_PUBLIC_APP_NAME=Documental Platform
NEXT_PUBLIC_ALLOW_LOCAL_API_FOR_TESTS=NOT_SUPPLIED
```

Sin localhost/configuración LAB en estos argumentos públicos. Son valores fijados durante build; no prometer que variables runtime los sustituyan. No se hizo inspección exhaustiva del bundle ni tráfico runtime. El frontend LAB local y sus URLs 3017/3117 no son artefacto productivo #28.

## Configuración y baseline productiva

El nuevo release es candidato publicado, NO estado ejecutado observado en EC2. No hubo inspección EC2 en R11. Última identidad histórica registrada: runtime `caf689b87bbd045221b821c4b9ffba19929634b9`, checkout `da19e9f0`; no asumir vigencia actual ni aceptación funcional integral.

Preservar RDS productivo, R2, OCR systemd, secretos, volúmenes, redes, puertos, NATS y servicios externos. No sustituir por PostgreSQL/MinIO/worker/roles/redes del LAB. No ejecutar migraciones automáticamente. Verificar compatibilidad y ledger productivo mediante control separado; el ledger LAB no acredita producción.

OCR histórico efectivo: unidad `/etc/systemd/system/documental-ocr-worker.service`, usuario `documental-ocr`, WorkingDirectory `/opt/documental-platform/current/workers/ocr-worker`, Python `/opt/documental-platform/venvs/ocr-worker/bin/python`, EnvironmentFile `/etc/documental-platform/ocr-worker.env`. Revalidar propiedades saneadas antes de desplegar; no sustituir por unidad versionada de desarrollo ni cambiar worker con las cuatro aplicaciones.

Variables requeridas por nombre, nunca secretos: `DATABASE_URL`, `JWT_SECRET`, `NATS_URL`, `MS_AUTH_URL`, `MS_DOCUMENTOS_URL`, `DOCUMENTOS_CARGA_SEGURA_2_1C_ENABLED`; R2 `R2_ENDPOINT_URL`/`R2_ENDPOINT` según consumidor, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_REGION`, `R2_FORCE_PATH_STYLE`. Frontend: argumentos arriba. Verificar consumo/configuración efectiva; no copiar roles ni permisos LAB a producción. Auth puede requerir auditoría/último acceso; Documentos requiere operaciones propias del MVP, no convertir el rol RO LAB en rol productivo universal.

## Cobertura

Baseline: árbol completo Enterprise `275e826a561430469d1c0d039010fb47f6edaa8f`, no solo ocho archivos modificados. Inventario reproducible futuro: `git ls-tree -r --full-tree 6a61551420a18a041b732db10b2f56f84b7147b5`. Los manifests históricos parciales no limitan el MVP. Se preservan Finanzas OP/OCOS, calendarios/parser, RH/factura/TEMP, asociación documental/A7F, OCR normal e histórico, bandejas y reglas empresa/cliente existentes. Esto define contenido, no certifica exhaustivamente cada flujo.

Dependencias de construcción: Dockerfiles comprometidos `deployment/docker/Dockerfile.nest` y `Dockerfile.next`, lockfile del árbol exacto, Node Alpine y tooling según registros. No prometer reproducibilidad binaria con tags/herramientas mutables; identidad operativa fijada por manifest digest. No reconstruir en EC2.

RELEASE_MANIFEST_STATUS=CONSOLIDATED_FOR_FINAL_REVIEW_NOT_DEPLOYMENT_AUTHORIZATION.
Gates previos: backup recuperable, baseline efectiva y rollback verificables, plataforma, configuración/esquema compatibles, aprobación PO de ventana y referencias exactas. Ver runbooks.

## Evidencias y límites

Expediente base: `/home/loxi1/projects/evidence/documental-platform-bbti/actions28/`.

- R8B: `/tmp/bbti-enterprise-r8b/result.json`: commit/push, parent/tree, coincidencia de ocho blobs; archivo temporal, conservar en paquete durable antes de publicación documental.
- R9C: `credential-match-r9c-20261016/RESULT.md`, `ghcr-only/verification.json`, cuatro manifests y SHA256SUMS.
- R10B: `build-record-r10b-20261016/RESULT.md`, `records-projection.json`, SHA256SUMS. Extensión ZIP pero formato gzip/TAR OCI; integridad de archivos/blobs validada sin ejecución ni importación Docker.
- R11: resumen oficial del run suministrado en la instrucción PO. No se reconsultaron Actions/GHCR.

Digest del archivo descargado, índice OCI del registro, config de imagen, digest local Docker y manifest GHCR son identidades diferentes. La tabla usa exclusivamente manifests GHCR. El tag del commit acredita referencia publicada en R9C; `latest` no es identidad del release.


---

## Release MVP preparado — 05/11/2026 — aprobación de despliegue PENDIENTE

Acción `MVP_ENTERPRISE_PRODUCTION_RELEASE_CONTROLLED_R1`; continuidad `MVP_RELEASE_RESUME_FROM_SOURCE_MAIN_R1`. Registro definitivo de preparación, no evidencia de despliegue. Prevalece sobre estados preparatorios anteriores del mismo alcance; no borra su historia.

**RELEASE_RECORD_FINGERPRINT=d640bae51d6609703afb1ce91cdc814d52e976d919308afe54109e185e21cd92** (SHA256 del JSON canónico externo `release-record.json`, no un commit Git ni digest OCI).

### Identidades y frontera documental

- FUNCTIONAL_SOURCE_COMMIT=`88edc03136a446308d8b18fa778bdccf6c002be3` — SOURCE main publicado y verificado.
- FUNCTIONAL_ENTERPRISE_COMMIT=`a57c328cbf62de39aa91ed541ae32b449927a5b6` — Enterprise main publicado y verificado.
- CANDIDATE_CONTENT_FINGERPRINT=`39a446582ba5c4f529b97fab965f2fd7676bc7b6bea0e3f2111dd3716f2390fe`; 101 rutas exactas (51 funcionales/50 tests), incluidas las nueve correcciones E2E y sus dependencias.
- BUILD_RUN=`42085042466` ([GitHub Actions](https://github.com/BBTI-SAC/documental-platform-bbti-prod/actions/runs/42085042466)), `SUCCESS`. Los cuatro manifests OCI y sus configs se verificaron por SHA256; la procedencia de BuildKit contiene VCS revision igual al commit funcional Enterprise.
- MANIFEST_SOURCE_COMMIT y MANIFEST_ENTERPRISE_COMMIT son, en cada repositorio, los commits documentales que introducen este RELEASE_RECORD_FINGERPRINT en `docs/31-governance/RELEASE_MANIFEST.md`. Se resuelven exactamente por `git log -1 --format=%H -S d640bae51d6609703afb1ce91cdc814d52e976d919308afe54109e185e21cd92 -- docs/31-governance/RELEASE_MANIFEST.md`, y se fijan en la evidencia de promoción antes del gate PO. No se inserta una SHA autorreferencial imposible dentro de su propio commit. Ambos commits documentales conservan los 101 hashes; NO requieren nuevas imágenes.
- El workflow es manual (`workflow_dispatch`): las imágenes quedan fijadas al commit FUNCIONAL Enterprise anterior; publicar este registro documental no dispara otro build. El checkout productivo futuro se fijará al commit DOCUMENTAL Enterprise, con los mismos contenidos funcionales.
- G3 Finanzas 27/10 ya incorporado en Enterprise `15bcc460ce325ff7493a4b6860a39ce17dbfa364`; no se repromovió como otro candidato. Historia R2 y Actions #28 conservadas. Actions #32/run40519336692 es SUCCESS_REPORTED histórico; no prueba despliegue ni identifica las imágenes de este registro.

### Publicación frente a despliegue

| Servicio | Tag publicado | Digest OCI publicado | Selección productiva |
|---|---|---|---|
| `api-gateway` | `ghcr.io/bbti-sac/documental-platform-bbti-prod/api-gateway:a57c328cbf62de39aa91ed541ae32b449927a5b6` | `sha256:d0e0875318b91512b308add1fbf80d9542239eca1ffc3a32125bd3a29b0f4a12` | Desplegar `ghcr.io/bbti-sac/documental-platform-bbti-prod/api-gateway@sha256:d0e0875318b91512b308add1fbf80d9542239eca1ffc3a32125bd3a29b0f4a12` sólo tras aprobación PO |
| `ms-auth` | `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-auth:a57c328cbf62de39aa91ed541ae32b449927a5b6` | `sha256:398ae9c0c8c7153d4ed5270aea7a9b4d4da4b317cd4bc80b198bbd83b37cc201` | Conservar Auth actual: `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-auth@sha256:e299d52aa019c9d76e37618641ba2bce61b740b2df9c4523e8935e2df4a726b5`; la imagen nueva NO se desplegará |
| `ms-documentos` | `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-documentos:a57c328cbf62de39aa91ed541ae32b449927a5b6` | `sha256:817a2490d1a4a2891da3f0381dde024e118886e4fbb4a8a348fd8bbc6a94a7ab` | Desplegar `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-documentos@sha256:817a2490d1a4a2891da3f0381dde024e118886e4fbb4a8a348fd8bbc6a94a7ab` sólo tras aprobación PO |
| `web-admin` | `ghcr.io/bbti-sac/documental-platform-bbti-prod/web-admin:a57c328cbf62de39aa91ed541ae32b449927a5b6` | `sha256:78db00064093665c89ce60ac6944cc135a5acb652a74d2d8c85e4cd9e8d35691` | Desplegar `ghcr.io/bbti-sac/documental-platform-bbti-prod/web-admin@sha256:78db00064093665c89ce60ac6944cc135a5acb652a74d2d8c85e4cd9e8d35691` sólo tras aprobación PO |

Auth se comprobó expresamente: árbol de código sin cambios entre Enterprise base y commit funcional, paquetes shared/config/database sin cambios y typecheck/build aprobados. Se reconstruyó/publicó por el workflow vigente de cuatro imágenes; se conserva su digest productivo para evitar una recreación innecesaria. El login funcional productivo no se ejecutó en el preflight.

### Inventario funcional inmutable anterior al despliegue

| Ruta | SHA256 |
|---|---|
| `apps/api-gateway/src/common/finanzas-workspace-access.ts` | `578cdbe563c22404b3c77aef6c018e0c24d87863cded39057788eecc3ad68539` |
| `apps/api-gateway/src/documental-v2/documental-v2-gateway.controller.spec.ts` | `6a7391c615a4c28687a3300a053d9eaa523cb5afa146ffa97f7f8d19f8d54e6e` |
| `apps/api-gateway/src/documental-v2/documental-v2-gateway.controller.ts` | `309780211f5a59ca0d443477dd0e03476dc5fccc66a4192716df579cc632aaf3` |
| `apps/api-gateway/src/documentos/documentos.controller.ts` | `3ad0b756800406cb81484e24c7d3331e593e255567d10fde6d479b68e58b6f02` |
| `apps/api-gateway/src/documentos/documentos.financial-exception.spec.ts` | `41c70e6cf08a396908217981f39d24d23af872a1e4dd366653e6dd6f9760036d` |
| `apps/api-gateway/src/documentos/documentos.tmp-documental.controller.spec.ts` | `d85eca1384919afd41f43550285bf1e57922868be1c4a57896ed56c577c0b045` |
| `apps/ms-documentos/src/common/interceptors/api-response.interceptor.ts` | `224e44d64ae7c96f4c357c6551d39f8e6ec6a3c8cee2ee2429fc1fe87faaef72` |
| `apps/ms-documentos/src/common/interceptors/request-logger.interceptor.spec.ts` | `47538712c16b1a44bdec2364dde201c3b2a1f4a9bf6bb1eea8f948adf27ec54f` |
| `apps/ms-documentos/src/common/interceptors/request-logger.interceptor.ts` | `cfcda4726441c1edb5f75245907b6967cfc016daf4981d4764ea11bf6bd2ece6` |
| `apps/ms-documentos/src/documental-v2/finanzas/grupo-financiero.spec.ts` | `03f9849209586ec64304150ceeafbad8f61df902302d39d7af1439f4bcb9b1e8` |
| `apps/ms-documentos/src/documental-v2/finanzas/orden-pago.controller.spec.ts` | `978bb23089bcf80d581d7615383e018a420916971c3775b9acf748ed6adba6d9` |
| `apps/ms-documentos/src/documental-v2/finanzas/orden-pago.controller.ts` | `575d0c0b0fdad14913424390e67b43cf505ae8e6b82b02a0c07cff7030a4a2e0` |
| `apps/ms-documentos/src/documental-v2/finanzas/orden-pago.dto.ts` | `1a83fcd00ad555e0dad8cff8bc4c7742bfa744e10079338dcb303b7318f60d0b` |
| `apps/ms-documentos/src/documental-v2/finanzas/orden-pago.excepcion-finanzas.spec.ts` | `dd060c87b05d5a0e26f6e5c7d8a61b63519eafee70d68013895883903f6188bf` |
| `apps/ms-documentos/src/documental-v2/finanzas/orden-pago.observar-pendiente.spec.ts` | `4a559ec91b909cd2607d21cd695d17bba4a2815d9575fd6c72e82f977ca542d4` |
| `apps/ms-documentos/src/documental-v2/finanzas/orden-pago.service.spec.ts` | `e490d07698cc14eeb22618714f5fea4988a1b8586c4aaafa87da05c3572fc461` |
| `apps/ms-documentos/src/documental-v2/finanzas/orden-pago.service.ts` | `0b8d3d4e68572fff65b3876941d067680a95ef7e709473be2baa8cecdde0ca4e` |
| `apps/ms-documentos/src/documental-v2/grupo-factura-documento.repository.ts` | `4fcf59750ef3cfc574ec26773ea4cd0b017c5ce20ff688e8fe4ea97a9cdbafa3` |
| `apps/ms-documentos/src/documental-v2/use-cases/asociar-documento-principal-v2.recreacion.spec.ts` | `cbca6ad970278a2307b527abbc39d4f66cb6437c1e78a1b0b5c95960ad5177af` |
| `apps/ms-documentos/src/documental-v2/use-cases/orquestar-confirmacion-documental-v2.usecase.ts` | `0dc0290e33616847b9dbf36ca46685d0e4424dcacc0545f3ddde6bae17675f59` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.compensation.spec.ts` | `ee5e1c49e21c251db5bd213d12c4bbf0bc1679acfbad5bc9e86639d165246910` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.compensation.ts` | `6fbac106f8912df618839636a11c60fd147283ee1025ae7defcc1fea84c898cc` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.constants.ts` | `fe47e34f99a3cdcfee4caea73ed11083b1ccd5dd02e236c44c714579eb15db96` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.fingerprint.spec.ts` | `5e686b90353241bd1b3030621fd18267353e01f45775f469868d3f744252af4f` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.fingerprint.ts` | `23491110d05f5ff5df567cea2b2b685af48440fece6ac0bcb9b1099e665a9bcf` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.p3-commit-boundary.spec.ts` | `ae99a3abc35145dae32fb2de76ef5f2a12fba7c0ebb0ad2e7f720ef09635e078` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.p3-service-boundary.spec.ts` | `466d0e1d0b092c3d0b6fa5de5b71d328e6ef444d562a25a0faa36f22630674e2` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.p3-terminal-atomicity.spec.ts` | `f421bb4694ed9442353acaf941f466bf2875f3ed8e0a0b22b3cfecd25960e840` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.persistence.spec.ts` | `672b67699168a92662c1cfb7c33c2238df4cc7e0de3604ba149db8a2ead3782a` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.persistence.ts` | `cfcb7c7f24fb7cf19db723cdba989b1a2c2c44dacfb4f7344da701f615947229` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.repository.spec.ts` | `18136737c05711b1069b5098b3a81fb8320aef16b18b0ebda25c2751ea4f7811` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.repository.ts` | `69578173f9ccdeafd5a34c841ea046f5e12c1d72ea015c201d296526ddcd2a77` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.safe-put.spec.ts` | `23b13710eaa48d98e15fa73c1c67fff2b2854063d7637b59bd3e23d5164228b6` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.service.spec.ts` | `3ceb84b4c75a97942d39baee9d91e5367f8666e791d0da372b6a211b9c803fca` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.service.ts` | `0a22ba3060bb966c1d6915582f18fe1b6643b4ee54dbb8ccb4ea165a14abd4ce` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.storage.spec.ts` | `29da0baea5856c03e1f78cafacdba395ce3d8ec90055215df2ddaf0d7761c9ee` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.storage.ts` | `f5fa0e337e87a90982843c62ab99055afbe69780c7cf842ba4cfeda0f06adf0e` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.types.ts` | `77cd674d127770767912fc73d1e46a6a26d32dc27df453e1ee7211210db15f64` |
| `apps/ms-documentos/src/documentos/carga-segura/http/carga-segura-http.filter.ts` | `76753a7bf8e9f8dad044679dadde9da456f3e98750e8b8d8f011cb89f6d2d32a` |
| `apps/ms-documentos/src/documentos/carga-segura/http/carga-segura-http.validation.ts` | `0a7b3733ab3f57384cc4fd45162f3a453cc89028d6a7ac522734fb730a6e228f` |
| `apps/ms-documentos/src/documentos/documentos-upload.service.spec.ts` | `f8d15f7bde01477c89f0555fd8489efcca473f81f972520680ddc9438079c848` |
| `apps/ms-documentos/src/documentos/documentos-upload.service.ts` | `4c021127430920b14229f098fd1867ab5d833790070ed33f54a02b51bfe5d2a8` |
| `apps/ms-documentos/src/documentos/documentos.controller.ts` | `80bd382bc8eabfa60f10038f32e1e27b7a2982d0c6aa482aabb3b20469961de0` |
| `apps/ms-documentos/src/documentos/documentos.module.ts` | `2da347489503c14c0a9750db86c16b431add1f21daac8017ef3e95b9a699c795` |
| `apps/ms-documentos/src/documentos/documentos.op-observacion.spec.ts` | `890676eb9e6ee0ed8bcab766fb00ed2504f842d2f9c1e4111d240cb1ab93d0cb` |
| `apps/ms-documentos/src/documentos/documentos.recovery-confirmacion.spec.ts` | `bb84471026c8c3d718d7eee811c93f5c9342171f88d70946b68b2e011f1eeb58` |
| `apps/ms-documentos/src/documentos/documentos.repository.tmp-materialization.spec.ts` | `70403c3ba91eaad4934bf1628a41ad775a1ee0418be3b47a12c107d7880cd5ad` |
| `apps/ms-documentos/src/documentos/documentos.repository.ts` | `037c04e921d925664439b94d37f784ed9b28a4136b871d72b60b44739b8306f7` |
| `apps/ms-documentos/src/documentos/documentos.service.ocr-coalescing.spec.ts` | `6817a4026bb6e31b19e9b161b89ed5f2c3614fb514208f2e03f57bb4af4ec6ee` |
| `apps/ms-documentos/src/documentos/documentos.version-context.controller.spec.ts` | `4997afd6a0caafd688713dd16a6311ea5e8728ce53369662a5328806214532a6` |
| `apps/ms-documentos/src/documentos/factura-temp/factura-temp-materialization.repository.ts` | `9da7a2fd504a9b13d5169fc38e15e5719cbc0cc70fad310855d6f33b5f32b43c` |
| `apps/ms-documentos/src/documentos/factura-temp/factura-temp-materialization.service.spec.ts` | `9aff36a344b83804304d0963a1902ed3dd365ae9cdbc00bb59512f9fde58785e` |
| `apps/ms-documentos/src/documentos/factura-temp/factura-temp-materialization.service.ts` | `7bb274700179c5367921fb630a8667fa7481501e74bad5001be1f63ebd9e58e4` |
| `apps/ms-documentos/src/documentos/orden-pago/orden-pago-archivo.reemplazo.spec.ts` | `a44ddc5a791ea19b20c45a2286e1751b24006226fbf890980ab8ff41586becda` |
| `apps/ms-documentos/src/documentos/orden-pago/orden-pago-archivo.service.spec.ts` | `134d20afb4c6013b7b9068f27508033eeb82556865536b61926285feba85987a` |
| `apps/ms-documentos/src/documentos/orden-pago/orden-pago-archivo.service.ts` | `a1bf2d794c9aac43c2467c7a458a102ddd39894815ceef85cbe72b0b0843115c` |
| `apps/ms-documentos/src/documentos/orden-pago/orden-pago-fecha-emision.spec.ts` | `86427a255d634c27e53121b97af3ece96742cd0eac7c7ed93fcabd9232ae1129` |
| `apps/ms-documentos/src/documentos/orden-pago/orden-pago-fecha-emision.ts` | `ccc927515ee7aca80eb08b7ed0170575c470301821c83edeb8f33dd9a4d64097` |
| `apps/ms-documentos/src/documentos/periodo-documental-r2.fecha.spec.ts` | `f927db7f2f223f40fea869086ffa6717ff89d2ead0f289bb3942c74df2793778` |
| `apps/ms-documentos/src/documentos/periodo-documental-r2.fecha.ts` | `3433d3d6eb7cab66badb5003c3e4408a5842109eb248b690baa141e452b952c9` |
| `apps/ms-documentos/src/documentos/periodo-documental-r2.repository.spec.ts` | `e5367e6b1c395c94aff0c07292c92b31239c860a454391a239057ea165bb0f54` |
| `apps/ms-documentos/src/documentos/periodo-documental-r2.repository.ts` | `6b333176fd62588fc611ea1fabfcbbdf36369157340b724f6cf3be5ef5637366` |
| `apps/ms-documentos/src/documentos/periodo-documental-r2.resolver.spec.ts` | `3878294257f8431e0fd1dbdc52801201de979513de2dd4b5cc76c394ae152990` |
| `apps/ms-documentos/src/documentos/periodo-documental-r2.resolver.ts` | `3f566743bd16a589fbb60c5bdd2a3dedc71345609f732b0c0662024a09936fbb` |
| `apps/ms-documentos/src/documentos/r2-source-closure.spec.ts` | `e04a89ef52dfc2a6cdc97a31f84e868ad5aec09ae7577fafc3d8971812b7e088` |
| `apps/ms-documentos/src/documentos/recibo-honorario-temp/recibo-honorario-temp-materialization.repository.spec.ts` | `992fad138ff21f2850fdf6d1199d7b57182d73c1619fb569a4eea4084f41aea5` |
| `apps/ms-documentos/src/documentos/recibo-honorario-temp/recibo-honorario-temp-materialization.repository.ts` | `d646ececf6ad1a9cf43a6f86cfcb1a54dde5f8a69d7eacc53b22dff3cd904c92` |
| `apps/ms-documentos/src/documentos/recibo-honorario-temp/recibo-honorario-temp-materialization.service.spec.ts` | `1e9d3068abe685bccb5aa19f68eb117c21df66d55b40da24ac04dbcbe35cf060` |
| `apps/ms-documentos/src/documentos/recibo-honorario-temp/recibo-honorario-temp-materialization.service.ts` | `840c274491ec35a81dc91a58835d27cabdb3e40ae0be046fee9b7ba4b66d7e14` |
| `apps/ms-documentos/src/documentos/tmp/duplicate-document-origin.ts` | `3b413a89b08c05acec01a74401496b8a4e7baf311a61bf769d9f97a328dbfd5d` |
| `apps/ms-documentos/src/documentos/tmp/tmp.controller.ts` | `76432ced40077d81d599d52e4bf664641f1630582471eb64b05b147d56e804fb` |
| `apps/ms-documentos/src/documentos/tmp/tmp.documental.spec.ts` | `02e8cf26591ccdd7708af296f230b5cc304d241f4ba9508b81e4c8103a28c82e` |
| `apps/ms-documentos/src/documentos/tmp/tmp.overwrite-recovery-closure.spec.ts` | `77b1bd97d72dcab62f55833fcb0313698b50672489ad05d114fe7e59e16d8a73` |
| `apps/ms-documentos/src/documentos/tmp/tmp.regularizacion-expiry-g2.spec.ts` | `f154a8b51c6e3cce2a819d2ea65e53361a9b476e9077e3255b26d1059f4899c4` |
| `apps/ms-documentos/src/documentos/tmp/tmp.repository.spec.ts` | `8787aa28fe05459cc842d5d1035d41c002ef29a58f4f0ca66d4e6f3dd1c5fdd4` |
| `apps/ms-documentos/src/documentos/tmp/tmp.repository.ts` | `9159aeffa2fa7d13423351be833ff757a370aed8a6ea8041f6d2f8be510c365c` |
| `apps/ms-documentos/src/documentos/tmp/tmp.service.spec.ts` | `caae10d34cde12332ae339725f15f57e6170d316d8188615c2b7a086ee23f348` |
| `apps/ms-documentos/src/documentos/tmp/tmp.service.ts` | `8053e089f4afc614c1b1f2d3ff4307693b3736644c04c05e2d070d14738d07eb` |
| `apps/ms-documentos/src/expedientes/expedientes.controller.ts` | `dc3e2137287a70ad3e30f32df1f6f75e0328b48d3f1ae73e1aeb92747b0752b3` |
| `apps/ms-documentos/src/expedientes/expedientes.repository.revision-contable.spec.ts` | `ad7f4025cd93f08a585565dea3b0e1800ddd59ec99b3a043bb19082a5422bc37` |
| `apps/ms-documentos/src/expedientes/expedientes.repository.ts` | `87597bfef511f4ccc60c044bf026492c1315bc9a2aff9018d6cb2ae890ed4b97` |
| `apps/ms-documentos/src/expedientes/expedientes.service.ts` | `e9b958b9d9797319b8fcb95421fed2c0b2848aa2121462b9322293f15e5f0012` |
| `apps/web-admin/src/components/almacen/AlmacenBandeja.periodo.test.cjs` | `df9964efe52b7df0ce0d39a904f681ac8bd803610c9d1a01a14bc8b1bed11667` |
| `apps/web-admin/src/components/almacen/AlmacenBandeja.tsx` | `7b9b726941c1d7537582e4a1f4167adac16b6c2cf9b0b8bf51a16c9fa96bd645` |
| `apps/web-admin/src/components/almacen/AlmacenExpedienteEditor.focal-corrections.test.cjs` | `cec9a94833d15fd2e007783439d48b455e35adfabef671fbe56fb9c2a3672a96` |
| `apps/web-admin/src/components/compras/CompraExpedienteEditor.tsx` | `13b901f3a9880a90096bab1b0f07025a1c7df24169490bfdf3d261a030bac724` |
| `apps/web-admin/src/components/compras/Compras.temp.test.cjs` | `e4eb5376279755b25c5466322d9e5cc8eb786e1b7e6d83eedc42961fbcf89caf` |
| `apps/web-admin/src/components/compras/NuevoExpedienteWizard.tsx` | `98b64edcb0f638b2e3fd7fd44fbbbf1021cdfd3da031c03fe8e5dc4f3bdc21fd` |
| `apps/web-admin/src/components/finanzas/FinanzasDocumentoPrincipalOperativoCard.grupo.test.cjs` | `8bb72b74fdf0da8dd1fe346506c25bf515c9a834fe1d5ece2f7a5415cbc7477d` |
| `apps/web-admin/src/components/finanzas/FinanzasDocumentoPrincipalOperativoCard.tsx` | `b2ebc552524b473d4003ae5b6f5f267a0faa690002cfff1f259e41e3b80990b4` |
| `apps/web-admin/src/components/finanzas/FinanzasExpedienteEditor.tsx` | `9dacb2772139c79149774a2643a70a7ca4c2c0dcfc6fb32165ef64b70ae841a4` |
| `apps/web-admin/src/components/finanzas/FinanzasExpedienteView.tsx` | `71d30a4fc1abffbca445a4baefe654b65b9bc05f93c6e59046ca9a7bc53db9ae` |
| `apps/web-admin/src/components/finanzas/FinanzasGrupoFacturaPagoPanel.tsx` | `a089d63a72f5f4a89e6b60d73dae06efc1f052fe86d92e0d1214a87990ac2bbd` |
| `apps/web-admin/src/components/finanzas/OrdenPagoAdjuntarPagoView.payment-support.test.cjs` | `7d1a6b0ebb63525cb379254a90821c34e8d1faa4b9e1d3bbcab8d12ad528c3f4` |
| `apps/web-admin/src/components/finanzas/OrdenPagoAdjuntarPagoView.tsx` | `576fa265851fb5e4143a450aabbb0e876eadd083b85bd58707125b9612199927` |
| `apps/web-admin/src/components/finanzas/RegularizarOrdenPagoModal.temp-recovery.test.cjs` | `f3cf81ec698f075f0cdaaa2aad139b857c456ed75d12ef93efd5c4a603e5856f` |
| `apps/web-admin/src/components/finanzas/RegularizarOrdenPagoModal.tsx` | `a693bc3e15d359f78350bf6122fb1b2194a83746b3f0868c42d0c6cbc4bcc5d3` |
| `apps/web-admin/src/lib/auth-storage.finanzas-excepcion.test.cjs` | `76bff1482a4c3cc424f26d7716059c2a0f9c92a78ac0c743dd35c89ba320f097` |
| `apps/web-admin/src/lib/auth-storage.ts` | `333497a8b083cd6ccc2119c24da48a4fb95191e3c42e8ee38cb9fbc8f079cca6` |
| `apps/web-admin/src/services/carga-segura.temp.test.cjs` | `86c9ce92493bc33b3fa9ba6e3c2537c50238a0f95f1baa35e9f5a458d51e3eae` |
| `apps/web-admin/src/services/carga-segura.ts` | `63e036dab99441bf558459ac12cb7948d333906a5270f34b7368294fb016cde6` |

Fuera del candidato: secretos y configuración productiva/LAB; tres ajustes Auth/NATS exclusivos del LAB; dos .bak; auxiliares, Dockerfiles/toolchain y utilidades de diagnóstico. Los 48 dirty del checkout original SOURCE se preservan íntegros; la integración se hizo en worktree main limpio y aislado. No se copiaron commits backup completos. Los paquetes compartidos/lockfile existentes se conservan.

### Aceptación y pruebas

PO_FUNCTIONAL_ACCEPTANCE=RECORDED: el PO validó en navegador Compras OC/OS; Almacén Guía/NI/adjuntos/versiones; ambos orígenes de sustentos; Finanzas/observación de duplicado; regularización Factura/RH; Contabilidad; preview; persistencia y recuperación OCR, sobre MinIO LAB. No es aceptación productiva ni de R2 DEV.

Backend LAB real PASS_FOR_EXECUTED_SCOPE: nueve archivos íntegros por bytes/hash; preview firmado MinIO; OP45 pagado250/saldo150 antes/después de observar duplicado; confirmación duplicada409; una auditoría859 y ningún vínculo financiero del documento observado146. Los 101 contenidos pasaron 275 tests focales/13 suites en SOURCE aislado y 275 tests/13 suites en Enterprise, con mocks donde corresponde; no se suman como 550 casos únicos ni sustituyen la prueba real. Typechecks productivos Gateway/Auth/Documentos/Web PASS; builds locales Enterprise de cuatro apps y dependencias PASS.

GLOBAL_TYPECHECK=KNOWN_FAILURES: exactamente los mismos 16 errores de tests (13 de aridad,1 unknown,1 cast SQL mock,1 proyección), sin errores nuevos. Tres errores afectan archivos candidatos cuyos54 casos Jest pasan. No se ocultaron los fallos ni se declara PASS global.

OCR/TEMP: OCR real LAB y asociación/reutilización por archivoId acreditados; fallos inducidos, callbacks tardíos y todos los estados parciales/concurrentes TEMP/fencing no acreditados E2E. Se conservan reintentos, identidad, CAS/fencing y estados terminales; recuperación real PUT_STARTED sin nuevo PUT en operaciones148/149; PRE_PUT no ampliado. Sólo eliminación nativa de TEMP sintético propio después de materialización; fixtures finales retenidos.

### Preflight productivo READ_ONLY y límites R2

- EC2 `ip-172-31-8-212` / `34.235.203.61`; checkout `main` limpio en `d60b6af89a99e6a4bdb2a48e7d6891d7ee4b59ac`. Seis contenedores activos; OCR systemd active/running, NRestarts0. Sin reinicios ni cambios EC2.
- RDS endpoint verificado, base `gestion_documental`, TLS activo; transacciones explícitas READ ONLY sobre metadatos. Relaciones/columnas requeridas presentes,49 permisos de tabla comprobados y secuencias necesarias autorizadas. Árbol packages/database idéntico al candidato; sin archivos de migración nuevos ni migraciones ejecutadas. No se leyó ni modificó información financiera.
- Health Documentos200, PostgreSQL/NATS up. R2 Cloudflare HEAD bucket200 mediante el adaptador configurado; sin uploads, borrados, movimientos, GET de documentos de negocio ni escrituras R2.
- Carga segura habilitada en producción. AUTH_NATS_NAMESPACE y OCR_REQUEST_SUBJECT sin override LAB; sujeto estándar OCR `ocr.procesar-archivo` preservado. No copiar `dev.source.auth`, `lab.ocr` ni MinIO a producción.
- Disco libre135482331136 bytes; memoria disponible6604 MiB; x86_64 compatible con manifests linux/amd64 verificados.
- R2_COMPATIBILITY=PARTIAL: la lectura de conectividad no acredita PUT condicional, checksum, materialización o E2E real en R2. R2_DEV=NOT_ACCREDITED; aceptación LAB=MINIO. No se declara validación funcional productiva ni de OCR productivo por el estado activo del worker.

### Plan exacto, rollback y autorización

PO_PRODUCTION_DEPLOYMENT_APPROVAL=PENDING. RELEASE_STATUS=PREPARED. EC2_DEPLOYMENT=NOT_EXECUTED; PRODUCTION_SMOKE_TESTS=NOT_EXECUTED. No cambiar producción antes de la aprobación independiente del PO.

Tras aprobación: revalidar identidades; sincronizar checkout con el commit documental Enterprise acreditado; conservar EnvironmentFile, puertos, redes y configuración; crear exclusivamente `/home/ubuntu/releases/documental-platform-bbti/mvp-42085042466-a57c328c` y overrides revisados; descargar las tres imágenes por digest y recrear secuencialmente ms-documentos, api-gateway y web-admin con Compose proyecto docker, base `deployment/docker/docker-compose.production.yml`, override de release y `--no-deps --pull never`. Mantener ms-auth en su digest anterior, NATS/Traefik/OCR/RDS/R2 intactos. No construir en EC2, no down global, no migraciones rutinarias ni limpieza. Smokes previstos de salud/readiness, API/UI y lecturas funcionales mínimas; cualquier escritura productiva adicional requiere alcance explícito.

Rollback de ESTA release: restaurar checkout anterior `d60b6af89a99e6a4bdb2a48e7d6891d7ee4b59ac` y las referencias productivas actuales siguientes, conservando configuración y datos. El archivo histórico rollback.images.yml (hash5232...) apunta a un release aún anterior y NO es el rollback seleccionado para esta promoción. Las cuatro imágenes actuales están cacheadas e inspeccionadas en EC2; el override actual release.images.yml coincide con estas referencias y SHA256 `6895811e0dacdd2e0a22f4b34898e827a804e6a62fe9f03ba4c00d803651e07a`.

- `api-gateway`: `ghcr.io/bbti-sac/documental-platform-bbti-prod/api-gateway@sha256:4ba59c185f52d308cffd163179819b26bbfa4b8b27968be1864c65eccb11ec0a`
- `ms-auth`: `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-auth@sha256:e299d52aa019c9d76e37618641ba2bce61b740b2df9c4523e8935e2df4a726b5`
- `ms-documentos`: `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-documentos@sha256:949f9510bdc00c03842bb1218ffa817f941076d5eebc3bfa700a5a355ee7541f`
- `web-admin`: `ghcr.io/bbti-sac/documental-platform-bbti-prod/web-admin@sha256:bab1a81e88262ac89d0c15bef87f20e1e80c6e5f1d370693e3f562fcf6ff49ad`

Ante falta de salud/errores materiales: detener nuevas operaciones, preservar evidencia e identidades y aplicar exclusivamente el rollback aprobado de servicios; nunca revertir automáticamente datos financieros o borrar objetos R2. El rollback local preparado replica el runtime actual, no referencias históricas supuestas. No se ejecutó rollback aquí.

Evidencia: `/home/loxi1/bbti-evidence/controlled-production-release-r1/` contiene state.json, release-record.json, ghcr-images.json, manifiestos/configs verificados por digest, build-run.latest.json, logs de checks/builds/tests, production-preflight.json, production-schema-compatibility.json, production-rds-and-sequences.json, overrides preparados localmente y binding de commits documentales. Es evidencia externa, no otro manifest rector.


---

## Evidencia de ejecución productiva — 05/11/2026

**EXECUTION_RECORD_FINGERPRINT=60feefbf4227f3fd7910a06605636085e034ef6c25aabe982455f47f80f81e65**. Corresponde al registro previo `d640bae51d6609703afb1ce91cdc814d52e976d919308afe54109e185e21cd92` y a su inventario inmutable de 101 rutas/huella `39a446582ba5c4f529b97fab965f2fd7676bc7b6bea0e3f2111dd3716f2390fe`. Esta sección sólo añade ejecución; no modifica inventario, código, digests aprobados ni pruebas históricas.

- PO_PRODUCTION_DEPLOYMENT_APPROVAL=APPROVED, por orden directa del PO. RELEASE_STATUS=DEPLOYED. EC2_DEPLOYMENT=PASS. RELEASE_ACCEPTED=NO.
- FUNCTIONAL_SOURCE_COMMIT=`88edc03136a446308d8b18fa778bdccf6c002be3`; FUNCTIONAL_ENTERPRISE_COMMIT=`a57c328cbf62de39aa91ed541ae32b449927a5b6`. Manifest previo SOURCE=`b1bd90a8e9c376c068d96c3055f27f494eee0442` / Enterprise=`da709acb84e23b0ff8062007f9e57c1646a05d26`.
- Checkout EC2 en la recreación: `da709acb84e23b0ff8062007f9e57c1646a05d26`, main limpio. La sincronización documental posterior sólo puede avanzar al commit que introduce esta sección, sin cambios funcionales ni recreaciones; su identidad se fija en el binding de evidencia y se resuelve mediante Git -S de este EXECUTION_RECORD_FINGERPRINT. No se generan builds documentales ni SHA autorreferenciales.
- Host `ip-172-31-8-212` / `34.235.203.61`. Recreación secuencial UTC `2026-11-05T19:14:54.416142+00:00` → `2026-11-05T19:15:29.573362+00:00`: ms-documentos, api-gateway, web-admin. Cada servicio pasó salud antes del siguiente.

| Servicio actualizado | Referencia efectiva verificada |
|---|---|
| `ms-documentos` | `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-documentos@sha256:817a2490d1a4a2891da3f0381dde024e118886e4fbb4a8a348fd8bbc6a94a7ab` |
| `api-gateway` | `ghcr.io/bbti-sac/documental-platform-bbti-prod/api-gateway@sha256:d0e0875318b91512b308add1fbf80d9542239eca1ffc3a32125bd3a29b0f4a12` |
| `web-admin` | `ghcr.io/bbti-sac/documental-platform-bbti-prod/web-admin@sha256:78db00064093665c89ce60ac6944cc135a5acb652a74d2d8c85e4cd9e8d35691` |

Auth conservó `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-auth@sha256:e299d52aa019c9d76e37618641ba2bce61b740b2df9c4523e8935e2df4a726b5` y el mismo contenedor. NATS y Traefik conservaron IDs; OCR systemd conservó MainPID 425185, active/running y NRestarts 0. El archivo de configuración productivo conserva tamaño, modo y timestamp exacto; no se leyeron ni imprimieron sus secretos. Se usó --env-file existente para preservar interpolación/labels y --no-build --no-deps --pull never para impedir builds o recreaciones por arrastre.

### Verificaciones reales y límites

- Documentos health 200, PostgreSQL/NATS up; Gateway health 200; Web login 200. HTTPS público login/Compras/Almacén/Finanzas y API health/readiness200. La ruta financiera protegida sin sesión devuelve401. Auth health 200, PostgreSQL/NATS up. No se efectuó login ni se fabricaron tokens.
- Lectura de mantenimiento del OC existente: archivo467/documento472; preview nativo 200; GET R2 del bucket configurado 200; 53.514 bytes PDF, SHA256 coincide con PostgreSQL. Workspace documental y consulta contable nativos 200. Son lecturas técnicas autorizadas mediante SSH, NO acreditación de los seis flujos autenticados de navegador.
- Incidencia preservada: archivo474/documento481 referencia un bucket distinto del configurado y devuelve403 AccessDenied. El mismo resultado se reprodujo con SDK 3.1073.0 y fuente de preview idéntica en las librerías del Auth anterior conservado. No se hizo rollback completo como prueba A/B. La referencia histórica no se modificó; la lectura del bucket configurado es un caso de control separado, no sustituye este fallo.
- R2_PRODUCTION_VALIDATION=PARTIAL: lectura e integridad del caso configurado PASS; no se probaron uploads, PUT condicional, checksum de escritura o materialización productiva. OCR_PRODUCTION_VALIDATION=PARTIAL: worker activo/preservado; no se emitieron trabajos. Persisten límites OCR/TEMP y 16 errores globales de tipado previamente documentados.
- PRODUCTION_SMOKE_TESTS=PARTIAL. No se acreditaron lecturas funcionales autenticadas de Finanzas/regularización ni aceptación integral de navegador; falta sesión/validación PO correspondiente. No declarar RELEASE_ACCEPTED por salud/HTTP200 o por aceptación LAB previa.

### Incidencias de control y contingencia

Antes de recrear servicios, dos comprobaciones detuvieron preparación: timestamp de nanosegundos redondeado 95 ns en transporte JSON (archivo conservaba ctime/mtime de septiembre) e ID Docker expuesto como índice OCI en lugar de config digest. Se corrigieron únicamente los verificadores externos, manteniendo comparación exacta y la cadena OCI aprobada. No se cambiaron funcionalidades, config o imágenes para forzar PASS.

ROLLBACK_EXECUTED=NO. El caso 403 histórico no presentó evidencia de regresión del despliegue; los tres servicios y el caso R2 configurado pasan. El rollback preparado conserva los cuatro digests anteriores verificados; no se usó el rollback histórico de una versión aún más antigua. No hubo migraciones, escrituras financieras sintéticas, borrado/movimiento/escritura de objetos R2 ni trabajos OCR inducidos.

Aceptación productiva: PENDING_PO_AND_AUTHENTICATED_FUNCTIONAL_VERIFICATION. Mantener abiertos el acceso a la referencia histórica474 y las verificaciones no ejecutadas; no modificar datos para cerrar artificialmente el release.

Evidencia externa: `/home/loxi1/bbti-evidence/controlled-production-release-r1/`, execution-record.json, production-postdeploy.json, production-configured-storage-read.json, production-r2-preview-investigation.json, deployment-prepare.log y deployment-rollout.log. Esta actualización sigue SOURCE main → Enterprise main y no altera los 101 contenidos ni dispara otra publicación GHCR.

---

## Aceptación funcional productiva del PO — 05/11/2026

ACTION=MVP_PRODUCTION_ACCEPTANCE_DOCUMENTARY_CLOSURE_R1

PO_FUNCTIONAL_ACCEPTANCE=APPROVED. RELEASE_STATUS=ACCEPTED_WITH_OBSERVATIONS. Autoridad: declaración expresa del Product Owner recibida el 05/11/2026. Este registro aditivo actualiza el estado posterior a la ejecución; conserva los registros históricos de aceptación pendiente sin reescribirlos.

### Evidencia funcional declarada por el Product Owner

| Frente | Resultado declarado | Alcance comunicado por el PO |
|---|---|---|
| Compras | PASS_PO | Carga TEMP en `data-prod/documentos/tmp/` y promoción definitiva a `data-prod/documentos/2026/05/BBTI/`. |
| Almacén | PASS_PO | Carga y validación de Guía. |
| Finanzas / Regularización | PASS_PO | Carga TEMP y promoción a la carpeta definitiva correspondiente bajo `data-prod/documentos/2026/`. |
| Contabilidad | PASS_PO | Visualización de los registros incorporados desde los demás módulos. |

Las rutas y resultados anteriores son evidencia declarada por el PO, no pruebas automatizadas nuevas ni inferencias a partir de healthchecks. Se conservan literalmente las rutas comunicadas, sin reinterpretar su período documental. Esta intervención no ejecuta cargas, materializaciones, operaciones financieras ni validaciones E2E adicionales. Las verificaciones técnicas previas y sus límites permanecen en la sección de ejecución.

### Observaciones abiertas preservadas

1. Recuperación OCR tardía no acreditada mediante E2E productivo.
2. Expiración TEMP no verificada en producción.
3. Referencia histórica R2 con HTTP 403: archivo474/documento481; sin modificar referencias, objetos, permisos ni credenciales.

La aceptación con observaciones no declara cerrados estos tres puntos ni amplía el alcance de las pruebas técnicas.

### Identidades y trazabilidad conservadas

- Inventario funcional: 101 rutas; huella `39a446582ba5c4f529b97fab965f2fd7676bc7b6bea0e3f2111dd3716f2390fe`; sin modificaciones.
- SOURCE funcional: `88edc03136a446308d8b18fa778bdccf6c002be3`. Enterprise funcional / origen de imágenes: `a57c328cbf62de39aa91ed541ae32b449927a5b6`.
- Registro de ejecución publicado: SOURCE `8477adef4393b8e0a8ef2eee3a2e25cb8c19020d`; Enterprise `a8899cc0108292e0decceb69b48e0eabb5a33dc7`.
- ms-documentos conserva `sha256:817a2490d1a4a2891da3f0381dde024e118886e4fbb4a8a348fd8bbc6a94a7ab`.
- api-gateway conserva `sha256:d0e0875318b91512b308add1fbf80d9542239eca1ffc3a32125bd3a29b0f4a12`.
- web-admin conserva `sha256:78db00064093665c89ce60ac6944cc135a5acb652a74d2d8c85e4cd9e8d35691`.
- ms-auth conserva su digest productivo anterior `sha256:e299d52aa019c9d76e37618641ba2bce61b740b2df9c4523e8935e2df4a726b5`.
- Rollback e identidades anteriores permanecen en las secciones precedentes. No se reconstruyen imágenes ni se recrean contenedores por esta aceptación documental.

Publicación exclusivamente documental SOURCE main → Enterprise main. Sincronización EC2 limitada al manifest, con revalidación de identidades de servicios, OCR y metadatos de configuración antes/después; ningún cambio de runtime autorizado por esta sección. Los SHA de este registro se resuelven por Git mediante su ACTION y quedan fijados en `acceptance-documentary-closure.json` de la evidencia externa `/home/loxi1/bbti-evidence/controlled-production-release-r1/`, evitando referencias SHA autorreferenciales.


---

## Integración SOURCE del producto validado en LAB3005 — 07/11/2026

Acción: `INTEGRATE_LAB3005_PRODUCT_TO_SOURCE_R1`. PO autorizó la integración y publicación SOURCE exclusivamente. **Enterprise pendiente; imágenes nuevas pendientes; producción NO desplegada por esta acción.** La aceptación productiva MVP del 05/11/2026 permanece `ACCEPTED_WITH_OBSERVATIONS`: sus 101 archivos, commits, digests, rollback, historia R2, G3 Finanzas y Actions #28/#32 se conservan íntegros. No se infiere despliegue a partir de CI.

### Identidades y alcance integrado

- SOURCE main base: `65492bb0a6f2b70bf62b28b54677ba0ad273592d`.
- Commit funcional SOURCE: `1ebdbf4f82ec3cae84b6a6caafc979353af2172a` — 26 rutas (17 implementación, 9 pruebas), inventario SHA256 abajo.
- Commit separado de soporte DEV: `ae478918e4ae7241a2944c2c776a9e486d807648` — únicamente los proveedores NATS de Gateway/Documentos y `auth.nats.controller.ts` de Auth.
- El commit documental que incorpora esta entrada y la publicación SOURCE se identifican externamente en `/home/loxi1/bbti-evidence/integrate-lab3005-to-source-r1/`, evitando autorreferencia circular.
- Enterprise main conocido localmente: `44340e491f9b68952978320c30bf2227000fb6bc`. Incorporación de este producto: **PENDING_AUTHORIZED_ENTERPRISE_INTEGRATION**. No copiar el manifest SOURCE sobre Enterprise: sus historias son deliberadamente distintas y la incorporación deberá ser aditiva.
- Nuevos digests GHCR, ejecución CI y despliegue EC2: **PENDING_NOT_EXECUTED**. Las identidades productivas y rollback anteriores siguen como referencia histórica acreditada, no como nuevas imágenes.

El producto incluye OCR OC/OS comprador/proveedor, corrección manual del modal y sugerencia explícita de razón social, contexto TEMP nuevo frente a edición, Compras UX/período/búsqueda local y Almacén/período/normalización de fecha de factura. No cambia APISPERU, esquema SQL ni contratos de otros extractores. Se excluyen secretos, `.bak`, dependencias, builds, adaptadores efímeros y evidencias locales.

El soporte DEV conserva `auth.*` por defecto y habilita `dev.source.auth.*` únicamente mediante configuración explícita idéntica y previa al registro de handlers en los tres procesos. Rechaza namespaces vacíos o inválidos. No incorpora endpoints, credenciales ni subjects DEV como configuración productiva. Es soporte optativo de desarrollo, separado del commit funcional.

### Evidencia de validación

El PO declara completado satisfactoriamente el MVP funcional en LAB3005. Esa declaración corresponde al LAB; **no constituye aceptación productiva de estos cambios**. Se reutilizan las 110 pruebas funcionales y las 33 del modal acreditadas; no se repitieron.

Validación de integración: compilaciones TypeScript de Config, Shared, Database, Documentos, Gateway y Auth PASS; frontend Next.js16.2.7 build completo con Webpack, TypeScript y 22 páginas estáticas PASS; sintaxis Python e identidad del extractor PASS. Dieciocho comprobaciones puras adicionales de los tres archivos DEV PASS (mocks de transporte, decoradores NestJS reales, namespaces predeterminado/DEV/inválidos, subjects no Auth y preservación del observable). Sin conexiones NATS ni servicios reales.

El build usó exclusivamente dependencias locales copiadas al checkout de integración, sin instalaciones, y las variables públicas ya versionadas del workflow Enterprise. Se preservaron las fuentes Geist/Geist Mono; Google Fonts se obtuvo con acceso autorizado. Los intentos previos y su diagnóstico se conservan: DNS del sandbox y ausencia inicial de variables públicas de build, corregidos solo en el entorno de ejecución. No se modificaron archivos funcionales para eludirlos ni se publicaron artefactos del build local.

Temporal344 acredita carga directa R2 DEV, lectura, transporte OCR y persistencia ordinaria, sin materialización. Extractor Python SHA256: `972c6cee6ad8e994405b527fc5316a2c949041cfb5ade07a4373333ae7295eb3`. El PDF con texto embebido no acredita reconocimiento real de documentos escaneados.

### Desarrollo y fronteras conservadas

LAB3005 permanece sin cambios: Web3005 → Gateway3000 → Documentos3002, Auth3001, pnpm y OCR Python R2 DEV. El checkout dirty original permanece en `034a1abc7af9b4fe1a107dbe72ad3893e1f47992`, con 48 entradas protegidas. De ellas, 42 archivos no secretos ya eran iguales a main, tres corresponden al soporte DEV ahora separado, dos son respaldos excluidos y una configuración privada excluida. No se reintegró indiscriminadamente el dirty.

R2 DEV usa cuenta `45c5e83f071c47dc00ea3b924b98828e`, bucket `data-prod`, base histórica LAB separada y subjects exclusivos. El nombre del bucket no identifica producción. No se promovieron credenciales ni configuración DEV. La futura sustitución de referencias al candidato y del adaptador LAB por SOURCE integrado exige intervención controlada posterior; no se conmutó el runtime en esta acción.

APISPERU ya tiene soporte backend en main: consulta de catálogo primero y respaldo externo opcional. Su credencial productiva debe acreditarse e inyectarse privadamente solo en Documentos; nunca frontend, Git ni copia del token LAB. No se consultó ni modificó configuración productiva.

### Continuación y rollback

Secuencia prevista, pendiente de autorizaciones posteriores: incorporación selectiva SOURCE → Enterprise y adenda propia → builds/publicación GHCR → preflight productivo → despliegue autorizado. Componentes funcionales: **OCR Python → ms-documentos → web-admin**, backend antes de frontend por el campo opcional `canalIngreso`. Gateway/Auth productivos podrán conservar sus digests mientras no exista una necesidad adicional demostrada. Publicar cuatro imágenes con el workflow existente no implica desplegar las cuatro.

Antes de producción faltan: hash/identidad y respaldo recuperable del OCR Python efectivo, configuración APISPERU productiva, commits Enterprise, digests nuevos y aprobación independiente del despliegue. Mantener las imágenes y configuración anteriores como rollback; no considerar acreditado el rollback del fichero OCR hasta completar su respaldo. No se ejecutaron migraciones ni operaciones de producción.

Se preservan las observaciones históricas: OCR tardío sin E2E productivo completo, expiración TEMP sin verificación productiva, referencia R2 histórica HTTP403 y antecedente de 16 errores globales de tipado conocidos. No se reabrió ese diagnóstico general. Los temporales180 y344 no fueron modificados.

### Inventario incremental de producto (26 rutas)

| Ruta | Clase | SHA256 |
| --- | --- | --- |
| `apps/ms-documentos/src/documentos/tmp/tmp.controller.ts` | IMPLEMENTATION | `b703d41f42b699af69d42171210f45d68a8fc5a83aff7532c380ceba8404124f` |
| `apps/ms-documentos/src/documentos/tmp/tmp.ocr-context-experiment.spec.ts` | TEST | `eca3de2f857520297e71d315d4283dbe47c54b6d209c5cfbae5ed85d9e9df0b7` |
| `apps/ms-documentos/src/documentos/tmp/tmp.repository.ts` | IMPLEMENTATION | `cb1c35b8f07711d49a371523a49160b9bc71376e181029b5b1a72c5eeeea30e5` |
| `apps/ms-documentos/src/documentos/tmp/tmp.service.ts` | IMPLEMENTATION | `a795186082278e8b187c7e309c349d41afd3cf153fb64f2e96a26d573e5b0be4` |
| `apps/ms-documentos/src/expedientes/expedientes.compras-periodo.spec.ts` | TEST | `db20e3575061679a79f093cabd3b7e0f46cf7b2ba615c87423b576293b9443ff` |
| `apps/ms-documentos/src/expedientes/expedientes.controller.ts` | IMPLEMENTATION | `d68a23947f029d3d5f30ec90304b2a9061c66302035fb221d680d763b7a79c5d` |
| `apps/ms-documentos/src/expedientes/expedientes.repository.ts` | IMPLEMENTATION | `8160aee8c8a713a26525ba4ff09a63c8aa64dd700fb23b6d62dd5859f6195b73` |
| `apps/ms-documentos/src/expedientes/expedientes.service.ts` | IMPLEMENTATION | `75ad2675052f82787685d58b2c40feca76987c6731201ff0c5abe6a5e2320a81` |
| `apps/web-admin/src/components/almacen/AlmacenBandeja.periodo.test.cjs` | TEST | `0427ea83c782e534ce1c1b2c93be885af569ff3d92eb396964f8713ad12b5087` |
| `apps/web-admin/src/components/almacen/AlmacenBandeja.tsx` | IMPLEMENTATION | `365ac00850aeb31f20a9c44812fbb54fb7b3c65f3c9da5512783d9f87ee59f1c` |
| `apps/web-admin/src/components/compras/CompraExpedienteEditor.tsx` | IMPLEMENTATION | `848ba3a485bffcaec57d37086d9974f22083cd181545f74ed3365743059ffaa2` |
| `apps/web-admin/src/components/compras/ComprasBandeja.tsx` | IMPLEMENTATION | `09d357e7ae0f809df57950dbcb887d8a27ff2561d53b5184eddbdfd6bba929c8` |
| `apps/web-admin/src/components/compras/NuevoExpedienteWizard.tsx` | IMPLEMENTATION | `3d312cd719b1c839eb09ef7364a5145805638b15cc5c96f2b40c535c94c8b7c6` |
| `apps/web-admin/src/components/ocr/OcrValidationModal.initial-upload.test.cjs` | TEST | `b38fe1a2e004b7c38190f6d0e5792f3d2c743e535b60043ba1de73791585fce9` |
| `apps/web-admin/src/components/ocr/OcrValidationModal.provider-edit.test.cjs` | TEST | `c8016f77c8660f95bfa00c89459621b4f98be031b1f26c690347f6eb3c7de9c6` |
| `apps/web-admin/src/components/ocr/OcrValidationModal.tsx` | IMPLEMENTATION | `7aef4461ec34ed34a04a2e3515c5792c052bc141cf8a75fa8d168c8b1783070a` |
| `apps/web-admin/src/lib/almacen-periodo.test.cjs` | TEST | `0300c1a4402b6734bb2b12bd7675ce9a225209d1634f1c5592317d06efe5cd75` |
| `apps/web-admin/src/lib/almacen-periodo.ts` | IMPLEMENTATION | `42f5e348f7e9ae0164911e1d823d09caf6e2e4c8287e271f3d81de7f9b189111` |
| `apps/web-admin/src/lib/compras-periodo.test.cjs` | TEST | `953890eda2d500a9a7b28b22a03f6d7a3369231e34b65d20e265a0a7ec315ff9` |
| `apps/web-admin/src/lib/compras-periodo.ts` | IMPLEMENTATION | `5be66cc76a09b89a201182040df51031e536077a3b116133de5f52c7104ed461` |
| `apps/web-admin/src/services/carga-segura.temp.test.cjs` | TEST | `fe2a6db447b1a445f827f86dc46c5969f2e42773d40664359e0a5fa42f375646` |
| `apps/web-admin/src/services/carga-segura.ts` | IMPLEMENTATION | `b50452417c24b28b78ea10d8c0999a7187ab570581a36861218a5e7a5c32e851` |
| `apps/web-admin/src/services/expedientes.ts` | IMPLEMENTATION | `c7c28cf89a281d9154a24cd4125d5d306d5009843b9d985b551e36abb630fd74` |
| `apps/web-admin/src/services/revision-contable.ts` | IMPLEMENTATION | `892d1a2d8c7ba47ee928c2a3fd349380a48af3f4566afc01cc53e768780c7f46` |
| `workers/ocr-worker/app/extractors/orden_extractor.py` | IMPLEMENTATION | `972c6cee6ad8e994405b527fc5316a2c949041cfb5ade07a4373333ae7295eb3` |
| `workers/ocr-worker/app/test_orden_roles_experiment.py` | TEST | `fc2e6ef38e0f67b94b651e715d4e65b490e218e3a5fc37bc6be3955ca6d7a389` |


## Continuidad unificada: identidad productiva observada y candidato G2-B — 11/11/2026

Acción: MSE_UNIFIED_MANIFEST_CONTINUITY_G2B_APPLY_R1. Aplicación documental del delta R2 aprobado; no constituye nueva autorización de despliegue ni aceptación funcional.

Se conserva íntegra la integración SOURCE producto `1ebdbf4f82ec3cae84b6a6caafc979353af2172a`, el soporte DEV `ae478918e4ae7241a2944c2c776a9e486d807648` y la adenda `5efcb743245f38662cb3e4960ee91ad6a7ab2232`. No se repiten ni modifican los26 hashes, las tres rutas DEV ni el inventario MVP101.

### Identidad productiva posterior

Inspección READ_ONLY del11/11/2026: checkout EC2 limpio `f80d05e80b522c18ab20751a7e18a9e6f626984c`. Manifest observado SHA256 `923741f5884f89f3bdb7f1dd27784f34608f14d3ffb87aa4f0bbf3808ad4ae00`, coincidente con Enterprise antes de esta adenda. Actions#34/run42401171156: SUCCESS; build Enterprise `2ed7dd0f2e73b58d6d595606af56b8477e9496e8`.

| Servicio | Digest efectivo observado | StartedAt |
| --- | --- | --- |
| Documentos | `sha256:3d48dbcfebc60b1b69db84b2f2fabecee2b024ed991cb53511c585a2e51c37f7` | `2026-11-07T21:14:08.985017452Z` |
| Web | `sha256:f54bfb0bc69a015452c5123f2f36c70ca196ecbfb85e83f784a8415359c93cf9` | `2026-11-07T21:15:24.3394647Z` |
| Gateway conservado | `sha256:d0e0875318b91512b308add1fbf80d9542239eca1ffc3a32125bd3a29b0f4a12` | `2026-11-05T19:15:21.813323243Z` |
| Auth conservado | `sha256:e299d52aa019c9d76e37618641ba2bce61b740b2df9c4523e8935e2df4a726b5` | `2026-10-24T03:18:24.223569413Z` |

Documentos/Web: publicados, presentes localmente y ejecutándose en EC2. StartedAt acredita arranques asociados al07/11; no reconstruye la autorización ni toda la secuencia histórica. La observación del11/11 no es una fecha de autorización.

POST_MVP_EXECUTION_IDENTITY=VERIFIED; POST_MVP_FUNCTIONAL_ACCEPTANCE=NOT_VERIFIED. La aceptación MVP05/11 permanece ACCEPTED_WITH_OBSERVATIONS. No se revalidaron OCR, APISPERU, RDS, R2 ni sus pendientes.

Evidencia durable: `/home/loxi1/bbti-evidence/unified-manifest-continuity-g2b-r2/ec2-ghcr-identity.json`. Esta observación supera como último estado conocido las referencias históricas BUILT_NOT_DEPLOYED; dichas entradas se conservan sin modificación.

### Cambiar clave G2-B: candidato independiente, no promovido

```ini
G2B_CANDIDATE_FILES=9
G2B_FINAL_INTEGRATION_DELTA=NOT_ESTABLISHED
G2B_BACKEND_E2E=PASS
G2B_GLOBAL_REVOCATION=PASS
G2B_UX3005=PENDING
G2B_PRODUCTION_DEPLOYMENT=NOT_EXECUTED
```

Los nueve archivos constituyen un inventario candidato, no un delta final aceptado. El interceptor frontend y la UX pueden ampliar el alcance de integración. Mínimo8 implementado y probado focalmente; máximo72bytesUTF8 preservado. El E2E backend previo y las pruebas posteriores de política son evidencias distintas; no se declara validación UX ni activación de esa política en LAB3005.

`auth_version` fue funcional en pruebas; su trazabilidad versionada permanece pendiente. Activación selectiva/reversión del supervisor, tratamiento401 frontend y confirmación visible de éxito siguen pendientes antes de aceptación UX. No se atribuyen commits, imágenes ni despliegues productivos G2-B futuros.

Evidencias durables: `/home/loxi1/bbti-evidence/unified-manifest-continuity-g2b-r2/g2b-backend-e2e.json` y `/home/loxi1/bbti-evidence/unified-manifest-continuity-g2b-r2/g2b-candidate-inventory.json`.

Cierre documental R4 ya publicado: SOURCE `d343a1bfb9ecc4f933ea425486de892fe74009b1` / Enterprise `85b6486ecbf7ae2c652cafd84f2217b0e43590a2`. Son identidades documentales independientes del checkout EC2 observado y no acreditan otro despliegue.


---

## Continuidad posterior G3/G4-A — 13/11/2026

Registro documental incremental; no acredita promoción Enterprise ni despliegue productivo.

La composición G2-B/Almacén comprende 17 rutas únicas. Su historia SOURCE incluye estos tres commits G3:

- `45b367022dadc58e7ce17de46c3dd9f361cb8def`: G2-B, 16 rutas.
- `85cf59a141d5336ecb80766c3d6f0405d3ef7e4e`: modal OCR Almacén.
- `8ec3c7e4c0340aace5554f568dc2c1bb9e259482`: contraste del botón de contraseña actualizada, sobre una ruta ya incluida.

G3=ACCEPTED_WITH_OBSERVATIONS. El PO aceptó cambio de contraseña, nuevo login, invalidación observable de sesión anterior y botón de éxito. Almacén Guía/NI queda aceptado con observaciones; ALMACEN_VISUAL_ACCEPTANCE=NOT_ACCREDITED.

La corrección posterior `35a318eb7e3d7b9561661afba4849fb7ec3aa616` modifica exclusivamente el contenido y SHA-256 de `tests/g2b/policy.test.cjs` para comprobar limpieza de sesión/contexto/caché y apertura del modal de éxito. No modifica código funcional ni aumenta las 17 rutas únicas.

SOURCE_G4A=COMMITTED_AND_PUSHED.
SOURCE_PUBLISHED_MAIN=35a318eb7e3d7b9561661afba4849fb7ec3aa616.
ENTERPRISE_G4A=NOT_COMMITTED.
GHCR_G4A=NOT_ACCREDITED.
EC2_G4A=NOT_ACCREDITED.
AUTH_VERSION_PRODUCTION=UNKNOWN.
G4A_PRODUCTION_FUNCTIONAL_ACCEPTANCE=NOT_ACCREDITED.

Referencias: `g3-release-handoff-r1/HANDOFF.md`, objetos Git de los cuatro commits y baseline posterior ratificado por PO/MSE. Las evidencias externas se encuentran bajo `/home/loxi1/bbti-evidence/`.

---

## Adenda de reconciliación documental — 16/11/2026

Acción `BBTI_RELEASE_MANIFEST_ADDITIVE_EDIT_R1`. Adenda estrictamente aditiva; no reemplaza, reordena ni elimina ningún estado histórico anterior de este manifest, incluida la sección "Continuidad posterior G3/G4-A — 13/11/2026", que se conserva íntegra como antecedente.

### Corrección 1 — Estado Git local de G4-A en Enterprise

La sección histórica del 13/11/2026 registró `ENTERPRISE_G4A=NOT_COMMITTED`. Evidencia Git posterior, obtenida en modo solo lectura sobre el checkout Enterprise operativo (`/home/loxi1/projects/apps/documental-platform-bbti-prod`), acredita que la rama `main` tiene como HEAD el commit `6622daf0e0c70d64e1d0662baf0b345ded69fdf2`: integración de 17 archivos G4-A acreditada; worktree limpio al momento de la verificación. `origin/main` local coincidente con ese HEAD al momento de dicha verificación; publicación remota actual no verificada.

```ini
ENTERPRISE_G4A=COMMITTED_LOCAL
ENTERPRISE_PUSHED_REMOTE=NOT_VERIFIED
GHCR_G4A=NOT_ACCREDITED
EC2_G4A=NOT_ACCREDITED
UX_ACCEPTED_G4A=NOT_ACCREDITED
AUTH_VERSION_PRODUCTION=UNKNOWN
```

Esta corrección describe únicamente el estado del checkout Enterprise local inspeccionado; no se presenta la integración Git local como despliegue ni como aceptación productiva.

### Corrección 2 — Expediente GHCR Finanzas del 27/10/2026, no desplegado

Se registra el expediente `finanzas-release-promotion-r1` (27/10/2026) como antecedente GHCR, hasta ahora no reflejado en este manifest:

```ini
ENTERPRISE_COMMIT=15bcc460ce325ff7493a4b6860a39ce17dbfa364
GITHUB_ACTIONS_RUN=40519336692
GHCR_IMAGES_PUBLISHED=4_OF_4
EC2_DEPLOY_AUTHORIZED=false
PRODUCTION_SERVICE_RECREATE=false
FINANZAS_GHCR_2026_10_27=PUBLISHED_NOT_DEPLOYED
```

Este build publicó cuatro imágenes en GHCR asociadas al commit Enterprise `15bcc460ce325ff7493a4b6860a39ce17dbfa364`, pero no fue desplegado en EC2. Es anterior al release productivo documentado del 05–07/11/2026 en este mismo manifest; no se reinterpreta como el último runtime productivo, y ninguno de los digests de ese release documentado se modifica o sustituye por esta adenda.

Evidencia consultada:

```text
/home/loxi1/evidencias/documental-platform/finanzas-release-promotion-r1/result.json
/home/loxi1/evidencias/documental-platform/finanzas-release-promotion-r1/release-freeze.json
/home/loxi1/evidencias/documental-platform/finanzas-release-promotion-r1/ghcr-digests.json
```


## Adenda histórica G4-A — reconciliación RDS 0025 y GHCR — 16/11/2026

**ACTION:** `BBTI_G4A_SOURCE_MANIFEST_ADENDA_R1`
**MODE:** `FOCAL_DOCUMENTARY_CHANGE`
**SCOPE:** `SOURCE_MANIFEST_ONLY`

### Identidades Git y continuidad

- SOURCE main de referencia: `384424247439b1376275aeaaf676b29f5e2f71e5`.
- Enterprise main de referencia: `e691d48179605465d796a9f6cb7a47d9ad5401a3`.
- Integración funcional G4-A Enterprise: `6622daf0e0c70d64e1d0662baf0b345ded69fdf2`.
- Referencia Git utilizada como tag GHCR: `42e94d9bd925a3b4ff838e2e5c31938f529fd6ea`.

La ascendencia de `6622daf0` respecto de `42e94d9b` fue verificada: `PASS`.

El commit `42e94d9b` es documental y no debe confundirse con el commit de integración funcional ni con el estado Git Enterprise posterior `e691d481`.

### Migración RDS 0025

- Migración: `0025_auth_usuarios_auth_version.sql`.
- Coincidencia de contenido SOURCE/Enterprise: `PASS`.
- Coincidencia de `infra/postgres/migrations/manifest.sha256`: `PASS`.
- Estado de ejecución RDS producción: `CLOSED_PASS`.
- Esta adenda no ejecuta ni modifica migraciones.

### GHCR G4-A

Tag de referencia:
`42e94d9bd925a3b4ff838e2e5c31938f529fd6ea`.

Cuatro manifiestos remotos accesibles: `4/4 PASS`.

Digests acreditados de manifiestos `linux/amd64`:

| Servicio | Digest linux/amd64 |
|---|---|
| `api-gateway` | `sha256:2bc36f8bbae870d1193a21c8fabb01cefb4d73d14822e000e661ab2609ee42aa` |
| `ms-auth` | `sha256:f5af1ad3f1040c7776976a10f022eb309a53d6af4627868b2690542422ead502` |
| `ms-documentos` | `sha256:4253bd542e2d3823c2cf16f447f84436b0956d3fb2a4cef1f417a497259214fd` |
| `web-admin` | `sha256:0da3a689b322a991812ee8a30b807e84861561b334c4063f5e64d8c01fa51832` |

Los descriptores `unknown/unknown` observados en el índice no se consideran imágenes ejecutables `linux/amd64`.

### Decisión de reconstrucción

Entre la referencia `42e94d9b` y Enterprise main `e691d481` únicamente cambiaron el SQL de migración `0025` y el manifest de checksums.

Los Dockerfiles empleados para las cuatro imágenes de aplicación no incorporan directamente `infra/postgres/migrations`.

**NEW_BUILD_FOR_0025=NOT_REQUIRED.**

Esta conclusión se limita al cambio conocido `0025`; no constituye autorización de despliegue.

### Estado de promoción y aceptación

- SOURCE/Enterprise promoción de esta adenda: `PENDING`.
- EC2 G4-A: `NOT_ACCREDITED`.
- UX G4-A: `NOT_ACCEPTED`.
- Commit/push de esta adenda: `NOT_EXECUTED`.
- Build/push GHCR adicional: `NOT_EXECUTED`.
- Intervención RDS, EC2, LAB, R2 o NAS: `NOT_EXECUTED`.

Esta entrada es histórica y aditiva. No sustituye ni reescribe estados anteriores.

### Siguiente gate

Revisión del diff por MSE Actual y autorización independiente del PO para commit/push SOURCE. La integración documental Enterprise permanece pendiente y requiere su propio control.


---

## Adenda de continuidad SOURCE y reconciliación productiva — 17/11/2026

ACTION: BBTI_SOURCE_DOCUMENTARY_CONTINUITY_R1.

Registro incremental de estados acreditados. Se conserva
íntegramente la historia anterior. Este cierre documental
no constituye una autorización de despliegue.

### Ejecución productiva histórica del 07/11

La publicación selectiva de Documentos y Web corresponde
al run GHCR 42401171156, build Enterprise
`2ed7dd0f2e73b58d6d595606af56b8477e9496e8`,
y manifest Enterprise
`f80d05e80b522c18ab20751a7e18a9e6f626984c`.

El expediente `prepare-ghcr-release-with-manifest-r1`
acredita publicación y preflight. Sus archivos
production-preflight.json y production-after.json
corresponden a la preparación, no a la ejecución posterior.

El testigo independiente del 11/11, contenido en
`unified-manifest-continuity-g2b-r2/ec2-ghcr-identity.json`,
acredita las siguientes identidades de ejecución:

| Servicio | Digest observado | StartedAt UTC |
|---|---|---|
| ms-documentos | sha256:3d48dbcfebc60b1b69db84b2f2fabecee2b024ed991cb53511c585a2e51c37f7 | 2026-11-07T21:14:08.985017452Z |
| web-admin | sha256:f54bfb0bc69a015452c5123f2f36c70ca196ecbfb85e83f784a8415359c93cf9 | 2026-11-07T21:15:24.3394647Z |
| api-gateway | sha256:d0e0875318b91512b308add1fbf80d9542239eca1ffc3a32125bd3a29b0f4a12 | 2026-11-05T19:15:21.813323243Z |
| ms-auth | sha256:e299d52aa019c9d76e37618641ba2bce61b740b2df9c4523e8935e2df4a726b5 | 2026-10-24T03:18:24.223569413Z |

POST_MVP_DOCUMENTOS_WEB_DEPLOY=ACCREDITED_HISTORICAL.
POST_MVP_OCR_UPDATE=NOT_ACCREDITED.
POST_MVP_APISPERU_CONFIGURATION=NOT_ACCREDITED.
POST_MVP_PRODUCTION_UX=NOT_ACCREDITED.
CURRENT_EC2_RUNTIME=NOT_REVALIDATED.

El extractor OCR previo y el candidato, el backup
local y el plan de rollback están preservados en
el expediente de preparación. No se acredita aquí
su ejecución posterior en EC2.

### Continuidad G4-A

La adenda SOURCE del 16/11 quedó comprometida en
`9359b9720328d0bb4c429e90330c997269be5dc3`.

Enterprise main observado:
`e691d48179605465d796a9f6cb7a47d9ad5401a3`.

Se conserva la integración funcional `6622daf0`,
la publicación GHCR referenciada por `42e94d9b`,
el cierre histórico RDS 0025 y los cuatro digests
completos registrados en la adenda precedente.

NEW_BUILD_FOR_0025=NOT_REQUIRED.
EC2_G4A=NOT_ACCREDITED.
G4A_PRODUCTION_UX=NOT_ACCREDITED.
ENTERPRISE_SECOND_DOCUMENTARY_ADENDA=PENDING.

### Cierre SOURCE LAB del 17/11

Baseline funcional y documental observado:
`9359b9720328d0bb4c429e90330c997269be5dc3`.

SOURCE_NATIVE_RUNTIME=CLOSED_PASS.
SOURCE_FUNCTIONAL_ACCEPTANCE=CLOSED_PASS_WITH_OBSERVATIONS.
CONTABILIDAD_UX=PASS_PO.
CUSTODY_RELEASE=CLOSED_PASS.

Aceptación testigo PO: login/workspace, Mi Perfil,
cambio de contraseña, lectura R2, Compras OC temporal,
factura OC y recuperación/versionado, Guía y versión,
Nota de Ingreso, sustentos OC y OP, regularización
Factura y RH OP y visualización en Contabilidad.

Contabilidad: OC en mayo y OP172/OP173 en noviembre
de 2026. No equivale a aprobación contable ni a
aceptación de estos cambios en producción.

Runtime SOURCE nativo pnpm; almacenamiento R2 DEV;
OCR Python systemd local aislado. Se conserva la
separación con R2 y OCR productivos.

Las observaciones funcionales y límites del alcance
se registran en docs/ai/successor-II/README.md.

Referencia de respaldo y evidencia histórica:
`/home/loxi1/bbti-evidence/`.

No repetir pruebas, migraciones, builds o despliegues
por esta actualización documental.


---

## Ratificación funcional y arquitectónica PO — 17/11/2026

La presente ratificación prevalece sobre las clasificaciones
históricas incompatibles de P3/R3, TEMP328/334 y NAS.

- Aceptación funcional PO: PASS para SOURCE LAB,
  Compras, Almacén, Finanzas y Contabilidad.
- P3/R3: la propuesta universal TEMP fue sustituida.
  Respetar el canal de carga existente según origen y
  tipo documental: TEMP o carga directa al periodo.
- Incidencia Almacén: regularizada mediante intervención
  en base de datos, según PO.
- Modal OCR Almacén: mantener visibles únicamente
  Guardar y confirmar y Cancelar. Ocultar los demás
  botones, no eliminarlos ni suprimir capacidades backend.
  Cancelar únicamente cierra el modal.
- TEMP328/334: incidencia operativa resuelta según PO.
  El diseño especial de recuperación queda histórico;
  no reabrirlo ni inferir eliminación física en R2.
- Compras: OC regularizada y APISPERU configurado,
  según PO, para corregir la selección del RUC emisor.
- RDS 0025: ejecutada en producción desde Enterprise
  según PO. Evidencia SQL aportada: gestion_documental,
  usuario postgres, auth_version integer NOT NULL
  DEFAULT 1. No repetir migración.
- G2-A residual: alcance no identificado suficientemente;
  no constituye un bloqueo acreditado.
- NAS DEV y archivado definitivo: entregable independiente,
  fuera del alcance de este cierre.

La ratificación funcional no acredita por sí misma
nuevas identidades de imágenes, despliegues EC2,
borrados físicos ni nuevas pruebas automatizadas.


---

## R3 Factura TEMP - consolidacion documental G3 - 19/11/2026

ACTION: BBTI_FACTURA_TEMP_G3_DOCUMENTARY_FINALIZATION_R1

- Base SOURCE: `8807b4a9a99870396ec35a7ef1011cec1402c745`.
- Rama focal: `feat/compras-factura-temp-recovery-r1`.
- Commit funcional SOURCE local: `793152d3cdc9ab752cfb699839358255a1db25c5`.
- Inventario funcional: 12 archivos, +593/-45.
- Commit documental e integracion SOURCE main: pendientes.
- Publicacion remota de R3: pendiente.

### Aceptacion SOURCE LAB y precedencia

Esta entrada actualiza el estado vigente de R3 Factura TEMP.
Conserva el FAIL, HOLD y diferimiento anteriores como
antecedentes historicos.

- CROSS_USER_RECOVERY=PASS_PO.
- CROSS_USER_CONFIRMATION=NOT_ACCREDITED.
- DOCUMENTOS_BUILD=PASS, exit 0.
- DOCUMENTOS_RESTART=PASS_PO.
- SOURCE_FUNCTIONAL_ACCEPTANCE=PASS_WITH_OBSERVATIONS.

El PO confirma que, despues de actualizar Documentos3002,
puede recuperar una factura cargada por otro usuario.
Este resultado acredita el recorrido funcional observado,
no una auditoria SQL, de seguridad o concurrencia integral.

Se conservan las aceptaciones anteriores: recuperacion
por cargador y despues de refrescar, OCR parcial editable,
confirmacion ordinaria, pendientes simultaneos, aislamiento
OC/OS y regresion OC/OS.

No inferir confirmacion cruzada, nueva materializacion,
verificacion fisica independiente R2 ni aceptacion PROD.

### Inventario funcional comprometido

- `apps/api-gateway/src/documentos/documentos.controller.ts`
- `apps/api-gateway/src/documentos/documentos.tmp-compras.controller.spec.ts`
- `apps/ms-documentos/src/documentos/tmp/tmp.compras-recovery.spec.ts`
- `apps/ms-documentos/src/documentos/tmp/tmp.controller.ts`
- `apps/ms-documentos/src/documentos/tmp/tmp.documental.spec.ts`
- `apps/ms-documentos/src/documentos/tmp/tmp.repository.spec.ts`
- `apps/ms-documentos/src/documentos/tmp/tmp.repository.ts`
- `apps/ms-documentos/src/documentos/tmp/tmp.service.ts`
- `apps/web-admin/src/components/compras/CompraExpedienteEditor.temp-recovery.test.cjs`
- `apps/web-admin/src/components/compras/CompraExpedienteEditor.tsx`
- `apps/web-admin/src/services/carga-segura.temp.test.cjs`
- `apps/web-admin/src/services/carga-segura.ts`

### Evidencia tecnica y limites

- Pruebas G2: 218 PASS, evidencia historica.
- Typechecks G2: 3/3 PASS.
- Builds previos Documentos/Gateway: 2/2 PASS.
- Build formal Web: PASS, 22/22 prerender, exit 0.
- Correccion cross-user: 27 PASS, 0 FAIL,
  24 omitidas por filtro, dos suites.
- Typecheck focal Documentos: PASS.
- Build Documentos posterior a la correccion: PASS.
- SECURITY_FOCAL_RESULT=PASS_STATIC_WITH_OBSERVATIONS.
- STAGED_DIFF_CHECK=PASS.

No sumar las 218 pruebas y las 27 focales como casos
independientes. No afirmar repeticion integral posterior.

La correccion valida las asignaciones personales del
cargador y operador al mismo DOCUMENTAL, empresa y cliente,
conservando contexto OC/OS, permisos y propietario de las
rutas generales. No modifica Auth ni suplanta actores.

El recorrido real de recuperacion funciona en SOURCE LAB.
No se acredita una auditoria independiente de privilegios
SQL ni su disponibilidad en produccion. Si faltan permisos
SELECT requeridos, STOP, sin GRANT automatico.

Se conservan las observaciones OCR legacy, principalActivo,
captura de red no exhaustiva y concurrencia no acreditada.

### Alcance y promocion

- Migraciones nuevas: NONE.
- Cambios OCR Python: NONE.
- Cambios Auth: NONE.
- Cambios NAS: NONE.
- Enterprise R3: NOT_PROMOTED.
- GHCR R3: NOT_PUBLISHED.
- EC2 R3: NOT_DEPLOYED.
- Aceptacion PROD R3: NOT_PERFORMED.
- G4: NOT_AUTHORIZED.

Aplicar ONE_INTEGRATED_RELEASE de cuatro componentes,
tras cierre SOURCE y autorizacion independiente del PO,
bajo direccion de MSE Actual.

No atribuir a R3 digests de releases anteriores.
MSE Actual conserva gobernanza del manifest, promocion,
despliegue y cierre institucional posterior.

NAS constituye un entregable independiente y posterior.

### Referencias de continuidad

- [Delta tecnico MSE 3.0](../../DELTA_TECNICO_MSE3_A_MSE_ACTUAL.md).
- [Manual operativo](../29-operations-manual/README.md).
- [Contrato API](../28-api-cookbook/04-documentos.md).
- [Legado](../ai/successor-II/README.md).
- [Inventario Git](BRANCH_INVENTORY.md).

Esta adenda es exclusivamente R3 Factura TEMP.
No sustituye entradas historicas ni reconcilia
otros releases o estados productivos.


---

## Consolidación de continuidad del release integrado — 19/11/2026

ACTION: BBTI_INTEGRATED_RELEASE_SOURCE_DOCUMENTARY_CONSOLIDATION_R1


### A. Cierre técnico del release integrado — 18/11/2026

Evidencia institucional recibida de MSE Actual mediante
BBTI_FACTURA_TEMP_INTEGRATED_RELEASE_DELEGATION_R1.

- Enterprise construido y desplegado:
  `f26f292d2c07c9a75feba9db782c5b30982b1060`.
- Workflow: `build-images.yml`.
- Workflow ID: `347721921`.
- GHCR run: `44327350315`.
- Job: `134882118595`.
- Resultado: SUCCESS.
- Plataforma: linux/amd64.
- Publicación integrada: 4/4.
- Checkout EC2 acreditado:
  `f26f292d2c07c9a75feba9db782c5b30982b1060`.
- EC2_TECHNICAL_DEPLOYMENT=CLOSED_PASS.
- Inicio de recreación: aproximadamente
  2026-11-18T15:43:26Z.
- PRODUCTION_FUNCTIONAL_ACCEPTANCE=PENDING.
- PERFORMANCE_EVALUATION=CLOSED_PASS_WITH_OBSERVATIONS.

Namespace:

`ghcr.io/bbti-sac/documental-platform-bbti-prod`

### Identidades OCI del release del 18/11

| Componente | Índice OCI | Digest ejecutable linux/amd64 |
|---|---|---|
| api-gateway | sha256:c24e34cddbffe3ee9867039191bdad8c0062f2732436a0d030a87af452b824be | sha256:c805dc12dfa44c59b44518ed41677a14e9d446de976cccebaa98c188126642ea |
| ms-auth | sha256:aa883522747e712507607b20382fa2026f7913a4bfd7dddb68b49c3959cce950 | sha256:9853bab33639fee12c469399e38e2e86fbd96338fddfddfc4b9c2941d0d4b72a |
| ms-documentos | sha256:14c20f4f59cf0d5d92068d4795c4f71ea58f4200c8ff72d8283739bd79f255c3 | sha256:f8382aeeb2c15149dc859c2dd8ed51ca70bae40283a6395b49371a36f0a9cdb2 |
| web-admin | sha256:a51f9d6f799d5c077a0e5a3df70289a7d97b4f8c5f46ed4398ae308c0aaa226f | sha256:65f3abc54efbd4d1baf41cacb2b77346b1ba65b5cb064c167349e570c7aa3df4 |

No confundir índices OCI, digests ejecutables,
tags e Image IDs. No se añaden tags o Image IDs
no suministrados en la evidencia de delegación.

### Evidencia durable EC2 del release anterior

Directorio:

`/home/ubuntu/releases/documental-platform-bbti/integrated-44327350315-f26f292d-r1`

- release.images.yml
- rollback.images.yml
- release-manifests.sha256
- deployment.started.utc
- deployment.completed.utc
- application-runtime.before.txt
- application-runtime.after.txt
- protected-runtime.before.txt
- protected-runtime.after.txt
- production-health-smoke.txt
- ocr-SHA256SUMS

SHA256 release.images.yml:

`10219b37c5a2f27409155af48cc1a9bbc681a4a8c57945d249881b3b31815a22`

SHA256 rollback.images.yml histórico:

`f78de4bb062a3b79f32a3efbe582159176601221ba90427a387412c4079cdbda`

El rollback histórico no constituye automáticamente
el rollback autorizado del siguiente candidato.

Para R3 se debe acreditar el runtime efectivo anterior,
preservar su configuración y preparar un nuevo rollback.

STOP obligatorio si el rollback puede reintroducir
aceptación de tokens revocados. No restaurar Auth inseguro
ni revertir auth_version o su ledger por inferencia.

### OCR Python y migración 0025

Extractor instalado en producción:

`/opt/documental-platform/current/workers/ocr-worker/app/extractors/orden_extractor.py`

SHA256 instalado acreditado:

`972c6cee6ad8e994405b527fc5316a2c949041cfb5ade07a4373333ae7295eb3`

Servicio systemd preservado y activo en el cierre acreditado.
No repetir instalación del extractor.

Migración 0025 auth_version previamente aplicada.
No reejecutar ni revertir.

El cierre técnico del despliegue y del extractor no
constituye aceptación funcional de Auth u OCR con
documentos reales en producción.

No se efectúa nueva comprobación del runtime EC2
mediante esta consolidación SOURCE.

### B. Preparación del nuevo release Factura TEMP

### Publicación SOURCE de Factura TEMP — 19/11/2026

- Baseline SOURCE:
  `8807b4a9a99870396ec35a7ef1011cec1402c745`.
- Commit funcional:
  `793152d3cdc9ab752cfb699839358255a1db25c5`.
- Commit documental y cierre SOURCE publicado:
  `3716b71c2ff812710f4d9c44242dbad73331336f`.
- Integración fast-forward autorizada por PO: PASS.
- Publicación SOURCE main: CLOSED_PASS.
- main, origin/main y remoto real coincidentes en
  `3716b71c2ff812710f4d9c44242dbad73331336f`.
- Working tree limpio en la comprobación previa a esta edición.
- Rama `feat/compras-factura-temp-recovery-r1` preservada.
- Delta acumulado: 18 archivos, +1673/-45.
- Composición: 6 funcionales, 6 tests y 6 documentales.
- G3=CLOSED_PASS_WITH_OBSERVATIONS.
- CROSS_USER_RECOVERY=PASS_PO.
- CROSS_USER_CONFIRMATION=NOT_ACCREDITED.

Estas identidades corresponden al cierre publicado,
anterior al commit de la presente consolidación.
No anticipar la SHA de esta nueva adenda.

### Compatibilidad Enterprise y SQL productiva

Evidencia recibida y acreditada por MSE 2.0
en la delegación operativa del 19/11/2026.

- Enterprise baseline:
  `f26f292d2c07c9a75feba9db782c5b30982b1060`.
- Compatibilidad funcional/test: 12/12 PASS.
- Adaptaciones funcionales necesarias: NONE.
- DATABASE=gestion_documental.
- ROLE=document_platform.
- TRANSACTION_READ_ONLY=on.
- AUTH_USUARIO_WORKSPACES_SELECT=PASS.
- CORE_SISTEMAS_SELECT=PASS.
- SQL_PREFLIGHT=PASS.
- PRODUCTION_SQL_COMPATIBILITY=CLOSED_PASS.

La comprobación SQL fue realizada desde MS Documentos
productivo, según evidencia institucional de MSE Actual.
Supera la condición de privilegios no acreditados
registrada durante G3.

No repetir las consultas ni conceder GRANT.
No equivale a aceptación funcional productiva de R3.

### Alcance del siguiente candidato integrado

Transferir exclusivamente las doce rutas funcionales/test
inventariadas en la adenda G3 y comprometidas en
`793152d3cdc9ab752cfb699839358255a1db25c5`.

Incorporar selectivamente documentación aprobada.
Adaptar manifest e inventario al historial Enterprise.
Registrar procedencia SOURCE mediante Source-Commit.

No copiar el árbol SOURCE completo ni sustituir
el manifest rector propio de Enterprise.

Publicación posterior desde Enterprise main aprobado
con el workflow existente y las cuatro aplicaciones.

No modificar workflows ni realizar partial builds.

### Gobernanza y precedencia

Se preservan todas las entradas históricas. La presente
adenda prevalece únicamente sobre estados anteriores
incompatibles con estos acontecimientos acreditados.

MSE 2.0 acepta la entrega G3 y delega a MSE 3.0
la coordinación y ejecución operativa del ciclo G4.

- MODE=NORMAL.
- GOVERNANCE=R1.
- MANUALS_VERSION=R3.
- MAX_GATES=4.
- RELEASE_MODEL=ONE_INTEGRATED_RELEASE.
- ARCHITECTURE_OWNER=MSE_2_0.
- RELEASE_GOVERNANCE_OWNER=MSE_2_0.
- OPERATIONAL_EXECUTOR=MSE_3_0.
- AUTHORIZATION_OWNER=PO.
- MANUALS_AND_LIBRARIAN_OWNER=MSE_2_0.
- MSE3_IS_SUCCESSOR=NO.
- CODEX=OPTIONAL_SPECIALIZED_COLLABORATOR.

La delegación no concede autorización automática
de commit, push, publicación GHCR ni despliegue EC2.

No reabrir G2/G3 ni activar RECOVERY por estados
documentales históricos superados.

La colección permanente vigente es R3, diez manuales
00-09 del 18/11/2026, instalada en:

`~/Documentos/importantesProyectos/Documentacion_tecnica/BBTI_MANUALES_2026-11-18_R3/`

Consultar primero el manual 00 y los manuales
específicos según la intervención.

La actualización externa y transferencia a Bibliotecario
permanecen bajo responsabilidad de MSE 2.0.

### Estado del nuevo release Factura TEMP

- SOURCE_FUNCTIONAL_PUBLICATION=CLOSED_PASS.
- SOURCE_DOCUMENTARY_CONSOLIDATION=PREPARED_PENDING_PUBLICATION.
- ENTERPRISE_PROMOTION=PENDING.
- GHCR_PUBLICATION=NOT_AUTHORIZED.
- EC2_DEPLOYMENT=NOT_AUTHORIZED.
- PRODUCTION_FUNCTIONAL_ACCEPTANCE_R3=NOT_PERFORMED.
- POST_DEPLOY_DOCUMENTATION_R3=PENDING.

El release anterior del 18/11 y R3 Factura TEMP del 19/11
son acontecimientos diferenciados.

No atribuir a R3 imágenes o digests anteriores.
No introducir migraciones, cambios Auth, cambios OCR Python
ni integración NAS por este requerimiento.

NAS permanece fuera del alcance.


---

## 2026-11-19 — Cierre productivo R3 Factura TEMP

ACTION: BBTI_FACTURA_TEMP_POST_DEPLOY_DOCUMENTARY_CLOSURE_R1

Adenda exclusivamente documental posterior al despliegue
y aceptación funcional productiva del 19/11/2026.

Prevalece sobre estados anteriores incompatibles de R3.
Se preservan íntegramente los antecedentes históricos.


### Identidades acreditadas

- SOURCE funcional:
  `793152d3cdc9ab752cfb699839358255a1db25c5`.
- SOURCE cierre G3:
  `3716b71c2ff812710f4d9c44242dbad73331336f`.
- SOURCE consolidado previo a esta adenda:
  `5f5ff49b1e48d2dea200c4a1476a7cff3f6e9f58`.
- Enterprise funcional:
  `c2198dcb8a6eaeb063f45c31d6b225e630e81af9`.
- Enterprise publicado y desplegado:
  `5066a6e9eaeb95e3039ce16f6a0acb732846ea0e`.
- EC2 checkout acreditado durante despliegue:
  `5066a6e9eaeb95e3039ce16f6a0acb732846ea0e`.
- GHCR workflow: `.github/workflows/build-images.yml`.
- GHCR run: `44563965795`.
- GHCR job: `135700545256`.
- Publicacion integrada: 4/4 SUCCESS.
- Plataforma: linux/amd64.

### Identidades OCI del release efectivo

Namespace:

`ghcr.io/bbti-sac/documental-platform-bbti-prod`

#### api-gateway

- OCI index:
  `sha256:83fcc53d91b22e494bd49be7f4863f6c03dc109e4d4bfff675aa8e652dc9339c`
- Runnable linux/amd64:
  `sha256:65e94bbd0532f079b8915c074c308db40ab501180b122f6bbd94eb17e3209b98`

#### ms-auth

- OCI index:
  `sha256:d06a9df9acee690d72a4f8b3c5d942fe41b6a231f5ca00c8e7ad3022897cf1d7`
- Runnable linux/amd64:
  `sha256:48b20317bcca69dd403faad87ffab04d1e18b614ab8a91f19b62c3258d4d4dcd`

#### ms-documentos

- OCI index:
  `sha256:fd7cfe59997e31fc1e2a8158a060bc35eede06bff5d127208679fc68e23f8176`
- Runnable linux/amd64:
  `sha256:5ae2be43ad35d52cb18344c8805238d8b2677f6a8fd8e779770e44517cd131a2`

#### web-admin

- OCI index:
  `sha256:c3d330048ae140deb9e3940d98df9ce7330ae6ce6ce38d393c190f7054368859`
- Runnable linux/amd64:
  `sha256:7c574d2e30f6ce42176db66a6a22a58b671a72fc65f1324bd0940e99a9030313`

Los cuatro digests runnable fueron utilizados en EC2.
No confundir indices OCI, manifests ejecutables y tags latest.

### Despliegue integrado EC2

Directorio permanente:

`/home/ubuntu/releases/documental-platform-bbti/integrated-44563965795-5066a6e9-r1`

- Inicio: 2026-11-19T16:42:29Z.
- Recreacion y control final: 2026-11-19T16:42:49Z.
- Smoke test: 2026-11-19T16:44:56Z.
- Recreacion exclusiva: api-gateway, ms-auth,
  ms-documentos y web-admin.
- Runtime efectivo: 4/4 PASS.
- RestartCount: 0 en los cuatro servicios.
- NATS y Traefik preservados.
- OCR Python systemd activo, PID 540240,
  NRestarts=0 durante la comprobacion.
- Override APISPERU existente preservado.
- Configuracion productiva protegida: PASS.
- Sin intervencion administrativa RDS.
- Sin migraciones ni cambios OCR por R3.
- Sin rollback.

SHA256 release.images.yml:

`c581386de55e2063fdcc44b0f733f9530b58e93e85c61694d182f99351fb4c48`

SHA256 rollback.images.yml:

`10219b37c5a2f27409155af48cc1a9bbc681a4a8c57945d249881b3b31815a22`

El rollback corresponde al runtime efectivo anterior.
No autoriza rollback automatico ni reversion de auth_version.

Evidencias principales en el subdirectorio evidence:

- deployment.started.utc
- deployment.completed.utc
- deployment-compose.txt
- application-runtime.before.txt
- application-runtime.after.txt
- protected-runtime.before.txt
- protected-runtime.after.txt
- protected-config.before.sha256
- protected-config.after.sha256
- release-manifests.sha256
- production-health-smoke.txt

### Disponibilidad productiva

- API publica HTTPS: PASS.
- Web publica HTTPS: HTTP 200.
- API Gateway interno 3000: HTTP 200.
- MS Auth interno 3001: HTTP 200.
- MS Documentos interno 3002: HTTP 200.
- Web Admin interno 3005: HTTP 200.
- NATS health: PASS.
- OCR systemd: PASS.
- Integridad de manifests: PASS.

EC2_TECHNICAL_DEPLOYMENT=CLOSED_PASS.
PRODUCTION_HEALTH_SMOKE=CLOSED_PASS.

### Aceptacion funcional productiva PO

Fecha: 2026-11-19.

Resultados expresamente reportados por PO:

1. Carga de factura TEMP: PASS.
2. Recuperacion despues de actualizar: PASS.
3. Recuperacion por otro usuario: PASS.
4. Preservacion OCR y PDF: PASS.
5. Aislamiento documental: PASS.
6. Confirmacion por otro usuario: PASS.
7. Persistencia definitiva: PASS.
8. Regresion OC/OS: PASS.

PRODUCTION_FUNCTIONAL_ACCEPTANCE_R3=CLOSED_PASS.
R3_FUNCTIONAL_TESTS=8_OF_8_PASS.

La confirmacion cross-user pendiente de acreditacion
en SOURCE queda aceptada funcionalmente en produccion.

La evidencia funcional corresponde a declaracion PO;
no implica auditoria SQL/R2 independiente ni prueba
exhaustiva de concurrencia.

No extender esta aceptacion a pendientes historicos
Auth, OCR o consumo efectivo de APISPERU.

### Observacion posterior y decision PO

Contexto: BBTEC OC 002870, expediente 3,
documento base 500.

- TEMP 336 y 337: mismo nombre de factura FF62-1891.
- TEMP 338: factura FF62-1695, nombre diferente.
- Los registros fueron observados como pendientes.
- Identidad binaria SHA256 no verificada.
- Duplicidad documental definitiva no establecida.

PO decide mantener R3 PASS y diferir el diagnostico.
No realizar borrados, cambios de contexto ni
intervenciones correctivas por esta observacion.

Requerimiento futuro separado:

- Descartar/eliminar factura TEMP cargada por error.
- Cambiar OC/OS de una factura TEMP pendiente.

El diseno y autorizacion de ese requerimiento
permanecen pendientes.

TEMP_DUPLICATE_DIAGNOSTIC=DEFERRED_BY_PO.

### Gobernanza y continuidad

- MODE=NORMAL.
- GOVERNANCE=R1.
- MANUALS_VERSION=R3.
- MAX_GATES=4.
- RELEASE_MODEL=ONE_INTEGRATED_RELEASE.
- MSE 2.0 conserva arquitectura y gobierno institucional.
- MSE 3.0 dirige el ciclo operativo delegado.
- PO conserva las autorizaciones.
- Codex es colaborador opcional.

Preservar SOURCE nativo pnpm, OCR Python systemd
y Cloudflare R2 directo en LAB unificado y PROD.
No reintroducir MinIO como intermediario en ese circuito.

No reintroducir PID files, timers administrativos
ni supervisores adicionales para SOURCE.

No repetir pruebas, migracion 0025, builds, publicacion
GHCR o recreacion por cambios exclusivamente documentales.

Conservar la limpieza .next diferida hasta la detencion
ordinaria de Web LAB, segun disposicion PO.

La presente adenda no acredita su propia publicacion.
Registrar las identidades documentales posteriores
solo despues de commit/push y sincronizacion efectivos.

Pendientes:

1. Publicacion documental SOURCE autorizada.
2. Adaptacion y publicacion documental Enterprise.
3. Fast-forward documental EC2 autorizado,
   sin recreacion de servicios.
4. Entrega de continuidad a MSE Actual.
5. Actualizacion de manuales externos y Bibliotecario
   bajo responsabilidad institucional MSE 2.0.

No abrir G5. El cierre documental pertenece a G4.

Siguiente requerimiento: R2 NAS, conservando G1
y la validacion de infraestructura NAS DEV ya acreditadas.
No iniciar implementacion NAS antes del cierre R3.


## 2026-11-23 — Integracion incremental NAS G2 en SOURCE

ACTION=BBTI_G2_CANONICAL_SOURCE_INTEGRATED_CONTINUITY_R1

- MODE=NORMAL.
- GOVERNANCE=R1.
- RELEASE_MODEL=ONE_INTEGRATED_RELEASE.
- SOURCE base: `18d0e1bd53d40da002872471924af41d001dd8bb`.
- Rama SOURCE: main.
- Procedencia: feat/g2-nas-integral-candidate-r1.
- Integracion local autorizada por MSE Actual.
- Composicion funcional: 43 archivos, 41 preservados y 2 deltas incorporados.
- SOURCE commit/push: HOLD.

### Alcance funcional

- Archivado documental R2/NAS y nomenclatura.
- Visor NAS desacoplado del procesamiento.
- Tickets HMAC y autorizacion contextual.
- Rutas Gateway y Documentos.
- Verificacion de integridad SHA-256.
- Regularizacion frontend condicionada al procesamiento.
- Preservacion de carga normal, TEMP, OCR, confirmacion y recuperacion.
- Compatibilidad integral pendiente de validacion SOURCE.

### Migracion

- Archivo: `infra/postgres/migrations/0026_archivados_documentales.sql`.
- SHA-256: `609bb06532b8bcc745a0caff695bd60e20eb98079e33436b542c9aae0343aae6`.
- Aplicacion anterior acreditada en G2.
- No repetir migracion ni modificar SQL aplicado.

### Inventario integrado SHA-256

| Archivo | SHA-256 |
|---|---|
| `apps/api-gateway/src/documentos/documentos.controller.ts` | `473bb53d6df135247b3ad3bffaecc0cdc298757244cac96acaa6f6dd22d57288` |
| `apps/ms-documentos/src/documental-v2/documental-v2.module.ts` | `b0a03333b12ccb9bd527c32363043e340441255181cff6dfacf4139c3da94a67` |
| `apps/ms-documentos/src/documental-v2/use-cases/orquestar-confirmacion-documental-v2.usecase.ts` | `58118bc83120da40553b976cb365e5efe8be423187fc755a802d3c06d8d29a5d` |
| `apps/ms-documentos/src/documental-v2/use-cases/regularizar-obligacion-op-factura.usecase.ts` | `4fd4511abbe72101050d337cd4bfdfbfd966e87bca40b60b24bcb2db3686183a` |
| `apps/ms-documentos/src/documental-v2/use-cases/regularizar-obligacion-op-recibo-honorario.usecase.ts` | `8afcaccb390f895b7d794a6b50adfec186096f168a876fcbfda1aeea3ee61fa4` |
| `apps/ms-documentos/src/documentos/archivado/archivado-core.module.ts` | `22a9747aaf1d378d3e3015967d5ff42a25d163e140c286dbb078dc85d19bee68` |
| `apps/ms-documentos/src/documentos/archivado/archivado-documental.service.ts` | `dc25a558dd6fe536437ac37153da263984f9544aac585f441d0b3d3a084a119e` |
| `apps/ms-documentos/src/documentos/archivado/archivado-exclusion.ts` | `46f9d63f6f17140275b467e5f2f5c818b93382f419c31a29f2138c7de3e96bb4` |
| `apps/ms-documentos/src/documentos/archivado/archivado-move.service.ts` | `82d5e11612ef8433b0302d0bf16a86b261ced15ff132bac981cb4a74fd750ef2` |
| `apps/ms-documentos/src/documentos/archivado/archivado-nomenclatura.ts` | `33767c8103da52384df5326c5e3900b99bb466e5d9f328a1243c0e7efe440548` |
| `apps/ms-documentos/src/documentos/archivado/archivado-preview-token.ts` | `46cd2c64c16561f2b37b22fab5f2ad789fe72997af85fcc19796b9c067df49fc` |
| `apps/ms-documentos/src/documentos/archivado/archivado-r2.adapter.ts` | `64b16e5b258d70c306dcee7cd9ea1823db9097cacfe05804404fc93a9ea93273` |
| `apps/ms-documentos/src/documentos/archivado/archivado-runtime.service.ts` | `209733167e66d4e42e6f427fc098022a2d58cbf6b395fdf7c5995f635fb2f219` |
| `apps/ms-documentos/src/documentos/archivado/archivado-runtime.spec.ts` | `01d5cd7b3968cb542bc4e66e1ebccf6d7b65a9a338f60a088d635ee19e4d3850` |
| `apps/ms-documentos/src/documentos/archivado/archivado-seguridad.ts` | `3879685434de202a60fbae08b18751192cd4538eddeab81905d3a25c8f282532` |
| `apps/ms-documentos/src/documentos/archivado/archivado-smb.adapter.ts` | `e63d6d7a74f15709164fe94a344fc1daf3f45c420aa3621d8afd7a4cf236aa2f` |
| `apps/ms-documentos/src/documentos/archivado/archivado-writers.spec.ts` | `779b56e453b98f37ed2bb56f0f49ac794f6c602b547655dd132ef1dd38efd5be` |
| `apps/ms-documentos/src/documentos/archivado/archivado.controller.ts` | `9482baf62946f7429f2e3cb4f1a3e3fa3b03e65ced2770213b67cd613663bc70` |
| `apps/ms-documentos/src/documentos/archivado/archivado.repository.ts` | `d1654e584ef28a500c27d70ea35d80ba38af5d3a733b3b449c3c81def613478a` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.persistence.ts` | `79a9674309fe919065886ab311481166de6cf52470533e17c3013e4d8a35c4a2` |
| `apps/ms-documentos/src/documentos/carga-segura/carga-segura.storage.ts` | `4415df7b34aa5edc1f9dd24d1302b8b51845e0edb6fde2cf9a3ad75256ba466b` |
| `apps/ms-documentos/src/documentos/documentos-preview.nas-contract.spec.ts` | `1b81854d3a9f39c42998f26cc1fb3a6383c69598c27c13e15bb6be1fec16ff18` |
| `apps/ms-documentos/src/documentos/documentos-preview.service.ts` | `5e3f239449da7a630a7557132080f92c3ec282c8b2e5d7f9a73ec9d85a68a45c` |
| `apps/ms-documentos/src/documentos/documentos-upload.service.ts` | `1a038da40d761136abf8db0ed18320816b60e3dd70ee991e1c1269b3183cd64d` |
| `apps/ms-documentos/src/documentos/documentos.controller.ts` | `634f0d039237f82a765ee011a42ed0c1f9a5bceb2b2e20d82c6a839610058811` |
| `apps/ms-documentos/src/documentos/documentos.module.ts` | `a4153aa7788b16b779edaf9cefd9651aecf43be24ba35e818f75b53b44b8e5dd` |
| `apps/ms-documentos/src/documentos/documentos.repository.ts` | `8d6b1f408c88de79f79681484a5c4d6e824aae560711d4fa8935097a31ab7f0b` |
| `apps/ms-documentos/src/documentos/documentos.service.ts` | `5a52f544922253405010615335009ea4551f65aed32116bb604a1869681facbe` |
| `apps/ms-documentos/src/documentos/orden-pago/orden-pago-archivo.repository.ts` | `030c344a85b02176025489f0cf31a2e1504a79515bc88c25b2ed8eea0ca10b60` |
| `apps/ms-documentos/src/documentos/orden-pago/orden-pago-archivo.service.ts` | `606583bb8afecbbec50603731140028b59ab0ab10e787f0f488bdc37b2c77ac1` |
| `apps/ms-documentos/src/documentos/tmp/tmp.service.ts` | `24c4fc5e3f5eaf46da79bd30e1b04621e163cf864be7826dcb01408bb3a7d157` |
| `apps/web-admin/src/components/compras/CompraExpedienteEditor.tsx` | `ed6297cb14d8256a0c1e25dd907bc3d950b7b8e8999d845d621556438178112b` |
| `apps/web-admin/src/components/documentos/ArchivadoResumen.tsx` | `3ccb796a291366a639aacf7eeeacb9f91a2acd2fba201d1fa82775717fd55bdf` |
| `infra/postgres/migrations/0026_archivados_documentales.sql` | `609bb06532b8bcc745a0caff695bd60e20eb98079e33436b542c9aae0343aae6` |
| `infra/postgres/migrations/manifest.sha256` | `f4ea628f89fa26fbaed078c25db1957172f364219d71400ee4c1c92420737f8f` |
| `tests/r2-nas/archivado-adapters.test.cjs` | `97e3abc4ad502ac6ea9d56089849c58a59a6f31c3c90c99e4e40e0eecc31ea41` |
| `tests/r2-nas/archivado-core.test.cjs` | `8fa0979c115f0459547441a992ce9f439d8679efa5384dafbbad0fcaa0d898bc` |
| `tests/r2-nas/archivado-domain.test.cjs` | `004e2ee5d2e135ca1bf22f39416ecd90ca02dc40a531dda0a2ec5d41a97ff686` |
| `tests/r2-nas/archivado-exclusion.test.cjs` | `d4d13335fdb336164b5892e214496b76f60657b6f930227021d272ccbf423083` |
| `tests/r2-nas/archivado-move.test.cjs` | `a0aa24d90278a1f3c481003f6637f03fd78abcd28a832042cd214c973b6e933e` |
| `tests/r2-nas/archivado-preview.test.cjs` | `570720ee0f8323f2ea77c5f06d6d90d76545f6876213b2ba8310c000e9aa2fce` |
| `tests/r2-nas/archivado-staging.test.cjs` | `efb7119df00500c57e2f8d3038b364f1b58816ff3412c22e25194bc37056b482` |
| `tests/r2-nas/verify-offline.cjs` | `0ff40d8554d6e6356884a391031965fc59dff8ad992b19d4ce4b343875e9468c` |

### Configuracion DEV prevista

- SOURCE nativo, Node v24.16.0 y PNPM.
- Cloudflare R2 DEV directo.
- OCR Python systemd y NATS existentes.
- NAS DEV: GESTION-DOCUMENTARIA/_DEV_DOCUMENTAL_PLATFORM.
- R2_NAS_VIEWER_ENABLED=true.
- R2_NAS_ARCHIVE_ENABLED=false.
- R2_NAS_PUBLIC_GATEWAY_URL=http://localhost:3000.
- Secreto HMAC y credenciales fuera de Git.
- R2 DELETE debe permanecer deshabilitado.
- Configuracion efectiva runtime pendiente.

### Evidencias y pendientes

- Candidato: PNPM offline PASS, paquetes internos 3/3 PASS.
- Candidato: Documentos y Gateway build exit 0.
- Candidato: Web build exit 1 por rechazo de URL local.
- HMAC 7/7 y Jest 13/13 PASS anteriores.
- NAS archivo 546: lectura e integridad acreditadas anteriormente.
- NAS bytes: 388820.
- NAS SHA-256: 1fc2f2755fb1e04599d110a4d5bc73327612ff73123010efae006788dd347295.
- SOURCE integracion funcional: 43/43 conciliados.
- SOURCE build integral: PENDING.
- SOURCE runtime: PENDING.
- HTTP E2E 546: PENDING.
- Validacion visual PO: PENDING.
- Aceptacion funcional PO: PENDING.
- Enterprise, GHCR y EC2: HOLD.

La presente adenda registra integracion local, no acredita
publicacion Git, aceptacion funcional ni despliegue productivo.

### Acreditacion build integral y pruebas focales SOURCE

- Node v24.16.0; PNPM 11.4.0.
- MS Auth build: PASS.
- MS Documentos build: PASS.
- API Gateway build: PASS.
- Web Admin build formal: PASS.
- Web build con URLs HTTPS institucionales y flag local false.
- No se modifico la validacion de seguridad Web.
- Build integral SOURCE: 4/4 PASS.
- Evidencia: /home/loxi1/bbti-source-build-zqQj15.
- Pruebas focales SOURCE: 2 suites, 13/13 PASS.
- Ajuste exclusivo de dos archivos de pruebas.
- Sin cambios adicionales de codigo funcional.
- PostgreSQL configurado: gestion_documental_g2_prodclone_20261028.

Hashes actualizados que prevalecen sobre el inventario inicial:

- `apps/ms-documentos/src/documentos/archivado/archivado-runtime.spec.ts`: `4bf7f9290195b178640326b089a20e76b9431df761d4103e19be454d847bfa11`.
- `apps/ms-documentos/src/documentos/documentos-preview.nas-contract.spec.ts`: `fbb1bcc212cbbf786907130e2d71f253cd7662a23850d7f746b3bd96cb249f1b`.

- Runtime y HTTP E2E: pendientes.
- Validacion visual PO: pendiente.
- SOURCE commit/push: HOLD.


## 2026-11-23 — BBTI_NAS_MVP_TRANSVERSAL_SOURCE_COMPLETION_R1

Incremento local SOURCE sobre main `18d0e1bd53d40da002872471924af41d001dd8bb`.
Conserva los cambios acumulados anteriores. Sin commit, push, promoción ni activación runtime.
Estado: IMPLEMENTACION_PARCIAL_VALIDADA_OFFLINE; no acredita cierre integral del MVP ni aceptación PO.

### Implementación nueva acreditada técnicamente

- Un único runtime compartido mediante ArchivadoCoreModule y CargaSeguraStorageModule; sin ciclo Documentos/DocumentalV2 ni proveedor R2 duplicado.
- ArchivadoPostcommit recoge documento y archivo exactos, deduplica, aísla solicitudes concurrentes y ejecuta después de resolver el commit exterior. Rollback no procesa; fallo posterior no revierte la confirmación.
- Integración de la frontera postcommit en Compras TEMP, confirmación V2/recuperación Almacén, confirmación simple, OP inicial con TEMP, regularizaciones Factura/RH OP y aceptación de versiones. Las variantes sin regla siguen bloqueadas individualmente.
- Selector exacto con versión opcional y OP sin expediente, acreditada mediante principal, contenedor, empresa/cliente y relaciones persistidas; no fabrica expediente.
- Preparación semántica previa a promoción para regularizadores Factura/RH OP, consumiendo el periodo OP existente y conservando la reserva hasta asociación final.
- Principales de igual tipo/número pero diferente identidad no se colapsan. Colisión de nomenclatura bloquea archivado sin inventar variante.
- Reintento de TEMP ya archivado usa evidencia durable y no exige HEAD/PUT del definitivo eliminado.
- Lectura NAS sin privilegios de confirmación OCR, manteniendo JWT/contexto. Resumen Gateway conserva control contextual sin exigir confirmar OCR. Regularización conserva autorización de escritura.
- Fallback R2 cuando NAS falla y R2 está PRESENTE; R2 eliminado nunca produce URL R2 de fallback, incluso con visor deshabilitado.
- Parámetros NAS por entorno y origen público HTTPS productivo mediante allowlist exacta. No se modificaron configuraciones activas ni credenciales.

### Política y configuración preparada, NO activada

- R2_NAS_ARCHIVE_ENABLED: registro; R2_NAS_VIEWER_ENABLED: lectura; R2_NAS_AUTO_ENABLED: procesamiento postcommit (nuevo, false por defecto).
- Ámbito DEV explícito: R2_NAS_DEV_ALLOWED_FILE_IDS, R2_NAS_DEV_ALLOWED_EXPEDIENTE_IDS o R2_NAS_DEV_ALLOWED_OP_IDS. Listas de enteros positivos, vacías por defecto. OP se contrasta con relaciones persistidas, no con metadata aportada.
- R2_NAS_DEV_DELETE_ENABLED: false por defecto; exige NODE_ENV=development, destino SYNOLOGY_DEV, visor aceptado e identidad exacta autorizada. No existe habilitación DELETE general/productiva.
- Host/share/root/user: R2_NAS_SMB_HOST, R2_NAS_SMB_SHARE, R2_NAS_SMB_ROOT, R2_NAS_SMB_USER. DEV mantiene valores acreditados. Producción exige valores explícitos y rechaza raíz DEV. Archivo protegido existente: R2_NAS_SMB_AUTH_FILE.
- URL pública: R2_NAS_PUBLIC_GATEWAY_URL; producción exige HTTPS y pertenencia exacta a R2_NAS_PUBLIC_GATEWAY_ALLOWED_ORIGINS. Mantiene secreto de tickets existente, sin publicarlo.
- Archivo 546: entrada focal cerrada. Archivos 546/552/553 excluidos de procesamiento ordinario/manual/diario nuevo.

### Validación ejecutada

- Node offline: 116/116 PASS, siete suites; typecheck estricto del núcleo PASS. Evidencia temporal `/tmp/bbti-archive-offline-PlrpHe/result.json` y logs por suite.
- Jest MS Documentos: 198/198 PASS, 14 suites focales (archivado, preview, TMP, orquestador, OP, materializadores y regularizadores).
- Jest Gateway: 2/2 PASS, `src/documentos/documentos.archivado-read.spec.ts`.
- Total focal: 316 PASS, 0 FAIL en los resultados finales de las suites ejecutadas.
- Builds Nest MS Documentos y Gateway PASS con configuración extendida de tsconfig.build.json y salida aislada en `/tmp/bbti-nas-mvp-transversal-build-r1/`, sin sobrescribir dist en uso.
- El typecheck general que incluye todos los fixtures del repositorio encontró errores fuera de las suites modificadas (constructores/mocks históricos). No se presenta como PASS global; los builds de producción y el typecheck focal sí pasaron.
- Sin pruebas integradas DB/SMB/R2 ni aceptación visual nueva. Migración 0026 no modificada ni ejecutada; SHA256 observado `609bb06532b8bcc745a0caff695bd60e20eb98079e33436b542c9aae0343aae6`.

Comandos de validación reutilizables:

```bash
BBTI_EXISTING_DEPS_SOURCE=/home/loxi1/projects/apps/documental-platform node tests/r2-nas/verify-offline.cjs
pnpm --filter @documental/ms-documentos exec jest --runInBand --runTestsByPath src/documentos/archivado/archivado-postcommit.spec.ts src/documentos/archivado/archivado-configuracion.spec.ts src/documentos/archivado/archivado-core.module.spec.ts src/documentos/archivado/archivado-runtime.spec.ts src/documentos/documentos-preview.nas-contract.spec.ts src/documentos/factura-temp/factura-temp-materialization.service.spec.ts src/documentos/recibo-honorario-temp/recibo-honorario-temp-materialization.service.spec.ts src/documental-v2/use-cases/regularizar-obligacion-op-factura.spec.ts src/documental-v2/use-cases/regularizar-obligacion-op-recibo-honorario.spec.ts src/documental-v2/use-cases/orquestar-confirmacion-documental-v2.usecase.spec.ts src/documentos/orden-pago/orden-pago-archivo.service.spec.ts src/documentos/tmp/tmp.service.spec.ts src/documentos/factura-temp/factura-temp-materialization.repository.spec.ts src/documentos/recibo-honorario-temp/recibo-honorario-temp-materialization.repository.spec.ts
pnpm --filter @documental/api-gateway exec jest --runInBand --runTestsByPath src/documentos/documentos.archivado-read.spec.ts
```

### Pendientes reales y límites del resultado

- Se conservan NUEVO_TARDIO y la protección ARCHIVADO_ORIGEN_PREVIO_REQUIERE_REGULARIZACION. Canonicaliza antes de NAS, pero su objeto técnico previo no se elimina automáticamente; tiene contexto durable y bloqueo identificable. No se acredita el ciclo completo DELETE para esos casos.
- En cargas con identidad conocida solo al confirmar, la canonicalización tardía aún ocurre después del commit documental y antes de copiar NAS. No se acredita el orden íntegro materialización canónica antes del commit para todos los caminos.
- Sustentos de transferencia/detracción y versiones: propuestas preparadas y probadas únicamente en resolverNombrePropuesto(), sin llamadas desde el flujo real. Requieren aprobación literal PO. Seguros, independientes sin principal y extensiones no PDF sin regla recuperada permanecen bloqueados.
- La ruta común y nombres aprobados V1 están implementados; no se declara cobertura integral de todos los escritores/orígenes ni aceptación transversal visual.
- Regularización utiliza el mismo motor y selectores exactos; no se instaló programación diaria. La UI existente por expediente no se amplió con una pantalla específica para OP sin expediente.
- MSE/PO deben coordinar actualización ordinaria únicamente de MS Documentos y Gateway. Auth/Web/OCR/DB/NATS no se reinician por este incremento. No se arrancaron ni detuvieron servicios en esta ejecución.
- Sin SQL operativo, transferencias, DELETE real, infraestructura, Enterprise, GHCR ni EC2. Cierre 546 y preservación 552/553 no revalidados ni intervenidos.


## 2026-11-23 — Continuación directa: cierre de ingeniería NAS para variantes aprobadas

Complementa aditivamente BBTI_NAS_MVP_TRANSVERSAL_SOURCE_COMPLETION_R1. No elimina ni reinterpreta la evidencia histórica de la sección anterior. SOURCE permanece main `18d0e1bd53d40da002872471924af41d001dd8bb` con el incremento local sin commit/push.

ESTADO: ENGINEERING_APPROVED_VARIANTS_PASS_OFFLINE; aceptación integrada PO pendiente. No es aceptación productiva ni evidencia de operaciones físicas nuevas.

### Cierres implementados

- `ArchivadoMaterializacionService.ejecutar()` reserva durablemente el destino antes del COPY/PUT, reutiliza el escritor R2 existente y su exclusión, verifica contenido e identidad, y actualiza referencias/confirmación en la transacción documental antes de su commit final. La reserva independiente se obtiene por un canal reservado adquirido antes de los bloqueos de negocio; concurrencia acotada, sin nuevo pool, servicio, PID o temporizador.
- El rollback conserva el origen y la reserva no confirmada; el destino ya creado se verifica y reutiliza en el reintento sin otro PUT. No hay NAS dentro de la transacción documental. No se elimina el respaldo de origen durante la preparación.
- El puente final bloquea archivo/documento, utiliza los resolutores documentales existentes, y consume la emisión propia o la Factura/OP organizadora persistida. No usa el mes del upload como sustituto. Una Factura fundadora encuentra su principal también por `grupos_factura.factura_documento_id`.
- Carga guiada y candidata de versión persisten tenant/workspace/actor; Gateway deriva esos encabezados del JWT validado. El materializador tardío ordinario puede así operar con identidad completa. El flujo sin identidad válida falla antes del PUT.
- Compras TEMP, materializadores Factura/RH OP y OP inicial conservan la preparación semántica existente. Cargas normales/Almacén y confirmaciones V2/simple completan la materialización cuando la identidad se conoce al confirmar. Todos reutilizan el postcommit exacto ya implementado. Versiones y sustentos no aprobados siguen bloqueados individualmente.
- Para documentos nuevos correctamente materializados el MOVE recibe ruta/nombre definitivos persistidos, modo NUEVO, sin recalcularlos. NUEVO_TARDIO queda para recuperación/regularización; ARCHIVADO_ORIGEN_PREVIO_REQUIERE_REGULARIZACION permanece intacto y probado.
- El origen técnico de una materialización nueva tiene identidad durable `origenMaterializacion`. Con DELETE explícitamente autorizado, después de verificar NAS/visor se comprueban sus referencias, bytes y SHA256; se registran ORIGEN_INTENTO, ORIGEN_RESPUESTA y ORIGEN_AUSENCIA por lease/CAS antes de completar la eliminación del definitivo R2. La respuesta perdida seguida de 404 no acredita autoría ni dispara otro DELETE. No hay tabla adicional ni modificación de 0026.
- Las pruebas acreditan ausencia de copias técnicas y definitivas R2 al completar el ciclo simulado autorizado. Con DELETE deshabilitado, ambas copias se preservan deliberadamente y el trabajo queda recuperable; esto no se presenta como MOVE físico completado.

### Validación real de esta continuación

- Recuperados: 195/195 Jest Documentos (13 suites afectadas) y 5/5 Gateway (dos suites, incluyendo propagación de identidad).
- Último pase focal pendiente completado tras la interrupción: 69/69 Node, tres suites (dominio 21, MOVE 31, adaptadores 17), cero fallos; typecheck estricto del núcleo PASS.
- Evidencia del pase final: `/tmp/bbti-archive-offline-cZKfGV/archivado/result.json` y tres logs del mismo directorio. Los pases completos anteriores quedan conservados, sin duplicarlos como nuevas pruebas.
- Builds Nest Documentos y Gateway PASS con salidas separadas del runtime en `/tmp/bbti-nas-mvp-transversal-build-r1/`. Documentos recompilado al reanudar para incluir FOR UPDATE OF f,d. Gateway PASS recuperado de la ejecución previa, sin reconstrucción innecesaria.
- BBTI_ARCHIVE_SUITE_FILTER confirmado aplicado en `tests/r2-nas/verify-offline.cjs`; selección limitada a nombres de suites conocidos.
- `git diff --check` PASS. Índice Git vacío. 0026 conserva SHA256 `609bb06532b8bcc745a0caff695bd60e20eb98079e33436b542c9aae0343aae6`; no se aplicó ni modificó.

Reproducción focal, offline:

```bash
BBTI_EXISTING_DEPS_SOURCE=/home/loxi1/projects/apps/documental-platform BBTI_ARCHIVE_SUITE_FILTER=archivado-domain.test.cjs,archivado-move.test.cjs,archivado-adapters.test.cjs node tests/r2-nas/verify-offline.cjs
pnpm --filter @documental/ms-documentos exec jest --runInBand --runTestsByPath src/documentos/archivado/archivado-materializacion.spec.ts src/documentos/archivado/archivado-runtime.spec.ts src/documentos/archivado/archivado-postcommit.spec.ts src/documentos/archivado/archivado-core.module.spec.ts src/documentos/documentos-upload.archivado.spec.ts src/documentos/documentos-upload.service.spec.ts src/documentos/factura-temp/factura-temp-materialization.service.spec.ts src/documentos/recibo-honorario-temp/recibo-honorario-temp-materialization.service.spec.ts src/documental-v2/use-cases/orquestar-confirmacion-documental-v2.usecase.spec.ts src/documental-v2/use-cases/regularizar-obligacion-op-factura.spec.ts src/documental-v2/use-cases/regularizar-obligacion-op-recibo-honorario.spec.ts src/documentos/orden-pago/orden-pago-archivo.service.spec.ts src/documentos/tmp/tmp.service.spec.ts
pnpm --filter @documental/api-gateway exec jest --runInBand --runTestsByPath src/documentos/documentos.controller.spec.ts src/documentos/documentos.archivado-read.spec.ts
```

### Configuración para la futura aceptación DEV, no aplicada

Antes del único arranque coordinado y antes de crear el expediente nuevo, establecer una fecha UTC de corte y conservarla durante toda la aceptación/reintentos. No se cambia por cada documento. La fecha controla elegibilidad, nunca el periodo contable.

```bash
export NODE_ENV=development
export R2_NAS_DESTINATION=SYNOLOGY_DEV
export R2_NAS_ARCHIVE_ENABLED=true
export R2_NAS_VIEWER_ENABLED=true
export R2_NAS_AUTO_ENABLED=true
export R2_NAS_DEV_NEW_DOCUMENTS_ENABLED=true
export R2_NAS_ACTIVATION_FROM="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
export R2_NAS_DEV_EMPRESAS=BBTI
export R2_NAS_DEV_CLIENTE_IDS=2
export R2_NAS_DEV_ALLOWED_FILE_IDS=
export R2_NAS_DEV_ALLOWED_EXPEDIENTE_IDS=
export R2_NAS_DEV_ALLOWED_OP_IDS=
export R2_NAS_DEV_DELETE_ENABLED=false
```

La configuración admite expedientes creados después del corte desde su primera confirmación y OP nuevas sin expediente mediante relaciones persistidas. Excluye archivos históricos y 546/552/553. No exige conocer previamente archivoId/expedienteId ni reiniciar por documento.

El cargador institucional debe mantener DB/R2/NATS del `.env` DEV acreditado, aplicando después solo estas variables NAS públicas. Ejemplo para el futuro arranque de Documentos, únicamente con el servicio anterior detenido ordinariamente, puerto libre y coordinación PO/MSE:

```bash
node -e 'const {parseEnv}=require("node:util");const {readFileSync}=require("node:fs");const {spawnSync}=require("node:child_process");const env={...process.env,...parseEnv(readFileSync(".env","utf8"))};const keys=["R2_NAS_DESTINATION","R2_NAS_ARCHIVE_ENABLED","R2_NAS_VIEWER_ENABLED","R2_NAS_AUTO_ENABLED","R2_NAS_DEV_NEW_DOCUMENTS_ENABLED","R2_NAS_ACTIVATION_FROM","R2_NAS_DEV_EMPRESAS","R2_NAS_DEV_CLIENTE_IDS","R2_NAS_DEV_ALLOWED_FILE_IDS","R2_NAS_DEV_ALLOWED_EXPEDIENTE_IDS","R2_NAS_DEV_ALLOWED_OP_IDS","R2_NAS_DEV_DELETE_ENABLED"];for(const k of keys)if(process.env[k]!==undefined)env[k]=process.env[k];env.NODE_ENV="development";const r=spawnSync("node",["--enable-source-maps","dist/main"],{cwd:"apps/ms-documentos",env,stdio:"inherit"});process.exit(r.status??1)'
```

El build validado usa salida separada, no reemplaza el dist activo. Antes de un arranque posterior, preparar los dist de los dos servicios afectados mediante los builds institucionales desde SOURCE. No reiniciar Auth/Web/OCR/DB/NATS por este incremento.

DELETE permanece false; habilitar true solo bajo autorización física explícita PO, antes del arranque coordinado de esa aceptación. No se habilita aquí. Mantener las configuraciones existentes de autenticación NAS, R2 y tickets, sin copiar secretos.

En producción el procesamiento ordinario no depende de listas DEV: `R2_NAS_NEW_DOCUMENTS_ENABLED` y la fecha de activación consideran archivos nuevos acreditados. DELETE productivo continúa deshabilitado; no hay promoción/configuración productiva autorizada por este registro.

### Matriz única de decisiones literales pendientes

P = OC, OS u OP con asociación válida; N = número persistido del principal.

| Variante | Patrón preparado, inactivo | Decisión |
|---|---|---|
| Transferencia | `P_N__TRANSFERENCIA_BANCO_OPERACION.pdf` | Aprobación literal PO pendiente |
| Detracción | `P_N__DETRACCION_BANCO_OPERACION.pdf` | Aprobación literal PO pendiente |
| Versión | `<nombre-v1-sin-extension>__V<version>.pdf` | Aprobación literal PO pendiente |
| Seguro, independiente sin principal, no PDF | Sin patrón aprobado recuperado | No inventar; permanece bloqueado individualmente |

Las variantes V1 PDF aprobadas OC/OS/OP, Factura OC/OS/OP, Guía/NI OC/OS y RH OP conservan sus patrones literales. No se activaron los patrones propuestos.

### Identidad de código y restricciones conservadas

- archivado-materializacion.service.ts: `17ec83aeaa0fed096cebe95c59a5e3c9c23b613028675a26ae7c54a9155a4c2b`.
- archivado-documental.service.ts: `ab0517b25c83e7b2785803eecd837698a056ef6caadd0671a145270db10c4fd4`.
- archivado-move.service.ts: `0b247a014272eab4072a67a1c4bef9b6b9a1178a7fbbd3600db7c8ba9c71c5cc`.
- archivado-runtime.service.ts: `d25014107debb1d3a237756966c0fa4004e6d8e38c85d76ac09617b7c5f2370d`.

Sin SQL operativo, cambios DB, transferencias, DELETE real, reinicios, commits, push, Enterprise, GHCR o EC2. Sin intervención física de 546/552/553. Aceptación integrada y visual PO pendiente; las pruebas offline no la sustituyen. No quedan bloqueos de ingeniería identificados para las variantes aprobadas; las variantes sin regla literal permanecen sujetas a la decisión indicada.


## 2026-11-23 — BBTI_NAS_COMPRAS_TEMP_SERIALIZATION_FIX_R1

Corrección focal SOURCE durante aceptación física. Sin activación runtime ni nueva aceptación funcional.

### Causa acreditada

La ruta `TmpService.documental()` → `ArchivadoDocumentalService.prepararCompras()` → `ArchivadoRepository.reservar()` pasaba un objeto JavaScript en el parámetro **$6::jsonb** del INSERT de `documentos.archivados_documentales` (columna `contexto`). El mismo defecto estaba presente en el SELECT de comprobación de replay.

El cliente institucional se crea en `packages/database/src/index.ts` con `postgres(...)` y posteriormente se comparte con `drizzle(sql, {schema})`. El driver Drizzle sustituye los serializers JSON/JSONB (OID 114/3802) por una función transparente. Por ello el objeto llega sin serializar al Bind de postgres@3.4.9 y a `Buffer.byteLength()`, reproduciendo `TypeError / ERR_INVALID_ARG_TYPE`. Sin inicializar Drizzle, la misma prueba pasa: no es evidencia suficiente probar solo un cliente postgres aislado.

La sentencia exacta se contrastó mediante Parse/Describe sin ejecución del INSERT. Tipos de sus 17 parámetros: `2950,25,23,20,23,3802,25,23,23,25,25,25,1043,20,25,25,23`. Únicamente el sexto valor produjo tipo wire `object`; bigint, fechas ISO y restantes valores comprobados serializan correctamente.

### Cambio mínimo y alcance compartido

- `apps/ms-documentos/src/documentos/archivado/archivado.repository.ts`, `reservar()`: serializa una sola vez `JSON.stringify(i.contexto)` y utiliza el texto JSON en INSERT y replay.
- No se cambian serializers globales, adaptadores de conexión ni configuración Drizzle. El servidor sigue recibiendo JSONB objeto, no una cadena JSON doblemente codificada.
- La corrección se comparte con Compras TEMP, OP, materialización de confirmación y registro/regularización mediante el repositorio común. No se detectó otra entrada de objeto JSON crudo en los adaptadores unsafe del núcleo revisado; las demás evidencias JSON ya se pasan serializadas.
- Se preservan los cambios anteriores de TmpRepository, autorización, nomenclatura, reserva permanente, CAS, auditoría, postcommit y protecciones DELETE.

### Regresión efectiva y verificaciones

- Nuevo `tests/r2-nas/archivado-postgres-readonly.cjs`: opt-in exclusivamente DEV, postgres@3.4.9 inicializado con Drizzle, sesión `default_transaction_read_only=on`, identidad exacta de base. Captura las sentencias generadas por el repositorio SOURCE y describe sus tipos sin ejecutar escrituras; ejecuta SELECT con los mismos parámetros/tipos, reproduce el fallo anterior y verifica el round-trip corregido de INSERT y replay. Bigint y fecha ISO PASS. Sin cambios de node_modules ni dependencias.
- PostgreSQL DEV identificado: contenedor existente `bbti-mvp3005-postgres`, IP `172.29.0.2`, base `gestion_documental_g2_prodclone_20261028`. La inspección Docker leyó exclusivamente nombre/IP/puertos; no variables ni credenciales.
- Consulta READ_ONLY de TEMP 385: `almacenada`, vigente, origen registrado, `promovida_en=NULL`, `documento_id=NULL`, `archivo_id=NULL`, `requiere_reconciliacion=false`, sin destino/reserva en metadata, cero archivos y cero reservas asociados. Estado idéntico antes/después de la prueba. Recuperabilidad SQL acreditada; objeto R2 no consultado ni promovido.
- Node focal: **53/53 PASS** (dominio 21, MOVE/repositorio 32); typecheck estricto PASS. Evidencia `/tmp/bbti-archive-offline-S3jF7w/archivado/result.json` y logs del mismo directorio.
- Jest focal: **31/31 PASS**, `tmp.documental.spec.ts` y `archivado-materializacion.spec.ts`.
- Build Nest MS Documentos PASS, con salida separada en `/tmp/bbti-nas-serialization-fix-r1-build/dist/`, sin sobrescribir el dist activo. Gateway no afectado; no reconstruido.
- `git diff --check` PASS. No se promovió TEMP 385 ni se ejecutaron COPY, PUT, DELETE o escrituras PostgreSQL.

Comandos reproducibles (no son autorización de promoción ni de reinicio):

```bash
BBTI_PG_READONLY_REGRESSION=1 node tests/r2-nas/archivado-postgres-readonly.cjs
BBTI_EXISTING_DEPS_SOURCE=/home/loxi1/projects/apps/documental-platform BBTI_ARCHIVE_SUITE_FILTER=archivado-domain.test.cjs,archivado-move.test.cjs node tests/r2-nas/verify-offline.cjs
pnpm --filter @documental/ms-documentos exec jest --runInBand --runTestsByPath src/documentos/tmp/tmp.documental.spec.ts src/documentos/archivado/archivado-materializacion.spec.ts
```

Identidad del incremento:

- Repositorio SOURCE corregido SHA256: `3c0dd53dea07b691a3875a202a7173d950dc258402241f5eaff37f5f5dee004b`.
- Regresión READ_ONLY SHA256: `d0f11edc22517669e4a875095d3554e2733bab8114f0aa2d2628e31bfb1fee7a`.
- Repositorio compilado SHA256: `2582a6dcdde42e2149e937e7f041db784fcad2a211ebaf28531f3071b49094a5`.

SOURCE_FIX=VALIDATED. ACTIVE_RUNTIME_UPDATE=PENDING_MSE_PO. TEMP_385_RETRY=NOT_EXECUTED.
Sin reinicios, migraciones, modificaciones de configuración, credenciales, escrituras DB, R2/NAS físicos, intervención de archivos 546/552/553, commit/push, Enterprise, GHCR ni EC2. Producción intacta. La nueva confirmación física no se declara PASS y no se ejecuta automáticamente.


## Continuidad automática NAS transversal — BBTI_NAS_AUTOMATIC_ELIGIBILITY_CONTINUITY_R1

Corrección SOURCE de elegibilidad DEV: se conserva el corte `2026-11-24T02:24:30Z`, confirmación documental, metadata `archivadoNuevo=true` y fecha de creación del archivo posterior al corte. Se elimina únicamente la exigencia de antigüedad del expediente/documento principal: un archivo nuevo elegible puede pertenecer a un expediente existente. Los archivos 546/552/553 siguen excluidos. Las listas históricas de IDs no permiten eludir estos controles.

Autorización simultánea por pares explícitos `R2_NAS_DEV_CONTEXTS=[{"empresa":"BBTI","clienteId":2},{"empresa":"BBTEC","clienteId":1}]`. No se cruzan empresas y clientes mediante producto cartesiano; configuración malformada deniega. Compatibilidad con listas antiguas solo cuando definen un único par inequívoco. PostgreSQL debe corroborar empresa/cliente del archivo y su expediente o asociación OP vigente; no se modifica la resolución de periodo ni nomenclatura.

El conector postcommit, alGuardar y procesamiento diario conservan el motor existente. No se añade scheduler, servidor ni consumidor. La copia ordinaria admite ambos contextos; DELETE DEV exige además identidad exacta del conjunto autorizado por PO (reserva3/archivo554/documento549 y reserva4/archivo555/documento550, BBTEC/cliente1/expediente6), whitelist 554/555 y flags existentes. Una whitelist ampliada no amplía esta autorización. Integridad NAS, verificación del visor, referencias físicas, lease/CAS y evidencia durable del motor permanecen obligatorios.

Recuperación preparada en `recuperarPendientesExactosDev` y adaptador `apps/ms-documentos/scripts/recuperar-nas-554-555.cjs`: preflight completo de las dos identidades antes de reclamar, sin volver a confirmar/subir/materializar. Rechaza origen técnico alternativo o NUEVO_TARDIO para este lote, no procesa otras reservas, no repite una eliminación ya completada y detiene el lote ante error informando resultados parciales. El adaptador comprueba base y servidor DEV, no inicia Nest ni utiliza consumidores NATS y solo modifica variables en su propio proceso.

Comando preparado para ejecución posterior MSE/PO; **NO EJECUTADO en esta intervención**, puede producir copia NAS y DELETE exclusivamente de 554/555 tras verificaciones:

```bash
cd /home/loxi1/projects/apps/documental-platform
NODE_PATH="$PWD/apps/ms-documentos/node_modules" \
BBTI_NAS_COMPILED_DIR=/tmp/bbti-nas-eligibility-continuity-r1-build/dist \
BBTI_NAS_RECOVER_554_555=ARCHIVAR_554_555 \
R2_NAS_VIEWER_ACCEPTED=true \
node apps/ms-documentos/scripts/recuperar-nas-554-555.cjs
```

Configuración de continuidad ordinaria, pendiente de incorporación coordinada al runtime activo (no se edita .env ni se reinician servicios aquí): NODE_ENV=development, R2_NAS_DESTINATION=SYNOLOGY_DEV, R2_NAS_ARCHIVE_ENABLED=true, R2_NAS_VIEWER_ENABLED=true, R2_NAS_AUTO_ENABLED=true, R2_NAS_DEV_NEW_DOCUMENTS_ENABLED=true, corte original y pares anteriores. DELETE requiere además R2_NAS_DEV_DELETE_ENABLED=true, R2_NAS_DEV_DELETE_FILE_IDS=554,555 y R2_NAS_VIEWER_ACCEPTED=true. Aplicar las variables públicas después de la carga institucional de configuración para evitar que .env las reemplace. No es necesario reiniciar por cada empresa o documento una vez activada esta configuración conjunta. Otros documentos nuevos pueden archivarse, pero no quedan autorizados para DELETE por esta intervención.

Validación actual: 34/34 pruebas focales PASS (runtime y postcommit); build MS Documentos PASS con salida aislada `/tmp/bbti-nas-eligibility-continuity-r1-build/dist`; sintaxis del adaptador PASS. Gateway no afectado. Logs: `/tmp/bbti-eligibility-final-tests.log` y `/tmp/bbti-eligibility-final-build.log`. Se cubren expediente antiguo/archivo nuevo, ambos pares y cruces rechazados, históricos, configuración inválida, lote exacto y completo, fallo parcial sin reintento, no-op completado y límites DELETE. No se declara aceptación física ni adopción del código por servicios activos.

Hashes del incremento y artefacto:

- `apps/ms-documentos/src/documentos/archivado/archivado-runtime.service.ts`: `fc09a3bec08c686632dd0d788771286ab791b1d020f4b5a0c99e6f3fb4cfcea5`.
- `apps/ms-documentos/src/documentos/archivado/archivado-runtime.spec.ts`: `78c0364a783efe2374eabe9dc34d3d220232e543ed79e26613c4974bc1909d9f`.
- `apps/ms-documentos/scripts/recuperar-nas-554-555.cjs`: `34eddbcf018428a14f39bcfa162de2a65d4528da35469310006527d974250adf`.
- `/tmp/bbti-nas-eligibility-continuity-r1-build/dist/documentos/archivado/archivado-runtime.service.js`: `6e5161a8d62042a12806257e07b457d866bd4fd2451ec8407280df99496582b2`.

REAL_STORAGE_MUTATIONS=NO. SERVICES_RESTARTED=NO. Migraciones, credenciales, nomenclaturas pendientes, archivos protegidos, Enterprise, GHCR y EC2 intactos. Sin commit/push ni consultas productivas.


## 2026-11-24 — BBTI_NAS_TRANSVERSAL_REAL_ACCEPTANCE_CORRECTION_R1

**Estado: CORRECCIONES_FOCALES_VALIDADAS_OFFLINE; aceptación física transversal pendiente.** SOURCE canónico, sin commit/push. Esta adenda sustituye únicamente las restricciones operativas DEV por listas estáticas del incremento anterior; conserva sus evidencias y el corte `2026-11-24T02:24:30Z`.

### Conciliación real READ ONLY

Sesión PostgreSQL `gestion_documental_g2_prodclone_20261028`, `transaction_read_only=on`, sin DDL/DML. Una primera SELECT rechazó una columna no disponible (42703); se corrigió la proyección y la segunda SELECT concluyó. No se consultaron contraseñas, tokens ni datos personales. Se concilió exclusivamente 556–560 y carga392:

| Archivo / documento / reserva | Hecho acreditado SQL | Resultado físico disponible |
|---|---|---|
| 556 / 551 / 5 | OC002952, expediente4, BBTEC/cliente1; R2 y NAS `documentos/2026/01/BBTEC/OC_002952.pdf`; nuevo, NASVERIFICADO, trabajoREINTENTABLE, R2NO_COMPROBADO | HEAD R2 existe,355063 bytes; previewNAS HTTP200 aportado PO |
| 557 / 552 / 6 | FACTURA FF62-00001878, expediente4; ambos destinos `documentos/2026/03/BBTEC/OC_002952__FACTURA_FF62-00001878_20101351921.pdf`; nuevo, NASVERIFICADO, REINTENTABLE, NO_COMPROBADO | PreviewNAS correcto aportado PO; sin nuevo GET ni DELETE |
| 558 / 553 / 7 | **Tipo confirmado OC**, numero000177, expediente6; ambos destinos `documentos/2025/09/BBTEC/OC_000177.pdf`; nuevo, NASVERIFICADO, REINTENTABLE, NO_COMPROBADO | HEAD OC existe,327057 bytes; HEAD FOC_000177.pdf no existe. No se infiere OS por filename |
| 559 / 554 / 8 | GUIA_REMISION T004/307; carga390, expediente4; origen ALMACEN_LEGACY_UPLOAD_GUIA; archivo sin archivadoNuevo; reservaHISTORICO,PENDIENTE. R2 técnico390__..., NAS canónico OC_002952__GUIA_T004-307_20101351921.pdf | PreviewR2 aportado PO; no transferencia nueva |
| 560 / 555 / 9 | NOTA_INGRESO0000003279; carga391, expediente4; origen ALMACEN_LEGACY_UPLOAD_NOTA_INGRESO; archivo sin archivadoNuevo; reservaHISTORICO,PENDIENTE. R2 técnico391__..., NAS canónico OC_002952__NOTA_INGRESO_0000003279.pdf | PreviewR2 aportado PO; no transferencia nueva |
| 561 / 556 / sin reserva | Sustento carga392, TRANSFERENCIA, FINANZAS_EDITAR_UPLOAD, expediente4; clave392__03_TRANSFERENCIA_BBVA_114460_compania_electro.pdf; archivadoBloqueo=VARIANTE_SIN_REGLA_APROBADA | No nomenclatura literal autorizada; no se inventa regla |

La prohibición sobre **archivos**552/553 se conserva; documentoId552/553 de esta tabla no son esos archivos. Todos los registros consultados pertenecen a BBTEC/cliente1.

### Causas y correcciones

1. CargaSeguraPersistence marcaba archivadoNuevo en metadata del documento, pero omitía el flag en metadata del **archivo**, que es lo consumido por el puente y el runtime. Guía/NI se clasificaban como HISTORICO, conservaban clave técnica y quedaban excluidas del postcommit automático. Se añade el flag al INSERT real del archivo cuando feature habilitada. La confirmación existente ahora reserva/materializa el nombre definitivo antes de su commit y registra el archivo exacto para el postcommit. No se modifica periodo/OCR ni se copia lógica del archivador.
2. DELETE DEV seguía limitado a la cohorte554/555: nuevos archivos556+ podían copiarse sin eliminación. Nuevo opt-in `R2_NAS_DEV_DELETE_NEW_CONFIRMED=true` habilita el recorrido DEV nuevo aprobado, sin alta por archivo/reinicio. Antes de construir el motor se vuelve a acreditar en SQL archivo/documento/version, confirmación, markerNuevo, fecha posterior al corte y contexto institucional. Se preservan NAS/visor, exclusión, referencias, lease/CAS, evidencia durable de respuesta y HEAD posterior, incertidumbre y protecciones de origen técnico. No habilita DELETE productivo. El modo legacy exacto554/555 sigue disponible si no se activa el nuevo modo.
3. `R2_NAS_DEV_DYNAMIC_CONTEXTS=true` permite resolver contextos desde las relaciones persistidas verificadas, sin listas estáticas. SQL conserva correspondencia empresa/cliente entre archivo, documento y expediente o principal/grupo OP activo. PROD ya utilizaba relaciones institucionales y no depende de listas DEV; no se activa ni modifica PROD.
4. ComprasTEMP OC/OS/Factura ya utiliza prepararCompras→reserva→promoción→confirmar→postcommit. SQL/HEAD no corroboran la discrepancia FOC reportada. No se modifica tipo ni filename por inferencia. OP inicial y regularizadores Factura/RH mantienen sus puntos prepararOp/prepararRegularizador→promoción→confirmación exacta. La confirmación V2 registra tras asociaciones; no se sustituye por Regularizar ahora.
5. Guided/version upload SOURCE ya contiene markerNuevo condicionado al feature. La ausencia de marker en561 no prueba por sí sola si su runtime cargó ese código/configuración: causa operacional exacta UNKNOWN. Además, TRANSFERENCIA carece de regla aprobada, bloqueo conservado. No se afirma cobertura física de OP/regularizadores ni de todos los flujos por pruebas de puentes.

### Validación de este incremento

- 56/56 Jest PASS en5 suites: runtime, nuevo archivado-real-writers (10casos), materialización, postcommit y atomicidad terminal de carga segura. Los casos nuevos ejecutan el cuerpo real de persistencia Guía/NI con executor simulado; confirmaciones OC/OS/OP, Factura OC/OP, Guía, NI y RH OP atraviesan el puente real con reserva/materializador simulado y verifican orden materialización→commit→NAS. No sustituyen E2E PostgreSQL/R2 físico.
- 38/38 Node PASS: MOVE32 y preview6, typecheck estrictoPASS. Primer intento sandbox EPERM al iniciar subprocesos; repetición autorizada offline PASS. Evidencia `/tmp/bbti-archive-offline-nMesEB/archivado/result.json`.
- Build MS DocumentosPASS con salida `/tmp/bbti-nas-real-acceptance-build/dist`; dist activo no sobrescrito. Gateway no afectado.
- Logs `/tmp/bbti-nas-real-acceptance-tests.log`, `/tmp/bbti-nas-real-acceptance-move.log`, `/tmp/bbti-nas-real-acceptance-build.log`. git diff --checkPASS.

### Recuperación preparada, NO ejecutada

- Reservas5/6/7: usar `recuperarPendientesExactosDev` con tuplas `{reservaId:5,archivoId:556,documentoId:551,empresa:'BBTEC',clienteId:1,expedienteId:4}`, `{reservaId:6,archivoId:557,documentoId:552,empresa:'BBTEC',clienteId:1,expedienteId:4}`, `{reservaId:7,archivoId:558,documentoId:553,empresa:'BBTEC',clienteId:1,expedienteId:6}`. Preflight de lote completo y motor existente, sin upload/reconfirmación. No ejecutar el script antiguo554/555 como sustituto.
- Reservas8/9: **HOLD individual**. El contrato aplicado0026 fija r2_key/ruta permanentemente y archivo_id único. Sus identidades ya fueron reservadas con ruta física técnica y destinoNAS distinto. No basta marcar metadata ni llamar el recuperador canónico: este rechaza la discrepancia. Conciliación de esas reservas requiere procedimiento específico revisado; no se reescriben reservas, no se permite duplicarlas, no se reconfirma ni se renombra físicamente aquí. La prevención para nuevos Guía/NI sí está corregida. No se añade migración ni se debilita inmutabilidad para solventar el legado de esta aceptación.
- Archivo561: HOLD por nomenclatura literal de sustento pendiente. Propuestas existentes únicamente: `<OC|OS|OP>_<numero>__TRANSFERENCIA_<BANCO>_<OPERACION>.pdf`, equivalente DETRACCION y versiones `<nombre-v1>__V<version>.pdf`; no llamadas desde flujo operativo hasta aprobación PO. No se toma el número original del filename como dato de dominio.

### Comando SOURCE conjunto preparado, NO ejecutado

Solo después de autorización/coordinación para detener el listener anterior y acreditar puerto3002 libre. Arranca únicamente Documentos; no inicia otros roles, scheduler ni supervisor. Mantiene secretos en memoria y aplica flags después de parsear .env. No se requiere configuración por empresa. El flag de visor conserva la aceptación física previa aportada; el motor comprueba disponibilidad en cada operación destructiva.

```bash
# PREPARADO, NO EJECUTADO. Solo tras parada coordinada del MS Documentos anterior y puerto 3002 libre.
# No ejecutar junto al listener existente. Conserva .env y secretos privados, sin imprimirlos.
cd /home/loxi1/projects/apps/documental-platform
node <<'NODE'
const fs=require('node:fs'),{parseEnv}=require('node:util'),{spawnSync}=require('node:child_process');
const root=process.cwd();
const env={...process.env,...parseEnv(fs.readFileSync('.env','utf8')),
 NODE_ENV:'development',NODE_PATH:root+'/apps/ms-documentos/node_modules',
 R2_NAS_ARCHIVE_ENABLED:'true',R2_NAS_VIEWER_ENABLED:'true',R2_NAS_AUTO_ENABLED:'true',
 R2_NAS_DESTINATION:'SYNOLOGY_DEV',R2_NAS_DEV_NEW_DOCUMENTS_ENABLED:'true',
 R2_NAS_ACTIVATION_FROM:'2026-11-24T02:24:30Z',R2_NAS_DEV_DYNAMIC_CONTEXTS:'true',
 R2_NAS_DEV_DELETE_ENABLED:'true',R2_NAS_DEV_DELETE_NEW_CONFIRMED:'true',R2_NAS_VIEWER_ACCEPTED:'true'};
const r=spawnSync(process.execPath,['--enable-source-maps','/tmp/bbti-nas-real-acceptance-build/dist/main.js'],
 {cwd:root+'/apps/ms-documentos',env,stdio:'inherit'});
process.exit(r.status??1);
NODE
```

No se ejecutó este comando, ninguna recuperación, reinicio, upload, confirmación, PUT/COPY/DELETE, migración, commit/push, Enterprise, GHCR ni EC2. HEAD R2 y SELECT DEV fueron exclusivamente lectura. Producción intacta. No se declara aceptación integral.

Hashes SOURCE afectados en esta intervención:

- `apps/ms-documentos/src/documentos/carga-segura/carga-segura.persistence.ts`: `3ef6ce85e8e2e5b5c03eafadcba1b370c43e3165d326a8e7153097c95893bc75`.
- `apps/ms-documentos/src/documentos/archivado/archivado-runtime.service.ts`: `522d75707f2c0b1f48a5868817b7cbe5d7376212d3be49d6cad7d2d9f31e62ff`.
- `apps/ms-documentos/src/documentos/archivado/archivado-runtime.spec.ts`: `8449bb1463011fa35629c362ddc5b55ecac09b2256700d57a10a95b5b6766a29`.
- `apps/ms-documentos/src/documentos/archivado/archivado-real-writers.spec.ts`: `25f222d8a0336964dcd6cb7b341a9d9fe33d3e8d5966adc2ccd3fca605df5a91`.


## 2026-11-24 — BBTI_NAS_MVP_TRANSVERSAL_FINAL_CONTINUITY_R1

Continuación del checkpoint de aceptación real anterior. SOURCE main18d0e1bd53d40da002872471924af41d001dd8bb, incremento local conservado; sin commit/push. **Ingeniería focal aprobada por pruebas; MVP_PHYSICAL_ACCEPTANCE=PENDING.** No se recuperan, reconcilian, renombran, borran ni reprocesan los smokes anteriores. La propuesta previa de recuperación556–561 queda cancelada por decisión expresa PO. TEMP397/398 y archivos566/567 no se regularizan realmente.

### Causa acreditada común Factura/RH OP y corrección

Los logs originales de los requests no se localizaron en las ubicaciones focales consultadas. Se reprodujeron ambos caminos con casos de uso y repositorios reales compilados, executor READ ONLY, SELECTs reales y Parse/Describe + SELECT Bind de parámetros para las escrituras, **sin ejecutar INSERT/UPDATE**. Se incorporó Drizzle a postgres para conservar el contrato institucional de serializers. La excepción reproducida es `Error: ARCHIVADO_CONFIRMACION_NO_ACREDITADA` en ArchivadoRepository.confirmar; no ERR_INVALID_ARG_TYPE. No se atribuye el fallo a la edición manual27→28 ni a OCR.

Para archivos566 y567, cada reserva12/13 contiene expediente6, mientras el archivo persistido tiene expediente_idNULL. Provider, bucket, key, hash, empresa y cliente coinciden. La SELECT con el mismo WHERE de confirmar devuelve0 para ambos porque `(a.expediente_id IS NULL OR f.expediente_id=a.expediente_id)` no es true. Los dos INSERT de los materializadores utilizaban NULL literal. Las asociaciones y snapshot previos son parte de la transacción definitiva y el fallo impide su commit.

Corrección para **documentos nuevos**: obtenerExpedienteOpPersistido reutiliza relaciones OP→contenedor→expediente con empresa/cliente, principal activo, documento confirmado y bloqueo compartido. Ambos repositorios de materialización persisten ese expediente en vez de NULL cuando existe reserva NAS. Conservan NULL legítimo para OP sin expediente. Replays con contexto discrepante se rechazan, no se reparan silenciosamente. No se modifica la reserva, periodo, OCR, nombres operativos ni los registros anteriores.

Segundo cierre: registrarDocumentoConfirmado ya no excluye indiscriminadamente archivos con reserva. Una reserva vinculada y confirmada con identidad completa se reutiliza y registra el postcommit exacto de la asociación posterior, sin volver a resolver periodo/nombre ni UPDATE redundante. La reserva aún no confirmada se confirma con las protecciones originales. TMP_DOCUMENTAL mantiene su confirmación propia y no introduce segunda identidad. No se reconstruye el runtime.

### Aislamiento del siguiente recorrido DEV

SELECT READ ONLY acreditó MAX(archivo.id)=567. Se conserva el corte original `2026-11-24T02:24:30Z` y se añade una frontera de admisión DEV verificable `R2_NAS_DEV_ACCEPTANCE_MIN_FILE_ID=568`. No es una lista de empresas ni de nuevos archivos: todos los archivos posteriores elegibles pueden entrar sin reinicios; todos los IDs anteriores quedan fuera, incluso si tienen timestamps futuros. Se aplica en SQL y antes de consultar/reclamar. No se deduce nueva elegibilidad desde la fecha del expediente.

`R2_NAS_DEV_DELETE_NEW_CONFIRMED=true` requiere frontera positiva explícita; sin ella falla cerrado. Mantiene R2_NAS_DEV_DYNAMIC_CONTEXTS=true, relaciones institucionales, confirmación, markerNuevo, fecha posterior al corte, tenant, identidad exacta, NAS/visor, referencias/exclusión, lease/CAS, auditoría durable, HEAD posterior y tratamiento de respuestas inciertas. Los archivos546/552/553 siguen excluidos por identidad. PROD no utiliza esta frontera DEV y su DELETE permanece deshabilitado. No hay barrido nuevo ni scheduler, no se ejecuta ejecutarDiario ni Regularizar ahora.

### Matriz consolidada y campos de dominio

| Origen/variante | Patrón | Fuente autorizada | Estado |
|---|---|---|---|
| OC / OS V1 PDF | OC_NUMERO.pdf / OS_NUMERO.pdf | documentos.tipo_documental,numero; fecha_emision propia; empresa contextual | APROBADO, operativo |
| Factura OC/OS V1 PDF | OC_NUMERO__FACTURA_SERIE-NUMERO_RUC.pdf, equivalente OS | principal activo y grupos; factura serie,numero,ruc_emisor,fecha_emision | APROBADO, operativo |
| Guía OC/OS V1 PDF | OC_NUMERO__GUIA_SERIE-NUMERO_RUC.pdf, equivalente OS | principal/grupo autorizado; documento serie,numero,ruc_emisor; periodo factura vinculada | APROBADO; OS solo si dominio admite |
| NI OC/OS V1 PDF | OC_NUMERO__NOTA_INGRESO_NUMERO.pdf, equivalente OS | documento.numero y principal; periodo factura vinculada | APROBADO; OS solo si dominio admite |
| OP inicial PDF | OP_NUMERO.pdf | OP documento.numero y fecha_emision; contenedor | APROBADO, operativo |
| Factura OP / RH OP V1 PDF | OP_NUMERO__FACTURA_SERIE-NUMERO_RUC.pdf / OP_NUMERO__RH_SERIE-NUMERO_RUC.pdf | OP y documento fiscal persistidos; periodo emisiónOP | APROBADO; contexto expediente corregido |
| Sustentos OC/OS/OP | PRINCIPAL_NUMERO__TRANSFERENCIA_BANCO_OPERACION.ext / __DETRACCION_BANCO_OPERACION.ext | tipo/principal; metadata bancaria validada (banco,numeroOperacion/numeroConstancia), sin filename ni números inventados | RATIFICACIÓN LITERAL PENDIENTE; propuesta aislada |
| Versiones admitidas por dominio | V1sin sufijo; nombrebase__V2.ext; __V3etc | archivo.version y periodo original autorizado | RATIFICACIÓN LITERAL PENDIENTE; no habilita nuevos versionamientos |
| OP imagen | OP_NUMERO.png / OP_NUMERO.jpg | MIME/firma existentes image/png,image/jpeg y OP.numero | Upload admite formato; nombre NAS operativo sigue bloqueado hasta ratificación; propuesta preparada, sin conversión |
| Seguro independiente OP | OP_NUMERO__SEGURO_POLIZA_NUMERO.ext | principalOP y póliza explícitamente validada; no se localizó campo contractual universal numeroPoliza | RATIFICACIÓN Y CAMPO DE DOMINIO PENDIENTES; propuesta pura, no nuevo tipo habilitado |
| Factura de seguro | OP_NUMERO__FACTURA_SERIE-NUMERO_RUC.pdf | identidad fiscal FACTURA, no clasificación SEGURO | APROBADO como FACTURA |

El delta puro resolverNombrePropuesto prepara extensiones pdf/png/jpg, sufijos de versión y póliza, siempre marcado PROPUESTA_NO_APROBADA y sin llamadas desde materializadores/runtime. Resolver operativo no activa esas reglas. No se impone padding ni se cambian identidades humanas.

### Caminos efectivos preservados

Compras OC/OS/factura: prepararCompras→reserva→promoción existente→asociación/confirmación→postcommit exacto. Almacén: carga-segura marca **archivo** nuevo, confirmación V2/simple materializa destino canónico antes del commit; guía/NI consumen periodo de factura. OP inicialPDF: prepararOp→promoción→complete→confirmar. Factura/RH OP: prepararRegularizador→promoción y archivo con expediente correcto→regularización de negocio→confirmación de reserva→postcommit. La materialización PROMOTED aislada no sustituye la asociación final ni activa NAS por upload. Sustentos/versiones sin aprobación literal se bloquean individualmente. Contabilidad/otros visores conservan los contratos actuales de previewNAS y fallbackR2; no se modifican rutas de lectura.

### Pruebas y build reales

- 97/97 Jest PASS en10 suites afectadas: integración nueva OP(10), escritores transversales(10), runtime(32), materialización, postcommit, repositorios fiscales Factura/RH, casos de uso regularizadores y fechaOP. Son simulaciones de transacción/SQL/storage, no E2E físico.
- 6/6 Jest adicionales PASS en nomenclatura propuesta: extensionesOP, sustentos OC/OS/OP, versiones y póliza/facturaSeguro.
- Tras el endurecimiento final: runtime32/32 PASS; puente/escritores20/20 PASS. No se cuentan de nuevo para inflar los103 casos únicos.
- Node: MOVE32 y preview6 PASS; dominio21 PASS final; typecheck estrictoPASS. Un primer dominio dio9 fallos porque su fixture respondía id1 a la nueva SELECT de reserva vinculada; se ajustó exclusivamente esa respuesta a [] y se conservó la prueba TMP sin consultas adicionales. No campaña de fixtures ajenos. Evidencias finales dominio `/tmp/bbti-archive-offline-FadwwK/archivado/result.json`; MOVE/preview del pase `/tmp/bbti-archive-offline-AaCidd/archivado` (dominio falló en ese pase, no se presenta como PASSglobal).
- Build final MS DocumentosPASS, salida aislada `/tmp/bbti-nas-mvp-final-continuity-r1-build/dist`, después de todos los cambios. Gateway/Web/Auth no afectados en este incremento; no se reconstruyen. Dist activo no sobrescrito.
- Logs: /tmp/bbti-nas-final-focused.log, /tmp/bbti-nas-final-runtime-tests.log, /tmp/bbti-nas-final-bridge-tests.log, /tmp/bbti-nas-final-naming-tests.log, /tmp/bbti-nas-final-offline.log, /tmp/bbti-nas-final-domain.log, /tmp/bbti-nas-final-build.log, /tmp/bbti-nas-final-readonly-evidence.log. Driver READ ONLY: escrituras del negocio descritas, cero DML ejecutado. git diff --checkPASS.

### Terminal2 definitivo — PREPARADO, NO EJECUTADO

Sustituye operativamente los comandos anteriores para la próxima aceptación. Requiere parada coordinada del Documentos anterior por MSE/PO; el script **no detiene procesos** y rechaza puerto3002 ocupado o preflight fallido. Compila SOURCE final con Node24.16.0 y solo entonces arranca Documentos, conservando config privada y aplicando flags después de parsear.env. Sin listas por empresa/archivo; sin recuperar smokes previos. La frontera568 se conserva durante todo este recorrido, no se recalcula por documento o empresa.

```bash
#!/usr/bin/env bash
set -euo pipefail
cd /home/loxi1/projects/apps/documental-platform
export PATH=/home/loxi1/.nvm/versions/node/v24.16.0/bin:$PATH
[ "$(node --version)" = v24.16.0 ] || { echo STOP_NODE_VERSION; exit 1; }
# Preflight only: never stops/restarts an existing listener.
listeners=$(ss -H -ltn 'sport = :3002') || { echo STOP_PORT_PREFLIGHT; exit 1; }
if [ -n "$listeners" ]; then echo STOP_PORT3002_OCCUPIED; exit 1; fi
pnpm --filter @documental/ms-documentos build
node <<'NODE'
const fs=require('node:fs'),assert=require('node:assert/strict'),{parseEnv}=require('node:util'),{spawnSync}=require('node:child_process');
const root=process.cwd();
assert.equal(process.version,'v24.16.0');
const env={...process.env,...parseEnv(fs.readFileSync('.env','utf8')),
 NODE_ENV:'development',MS_DOCUMENTOS_PORT:'3002',
 R2_NAS_ARCHIVE_ENABLED:'true',R2_NAS_VIEWER_ENABLED:'true',R2_NAS_AUTO_ENABLED:'true',
 R2_NAS_DESTINATION:'SYNOLOGY_DEV',R2_NAS_DEV_NEW_DOCUMENTS_ENABLED:'true',
 R2_NAS_ACTIVATION_FROM:'2026-11-24T02:24:30Z',
 R2_NAS_DEV_ACCEPTANCE_MIN_FILE_ID:'568',R2_NAS_DEV_DYNAMIC_CONTEXTS:'true',
 R2_NAS_DEV_DELETE_ENABLED:'true',R2_NAS_DEV_DELETE_NEW_CONFIRMED:'true',R2_NAS_VIEWER_ACCEPTED:'true'};
const url=new URL(env.DATABASE_URL);
assert.equal(decodeURIComponent(url.pathname.slice(1)),'gestion_documental_g2_prodclone_20261028');
assert(['127.0.0.1','localhost','bbti-mvp3005-postgres','172.29.0.2'].includes(url.hostname),'STOP_NOT_DEV_DATABASE');
assert.equal(env.R2_NAS_SMB_HOST??'192.168.0.198','192.168.0.198');
assert.equal(env.R2_NAS_SMB_SHARE??'GESTION-DOCUMENTARIA','GESTION-DOCUMENTARIA');
assert.equal(env.R2_NAS_SMB_ROOT??'_DEV_DOCUMENTAL_PLATFORM','_DEV_DOCUMENTAL_PLATFORM');
const r=spawnSync(process.execPath,['--enable-source-maps',root+'/apps/ms-documentos/dist/main.js'],
 {cwd:root+'/apps/ms-documentos',env,stdio:'inherit'});
process.exit(r.status??1);
NODE
```

### Checkpoint y siguiente acción

Checkpoint focal persistente previsto: `/home/loxi1/bbti-evidence/r2-nas-g2-focal-integration-r1/checkpoints/nas-mvp-final-continuity-r1`. Incluye archivos SOURCE completos del incremento actual, hashes, patch contraHEAD como referencia histórica (no aplicación automática), logs, reproducción READ ONLY y Terminal2.sh. No incluye.env, credenciales, dependencias ni builds. El código canónico permanece en SOURCE; este checkpoint no es otro candidato/LAB. RELEASE_MANIFEST y este apartado conservan las decisiones y restricciones.

Último punto: corrección y validaciones offline terminadas; runtime no reiniciado. Siguiente: MSE/PO coordina Terminal2 y aceptación por aplicación con documentos nuevos568+, sin recuperar nada anterior. Pendientes reales: ratificación literal sustentos/versiones/imágenesOP/póliza, y aceptación física nueva de los caminos aprobados. No se promete cobertura física transversal ni eliminación productiva.

REAL_STORAGE_MUTATIONS=NO. SERVICES_RESTARTED=NO. Sin migraciones, cambios de reservas aplicadas, recuperación de smokes, commit/push, Enterprise, GHCR, EC2 ni producción.

Hashes SOURCE del incremento focal:

- `apps/ms-documentos/src/documentos/orden-pago/orden-pago-fecha-emision.ts`: `acd8bdb9547d15aebd4ba5bd723a57021d48fc5fdf29a0256d26b3ac238e3782`.
- `apps/ms-documentos/src/documentos/factura-temp/factura-temp-materialization.repository.ts`: `4166f58070c5053f8eecaa9eecbd72031ec57af1b93c58aa998b1779068ca5eb`.
- `apps/ms-documentos/src/documentos/recibo-honorario-temp/recibo-honorario-temp-materialization.repository.ts`: `6dab8560f772abc830725b1d1ce6328c7fbf93935fb21432b0442e20f45ca7b1`.
- `apps/ms-documentos/src/documentos/archivado/archivado-documental.service.ts`: `f592f21c8a7b2c0e1e5435c5dbb70b9c6b22d2da2efff7faec10ebb4cf5fa7a4`.
- `apps/ms-documentos/src/documentos/archivado/archivado-runtime.service.ts`: `5e38d245a65a2eccd6c85c65ebe1f793adbcebb515328ad90f8f3219d07d74db`.
- `apps/ms-documentos/src/documentos/archivado/archivado-runtime.spec.ts`: `ed7157ddeef4f4f0e7d2d757e699bc6b49a008fd78f53b9d351b5d899ded2836`.
- `apps/ms-documentos/src/documentos/archivado/archivado-op-regularizadores.integration.spec.ts`: `7733cc56db1c2648312f1c5218fc47e715d5ad4fe710b820eb2057a49a4bbcfe`.
- `apps/ms-documentos/src/documentos/archivado/archivado-nomenclatura.ts`: `6981eaea763e74cd11e3c06896ad6f9673dd80b82a86c86463012ce0addceadf`.
- `apps/ms-documentos/src/documentos/archivado/archivado-nomenclatura-propuesta.spec.ts`: `2a29dbce7cdaf4c04784ece4aecaa36f58bd86cc9c8a27af0bbf081b7931e23b`.
- `tests/r2-nas/archivado-domain.test.cjs`: `da4ea8f39bcaae4a1fcdfb6e790f11bee72ed3fadeb5dd19b98efd078dc81829`.

Terminal2.sh SHA256: `dcd8bbc93b913d520a7ecdce44f16f0151778d11acb94fcebc45c83b59e9680a`.

Checkpoint persistido y verificado: `/home/loxi1/bbti-evidence/r2-nas-g2-focal-integration-r1/checkpoints/nas-mvp-final-continuity-r1`,64 archivos SOURCE completos con SHA256 coincidentes, sin secretos/dependencias/builds. Incluye TERMINAL2.sh, logs, inventario y patch de referencia no aplicable automáticamente. Copia del manifest tomada antes de esta constancia final; contrato y comando de la adenda íntegros. CHECKPOINT=PASS.


## 2026-11-24 — BBTI_NAS_MVP_FINAL_NAMING_IMPLEMENTATION_R1

**PO_NAMING_APPROVAL=CONFIRMED. ENGINEERING_FINAL_NAMING=PASS_OFFLINE. MVP_PHYSICAL_ACCEPTANCE=PENDING.** Se ratifican expresamente sustentos OC/OS/OP, versiones documentales ya admitidas y OP inicial PDF/PNG/JPG. Las filas de propuestas pendientes de la adenda anterior quedan superadas solo para este alcance. Seguros/pólizas/subtipos nuevos están **EXCLUIDOS**, no pendientes de implementación ni habilitados por el concepto del gasto. Factura de seguro sigue FACTURA.

### Matriz definitiva operativa

Ruta común `documentos/AAAA/MM/EMPRESA/NOMBRE.ext`, sin CLIENTE ni IDs técnicos en el nombre definitivo. Conservar números validados sin padding inventado.

| Origen/tipo admitido | Nombre definitivo V1 | Periodo institucional |
|---|---|---|
| OC / OS | OC_NUMERO.pdf / OS_NUMERO.pdf | Emisión propia |
| Factura OC/OS | OC_NUMERO__FACTURA_SERIE-NUMERO_RUC.pdf; equivalente OS | Emisión factura |
| Guía OC/OS | OC_NUMERO__GUIA_SERIE-NUMERO_RUC.pdf; equivalente OS donde dominio admite | Factura vinculada |
| NI OC/OS | OC_NUMERO__NOTA_INGRESO_NUMERO.pdf; equivalente OS donde dominio admite | Factura vinculada |
| Transferencia OC/OS/OP | OC_NUMERO__TRANSFERENCIA_BANCO_OPERACION.pdf; equivalentes OS/OP | Factura vinculada para OC/OS; emisiónOP para OP |
| Detracción OC/OS/OP | OC_NUMERO__DETRACCION_BANCO_OPERACION.pdf; equivalentes OS/OP | Factura vinculada para OC/OS; emisiónOP para OP |
| OP inicial | OP_NUMERO.pdf / OP_NUMERO.png / OP_NUMERO.jpg | Emisión OP |
| Regularización Factura OP | OP_NUMERO__FACTURA_SERIE-NUMERO_RUC.pdf | Emisión OP |
| Regularización RH OP | OP_NUMERO__RH_SERIE-NUMERO_RUC.pdf | Emisión OP |
| Versiones ya admitidas | V1 sin sufijo; NOMBRE_BASE__V2.ext, __V3.ext, __Vn.ext | Referencia original, nunca fecha de carga |

### Integración efectiva

- ResolverNombreArchivado habilita las reglas aprobadas. Sustentos requieren banco y numeroOperacion explícitos, validados y persistidos; el puente lee `documento.metadata.validacionManual.metadata` o `documento.metadata.ocr.metadata`, nunca originalFilename, candidatoOCR crudo ni un numero genérico que pueda ser importe. Banco se normaliza tipográficamente a mayúsculas/espacios como `_`; el número conserva ceros y segmentos seguros. Datos ausentes/tipos no string/segmentos inseguros bloquean individualmente `IDENTIDAD_BANCARIA_INCOMPLETA`, manteniendo el archivo recuperable. `buildClaveDocumental` no cambia: conserva su identidad bancaria y contrato vigente.
- El puente consume relaciones activas grupo→principal→contenedor para OC/OS/OP. Sustentos OC/OS reutilizan el resolutor institucional de relaciones, extendiendo exclusivamente su operación interna `NUEVO_SUSTENTO` con la misma regla de factura vinculada; no se crea otro resolutor ni se usa reloj. OP conserva emisiónOP. Reserva/materialización canónica precede al commit; NAS utiliza la ruta persistida.
- Versiones: originalV1 único del mismo documento/empresa/cliente aporta periodo y, cuando existe, nombre semántico archivado. Se utiliza su ruta SQL aun cuando el objetoR2 original ya haya sido eliminado tras NAS. Se conserva nombre base, se sustituye un sufijo previo y se evita acumulación; versión/type/empresa/periodo incoherentes se bloquean. Si el original conserva clave técnica histórica, se mantiene esa clave y se deriva exclusivamente el nuevo nombre semántico desde identidad documental confirmada, sin copiar su nombre original técnico. No se renombra el legado. Solo el escritor de aceptación de versión ya existente invoca este flujo.
- Se detectó que el upload candidato de versión puede no traer expediente_id. Al aceptar, el puente completa exclusivamente el expediente del nuevo archivo desde el original autorizado mediante CAS en la misma transacción; contexto diferente se rechaza. No modifica el archivo original ni añade permisos/versionamientos al dominio. DestinosV2/V3 y reservas son distintos; PUT condicional, reserva permanente y exclusión impiden sobrescritura. No se toca el contrato inmutable0026.
- OP inicial: prepararOp→prepararCompras conserva MIME validado por las firmas institucionales, elige pdf/png/jpg y reserva antes de la promoción. Las regularizaciones Factura/RH permanecen PDF y conservan la corrección del expediente ya acreditada; no existe implementación SEGURO ni POLIZA. El nombre histórico resolverNombrePropuesto queda como alias compatible del resolver aprobado; ya no activa propuestas independientes.
- Materializador conserva ContentType real, rechaza discrepancia MIME/extensión antes de reservar/copiar y mantiene identidad/hash/tamaño, compensación, referencias y postcommit. No se falsean imágenes como PDF.
- Visor: la misma ruta NAS valida formato por firma del contenido y extensión de la reserva después de la lectura íntegra autorizada; respuesta PDF/PNG/JPG correcta. Controller y Gateway conservan contenido, nosniff, caché privada y ticket/controles actuales; Gateway solo admite esos MIME explícitos, sin convertir ni etiquetar todo comoPDF. No se cambia endpoint ni autorización. Este ajuste de headers hace necesario actualizar el artefacto Gateway en su operación ordinaria coordinada antes de aceptación de imágenes; **no se reinició ni activó aquí**.

### Protecciones conservadas

Factura/RH OP y markerNuevo Guía/NI intactos. Postcommit exacto único, sin Regularizar ahora como sustituto ordinario. R2_NAS_DEV_DYNAMIC_CONTEXTS=true y R2_NAS_DEV_DELETE_NEW_CONFIRMED=true, frontera568 y corte `2026-11-24T02:24:30Z` conservados. No listas por empresa/archivo nuevo, no reproceso de smokes anteriores. Archivos546/552/553 excluidos. DELETE sigue exigiendo identidad, ámbitoDEV, NAS/visor, auditoría durable, referencias, lease/CAS/exclusión, respuesta atribuida y HEAD posterior; incertidumbre no se transforma en eliminación acreditada. DELETE productivo deshabilitado. No se habilitó ni ejecutó rutina diaria nueva.

### Validación de este incremento

- **153 casos Jest únicos PASS**: 72 Documentos en5 suites focales de nombres/integración/materialización/runtime/regularizadoresOP; 74 en6 suites de regresión afectada (visor formatos, escritores, postcommit, previewNAS, OP inicial, periodo institucional); 7 Gateway en2 suites (formatos y lectura). Los pases finales21 de nombres/puente y4 de Gateway repiten casos existentes; no se suman otra vez.
- Se cubren transferencias/detracciones OC/OS/OP con metadata persistida, ausencia/tipo inválido de campos, claveDocumental preservada, V2/V3 y V1 no sobrescrita, periodo original, contexto de versión, OP PDF/PNG/JPG, firmas/MIME/extensión, materialización→commit→NAS y error sin falso éxito. Regularizadores Factura/RH OP continúan PASS con/sin expediente, rollback e idempotencia. Son ejecutores/storage simulados; no E2E físico.
- **65/65 Node PASS**: núcleo44 y dominio21; typecheck estrictoPASS. Primer pase rechazó dos expectativas históricas que aún trataban nombres recién aprobados como bloqueados y un fixtureTEMP sin version. Se adaptaron exclusivamente esas expectativas a la decisiónPO y se añadió version1 al fixture. Pase final `/tmp/bbti-archive-offline-LzEhmP/archivado/result.json` PASS.
- Builds finales **MS DocumentosPASS y GatewayPASS**, salidas aisladas `/tmp/bbti-nas-final-naming-r1-build/documentos/dist` y `/tmp/bbti-nas-final-naming-r1-build/gateway/dist`. Dist activos no sobrescritos. Sin nuevas dependencias, instalaciones ni migraciones.
- Logs: `/tmp/bbti-nas-naming-final-focused.log`, `/tmp/bbti-nas-naming-regression.log`, `/tmp/bbti-nas-naming-gateway-tests.log`, `/tmp/bbti-nas-naming-last-base.log`, `/tmp/bbti-nas-naming-gateway-last.log`, `/tmp/bbti-nas-naming-node-final.log`, `/tmp/bbti-nas-naming-docs-build.log`, `/tmp/bbti-nas-naming-gateway-build.log`. git diff --checkPASS. Bash syntax TERMINAL2.sh PASS, sin ejecutarlo.

### Activación y checkpoint

Se actualiza el checkpoint **existente** `/home/loxi1/bbti-evidence/r2-nas-g2-focal-integration-r1/checkpoints/nas-mvp-final-continuity-r1/`, conservando su revisión previa en history/before-final-naming-r1, sin otro candidato ni entorno. Incluye código completo actualizado, hashes, logs, patch de referencia no automático y el TERMINAL2.sh actualizado. No contiene credenciales,.env, dependencias ni builds.

Comando único preparado, **NO EJECUTADO**:

```bash
bash /home/loxi1/bbti-evidence/r2-nas-g2-focal-integration-r1/checkpoints/nas-mvp-final-continuity-r1/TERMINAL2.sh
```

Ese script comprueba Node24.16.0 y puerto3002 libre, compila SOURCE final y solo entonces arranca MS Documentos con flags conjuntos después de parsear.env. No utiliza un dist anterior ni inicia Gateway/otros roles. Conserva origenDEV, frontera568, corte original, secretos y proceso ordinario. MSE/PO coordina actualización de Gateway por el deltaMIME cuando corresponda; su build ya está acreditado. No hay reinicios automáticos ni ejecución de instrucciones por leer esta adenda.

PENDING_NAMING_DECISIONS=NONE dentro del alcance aprobado. Ausencia de banco/operación/identidad u original unívoco es incidencia individual recuperable, no autorización para inventarlos. Seguros/pólizas excluidos. MVP_PHYSICAL_ACCEPTANCE=PENDING con documentos nuevos. Sin PUT/COPY/DELETE reales, lecturas físicas de nuevos documentos, SQL operativo, recuperación/conciliación de smokes, commit/push, Enterprise, GHCR, EC2 ni producción.

Hashes SOURCE de esta intervención:

- `apps/ms-documentos/src/documentos/archivado/archivado-nomenclatura.ts`: `e16faec6c51b4cb8446f0864dceb8db645b3bd751de2dc53783b6dec9afcfbe3`.
- `apps/ms-documentos/src/documentos/archivado/archivado-documental.service.ts`: `0daf97fcf2797b004f09a748ce5057631e9f1b539d23c1d1f049ea062a9da3c3`.
- `apps/ms-documentos/src/documentos/archivado/archivado-materializacion.service.ts`: `840f1b4007c9e1e0204acc8de2e2bdc3af8fa368b39ecff74344101afd8e6e1d`.
- `apps/ms-documentos/src/documentos/archivado/archivado-materializacion.spec.ts`: `49f088cb5ffbc9abd60099fcf77d771340520abfa87acbed707dbfcc0d0583fe`.
- `apps/ms-documentos/src/documentos/archivado/archivado-runtime.service.ts`: `8b835b4cc40aa3c5844cbd8bce28285f336258fda6b0261ec74755c07309700b`.
- `apps/ms-documentos/src/documentos/archivado/archivado-runtime.spec.ts`: `2793bedb2f2fc201a1b93933a8647d3646adc24384e909795aa0f5289f59a454`.
- `apps/ms-documentos/src/documentos/archivado/archivado.controller.ts`: `e08776befb5007ced4a17d74c5b48a3dd59c402a27d57862592299f024757d1d`.
- `apps/ms-documentos/src/documentos/archivado/archivado-formats.spec.ts`: `fec841706c009e145a5f47312681640a3046b0fe7a7d47252958ccc9847c754c`.
- `apps/ms-documentos/src/documentos/archivado/archivado-nomenclatura-propuesta.spec.ts`: `4f5de31c5e9a1c8bae2b689aa1ed8a06d7f51fea9824196f1d3a5b175e716f95`.
- `apps/ms-documentos/src/documentos/archivado/archivado-final-naming.integration.spec.ts`: `c40285b1346c78917fc92033c195779e0977c393b18a96c490d75d8919da01c6`.
- `apps/ms-documentos/src/documentos/periodo-documental-r2.resolver.ts`: `43889ae12e573bc7827aae662b74e93e416df4584d3bfee5f18cb14ff0c1059d`.
- `apps/api-gateway/src/documentos/documentos.controller.ts`: `dae292fe0eb30146cd61638015e291d6df3ab5171a9b4483cc3014010189e04d`.
- `apps/api-gateway/src/documentos/documentos.archivado-formats.spec.ts`: `a8e99f4ce838f57a26b4b56240eaf25eac97ad4cb5690f8f9e302fa3aa4f79c9`.
- `tests/r2-nas/archivado-core.test.cjs`: `ef3e6fcfd688cad9143aae03bac8c9dafa0ab272ffd57eb8da1d28736cb775fc`.
- `tests/r2-nas/archivado-domain.test.cjs`: `028dc6f7adb2cb299b634594dc4ad82b45272a9c20e5b44070361855864c3c57`.

TERMINAL2.sh actualizado SHA256: `be25dbe2a43de2a38d88c05d31565779a4dbbbe0a7e6fc8713531c3443b21e62`.


## 2026-11-24 — BBTI_NAS_MVP_PHYSICAL_ACCEPTANCE_FOCAL_CORRECTION_R1

Continuación focal del checkpoint final de nombres. SOURCE canónico; un único incremento integrado, sin commit/push. **Tres causas corregidas para documentos nuevos; MVP_PHYSICAL_ACCEPTANCE=PENDING.** No se procesa, recupera, concilia ni modifica ningún smoke anterior. Gateway no modificado ni reconstruido en esta intervención; solo MS Documentos requiere futura actualización coordinada.

### Aceptación física aportada por PO, preservada sin repetición

Según confirmación física PO, NAS contiene exactamente las rutas siguientes y R2 DEV ya fue eliminado para esos cuatro documentos:

- documentos/2026/03/BBTEC/OS_000248.pdf
- documentos/2026/03/BBTEC/OS_000248__FACTURA_E001-1119_20541464264.pdf
- documentos/2026/01/BBTEC/OC_002968.pdf
- documentos/2026/03/BBTEC/OC_002968__FACTURA_FE01-59004_20508179031.pdf

OC_OS_ARCHIVING=PASS_PHYSICAL_PO; OC_OS_INVOICE_ARCHIVING=PASS_PHYSICAL_PO; R2_DELETE=PASS_PHYSICAL_PO. No se repitieron HEAD/GET ni se tocaron estos documentos. No se extrapola ese PASS a Guía/NI/sustentos/OP.

### A. Guía/NI: API real de conexión reservada

Causa acreditada PO y confirmada por código/driver real: postgres@3.4.9 reserve() expone unsafe/release, **no begin()**. La llamada session.begin provocaba TypeError; el mock anterior inventaba begin y ocultaba el error. Eliminada esa llamada y corregido el mock.

transaccionReservaDurable utiliza BEGIN, trabajo y COMMIT explícitos exclusivamente en la misma conexión previamente reservada. Acredita las etiquetas de respuesta BEGIN/COMMIT; un COMMIT que responde ROLLBACK no se toma como éxito. Error en BEGIN/trabajo/COMMIT ejecuta ROLLBACK en la misma conexión y acredita su respuesta. Nunca usa sql.begin global para la reserva independiente. El sql.begin funcional del orquestador permanece separado.

Se mantiene la adquisición antes de bloqueos de negocio, concurrencia acotada2, reserva durable sin FK no confirmada antes de COPY/PUT, supervivencia al rollback funcional y exclusión física. COPY no comienza si el commit durable falla o es incierto. El postcommit NAS solo se emite después del commit funcional.

Si ROLLBACK no puede acreditarse, se retiene la conexión y **no se llama release**: postgres3.4.9 no ofrece un destroy público individual en el objeto reservado. La instancia rechaza nuevas reservas independientes con503 ARCHIVADO_CONEXION_RETENIDA_REQUIERE_REVISION; no cierra el pool global, no mata backend ajeno ni reinicia servicios. Es una condición excepcional fail-closed que requiere revisión operativa si sucede realmente, no un fallo presente observado. Se prueban BEGIN/COMMIT/ROLLBACK fallidos y no liberación incierta.

Regresión real `tests/r2-nas/archivado-reserved-readonly.cjs`: postgres3.4.9 + Drizzle, sesiones default_transaction_read_only=on, SELECT únicamente para el trabajo. Acreditó reserved.beginABSENT, misma conexión/PID, COMMIT, rollback de error de aplicación, rollback tras errorSQL22012, canal independiente del rollback funcional y estado final idle observado por otra conexión. No INSERT de reservas, DML/DDL ni operaciones de almacenamiento. El pool del test es privado al proceso y se cierra al terminar; no es el pool del servicio activo.

Reproducción autorizada del test READ ONLY (no requisito de repetirlo):

```bash
BBTI_NAS_RESERVED_READONLY=1 BBTI_NAS_RESERVED_COMPILED=/tmp/bbti-nas-physical-correction-build/dist NODE_PATH="$PWD/apps/ms-documentos/node_modules" node tests/r2-nas/archivado-reserved-readonly.cjs
```

Grupo161, lectura DEV efectiva: principal184, documento569, tipoOC, numero002968, expediente6, BBTEC/cliente1, factura570. La resolución institucional del archivador es correcta; no se cambia ni se utiliza el principal513 sugerido por prevalidación. Los tests del orquestador real + puente/materializador reales con SQL/storage simulados producen OC_002968__GUIA_TG01-0030634_20508179031.pdf y OC_002968__NOTA_INGRESO_0000003257.pdf en marzo2026. No se reconfirman OCR549/551 ni archivo575.

### B. Sustentos: datos persistidos correctos, validación de caracteres demasiado estrecha

SELECT READ ONLY acreditó:

| Carga | Archivo/documento | Tipo/estado y relación | Banco/operación persistidos | Resultado previo |
|---|---|---|---|---|
|403|572/568|TRANSFERENCIA confirmado; grupo160, principalOS; origenFINANZAS_EDITAR_UPLOAD|documento.metadata.ocr.metadata.banco=BBVA; numeroOperacion=2,452-8|archivadoNuevo=true; IDENTIDAD_BANCARIA_INCOMPLETA; sin reserva|
|407|576/572|TRANSFERENCIA confirmado; grupo161, principalOC; mismo escritor|misma estructura, BBVA; numeroOperacion=2,453-0|mismo bloqueo; sin reserva|

No era una ausencia ni error de extracción: la estructura que lee el archivador es la efectivamente persistida. ClavesDocumentales acreditadas BBTEC|TRANSFERENCIA|BBVA|2,452-8 y BBTEC|TRANSFERENCIA|BBVA|2,453-0. Se conserva literalmente esa identidad. No se atribuye a importe/OCR sin evidencia, ni se usa filename o numero documental como fallback.

El validador del segmento operación excluía coma, aunque las operaciones estaban validadas/persistidas. Se admite coma literal entre segmentos alfanuméricos, conservando ceros y guiones; no se elimina ni sustituye para fabricar otra identidad. El patrón PO PRINCIPAL_NUMERO__TRANSFERENCIA/DETRACCION_BANCO_OPERACION.pdf no cambia. Se conserva banco/operación y buildClaveDocumental. Se rechazan espacios, traversal, comillas, barras, punto y coma, metacaracteres y datos ausentes. El adaptador SMB admite la misma coma segura como parte del filename sin shell ni separador de comandos; también corrige su antiguo filtroPDF-only para los formatosOP ya aprobados PNG/JPG.

Escritores OC/OS/OP usan el mismo puente de confirmación y la misma extracción bancaria persistida. Pruebas de los tres orígenes y ambos tipos con operación2,453-0 producen el destino correcto, periodo de factura para OC/OS y emisiónOP para OP, sin cambiar claveDocumental. No se recuperan cargas403/407 ni se modifican sus registros. Nombres que corresponderían con sus datos validados: OS_000248__TRANSFERENCIA_BBVA_2,452-8.pdf y OC_002968__TRANSFERENCIA_BBVA_2,453-0.pdf; no materializados aquí.

### C. OP: TEMP409 PNG rechazado por regla PDF-only

Lectura DEV: TEMP409 image/png, almacenada, documento574, archivoNULL, promovida_enNULL, integración incompleta; OP0000000185. Destino reservado documentos/2026/11/BBTEC/OP_0000000185.png. Reserva20 sin archivo/documento confirmados. Coinciden bucket, clave, hash, empresa, cliente e identidades de promoción/integración. Cero archivos referidos por carga409. La condición PDF-only explica el conflicto efectivo; no se detectó otra discrepancia en esos controles. No se reintenta la creación ni se cambia su numeración.

destination() reutiliza extensionArchivadoDesdeMime, admite exclusivamente pdf/png/jpg según MIME persistido, verifica namespace de empresa exacto, destino exacto e identidad no vacía y exacta. La prueba institucional de reserva sigue siendo acreditarDestino(), antes de validar y antes de I/O. Los destinos técnicos/históricos conservan sus reglas separadas. Las promociones efectivas simuladas PDF/PNG/JPG son idempotentes, sin otra copia; se rechazan MIME/extensión, empresa, reserva, identidad o extensión no admitida. SEGUROS sigue siendo concepto financiero válido, no se implementan pólizas ni tipo documentalSEGURO. Regularizadores Factura/RH conservan la corrección del expediente y su contratoPDF.

### Protección del próximo recorrido — propuesta, NO activada

Snapshot READ ONLY: MAX archivo577, MAX carga409, MAX reserva20. Reservas pendientes3/4/5/6/7/8/9/10/11/12/13/20; sin archivo definitivo10/11/12/13/20 (TEMP395/396/397/398/409). No se procesó ninguna. Algunas reservas son anteriores a la frontera568 y otras nacen de la aceptación descartada; un límite de archivo por sí solo no basta si después un TEMP viejo genera un archivo nuevo.

Se propone admisión **archivo>=578, carga>=410 cuando exista origen de carga y reserva>=21**. Se extiende el mecanismo existente de watermark de identidad, sin nueva tabla, motor, scheduler o lista por empresa/documento. El corte2026-11-24T02:24:30Z no cambia. La preparación semántica rechaza una carga anterior antes de reservar/copiar; el puente evita materializar archivos/cargas anteriores; el runtime evita reclamar reservas anteriores y revalida la carga real del archivo enSQL. Cargas ausentes legítimas de escritores directos conservan el filtro de archivo y reserva. Identidades de reserva permanente y relaciones multitenant intactas.

Configuraciones añadidas, **solo propuestas para la próxima autorización**:

- R2_NAS_DEV_ACCEPTANCE_MIN_FILE_ID=578
- R2_NAS_DEV_ACCEPTANCE_MIN_CARGA_ID=410
- R2_NAS_DEV_ACCEPTANCE_MIN_RESERVA_ID=21

El runtime activo conserva su configuración anterior568; no se escribió.env ni se activaron estos valores. MSE/PO debe aprobarlos y revalidarlos si hubo nuevas cargas tras el snapshot. No se recalculan silenciosamente al arrancar ni por documento. Contextos dinámicos, DELETE_DEV opt-in, exclusiones546/552/553, NAS/visor, integridad, referencias, auditoría, CAS, HEAD e incertidumbre preservados; DELETE productivo deshabilitado.

### Pruebas, artefactos y alcance

- **210 Jest únicos PASS**:46 en4 suites focales (corrección física/driver simulado, materialización, nombres/escritores bancarios y promoción semántica) +164 en5 suites de regresión afectada (TmpService, OP inicial, Factura/RH integración, runtime, orquestador). Pase final17 repite casos tras ajuste de excepción503, no se suma.
- **67 Node PASS**: núcleo44, adaptadores17, staging6; typecheck estrictoPASS. Evidencia `/tmp/bbti-archive-offline-WusQrG/archivado/result.json`. Sin procesos ni almacenamiento reales salvo subprocesos de pruebas.
- **Driver real READ ONLY PASS**: mismo canal y API real, BEGIN/COMMIT/ROLLBACK y estadoidle; log `/tmp/bbti-nas-reserved-driver-readonly.log`. No se confunde este test de conexión con inserción real de reservas ni E2E físico.
- Build final **MS DocumentosPASS** en `/tmp/bbti-nas-physical-correction-build/dist`, salida aislada sin sobrescribir dist activo. Gateway/Auth/Web/OCR no modificados ni reconstruidos.
- Logs `/tmp/bbti-nas-physical-focal-final.log`, `/tmp/bbti-nas-physical-regression.log`, `/tmp/bbti-nas-physical-final-admission.log`, `/tmp/bbti-nas-physical-node.log`, `/tmp/bbti-nas-physical-docs-build.log`, `/tmp/bbti-nas-physical-temp409-readonly.log`. Diagnóstico sanitizado `/tmp/bbti-nas-physical-diagnostic.json`; comandos READ ONLY preservados en checkpoint. git diff --checkPASS y bash-n TERMINAL2.shPASS.

### Comando exacto preparado — requiere aprobación MSE/PO de los límites

Se actualiza el checkpoint existente conservando su revisión previa bajo history/before-physical-correction-r1. TERMINAL2.sh exige los tres límites explícitos y no tiene nuevos valores por defecto; compila SOURCE con Node24.16.0, exige3002libre y aplica configuraciónDEV después de parseEnv. No modifica ni detiene ningún proceso. No es activación de la propuesta por generar el archivo.

**NO EJECUTADO; usar únicamente después de autorización MSE/PO:**

```bash
R2_NAS_DEV_ACCEPTANCE_MIN_FILE_ID=578 \
R2_NAS_DEV_ACCEPTANCE_MIN_CARGA_ID=410 \
R2_NAS_DEV_ACCEPTANCE_MIN_RESERVA_ID=21 \
bash /home/loxi1/bbti-evidence/r2-nas-g2-focal-integration-r1/checkpoints/nas-mvp-final-continuity-r1/TERMINAL2.sh
```

Solo MS Documentos afectado. No solicitar reinicioGateway por esta corrección. Aceptación física siguiente exclusivamente con documentos nuevos y ámbito aprobado; smokes descartados permanecen intactos. No nuevas nomenclaturas, gates, LAB, motores, PID, temporizadores, seguros/pólizas, migraciones, reservas reescritas, commit/push, Enterprise/GHCR/EC2 ni producción.

REAL_STORAGE_MUTATIONS=NO. REAL_SQL_MUTATIONS=NO (SELECT y control transaccional READ ONLY, cero DML/DDL). SERVICES_RESTARTED=NO. SOURCE_COMMIT_PUSH=NO. PRODUCTION=UNCHANGED. MVP_PHYSICAL_ACCEPTANCE=PENDING.

Hashes SOURCE focales:

- `apps/ms-documentos/src/documentos/archivado/archivado-materializacion.service.ts`: `cde002d28bd21ebb47cab28fcb9237b2f806c7e7dd018c536a9b52929697e701`.
- `apps/ms-documentos/src/documentos/archivado/archivado-materializacion.spec.ts`: `99f6da0a99a23ddc6c9ea0974ff630a44c1ed6b79ea23cf95bd68acd581d3c04`.
- `apps/ms-documentos/src/documentos/archivado/archivado-nomenclatura.ts`: `1b08c91333b5efc15deacc2fe29edfc1e4917f30e00f234a06274a1cc058f475`.
- `apps/ms-documentos/src/documentos/archivado/archivado-smb.adapter.ts`: `6d18067203546872e104ab9d61d750f13358de495003a5d9b950a4ea44bf821d`.
- `apps/ms-documentos/src/documentos/archivado/archivado-documental.service.ts`: `892359675f26a77514fe186fbf268ee4fabbedb895e393163baf89b909073f7f`.
- `apps/ms-documentos/src/documentos/archivado/archivado-runtime.service.ts`: `ad5d00b3df7e041dd5f37141208290e15e4fd156b3aceced0c383341eb25e16e`.
- `apps/ms-documentos/src/documentos/archivado/archivado-seguridad.ts`: `9559319292d040adc96469a9cbb6ec7c5fd834a66d1c4b4184520eaea068e1c6`.
- `apps/ms-documentos/src/documentos/archivado/archivado-physical-correction.spec.ts`: `9616a02a57f63771d0a56f854303ec5e813bf93a32067c8ae2c0c1fef07b9ec8`.
- `apps/ms-documentos/src/documentos/archivado/archivado-final-naming.integration.spec.ts`: `66e2a334263849c654d6e6c899bf0f5a3b44a79e63bf3adeab2e827a79132a10`.
- `apps/ms-documentos/src/documentos/tmp/tmp.service.ts`: `4670726ee6b112739d1ce6b312309d62212fbb6d1f9accae1631d7098b0c57b3`.
- `apps/ms-documentos/src/documentos/tmp/tmp-semantic-formats.spec.ts`: `06ac466d39abe1b7201dcf7648cd722e05219cee65987b4a51cc62828c8e0307`.
- `tests/r2-nas/archivado-reserved-readonly.cjs`: `a520a1f1d8638946a94bbe15c991b0fc913e23550cc2a4f5782af77559e55556`.

TERMINAL2.sh preparado SHA256: `155a9075912552072cfa41aa74d5a8b8667bb1f3a4160ce956ffaf9f03bcd6f4`.


---

## Cierre de ingenieria NAS y preparacion institucional SOURCE - 24/11/2026

ACTION=BBTI_NAS_INTEGRATED_RELEASE_SOURCE_PREPARATION_R1

MODE=NORMAL
GOVERNANCE=R1
MANUALS_BASE=R3_VIGENTES
RELEASE_MODEL=ONE_INTEGRATED_RELEASE

AUTHORITY=MSE_ACTUAL_EQUALS_MSE_2_0
AUTHORIZATION=SOURCE_RELEASE_PREPARATION

### Aceptacion funcional DEV

El PO confirma el cumplimiento del recorrido fisico pendiente:
documentos nuevos confirmados archivados automaticamente en NAS,
eliminacion correspondiente en R2 DEV y visualizacion desde
los modulos existentes, incluida Contabilidad.

ENGINEERING=CLOSED
ENGINEERING_REOPEN=NO
MVP_PHYSICAL_ACCEPTANCE=PASS_PO
PO_ACCEPTANCE=CONFIRMED
INSTITUTIONAL_HANDOFF=ACCEPTED

La presente aceptacion prevalece sobre el estado PENDING
de la accion de correccion focal precedente, sin alterar
su evidencia historica.

Se conserva la nomenclatura documental aprobada, resolucion
del periodo, identidad bancaria, formatos OP admitidos,
regularizacion Factura/RH, reserva durable, postcommit,
integridad, auditoria y visualizacion NAS.

La aceptacion corresponde a declaracion expresa del PO.
No constituye una nueva auditoria independiente SQL/R2/NAS.

### Evidencias tecnicas conservadas

- Build integral DEV anterior: 4/4 PASS.
- Build focal final ms-documentos: PASS.
- Pruebas focales y regresiones: 210 Jest PASS.
- Pruebas Node: 67 PASS.
- Driver PostgreSQL real 3.4.9: READ ONLY PASS, cero DML/DDL.
- Checkpoint final existente: 71/71 hashes PASS.
- Correspondencia checkpoint/SOURCE previa a esta adenda:
  71/71 PASS.
- Migracion 0026 y manifest.sha256: checksum coincidente.
- Revision focal de secretos: nueve coincidencias resueltas;
  siete subjects simulados y dos fixtures sinteticos.
- Manuales R3: integridad 10/10 PASS; consultados 00, 03 y 07.

No se repiten builds, pruebas, migraciones ni operaciones
fisicas para justificar este cierre documental.

### Identidad y composicion SOURCE

SOURCE_PATH=/home/loxi1/projects/apps/documental-platform
SOURCE_BRANCH=main
SOURCE_HEAD_BASE=18d0e1bd53d40da002872471924af41d001dd8bb
SOURCE_ORIGIN_MAIN=18d0e1bd53d40da002872471924af41d001dd8bb
SOURCE_REMOTE_MAIN_LAST_VERIFIED=18d0e1bd53d40da002872471924af41d001dd8bb
SOURCE_DIVERGENCE=0/0

Inventario previo a la presente edicion:

- Tracked modificados: 26.
- Untracked: 46.
- Staged: 0.
- Commits pendientes: 0.

La composicion publicable propuesta incluye el delta funcional
acumulado de SOURCE, sin limitarlo exclusivamente al archivador
NAS ni seleccionar parches aislados.

Commit funcional propuesto: 70 archivos.
Commit documental propuesto: 2 archivos.
Total publicable propuesto: 72 archivos.

FUNCTIONAL_SCOPE_SHA256=141941aec973f7dc198418bb9faa3c1948fdd2c5d2192b3e68a1b03fb1430b22

#### Inventario funcional explicito

- `apps/api-gateway/src/documentos/documentos.archivado-formats.spec.ts`
- `apps/api-gateway/src/documentos/documentos.archivado-read.spec.ts`
- `apps/api-gateway/src/documentos/documentos.controller.ts`
- `apps/ms-documentos/src/documental-v2/documental-v2.module.ts`
- `apps/ms-documentos/src/documental-v2/use-cases/orquestar-confirmacion-documental-v2.usecase.ts`
- `apps/ms-documentos/src/documental-v2/use-cases/regularizar-obligacion-op-factura.usecase.ts`
- `apps/ms-documentos/src/documental-v2/use-cases/regularizar-obligacion-op-recibo-honorario.usecase.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-configuracion.spec.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-configuracion.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-core.module.spec.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-core.module.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-documental.service.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-exclusion.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-final-naming.integration.spec.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-formats.spec.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-materializacion.service.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-materializacion.spec.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-move.service.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-nomenclatura-propuesta.spec.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-nomenclatura.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-op-regularizadores.integration.spec.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-physical-correction.spec.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-postcommit.spec.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-postcommit.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-preview-token.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-r2.adapter.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-real-writers.spec.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-runtime.service.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-runtime.spec.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-seguridad.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-smb.adapter.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-writers.spec.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado.controller.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado.repository.ts`
- `apps/ms-documentos/src/documentos/carga-segura/carga-segura-storage.module.ts`
- `apps/ms-documentos/src/documentos/carga-segura/carga-segura.persistence.ts`
- `apps/ms-documentos/src/documentos/carga-segura/carga-segura.storage.ts`
- `apps/ms-documentos/src/documentos/documentos-preview.nas-contract.spec.ts`
- `apps/ms-documentos/src/documentos/documentos-preview.service.ts`
- `apps/ms-documentos/src/documentos/documentos-upload.archivado.spec.ts`
- `apps/ms-documentos/src/documentos/documentos-upload.service.spec.ts`
- `apps/ms-documentos/src/documentos/documentos-upload.service.ts`
- `apps/ms-documentos/src/documentos/documentos.controller.ts`
- `apps/ms-documentos/src/documentos/documentos.module.ts`
- `apps/ms-documentos/src/documentos/documentos.repository.ts`
- `apps/ms-documentos/src/documentos/documentos.service.ts`
- `apps/ms-documentos/src/documentos/factura-temp/factura-temp-materialization.repository.ts`
- `apps/ms-documentos/src/documentos/factura-temp/factura-temp-materialization.service.ts`
- `apps/ms-documentos/src/documentos/orden-pago/orden-pago-archivo.repository.ts`
- `apps/ms-documentos/src/documentos/orden-pago/orden-pago-archivo.service.ts`
- `apps/ms-documentos/src/documentos/orden-pago/orden-pago-fecha-emision.ts`
- `apps/ms-documentos/src/documentos/periodo-documental-r2.resolver.ts`
- `apps/ms-documentos/src/documentos/recibo-honorario-temp/recibo-honorario-temp-materialization.repository.ts`
- `apps/ms-documentos/src/documentos/recibo-honorario-temp/recibo-honorario-temp-materialization.service.ts`
- `apps/ms-documentos/src/documentos/tmp/tmp-semantic-formats.spec.ts`
- `apps/ms-documentos/src/documentos/tmp/tmp.service.ts`
- `apps/web-admin/src/components/compras/CompraExpedienteEditor.tsx`
- `apps/web-admin/src/components/documentos/ArchivadoResumen.tsx`
- `infra/postgres/migrations/0026_archivados_documentales.sql`
- `infra/postgres/migrations/manifest.sha256`
- `tests/r2-nas/archivado-adapters.test.cjs`
- `tests/r2-nas/archivado-core.test.cjs`
- `tests/r2-nas/archivado-domain.test.cjs`
- `tests/r2-nas/archivado-exclusion.test.cjs`
- `tests/r2-nas/archivado-move.test.cjs`
- `tests/r2-nas/archivado-postgres-readonly.cjs`
- `tests/r2-nas/archivado-preview.test.cjs`
- `tests/r2-nas/archivado-reserved-readonly.cjs`
- `tests/r2-nas/archivado-staging.test.cjs`
- `tests/r2-nas/verify-offline.cjs`

#### Inventario documental explicito

- `docs/31-governance/RELEASE_MANIFEST.md`
- `docs/31-governance/BRANCH_INVENTORY.md`

#### Exclusiones

- `apps/ms-documentos/scripts/recuperar-nas-554-555.cjs`

El script de recuperacion historica se conserva localmente.
No forma parte de la composicion publicable propuesta.

Se excluyen credenciales reales, configuraciones privadas,
archivos de entorno, evidencias externas y artefactos
generados no correspondientes al repositorio.

El checkpoint se conserva intacto como evidencia de la
implementacion aceptada. La presente adenda y la actualizacion
del inventario de ramas son cambios documentales posteriores;
no se exige igualdad del manifest actualizado con su copia
historica del checkpoint.

### Promocion institucional pendiente

Propuesta de commit funcional:

feat(documental): integra archivado documental R2-NAS y continuidad multiarea

Propuesta de commit documental:

docs(governance): registra aceptacion PO y cierre integrado R2-NAS

Ambos commits pertenecen a un unico release integrado.

SOURCE_COMMIT_AUTHORIZATION=PENDING
SOURCE_PUSH_AUTHORIZATION=PENDING
SOURCE_COMMIT_EXECUTED=NO
SOURCE_PUSH_EXECUTED=NO

ENTERPRISE=HOLD
GHCR=HOLD
EC2=HOLD

Se reserva para la preparacion productiva la acreditacion
del destino NAS definitivo, conectividad SMB desde EC2,
credenciales protegidas, diferenciacion R2 DEV/PROD,
ledger real RDS y autorizacion especifica de DELETE productivo.

No trasladar automaticamente los limites de aceptacion DEV
a produccion. No intervenir documentos historicos.

No se acredita un nuevo release publicado ni desplegado.
No se modifica la identidad funcional de releases anteriores.

NEXT_ACTION=MSE_ACTUAL_SOURCE_COMMIT_PUSH_AUTHORIZATION

---

## 2026-11-24 — NAS integrated release: focal SMB runtime packaging R1

- Action: BBTI_NAS_INTEGRATED_RELEASE_ENTERPRISE_PROMOTION_R1.
- Governance: R1 / NORMAL / ONE_INTEGRATED_RELEASE.
- Authority: MSE Actual, conditional focal SOURCE packaging delta authorized.
- Accepted SOURCE base: `79e133ae7c4ccbf78dfc322236f18e096be81144`.
- Packaging functional commit: `f013c786f26d570627ce1067176a2b0068793bb4`.
- Previous NAS engineering and physical DEV acceptance remain CLOSED_PASS / PASS_PO.
- EC2 host NAS production SMB operations remain CLOSED_PASS.
- Finding: the NAS adapter invokes smbclient, but the institutional Nest runtime Dockerfile did not install it.
- Scope: deployment/docker/Dockerfile.nest only.
- Runtime base: node:22-alpine.
- Package: samba-client, installed exclusively for APP_PATH=apps/ms-documentos.
- Build-time verification: command -v smbclient and smbclient --version in the final runtime stage.
- No functional contract, OCR, database, NATS, authentication or document naming changes.
- No additional SMB package installation for ms-auth or api-gateway.
- Local structural validation and Git diff checks: PASS.
- Final image build and SMB dependency accreditation: pending institutional GHCR integral publication.
- DEV functional acceptance is preserved; no repetition required.
- Migration 0026 remains pending production ledger READ_ONLY verification.
- NAS production root: PLATAFORMA_DOCUMENTAL.
- NAS backup and restore: not accredited; Hyper Backup deferred by PO.
- EC2 deployment, production archiver activation and production R2 DELETE remain HOLD.
- Excluded local recovery script preserved and not published.
- No independent image release, auxiliary container or Codex execution.


---

## 2026-11-25 — Cierre institucional documental NAS R1

Repository=SOURCE. Esta adenda prevalece únicamente sobre estados históricos incompatibles de NAS; no reescribe antecedentes ni autoriza acciones por su lectura.

SOURCE conserva excluidos los scripts locales de recuperación no rastreados.

### Identidad del release y procedencia

| Plano | Identidad acreditada |
| --- | --- |
| SOURCE funcional NAS previo | `8db6fb57590e1f1715208ef8744d77fc248d37b1` |
| SOURCE corrección CSP publicada / HEAD anterior a esta revisión | `4776f2e907e64e3eaaacf5d6cff2874a907a3785` |
| Enterprise anterior | `4e9fb65feeeac1441508dd4d1aff10074bc6d0cc` |
| Enterprise constructor GHCR | `8cbdbc176158b69f676f5bbf8acef483af659ae1` |
| Enterprise documental publicado anterior a esta revisión | `33b646a7b73fb8ae549727d5cd3ac09b1bf08203` |
| EC2 checkout acreditado, no observado nuevamente | `33b646a7b73fb8ae549727d5cd3ac09b1bf08203` |
| GHCR | run **45508868647**, main / components=all, SUCCESS, 4/4, linux/amd64, 3m30s |

Workflow existente: `.github/workflows/build-images.yml`.
[Run acreditado](https://github.com/BBTI-SAC/documental-platform-bbti-prod/actions/runs/45508868647).
Los nuevos commits documentales de esta revisión no existen todavía: publicación SOURCE/Enterprise pendiente de autorización específica PO. No anticipar sus SHA ni confundirlos con el constructor.
### Imágenes inmutables vigentes

Namespace: `ghcr.io/bbti-sac/documental-platform-bbti-prod/<servicio>`.

| Servicio | OCI index | Ejecutable linux/amd64 |
| --- | --- | --- |
| api-gateway | `sha256:81579a4ce6157cddd67f6dcd5811dd7ffc214e530764e72f76bdeaa64b04dbe9` | `sha256:1dcc1810f61d78318dd9a92b3f4083c2b26ddb7a1da319a93f1ef49dfa984187` |
| ms-auth | `sha256:19529fa7433e81b72c1ddabfb082fc9e26d14a00dce768e00d8ed7bfd120b6f5` | `sha256:0848bd43ccdeabe31866ffa77ae1928d9526cf09ed7f3f62750733535137a829` |
| ms-documentos | `sha256:1eb95530bdfe60961984d0c2add522ac76c05cb49c398a249cf9be460340747b` | `sha256:b72845bd70422941b5e6d65bcb8fb4e9424b950bc2d340b5238ecee210d4c457` |
| web-admin | `sha256:81d22949bd6180fab92a08165936f4f10557cd28cb4cc307405dd38591c869f7` | `sha256:7a4950ca6c1a263a70246db23cfa76d41ae11f17c64ff356669e5a7b91faaf49` |

Evidencias locales existentes: `/home/loxi1/bbti-evidence/nas-preview-csp-r1-45508868647/ghcr-canonical-digests.json` y `final-release-readiness.txt`. Se reutilizan; no consulta GHCR nueva ni reconstrucción.
### Producción acreditada y aceptación PO

Release activa acreditada: `/home/ubuntu/releases/documental-platform-bbti/integrated-45508868647-8cbdbc17-r1`.
Checkout: `/home/ubuntu/apps/documental-platform-bbti-prod`.
Validación técnica heredada del **25/11/2026 08:06:03 PET**: cuatro servicios RUNNING_PASS; API PASS; Web HTTP200; NATS HEALTH PASS; configuración NAS PASS; smbclient 4.23.8; raíz SMB READ_ONLY PASS; APISPERU preservado. No es una nueva inspección de esta edición.

Evidencias en `evidence/` de la release: `preparation-result.txt`, `deployment-execution.txt`, `runtime-validation.txt`, `runtime.before.json`, `runtime.after.json`, `images-pulled.json`, `release-overrides.sha256`.
Preservar `release.images.yml`, `rollback.images.yml`, `nas.production.override.yml`, `/etc/documental-platform/ms-documentos.apisperu.override.yml` y `.env.production`; no copiar secretos a Git.

PO, 25/11: «OC -> ok», «Factura -> ok», «Guia -> ok», «NI -> ok», «Tambien fui a contabilidad y la visualizacon es de nas», «yo hice la aceptacion transversal».
`PRODUCTION_TRANSVERSAL_ACCEPTANCE=PASS_PO`, `PRODUCTION_NAS_ARCHIVER=PASS_PO`, `PRODUCTION_NAS_VIEWER=PASS_PO`, `PRODUCTION_CSP_FUNCTIONAL_CORRECTION=PASS_PO`.
Es aceptación comunicada por PO; no nueva prueba automatizada ni certificación independiente de todos los casos individuales de Finanzas/OP/RH/sustentos.

Testigos PO bajo `/volume1/GESTION-DOCUMENTARIA/PLATAFORMA_DOCUMENTAL/`:

- `documentos/2026/04/BBTEC/OC_003214.pdf`
- `documentos/2026/04/BBTEC/OC_003214__FACTURA_F001-13640_20522718786.pdf`
- `documentos/2026/04/BBTEC/OC_003214__GUIA_T001-8018_20522718786.pdf`
- `documentos/2026/04/BBTEC/OC_003214__NOTA_INGRESO_0000003344.pdf`

Contabilidad: visualización NAS aceptada por PO. Archivo498 fue testigo anterior de CSP (`documentos/2026/04/BBTEC/OS_000262__FACTURA_F001-00001680_20610013822.pdf`); no se acredita una nueva prueba individual de 498.
### Contrato documental y nomenclatura vigente

Ruta común definitiva: `documentos/YYYY/MM/EMPRESA/NOMBRE.ext`, sin segmento CLIENTE. Resolver periodo, empresa y nomenclatura una sola vez desde el dominio y PostgreSQL; nunca fecha del servidor como fallback contable. Nuevos documentos materializados en R2 con ruta definitiva antes del commit final cuando su identidad se conoce al confirmar; reserva durable y compensaciones/exclusión existentes. Archivado postcommit recibe la ruta persistida y la conserva en NAS, sin recalcular periodo ni nombre. Históricos conservan su clave R2; regularización histórica masiva diferida. La compatibilidad histórica de nombre NAS no autoriza renombrar R2 ni es el camino ordinario nuevo.

| Variante aprobada | Nombre definitivo |
| --- | --- |
| OC / OS | `OC_NUMERO.pdf` / `OS_NUMERO.pdf` |
| Factura vinculada | `OC_NUMERO__FACTURA_SERIE-NUMERO_RUC.pdf` (principal OS u OP según dominio) |
| Guía OC/OS | `OC_NUMERO__GUIA_SERIE-NUMERO_RUC.pdf` (también OS) |
| NI OC/OS | `OC_NUMERO__NOTA_INGRESO_NUMERO.pdf` (también OS) |
| Orden de pago | `OP_NUMERO.pdf`, `.png` o `.jpg` según MIME admitido |
| RH de OP | `OP_NUMERO__RH_SERIE-NUMERO_RUC.pdf` |
| Sustento de transferencia OC/OS/OP | `OC_NUMERO__TRANSFERENCIA_BANCO_OPERACION.pdf` (también OS/OP) |
| Sustento de detracción OC/OS/OP | `OC_NUMERO__DETRACCION_BANCO_OPERACION.pdf` (también OS/OP) |
| Versiones existentes del dominio | V1 sin sufijo; V2/V3 conservan base autorizada y `__V2.ext` / `__V3.ext`; formatos admitidos PDF/PNG/JPEG según contrato |

Se conservan ceros y validación estricta de segmentos; no inventar variantes ni numeraciones. Banco normalizado y operación del dominio, no nombre original. Autoridad implementada: `apps/ms-documentos/src/documentos/archivado/archivado-nomenclatura.ts`.
Periodo ya vigente: OC/OS por emisión propia; factura OC/OS por factura; Guía/NI/sustento OC/OS por factura vinculada; OP y asociados por emisión OP; versiones conservan periodo original. No rediseñar el resolutor.

Confirmación → reserva/asociación durable → postcommit → copia R2 a staging NAS → publicación sin reemplazo → verificación de identidad/tamaño/SHA256 → disponibilidad NAS y auditoría → selección de proveedor del visor. Lease/CAS no cancela operaciones externas enviadas; preservar exclusión física, reserva permanente y reconciliación. Regularización ordinaria/manual/diaria reutiliza el mismo servicio; no crear otro scheduler. TEMP, OCR persistido, borrador y confirmación mantienen su contrato; recuperar no relanza OCR.
### Seguridad, retención y recuperación

`PRODUCTION_R2_DELETE=DISABLED_BY_DESIGN`; `DEV_ONLY_DELETE_RESTRICTION=PRESERVED`; `PRODUCTION_R2_RETENTION=ACTIVE`. El código exige NODE_ENV=development, destino SYNOLOGY_DEV, autorización exacta y demás controles; cambiar solo una variable no habilita DELETE productivo. La permanencia en R2 de Factura/Guía/NI OC003214 y facturaOS000262 citadas arriba es esperada y no invalida NAS ni visor.

`NAS_BACKUP_RESTORE=NOT_ACCREDITED`. Hyper Backup y Snapshot Replication diferidos a consulta PO. Synology BASIC/BTRFS sin redundancia acreditada; BTRFS no es backup. Cuota técnica compartida de 500 GiB. Usuario SMB `documental_platform_dev` compartido entre DEV/PROD: separación por raíces/destino/configuración, no credenciales independientes.
DEV: `GESTION-DOCUMENTARIA/_DEV_DOCUMENTAL_PLATFORM`; PROD: `GESTION-DOCUMENTARIA/PLATAFORMA_DOCUMENTAL`. VPN/OpenVPN y SMB existentes preservados.

RDS snapshot automático aceptado: `rds:database-1-2026-11-24-08-42`; sin snapshot manual adicional; restore no probado. Respaldo RDS no protege archivos NAS. Cualquier futura eliminación productiva exige autorización independiente, protección NAS, revisión del bloqueo de código, integridad y auditoría; no está autorizada por este cierre.

Rollback de aplicación condicionado a compatibilidad de 0025/0026, authVersion global, JWT contextual, contraseñas actuales y auditoría; no reducir auth_version, no revivir JWT ni restaurar Auth legacy incompatible. No restaurar RDS ni borrar reservas/archivos como rollback automático. Preservar evidencia e imágenes anteriores; si no existe destino acreditado compatible, STOP y decisión PO/roll-forward.
### Configuración productiva acreditada (referencia, no ejecutar)

```ini
NODE_ENV=production
R2_NAS_ACTIVATION_FROM=2026-11-24T22:48:35.970Z
R2_NAS_ARCHIVE_ENABLED=true
R2_NAS_AUTO_ENABLED=true
R2_NAS_NEW_DOCUMENTS_ENABLED=true
R2_NAS_VIEWER_ENABLED=true
R2_NAS_VIEWER_ACCEPTED=false
R2_NAS_DEV_DELETE_ENABLED=false
R2_NAS_DESTINATION=SYNOLOGY_PROD
R2_NAS_SMB_HOST=10.77.26.2
R2_NAS_SMB_SHARE=GESTION-DOCUMENTARIA
R2_NAS_SMB_ROOT=PLATAFORMA_DOCUMENTAL
R2_NAS_SMB_USER=documental_platform_dev
R2_NAS_SMB_AUTH_FILE=/run/secrets/nas-smb.auth
R2_NAS_PUBLIC_GATEWAY_URL=https://api.bbtecnologia.com
R2_NAS_PUBLIC_GATEWAY_ALLOWED_ORIGINS=https://api.bbtecnologia.com
```

Autenticación host `/etc/documental-platform/nas-prod.auth`, root:root, modo 0600, montaje read-only. R2_ACCOUNT_ID, credenciales R2 y preview secret existentes configurados; valores excluidos. No regenerar cutoff/secretos ni reactivar NAS. `R2_NAS_VIEWER_ACCEPTED=false` es el último flag runtime acreditado; aceptación PO PASS_PO es otro hecho y no cambia dicho flag por esta edición. La allowlist API valida URLs generadas, no frame ancestors.
### Visor NAS y CSP corregidos

Incidencia histórica `NS_ERROR_CSP_FRAME_ANCESTOR_VIOLATION`: la excepción Gateway anterior solo operaba en development. SOURCE `4776f2e907e64e3eaaacf5d6cff2874a907a3785` corrigió `apps/api-gateway/src/documentos/documentos.controller.ts` y `documentos.archivado-csp.spec.ts`; equivalencia Enterprise 2/2 blobs y modos PASS. Pruebas13/13 y build Gateway PASS_REPORTED, no repetidos.
Solo en preview NAS exitoso `/api/v1/documentos/archivado/preview/:archivoId`, tras validar MIME PDF/PNG/JPEG y con CSP existente, production sustituye exclusivamente `frame-ancestors https://bbtecnologia.com` y retira X-Frame-Options en esa respuesta. Otras directivas/rutas mantienen seguridad. DEV conserva `'self' http://localhost:3005`. No derivar autorización de Origin, Referer ni R2_NAS_PUBLIC_GATEWAY_ALLOWED_ORIGINS; sin comodines. Tickets firmados, expiración, autorización contextual y aislamiento preservados.
No se capturaron en esta intervención cabeceras productivas HTTP200; el cierre funcional del navegador es PASS_PO. Un401 sin ticket conserva protecciones y no representa la respuesta autorizada del visor.
### Migraciones cerradas y regla vigente de ejecución

0025 auth_version aplicada y preservada. 0026 `infra/postgres/migrations/0026_archivados_documentales.sql`, SHA256 `609bb06532b8bcc745a0caff695bd60e20eb98079e33436b542c9aae0343aae6`, aplicada DEV/PROD. RDS 24/11: ejecución ENTERPRISE_LOCAL, ledger 0→1, tabla documentos.archivados_documentales, owner document_platform, cuatro índices y dos triggers acreditados; CREATE temporal revocado. `RDS_MIGRATION_0026=CLOSED_PASS`, esquema PASS y seguridad restaurada PASS (evidencia heredada, no SQL nuevo).
Precedencia sobre recetas históricas que mandan ejecutar desde EC2: runner institucional `@documental/database`, DEV exclusivamente desde SOURCE local y PROD exclusivamente desde Enterprise local, con autorización DB_WRITE específica, checksum, transacción, advisory lock y ledger. EC2 no es origen de ejecución de migraciones. No repetir 0025/0026 ni editar SQL aplicado/manifest.sha256/ledger. GIS/gis_db excluidos. La publicación documental no ejecuta migraciones.
### Continuidad institucional y siguiente acción legítima

PO conserva autorización y aceptación. MSE Actual/MSE 2.0: arquitectura, gobierno de release/manuales/Bibliotecario; MSE 3.0: dirección técnica; MSE 3.1: operación DEV y ejecución delegada; Codex ejecutor. Máximo cuatro gates: G1/G2/G3 cerrados; esta actualización pertenece a G4 y no crea G5.
Documentos versionados gobiernan; colección externa permanente `BBTI_MANUALES_2026-11-18_R3`, revisión 25/11/2026, subordinada. Antecedentes19/11/24/11 no son tareas actuales. No reabrir Factura TEMP, custodias de los 48 archivos, SMB/VPN, migración 0026, ingeniería NAS ni aceptación transversal. No extender PASS_PO a otros requerimientos independientes.

Esta revisión es documental local: commit/push SOURCE y Enterprise pendientes de autorización específica. Historial Enterprise propio preservado; no copiar manifest/inventario completo desde SOURCE. Procedencia funcional SOURCE `4776f2e907e64e3eaaacf5d6cff2874a907a3785`; el futuro SHA documental SOURCE se registrará externamente al publicarlo, sin autorreferencias imposibles. EC2 sync=PENDING hasta autorización/acceso y ejecución docs-only fast-forward; sin pull de imágenes ni recreate.
Paquete Bibliotecario y legado en `/home/loxi1/bbti-evidence/nas-institutional-closure-20261125-r1/`; transferencia/indexación=PENDING_MSE_ACTUAL_VALIDATION. No crear R4. Próximo paso: revisión MSE Actual/PO del diff y autorización focal publicación SOURCE→Enterprise→sync documentalEC2. Futuro DELETE productivo y respaldo NAS son decisiones separadas, no ejecutar en este cierre.
### Base de evidencia de esta revisión

Mandato PO/MSE 3.1 `BBTI_NAS_INSTITUTIONAL_DOCUMENTARY_CLOSURE_R1`,25/11/2026; copia sanitizada y validaciones en `/home/loxi1/bbti-evidence/nas-institutional-closure-20261125-r1/`.
ZIPbase `BBTI_BASE_DOCUMENTAL_CIERRE_20261125_R1.zip`, SHA256 `09fd87a4de4fb2035a8184bf75ced9ec2b674bbae799c98c0f264fa570367967`: 19SOURCE+19Enterprise+10manuales+SHA256SUMS,49entradas verificados antes de editar. Hechosproductivos/PO heredados del mandato; identidadeslocales y bytes documentales observados en esta intervención. No nueva auditoría runtime ni prueba funcional.


---

## 2026-11-25 — Ampliación focal DELETE productivo, ingeniería local R1

### Estado vigente de la ampliación DELETE — 25/11/2026

ACTION=BBTI_PRODUCTION_R2_SAFE_DELETE_AND_FINAL_CLOSURE_R1. El mandato rector sustituye las recetas documentales pendientes anteriores, conserva el cierre NAS/CSP y añade ingeniería focal de eliminación productiva segura. NORMAL/R1, máximo cuatro gates, ONE_INTEGRATED_RELEASE.

- G1 focal: contrato y revisión directa Codex de los entregables previos completados; no validación externa MSE Actual.
- G2: implementación local y pruebas técnicas PASS; aceptación física DEV del flujo ordinario acreditada abajo. G3 pendiente de aceptación explícita PO y autorización de integración/publicación.
- SOURCE HEAD sigue `4776f2e907e64e3eaaacf5d6cff2874a907a3785`; el nuevo delta es local, sin commit/push. No hay SHA funcional nuevo ni constructor nuevo.
- Enterprise sigue `33b646a7b73fb8ae549727d5cd3ac09b1bf08203`, constructor `8cbdbc176158b69f676f5bbf8acef483af659ae1`. Sus14adendas documentales están preservadas; la extensión funcional NO está promovida.
- Producción continúa en release 45508868647, ya aceptada para NAS/visor/CSP. No hay nuevo GHCR, deploy, cambio de flags ni DELETE productivo en esta intervención.
- El bloqueo DEV-only describe esa release desplegada. El código SOURCE local ahora contempla autorización productiva separada, deshabilitada por defecto; no confundir ingeniería con activación.
### Contrato implementado para la autorización productiva

`R2_NAS_PRODUCTION_DELETE_ENABLED` está deshabilitado por defecto. No sustituye ni reutiliza `R2_NAS_DEV_DELETE_ENABLED`; en PROD este último permanece false. Se requiere adicionalmente `R2_NAS_PRODUCTION_DELETE_POLICY`, JSON de una decisión PO acreditada, nunca una autorización inferida del código.

La política versión 1 contiene `decisionId`, `proteccion.tipo` (`BACKUP_RECUPERABLE` o `RIESGO_COPIA_UNICA_ACEPTADO_PO`) y `proteccion.referencia`, `modo`, `desde`, `hasta`, y `contextos` con pares empresa/clienteId. La referencia no demuestra por sí sola un backup: antes de configurarla debe existir evidencia/decisión humana correspondiente. Fechas UTC estrictas, vigencia acotada, desde no anterior al cutoff original.

Modo `EXACTO`: lista de 1 a 20 identidades completas `{reservaId,archivoId,documentoId,version,empresa,clienteId,expedienteId}`; sin duplicados ni cruces de contexto. Es el mecanismo de piloto y recuperación B expresamente autorizada; ningún otro archivo se borra por activar el flag. Método interno `recuperarPendientesExactosProduccion()` reutiliza reserva/MOVE y no crea endpoint público de borrado. El lote entero se valida antes de reclamar trabajo. No usar scripts históricos ni barridos de prefijos.

Modo `NUEVOS`: sin lista de archivos y solo confirmaciones individuales desde `policy.desde`, dentro de los contextos autorizados. Así no adopta candidatos B ya confirmados. No impone las listas DEV como requisito de la operación ordinaria productiva. La elegibilidad documental existente mantiene sus verificaciones de archivo nuevo/fecha/contexto, más confirmación individual posterior al corte. No se usa la fecha de la OC/OS padre como autorización de borrado.

Se exige NODE_ENV=production, destino SYNOLOGY_PROD, host 10.77.26.2, share GESTION-DOCUMENTARIA, raíz PLATAFORMA_DOCUMENTAL, archivador/automatismo/nuevos/visor activos y aceptación de visor explícita. `R2_NAS_VIEWER_ACCEPTED=false` sigue siendo el flag productivo acreditado; PASS_PO anterior no lo cambia. No activar estos valores hasta autorización específica y protección/decisión de riesgo. Cutoff original preservado: `2026-11-24T22:48:35.970Z`.

Antes de DELETE: documento confirmado, reserva/tenant/contexto/versión y ruta definitiva coincidentes, lectura NAS independiente con tamaño/SHA256, disponibilidad por el camino de visor y ausencia de referencias incompatibles. Revalidar política; registrar durablemente decisión, protección e identidad R2/ETag antes de la intención DELETE, mediante la tabla 0026 y auditoría aditiva existentes.

El adaptador vuelve a hashear los bytes R2 y comprueba la cuenta contra el endpoint real del SDK. ETag es un token opaco, no SHA256. Con exclusión compartida y reserva permanente, el DELETE productivo envía `If-Match` del objeto verificado y no dispone de fallback incondicional. El cliente DELETE usa maxAttempts=1. Si la API rechaza la condición o existe sustitución/fallo/ambigüedad, no atribuir eliminación ni repetir DELETE automáticamente.

Los escritores genéricos y directos no pueden recrear o eliminar por fuera del archivador una clave reservada confirmada o incierta. Se conservan publicación NAS sin reemplazo, lease/CAS, protección del origen previo y reconciliación. Respuesta perdida+HEAD404 no acredita autoría; respuesta previa exitosa y ausencia posterior solo se acreditan para el mismo intento. Un intento incierto todavía presente tampoco se repite automáticamente. Fallos de NAS/DELETE no revierten la confirmación de negocio.

Las exclusiones numéricas 546/552/553 y autorizaciones 554/555 pertenecen a DEV y no se trasladan a identidades PROD por coincidencia de número. No se intervinieron esos objetos. Sin renombrar, recalcular periodo, modificar TEMP/OCR, esquemas, SQL 0025/0026 ni credenciales.
### Evidencias reales G2

- Node: 63 PASS/0 FAIL, tres suites afectadas (MOVE 35, adaptadores 22, exclusión 6); typecheck estricto PASS.
- Jest: 118 PASS/0 FAIL, 7 suites focales/afectadas; no repetición de suites históricas ajenas.
- PostgreSQL G2 real READ ONLY: 5 sentencias del repositorio Parse/Describe,29 parámetros Bind válidos, auditoría/lease y exclusión real entre 2 sesiones PASS; DML0. No reaplicación ni modificación de 0026.
- Build Nest Documentos:PASS en salida aislada con sello de fuentes. Gateway no requiere build por este delta, no tiene cambios funcionales.
- SDK real con transporte controlado: un solo intento DELETE ante 503 y transmisión de If-Match, sin credenciales productivas.
- Prueba física NUEVA R2 DEV: testigo UUID exclusivo 109 bytes; ETag incorrecto → HTTP 412 y objeto conservado; ETag correcto → HTTP 204 y HEAD 404. La documentación oficial consultada no enumera DELETE como operación condicional; su aplicación se acredita aquí por prueba DEV, no por suposición AWS ni por aceptación productiva.
- Prueba funcional DEV ordinaria solicitada al PO: TEMP423 → archivo592/documento588/reserva36/expediente4, BBTEC/cliente1. Ruta `documentos/2025/12/BBTEC/OC_002896.pdf`, 357458 bytes, SHA256 `3add252e5ebc057a20656d97404a60590d6af7beae3249c98ba4745a38920904`.
- Estado observado:NAS VERIFICADO, R2 ELIMINADO_ACREDITADO, trabajo COMPLETADO, último error null. Auditoría: intención 15:32:03.181Z→respuesta DELETE 204 a 15:32:03.445Z→ausencia/acreditación15:32:03.641Z, mismo UUID de intento. HEAD independiente 404 y lectura NAS independiente con hash/tamaño idénticos. Visualización PASS_PO; descarga aún no confirmada por PO.
- Actualización DEV:solo Documentos3002, entorno preservado en memoria, artefacto anterior privado y Gateway/Auth/Web preservados; READY 3/3 PASS. El último ajuste de verificación del endpoint es productivo y tiene build/pruebas propias; no se atribuye al recorrido físico DEV una ejecución bajo NODE_ENV=production.

Evidencias durables: `/home/loxi1/bbti-evidence/nas-production-safe-delete-20261125-r1/`, `CHECKPOINT.json`, `checkpoints/g2-conditional-delete-r1/`, `r2-conditional-delete-dev/result.json`, `dev-physical-592/result.json`, `dev-runtime/execution.json`. La prueba física ordinaria usa el flujo DEV existente; la rama productiva se prueba con configuración/adaptadores controlados hasta autorización G4.
### Fronteras reales y continuidad

Backup/restore NAS sigue NO_ACREDITADO. No equiparar BTRFS/SHA256/backup RDS con respaldo recuperable. Antes de DELETE productivo se requiere protección acreditada o una aceptación PO explícita, informada y acotada del riesgo de copia única. Ingeniería y prueba DEV no aceptan ese riesgo por el PO.

Publicación/commit SOURCE, promoción/commit/push Enterprise, GHCR integral y deploy EC2 requieren autorización específica ligada al delta revisado; se solicitarán juntas, separando decisiones irreversibles. Despliegue inicial con DELETE productivo false, sin ampliar candidatos B ni modificar cutoff/secretos/flagsNAS existentes. G4 no está cerrado.

Tras autorización:SOURCE→Enterprise preservando historias/adaptaciones→un workflow build-images.yml main/all→cuatro imágenes OCI/runnable linux/amd64→EC2 por digests; luego activación piloto exacta únicamente con protección/decisión y autorización de DELETE. No latest, gh CLI, build EC2, migración automática ni rollback ciego. Recuperación tras borrar debe conservar lectura NAS y estados 0026; no volver a un runtime dependiente del objeto R2 eliminado.

Los procedimientos docs-only anteriores eran válidos para el cierre pendiente previo. No ejecutarlos sobre este incremento funcional ni usar sus inventarios/baselines como autorización actual. No publicar Enterprise antes de acreditar el nuevo SOURCE publicado. No inventar SHA/RunID/digests futuros. Reutilizar manuales R3, preservar 08 y transferir paquete tras validación MSE Actual; no indexación Bibliotecario supuesta.


---

## 2026-11-25 — Aceptación G3 PO y autorización incremental de publicación

La aceptación G3 pendiente de las entradas anteriores queda acreditada por PO. Archivo592 / reserva36 / OC_002896: visualizaciónPASS_PO y descargaPASS_PO desde interfaz DEV, renombrada localmente592.pdf. Codex contrastó directamente357458bytes y SHA256 `3add252e5ebc057a20656d97404a60590d6af7beae3249c98ba4745a38920904`, idénticos a la lecturaNAS independiente ya acreditada. No se repitió upload, OCR, confirmación, DELETE ni pruebas anteriores.

Commit funcional SOURCE local: `b90eca0dd7fd3c1b7432b4266a7c64708e29cf6f` (15rutas exactas; parent4776f2e9). G3=ACCEPTED_BY_PO. El PO autoriza integración/publicación SOURCE, promoción selectiva Enterprise, GHCR integral y despliegue controlado conforme a R1/ONE_INTEGRATED_RELEASE. La publicación se ejecuta después de esta entrada; sus SHA/recibos efectivos se registran externamente y en las siguientes adendas sin autorreferencia.

DELETE productivo debe seguir deshabilitado hasta resolver la política de protecciónNAS. No existe autorización para borrar objetos productivos ni candidatosB. El flagDEV continúa false en producción. No nuevas migraciones. La aceptaciónPO no se presenta como validación independiente MSEActual ni como indexaciónBibliotecario; sus estados se acreditarán separadamente.

Evidencia: `/home/loxi1/bbti-evidence/nas-production-safe-delete-20261125-r1/PO_G3_AND_INCREMENTAL_AUTHORIZATION.json`, `dev-physical-592/result.json`, `source-functional-commit.json` y recibos de publicación posteriores. Los scripts locales SOURCE permanecen excluidos.


---

## 2026-11-25 — Corrección focal de permanencia explícita DELETE, G4 en progreso

Mandato PO/MSEActual/MSE3.0 aprobado: alcance exclusivo FOCAL_PERMANENT_DELETE_POLICY, ONE_INTEGRATED_RELEASE. SOURCE funcional `00cb4827a8f5bee79b124cda2890c31a07e0ab17`, parent `f3da619efb61010b4e9dd644d255bbaa5bdcee45`. Tres rutas: archivado-delete-policy.ts, archivado-production-delete.spec.ts y archivado-runtime.service.ts. Extensión versión1: solo NUEVOS admite `permanente:true` sin propiedad hasta; falta de hasta sin esta decisión, valores inválidos, EXACTO permanente y configuraciones contradictorias fallan cerrado. Temporal compatible, flag revocable y decisión durable con permanencia explícita.

Validación ejecutada:46Jest PASS/0FAIL,35Node MOVE PASS/0FAIL, typecheck estrictoPASS y buildNestDocumentosPASS en salida aislada. No pruebas físicas repetidas ni migraciones. Preservados controles DELETE If-Match/maxAttempts1, SHA256/tamaño/lecturaNAS, reserva, referencias, concurrencia, auditoría y HEAD404 del mismo intento; código MOVE/adaptadores sin cambios.

Inicio DELETE `2026-11-25T20:00:00Z`, cutoffNAS `2026-11-24T22:48:35.970Z`, pares BBTEC/cliente1 y BBTI/cliente2 inalterados. OC003211/archivo503/reserva6/documento511 confirmada19:28:36.199Z sigue excluida; no intervención ni extensión retroactiva. Scripts locales SOURCE excluidos y preservados íntegros.

Release anterior GHCR45661825703, constructor5ab0decd3499f220b9784558c80d2b4fb10db640 y checkout productivo7f10e4402c13e2f34f820103b356a71fc06a0062 preservados. Despliegue4/4 y aceptaciónNAS/descargaPASS_PO acreditados por continuidadMSE3.1; política temporal efectiva no modificada por esta corrección. HyperBackup CLOSED_PASS_PO; recuperaciónSHA256 PASS; riesgo mismo volumen e intervalo diario aceptados, sin atribuir backup previo a cada documento futuro.

Publicación autorizada SOURCE→Enterprise→GHCR main/all; las nuevas identidades efectivas se incorporarán incrementalmente cuando existan. EC2_DEPLOYMENT=HOLD, PERMANENT_DELETE_ACTIVATION=HOLD. G1/G2/G3 cerrados, G4=IN_PROGRESS. Ningún DELETE físico, intervenciónRDS/EC2 ni cambio de configuración productiva en esta corrección. Cierre definitivo R3/Bibliotecario/legado posterior a aceptación física. Evidencia `/home/loxi1/bbti-evidence/nas-production-safe-delete-20261125-r1/permanent-policy-r1`.


---

## 2026-11-25 — GHCR integral de permanencia explícita: identidades canónicas

Run[45698872132](https://github.com/BBTI-SAC/documental-platform-bbti-prod/actions/runs/45698872132), workflow institucional build-images.yml, main/components=all, primer intento, SUCCESS. Constructor Enterprise `1e1377a83fea4811f93b19628aed4b2d0dcd7279`. Cuatro pasos build/push y verificación Docker del descriptor OCI, índice y manifiesto runnable linux/amd64 PASS4/4; attestations excluidas de la selección ejecutable. Namespace `ghcr.io/bbti-sac/documental-platform-bbti-prod/`, tag exacto del constructor; no utilizar latest para despliegue.

| Servicio | Digest OCI | Digest linux/amd64 para despliegue |
| --- | --- | --- |
| api-gateway | `sha256:d1b8bcbaa23d3cfa6648f8187face1478798ab3d555fba85f9a5cdb3e5fb90a2` | `sha256:55b04235af79c484fe2bc2c6ec9a2a1ecf2d09b373a89b7533c36b9b4ee60e34` |
| ms-auth | `sha256:ed87e9d539be68e3e366cb045069cf12b3b3b53b9c2c65796769915dfc14723f` | `sha256:2bf72bdff09ed42508c739cbb0c4f09b9f192500d85c588885c21e72a507f80f` |
| ms-documentos | `sha256:2d1d9952feeaf8887f7f3211e003f774acb13a3c1f09e5a357e650efcb031759` | `sha256:e830168139d3a550a871f48f72b7f628d3eccaf6696a26df433530c7368c81ea` |
| web-admin | `sha256:6337372d95c7f2ba300e0c2b3e2bf3a54de4177cbee2acd3f125dd72b7b18a64` | `sha256:bba959ab197ec890d2fed429a4857feff800a1d197ee94232589a362d0a4e75c` |

Procedencia funcional: SOURCE `00cb4827a8f5bee79b124cda2890c31a07e0ab17` → Enterprise `25caa8218fc01da868fb913b26598189d06e5754`, tres blobs y modos idénticos. SOURCE documental previo al build `0f9403faa26f8ad373689d8e9fdfa2351acf01f8`; Enterprise constructor `1e1377a83fea4811f93b19628aed4b2d0dcd7279` contiene sus adendas propias. Los commits de esta reconciliación son exclusivamente documentales y no cambian ese constructor ni requieren otro build. Identidades de los commits documentales resultantes en recibos externos, sin autorreferencia.

Validación focal:46Jest y35NodeMOVE PASS, typecheck estrictoPASS, buildDocumentosPASS, diff-checkPASS. Permanencia explícita NUEVOS/permanente:true/sin hasta; temporal compatible, omisión accidental de vencimiento rechazada, flag productivo revocable. Inicio DELETE `2026-11-25T20:00:00Z`, cutoff NAS `2026-11-24T22:48:35.970Z`. Pares BBTEC/cliente1 y BBTI/cliente2. OC003211 anterior al inicio sigue excluida, sin intervención.

Esta publicación NO es un despliegue. Release productiva previa run45661825703/constructor5ab0decd3499f220b9784558c80d2b4fb10db640 y política temporal ya autorizada permanecen sin intervención en este alcance. No EC2, RDS, migración ni DELETE físico. HyperBackup CLOSED_PASS_PO; mismo volumen y ventana entre backups diarios aceptados; sin afirmar cobertura de cada documento futuro. G1/G2/G3=CLOSED_PASS; G4=IN_PROGRESS; EC2_DEPLOYMENT=HOLD; PERMANENT_DELETE_ACTIVATION=HOLD.

RESULT=FOCAL_PERMANENT_DELETE_RELEASE_READY. NEXT_ACTION=MSE_ACTUAL_CONTROLLED_EC2_DEPLOYMENT_AUTHORIZATION. Cierre institucional definitivo, manualesR3/Bibliotecario/legado y aceptación física posteriores, no anticipados. Evidencia `/home/loxi1/bbti-evidence/nas-production-safe-delete-20261125-r1/permanent-policy-r1/ghcr/45698872132/ghcr-canonical-digests.json` y `manifest-publication-result.json`.


---

## 2026-11-25 — Cierre físico productivo DELETE permanente y continuidad institucional

ACTION=BBTI_PRODUCTION_R2_SAFE_DELETE_AND_FINAL_CLOSURE_R1; NORMAL/R1, colecciónR3, ONE_INTEGRATED_RELEASE. G1/G2/G3 cerrados. PO autoriza activación permanente y recuperación institucional exclusivamente reserva7/archivo504, más automatismo ordinario NUEVOS en BBTEC/cliente1 y BBTI/cliente2. Mandatos y declaracionesPO preservados en `/home/loxi1/bbti-evidence/nas-production-safe-delete-20261125-r1/final-physical-documentary-closure-r1`. No nueva ingeniería, build, migración ni publicaciónGHCR.

### Identidad de release y configuración efectiva

GHCRrun45698872132 SUCCESS4/4, constructorEnterprise `1e1377a83fea4811f93b19628aed4b2d0dcd7279`, checkout previoEC2 `0d8f4cb139ce13fe4f37c88f03ab3e973b363d9f`. Deploy integral y validación técnica PASS acreditados por MSE3.1, sin repetición. Releaseactiva `/home/ubuntu/releases/documental-platform-bbti/integrated-45698872132-1e1377a8-r1`. Cuatro digests linux/amd64 preservados:

- api-gateway:`sha256:55b04235af79c484fe2bc2c6ec9a2a1ecf2d09b373a89b7533c36b9b4ee60e34`
- ms-auth:`sha256:2bf72bdff09ed42508c739cbb0c4f09b9f192500d85c588885c21e72a507f80f`
- ms-documentos:`sha256:e830168139d3a550a871f48f72b7f628d3eccaf6696a26df433530c7368c81ea`
- web-admin:`sha256:bba959ab197ec890d2fed429a4857feff800a1d197ee94232589a362d0a4e75c`

Configuración aplicada por autorizaciónPO:versión1,modoNUEVOS,permanente:true,sin propiedad hasta. DELETE_FROM=`2026-11-25T20:00:00Z`; cutoffNASindependiente=`2026-11-24T22:48:35.970Z`;contextosBBTEC:1 yBBTI:2. DELETEPROD=true,DELETEDEV=false,visoraceptado=true. SoloDocumentos recreado porconfiguración con mismo digest; demáscontenedores preservados,health/ready200 PostgreSQL/NATS UP. No renovación ni fecha artificial. Revocación:deshabilitar flag productivo en últimooverride efectivo,validarCompose yrecrear soloDocumentos mismo digest; editar archivo no cambia el proceso yaejecutado. Preservar evidencia yno rollbackautomático.

### Recuperación institucional504 y aceptaciónPO

Archivo504/documento512/reserva7 UUID8618824d-9781-825a-a45b-6e0a06f7234b,v1,expediente3,BBTEC/cliente1. Ruta `documentos/2026/04/BBTEC/OC_003211__FACTURA_F001-7164_20600211618.pdf`. Única invocación de recuperarPendientesExactosProduccion bajoNUEVOS,sin ampliarEXACTO ni repetirconfirmación. NAS522007bytes/SHA256`d18207ca73ce7c8ff92d2b202d399f1538ac7298b9e40ec46c6781b89789f8b7`. DELETE204yHEAD404,autorización durable ymismaintención/respuesta/ausencia `4c304057-2005-4c98-b231-b2b8481bbbd5`,estadoELIMINADO_ACREDITADO/COMPLETADO,documentoconfirmado yrelaciónpreservada. PO confirmó explícitamentevisualizaciónPASS,descargaPASS ycontenidocorrecto;previewPOproveedorNAS, sin persistir ni reutilizar ticket compartido.

### Testigo nuevo automático505:GuíaTEO1-329

Archivo505/documento513/reserva8 UUID587e84b2-b2e6-8b76-a135-381fe52402a1,v1,BBTEC/cliente1/expediente3,adjunto_guia. Confirmación25/11 21:57:33.768334Z (16:57:33PET),CLAIM21:57:33.805812Z. PO confirmóflujoordinario yvisualización/descargaPASS. No recuperaciónmanual505 porCodex ni nueva confirmación provocada por la verificación. Cadena postcommitexistente:confirmación→NASverificado/lecturavisor→autorizaciónpermanente→DELETEcondicional204→ausencia acreditada yHEAD404. Mismointento `722ddaae-2ebb-40d0-8d33-6f79abfc5250`. If-Match exigido poradaptadorpublicado yETagopaco registrado; sin afirmar captura independiente de paquetes.

RutaR2/NASidéntica `documentos/2026/04/BBTEC/OC_003211__GUIA_TEO1-329_20600211618.pdf`;NASindependiente452079bytes/SHA256`a34797c1ff772c9fdded951528f448bcca24ec9a3ae70546f0b63934b9c1962d`,estadoCOMPLETADO/ELIMINADO_ACREDITADO,documentoconfirmado. DescargaHTTPindependiente desde endpointpúblicoautorizadoHTTP200(application/pdf) coincideexactamente en452079bytes ySHA256 conNAS/RDS. Ticket generado mediante lógica existente permaneció solo enmemoria, sin exposición nipersistencia.

### Conciliación de copias locales y exclusiones

507.pdf local1819732bytes/hash2ef7cd7b5d6e1f0cc05e1fd53bd8ce2eed0270dc550a51103428d945c3b88b93 no corresponde aarchivo507 enRDS;POidentificóelpreview504. Copiaslocales505.pdf y505-original.pdf también sonPDFgeneradosporvisor/navegador(CreatorFirefox,ProducerSkia/PDFm149),conbytes/hashesdistintos. No se declaran idénticas aNAS ni se usan comoprueba deidentidadalmacenada. La igualdadacreditada corresponde aloriginal recibido porHTTPpúblico yNAS, separada dePASS_PO. No fallodeintegridadservidoracreditado.

Reservas1–6/archivos498–503 quedanexcluidos porconfirmaciónanteriora20Z. Filascompletas conservanSHA256idénticos antes/después;ningunaintervención físicaenobjetosexcluidos. OC003211principal503/documento511 sigue enR2;su exclusión no afecta nuevosadjuntoselegibles. Losobjetosanterioresno se adoptanretroactivamente.

HyperBackupCLOSED_PASS_PO;recuperaciónhashPASS;riesgomismovolumenBASIC eintervaloentrebackupsdiarios aceptados. No se atribuyebackup previoacadanuevodocumento. Sinreaperturabackup,OCR/R2/NAS/periodos/migraciones/infraestructura, sinDELETEdirecto,cron,timersni nuevosservicios.

Cierre técnico/funcional físico acreditado; este incremento esexclusivamentedocumental. Commit/pushSOURCE→adendaspropiasEnterprise→sincronizaciónEC2 documental, sinrebuild nirecreate. SHAfinales ypreservaciónruntime se registran enrecibosexternos tras ejecución, evitandoautorreferencia. EntregaMSEActual paraactualizaciónincrementalR3,Bibliotecario,legadosucesoryresolucióndefinitivaG4;noafirmar indexaciónoaprobaciónexternanorecibida.

---

## 2026-11-26 — Importación incremental CSV de expedientes: aceptación G3 PO

ACTION=BBTI_EXPEDIENTES_CSV_INCREMENTAL_IMPORT_R1.
NORMAL/R1, manuales R3 revisión 26/11/2026.
ONE_INTEGRATED_RELEASE.

### Identidad y alcance

SOURCE base:
`b37ed88720115f12b6078cc0fae0dc4119f1f89e`.

Rama focal: `feat/expedientes-csv-import-r1`.

G1=CLOSED_PASS.
G2=CLOSED_PASS_WITH_OBSERVATIONS.
G3_FUNCTIONAL_ACCEPTANCE_PO=PASS.
G3_SOURCE_INTEGRATION=AUTHORIZED.
G4=NOT_AUTHORIZED.

El PO acepta expresamente la funcionalidad acreditada en DEV
y autoriza consolidación, commit, integración y publicación
de SOURCE main conforme al manual R3.

Importación CSV desde Revisión Contable — Expedientes:
vista previa local sin escritura, confirmación explícita,
validación backend y contexto empresarial autenticado.

Se insertan códigos nuevos y se actualiza exclusivamente
la descripción de expedientes activos cuando difiere.
Se preservan IDs, relaciones, registros sin cambios y
expedientes anulados. Ambos contratos ratificados por PO.

Se permiten cargas independientes de archivos iguales o
similares. No existe deduplicación documental por SHA256.
La identidad de solicitud protege la repetición de una misma
operación; SHA256 se utiliza para integridad del contenido
y verificación de identidad de esa solicitud.

### Persistencia y migraciones

0027_expedientes_importaciones_csv.sql:
`cbf488821a0460b51d51f9cc817798bfaf4298c39d35fb5c88191e18a98819b4`.

0028_expedientes_importaciones_modificados.sql:
`54e2b61b5615a9bc5890631f363b0e7a51cf1a15260c91bee6e96a77a22d648b`.

Ambas aplicadas y verificadas mediante runner institucional
en DEV `gestion_documental_g2_prodclone_20261028`.
Manifest de migraciones 16/16 PASS.
Backups previos y privilegios aplicativos DEV acreditados.

Inserciones, modificaciones, auditoría y resultado de negocio
se consolidan transaccionalmente. Unicidad por empresa,
cliente destino y código de expediente.

Migraciones PROD pendientes de autorización específica.
Ejecutar exclusivamente desde Enterprise local mediante
runner institucional, nunca desde EC2.
Verificar privilegios efectivos del usuario aplicativo PROD.
No modificar ni reaplicar migraciones DEV ya acreditadas.
0025 y 0026 permanecen cerradas e inalteradas.

### Almacenamiento CSV

Conservar el CSV original confirmado.
Ruta definitiva:

`documentos/YYYY/MM/EMPRESA/CENTROS_COSTO/CENTROS_COSTO_YYYYMMDD_HHMMSSmmm.csv`

Fecha UTC de confirmación/reserva del CSV, no periodo
contable de los documentos OC/OS/OP.
La ruta persistida se conserva exactamente en NAS.

R2 verificado antes de confirmar negocio; transferencia
NAS postcommit con verificación de tamaño y SHA256.
DELETE R2 condicional al ETag verificado, con intención,
respuesta y ausencia registradas durablemente.
Sin deduplicación por contenido ni reemplazo de archivos.
Sin repetir automáticamente DELETE de resultado incierto.

Si NAS o DELETE falla, no revertir negocio confirmado.
Preservar el origen R2 cuando corresponda y su auditoría.
Sin nuevos workers, cron, timers ni infraestructura.

### Evidencia técnica y funcional DEV

Seis importaciones confirmadas:
704 registros procesados, 534 insertados, 5 modificaciones
y 165 sin cambios; duplicados CSV 0.
539 auditorías de negocio, 36 eventos de almacenamiento.
NAS verificado 6/6, DELETE HTTP204 y ausencia 6/6.
Hash y tamaño registrados coincidentes 6/6.
Lectura SMB independiente acreditada para importación 1.
Grupos duplicados en PostgreSQL: 0.

Pruebas focales reportadas PASS: parser 23/23,
integración final de archivado 213/213,
multipart HTTP 36/36 y actualización 87/87.
No sumar estas ejecuciones como casos únicos.
Build Nest Gateway y Documentos PASS.
Typecheck de aplicación y Web PASS.

Configuración NAS DEV consolidada en .env raíz.
Arranque ordinario SOURCE nativo T2 acreditado,
sin dependencia del checkpoint histórico.
Protecciones DEV y límites 578/410/21 preservados.
.env privado, ignorado por Git y excluido de publicación.

Evidencias:
`/home/loxi1/bbti-evidence/expedientes-csv-import-r1/`,
especialmente step07-final-delta, step08 y step09.

### Observaciones aceptadas para continuidad

Replay real del mismo UUID no ejecutado; existe cobertura
automatizada de replay a nivel de servicio.
Concurrencia, rollback real y expedientes anulados no
ejercitados en runtime real.
Typecheck global de pruebas no focales reportó errores;
no se acredita que todos sean preexistentes.
Datos sintéticos permanecen exclusivamente en DEV.

G2 aceptado por MSE 3.0 con observaciones.
G3 funcional aceptado por PO.
No se requieren nuevas campañas de pruebas por este mandato.

### Continuidad productiva y frontera G4

Se preserva el cierre productivo anterior del 25/11/2026:
GHCR run 45698872132, constructor Enterprise
`1e1377a83fea4811f93b19628aed4b2d0dcd7279`,
Enterprise/EC2 documental final de referencia
`56d3bb882f22e860fb39d11ecf157252b95837b4`.

No reutilizar digests históricos como imágenes del candidato CSV.

Preservar política DELETE contable vigente:
NUEVOS, permanente:true, sin vencimiento,
inicio 2026-11-25T20:00:00Z,
contextos BBTEC:1 y BBTI:2.
Cutoff NAS independiente 2026-11-24T22:48:35.970Z.
DELETE DEV=false en producción.
Visor NAS aceptado y CSP productiva preservados.

Configuración CSV requerida para G4:
`R2_NAS_EXPEDIENTES_CSV_DELETE_ENABLED=true`,
flag independiente, deshabilitado por defecto,
pendiente de autorización productiva.

Incorporar al override NAS de la nueva release,
sin alterar la política contable del último override.
Verificar precedencia Compose y configuración efectiva.

Preservar identidad R2, credencial SMB protegida,
montaje read-only y raíz productiva PLATAFORMA_DOCUMENTAL.

G4 deberá seguir SOURCE -> Enterprise -> GHCR integral 4/4
-> EC2, con migraciones PROD autorizadas y verificadas
antes de habilitar el runtime que las requiere.

No hay autorización G4 en esta entrada.
No promoción Enterprise, build GHCR, SQL PROD,
intervención EC2 ni activación CSV productiva.

Las identidades efectivas del commit SOURCE y su publicación
se acreditarán mediante recibos posteriores, sin
autorreferencias ni SHA futuros inventados.

### Conciliación Git histórica — 26/11/2026

La referencia histórica a
`apps/ms-documentos/scripts/recuperar-nas-554-555.cjs`
como archivo local no rastreado queda superada por la
custodia externa acreditada.

SHA256 del script:
`34eddbcf018428a14f39bcfa162de2a65d4528da35469310006527d974250adf`.

Baseline SOURCE main anterior al requerimiento:
`b37ed88720115f12b6078cc0fae0dc4119f1f89e`,
árbol limpio según informe de custodia.

HISTORICAL_SCRIPT_CUSTODY=PASS.
HISTORICAL_SCRIPT_EXECUTED=NO.

Evidencia:
`/home/loxi1/bbti-evidence/source-baseline-custody-documentary-20261126-r1/REPORT.txt`
y `GIT_DOCUMENTARY_REFERENCES.md`.

Colección R3, revisión 26/11/2026: manual 03 actualizado,
restantes nueve manuales preservados, checksums 10/10 PASS.
No nueva colección R4. Transferencia Bibliotecario pendiente
de acreditación por MSE Actual.

Se preservan todas las referencias históricas.
La custodia no constituye una tarea operativa pendiente
ni autoriza volver a ejecutar el script.


---

## 2026-11-26 — Cierre productivo CSV de centros de costo

ACTION=BBTI_EXPEDIENTES_CSV_INCREMENTAL_IMPORT_R1.

### Precedencia institucional

Esta entrada acredita el despliegue y la aceptación
productiva posteriores a la consolidación G3.

Las referencias anteriores G4=NOT_AUTHORIZED y los estados
productivos pendientes corresponden a antecedentes históricos.

INSTITUTIONAL_AUTHORIZATION=APPROVED.
PO_PRODUCTION_AUTHORIZATION=APPROVED.
MSE30_TECHNICAL_DIRECTION=PROCEED.

G1=CLOSED_PASS.
G2=CLOSED_PASS_WITH_OBSERVATIONS.
G3=CLOSED_PASS.
G4_1=CLOSED_PASS.
G4_2=CLOSED_PASS.
G4_3=CLOSED_PASS.
G4_4=CLOSED_PASS.
G4_5=CLOSED_PASS.
G4_6=IN_PROGRESS.

PRODUCTION_FUNCTIONAL_ACCEPTANCE_PO=PASS.

El cierre documental, la sincronización EC2 y la entrega
institucional se acreditarán mediante recibos posteriores.
No anticipar SHA documentales ni aceptación de MSE Actual.

### Identidades funcionales y promoción

SOURCE baseline anterior:
`b37ed88720115f12b6078cc0fae0dc4119f1f89e`.

SOURCE funcional publicado:
`d5cdbf3fb0a7e9ecf476cde27c94137c3b22a3d8`.

Enterprise parent:
`56d3bb882f22e860fb39d11ecf157252b95837b4`.

Enterprise constructor publicado:
`a9ad9d401c5907ff3576cec9b1905c9a556300f4`.

Promoción de 29 archivos técnicos, 12 modificados y 17
nuevos, con identidad de blobs y modos 29/29.
Dos adendas documentales propias.
Total: 31 rutas. Adaptaciones técnicas: 0.

Historiales SOURCE y Enterprise independientes preservados.

### GHCR integral

GHCR_RUN_ID=45901981158.
GHCR_IMAGES=4/4_PASS.
PLATFORM=linux/amd64.

Workflow:
https://github.com/BBTI-SAC/documental-platform-bbti-prod/actions/runs/45901981158

Referencias ejecutables inmutables:

ms-auth:
`ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-auth@sha256:9b3571c233cf27afd27ddf3564bb9101b41925131d33c61b8cdfa328ea259112`

ms-documentos:
`ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-documentos@sha256:d7d586253efe04dd50381035df012b77f6fefa3c090c8b049d1b8bbe049402a8`

api-gateway:
`ghcr.io/bbti-sac/documental-platform-bbti-prod/api-gateway@sha256:f2524c08e62b4be8b2ed84bd68067affca59184f96f4ad02b47ac0eb68388c65`

web-admin:
`ghcr.io/bbti-sac/documental-platform-bbti-prod/web-admin@sha256:52c77638df0cb5c78cd8e5b79a2e89d75560be8d6cecdf0d7e4fca163f3a2099`

La procedencia se acredita por constructor, run, referencias
publicadas e inspección de manifiestos de plataforma.
No se acreditaron labels OCI de revisión.

Evidencia local GHCR:
`/home/loxi1/bbti-evidence/expedientes-csv-import-r1/g4/ghcr-45901981158/`.

La release 45698872132 queda como antecedente y referencia
de recuperación, no como identidad productiva vigente.

### Migraciones PostgreSQL PROD

Base: gestion_documental.
Runner institucional desde Enterprise local.
No ejecución de migraciones desde SOURCE ni EC2.

0027_expedientes_importaciones_csv.sql:
`cbf488821a0460b51d51f9cc817798bfaf4298c39d35fb5c88191e18a98819b4`.

0028_expedientes_importaciones_modificados.sql:
`54e2b61b5615a9bc5890631f363b0e7a51cf1a15260c91bee6e96a77a22d648b`.

MIGRATION_0027_PROD=PASS.
MIGRATION_0028_PROD=PASS.
MIGRATION_MANIFEST=16/16_PASS.
MIGRATION_LEDGER=16/16_PASS.

Migraciones 0025 y 0026 preservadas, no reejecutadas.

Respaldo previo a 0027 y 0028:
gestion_documental_pre0027_20261126T222244Z.dump.
Tamano: 1217051 bytes.
SHA256:
`fcbd0819a0f34d30150486249da803f8c5208bbb14ca1c720f5cf50299d88c99`.

Cliente PostgreSQL 18.6 mediante imagen Docker.
TOC y lectura completa pg_restore acreditados.
No se ejecutó restauración real de base de datos.
Un respaldo previo al conjunto de ambas migraciones.

Privilegios temporales SELECT sobre tmp_expedientes
y CREATE sobre esquema documentos revocados.
Permisos originales restituidos.

Rol efectivo de aplicación: document_platform.
Permisos requeridos sobre tabla y secuencia acreditados.
El modelo propietario productivo conserva privilegios
adicionales DELETE y TRUNCATE.
PRODUCTION_APP_PRIVILEGES=PASS_WITH_OBSERVATIONS.

Evidencia:
`/home/loxi1/bbti-evidence/expedientes-csv-import-r1/g4/migrations-prod/`.

### Despliegue EC2

Release:
`/home/ubuntu/releases/documental-platform-bbti/integrated-45901981158-a9ad9d40-r1`.

EC2 funcional sincronizado al constructor Enterprise.
Custodia previa de configuración y runtime acreditada.
Cuatro imágenes descargadas por digest linux/amd64.
Cuatro contenedores de aplicación recreados.
Identidades efectivas 4/4 coincidentes.

Readiness ms-auth, ms-documentos y api-gateway HTTP200.
API pública HTTP200 y web pública login HTTP200.

NATS y Traefik preservados sin recreación.
OCR systemd activo.
VPN y conectividad NAS TCP445 acreditadas en preflight.
smbclient 4.23.8 acreditado en nueva imagen ms-documentos.

Delta Compose efectivo: cuatro imágenes y una variable CSV.
No otros cambios efectivos de configuración.

EC2_DEPLOYMENT=PASS.
RUNNING_IMAGE_IDENTITIES=4/4_MATCH.
RUNTIME_READINESS=PASS.

Evidencia EC2:
`/home/ubuntu/bbti-evidence/expedientes-csv-import-r1/g4/ec2/`.

### Políticas de almacenamiento productivas

R2_NAS_ARCHIVE_ENABLED=true.
R2_NAS_AUTO_ENABLED=true.
R2_NAS_VIEWER_ENABLED=true.
R2_NAS_VIEWER_ACCEPTED=true.
R2_NAS_DESTINATION=SYNOLOGY_PROD.
R2_NAS_SMB_ROOT=PLATAFORMA_DOCUMENTAL.

R2_NAS_EXPEDIENTES_CSV_DELETE_ENABLED=true.
R2_NAS_PRODUCTION_DELETE_ENABLED=true.

Política contable preservada exactamente:
decisionId PO-NAS-PROD-NUEVOS-PERMANENTE-20261125-R1.
Modo NUEVOS, permanente:true, sin vencimiento.
Inicio 2026-11-25T20:00:00Z.
Contextos BBTEC:1 y BBTI:2.
Cutoff NAS independiente 2026-11-24T22:48:35.970Z.

El DELETE CSV es independiente de la política contable.
No ampliación retroactiva.
Override histórico delete.disabled.override.yml preservado
byte por byte; su nombre no determina el estado efectivo.

Montaje de credencial NAS read-only preservado.
Sin cambios de secretos, APISPERU ni infraestructura.

### Aceptación productiva PO

Fecha: 26/11/2026.
Importación ID 1, workspace 4, BBTI, cliente destino 2.
Usuario ID 4, perfil compras.

Solicitud:
`6f7fd2a6-2f95-4adc-b952-e9fe743b1a68`.

Request:
`ed234182-4b66-4999-a0c7-2d81df8fa1cc`.

CSV original: bbti_smoke_nada.csv.
Total 4, insertados 0, modificados 1, existentes 3,
duplicados CSV 0.

Importación confirmada, storage provider NAS,
NAS verificado, R2 eliminado, último error NULL.

Expedientes 010101, 030101, 030104 y 040101:
descripciones persistidas coincidentes con CSV.

Inventario productivo antes/después:
BBTEC 7, BBTI 661, total 668.

PRODUCTION_FUNCTIONAL_ACCEPTANCE_PO=PASS.

### Auditoría de negocio productiva

Tabla documentos.expediente_auditoria.
Auditoría ID 22, expediente ID 119.
Acción expediente.actualizado.
Código 030104 preservado.
Descripción anterior: UNACEM LIMA CHANCADORA.
Descripción nueva: UNACEM TARMA (SERVICIOS).
Estado abierto preservado.
Metadata mantenimiento_contable preservada.

Origen EXPEDIENTES_IMPORTACION.
Importación y solicitud coincidentes.
Actor, contexto empresarial y request coincidentes.
Fecha 2026-11-26T17:49:40.895245-05:00.

Una modificación y una auditoría acreditadas.
CSV_BUSINESS_AUDIT_DETAIL=PASS.

### Integridad NAS y eliminación R2

Storage key definitiva:
`documentos/2026/11/BBTI/CENTROS_COSTO/CENTROS_COSTO_20261126_224940415.csv`.

Ruta física NAS:
`/volume1/GESTION-DOCUMENTARIA/PLATAFORMA_DOCUMENTAL/documentos/2026/11/BBTI/CENTROS_COSTO/CENTROS_COSTO_20261126_224940415.csv`.

Bucket R2: data-prod.
Identidad original local, R2 y NAS: 131 bytes.

SHA256 coincidente:
`b2000ce99e57c313faef650f5dd5b24a697f3921b913ef96d813eaa8269cea53`.

Secuencia durable, hora Perú 26/11/2026:

- R2_VERIFICADO: 17:49:40.890.
- CONFIRMACION: 17:49:40.904.
- NAS_VERIFICADO: 17:49:55.294.
- DELETE_INTENT: 17:49:55.415.
- DELETE_RESPUESTA: 17:49:55.568, HTTP204.
- DELETE_AUSENCIA: 17:49:55.615.

Intento DELETE:
`6ec642ea-24dc-4a2a-a155-26cbdadfffd5`.

ETag original e intento DELETE coincidentes.
Autorización durable por flag CSV productivo independiente.
No afirmar captura independiente de tráfico HTTP.

PO confirmó existencia del CSV en NAS y ausencia en R2.
Integridad acreditada por verificación de aplicación y
conciliación con CSV original; no segunda lectura SMB
independiente durante esta aceptación productiva.

CSV_NAS_INTEGRITY=PASS.
CSV_R2_DELETE_AUDIT=PASS.
CSV_STORAGE_AUDIT_EVENTS=6/6.
CSV_BUSINESS_AUDIT_DETAIL=PASS.

### Observaciones y límites de evidencia

Se conservan las observaciones DEV aceptadas en G2:
replay real del mismo UUID no ejecutado; cobertura
automatizada disponible. Concurrencia, rollback real
y anulados no ejercitados en runtime real.
Errores de typecheck global no focal sin acreditar
que todos fueran preexistentes.

La aceptación productiva ejercitó modificación y registros
existentes, no nuevas inserciones. Inserciones acreditadas
previamente en DEV. No nueva campaña productiva.

DATABASE_PASSWORD presentó discrepancia entre Compose
efectivo y Docker inspect. Compose anterior y nuevo
coincidentes, DATABASE_URL exacta y contraseña efectiva
coincidente con DATABASE_URL. Readiness PASS.
Causa específica no determinada; observación no bloqueante.
No modificación de credenciales ni nueva recreación.

Identificador de respuesta del proveedor R2 NULL.
Intento interno, HTTP204 y ausencia acreditados.

Respaldo previo validado por lectura, sin restore real.
No se ejecutó rollback destructivo.

### Conciliación histórica y continuidad

Custodia externa de recuperar-nas-554-555.cjs preservada.
SHA256:
`34eddbcf018428a14f39bcfa162de2a65d4528da35469310006527d974250adf`.

HISTORICAL_SCRIPT_CUSTODY=PASS.
HISTORICAL_SCRIPT_EXECUTED=NO.
Script ausente de ambos repositorios en preflight final.
No recrearlo ni ejecutarlo.

La revisión R3 de custodia del 26/11/2026 permanece como
antecedente acreditado. Actualización incremental posterior
y entrega Bibliotecario corresponden a MSE Actual.

Cierre exclusivamente documental SOURCE -> Enterprise ->
sincronización EC2. Sin rebuild GHCR ni recreate.
Identidades documentales finales mediante recibos externos.

CODEX_REQUIRED=NO.
NEW_GATE=NO.
NEW_LAB=NO.
NEW_R4=NO.
ONE_INTEGRATED_RELEASE=PRESERVED.

G4 funcional productivo aceptado.
Cierre documental y entrega institucional en curso.


---

## 2026-11-27 — Navegación de duplicados Compras y recuperación TEMP: consolidación SOURCE G3

ACTION=BBTI_COMPRAS_DUPLICATE_NAVIGATION_UX_R1.

MODE=NORMAL.
GOVERNANCE=R1.
ONE_INTEGRATED_RELEASE preservado.

### Identidad y alcance autorizado

SOURCE baseline:
`3437e945a187c7a8dab98a2f549093b0a70a4448`.

Rama funcional:
`fix/compras-duplicate-navigation-ux-r1`.

Árbol técnico congelado G2:
`f43e648c691691fcec3f8cd097cfe447d0c14ba4`.

Incremento técnico: 14 archivos modificados y 5 nuevos,
total 19. Dos adendas documentales SOURCE autorizadas.

G1=CLOSED_PASS.
G2=CLOSED_PASS.
PO_FUNCTIONAL_ACCEPTANCE=PASS.
PO_VISUAL_ACCEPTANCE=PASS.

Alcance funcional congelado.

### Contrato funcional

- Detección de duplicados documentales por hash.
- Resolución exacta del principal vinculado a la factura.
- Visualización PDF mediante modal.
- Navegación hacia la OC/OS realmente vinculada.
- Recuperación de facturas pendientes en su contexto original.
- Reutilización idempotente de TEMP equivalentes entre pestañas.
- Persistencia de aliases sin alterar identidad OCR ni vencimiento.
- Aislamiento contextual entre órdenes de compra.
- Recuperación OCR exacta para edición de documentos confirmados.
- Corrección de metadata sin renombrar ni trasladar archivos existentes.
- Ajustes UX focales de Compras y Almacén.

Continuar registro dirige al contexto documental original;
la recuperación utiliza el mecanismo existente de pendientes.

Modal de validación con Cancelar y Guardar y confirmar,
según aceptación PO.

No nuevas migraciones SQL ni cambios de infraestructura.

### Evidencia técnica y funcional DEV

Regresión backend: 355/355 PASS, 21 suites.
Pruebas focales frontend: PASS.
TypeScript: PASS.
Build ms-documentos: PASS.
Build formal web-admin: PASS.
Páginas estáticas: 22/22 PASS.
Git diff check: PASS.
Limpieza de .next: PASS.

Reutilización TEMP en misma pestaña y entre pestañas: PASS.
Concurrencia funcional DEV: PASS.
Persistencia de aliases PostgreSQL: PASS.

Testigo de confirmación DEV:
TEMP 435, documento 596, archivo 602, OCR 570.
Expediente 4, BBTEC, documento base 551, OC002952.
Factura FF62-0001881.
Grupo factura V2 169, principal operativo V2 178.

Confirmación documental y conservación del alias: PASS.
Visor NAS y archivado: PASS funcional PO.
Navegación de duplicados confirmados: PASS PO.

### Observaciones y límites de evidencia

Replay del alias posterior a confirmación validado offline,
no ejecutado en runtime DEV.

Concurrencia funcional acreditada; no observación directa
del solapamiento interno de bloqueos PostgreSQL.

Existencia NAS y ausencia R2 confirmadas por PO.
No comprobación SHA256 física independiente del archivo NAS
durante esta prueba focal.

No existe opción UX independiente de guardado de borrador
en el modal aceptado por PO.

El primer build web-admin falló por URLs locales en modo
production. Segundo build PASS con URLs canónicas,
sin modificar código ni desactivar protecciones.

No ampliar el alcance funcional ni repetir campañas acreditadas.

### Checkpoint definitivo y trazabilidad

Expediente externo:
`/home/loxi1/bbti-evidence/compras-duplicate-navigation-ux-r1/g2/`.

Checkpoint:
`final-increment/`.

Snapshot técnico: 19/19.
Checksums internos: 21/21.
Reconstrucción exacta del árbol técnico: PASS.

SHA256 inventory.json:
`e7330ecb264d12cf360182af5f44bd898e58d0ff8533b75d15daba5362f1ae42`.

SHA256 incremento-final.patch:
`b21d6d69620675651a009a269fc9e32c40b6ee42eb1122330252427fc255f0ba`.

SHA256 SHA256SUMS:
`ac0352bc6b00b6ff26724404a9c1fe33242c68d4992e1a1a4f8f373ba674fb88`.

SHA256 reporte final G2:
`f5895bd16b115ac666582de4f3642d4984791c58fcbbdae188071f79e7c9f688`.

### Autorización institucional y frontera G4

Mandato MSE Actual del 27/11/2026.
INSTITUTIONAL_AUTHORIZATION=APPROVED.
PO_SOURCE_INTEGRATION_AUTHORIZATION=APPROVED.
PO_SOURCE_PUBLICATION_AUTHORIZATION=APPROVED.

Commit focal, integración fast-forward y publicación
SOURCE main autorizados.

Las identidades efectivas del commit, árbol final y publicación
se acreditarán mediante recibo Git externo de G3.

El release productivo precedente permanece vigente.
Esta adenda no acredita una nueva promoción ni despliegue.

ENTERPRISE_PROMOTION=NO.
GHCR_BUILD=NO.
EC2_INTERVENTION=NO.
NEW_MIGRATIONS=NO.
R3_UPDATE=NO.
G4=NOT_STARTED.

No cambios en RDS, R2, NAS ni configuración productiva.
No nueva campaña de validación ni intervención Codex.

Continuidad: recibo G3 a MSE 3.0 para aceptación técnica
y posterior solicitud institucional G4.


## Cierre productivo Compras duplicate navigation UX R1 — 2026-11-30

ACTION=BBTI_COMPRAS_DUPLICATE_NAVIGATION_UX_R1.

MODE=NORMAL.
GOVERNANCE=R1.
MAX_GATES=4.
NO_NEW_GATES=YES.
ONE_INTEGRATED_RELEASE=PRESERVED.

Esta adenda acredita el estado posterior al despliegue
y prevalece sobre los estados pendientes de las adendas
anteriores correspondientes a este requerimiento.

Se preserva íntegramente la historia institucional previa.

### Identidades funcionales y promoción

SOURCE funcional publicado:
`4812d81bb004a7c8754bb054dd1209844a0a5ab0`.

Árbol final SOURCE:
`582815db2d1330057c1a259e6e89658b6636cd48`.

Enterprise constructor:
`3ebdbe2610d7d7d02c0eadf2c77aedcc0c7c5b31`.

Árbol final Enterprise:
`22e3e1389087e8d4c660e1ecd9a2e085c6c25942`.

Equivalencia técnica SOURCE/Enterprise: 19/19 PASS.

GHCR run: 46063953642.
Resultado: SUCCESS.
Componentes integrados: 4/4.
Arquitectura: linux/amd64.

Workflow:
https://github.com/BBTI-SAC/documental-platform-bbti-prod/actions/runs/46063953642

Ejecución manual desde GitHub Actions, rama main,
components=all, constructor Enterprise acreditado.

La ejecución mediante gh CLI encontró HTTP 404.
La ejecución manual institucional completó el workflow.
No se acredita una causa definitiva del HTTP 404.

### Imágenes productivas acreditadas

Namespace:
`ghcr.io/bbti-sac/documental-platform-bbti-prod`.

api-gateway:
- Index: sha256:01128ff99d6c662bc3543b66f4fab71f32d6fb47a8cbbc3c39057e699d583477
- linux/amd64: sha256:af61640677df29072b27107057e9b91f73fb95d4e262b58d0d00a8d03d4dde15

ms-auth:
- Index: sha256:5f096f9d3fe779437612102e0e7226db8abd49c7e825b4abfceb4e1403f4c7a5
- linux/amd64: sha256:8ae76826d65adeba3460b68bac79fd927443c7771873a12d9d6bd983bd8e4e33

ms-documentos:
- Index: sha256:ec746760c9b9da041fc09dec34fe934d51e1db322df681a9491282ec638f1dfc
- linux/amd64: sha256:4dac923cd28674bf72cde819d9e6e100d5e7ab9a0a38901e58f6e4b67c8d2671

web-admin:
- Index: sha256:af6606093a830c69276b821f9921adf4118dd063c43ca6cd8a58bf1d6a0db079
- linux/amd64: sha256:36be5b7faad813768f0f59134cb368451af9621a54b8b8ec46c0874928392686

### Despliegue EC2

Release:
`/home/ubuntu/releases/documental-platform-bbti/integrated-46063953642-3ebdbe26-r1`.

Release precedente:
`/home/ubuntu/releases/documental-platform-bbti/integrated-45901981158-a9ad9d40-r1`.

G4.1=PASS.
G4.2=PASS.
G4.3=PASS.
G4.4=PASS.

Preparación y recreación integrada: PASS.
Identidades objetivo: 4/4.
Health checks API: PASS.
Web: HTTP 200.
Configuración efectiva preservada: PASS.
Traefik y NATS no recreados.
OCR, APISPERU y VPN NAS preservados.
Sin nuevas migraciones.

Raíz NAS productiva:
`PLATAFORMA_DOCUMENTAL`.

Ruta:
`/volume1/GESTION-DOCUMENTARIA/PLATAFORMA_DOCUMENTAL`.

Política permanente DELETE contable preservada.
Política DELETE CSV independiente preservada.
No se deduce la configuración efectiva a partir
del nombre histórico de un archivo override.

### Aceptación funcional productiva

Fecha de aceptación PO: 2026-11-30.
PO_ACCEPTANCE=APPROVED_WITH_OBSERVATIONS.

| Prueba | Resultado |
| --- | --- |
| A. Duplicidad por hash en misma OC | CLOSED_PASS |
| B. Navegación hacia OC realmente vinculada | CLOSED_PASS |
| C. Recuperación TEMP existente | PASS_WITH_OBSERVATIONS |
| D. Duplicidad por identidad documental | FAIL_PARTIAL_DEFERRED_BY_PO |
| E. Edición OC confirmada | CLOSED_PASS_PO_ACCEPTED |
| F. Edición factura confirmada | CLOSED_PASS_PO_ACCEPTED |
| G. Conservación de referencias documentales | CLOSED_PASS |
| H. Visor NAS productivo | CLOSED_PASS |

#### Testigos A y B

BBTI, expediente 121, OC 008979.
Documento principal 492.
Factura F004-004194, documento 493, archivo 485.

Detección por hash exacto y navegación al principal
realmente vinculado: PASS.

SHA256 archivo 485:
`3111ce35182638221c98032ee02ca6baabd94bf7c565f0d1c0a47b3244cd875a`.

Tamaño acreditado: 124928 bytes.

Prevalidación A:
`d5db4026-c88b-4fb5-8429-22e2f6563524`.

Prevalidación B:
`09f73c5b-b15e-466e-9d8b-6aa59f98339c`.

Respuesta de prevalidación: persistido=false.
No se acredita mediante esta respuesta una auditoría
global independiente de ausencia de nuevas operaciones.

#### Testigos C y D

TEMP 351 recuperado en su contexto original.
OCR persistido recuperado sin nueva carga acreditada.
Factura F004-004194 con hash binario distinto del original.

SHA256 TEMP 351:
`65c683ee0c452538824378576bb1de2133841e68778b2a800fde4f5770ef873b`.

Tamaño: 138697 bytes.

La confirmación encontró duplicidad por identidad documental.
No se generó un segundo documento definitivo confirmado.

Request de confirmación:
`09b9f8b1-9554-4116-94e4-56778d028a61`.

Resultado HTTP 500.
Error de dominio identificado:
DOCUMENTO_DUPLICADO_EN_EXPEDIENTE.

Se observó reserva y copia definitiva R2 anteriores
al rechazo transaccional de la identidad documental.

Reserva archivado: 10.
UUID: 67295433-d79e-8b42-afef-c58e80e384d3.

TEMP key:
`documentos/tmp/4/351`.

Destino reservado:
`documentos/2026/11/BBTI/OC_008979__FACTURA_F004-004194_20614327201.pdf`.

Al 30/11/2026 se acreditó TEMP vencido, todavía almacenado,
sin documento ni archivo definitivo asociados.
La reserva permanece sin confirmación.
HEAD acreditó presencia del TEMP y de la copia reservada.

No se ejecutó DELETE, reparación SQL ni nuevo intento.
El PO autorizó diferir su tratamiento.

No se concluye que el sistema carezca globalmente
de mecanismos de limpieza o recuperación.

#### Testigos E, F y G

OC:
- Documento 492.
- Archivo 484.
- OCR 480.
- TEMP original 329.
- Clave BBTI|OC|008979.
- Fecha 2026-11-04.
- Cotización MGO-160799.
- Request 38f6c0a9-4455-4de4-a32d-eb5eb5b93f61.

Factura:
- Documento 493.
- Archivo 485.
- OCR 481.
- TEMP original 330.
- Clave BBTI|FACTURA|20614327201|F004|004194.
- Fecha 2026-11-10.
- Documento base 492.
- Request a286887b-b5a2-4a03-bd83-3a509d356ce5.

Ambos endpoints de edición respondieron success=true.
PostgreSQL acreditó las fechas de actualización
correspondientes a ambas operaciones.

Se conservaron documentos, claves, archivos, versiones,
periodos, cargas originales y referencias R2.

Ambos archivos permanecen en versión 1 actual.

SHA256 registrado archivo 484:
`1fc2f2755fb1e04599d110a4d5bc73327612ff73123010efae006788dd347295`.

SHA256 registrado archivo 485:
`3111ce35182638221c98032ee02ca6baabd94bf7c565f0d1c0a47b3244cd875a`.

El PO aceptó guardar los valores existentes.
No se introdujeron modificaciones artificiales.
La cotización es opcional y no integra la clave documental.

Cambio efectivo de fecha de emisión en producción:
NOT_EXECUTED.

No se acredita una nueva comprobación física GET/SHA256
posterior a las operaciones de edición.

#### Testigo H

Empresa BBTEC, OC 003211.

OC:
- Documento 511.
- Archivo 503.
- Archivado 6.
- NAS VERIFICADO.
- R2 NO_COMPROBADO.
- Trabajo REINTENTABLE.
- Request 50673d94-63ae-4868-8c3a-f08836629abd.

Factura F001-7164:
- Documento 512.
- Archivo 504.
- Archivado 7.
- NAS VERIFICADO.
- R2 ELIMINADO_ACREDITADO.
- Trabajo COMPLETADO.
- Request 62bc410d-69a4-44bc-941b-b760120db5bd.

Ambos endpoints resolvieron storageProvider=nas.
Ambos PDF se visualizaron correctamente según PO.

La factura 504 acredita continuidad del visor NAS
después del DELETE R2 registrado institucionalmente.

Para la OC 503, el PO observó ausencia del objeto
desde Cloudflare R2. No equivale a acreditación
institucional del DELETE ni sustituye HEAD exacto.

No se realizó una nueva comprobación SHA256 física
independiente del NAS durante esta prueba focal.

### Observaciones de continuidad

OBS-01: falta de prevalidación por identidad documental
posterior al OCR en el flujo TEMP examinado.

OBS-02: RUC reconocido por OCR no reflejado en el
formulario recuperado. Mantener validación humana.
No ampliar ingeniería OCR sin autorización.

OBS-03: error de duplicidad documental expuesto como HTTP 500.

OBS-04: reserva y copia R2 anteriores al rechazo
determinista por duplicidad documental.
Preservar recuperación transitoria y concurrencia
en cualquier solución futura.

OBS-05: reconciliación pendiente TEMP 351 y reserva 10.

OBS-01 a OBS-05: DEFERRED_BY_PO.

OBS-06: ausencia visual R2 de archivo 503 frente a
estado NO_COMPROBADO/REINTENTABLE.
PENDING_SEPARATE_EVALUATION.
No se declara resuelta ni automáticamente diferida.

Reconciliación histórica carga_segura R2/NAS:
DEFERRED_BY_PO, fuera del cierre funcional actual.

No intervenir registros históricos ni cambiar estados
para obtener un PASS artificial.

### Evidencias externas

Expediente:
`/home/loxi1/bbti-evidence/compras-duplicate-navigation-ux-r1/`.

G2 reporte final SHA256:
`f5895bd16b115ac666582de4f3642d4984791c58fcbbdae188071f79e7c9f688`.

G3 reporte 02 SHA256:
`94f7d0b0ae23962c95117b93d3d8227ca12d24b9b2f450cd505fa11eea1b7bfc`.

G4 reporte 01 SHA256:
`2cbccf6449d51f2bb9b22395d8c892d67187863056c42651949597fce1fba628`.

G4 reporte 03 SHA256:
`c4336e99c84956eab38f46706597791924e50d72ea6147a050e2530c026aecd8`.

GHCR digests JSON SHA256:
`9a71ac6cd0f4b5f8db20eaecd532131a0f2487ca8e352b26d0d0a80973970234`.

G4 reporte 04 SHA256:
`0605b80c2e6869d56fdf5ae8a09b4d036c696c912f6d075b886cb30be7eb4b60`.

G4 reporte 05 SHA256:
`848658677434175a6cddef2084fdc37475a24a8df718c6d4d6411d3be87cd3f0`.

Runtime identities after SHA256:
`8b8c15616df5a6ac57bb3b919b3bcb7b5784cddeca8686796d951928cd395daa`.

### Dictamen y frontera documental

G1=CLOSED_PASS.
G2=CLOSED_PASS.
G3=CLOSED_PASS.
G4.4=CLOSED_PASS.
G4.5=CLOSED_PASS_WITH_OBSERVATIONS.

PRODUCTION_RELEASE=OPERATIONAL.
PO_ACCEPTANCE=APPROVED_WITH_OBSERVATIONS.
ROLLBACK_REQUIRED=NO.

G4.6=IN_PROGRESS.

El PO autorizó el cierre documental el 30/11/2026.

Esta adenda no acredita por sí misma su publicación,
la promoción documental Enterprise ni la sincronización EC2.

Las identidades documentales posteriores se acreditarán
mediante recibos Git externos.

DOCUMENTATION_ONLY=YES.
GHCR_REBUILD=NO.
CONTAINER_RECREATION=NO.
NEW_MIGRATIONS=NO.
DATABASE_WRITE=NO.
STORAGE_WRITE=NO.
NEW_LAB=NO.
CODEX_REQUIRED=NO.
NEW_GATE=NO.
NEW_R4=NO.

Continuidad institucional:
SOURCE documental -> Enterprise documental -> EC2.

Cierre final mediante recibo G4.6, informe MSE 3.0,
MSE Actual y actualización incremental Bibliotecario R3.

---

## 2026-12-01 — Consolidacion integral post-MVP SOURCE G3

ACTION=BBTI_POST_MVP_INTEGRAL_G3_EXECUTION_R1

Autoridad:
BBTI_POST_MVP_INTEGRAL_G2_FINAL_ACCEPTANCE_R1.

Mandato MSE Actual / MSE 3.0 y ratificacion expresa PO
del 01/12/2026.

MODE=NORMAL.
GOVERNANCE=R1.
MAX_GATES=4.
ONE_INTEGRATED_RELEASE=YES.

### Identidades SOURCE

Repositorio canonico:
`/home/loxi1/projects/apps/documental-platform`.

Rama focal:
`feat/post-mvp-schema-cleanup-r1`.

Baseline:
`16d5737a7049dd6de25fb3f2df439134bf942022`.

Commit estructural:
`858978450e8343608a9da4c10ac76bda39d5ba92`.

Commit funcional:
`79ee156a1ceaac102c9a5f32a4160aaf317f8f84`.

Arbol funcional:
`13dd0834d6f8065d30848730e39eaff786d226f2`.

Incremento tecnico:
28 archivos, 1313 inserciones y 27 eliminaciones.

Composicion:
2 archivos estructurales y 26 funcionales/de pruebas.

Checkpoint SOURCE 28/28 byte-identical.
Checkpoint staged funcional 26/26 byte-identical.
Custodia G2 reportada: 47/47 hashes.

Los commits diferenciados constituyen un unico
incremento integrado, no releases independientes.

### Incremento estructural SQL0029

Migracion:
`0029_retiro_tablas_documentales_historicas.sql`.

SHA256:
`be0134dedae1d07e88a31484f29c6001eeb351d271ef033383da105e05408bc5`.

Retirada de nueve tablas historicas del esquema documentos:

- cierres_contables
- documentos_origenes
- documentos_guia_remision
- documentos_nota_ingreso
- documentos_oc
- documentos_os
- documentos_otro
- documentos_pago_detraccion
- documentos_pago_transferencia

Preservacion de 29 tablas documentales protegidas.

Se preservan las cuatro tablas legacy activas:
asientos_documentales, asientos_documentos,
grupos_documentales y grupo_documentos.

API Grupos preservada.
Exclusividad documental financiera preservada.
Contratos y familias de bloqueo financiero preservados.

SQL0029 incorpora precondiciones estrictas,
bloqueos deterministas, comprobaciones de dependencias
y retiro mediante DROP RESTRICT.

No se modifican migraciones historicas ni baseline.

Manifest institucional pnpm: 17/17 PASS.
Dieciseis entradas anteriores: BYTE_IDENTICAL.
Runner institucional: UNCHANGED.

SQL0029=CLOSED_PASS.
SQL0029_REOPEN=NO.

### Validacion estructural acreditada

Matriz PostgreSQL 18 y 16 satisfactoria.

Cobertura de precondiciones negativas, dependencias,
concurrencia, rollback, recuperacion e idempotencia.

Regresiones offline: 116/116 PASS.

Se preservan las cinco observaciones estructurales
aceptadas en el expediente SQL0029:

- Diferencia de tablas auth en instalacion fresh.
- Diferencia de secuencia de ejecucion fresh PG18/PG16.
- Maestros como prerrequisitos del instalador.
- Recuperacion aislada no equivalente a restore PROD.
- Pruebas offline no equivalentes a aceptacion PO.

No se repite la matriz cerrada.

### Estado migraciones DEV

Destino acreditado:
172.29.0.2:5432.
Base: gestion_documental_g2_prodclone_20261028.

Ejecucion institucional DEV del 30/11/2026:
SQL0029 aplicada mediante runner pnpm.

Retiro exacto de tablas: PASS.
Identidades protegidas: PASS.
Ledger 17/17: PASS.
Idempotencia: PASS.

Durante G3 se verifico nuevamente el manifest
mediante pnpm, con resultado 17/17 PASS.

La consulta G3 de status con el rol ordinario
bbti_lab3005_app devolvio permission denied
sobre schema_migrations.

No se modificaron permisos ni configuracion.
No se repitio la migracion.

Se recupero el recibo institucional original
runner-status-after.txt, con las 17 migraciones
en estado applied.

Este recibo acredita el estado historico DEV;
no constituye una nueva consulta autenticada
satisfactoria del ledger durante G3.

### Incremento funcional integrado

Coherencia comercial OC/OS V1/V2:

- Correccion atomica de identidad comercial.
- Validacion de proveedor y relaciones existentes.
- Preservacion de contexto y permisos.
- Proteccion de concurrencia con asociacion Factura.
- Auditoria coherente dentro de la transaccion.
- Correccion de serializacion JSONB.
- Conservacion del error de dominio recuperable.

Regularizadores Factura y Recibo por Honorarios OP:

- Validacion fiscal coherente con nomenclatura.
- Expediente canonico independiente de reserva NAS.
- Preservacion de NULL legitimo.
- Recuperacion TEMP sin duplicar carga.
- Conservacion de relaciones y obligaciones financieras.

Archivado documental:

- Nomenclatura definitiva institucional.
- Periodo canonico del documento correspondiente.
- Preservacion de ruta y nombre R2 hacia NAS.
- Verificacion de identidad, tamano y SHA256.
- DELETE R2 condicionado a acreditacion NAS.
- Comprobacion posterior HEAD.

Visor compartido:

- Correccion focal CORS para imagenes NAS.
- Conservacion de visor PDF y rutas R2.
- Conservacion de capacidad firmada y autorizacion.
- Sin nuevo visor ni cambios globales de seguridad.

Gateway incorpora exclusivamente una prueba focal.
Auth no presenta cambios.
No se modifican dependencias ni configuracion runtime.

### Validacion funcional PO

Fecha: 01/12/2026.

COMPRAS=PASS_PO.
ALMACEN=PASS_PO.
FINANZAS=PASS_PO.
CONTABILIDAD=PASS_PO.

TEMP440 recuperado y aceptado por PO.
Regularizacion RH OP aceptada.
Visor PNG NAS aceptado.
Contabilidad validada incluyendo visualizacion.

La aceptacion global no sustituye la cobertura
fisica individual de cada variante documental.

### Validacion tecnica y fisica

PostgreSQL real OC/OS: 10/10 PASS.
Regresiones JSONB: 29/29 PASS.
Auditoria: 16/16 PASS.
Campanas OP: 41/41 y 36/36 PASS.

No sumar resultados superpuestos como casos unicos.

Catalogo OP: 23/24 conceptos acreditados fisicamente,
incluyendo PLAME mediante evidencia separada.

36 archivos fisicos unicos acreditados mediante
lectura SMB independiente, tamano, SHA256,
visor HTTP200 y HEAD404 posterior.

Los 36 archivos no representan 36 conceptos.

Se preserva el resultado original de la campana
de catalogo: FAIL, 22 PASS, 1 FAIL y 5 SKIPPED.

Regresiones focales Web y visor compartido: PASS.
Typechecks: PASS.
Diff-check: PASS.

### Compilaciones finales

MS_DOCUMENTOS_FINAL_BUILD=PASS.
MS_DOCUMENTOS_PORT_3002=LISTEN.

WEB_FINAL_BUILD=PASS.
WEB_TYPESCRIPT=PASS.
WEB_STATIC_PAGES=22/22.
NEXT_CACHE_CLEANUP=PASS.

WEB_DEV_RESTORED=PASS.
WEB_PORT=3005.
WEB_HTTP=200.
WEB_COMPRAS_NAVIGATION_HTTP=200.

Auth y Gateway no requieren build DEV adicional
por ausencia de cambios funcionales runtime.

La futura publicacion GHCR sera integral 4/4.

### Observaciones y disposicion definitiva PO

Observaciones propias de este incremento.
No sustituyen observaciones de releases anteriores.

OBS01 — RENDICION:
NOT_ACCREDITED.
Sin beneficiario institucional elegible configurado.
DEFERRED_BY_PO.

OBS02 — Alias y versiones OP:
Cobertura fisica individual incompleta para alias
de transferencia/detraccion y versiones OP.
DEFERRED_BY_PO.

OBS03 — NULL legitimo:
Cobertura offline acreditada.
Sin testigo fisico elegible acreditado.
ACCEPTED_WITH_LIMITATIONS.

OBS04 — Custodia:
Preservar testigos y residuos controlados.
Conservar antecedente de limpieza automatica
de testigos propios de suite PostgreSQL.
ACCEPTED.
No repetir limpieza automatica.

OBS05 — Instrumentacion:
Preservar intentos fallidos Jest VM modules
y DI de auditoria.
ACCEPTED.

Ratificacion expresa PO: 01/12/2026.

ORIGINAL_TEST_RESULTS=PRESERVED.
No convertir FAIL o NOT_ACCREDITED en PASS.

### Evidencias externas

SQL0029:
`/home/loxi1/bbti-evidence/post-mvp-schema-cleanup-r1/g2/2026-11-30/`.

Ejecucion DEV:
`/home/loxi1/bbti-evidence/post-mvp-schema-cleanup-r1/g2/2026-11-30/dev-execution-0029-20261130T231320Z/`.

Coherencia comercial:
`/home/loxi1/bbti-evidence/oc-os-provider-edit-ancestral-reconciliation-r1/2026-12-01/operational-autonomy-r1/`.

Validacion integral:
`/home/loxi1/bbti-evidence/op-subtypes-r1/2026-12-01/`.

Conciliacion final:
`/home/loxi1/bbti-evidence/op-subtypes-r1/2026-12-01/integral-g2-final-reconciliation-r1/REPORT.md`.

Visor PNG/CORS:
`/home/loxi1/bbti-evidence/op-subtypes-r1/2026-12-01/preview-png-cors-r1/REPORT.md`.

Preservar expedientes, hashes, resultados originales,
testigos, residuos e intentos fallidos.

No incorporar evidencias externas al arbol Git.

### Continuidad y recuperacion G4

Promocion exclusivamente desde SOURCE main integrado
y publicado hacia Enterprise main.

GHCR futuro: publicacion integral 4/4 linux/amd64.

SQL0029 PROD pendiente de autorizacion G4.
Ejecutar exclusivamente desde Enterprise local:
`/home/loxi1/projects/apps/documental-platform-bbti-prod`.

Usar runner institucional pnpm.
Nunca ejecutar migracion desde EC2 ni SQL manual.

Acreditar previamente destino productivo, ledger,
precondiciones, respaldo y recuperacion aplicables.

No asumir que rollback de imagenes revierte SQL0029.
La recuperacion estructural requiere estrategia
especifica acreditada antes de ejecutar en PROD.

No intervenir registros historicos ni efectuar
reconciliacion masiva R2/NAS.

### Dictamen y frontera institucional

G1=CLOSED_PASS_WITH_CONDITIONS.
G2=CLOSED_PASS_WITH_OBSERVATIONS.
G2_FINAL_BUILDS=CLOSED_PASS.
G2_RUNTIME_RESTORE=CLOSED_PASS_REPORTED.

G3_EXECUTION=AUTHORIZED.
G3_PUBLICATION=AUTHORIZED.
G3_STRUCTURAL_COMMIT=PASS.
G3_FUNCTIONAL_COMMIT=PASS.

La identidad documental final, integracion main,
publicacion y equivalencia remota se acreditaran
mediante el recibo Git externo de cierre G3.

Esta adenda no acredita anticipadamente
la publicacion SOURCE ni el cierre G3.

G4_AUTHORIZED=NO.
ENTERPRISE_PROMOTION=NOT_EXECUTED.
GHCR_PUBLICATION=NOT_EXECUTED.
PRODUCTION_MIGRATION=NOT_EXECUTED.
EC2_DEPLOY=NOT_EXECUTED.

El release productivo anterior permanece operativo
segun su ultimo cierre institucional acreditado.

NEW_GATE=NO.
NEW_LAB=NO.
NEW_WORKTREE=NO.
NEW_R4=NO.
ONE_INTEGRATED_RELEASE=PRESERVED.

Bibliotecario R3: actualizacion posterior al cierre
institucional correspondiente.


## 2026-12-02 — Cierre operativo post-MVP integral (G4.8 documental)

Prevalece para este incremento; historia preservada. SOURCE funcional `79ee156a1ceaac102c9a5f32a4160aaf317f8f84`; G3 documental `153918d1fff308ca36553e4a2321afa9bd57b904`. Enterprise constructor `d0438e4b98a8903bac7021b78c8fcb0ee79fd5fb`. G1–G3 cerrados institucionalmente; G4.5 migraciónPASS, G4.6 técnicoPASS y G4.7 aceptación01/12 PASS_PO en cuatro áreas. Dictamen final reservado a MSE Actual/MSE3.0; recibo Bibliotecario nuevo PENDING.

GHCR46743743160: attempt1/job142987633466 y attempt2/job143007690881, mismo constructor, ambos success. Se desplegó attempt2; la caché inicial correspondía a manifests amd64 attempt1. No equiparar índice, manifest y config. [Procedencia y operación](../18-runbooks/post-mvp-integral-g4-operacion-2026-12-02.md).

| Componente | OCI index desplegado | Manifest linux/amd64 |
|---|---|---|
| api-gateway | `sha256:3fe3c41790332a530f7306bd5c2a18829009ecb2e1239fd8373c70304aeb734d` | `sha256:eac169036b0face5cca9a3b19cb68ab56fd337330a9558ef309cf314c6b89342` |
| ms-auth | `sha256:c09bc330bb3f3f2a4bb54cc7b968235169ae99ae7b657c5883f5e80787957e14` | `sha256:b59e5e87ed20c4d812ee5fb3a6cccee694940c09868e0d97c94232a1bc6910ed` |
| ms-documentos | `sha256:25dd5882be3be902091f257807b423093333ddf22e32de98e2a32c5f6c2fa2cb` | `sha256:3c976349859d6618fc5388fec0fc507ed3e51c9ba455f68a29a89f590e3b625f` |
| web-admin | `sha256:1de098055cf915677a340eecf6a7b7be9cb989c252bb8db1a538d628db8fe940` | `sha256:28aec89f6420cdd0ba020fdcd6aa12e1b8f70344b9c42d21badd87f2ae12c80f` |

EC2 FF5a6f063c52bd305a85fdde0a97b56a2be229a31c→constructor. Release `/home/ubuntu/releases/documental-platform-bbti/integrated-46743743160-d0438e4b-r1`. Config.Image/RepoDigests e Image observado corresponden al OCI de la tabla, linux/amd64, running/restart0. NATS/Traefik intactos, OCR restablecido y env/NAS/NUEVOS/CSV/APISPERU preservados. PO autorizó cuatro pulls exactos attempt2 tras acreditar ausencia; no hubo rebuild ni publicación nueva.

SQL0029 aplicada, SHA256 `be0134dedae1d07e88a31484f29c6001eeb351d271ef033383da105e05408bc5`; ledger17/17,16checksums históricos idénticos; nueve retiradas,29 protegidas estructuralmente. tmp_expedientesOID23530/661filas/fingerprint preservados. PROD49→40, documentos39→30, core7/auth3. No afirmar comparación de datos de todas las filas de29. Backup privado1238461bytes, SHA256 `982c8dc7ca7ef526737b5815ac8a198487bb970ac53bfbb0fa478f941157ebf5`; TOC49/49TABLEDATA/35secuencias y lectura íntegraPASS. No restauraciónPROD ejecutada; G2restore48 se reutiliza como antecedente.

PO: OC002896/doc516/file508, TEMP353, exp7/código060102; facturaF001-0000960/doc517/files509/V2510; guíaT001-0000218/doc518/files511/V2512; RHOP171/doc520/file513. READONLY02/12: seis NASVERIFICADO, DELETE204/mismo intento y HEAD404 actual. La respuesta R2 intermedia de510 no es el estado final. PO y verificación técnica independiente se distinguen.

Incidencias resueltas y procedimientos institucionalizados: attempts/digests, deparse4→0→4, SELECT excepcional porPO, clientePG18 existente, autenticación efímera y escapeCompose, PNG/CORS. Scripts originales inalterados; copias documentales en apoyo02/12. Observaciones y testigos diferidos preservados. Los SHA documentales posteriores se acreditan en recibos externos, sin autorreferencia del commit.

Expediente `/home/loxi1/bbti-evidence/post-mvp-schema-cleanup-r1/g4/2026-12-02/documentary-closure-r1`. G4_CLOSED=NO_UNTIL_INSTITUTIONAL_RECONCILIATION.


## Complemento final de suficiencia documental — 02/12/2026

Acción BBTI_POST_MVP_INTEGRAL_G4_DOCUMENTARY_FINAL_COMPLEMENT_R1, directriz PO y revisión MSE3.2/MSE3.1. Preserva SOURCE documental anterior e62fedea431505412c16dfb4753c26ad5ed7f915 y Enterprise/EC2 anterior d9fab58681cdef044ab2bc2a533622cb4378ebe7 como antecedentes. Sin delta funcional, SQL, runtime ni imágenes. Constructor Enterprise d0438e4b98a8903bac7021b78c8fcb0ee79fd5fb; GHCR46743743160 attempt2/job143007690881 y aceptación cuatro áreas permanecen vigentes.

Se institucionaliza SOURCE centralizado, comandos pnpm por rutas efectivas, contratos Auth, futuras migraciones y precedencia histórica. Se corrigen H01–H06 documentalmente. R3 final compara contra la revisión indexada del30/11, custodiando la intermedia no indexada del02/12. Nuevos SHA documentales y custodia se acreditan en el expediente externo final-complement-r1 tras publicar, sin autorreferencia ficticia. Recibo nuevo Bibliotecario PENDING; dictamen institucional G4 reservado. Sin pruebas, builds, RDS, storage ni despliegue.


## 2026-12-10 — G2 N:M: continuidad funcional integrada Codex / MSE 3.4

SOURCE `feat/oc-os-guia-nm-r1`, base `54de1dcd8e9b7b94b62e7439ae817aef2f7d158b`. Incremento local acumulado, sin commit, publicación, promoción ni despliegue. G2=IN_PROGRESS; G3/G4 no autorizados. ONE_INTEGRATED_RELEASE preservado.

Se conservan las correcciones MSE 3.4 posteriores a la intervención del 07/12: admisión de Factura ordinaria en copia maestra, identidad comercial OCR ligada a reclamación, contexto de custodia contable, auditoría aditiva y nomenclatura por grupo. La reserva ordinaria anticipada continúa separada de C06, con el mismo grupo/snapshot y recuperación idempotente. El ensayo PostgreSQL anterior con rollback constituye evidencia técnica, no aceptación funcional real.

Rectificación funcional PO vigente: CON_FACTURA consulta el período de emisión de Factura, no fecha de Guía, carga ni pago. SIN_FACTURA consulta todas las recepciones pendientes autorizadas, sin período contable y con búsqueda/paginación; RESERVADA permanece fuera de la bandeja operativa. Se preservan maestros inmutables, P3/P4/P5, Guía–NI explícita y políticas DELETE existentes.

C06/FE13: acceso Regularizar Factura separado de Adjuntar otra Factura; fundador explícito y Guías individuales del mismo principal, mostrando NI acreditadas. Selección normalizada persistida en borrador TEMP antes del OCR, recuperable sin referencias locales. La confirmación usa el contrato C06 existente de reclamación, snapshot único, residuales y cierre auditado; no se añade otra obligación. Una OC/OS cambiada bloquea la carga y no convierte silenciosamente la regularización en Factura ordinaria. Factura existente sólo mediante la consulta de elegibilidad institucional y vinculación explícita; reintento conserva el mismo intento.

C07: modal de búsqueda proveedor/RUC/serie/número y navegación por OC/OS/contextos autorizados; consulta con visor institucional y asociaciones acreditadas; Guía ya vinculada sólo consulta, pendiente se recupera y principal incompatible no puede vincularse. Duplicado durante Adjuntar abre consulta, sin vinculación automática ni nuevo OCR/maestro. Se preservan versiones de Guía/Factura y NI sin versiones.

FE09: entrada de recepción anticipada en bandeja, autocompletado autorizado OC/OS, consulta, admisión durable, recuperación del borrador/OCR y confirmación del mismo grupo. Navega al grupo confirmado; no crea grupo adicional al confirmar. Retirado el selector improvisado de apertura del editor. La consulta nueva `GET /documental-v2/almacen/principales` valida actor/workspace/empresa/cliente y vigencias, sólo OC/OS activas confirmadas, paginación limitada; no permite scope aportado por el cliente.

Se distingue estado de asociación activo del estado documental confirmado en la proyección V2. Se retiró únicamente la instrumentación PostgreSQL temporal de MS Documentos, preservando el logger seguro existente.

Validaciones ejecutadas/acreditadas: regresión backend 235/235 en 12 suites y cliente API 3/3, conservadas sin repetición tras resolución de continuidad; focal backend 20/20 y Gateway 9/9; pruebas nuevas de modales 6/6, proyección 2/2, selección/recuperación C06 y regresiones Web detalladas en el expediente. Guarda final C06: suite de recuperación 4/4. La consulta real PostgreSQL DEV READ_ONLY devolvió 21 principales autorizados y cero para actor ajeno, sin escrituras ni fixtures. Ninguna prueba mock/rollback se presenta como prueba física.

Compilaciones canónicas MS Documentos/Gateway y build formal Web PASS. Build Web LAB con `NEXT_PUBLIC_ALLOW_LOCAL_API_FOR_TESTS=true` exclusivamente durante la compilación; configuración persistente y protección productiva intactas. Se conservaron los intentos bloqueados por fuentes en sandbox y por URL local durante prerender. Typecheck Web y MS Documentos PASS; compilación productiva Gateway PASS. El typecheck amplio Gateway conserva dos diagnósticos AxiosHeaders en fixtures no modificados por esta actuación; no se declaran resueltos.

Aceptación previa PO/MSE preservada, no repetida: Guía y NI de OC_003156/grupo 308 en NAS DEV, rutas `documentos/2026/04/BBTEC/OC_003156_308__GUIA_TEO1-329_20600211618.pdf` y `documentos/2026/04/BBTEC/OC_003156_308__NOTA_INGRESO_0000003337.pdf`. La aceptación visual/funcional de los nuevos modales, C06 integrado y recorridos multimes queda PENDING_PO. No se ejecutaron nuevas transferencias, OCR, DELETE, reparaciones históricas ni migraciones durante R2.

Custodia base: `/home/loxi1/bbti-evidence/mse34/codex-functional-r2-before-20261210T134158Z`; checkpoint incremental `codex-functional-r2-checkpoint-20261210T140333Z`. El checkpoint final del mismo expediente MSE34 conserva diff focal, fuentes completas intervenidas, hashes, comandos, MATCH y recorrido PO. SQL 0030–0036 y `infra/postgres/migrations/manifest.sha256` congelados e íntegros. Dictamen G2 reservado a MSE 3.4 y PO.


## 2026-12-10 — Corrección focal C06 y recuperación real TEMP613

Acción `BBTI_MSE34_C06_RUNTIME_CONFIRMATION_FIX_R1`. SOURCE local sobre `feat/oc-os-guia-nm-r1`, HEAD `54de1dcd8e9b7b94b62e7439ae817aef2f7d158b`; sin commit, push, promoción ni intervención productiva. G2=IN_PROGRESS y ONE_INTEGRATED_RELEASE preservado.

Causa: el sello C06 contenía reclamación/principal/fingerprint pero omitía grupoFacturaId y cargaOperacionId, exigidos por la custodia contable incorporada posteriormente. La intención COPY y la reserva quedaban persistidas al fallar la confirmación final. READ_ONLY acreditó que el fingerprint del borrador normalizado coincide con la reclamación; grupoFacturaId derivado de recepcion.grupoFundadorId no requería relajar idempotencia.

Se completa el sello de nuevas preparaciones C06. Para sellos anteriores se resuelven esos dos campos únicamente en memoria desde el input ya sellado, rechazando discrepancias y manteniendo prueba SQL de reclamación CONSUMIDA, principal, selección exacta, documento/archivo y misma identidad física. La actualización de custodia conserva auditoría aditiva. Sin reparación manual de TEMP/reclamación ni cambio de SQL0030–0036.

Defecto OCR separado: FACTURA antes se trataba como FINANZAS por no pertenecer a OC/OS. Ahora el contexto COMPRAS se deriva del vínculo comprasFactura persistido y envía expediente/documento base; OP mantiene FINANZAS/TEMP_REGULARIZACION_OP. El candidato DONE histórico de613 y su procedencia original se preservaron; no se solicitó nuevamente OCR.

Reconciliación previa: TEMP613 STAGED, reclamación ACTIVA, fundador309 SIN_FACTURA, cero snapshots/distribuciones; reserva contable132 e intención COPY_STARTED existentes. HEAD/GET R2 DEV verificaron fuente y destino ya copiado:188453bytes, SHA256 `bda2a3113a58e9e8d00bd45f395b548cc9d03f1e4a7d9c8a2681cbd7e7922933` e identidad de operación. No se repitió PUT/COPY ni se forzó DELETE. El estado de negocio permaneció íntegro durante la ingeniería.

Pruebas focales finales:4 suites/110 pruebas PASS, incluidas recuperación con copia existente sin nuevo grupo/reclamación/COPY, rechazo de payload distinto, sello completo, contradicciones de identidad, custodia ordinaria y contexto OCR Compras/OP. Typecheck y build MS Documentos PASS; diff-check PASS. La nueva guarda de custodia se verificó además como SELECT con el controlador PostgreSQL real, sin ejecutar UPDATE en el instrumento. Se conservan los intentos fallidos de instrumentación y de fixture de prueba, sin ocultarlos como PASS. No se repitieron las238 regresiones integradas.

PO recuperó y confirmó una sola vez el mismo613 mediante el endpoint compartido de Compras. RequestId `f3baa2ed-afce-4248-87e0-7289de1764c1`, respuesta exitosa del10/12 a15:52:20.364Z: documento832, archivo779, mismo fundador309 CON_FACTURA, misma reclamación CONSUMIDA y un único snapshot. Emisión validada2026-04-10 y monto1569.48 preservados; Guía828–NI829 continúa explícita y activa.

Cotejo READ_ONLY posterior: TEMP completado, misma reserva de custodia con grupo309, NAS VERIFICADO, R2 ELIMINADO_ACREDITADO y cuatro distribuciones COMPLETADO según PostgreSQL. Los efectos automáticos posteriores corresponden a la confirmación ordinaria ejecutada por PO; Codex no ejecutó DELETE ni traslados manuales. No se acredita aquí una nueva aceptación visual/descarga ni un HEAD404 independiente posterior.

Sólo MS Documentos requirió actualización: T2 detenido y retomado por PO con el mismo comando; READY200. Auth, Gateway, Web y configuración persistente no se modificaron. Checkpoint focal externo bajo `/home/loxi1/bbti-evidence/mse34/`, con fuentes, diff, hashes, estados antes/después, consultas READ_ONLY y recibo. La aceptación integrada G2 restante sigue bajo MSE3.4/PO.


### MSE3.4 — version distribution and payment latency — 2026-12-10

Mandato `BBTI_MSE34_NM_VERSION_DISTRIBUTION_AND_PAYMENT_LATENCY_R1`. SOURCE sigue en `feat/oc-os-guia-nm-r1`, HEAD `54de1dcd8e9b7b94b62e7439ae817aef2f7d158b`; incremento acumulado preservado, sin commit/push.

READ_ONLY DEV: Guía828 V2/archivo780, custodia maestra confirmada15:59:49.634782Z y NAS verificado15:59:51.883273Z. Su P5 contable recién se creó16:13:30.452925Z por actor5 durante confirmación de transferencia833/782. Intento P5 iniciado16:14:04.196098Z, respuesta PUBLICAR exitosa16:14:07.678855Z y quiescencia16:14:09.408509Z; respuesta HTTP PO16:14:10.882Z. No era sólo una copia asíncrona ya planificada. Metadata de versión780 y781 tiene usuarioId:null; controller de agregar-version enviaba undefined y los hooks omitían planificación condicionada por actor. La custodia propia sí se procesaba sin actor.

Corrección: DocumentosService obtiene actor/workspace efectivos de JWT validado NATS, rechaza identidad incompleta y propaga ambos al writer; VERSION_ACEPTADA/REPLAY los conservan hasta el planificador existente. Éste enumera grupos/facturas autorizados y periodos desde fecha de factura, sin pago como requisito. No se adopta como actor al cargador del candidato.

Latencia: ArchivadoPostcommit esperaba el ejecutor completo; Runtime procesa custodia propia y luego distribuciones del grupo secuencialmente. Se despacha el MISMO ejecutor postcommit sin esperar su I/O en la respuesta de negocio, después de liberar sesión/exclusión de materialización. No se añadieron scheduler, worker, cola o infraestructura. P3/P5 se persisten antes de COMMIT; errores físicos y caídas conservan estados/intentos/leases y recuperación institucional existente. Confirmación exitosa no significa copia NAS ya finalizada; hasta su acreditación sigue el proveedor disponible. Sin cambios en integridad, autorización, CAS, DELETE o conciliación de operaciones inciertas.

Periodo833: anio/mes y periodo_anio/mes12 provienen del contenedor de carga-segura, cuya fecha por defecto es el instante de carga. Su fecha_emision validada es2026-04-06 y la custodia efectiva usa2026/04 desde la factura vinculada. No se cambió la semántica legacy de esos campos ni se reparó el testigo. `documentoReferenciado=OC-003120` está en metadata OCR/validación y en el audit de confirmación; marcado MANUAL por la transformación general de campos, lo cual no acredita edición manual individual ni origen previo al modal. Contexto efectivo sigue documentoBase827/OC003160/grupo309; ruta y planner no derivan contexto de ese texto. Procedencia anterior exacta NOT_ACCREDITED; no se inventa sustitución ni se reescribe evidencia.

Validación final:9 suites/90 pruebas PASS; actor HTTP→writer, plan durable→collector, múltiples grupos/meses sin pago, replay, rechazo de identidad incompleta, respuesta sin espera SMB, liberación previa, rollback/COMMIT incierto, aislamiento, ejecutor P5 y recuperación. Typecheck producción MS Documentos PASS, Nest build PASS con salida exclusivamente temporal (dist activo intacto), diff-check PASS. Dos suites históricas adicionales arrojaron7 discrepancias de expectativas de nomenclatura sin sufijo de grupo; logs preservados, no se corrigen fixtures ajenos ni se atribuyen a HEAD sin reproducción causal. No se declara PASS global de esas suites.

Checkpoint: `/home/loxi1/bbti-evidence/mse34/nm-version-distribution-payment-latency-r1-20261210T163648Z`, fuentes, inventario completo de cambios acumulados con hashes, diff, SELECT y resultados privados, comandos y logs. Pendiente activación coordinada sólo de MS Documentos y validación PO con documentos NUEVOS: versión de Guía distribuida sin pago a todos los grupos/meses y confirmación de pago sin espera física. No se acredita todavía latencia nueva en runtime ni aceptación física posterior. No se reinició ningún servicio, no se re-confirmó613/618, no hubo escritura DB ni acciones físicas R2/NAS. SQL0030–0036 intactos. G2=IN_PROGRESS.


### MSE3.4 — native shared Guide version candidate — 2026-12-10

ACTION=BBTI_MSE34_NM_SHARED_GUIDE_VERSION_FIX_R1. SOURCE `feat/oc-os-guia-nm-r1`, HEAD `54de1dcd8e9b7b94b62e7439ae817aef2f7d158b`; cambios acumulados preservados.

Causa: subirVersionDocumentoExistente aplicaba resolverParaVersion a toda GUIA_REMISION; su contrato histórico exige una sola Factura organizadora y rechaza la Guía N:M compartida con PERIODO_R2_FACTURA_AMBIGUA. La admisión de candidata se separa sólo cuando documento.tipo_documental=GUIA_REMISION y nm_contrato=true leídos de PostgreSQL. Los parámetros frontend no activan esta excepción.

Se reutiliza PeriodoDocumentalR2Repository como frontera de lectura para verificarMaestroGuiaNm (prueba de identidad, no un resolvedor nuevo de periodo). Verifica fundador nm_grupo_origen, principal OC/OS activo y confirmado, expediente/empresa/cliente, workspace efectivo activo/vigente del actor y sistema DOCUMENTAL; acredita custodia MAESTRO_RECEPCION confirmada, periodo NULL, archivo/versión/hash/contexto y punteros físicos. Revalida nomenclatura original con resolverMaestroNm; no consulta ni escoge Facturas. Exige contexto único entre custodias disponibles y rechaza identidad incompleta antes del PUT.

Una ejecución exitosa genera una candidata opaca única en `documentos/RECEPCIONES/EMPRESA/UUID__nombre-original`, sin año/mes ni Factura arbitraria. Es únicamente origen R2 provisional; conVersionMaestraNm/conMaestroNm ya aceptan ese sourceKey y resuelven la ruta semántica definitiva en la promoción existente. No se publica la candidata como custodia ni distribución. Preservados CAS, reserva durable, prueba de bytes, exclusión física, planificación P3/P4/P5 por cada Factura/periodo y prohibición de versiones NI. Facturas y Guías históricas conservan íntegro resolverParaVersion. Sin Factura no se inventan distribuciones contables; la candidata se admite desde identidad maestra acreditada.

Validación final:8 suites/106 pruebas PASS; incluye 1/2 Facturas del mismo/distinto periodo y ninguna Factura, rechazo pre-PUT, contexto contradictorio, identidad incompleta, MIME incompatible, bandera frontend no autoritativa, compatibilidad histórica, NI, materialización de V2 desde prefix RECEPCIONES y planificación multigrupo/multimes. El método real subirAR2, con cliente SDK y sesión SQL simulados, emite un único PutObjectCommand con IfNoneMatch:* y un INSERT; no hay conexiones físicas en estas pruebas. Typecheck MS Documentos PASS, Nest build aislado PASS y diff-check PASS. El primer intento de pruebas tuvo dos expectativas incompletas del fixture respecto a requestId/correlationId generados por la validación existente; corregidas sólo esas expectativas, logs conservados.

Ingeniería offline; no se acredita aceptación física de esta corrección. Sin SQL/migraciones, escrituras DB, operaciones reales R2/NAS, recuperación manual, reinicio, commit ni push. No se modificó frontend ni latencia/encolamiento. Refinamiento visual C07 anterior sigue pendiente, preservado fuera del alcance de esta actuación. G2=IN_PROGRESS; ONE_INTEGRATED_RELEASE=PRESERVE.

Checkpoint: `/home/loxi1/bbti-evidence/mse34/shared-guide-version-fix-r1-20261210T193925Z`. Activación T2 preparada, NO ejecutada: detener sólo T2 mediante su terminal, compilar MS Documentos en SOURCE canónico, retomar el mismo comando DEV y variables vigentes; conservar T1/T3/T4. No se requiere migración ni cambio de configuración para esta corrección. Validación física posterior bajo coordinación MSE3.4/PO, sin recuperación manual de testigos anteriores.


### MSE3.4 — version confirmation latency and counter — 2026-12-10

ACTION=BBTI_MSE34_NM_VERSION_CONFIRMATION_LATENCY_AND_COUNTER_R1. SOURCE rama `feat/oc-os-guia-nm-r1`, HEAD `54de1dcd8e9b7b94b62e7439ae817aef2f7d158b`. Corrección shared-guide-version preservada; no se intervino789/V4 ni se creó candidata.

READ_ONLY DEV acredita una Guía828, grupos309/310 y archivos775/780/783/789, versiones1–4, sólo789 actual. El original775 conserva estado subido/tipo original; las versiones2–4 están activas. La función visual anterior excluía ese original para Guía. Por ello el último contador de V3 podía mostrar2 y el actual sin corrección3; el instante exacto de la caché visual PO no está acreditado. Nueva función incluye original confirmado representado por el contrato subido/original, excluye candidatas y no toma asociaciones como cantidad de versiones. Prueba sobre snapshot real y función actual:1 Guía,2 grupos,4 versiones. Claves numéricas/string del contador normalizadas con String(documentoId), incluida invalidación de éxito, error y recuperación existente.

Flujo: Web agregarArchivoComoVersion→Gateway autoriza documento/archivo y proxy HTTP Axios→controller Documentos→NATS sólo para validar JWT→DocumentosService→DocumentosRepository→conConfirmacion→conVersionMaestraNm/conMaestroNm (reserva, exclusión, materialización R2 y GET de integridad previos al commit)→transacción de negocio con P3/P5 durables→COMMIT con validaciones diferidas→liberación de exclusión/sesión→ArchivadoPostcommit no bloqueante→respuesta. P3 físico y P4/P5 usan el ejecutor existente tras commit; no hay NATS de negocio ni nueva cola.

Cronología UTC del testigo: reserva19:43:02.049802; metadata versionado.fecha19:43:12.39393 utiliza now() y no prueba COMMIT; confirmación P3 mediante clock_timestamp19:43:19.491093; P5 grupo30919:43:28.36046, grupo31019:43:43.044949; primer CLAIM físico P319:45:04.817742; NAS maestro verificado19:45:06.027132; P5 finales30919:45:26.346458 y31019:45:49.423609. El timestamp exacto de COMMIT no se conserva (track_commit_timestamp=off). El dist local consultado contiene la corrección postcommit no bloqueante. No se acredita una espera HTTP de NAS posterior al COMMIT en ese código, ni se confunde la auditoría now() con confirmación efectiva.

Defecto demostrado: planificarDocumentoNm llamado en VERSION_ACEPTADA/REPLAY replanificaba TODAS las custodias de cada grupo dentro de la transacción de versión: SELECT del snapshot devuelve7 por grupo. Cada una invoca nm_crear_distribucion incluso si ya existe: la función congelada toma anclas, hace replay y valida distribución. No corresponde exigir ese replay de otras versiones/documentos para confirmar el nuevo archivo. Corrección exclusivamente TypeScript: esos dos eventos transmiten archivoVersionId al planificador; se filtran las fuentes antes de crear/revalidar intenciones, manteniendo todos los grupos y periodos del nuevo archivo.7x2 fuentes→1x2 intenciones. Si falta custodia exacta en un grupo elegible, se aborta: no se devuelve éxito sin obligaciones. Operaciones ordinarias y recuperación mantienen alcance anterior. Todos los textos de consultas SQL en ambos archivos funcionales son idénticos al baseline; sin migraciones ni cambios de funciones/triggers.

Atribución temporal limitada: EXPLAIN ANALYZE de los SELECT originales de planificación, en READ ONLY, dio25.81/4.10ms con jit=on y3.67/3.16ms con jit=off (incluye latencia cliente; Execution Time20.198/2.097 y1.983/1.700ms). Validación aislada documento/distribuciones:19.77/9.70/2.99ms on y2.47/2.28/2.09ms off. No reproducen120s y no acreditan JIT como causa. No se ejecutó el writer real ni se re-confirmó V4 para medirlo. Se corrige trabajo precommit ajeno acreditado, pero el reparto exacto de los120s históricos y la latencia física posterior a esta corrección siguen NOT_ACCREDITED. No se declara resuelto el timeout físico mediante evidencia offline.

Validación:5 suites backend/56 pruebas PASS;17 pruebas Web PASS. Se comprueba obligación exacta por grupo/periodo, no adopción de otros archivos, rechazo sin custodia, no respuesta antes del COMMIT, respuesta sin esperar físico, idempotencia/recovery y shared-guide admission. Typecheck MS Documentos y Web PASS; Nest build aislado Documentos PASS con salida/tmp/bbti-version-counter-r1/build; diff-check PASS. No se ejecutó build formal Next sobre .next activo: frontend validado con typecheck/pruebas; requerirá coordinación T4 para reconstrucción formal/activación si se exige. Sin reinicios, mutaciones DB, almacenamiento real, cambio OP, commit ni push. El refinamiento visual C07 continúa fuera de este alcance.

Checkpoint `/home/loxi1/bbti-evidence/mse34/version-confirmation-latency-counter-r1-20261210T200257Z`: fuentes, diff focal, cronología y benchmark READ_ONLY, prueba del contador real, comandos y hashes. Procedimiento pendiente: coordinar T2 para compilar y retomar Documentos; coordinar T4 para build formal Web y retomar su mismo comando DEV, sin tocar variables. Medir una nueva confirmación autorizada y sus logs HTTP/COMMIT antes de declarar cierre de latencia; no recuperar789, no reconfirmarV4 y no generar candidatas como parte de este diagnóstico. G2=IN_PROGRESS; ONE_INTEGRATED_RELEASE=PRESERVE.


### MSE3.4 — Compras N:M: precisión funcional PO — 11/12/2026

ACTION=BBTI_G2_COMPRAS_NM_PROJECTION_PRECISION_FUNCIONAL_PO. SOURCE feat/oc-os-guia-nm-r1, HEAD54de1dcd8e9b7b94b62e7439ae817aef2f7d158b. ONE_INTEGRATED_RELEASE=PRESERVE;G2=IN_PROGRESS. Proyección informativa exclusivamente en CompraExpedienteEditor, compartido por Adjuntar y Ver. Se conserva Factura una vez y su edición/recuperación; columnas FACTURA | GUÍA | NOTA DE INGRESO. Cada fila derecha contiene Guía y su NI canónica, o ausencia/inconsistencia explícita sin desplazar otras NI. Guías compartidas se presentan por cada grupo exacto; no colecciones independientes ni asignación por posición/proveedor/periodo.

Se reutilizan GET WorkspaceDocumentalV2 y resolverGuiaNiDelGrupo, membresías activas y relación Guía–NI ya proyectada con contexto autorizado. No cambio backend, SQL versionado, relaciones, economía, P3/P4/P5 o almacenamiento. La selección de grupo requiere coincidencia única Factura/principal documental; ambigüedad, consulta fallida o pertenencias duplicadas no se sustituyen por una inferencia. Catálogo de NI existente se reutiliza sólo para texto de tarjeta; no habilita uploads ni acciones de Almacén.

Sólo permanece la consulta Ver institucional de Guía/NI en modo readOnly, ya existente: no editar, validar, versionar, vincular, confirmar ni reprocesar OCR desde estas columnas. Se retiraron los botones deshabilitados de Adjuntar guía/sustento del bloque y el encabezado Otros sustentos. No se implementó recepción en Compras.

Validación focal offline:8 pruebas nuevas (Adjuntar/Ver;312:840→841,842→843;314:842→843,848→849;sin844/845;NI ausente,orden inverso,ambiguo/contexto,readonly) más4regresiones TEMP/C06 y18del resolvedor Guía–NI,30/30PASS. Typecheck Web noEmit/incrementalfalsePASS; diff-checkPASS. Un diagnóstico inicial TS2367 fue corregido reutilizando el catálogo NI correcto; log preservado. No build Web sobre.next activo ni reinicios.

PO_VISUAL_ADJUNTAR=PASS_PO;PO_VISUAL_VER=PASS_PO. PO respondió expresamente «PASS en ambas vistas» a la comprobación de OC003159/principal266/documento839: parejas312:840→841,842→843 y314:842→843,848→849, sin844/845 en esas dos Facturas, Factura no duplicada y Guías/NI sólo consulta. No se solicitaron nuevas cargas ni confirmaciones. Los IDs de Factura en el fixture offline son sintéticos (el PO aportó grupo/serie/número, no su documentoId); no se presentan como consulta runtime. No declarar aceptación visual por pruebas JSX. Aceptación visual de este alcance acreditada; las demás observaciones G2 conservan su adjudicación.


### MSE 3.4 — Consolidación final integrada G2 R3 — 11/12/2026

ACTION=BBTI_MSE34_G2_FINAL_CONSOLIDATION_R3. SOURCE `/home/loxi1/projects/apps/documental-platform`, rama `feat/oc-os-guia-nm-r1`, HEAD `54de1dcd8e9b7b94b62e7439ae817aef2f7d158b`. ONE_INTEGRATED_RELEASE=PRESERVE. El historial previo MSE 3.3/MSE 3.4/Codex permanece íntegro. Compras N:M está CLOSED_PASS por adjudicación y aceptación PO de Adjuntar/Ver; no se reabrió esa actuación ni se repitieron sus pruebas.

El inventario final comprende 172 archivos: 72 runtime, 88 pruebas, siete migraciones 0030–0036, un manifest SQL, esta documentación y tres harness exclusivos DEV. El checkpoint `/home/loxi1/bbti-evidence/mse34/g2-final-consolidation-r3-20261211T160734Z` conserva fuentes completas, modos/hashes, diff acumulado e incremental y evidencias. Los cuatro REVIEW_REQUIRED anteriores quedan resueltos para SOURCE: incluir este manifest como documentación; incluir postgres-contract.cjs, runtime-admission.cjs y coordinator-committed-fixture.cjs como pruebas DEV, excluidos del runtime y de ejecución automática. Las recetas institucionales Nest/Next no copian root tests/ ni los importan en sus entradas. Esa comprobación SOURCE no acredita un workflow Enterprise futuro: la promoción debe conservar la exclusión. Branding en HEAD y dos stashes preservados; cero staged.

La consolidación incluye los contratos Gateway/carga segura y autorización contextual; TEMP durable, actor original/validador y recuperación sin nuevo OCR; reclamaciones, identidad comercial y CAS; materialización definitiva reservada; maestros OC/OS y recepción N:M con versiones, NI sin versiones; P3/P4/P5 y planificación por archivo/grupo/periodo; periodo por emisión de Factura; snapshot y admisión económica; FE07–FE09/FE12 de Almacén; C06/FE13, C07 y lectores contables; NI plural O03 y Compras informativo aceptado; pruebas y adendas SQL/documentales. El inventario enumera cada ruta, sin sustituirlo por este resumen. OP/CSV y sus evidencias anteriores se preservan; no hubo otra campaña transversal.

O08: se demostró que confirmarRecepcionNm expulsaba del fundador las Guías no seleccionadas hacia una nueva recepción residual. R3 exige conservarlas todas. Se retiró exclusivamente ese traslado: sólo se mueven Guías donantes seleccionadas. El modal C06 mantiene todas las del fundador incluidas y no deseleccionables; los donantes siguen siendo individuales y el reintento conserva su intención. Se mantienen revalidación contextual, claim, orden de locks/CAS, NI canónica, cierre auditado del donante vacío, snapshot único y hooks de archivado. Once pruebas backend PASS cubren esa corrección y sus regresiones. El SQL histórico con rollback se reutiliza para las guardas/snapshot/replay que efectivamente probó; no se presenta como prueba SQL de la nueva conservación del fundador. El fixture runtime-admission fue ajustado sin ejecutarlo ni aumentar sus objetos sintéticos; node --check PASS. O08=FIX_IMPLEMENTED_OFFLINE_PASS_PO_PENDING: PO respondió «Escenario completo pendiente».

O09: una prueba nueva acredita el botón de bandeja, apertura de modal y navegación al grupo devuelto por la confirmación; 14 pruebas de bandeja PASS. Seis pruebas de callbacks de modales PASS cubren admisión única, OCR inicial único, recuperación sin nuevo upload/OCR y reintento del mismo intento. El instrumento ahora espera la resolución real de SHA/estado ocupado en lugar de contar turnos del event loop; no se modificó FE09 runtime ni sus timeouts. Se conservan los intentos fallidos y el resultado final. O09=PASS_PO_ENTRY_FROM_BANDEJA, ratificado «PASS observado desde bandeja», sin solicitar nuevas cargas.

O12: 31 pruebas focales de esta actuación PASS (11 backend, seis modales, 14 bandeja); typechecks de producción Documentos y Web PASS; diff-check PASS. Build canónico de Documentos PASS y build formal Web PASS, con TypeScript y prerender 22/22. El primer build Web falló por DNS/Google Fonts en sandbox y se repitió fuera de ese aislamiento con el mismo código/fuentes; ambos logs se conservan. NEXT_PUBLIC_ALLOW_LOCAL_API_FOR_TESTS=true se utilizó sólo durante el build DEV conforme R3, sin cambios persistentes de .env ni relajación productiva. Gateway conserva los cinco hashes runtime de su build acreditado; Auth y paquetes compartidos no tienen delta respecto a HEAD, por lo que se reutilizan sus builds baseline, sin atribuirles compilaciones nuevas. PO detuvo y retomó T2/T4 con sus comandos vigentes; Documentos READY y Web HTTP 200 después. T1/T3 preservados. O12=PASS_FINAL_REQUIRED_BUILDS.

SQL 0030–0036 y manifest SQL siguen congelados: 24/24 hashes válidos y ledger DEV 24/24 reutilizado del snapshot aceptado, sin nueva consulta ni aplicación. O06/O07 resueltos, O11/O13 PASS_PO y Compras CLOSED_PASS preservados; O03 conserva su PASS offline, sin inventar una nueva prueba SQL/HTTP. O04 conserva su alcance de evidencia y O10 no se reabre.

O01 (timeout, causa no acreditada), O02 (latencia de pago) y O05 (identidad OCR histórica) siguen reservados a adjudicación PO/MSE Actual. O14 es POST_DEPLOY_CANDIDATE y separa optimización transaccional de encolamiento físico durable; no se implementó ninguna. El cierre G2/paso G3 no está autorizado por estos resultados. Pendiente mínimo: aceptación completa O08 según PO_MINIMUM.md y las adjudicaciones institucionales indicadas. Sin stage, commit, push, Enterprise, GHCR, EC2 ni producción.


### MSE 3.4 — Tarjeta vacía NI en Almacén — 11/12/2026

ACTION=BBTI_MSE34_ALMACEN_NI_EMPTY_CARD_UX_R1. G2, ONE_INTEGRATED_RELEASE=PRESERVE. Cambio exclusivamente visual en renderNotaIngresoDeGuia, rama NO_ACREDITADA: tarjeta rounded-xl con border-dashed, contenido centrado horizontal/verticalmente, texto «Sin nota de ingreso» y botón compacto «Adjuntar NI» con FilePlus2 institucional. Se reutiliza la altura mínima/estética de Sin Factura y el estiramiento de columnas para alinear la tarjeta vacía con su Guía en desktop; conserva grid responsive y tokens de tema claro/oscuro.

Callback `iniciarSeleccionArchivo(optionNi, Number(guiaId))`, condiciones `!contextoV2Listo || modalAbierto` y contexto del grupo permanecen idénticos. No se añaden acciones ni se altera carga/OCR/confirmación, permisos, relaciones, backend, SQL o archivado. La rama de NI confirmada permanece idéntica y sus columnas conservan las clases anteriores; no se cambia Compras ni se habilita NI operativa allí.

Validación: ocho pruebas focales PASS sobre render/identidad/callback/bloqueos y NI confirmada; typecheck Web sin emisión PASS; diff-check PASS. Build formal Web final PASS con TypeScript/prerender después del cambio. NEXT_PUBLIC_ALLOW_LOCAL_API_FOR_TESTS=true únicamente en build DEV conforme R3; sin cambios persistentes. PO confirmó «O08 en pausa segura y T4 detenido» antes del build y después «T4 iniciado; visual PASS». T1/T2/T3 no intervenidos. No se pulsó ni solicitó el botón de upload para validar; aceptación sólo visual. La pausa no equivale a cierre de O08.

RESULT=ALMACEN_NI_EMPTY_CARD_UX_PASS_PO. Checkpoint `/home/loxi1/bbti-evidence/mse34/almacen-ni-empty-card-ux-r1-20261211T175103Z` con diff, fuentes, logs y SHA256SUMS. Sin nuevas cargas, SQL, almacenamiento, stage, commit, push o producción. Los estados y riesgos de la consolidación R3 se preservan; este build Web sustituye al anterior como último build del candidato, no adjudica O01/O02/O05 ni cierra G2.


### MSE 3.4 — O08 proyección operativa de membresías activas — 11/12/2026

ACTION=BBTI_MSE34_G2_O08_ACTIVE_MEMBERSHIP_PROJECTION_FIX_R1.
Diagnóstico aceptado: la retirada de Guía853 y NI854 de316 estaba persistida correctamente; la proyección operativa reincorporaba membresías anuladas369/370. Se preserva el diagnóstico y su evidencia en `/home/loxi1/bbti-evidence/mse34/g2-o08-donor-residual-diagnostic-r1-20261211T191828Z`.

WorkspaceDocumentalV2UseCase expone sólo membresías activas, manteniendo los IDs de todas las filas históricas como exclusión del fallback legacy. No se modifica listarPorGrupoFactura ni C06: historial completo, transiciones, guardas backend y relación canónica permanecen. Compatibilidad independiente legítima preservada; ninguna asociación Guía–NI inferida. El resolvedor Almacén descarta membresías inactivas antes de formar IDs y parejas; pendientes se deriva de Guías operativas y su clave incluye el conjunto estable. Recuperación y refresco documental compartido invalidan workspace y pendientes, también al retornar de Compras. No se crean colas, servicios o mecanismos de refresco paralelos.

Validación: Jest workspace32/32 PASS (incluye OP/legacy y tres nuevas regresiones O08); Node resolvedor19/19 y cuatro pruebas nuevas del editor PASS. También PASS las suites focales de tarjeta NI, recuperación y proyección Compras (logs por archivo); no sumar sus ejecuciones repetidas como casos nuevos. Typechecks Documentos y Web PASS; Web final después del último cambio. Builds canónicos Documentos y Web PASS; no build Gateway. PostgreSQL DEV READ_ONLY con métodos SOURCE reales acredita315→851/852;316→855/856;317→853/854+855/856 y conserva historial369/370 anulado. El adaptador de detalle documental en ese contraste es mínimo (null); no equivale a la respuesta HTTP íntegra ni aceptación visual. SQL/manifest de migraciones intactos.

PO detuvo sóloT2/T4 en pausa segura y los retomó con sus comandos DEV. Documentos3002 READY (PostgreSQL/NATS up) y Web3005 HTTP200 acreditados. Sin nuevas cargas, OCR, confirmaciones, regularizaciones, escrituras DB/R2/NAS, stage, commit, push o producción. T1/T3 preservados. O01/O02/O05 fuera de alcance.

RESULT=O08_ACTIVE_MEMBERSHIP_PROJECTION_FIXED.
PO_VISUAL_ACCEPTANCE=PENDING. O08 y G2 no se cierran; ONE_INTEGRATED_RELEASE preservada. No se convierte la evidencia READ_ONLY o las pruebas offline en aceptación funcional anticipada.
Checkpoint: `/home/loxi1/bbti-evidence/mse34/g2-o08-active-membership-projection-fix-r1-20261211T193912Z` (REPORT.md, diff incremental, fuentes antes/después, inventario, comandos, logs, READ_ONLY y SHA256SUMS).


### MSE 3.4 — Cierre funcional y técnico O08 — 11/12/2026

ACTION=BBTI_MSE34_G2_O08_FINAL_CLOSURE_R1. PO_FUNCTIONAL_ACCEPTANCE=PASS según mandato rector: fundador316 FacturaF001-86971/documento858/archivo811/TEMP641/OCR635, donante315 completo, fundador conserva855→856, Compras/Almacén parejas correctas, sin pendientes de recepción OC003159, NAS316 6/6 PASS_PO.

Snapshot PostgreSQL DEV REPEATABLE READ READ ONLY del11/12 a20:06:22.869891Z (15:06:22PET), identidad172.29.0.2/gestion_documental_g2_prodclone_20261028/bbti_lab3005_app y read_only=on. Reclamación3f8868ae-dda1-4c37-9792-33ca1af32247 CONSUMIDA/revisión3, selección sellada851 desde315 y855 desde316, fundador316/documento858. TEMP641 completada/archivo811. Donante315 anulado, motivoNM_RECEPCION_VACIA_REGULARIZADA, eventoRECEPCION_VACIA_CERRADA asociado a la misma reclamación y actor4; sin membresías activas. Historia367/368 anulada por traslado Guía y NI derivada,375 activa851 en316. Historia369/370 del traslado previo preservada.316 mantiene373 activa855.317 y sus membresías son idénticos al snapshot diagnóstico anterior;855 sigue compartida legítimamente. Relaciones28(851→852),29(853→854),30(855→856) íntegras y activas; NI derivadas, sin membresías nuevas artificiales.

P3/P4/P5: seis custodias fuente NAS verificadas, hashes/tamaños e identidades coherentes con archivos actuales; cinco distribuciones COPIA de316 VERIFICADO/COMPLETADO con prueba de lectura independiente y sin intentos abiertos, más Factura858 DIRECTA/COMPLETADO disponible por custodia164 verificada. nm_disponibilidad_distribuciones acredita6/6 disponibles/deseadas. NAS PENDIENTE local de DIRECTA no invalida disponibilidad derivada; maestros con trabajoBLOQUEADO conservan disponibilidad NAS independiente de procesamiento/DELETE. No se modifica ese contrato. Snapshot de obligación único316,317 preservado y315 sin snapshot. Auditoría existente de custodia164 registra DELETE204/ausencia del mismo intento; no se ejecutó operación física en esta actuación.

Código funcional idéntico al checkpoint anterior; pruebas/typechecks/builds acreditados se reutilizan sin repetir. Sólo adenda documental SOURCE; sin cambios SQL, datos, almacenamiento, nuevas confirmaciones, builds, reinicios, stage, commit, push, Enterprise, GHCR o EC2. O01/O02/O05 no intervenidos. Los anteriores estados O08_PENDING quedan como antecedentes superados por esta aceptación, sin reescribirlos.

RESULT=O08_CLOSED_PASS. G2=IN_PROGRESS hasta adjudicar pendientes restantes. ONE_INTEGRATED_RELEASE=PRESERVE. Checkpoint: `/home/loxi1/bbti-evidence/mse34/g2-o08-final-closure-r1-20261211T200830Z` con REPORT.md, SELECT utilizados, snapshot, verificación de controles, diff documental e inventario SHA256SUMS. Aceptación visual/física según PO; evidencia SQL inspeccionada por Codex, sin nueva lectura NAS/R2.


### MSE 3.4 — O05 identidad confirmada: cierre con observación — 11/12/2026

ACTION=BBTI_MSE34_G2_O05_FINAL_CLOSURE_R1. Continúa la corrección focal autorizada por PO del SQL embebido SOURCE, sin migración ni reparación de históricos. Evidencia DEV READ_ONLY de857/858 yOCR634/635 acredita discrepancia persistida: columna y OCR confirmados contienen RUC20519022461; metadata raíz documental conserva clave OCR con20565747356. No era un defecto exclusivo de serialización.

Causa: materializarTemporalConExecutor conserva metadata recibida en el INSERT inicial; confirmarDocumentoContextoConExecutor calcula clave canónica con datos validados, actualiza columna/OCR, pero el merge JSON del UPDATE sólo reemplazaba el sobre OCR y campos contextuales. Corrección mínima: añadir 'claveDocumental' con la misma variable backend ya calculada al jsonb_build_object de ese UPDATE. Clave canónica prevalece sobre metadata cliente en raíz, columna, sobre confirmado y respuesta de nuevas confirmaciones. temporalOriginal, auditoría previa, reglas de identidad/nomenclatura por tipo/banco y rutas legítimamente nulas no se modifican. No hay proyección de lectura que oculte o repare datos existentes.

Jest4suites/18pruebas PASS (log preservado): precedencia del RUC manual y clave recibida no autoritativa, coherencia de representaciones, auditoría original, manual sin OCR ficticio, banco/null y regresiones de locks/identidad N:M. Typecheck exit0 y build canónico Nest exit0 acreditados por mandato PO; logs temporales recuperados. No se repiten. Hashes coincidentes: repository2320fa3dc82ffa97b933a1df6e89a4963fe310b4337ea3ee749f44728fc31de6; spec9603c48a23f1037fb417429ef449726420234324d2451f5254791c3feafb602f. Archivo funcional aplicado idéntico a propuesta; diff incremental y alcance preservados. T2 ya reactivado según PO; READY aplicativo HTTP200 a20:31:47.161UTC (15:31:47PET), PostgreSQL/NATS up verificado directamente. Sin reinicio adicional.

RESULT=O05_CLOSED_PASS_WITH_OBSERVATIONS.
OBSERVATION=EXISTING_METADATA_DISCREPANCIES_NOT_REPAIRED.857/858 conservan la discrepancia raíz existente; cualquier reparación requerirá otra autorización. No nueva carga, OCR, confirmación, SQL mutante, almacenamiento o migración. Sin cambios funcionales adicionales durante cierre. O08=CLOSED_PASS; G2=IN_PROGRESS. O01/O02/O09 no intervenidos. ONE_INTEGRATED_RELEASE=PRESERVE; sin stage/commit/push/Enterprise/GHCR/EC2.

Checkpoint: `/home/loxi1/bbti-evidence/mse34/g2-o05-final-closure-r1-20261211T203249Z` con REPORT.md, evidencia original READ_ONLY, logs recuperados, READY, propuesta/diff aplicado, fuentes antes/después, inventario y SHA256SUMS. Los estados O05 pendientes anteriores se preservan como antecedentes superados por este cierre limitado, no se adjudica reparación histórica.


### MSE 3.4 — O09 FE09: adjudicación con evidencia existente — 11/12/2026

ACTION=BBTI_MSE34_G2_O09_EXISTING_EVIDENCE_CONSOLIDATION_R1. Se recupera la definición original O09, «FE09 desde bandeja», del expediente de consolidación del10/12 y el apartado O09 del mandato R3. Una recepción SIN_FACTURA previa no demostraba esa entrada; FE09-A visual/estático inicialmente deshabilitado no bastaba. La evidencia posterior sí incluye aceptación específica PO: «PASS observado desde bandeja» ante entrada «Adjuntar guía sin factura», selección OC/OS y terminación en el mismo grupo SIN_FACTURA con Guía/NI (PO_ACCEPTANCE.md del checkpoint R3 del11/12).

La matriz separa aceptación PO, pruebas preexistentes (14 bandeja y6 modales, sin sumarlas como nuevos casos exclusivos FE09), consulta SQL autorizada21/actor ajeno0 y HTTP interno200. Ese instrumento declara JWT positivo Gateway NOT_EXECUTED; no se transforma en cobertura nueva. Se concilian reserva/operación única, selección explícita, OCR inicial, recuperación sin otro upload/OCR, confirmación y navegación al grupo persistido, recepciones independientes sin obligación ficticia y relaciones Guía–NI explícitas. Los grupos312/313/314 apoyan aislamiento de proyección, sin atribuirles origen FE09 no documentado. La cronología315/316/317 y sus parejas se conserva conforme al cierre O08, sin reabrirlo ni repetirlo.

RESULT=O09_CLOSED_PASS. MISSING_REQUIRED_EVIDENCE=NONE para el criterio original; no hace falta una comprobación adicional. O05=CLOSED_PASS_WITH_OBSERVATIONS (857/858 sin reparación), O08=CLOSED_PASS y G2=IN_PROGRESS. ONE_INTEGRATED_RELEASE=PRESERVE. Sólo documentación aditiva; sin código, datos, SQL, almacenamiento, configuración, nuevas consultas DB/HTTP, pruebas, cargas, confirmaciones, OCR, builds o reinicios. Sin stage, commit, push, Enterprise, GHCR o EC2. O01/O02/O10 no intervenidos. Estados pendientes anteriores preservados como antecedentes.

Checkpoint: `/home/loxi1/bbti-evidence/mse34/g2-o09-existing-evidence-consolidation-r1-20261211T203819Z`, con REPORT.md, matriz criterio/evidencia/resultado, 17 referencias originales verificadas, diff documental y SHA256SUMS.


### MSE 3.4 — Consolidación final G2 y diagnóstico histórico Guía–NI — 11/12/2026

El mandato BBTI_MSE34_G2_FINAL_CONSOLIDATION_HISTORICAL_GUIA_NI_R1 comunica ratificación formal MSE Actual: O01=ACCEPTED_KNOWN_FUNCTIONAL_RISK y O02=ACCEPTED_KNOWN_PERFORMANCE_LIMITATION, PO ratificado, no resueltos técnicamente y no bloqueantes de cierre G2. Resolución diferida a BBTI_DOCUMENTAL_ASYNC_QUEUE_R1. Supera exclusivamente el HOLD institucional del checkpoint g2-o01-o02-institutional-adjudication-r1-20261211T204701Z, preservado íntegro. No requiere otra adjudicación. El pronunciamiento literal anunciado no fue incluido en las comunicaciones recibidas: se registra aceptación y queda pendiente sólo su custodia original; INSTITUTIONAL_RATIFICATION.md identifica expresamente esa limitación, sin reconstruir el recibo.

O04=CLOSED_PASS_WITH_OBSERVATIONS según adjudicación MSE3.4 y aceptación visual OC003160/OC003212 comunicadas por PO. El checkpoint técnico citado conserva estado pendiente; se distinguen fuentes. Contexto contable global sin Factura ancla o con múltiples grupos no completamente acreditado. O05=CLOSED_PASS_WITH_OBSERVATIONS,857/858 sin reparar; O08/O09/O10/O12=CLOSED_PASS según cierres/ratificación vigente. O03 técnicamente validado con evidencia MSE34 SQL/58+5 pruebas, aceptación visual específica no localizada; se mantiene explícita para decisión final PO. Resto de O01–O15 conciliado sin ampliar sus criterios ni declarar G2 cerrado.

Inventario READ_ONLY DEV: snapshot11/12/2026 20:55:21.338621UTC, base gestion_documental_g2_prodclone_20261028/172.29.0.2, rolbbti_lab3005_app, REPEATABLE READ READ ONLY efectivo.61 Guías históricas confirmadas y113 NI sin relación canónica;9 relaciones nativas preservadas.55 posibles parejas por copertenencia1:1, insuficiente como prueba de correspondencia;6 Guías sin NI co-miembro y58 NI sin Guía co-miembro. Cero parejas automáticamente inequívocas acreditadas. No se identifica ausencia de NI como defecto ni se certifica su obligatoriedad. No inventario productivo. Se evalúan A/B/C sin seleccionar alternativa; regularización=PENDING_PO, ningún SP implementado ni dato modificado.

Candidato:174 rutas (101 tracked modificadas,73 nuevas):72funcionales,90pruebas,7migraciones,1manifest SQL,1documental,3harness DEV. Frente aR3:2nuevas pruebas y8rutas cambiadas,0bajas; cada delta funcional coincide con checkpoints focales. Stashes idénticos, sin aplicar ni modificar. SQL0030–0036/manifest preservados; inclusión SOURCE de harnesses no autoriza runtime/autoejecución o CI mutante.

RESULT=G2_CONSOLIDATED_CLOSURE_CANDIDATE_READY_FOR_PO_DECISION, con la custodia literal pendiente y las observaciones delimitadas en REPORT.md. G2=IN_PROGRESS;G3/G4=NOT_AUTHORIZED. ONE_INTEGRATED_RELEASE=PRESERVE. Sólo documentación y diagnóstico READ_ONLY, sin código funcional, SP, escrituras DB/storage, migraciones, campañas, V7, builds/reinicios, stage/commit/push/Enterprise/GHCR/EC2.

Checkpoint: `/home/loxi1/bbti-evidence/mse34/g2-final-historical-guia-ni-r1-20261211T210054Z`, matriz original/adjudicaciones, inventario con hashes, diagnóstico y propuesta, constancia de ratificación/custodia pendiente, fuentes, REPORT.md y SHA256SUMS.


### MSE 3.4 — Consolidación definitiva G2, D1=B y D2=PASS — 11/12/2026

Mandato BBTI_MSE34_G2_DEFINITIVE_CLOSURE_R1 y decisión expresa PO: «PO ratifica D1=B y D2=PASS. Continuar con la consolidación definitiva G2, sin desviaciones.» D1=B: regularización histórica Guía–NI DEFERRED_POST_DEPLOY, sin emparejamiento automático, SP/migración o reparación en esta release. El inventario DEV previo61Guías/113NI sin relación,9relaciones preservadas,55coincidencias de grupo y0parejas automáticamente inequívocas se conserva como diagnóstico DEV, no inventario productivo. Actuación posterior independiente con mapa explícito aprobado, simulación, idempotencia, auditoría y autorización; grupoGuiaId=guiaDocumentoId.

D2=PASS: O03=CLOSED_PASS, aceptación visual Contabilidad OC003160/OC003212 ratificada por PO. O04=CLOSED_PASS_WITH_OBSERVATIONS, preservando escenario global sin Factura ancla o con múltiples grupos no plenamente acreditado. O05=CLOSED_PASS_WITH_OBSERVATIONS con857/858sin reparar. O08/O09/O10/O12=CLOSED_PASS. O06/O07 resueltos técnicamente, O11/O13 aceptación PO preservada, O15 empaquetado SOURCE preservado y O14 diferido a BBTI_DOCUMENTAL_ASYNC_QUEUE_R1. Matriz O01–O15 final custodiada sin redefinir criterios ni borrar antecedentes.

O01=ACCEPTED_KNOWN_FUNCTIONAL_RISK y O02=ACCEPTED_KNOWN_PERFORMANCE_LIMITATION; adjudicación institucional ACCEPTED, no resueltos técnicamente, no bloqueantes por sí mismos de G2. Requerimiento posterior BBTI_DOCUMENTAL_ASYNC_QUEUE_R1. El HOLD institucional histórico y la ratificación posterior se preservan. La custodia del pronunciamiento literal de MSE Actual sigue pendiente porque no se aportó su cuerpo; no se reconstruye ni se revierte la ratificación aceptada.

Candidato preservado:174 rutas,101 tracked modificadas/73nuevas,72funcionales/90pruebas/7migraciones/1manifestSQL/1documental/3harnessDEV. Respecto al checkpoint base g2-final-historical-guia-ni-r1-20261211T210054Z cambia exclusivamente esta adenda documental; contenidos funcionales, migraciones/manifest SHA256 y stashes intactos. Los tres harnesses tests/oc-os-guia-nm/{postgres-contract,runtime-admission,coordinator-committed-fixture}.cjs siguen exclusivos SOURCE DEV, fuera de runtime y autoejecución, sin permiso de CI mutante.

Consolidación técnica/documental terminada con único pendiente de custodia literal. RECOMMENDED_G2_DISPOSITION=CLOSED_PASS_WITH_OBSERVATIONS; declaración definitiva reservada a MSE3.4 tras retorno. G3_AUTHORIZED=NO;G4_AUTHORIZED=NO. ONE_INTEGRATED_RELEASE=PRESERVE. Sin código, SP, SQL/datos/storage, pruebas/consultasDB, campañas, V7, cargas/OCR/confirmaciones, builds/reinicios, stage/commit/push/merge/cambio de rama, Enterprise/GHCR/EC2/producción.

Checkpoint: `/home/loxi1/bbti-evidence/mse34/g2-definitive-closure-r1-20261211T211220Z` con decisiones PO, matriz final, G2_FINAL_CLOSURE_REPORT.md, preparación de entrega G3 no ejecutada, diff incremental documental y SHA256SUMS.


### G3 — Integración y promoción institucional autorizadas — 11/12/2026

BBTI_MSE34_G3_INTEGRATED_PROMOTION_EXECUTION_R1 acredita G1/G2 CLOSED_PASS_WITH_OBSERVATIONS, aceptación institucional G2 y autorización de integración/publicación SOURCE, promoción Enterprise y publicación GHCR integral4/4, sin autorizaciones intermedias ordinarias. Preparación de migraciones productivas autorizada; ejecución NO autorizada. G4/EC2 no autorizados. Se preserva ONE_INTEGRATED_RELEASE.

Procedencia SOURCE: rama feat/oc-os-guia-nm-r1, base esperada54de1dcd8e9b7b94b62e7439ae817aef2f7d158b, inventario174 rutas conciliado con checkpoint histórico210054Z y delta definitivo211220Z.101trackedmodificadas/73nuevas;72funcionales,90pruebas,7migraciones0030–0036,1manifestSQL,1documental,3harnessSOURCEDEV. Se incluye el baseline54de de branding ya acreditado como antecedente, sin añadir nuevos cambios gráficos. Integración no destructiva en main y push normal; commit funcional/publicación se acreditarán en recibos posteriores, sin inventar autorreferencias SHA.

Enterprise recibirá exclusivamente el delta autorizado, excluyendo tests/oc-os-guia-nm/{postgres-contract,runtime-admission,coordinator-committed-fixture}.cjs. Sus deployment, configuración, contratos y manifest/historia propios se preservan.171 rutas elegibles de promoción no significan171 diferencias efectivas ni copia completa de SOURCE. El workflow institucional main/components=all deberá producir api-gateway,ms-auth,ms-documentos,web-admin del mismo constructor, con digests completos acreditados antes de emitir PASS G3.

SQL0030–0036 y manifest inmutables. No runner, conexión RDS, SQL productivo o nueva migración en G3; preparación desde Enterprise local para autorización posterior. No despliegue ni acceso EC2.

Se conserva matriz O01–O15 y decisiones D1=B,D2=PASS. O01 riesgo funcional aceptado yO02 limitación de rendimiento aceptada, no resueltos técnicamente; sucesor BBTI_DOCUMENTAL_ASYNC_QUEUE_R1. O03 cerrado;O04 cerrado con observación de contexto global sin ancla/múltiples grupos;O05 cerrado con857/858sinreparar;O08/O09/O10/O12 cerrados. Históricos Guía–NI diferidos postdeploy, sin automatización ni SP. Ratificación O01/O02 aceptada; original literal aún no recibido y no reconstruido. La autorización G3 es evidencia distinta, custodiada íntegra en el expediente nuevo.

Validaciones G2 se reutilizan sin campañas nuevas. Staging por inventario, verificación del índice/diff-check y checksums de promoción sí corresponden a G3. Se preparará delta para actualización posterior de la colección R3 baseline02/12, sin editar manuales ni directorios históricos y sin crear cierre G4 anticipado.

Expediente operativo: `/home/loxi1/bbti-evidence/mse34/g3-integrated-promotion-r1-20261211T213627Z`. Integración/push/constructor/workflow/digests pendientes de sus operaciones y recibos verificables. PRODUCTION=UNCHANGED.


## G3 — Publicación integrada acreditada — 11/12/2026

SOURCE funcional `f8cfc005a979531cb7565d0b47073641e7fd8268`; constructor Enterprise `a018358331b2af6dbaf384793ed762320ccf2e86`. Workflow institucional build-images.yml: [run48882338102](https://github.com/BBTI-SAC/documental-platform-bbti-prod/actions/runs/48882338102), attempt1, workflow_dispatch, SUCCESS; cuatro pasos build/push SUCCESS y cuatro índices/configuraciones consultados en GHCR.

|Componente|Índice OCI|Manifest linux/amd64|
|---|---|---|
|api-gateway|`sha256:5d6f3f809fd3db6fcd519e1df18f7d999e697ea4e7b7abb0be58eb8a50d14087`|`sha256:e5c960563737cc665c5e7aac30fed0e9bf9acd5e1c44294b44dfff061c2e5d08`|
|ms-auth|`sha256:b779bfd9d63705b5f47089953cbc6c1f28f03c2bbea6affbdf9e2be709f789e0`|`sha256:0a14aff7e01643ec8fcd39c515fb2a7e282c858a1675de5c4019e554c093319d`|
|ms-documentos|`sha256:c11211c07e4683b71945bfe8736d6e4b2ecb2a7c9dbf8dfbce9a51f42d8cf2ce`|`sha256:6957543b3bca98d7b17c3eb98eac70680aefe2ae497574c4b91bd70f6b39c083`|
|web-admin|`sha256:9b1c874fcbae18f0ec7afde23715f1cad13a2c8aa9aa8893825afde60b51eb25`|`sha256:7dd5338336fab4250ec8782b9b80f282662b1053fc4774bc58fce9e9090a7677`|

Referencia canónica: ghcr.io/bbti-sac/documental-platform-bbti-prod/COMPONENTE@DIGEST_OCI; los manifiestos linux/amd64 fueron contrastados con su configuración real. No se emplea latest como identidad de release.

Preparación prioritaria custodiada en `/home/loxi1/bbti-evidence/mse34/g3-integrated-promotion-r1-20261211T213627Z`: runbook manual G3/G4, comandos READ_ONLY y runner institucional, siete SHA256, precondiciones, backup PG18, recuperación y GO/NO_GO. Sintaxis de los tres bloques Node comprobada offline; SQL de pre/postcheck preparado, NO ejecutado en PROD. No se acredita preflight actual RDS, privilegio instalador, duración ni backup nuevo. SQL0030–0036 y manifest inmutables.

G3 alcanza publicación integrada; disposición final corresponde a MSE3.4. G4, migraciones productivas y despliegue EC2 NO autorizados. Producción sin cambios. O01/O02 riesgos aceptados, O04/O05 observaciones y regularización histórica diferida preservados. Los tres harnesses DEV permanecen sólo en SOURCE, sin ejecución automática. Esta adenda documental no cambia el constructor ni requiere otro workflow.


## Adenda propuesta — 14/12/2026 — OC/OS–Guía N:M post-deploy

Esta adenda, preparada para revisión MSE3.4, complementa los estados históricos sin borrarlos. Tras aprobar e incorporar el delta, su estado fechado prevalece para este requerimiento. No autoriza ejecución, reparación, publicación ni cierre funcional por su lectura.

G1–G3 se preservan cerrados/consolidados con sus observaciones. `G4_TECHNICAL_DEPLOYMENT=PASS`; `G4_FUNCTIONAL_ACCEPTANCE=PENDING`. SQL0030–0036 están aplicadas y acreditadas, no pendientes de reejecución. Incidencias NI mantienen abierta la aceptación. Estado técnico de despliegue recibido del mandato actual, sin nueva inspección EC2.

### Identidad del release desplegado y procedencia

|Plano|Identidad acreditada|
|---|---|
|SOURCE funcional|`f8cfc005a979531cb7565d0b47073641e7fd8268`|
|SOURCE documental anterior a esta propuesta|`fb8be0a1cce3192f40ae108df07df064ebd8b1cc`|
|Enterprise constructor|`a018358331b2af6dbaf384793ed762320ccf2e86`|
|Enterprise documental anterior a esta propuesta|`1fdaca869d5702b081b0ce21cf2b7668610b2601`|
|GHCR|run48882338102, attempt1,4/4SUCCESS,linux/amd64|

|Componente|ÍndiceOCI|Manifestlinux/amd64|
|---|---|---|
|api-gateway|`sha256:5d6f3f809fd3db6fcd519e1df18f7d999e697ea4e7b7abb0be58eb8a50d14087`|`sha256:e5c960563737cc665c5e7aac30fed0e9bf9acd5e1c44294b44dfff061c2e5d08`|
|ms-auth|`sha256:b779bfd9d63705b5f47089953cbc6c1f28f03c2bbea6affbdf9e2be709f789e0`|`sha256:0a14aff7e01643ec8fcd39c515fb2a7e282c858a1675de5c4019e554c093319d`|
|ms-documentos|`sha256:c11211c07e4683b71945bfe8736d6e4b2ecb2a7c9dbf8dfbce9a51f42d8cf2ce`|`sha256:6957543b3bca98d7b17c3eb98eac70680aefe2ae497574c4b91bd70f6b39c083`|
|web-admin|`sha256:9b1c874fcbae18f0ec7afde23715f1cad13a2c8aa9aa8893825afde60b51eb25`|`sha256:7dd5338336fab4250ec8782b9b80f282662b1053fc4774bc58fce9e9090a7677`|

Referencias de imágenes: `ghcr.io/bbti-sac/documental-platform-bbti-prod/COMPONENTE@DIGEST_OCI`; no latest. Digests recuperados del recibo GHCR verificado en G3, no reinspección del runtimeEC2. La denominación exacta del directorio de release/Compose efectivo y los IDs actuales de contenedores no fueron recuperados de un recibo local en esta consulta: no se inventan ni se trasladan desde releases anteriores. Despliegue técnico PASS comunicado por el mandato, funcional pendiente.

### Migraciones y backup ejecutados — evidencia del11/12

|Migración aplicada|SHA256 congelado|
|---|---|
|0030_oc_os_guia_nm.sql|`f2a9b4973077616b3db45c1910c3a92909700b6dda91c1bd39c2da3793b0f903`|
|0031_nm_justificaciones_invoker.sql|`0ade996a655928658abde439f6a44f35c6781d2233216db4980b8b883fb831e5`|
|0032_nm_admision_jsonb.sql|`e58e3553ee24e9f52b149099f790b05168d9d64a19636ac04a2976cf86e9ff95`|
|0033_nm_validar_documento_alias_ni.sql|`1cdefd2610e7ef3e81af824b14664838f2caf846a27091558e0d54f0bb387be8`|
|0034_nm_validar_reclamacion_alias_candidato.sql|`5ce387d5363bc315277b30b431215fa39fba0c0764050e2fa2b8e5d2b77845d7`|
|0035_nm_crear_reclamacion_alias_antecedente.sql|`f58569e9e78a9df83e0aa97426b1dc4b2b20d8d242354164f40fa6707badfd77`|
|0036_nm_admision_contextual_identidad_permanente.sql|`6d8b2b1dbad5b53951294e9d183a27f71cb95c725eb4e348bc16ecb8e344d190`|

Runner institucional desde Enterprise local, target0036, exit0; inicio22:51:39.775Z/fin22:51:45.310Z. Postcheckexit0, RDSgestion_documental, ledger24 y siete checksums coincidentes; conciliación nominal DDL56/56 (17índices,27triggers,5tablas,7vistas), no certificación universal de todos los estados futuros. Evidencia histórica leída, no conexión RDS de esta edición. SQL aplicado y manifest no se modifican.

Backup pre0030:1.236.482bytes, SHA256`197afac68a2e383d91f39533a114d2958728e67acacec417612dd2cf6bfe9d1f`, TOC/lectura completaPASS. Registro inicial catalogValidationPENDING complementado por BACKUP_CATALOG_RECONCILIATION.json146/146PASS; ambos originales preservados. No restauración productiva acreditada. Ese respaldo es del11/12, no un respaldo fresco para reparar datos del14/12 ni permiso para perder cambios posteriores.

### Arquitectura y contratos

Para documentos nativos el contrato se identifica por `nm_contrato` persistido, no por el nombre original ni por una bandera libre del cliente. OC/OS y recepciones tienen maestro versionado donde corresponde; Guía compartida conserva un único maestro documental y varias distribuciones contables justificadas. La NI se vincula a su Guía mediante relación canónica y no admite versiones. La recepción SIN_FACTURA conserva identidad propia sin inventar una Factura organizadora.

Rutas maestras: `documentos/OC_OS/EMPRESA/...` y `documentos/RECEPCIONES/EMPRESA/...`, sin periodo contable (NULL). Distribución contable: `documentos/AAAA/MM/EMPRESA/...`, periodo derivado de la Factura y justificaciones del grupo; no recalcular el periodo maestro eligiendo una Factura arbitraria. Los literales exactos de nomenclatura y contratos siguen en SQL0030–0036 congelados y resolutores SOURCE; esta adenda no crea patrones nuevos.

Reutilización: carga_operaciones/P3, reclamación, reserva durable, materialización antes del commit final, CAS, relación Guía–NI/consumo y planificación durables, ejecución NAS institucional postcommit. Disponibilidad NAS, finalización de trabajo y autorización DELETE son dimensiones separadas. Permanencia de propiedad física y evidencia aditiva no se omiten para recuperar un conflicto. TEMP/OCR y flujos legacy legítimos se preservan.

### Incidencias y aceptación

IncidenciaA: reconciliación sin cambios exige exclusión física del destino; PostgreSQL real reproduce `55P03 / NM_DESTINO_EN_OPERACION_EXTERNA`. IncidenciaB: la materialización anterior puede reservar un destino contable para un documento nativo; la posterior distribución N:M entra en conflicto con ese propietario permanente: `23505 / NM_DESTINO_PERTENECE_A_OTRA_IDENTIDAD`, reproducido con PostgreSQL real. Reserva22 productiva: propietarioARCHIVADO/CUSTODIA_CONTABLE/nm_contratofalse; reserva24: propietarioARCHIVADO/MAESTRO_RECEPCION/nm_contratotrue, según evidencia comunicada en mandato. Son identidades distintas: no fusionar, liberar ni borrar reservas.

Se preservan las limitaciones: se acreditan por MSE3.4 dos POST al endpoint histórico `/api/v1/documentos/recuperacion-almacen/526/archivos/519/confirmar`, 11/12/2026 a18:24:34 y18:24:42 PET, ambos HTTP500/SQLSTATE23514. La creación de reserva22 coincide con la primera petición; no se dispone del nombre exacto de la restricción ni de los códigos originales de los dos409 posteriores. La colisión23505 fue reproducida enDEV; no se sustituye por ella el mensaje histórico no recuperado.

### Observaciones O01–O15 preservadas

|Observación|Estado conciliado|Evidencia y límites|
|---|---|---|
|O01|ACCEPTED_KNOWN_FUNCTIONAL_RISK|Ratificación MSE Actual comunicada en mandato actual y PO; supera HOLD institucional previo. Causa exacta no acreditada; no resuelto técnicamente. Custodia del pronunciamiento literal aún pendiente.|
|O02|ACCEPTED_KNOWN_PERFORMANCE_LIMITATION|Ratificación institucional comunicada;40–46,5s observados, sin mejora técnica declarada. Continuidad BBTI_DOCUMENTAL_ASYNC_QUEUE_R1.|
|O03|CLOSED_PASS|D2=PASS y aceptación visual ratificada expresamente por PO en mandato definitivo: Contabilidad OC003160/OC003212. Evidencia técnica previa preservada, sin repetir pruebas.|
|O04|CLOSED_PASS_WITH_OBSERVATIONS|Adjudicación MSE3.4 del10/12 y aceptación visual PO OC003160/OC003212 comunicadas por PO en esta actuación. El checkpoint citado conserva O04=EVIDENCE_PENDING, sin pronunciamiento posterior separado. Contexto global sin Factura ancla o con múltiples grupos no completamente acreditado; no PASS integral de ese residual.|
|O05|CLOSED_PASS_WITH_OBSERVATIONS|Cierre durable g2-o05-final-closure-r1-20261211T203249Z.857/858 NO_REPAIRED; clave raíz histórica sigue discrepante. No reabrir.|
|O06|RESOLVED_OFFLINE_PRESERVED|Corrección de siete expectativas aprobadas,25 pruebas Documentos previas y artefactos del expediente; no se reejecutan ni se atribuyen a cambios funcionales.|
|O07|RESOLVED_TECHNICAL_PRESERVED|40 pruebas/typecheck Gateway previos, fixtures AxiosHeaders; sin cambios nuevos o repetición.|
|O08|CLOSED_PASS|Cierre g2-o08-final-closure-r1-20261211T200830Z, PO y snapshot final; relaciones y grupo compartido preservados.|
|O09|CLOSED_PASS|Consolidación g2-o09-existing-evidence-consolidation-r1-20261211T203819Z, entrada FE09 aceptada y matriz original conciliada.|
|O10|CLOSED_PASS|Estado ratificado expresamente por mandato actual. Se conserva el límite de los informes anteriores sobre V4/V5/V6 del mismo mes; no inventar una nueva prueba física multimes ni reabrir campaña.|
|O11|PASS_PO_PRESERVED|«PASS visual NI» previo y tarjeta vacía NI posterior aceptada, checkpoint almacen-ni-empty-card-ux-r1-20261211T175103Z.|
|O12|CLOSED_PASS|Mandato actual; builds finales previos y posteriores pertinentes: O08 Documentos/Web; O05 sólo Documentos. Sin código posterior en esta consolidación; no nuevo build requerido por documentación.|
|O13|PASS_PO_HEADER_PRESERVED|Encabezado/layout C07 aceptados PO; no ampliar ese PASS a otros escenarios fuera de evidencia.|
|O14|DEFERRED_POST_DEPLOY|BBTI_DOCUMENTAL_ASYNC_QUEUE_R1; validación transaccional y trabajo físico durable como problemas distintos. No implementado ni autorizado en esta actuación.|
|O15|PASS_SOURCE_PACKAGING_PRESERVED|PACKAGING.md R3: manifest incluido y tres harnesses sólo SOURCE DEV, excluidos de runtime/autoejecución. No autoriza CI mutante ni promoción. Stashes preservados.|

D1=B: regularización histórica Guía–NI diferida postdeploy, sin emparejamiento automático ni SP; D2=PASS ratificaO03. No inferir parejas desde co-membresías. O01/O02 aceptados institucionalmente, no resueltos; la custodia literal del pronunciamiento original continúa pendiente sin reabrir adjudicación. Estados deG3/G4noautorizados en recibosG2 y matriz antigua son fronteras históricas, superadas por autorizaciones posteriores, no vigentes para negar operaciones ya ejecutadas. Esta adenda no concede nuevas autorizaciones.

Evidencia durable: `/home/loxi1/bbti-evidence/mse34/`, checkpoints G2definitivo211220Z, G3integrado213627Z, backupG4pre0030-20261211T224959Z, SQLG4-20261211T225138Z, NI-R1-20261211T235646Z y NI-R2-20261214T133358Z. Esta consolidación no repite consultas/pruebas ni acciones de aquellos expedientes.

### Alcances separados — resolución D01

A. **RECOVERY actual OC/OS–Guía N:M (G4):** defectos A/B, prevención del cruce legacy/nativo y tratamiento de reservas existentes sólo cuando se autorice expresamente. Esta actuación documental no inicia corrección ni autoriza tocar22/24 o reintentar361. La aceptación funcional del requerimiento actual continúa PENDING.
B. **Siguiente requerimiento NORMAL de recuperación documental integral:** actuación distinta, pendiente y no iniciada. Su alcance y autorizaciones se definirán en su propio mandato; no se le trasladan por inferencia los defectos A/B, las reservas22/24 ni el cierre de esteG4.
C. **BBTI_DOCUMENTAL_ASYNC_QUEUE_R1:** requerimiento independiente/diferido para los riesgos y limitaciones aceptados O01/O02/O14; no se implementa ni se absorbe en A o B.
D. **Regularización histórica Guía–NI:** diferida conforme D1=B, sin emparejamiento automático, SP o ejecución masiva. No se activa por A, B o C.

No fusionar expedientes ni anticipar autorizaciones. MSE3.4 dirige la recuperación actual; PO conserva reglas funcionales y aceptación. No nuevos gates ni reapertura deG1–G3/O01–O15.


### Identidad histórica EC2 — fuente diferenciada D03

MSE3.4 comunica como referencia de continuidad la release `integrated-48882338102-a0183583-r1`, proyectoCompose `docker` y activación11/12/2026. **No se recuperó el recibo original local de despliegue/runtime** que corrobore por sí mismo ese nombre/proyecto/activación: se registran como información institucional recibida, no inspección directa ni prueba independiente. No se deduce una ruta absoluta de release ni IDs actuales de contenedores.

Sí se corroboran localmente, con registros anteriores independientes del mandato nuevo: runGHCR48882338102 y constructor`a018358331b2af6dbaf384793ed762320ccf2e86` (recibos G3 de Git/GHCR), Enterprise documental`1fdaca869d5702b081b0ce21cf2b7668610b2601` (publicaciónG3 y HEADlocal) y aplicaciónRDS0030–0036 del11/12 (runner/postcheckG4). Esto no acredita automáticamente checkout/imágenes/configuración actuales deEC2. G4técnicoPASS es el estado institucional recibido; funcionalPENDING.

### Secuencia institucional y límite de esta consolidación — D04

`SOURCE → Enterprise → GHCR → EC2 → aceptación funcional PO → cierre documental definitivo`.
La consolidación intermedia de propuestas puede preparar conocimiento durante RECOVERY; no certifica la aceptación pendiente ni equivale al cierre documental final. Instalación de propuestas, publicación Git, sincronización documentalEC2, instalaciónR3, recepción/indexación y dictamen final se acreditan como operaciones separadas. No están ejecutadas por esta revisión.

Cuando se autorice sincronización documentalEC2, delimitar commits con delta exclusivamente documental y fast-forward permitido; preservar configuración/overrides e identidad del runtime antes/después. Esa sincronización no reconstruye/publica imágenes, no pull/recreate ni reinicia servicios y no ejecuta SQL. Una anomalía se conserva y escala; no rollback automático de imágenes ni reconciliación de datos por sincronizar documentación.


## Adenda focal — 14/12/2026 — Corrección integrada N:M en DEV, sin publicación

Acción BBTI_MSE34_NM_INTEGRATED_CORRECTIVE_IMPLEMENTATION_R1 y continuidad R2. SOURCE base/main `91e57812a0e027b9ccd68a9fdf3637188cdd953b`, rama única `fix/nm-integrated-corrective-r1`, código sin commit/push. Stashes institucionales preservados. No modifica el constructor Enterprise ni las imágenes productivas existentes.

C01: 0037 aplicada sólo en DEV por runner institucional con autorización PO específica, SHA256 `51a54274d5a7f5327e9108de22038fc5089f552d1d72dcf8ab5aef93e486885b`. Conserva OID/owner/ACL/atributos; 0030–0036 inmutables. Reconciliación no-op estabilizada por anclas y rowlock compartido; validación obligatoria; modificaciones efectivas siguen exigiendo exclusión física, relectura y CAS. PostgreSQL real acredita no-op bajo operación externa/PROCESANDO sin revisión/evidencia extra, conflicto real55P03 y snapshotRR obsoleto40001.

C02/C03: identidad nm_contrato persistida separa recuperación histórica/nativa; no se ofrece validación legacy a candidatos nativos. La ruta histórica redirige nativos al coordinador existente conservando operación/archivo/documento/OCR/contexto/revisión/confirmación. Custodia maestra preparada o confirmada sólo se admite por identidad persistida completa; materializador histórico rechaza nativos incluso si el caller omite o falsea la proyección. grupoGuiaId=guiaDocumentoId. NI recupera la Guía reservada, admite selección explícita compatible y crea la relación faltante en el commit; revalida pertenencia antes de I/O y dentro del commit. Procedencia NI inmutable, sin emparejamiento por semejanza ni versiones nuevas de NI.

C04: observabilidad compartida en entradas nativas e histórica Almacén: requestId acotado, SQLSTATE, códigoNM sanitizado, procedencia y recuperabilidad. Sin SQL, argumentos, credenciales ni contenido documental. C05: propuesta separada para autorización posterior; no libera/reasigna propietarios por hash, tamaño, ausencia física o FKsNULL. PostgreSQL DEV prueba replay propio y rechazo23505/23514; estado dual sintético preservado. La corrección no repara automáticamente reservas productivas22/24 ni permite reintentar361.

C06: campañas finales disjuntas: 38/38 en5suites R2 +59/59 en4suites afectadas +66/66 en4suites TEMP (163/163 en13suites); otras suites previas válidas se conservan sin sumarlas a ese subtotal. Typecheck exit0 y build TypeScript aislado exit0, sin sobrescribir dist activo. Pruebas reales PostgreSQL y almacenamiento simulado diferenciadas de prueba física DEV autorizada. Fixture físico propio: expediente878, principal267/documentoOC873, Factura contextual874, grupo322; dos PDFs nuevos, Guía875/archivo822/carga653/reserva181 y NI876/archivo823/carga654/reserva182, grupoGuiaId875. R2 cuentaDEV45c5e83f071c47dc00ea3b924b98828e/data-prod, distinta de PROD; NAS192.168.0.198/GESTION-DOCUMENTARIA/_DEV_DOCUMENTAL_PLATFORM. Maestros RECEPCIONES sin periodo y distribuciones por Factura2026/04; identidad/tamaño/SHA256 y lectura institucional PASS.4PUTR2,4PUTNAS,4rename sin reemplazo,0DELETE. Reintentos sin nuevas escrituras físicas, objetos técnicos/maestros R2 y NAS conservados, auditoría y propietarios durables. NASVERIFICADO con trabajoBLOQUEADO por falta de autorización DELETE; no se inventa COMPLETADO ni eliminación acreditada.

Expediente: `/home/loxi1/bbti-evidence/mse34/nm-integrated-corrective-implementation-r1-20261214T153053Z/`. Custodia intentos fallidos y correcciones del instrumento (usuarioSMB por defecto institucional, correlationIdnull, esModuleInterop del tsconfig), sin instalaciones/configuraciones alteradas. Código DEV no activado en servicios: el build aislado no sustituye dist; activación T2 posterior requiere coordinación PO. Sin Enterprise/GHCR/EC2/RDS productivo, commits/pushes, reinicios, reparación22/24 o reintento361. G4_FUNCTIONAL_ACCEPTANCE=PENDING; validación funcional PO no ejecutada. No se inicia NORMAL/ASYNC_QUEUE/PERFORMANCE ni regularización histórica masiva.

### Adenda focal — 14/12/2026 — F01–F06, continuación funcional correctiva

Acción `BBTI_MSE34_NM_FINAL_FUNCTIONAL_CORRECTIVE_R1`. Base local correctiva `9870287edb244fc30e699c0cbb70c84a43c2495b`, misma rama `fix/nm-integrated-corrective-r1`; incremento sin commit ni publicación. La activación anterior y la aceptación PO posterior se conservan en sus recibos: este apartado no sustituye los resultados históricos de C01–C06.

F01: las Facturas con custodia contable N:M original confirmada se distinguen de maestros de recepción y de legacy real. La versión reserva `CUSTODIA_CONTABLE`, período de Factura y grupo canónico antes de copiar, comprobando actor/workspace, empresa/cliente, expediente, principal, período y ruta SQL. Mantiene la planificación exacta antes del COMMIT y el postcommit existente. No convierte documentos Factura en maestros ni omite `NM_PLAN_VERSION_SIN_CUSTODIA`.

F02: continuación tipada de la misma materialización residual, sin cambiar `nm_contrato=false`, contexto reservado, UUID, clasificación o propietario P4. Replay exige identidad completa; sólo se admite planificación DIRECTA con procedencia original contable N:M, archivo/versionado/punteros, ruta/período y dueño exactos. SQL vigente admite esta fuente contable DIRECTA sin exigir el indicador nativo del maestro; no requiere nueva migración. Proyección SELECT READ_ONLY de828/835 comprueba admisión del estado final propuesto y rechazo de procedencia contradictoria; no equivale a ejecutar ni confirmar esos archivos. Recuperación real de828/835 y cualquier modificación de187/194 siguen HOLD, pendiente de autorización específica.

F03: el constructor del payload ya conserva serie/número del formulario; no se acredita que el primer formulario668 estuviera completo. El mismo modal incorpora validación previa de Guía (serie, número, emisión, RUC emisor) y NI (número, emisión), contemplando los aliases GUIA/GUIA_REMISION. No altera OCR, ceros iniciales ni validación backend. F04: NI desde fila y recuperación reutiliza Guía persistida, sin selector de sustitución. SQL0030 exige Guía/reclamación al crear NI; no se fabricó una huérfana ni se añadió un selector para un estado nativo inválido. Una eventual asignación histórica sin Guía exige contexto funcional legítimo y adjudicación, no una reasignación implícita.

F05: corroboración DEV READ_ONLY de15 documentos/19 archivos; grupos324/325 con7/5 distribuciones; Guía882 compartida, relaciones explícitas882→883,886→887 y890→891, sin versiones NI ni asociación activa duplicada. Factura885 conserva clave canónica `BBTEC|FACTURA|20511914125|F001|86972`; cada grupo324/325 tiene un snapshot, importes301.68/800 y pagos0. Se verificaron34 rutas NAS (30 lecturas independientes nuevas,4 pruebas previas coincidentes reutilizadas), sin mutaciones remotas. La aceptación visual/económica PO se recibe del mandato; no se repitieron cargas ni pagos.

F06:80/80 Jest en10 suites focales,5 archivos Node PASS con6 casos nuevos de campos obligatorios y4 de contexto NI comprobados también individualmente; no sumar suites solapadas al subtotal previo163. Typecheck BE/Web PASS y builds aislados TypeScript/Next webpack PASS. Consultas nuevas validadas con controlador PostgreSQL institucional en READ_ONLY,16 contextos negativos rechazados y2 proyecciones residuales; no hubo prueba de COMMIT mutante de la recuperación ni aceptación física de V2 Factura. SQL0030–0037 y manifest de migraciones sin cambios. T2 se observó sin listener; no se arrancó, compiló canónicamente ni reinició. T1/T3/T4 y `.next` activo preservados; los builds sólo escribieron en `/tmp`. Primeros intentos de build aislado fallidos por invocación/configuración efímera preservados, sin instalar dependencias ni cambiar configuración persistente.

Custodia incremental: `/home/loxi1/bbti-evidence/mse34/nm-integrated-corrective-implementation-r1-20261214T153053Z/final-functional-r1-20261214T224900Z/`. Activación canónica y recuperación828/835 requieren autorizaciones separadas. Sin DELETE, escrituras reales R2/NAS, cambios SQL, commit/push, Enterprise/GHCR/EC2 o producción. `G4_FUNCTIONAL_ACCEPTANCE=PENDING`; `ONE_INTEGRATED_RELEASE=PRESERVE`.

### Continuación integrada — 15/12/2026 — preflight R5, B03/B04

Misma acción `BBTI_MSE34_FACTURA_VERSION_CONTROLLED_RECOVERY_PREFLIGHT_R1`, rama y HEAD correctivos. PO restableció el contenedor PostgreSQL DEV existente, sin recreación ni migración. Codex corroboró la conexión READ_ONLY a172.29.0.2/gestion_documental_g2_prodclone_20261028/bbti_lab3005_app, reservas187/194 completas sin cambios, propietario P4 único, originales825/834 actuales y candidatas828/835 sin confirmar, sin lease/intento DELETE ni locks físicos/transacciones activas en el snapshot. No se convierte esa observación puntual en garantía de quiescencia futura.

B04: el listado exigía OCR para identificar incluso una candidata de versión ya dirigida y vinculada a la propia Factura confirmada; resultaba VALIDAR_MANUAL y la UI deshabilitaba Editar. La proyección ahora admite únicamente continuación de FACTURA confirmada del grupo autorizado con versionAdjunta persistida, archivo subido/no actual, procedencia `upload_version_candidata`/`UPLOAD_VERSION_CANDIDATA`, empresa/cliente/workspace concordantes, destino explícito idéntico y clave fiscal canónica íntegra. Metadata comercial contradictoria, destinos ambiguos/ajenos, archivo ya versionado o sin identidad acreditable no habilitan esa vía. Provisionales sin OCR y la recuperación con OCR conservan su contrato. No es detección de duplicidad sin OCR.

Se reutiliza el botón y endpoint existentes Agregar versión; el writer revalida el mismo listado bajo su transacción y mantiene F01/F02, CAS, custodia y propietario permanente. No crea upload/OCR/documento/reserva alternativa para acceder a la acción. La UI muestra que continúa el mismo archivo, en lugar de exigir OCR a la candidata ya identificada. El cuerpo de esta acción ordinaria conserva su tipoVersion `evidencia` y contexto explícito; no altera la identidad ni el número de versión. No se habilita Editar ni se añade pantalla o endpoint.

Validación focal:85/85 Jest en4suites,20/20 casos Node Web, typechecks y builds aislados BE/Next webpack PASS. El código propuesto consultó los datos reales en READ_ONLY:828→878 y835→884 devuelven IDENTIFICADO/AGREGAR_VERSION, OCRNULL, sin modificar los testigos. Es una prueba de proyección, no una confirmación ni aceptación PO de V2. La activación canónica se prepara con puerto libre, build institucional y comparación SHA256 de dist, reutilizando el arranque T2 que exige DELETE documental false/false y conserva CSVtrue; su ejecución y resultado efectivo se acreditan en el recibo de continuación. Web nativo DEV consume el cambio mínimo por su mecanismo habitual; no se sobrescribió su .next con un build canónico activo.

Expediente de continuidad integrado: `final-functional-r1-20261214T224900Z/controlled-recovery-preflight-r1-20261214T232105Z/continuation-r5-20261215T135902Z/`, bajo el mismo padre. Se conservan los recibos NO_GO históricos R4 y la observación del respaldo que ya contenía los flagsfalse. Política efectiva documental sin DELETE, CSV independiente, SQL0030–0037 inmutable, sin nuevas migraciones, commit/push o producción. Recuperaciones reales828 y835 siguen HOLD hasta autorización explícita y secuencial posterior. `G4_FUNCTIONAL_ACCEPTANCE=PENDING`.
### Adenda focal R6 — favicon institucional — 15/12/2026

Se integra la sustitución de `apps/web-admin/src/app/favicon.ico` por los bytes institucionales de `public/favicon.ico`, ya presente al retomar la actuación. SHA256 común: `8f747692e4c46623a1794a8e57e14e3c7f00a21f9adbb507a459ee6ce68bcad7`. La URL exacta de icono emitida por `/login` fue comprobada: HTTP200, image/x-icon,14135 bytes, hash coincidente. Los cuatro assets públicos PO permanecen íntegros; no se cambió layout ni se reinició Web. Aceptación visual de pestaña pendiente PO. Inventario diferenciado: doce archivos N:M anteriores + favicon + nota de continuidad. Detalle y pendientes en `docs/31-governance/NM_R6_FAVICON_CONTINUITY_2026-12-15.md`. Recuperaciones828/835 no repetidas, reservas187/194 preservadas, aceptación funcional835 pendiente; validaciones funcionales y Git asumidas por MSE3.4/PO. Sin DELETE, migraciones ni producción. `G4_FUNCTIONAL_ACCEPTANCE=PENDING`.

### Cierre documental integrado MSE3.4 — 15/12/2026

ACTION=BBTI_MSE34_INTEGRATED_DOCUMENTARY_CLOSURE_R1. RESULT=DOCUMENTARY_CLOSURE_PASS_WITH_OBSERVATIONS. SOURCE: fix/nm-integrated-corrective-r1 /9870287edb244fc30e699c0cbb70c84a43c2495b; main91e57812a0e027b9ccd68a9fdf3637188cdd953b. Enterprise de referencia:ec682734e900a6de17d7f3ab0abfba9fdd8e55c0, sin modificación. Se consolidan C01–C06, F01–F05, B01–B04/R5/R6 y CF01–CF05 en el [legado integral](LEGADO_INTEGRAL_CONTINUIDAD_MSE34_BBTI_2026-12-15_R1.md).

Inventario de entrada:20 archivos (15 modificados y5 nuevos). Cierre:21 por el legado nuevo; se conservan todos los anteriores. Snapshot y hashes completos externos incluyen archivos nuevos. No usar git diff --stat como inventario completo. No hay cambios funcionales o SQL por esta edición.

0037 DEV aplicada por runner; SHA25651a54274d5a7f5327e9108de22038fc5089f552d1d72dcf8ab5aef93e486885b, OID/propietario/ACL/search_path conservados.0030–0036 están congeladas y aplicadas en PROD según antecedentes.0037 PROD permanece pendiente de autorización y preflight.

C01: no-op estable con anclas. C02: aislamiento legacy/nativo. C03: recuperación de identidad reservada. C04: observabilidad sanitizada. C05: propiedad permanente y reparación separada. C06:163/163 Jest en13 suites disjuntas, PostgreSQL real/concurrencia y físico DEV (4PUT R2,4PUT NAS,4rename,0DELETE). F/R5 posteriores:85/85 Jest en4 suites y20/20 Node Web, con solapamiento; no sumarlos automáticamente. Typechecks/builds acreditan sus snapshots, no el Gateway/CF04 posterior por herencia. CF04:13/13/typecheckWeb/diff PASS comunicados por MSE, sin log adjunto. No se localizó el log de ejecución de la suite Gateway CF01; sus cinco casos y contrato están presentes, sin inventar PASS.

Recuperación real835→828 acreditada, sin replay.828/doc878/grupo323/reserva187 conserva825V1,828V2,UUID/clasefalse/P4/P5DIRECTA;835/doc884/grupo324/reserva194 conserva834V1,835V2 y su propiedad. NAS828:225061bytes/SHA c9a3c626a2592caeb9326d9fdbc815f6ebb7da2a1b8fc6acb0ea3a0ce762db5d; NAS835:221024bytes/SHA9ebcd4f38af75965355ab0e8dc152a12c7f7de4117465c4f2f6467732e5e6a3f. R2 técnico/semántico preservados, cero DELETE. La disponibilidad NAS es independiente de COMPLETADO.

PO aceptó828 previamente y ahora responde PASS para835, favicon y nueva FacturaV2 preventiva. Identificadores y postcheck específico de esa nueva prueba no fueron aportados; no se convierte su aceptación en validación técnica independiente ni productiva.

CF01 conserva409 NM sanitizado sin convertir500 por coincidencia de código. CF02 registra NM_ADMISSION_CONFLICT con contexto/requestId/SQLSTATE/constraint filtrado. CF03:NI674/Guía892/grupo324/000009939 PASS_PO posterior, sin causa histórica del500/409 determinada. CF04 muestra identidad de Guía sólo lectura, sin selector/payload/HTTP nuevo; PO CONFORME para GuíaE001-0004161/896, SOLTRAK/RUC20511914125, NI000009940/op676/doc897/file848; confirmaciónb77ba7cb-ba5b-4d9e-b8b0-20be01a0eb81 y request4bc9502a-84f1-4716-bea8-52cf9fbb646f. CF05 CLOSED_PASS_WITH_OBSERVATIONS:25P01 ROOT_CAUSE=NOT_DETERMINED; TmpRepository preserva error original y sesiones inciertas fail-closed. No supresión de advertencias ni relación causal acreditada con NI.

Observaciones:82845.904s now→HTTP,38.011s P5→HTTP, CLAIM NAS8ms después y primera verificación1.242s después del CLAIM; no medición causal de COMMIT o inicio del request. Respuesta HTTP con storage_key técnico anterior frente a DB/física semánticos. Respaldo env ya false no prueba el estado anterior. Favicon institucional SHA8f747692e4c46623a1794a8e57e14e3c7f00a21f9adbb507a459ee6ce68bcad7 servido por URL HTML exacta/200/image-x-icon/14135bytes; assets PO preservados.

DEV conserva R2_NAS_DEV_DELETE_ENABLED=false y R2_NAS_DEV_DELETE_NEW_CONFIRMED=false; CSV independiente. Arranque T2 protegido existente referenciado en legado, sin nuevos PID/timers/servicios. NI526/file519/op361/reservas22/24 fuera de alcance, sin reparación/reintento. Recuperación integral futura, regularización histórica Guía–NI y PERFORMANCE/ASYNC_QUEUE separados; DA01–DA08 son propuestas, no implementación.

R3: diez manuales reconciliados, nueve actualizados por adendas y08 preservado. Inventarios, diffs, hashes y ZIP para Bibliotecario en el expediente; recepción/indexación requieren recibo. SOURCE→Enterprise→GHCR4/4→EC2 exige autorización MSE Actual y cierre Git MSE3.4/PO. No commits/digests futuros inventados. Rollback de imágenes condicionado a esquema y estado; COMMIT incierto se concilia READ_ONLY antes de reintentar, sin restore automático. Este correctivo no está publicado ni desplegado por esta acción.

G4_FUNCTIONAL_ACCEPTANCE=PENDING_INSTITUTIONAL_CONSOLIDATION; PRODUCTION_CLOSURE=NO; PROMOTION_AUTHORIZED=NO.

Expediente: `/home/loxi1/bbti-evidence/mse34/integrated-documentary-closure-r1-20261215T160315Z`. RETURN_RECEIPT, matriz de cobertura, inventario completo, delta R3, MANIFEST.sha256 y paquete Bibliotecario constituyen la custodia actual. Los recibos previos mantienen estados históricos; esta adenda supera exclusivamente los pendientes acreditados por evidencia posterior.

## MSE 3.4 — Validación final SOURCE 2026-12-15 R1

ACTION=BBTI_MSE34_FINAL_SOURCE_VALIDATION_R1

### Identidad del candidato

- Rama: fix/nm-integrated-corrective-r1.
- HEAD base: 9870287edb244fc30e699c0cbb70c84a43c2495b.
- Inventario previo a la adenda: 21 archivos.
- Cierre documental Codex: ACCEPTED_WITH_OBSERVATIONS.

### Validación técnica definitiva

| Componente | Pruebas | Typecheck | Build |
|---|---:|---|---|
| API Gateway | 129/129 | PASS | PASS |
| MS Documentos | 302/302 | PASS | PASS |
| Web Admin | 33/33 | PASS | PASS |
| Total | 464/464 | 3/3 PASS | 3/3 PASS |

- Jest: 28 suites satisfactorias.
- Node: 33 pruebas satisfactorias.
- Git diff --check: PASS.
- Build Web aislado mediante invocación directa de Next.js con Node.
- Intento anterior mediante pnpm abortado para preservar dependencias SOURCE.
- Sin reinstalación de dependencias ni reinicio de servicios.
- Sin intervención sobre el directorio .next activo.

### Postcheck preventivo Factura V2

Base DEV: gestion_documental_g2_prodclone_20261028.

Consultas ejecutadas mediante transacciones READ ONLY.

Las reservas históricas 187 y 194, correspondientes a los archivos
828 y 835, conservan CUSTODIA_CONTABLE y nm_contrato=false.
Ambas presentan NAS VERIFICADO y trabajo REINTENTABLE.

La clasificación histórica se preserva conforme al contrato
de recuperación. No se autoriza reclasificación.

No se identificó una nueva reserva de Factura V2 posterior
al correctivo preventivo en las consultas realizadas.

PREVENTIVE_IMPLEMENTATION=PASS
AUTOMATED_REGRESSION=PASS
NEW_FACTURA_V2_PERSISTENCE_POSTCHECK=NOT_ACCREDITED

La observación debe permanecer explícita para MSE Actual.
No constituye evidencia de fallo del correctivo preventivo,
pero tampoco acredita su ejecución física en una nueva V2.

### Observaciones y restricciones

- CF05: CLOSED_PASS_WITH_OBSERVATIONS.
- Causa histórica de advertencia 25P01: NOT_DETERMINED.
- Causa del rechazo histórico NI: NOT_DETERMINED.
- Reparación productiva NI526/archivo519/operación361:
  acción independiente, no autorizada por este cierre.
- Preservar protección DELETE documental DEV.
- No modificar migraciones acreditadas.
- No repetir campañas ya acreditadas sin nueva evidencia.

### Custodia de evidencia

Expediente:

~/bbti-evidence/mse34/integrated-documentary-closure-r1-20261215T160315Z/mse-final-validation/

### Adjudicación

FINAL_TECHNICAL_VALIDATION=PASS
FINAL_SOURCE_REVIEW=PASS_WITH_OBSERVATIONS
CODEX_NEW_INTERVENTION_REQUIRED=NO

Commit, integración SOURCE main, push y promoción institucional
permanecen pendientes de sus respectivas acreditaciones.

ONE_INTEGRATED_RELEASE=MANDATORY

Esta adenda no constituye autorización de despliegue ni
aceptación funcional productiva.


## Estado vigente — 15/12/2026 — consolidación local MSE3.5

Esta adenda posterior conserva los antecedentes y supera exclusivamente estados anteriores expresamente contradichos por la evidencia citada. Se aplica localmente por autorización PO/MSE3.5; no implica publicación Git ni cierre integral G4.

- SOURCE funcional: `e8fd19d3f0bbbb755dad5b2e47e281e7fc74675e`.
- Enterprise constructor: `b8bc77df15c621ca4c93eaa967ee9b0f6c99bc0f`.
- GHCR: run `49619614078`, attempt 1, job `152811021580`, cuatro imágenes integradas.
- EC2: `integrated-49619614078-b8bc77df-r1`, desplegada por MSE3.5/PO; salud técnica y reapertura CLOSED_PASS recibidas y preservadas.
- SQL0037 PROD CLOSED_PASS; ledger 25/25. SHA256 congelado `51a54274d5a7f5327e9108de22038fc5089f552d1d72dcf8ab5aef93e486885b`. No reaplicar migraciones por leer esta adenda.
- F01 nueva Factura V2 ACCREDITED_PASS; NAS físico 6/6 PASS. El testigo denominado «153» es canónicamente grupo153, expediente3, OC003071, Factura documento530; V2 actual archivo524. Esto aclara la identidad y no crea un expediente153.
- Postcheck observado: Git EC2 limpio, HEAD exacto, cuatro imágenes efectivas PASS, contenedores running y restartCount=0; siete hashes originales coincidentes.
- El HOLD histórico en COMPOSE_PRECEDENCE fue superado mediante la continuación READ ONLY del 15/12/2026 22:38 UTC. Resultado instrumental PASS; adjudicación MSE3.5 CLOSED_PASS_WITH_OBSERVATIONS. Cierre institucional G4 pendiente de publicación y custodia documental.

Los estados históricos «0037 PROD pendiente», «nueva V2 NOT_ACCREDITED» o «release no activada» permanecen en sus snapshots como antecedentes, pero quedan superados para estos testigos por las evidencias posteriores. No se extrapola ese progreso a otros documentos o incidencias.

### Observaciones y límites preservados

Recuperaciones828/835 y reparación NI361: no repetir ni extender. Sus antecedentes, autorizaciones y observaciones permanecen en los expedientes originales. Las causas históricas de25P01 y del rechazo NI no se dan por resueltas por este cierre documental. CF05 conserva CLOSED_PASS_WITH_OBSERVATIONS. Recuperación histórica Guía–NI, PERFORMANCE/ASYNC_QUEUE y propuestas DA01–DA08 siguen separadas y no se activan.

DELETE permanente contable NUEVOS y CSV son políticas independientes. La comprobación final acredita la configuración efectiva, pero no sustituye la verificación individual previa a DELETE ni acredita por sí sola una eliminación física. Preservar cortes, contextos, confirmación durable, integridad, exclusión, auditoría y verificación independiente antes de DELETE. No cambiar configuración, credenciales ni datos para obtener un PASS.

SOURCE contiene los recursos gráficos canónicos. GRAPHIC_ROOT_CAUSE=CLOSED_PASS; SOURCE_ASSET_CHANGE_REQUIRED=NO; GRAPHIC_ACTIVATION=DEFERRED_BY_PO; NEXT_INTEGRATED_RELEASE_INCLUSION=MANDATORY. Cuatro recursos se concilian sólo en el árbol local Enterprise: public/favicon.ico, icon.svg, logo.svg y logo-dark.svg. Esa futura promoción incluye recursos funcionales y no puede calificarse como exclusivamente documental. Git sync por sí solo no altera recursos embebidos en imágenes.

No hay commit, push, workflow, despliegue, reinicios, migraciones, acceso productivo ni operaciones físicas en esta consolidación. MSE3.5 adjudicará y dirigirá publicación posterior. Bibliotecario: paquete custodiado; recepción/indexación requieren recibo efectivo. No crear colecciónR4.

### Control preventivo de promoción acumulada

El inventario histórico36/36 conserva su validez dentro de aquel universo. La omisión gráfica procede de cuatro recursos ya presentes en el baseline funcional SOURCE, fuera del delta correctivo incremental. La siguiente promoción debe conciliar baseline funcional acumulado más delta, con conjuntos requeridos por el producto, blobs, SHA256, modos, preimágenes y excepciones institucionales explícitas. No basta el diff del último commit.

No copiar todo SOURCE sobre Enterprise: preservar historia, documentación, configuración y excepciones justificadas de Enterprise. Los cuatro recursos gráficos canónicos se verifican en el árbol Enterprise, en el futuro artefacto Web y en HTTP efectivo tras una activación autorizada. Los SHA de futuros commits, constructor, workflow y digests se registrarán cuando existan; no se inventan aquí.

### Evidencias y continuidad

Expediente vigente: `/home/loxi1/bbti-evidence/mse34/final-post-publication-documentary-consolidation-r1-20261215T173312Z/final-postcheck-continuation-documentary-preparation-r1-20261215T222334Z`.

- Resultado productivo previo: `/home/loxi1/bbti-evidence/mse34/final-post-publication-documentary-consolidation-r1-20261215T173312Z/final-configuration-postcheck-instrument-correction-r1-20261215T221741Z/observed-20261215T221935Z/OBSERVED_CONFIGURATION_POSTCHECK.json` (SHA256 `9cdc767e628974c7098f6effe717b7aa32e116c75bdc7fba39f8b2a2e8473f1d`).
- Persistencia y NAS: `/home/loxi1/bbti-evidence/mse34/final-post-publication-documentary-consolidation-r1-20261215T173312Z/production-nm-persistence-postcheck-preparation-r1-20261215T214807Z/observed-20261215T215049638Z`; ADJUDICATION.json PASS y transacción READ ONLY con ROLLBACK acreditado en TRANSACTION_CLOSED.json. Lecturas físicas ya ejecutadas por MSE3.5/PO; no repetidas aquí.
- SQL0037: `/home/loxi1/bbti-evidence/mse35/g4-sql0037-20261215T203902Z/` y postcheck exacto `/home/loxi1/bbti-evidence/mse35/g4-post0037-sync-20261215T204116Z/`.
- Congelación GHCR: `/home/loxi1/bbti-evidence/mse34/final-post-publication-documentary-consolidation-r1-20261215T173312Z/ghcr-freeze-49619614078/`.
- R6: `/home/loxi1/bbti-evidence/mse34/final-post-publication-documentary-consolidation-r1-20261215T173312Z/graphic-assets-promotion-reconciliation-r1-20261215T212437Z` y decisión PO posterior custodiada.
- Continuación T5: `FINAL_CONFIGURATION_CONTINUATION.py`, pruebas en OFFLINE_VALIDATION.json, comando único en EXECUTION_COMMAND.txt. Doce escenarios simulados y nueve regresiones del parser PASS; no constituyen PASS productivo.

El instrumento anterior ocultó la excepción y el código de salida en Compose. Su causa operativa exacta no puede acreditarse offline. La continuación usa el lector privilegiado institucional, conserva orden y contexto de labels y genera diagnóstico sanitizado. No repetir los ocho controles PASS; sólo verificar su vigencia antes de continuar desde Compose.

Registro local SOURCE; HEAD funcional/constructor anterior a esta edición: `e8fd19d3f0bbbb755dad5b2e47e281e7fc74675e`. El cierre documental no tiene todavía commit propio. Legado: [continuidad MSE3.5](LEGADO_INTEGRAL_MSE35_2026-12-15_R1.md).


## Adenda de adjudicación final productiva — 15/12/2026

- FINAL_CONFIGURATION_POSTCHECK=CLOSED_PASS_WITH_OBSERVATIONS.
- COMPOSE_PRECEDENCE=CLOSED_PASS.
- Configuración: 7/7 hashes coincidentes y estables.
- Variables efectivas: 155 comparadas, cero divergencias.
- Imágenes y contenedores: 4/4 identidades preservadas.
- Política contable permanente NUEVOS: decisión PO vigente,
  contextos BBTEC/1 y BBTI/2, cortes preservados y revocación
  fail-closed. CSV independiente habilitado; flags DELETE DEV deshabilitados.
- NAS productivo PLATAFORMA_DOCUMENTAL, SMB445 y VPN PASS;
  autenticación protegida, montaje READ ONLY y modo 600.
- Traefik restaurado con hash exacto; OCR y NATS activos.
- Readiness Auth, Documentos y Gateway HTTP 200;
  API y Web públicas HTTP 200.
- F01 productivo y NAS físico 6/6 previamente acreditados,
  sin repetir lecturas físicas.

### Límites de acreditación

No se realizó nueva consulta RDS ni operación SDK R2.
No se acredita DELETE físico por configuración.
No se ejercitaron nuevamente exclusiones individuales.
La identidad R2 observada presenta coherencia cuenta/endpoint;
su correspondencia histórica debe conservarse en la conciliación.
El journal OCR sin registros en la ventana examinada no acredita
ausencia histórica de errores.
No reabrir controles cerrados ni extrapolar resultados a otros testigos.

### Evidencia definitiva del postcheck

- Observación: 2026-12-15T22:38:11.715783Z.
- Archivo: `/home/loxi1/bbti-evidence/mse34/final-post-publication-documentary-consolidation-r1-20261215T173312Z/final-postcheck-continuation-documentary-preparation-r1-20261215T222334Z/observed-20261215T223806Z/OBSERVED_CONFIGURATION_CONTINUATION.json`.
- SHA256: `5df232a6e4e945c50d12932e329b963f898cc68d77450102c66a2b87e91b873c`.
- Custodia: SHA256SUMS verificado.
- Resultado instrumental: PASS.
- Adjudicación MSE3.5: CLOSED_PASS_WITH_OBSERVATIONS.

### Continuidad institucional

SOURCE funcional permanece e8fd19d3f0bbbb755dad5b2e47e281e7fc74675e.
Enterprise constructor permanece b8bc77df15c621ca4c93eaa967ee9b0f6c99bc0f.
Release productivo: integrated-49619614078-b8bc77df-r1.

Los cuatro recursos gráficos pendientes están reconciliados localmente
en Enterprise. Activación diferida por PO e inclusión obligatoria
en el siguiente release integrado autorizado.

SOURCE documental y Enterprise documental más recursos gráficos
pendientes de publicación institucional. No confundir futuros commits
documentales con el constructor productivo vigente.

Colección R3 y Material_de_apoyo pendientes de consolidar esta
adjudicación y regenerar el paquete Bibliotecario.

No repetir SQL0037, recuperaciones828/835 ni reparación NI361.
No nuevo workflow, despliegue o gate.

ONE_INTEGRATED_RELEASE=PRESERVED.
G4_INTEGRAL_CLOSURE=PENDING_DOCUMENTARY_CUSTODY.


## PERFORMANCE P01 — incremento instrumental DEV — 16/12/2026

ACTION=BBTI_PERFORMANCE_FOCAL_DEV_INSTRUMENTATION_AND_MEASUREMENT_R1. Rama feat/documental-performance-r1 desde main536784051b64b0dd2b36c5127d6111b8d86d88ad, contrastado con origin/main y remoto antes del switch. SOURCE único; stashes preservados. No commit, push, integración main ni promoción Enterprise/GHCR/EC2.

Instrumentación mínima en MS Documentos: OFF por defecto, sólo development y documentos experimentales desde corte898, sink privado y acotado. Correlación HTTP/operación/attempt, transacción observada, reservaB, exclusión, materialización/fence, planificación, I/O y postcommit. No driver/preload/intercepción SQL, dependencias, migraciones, cambio de pool/semáforo, locks o contratos. Postgres.js Query hereda Promise: el observador acepta únicamente Promise de prototipo nativo directo y devuelve la misma Promise; regresión con cliente real sin ejecutar consultas. No forzar evaluación diferida.

Pruebas focales ejecutadas:82/82 en9 suites; typecheck MS Documentos PASS; build PNPM/Nest canónico PASS. Control sintético de overhead OFF/ON realizado con sink simulado; no acredita overhead HTTP ni SLA. Los fallos iniciales del instrumento/tests y sus correcciones se conservan, no se presentan como suites PASS previas.

DEV acreditado por configuración y lecturas institucionales: PostgreSQL18.6,172.29.0.2:5432/gestion_documental_g2_prodclone_20261028; rol aplicativo bbti_lab3005_app no puede leer ledger. Éste se verificó con platform_app existente, READ ONLY,25/25 checksums coincidentes incluido0037; sin GRANT. R2 cuenta45c5e83f071c47dc00ea3b924b98828e y endpoint HTTPS coherente, bucketdata-prod; NAS192.168.0.198/GESTION-DOCUMENTARIA/_DEV_DOCUMENTAL_PLATFORM. DELETE documental DEVfalse/false, CSVtrue independiente. Sin cambios.env. Adaptación T2 preserva script original SOURCE_NATIVE y verifica147JS compilados y12 archivos fuente; ON/OFF prevalece sólo para parámetros diagnósticos.

Fixtures nuevos por endpoints institucionales: expediente879, OC898/archivo849/TEMP677; Factura899/archivo850/grupo327/TEMP678 y Factura900/archivo851/grupo328/TEMP679, PDFs sintéticos726bytes/1página. Su NAS V1 está VERIFICADO; disponibilidad no exige COMPLETADO/DELETE. TEMP680 falló al confirmar tercera Factura con55P03/requestId631190f2-d1cc-49dc-9906-581c5f748a93, ubicado en prepararFacturaOrdinariaNm/nm_abrir_grupo. Se preserva almacenada sin archivo/documento/promoción y sin reintento. No se atribuye causa ni se corrige funcionalidad ajena al instrumento.

E02 queda detenido en esa preparación. E01/E03 continúan únicamente sobre nuevos fixtures acreditados; mediciones y conclusiones se consolidan en el expediente vigente. No declarar todavía baseline representativo, causa histórica828 ni optimización seleccionada. No repetir828/835/NI361/reservas22/24/187/194. No reparar históricos ni limpiar fixtures. R6 gráfico permanece publicado pero diferido en activación; siguiente release integrado obligatorio.

Expediente único: /home/loxi1/bbti-evidence/performance-critical-path-effective-delta-review-r1/implementation-dev-r1-20261216/. REVIEW.md original y sus versiones se preservan. Las métricas compuestas se denominan transaction_finalization_observed_ms; A es límite conservador del callback, B lease explícito y C intervalo compuesto, no ocupación física inferida. Ningún T10/T11 completado ante retención incierta. P01-M4/M5 pendientes de trazas/adjudicación, no optimización implementada.

ONE_INTEGRATED_RELEASE=PRESERVED; NEW_GATES=0; PRODUCTION_MUTATION=NO.


### PERFORMANCE DEV — cierre instrumental con impedimento E02, 2026-12-16

Rama `feat/documental-performance-r1`, HEAD base `536784051b64b0dd2b36c5127d6111b8d86d88ad`. Instrumentación DEV defaultOFF,82/82 pruebas focales, typecheck/build DocumentosPASS, análisisintervalos6/6. RuntimeON acreditado. E01document901/archivo856V2PASS (HTTP2537.028msservidor), E03replay900/853PASS (1109.482ms). E02document902/candidata857HTTP500: `ARCHIVADO_CONFIRMACION_NO_ACREDITADA`; V1únicaactual y reserva no confirmada preservadas, sinreintento. TEMP68055P03 previo permanecealmacenado. No declararbaseline/overhead ni causaCOMMIT828. CosteE01materialización1572.792ms/finalizaciónobservada834.620ms; E03planificación1023.604ms. Sin optimización, migración, producción, commit/push. Recibo y hashes: `/home/loxi1/bbti-evidence/performance-critical-path-effective-delta-review-r1/implementation-dev-r1-20261216/RETURN_RECEIPT.md` y `SHA256SUMS`. Instrumentos y fixtures durables; M4satisfactorioE02BLOCKED, revisiónM5pendiente.


### PERFORMANCE R4 — C3.2 atribución efectiva y C2.2 condicionada, 2026-12-16

Instrumentación P5 cinco fronteras/cardinalidades, errores y T12HTTP separada; SQL37literales idénticos. 23/23pruebasfocales, typecheck/buildDocumentos/diffcheckPASS. ActivaciónT2R4ON acreditada. NuevaFactura903/grupo331,V1858/V2859: E01HTTP25507.605msservidor/E03replay906.062ms; NASambasversionesVERIFICADO726bytes. P5funcional1267.686/879.798ms; create1254.182/860.559ms, sources5.003/9.779ms,3fuentes1seleccionada2descartadas. Inserciones/noopNOT_OBSERVABLE. Eventos152/91,dropped0. E01finalizaciónobservada18715.536ms,noCOMMITexclusivo; noatribuirahistórico828. Postcommitseparado2067.146/663.817msdespuésdeHTTP. C1reutilizado5/5, C2.2equivalenciaestática conbrecha depropiedadpermanenteproyectada; sincorrectivo/optimización. Testigos902/857/855/reservaheld/TEMP680/MVCCpreservados. Recibo/checkpoint/hashesR4 en expedientePERFORMANCE único implementation-dev-r1-20261216. Sinmigración, commit/push/producción. FIRST_OPTIMIZATION=NOT_SELECTED.


### T5-M1 — causal PERFORMANCE preparada, 2026-12-16

Rama feat/documental-performance-r1, HEADbase536784051b64b0dd2b36c5127d6111b8d86d88ad. Cuatro archivosruntime existentes ampliados instrumentalmente y un speccausal nuevo; grantsprivadas vinculadas aAuth/request/actor/workspace/fixture/proof/condición, defaultOFF. Aobserva dentrocallback antesSQLfuncional; cadaBtrasBEGIN, SETLOCALjitoff sóloexperimental, SELECTJIT/PID/UTC/XID-if-assigned sinforzarXID. Recuperación/replaynoautorizado/postcommit/producción excluidos. SQLfuncional/0037/CF05/custodia preservados. 46/46focales y6/6contratoB PASS; typechecksin emisiónPASS. Cuatro fallos enfixturesGuía/NI deejecuciónampliada preservados sinreparaciónajenadelta. Observadoruna conexiónREAD_ONLYpreflightDEV/rol/instanciaPASS,0backendsenlamuestra, A/Befectivos pendientes. T2R4PID3885126 y147JSsin cambios; nobuild/reinicio/activaciónni operacionesdocumentales/físicas. Recibo T5_M1_RETURN_RECEIPT.md, comandos/inventario/T5_M1_SHA256SUMS en expedientePERFORMANCEúnico. RESULT=MINIMUM_CAUSAL_INSTRUMENTATION_PREPARED; ALT01/02HOLD, FIRST_OPTIMIZATION=NOT_SELECTED; sincommit/push/producción.

### PERFORMANCE T5 SDK — adenda 2026-12-17, HOLD focal de preparación

Continuidad READ_ONLY aceptada por MSE3.5. OP276: las tres claves definitivas están presentes en R2 en la comprobación posterior; no inferir causa de la observación PO anterior. Quince claves definitivas HEAD PRESENT, ocho archivos pagos/OP con lectura NAS independiente y SHA256/tamaño coincidentes. DELETE documental DEV deshabilitado; maestros excluidos por clase; CSV independiente preservado. `696__C-P1.pdf` es origen técnico residual identificado, no huérfano acreditado; sin limpieza. Legado original MSE3.4-A y evidencia de continuidad preservados en expediente PERFORMANCE.

Instrumentación mínima de `statObject()` incorpora propósito/callsite, clasificación diagnóstica y metadatos SDK sanitizados antes del wrapper, sin cambiar la clasificación funcional ni número/orden de solicitudes. 75 pruebas focales PASS; typecheck, SQL funcional literal y diff-check PASS. Un único build SDK, 13 fuentes runtime más artefactos JS en `BUILD_IDENTITY_T5_SDK.json`; configuración SDK offline: maxAttempts3, standard, keepAlive true/maxSockets50, sin nuevos timeouts. DNS/TCP/TLS/socket no observables; ningún cambio de política.

Segundo par autorizado F03 JIT_OFF_LOCAL→F04 CONTROL, pero NO ejecutado. Preparación F03 creó expediente882, OC921/archivo881 y Factura922/V1archivo882/grupo338. Upload candidata devuelve500/55P03 request `f2ee678d-f7a0-42ea-98ed-0aebf3d59fb0`, INSERT `documentos-upload.service.ts:353`; sin candidata persistida ni confirmación V2. PUT precede INSERT: efecto físico posible no conciliado por identidad exacta, sin reintento ni limpieza. F04 no preparado. Testigos protegidos intactos. T2 queda causal OFF; grants F03/F04 no emitidos; JIT experimental no permanente. F01/F02 antecedente intacto, no reconfirmar862/865. ALT01/ALT02 HOLD, FIRST_OPTIMIZATION=NOT_SELECTED/NOT_READY. Recibo `T5_SDK_RETURN_RECEIPT.txt`, checkpoint y `T5_SDK_FINAL_SHA256SUMS` en expediente único. Sin migraciones, commit/push ni producción.

### VERSION_CANDIDATA — recuperación durable, implementación SOURCE 2026-12-17

Consumidor especializado sobre `carga_operaciones` tipo `tmp`, sin tablas/columnas/migraciones nuevas. Reserva durable de contexto/identidad/clave, fence PRE_PUT→PUT_STARTED, PUT condicional y prueba institucional SHA256/tamaño/operation-id, registro de candidata al mismo documento y asociación/completado atómicos. `DELIVERED`/`completada` representa entrega relacional real del mismo objeto (destino=origen, campos0017 satisfechos), no COPY/MOVE ficticio ni confirmación de versión. `agregarArchivoComoVersion()` permanece intacto; no propiedadNAS anticipada ni cambios SQL0037/guardas/pool/aislamiento/retries/timeouts.

Identidad estable cliente→Gateway→controller→consumidor, sin fallback no recuperable. GET archivos opt-in proyecta operaciones aparte; GET ordinario conserva contrato. Recuperación sin nuevoPUT con objeto auténtico; 404 incierto conserva fence; replay de resultado/archivo ya confirmado sin reconfirmar. TEMP/Carga Segura ordinarios excluyen el nuevo consumidor; no promoción/expiración/limpieza automática del origen. Error55P03 revierte T3 pero conserva intención/objeto. COMMIT incierto conserva sesión fail-closed y permite únicamente leer un resultado positivamente persistido.

Validación offline:190 pruebas backend,5 Gateway y5 cliente; typechecks MS Documentos/Gateway/Web y diff-check PASS. R01–R14 cubiertos mediante dobles/pruebas de integración de adaptador, NO equivalencia PostgreSQL/R2/NAS experimental. Camino feliz observado en dobles:3 BEGIN/COMMIT explícitos,1 conexión reservada,1SDKPUT+1GET verificador,0COPY/DELETE; autocommits de control separados. Corrección de resiliencia, no optimización de rendimiento.

Sin nuevas operaciones documentales, SQL real, build, reinicio, commit/push o producción. Artefacto backend SDK anterior preservado; F03 sigueHOLD yF04NOT_STARTED, sin adopción/reserva retroactiva. Observación operativa: T4 estaba en Next dev durante edición y no se puede excluir HMR; PO lo detuvo al detectarse. No se declara preservación íntegra del runtime Web previo. No se envió ninguna petición documental desde esta intervención. Activación integrada pendiente de adjudicación y coordinación; no reiniciar con wrappers cuyos hashes SOURCE sean anteriores.

Custodia en expediente PERFORMANCE existente: `VERSION_CANDIDATE_IMPLEMENTATION_RETURN_RECEIPT.txt`, matrizR01–R14, diff focal, inventario/hashes y checkpoint. Mantener separado el contrato futuro de recuperación del testigoF03 sin identidad prePUT. El ejecutor T5 anterior no envía operationId en upload; requiere adaptación focal posterior antes de nuevos fixtures, sin reutilizar los históricos.

### PERFORMANCE G2 — cierre técnico efectivo y reservas institucionales 2026-12-18

MSE3.5 adjudica cerrado el alcance técnico/efectivo G2 del incremento PERFORMANCE sobre `feat/documental-performance-r1` @ `536784051b64b0dd2b36c5127d6111b8d86d88ad`. La implementación acumulada permanece en el worktree SOURCE; D24 fue validación efectiva final y registró `SOURCE_MODIFICATIONS=NONE`, índice/stashes preservados.

E2-F acreditó offline la integración focal transaccional y OBS corrigió/verificó las observaciones previas sin activar producción. D24 acreditó únicamente los dos escenarios finales autorizados: `PASS_CONCURRENCY_PROTECTED_BEFORE_CAS` y `PASS_EFFECTIVE_REAL_COMMIT_POSTCOMMIT_INTERCEPTED`. En concurrencia, el segundo competidor fue detenido en la guarda DOCUMENTO antes del CAS; no se declara doble CAS. El segundo escenario ejecutó COMMIT PostgreSQL real, comprobó visibilidad independiente antes de release y alcanzó coordinador/ejecutor reales, interceptando el límite físico en la primera lectura NAS.

Fronteras preservadas: `FILE_887=HOLD_PROTECTED`; `CASE_E=HOLD_FAIL_CLOSED`; la validación no acredita materialización física integral ni aceptación física R2→NAS, no ejecutó R2/NAS físicos ni DELETE R2 y no activó entrada pública. Los HOLD históricos no se convierten en PASS. No hubo migraciones nuevas, commit/push SOURCE, cambios Enterprise, publicación GHCR, despliegue EC2 ni producción. Este cierre técnico G2 no constituye por sí mismo autorización de promoción o release. Cualquier promoción futura mantiene `ONE_INTEGRATED_RELEASE` y requiere autorización institucional/PO correspondiente. `NEW_GATES=0`.

Custodia principal: expediente `performance-critical-path-effective-delta-review-r1/implementation-dev-r1-20261216/archive-focal-recovery-r1-20261217T225050Z`, incluidos `codex-e2-f-integration-20261218T152046Z`, `codex-obs-corrections-20261218T154958Z` y `codex-final-effective-20261218T192946Z`.


## PRE_RELEASE_CONTRACT_R1 — PERFORMANCE — 18/12/2026

ACTION=BBTI_CODEX_PERFORMANCE_SOURCE_INTEGRATION_R1. Contrato previo a release autorizado por PO; integra el incremento acumulado sin reabrir G2. Esta adenda prevalece exclusivamente sobre estados previos incompatibles de este incremento; conserva todos los antecedentes y no acredita publicación ni producción nuevas.

### Procedencia y composición congeladas

SOURCE único `/home/loxi1/projects/apps/documental-platform`, rama de trabajo `feat/documental-performance-r1`, base `536784051b64b0dd2b36c5127d6111b8d86d88ad`. Entrada acreditada: 56 rutas (32 modificadas rastreadas, 24 nuevas): 23 runtime, 31 pruebas/soporte y dos documentos de gobernanza. Los 54 archivos de código/pruebas coinciden en SHA-256 con el snapshot D24; las dos adendas de gobernanza posteriores fueron revisadas independientemente. No existe delta de implementación inexplicado.

G2_TECHNICAL_EFFECTIVE_SCOPE=CLOSED_PASS; GOVERNANCE_SECOND_OPINION=PASS; G2_REOPEN=NO. D24 acreditó exclusión antes del segundo CAS y la secuencia COMMIT real → visibilidad independiente → liberación → coordinador real interceptado antes de la primera lectura NAS. No acredita dos CAS simultáneos, lectura física NAS ni causa histórica de latencia828. La evidencia reutilizada permanece en el expediente PERFORMANCE `implementation-dev-r1-20261216/archive-focal-recovery-r1-20261217T225050Z/codex-final-effective-20261218T192946Z/`.

El análisis documental R3 requiere además actualizar tres rutas ya versionadas: `docs/29-operations-manual/README.md`, `docs/ai/successor-II/README.md` y `docs/16-api/versionado.md`. Evita que operación, relevo y API omitan el contrato durable `operationId` antes de integrar. Inventario final previsto: 59 rutas = 56 originales + tres adiciones documentales justificadas. Preimágenes, modos, clasificación, inclusión y SHA-256 finales se custodian externamente; los dos hashes de gobernanza se recalculan tras esta adenda. No se incorporan evidencias privadas, builds ni manuales externos a Git. Dos stashes protegidos permanecen sin aplicar ni eliminar.

### Runtime y publicación integrada futura

Cambian funcionalmente api-gateway, ms-documentos y web-admin; ms-auth no tiene delta funcional en este incremento. Instrumentación, repositorio durable de candidatas y recuperación focal interna forman parte del acumulado; su inclusión no acredita activación pública ni una optimización de rendimiento medida.

ONE_INTEGRATED_RELEASE=SOURCE → Enterprise → GHCR → EC2. La futura publicación utilizará el workflow Enterprise existente `.github/workflows/build-images.yml`, main, `components=all`, cuatro imágenes (Gateway/Auth/Documentos/Web), manifests ejecutables `linux/amd64` y referencias inmutables. `documentos-web` omitiría Gateway y no satisface este incremento. El YAML observado no fija `platforms`; acreditar arquitectura efectiva y relación índice OCI → manifest ejecutable → imagen. `latest` nunca es identidad de despliegue.

Enterprise observado READ_ONLY: main `5a548393c1be550d2b4e697ce7fd8605c2ad0f65`, limpio; es baseline observado, no commit promovido futuro. Preservar su historia independiente, workflow, configuración y documentación institucional. No copiar ciegamente SOURCE ni sus manifests. Antes de promover: comparar baseline funcional acumulado y delta incremental; justificar diferencias y exclusiones; comprobar preimágenes, blobs/hashes y modos. Preservar las adaptaciones productivas NATS de Gateway, Auth y Documentos; no arrastrar el soporte DEV de namespace desde SOURCE. La prueba histórica AlmacenBandeja.double-filter.test.cjs es una diferencia de baseline identificada, no un archivo perdido del incremento PERFORMANCE.

GRAPHIC_ROOT_CAUSE=CLOSED_PASS; GRAPHIC_RECONCILIATION_GIT=CLOSED_PASS; GRAPHIC_ACTIVATION=DEFERRED_BY_PO; NEXT_INTEGRATED_RELEASE_INCLUSION=MANDATORY. Los cuatro recursos canónicos de public/ y src/app/favicon.ico ya coinciden SOURCE/Enterprise en blob/modo; no requieren otro parche. Son recursos distintos aunque los dos favicon actualmente coincidan. Git no acredita los recursos servidos; la futura imagen integrada debe incluirlos y su activación efectiva se verifica después del despliegue.

### Base de datos, configuración y recuperación

NEW_MIGRATIONS=0; SQL_FOR_THIS_INCREMENT=NOT_REQUIRED. Integrar en main significa Git, no migrar la base. No editar migraciones/checksums históricos ni ejecutar pendientes automáticamente por cambiar de release.

Antes del despliegue autorizado, congelar y comparar la composición efectiva y el orden completo de overrides; preservar NAS/R2, políticas productivas DELETE independientes NUEVOS/CSV, cortes y exclusiones, APISPERU, NATS, secretos/credenciales y separación OCR host/systemd. Un nombre histórico de override no acredita su efecto. No importar valores DEV, grants privados, tokens ni variables diagnósticas como configuración productiva. No reactivar ni deshabilitar políticas por leer antecedentes. Conservar imágenes/configuración anteriores y un procedimiento de recuperación compatible con escrituras posteriores y con Auth; no rollback ciego de imágenes, restore, reasignación de reservas ni limpieza automática.

### Límites de activación y smoke futuro

La instrumentación requiere development y activación explícita; no autoriza instrumentación productiva, cambios globales de JIT/aislamiento/pool ni nuevas colas. Preservar CF05, ALS, semántica diferida Postgres.js, SQL0037, CAS, P3/P4/P5, verificación independiente y recuperación durable. El recuperador focal permanece interno, sin entrada HTTP/NATS pública nueva ni activación implícita.

FILE_887=HOLD_PROTECTED; CASE_E=HOLD_FAIL_CLOSED. La aceptación física R2/NAS no está implícita. No adoptar candidatas históricas sin identidad prePUT ni adaptar ejecutores antiguos generando otra identidad sobre testigos existentes.

Smoke mínimo futuro, previa autorización de la fase productiva:

- A: consulta autorizada de historial y `operacionesVersion=true` desde Web/Gateway, contexto y permisos correctos, sin escritura y sin887. Una lista vacía no acredita recuperación.
- B: sólo con autorización separada de escritura productiva, testigo nuevo con operationId estable, respuesta ligada a la misma operación/archivo y recuperación compatible sin nuevo upload ni duplicado. No inducir fallos físicos ni incertidumbre en producción.
- C: sólo con autorización separada, confirmación única del testigo permitido y consulta de versión actual/historial/visor; comprobar obligaciones durables aplicables sin convertirlo en campaña física ni autorizar DELETE para obtener aceptación.

Health no sustituye smoke funcional ni aceptación PO. No repetir G2, concurrencia D24, simulación de COMMIT incierto, archivo887, Case E, campañas PERFORMANCE históricas o fallos físicos. No ejecutar DELETE sólo para aceptar. Si no se autoriza B/C, su resultado permanece pendiente, no PASS por salud. No prometer una mejora de latencia sin medición comparable.

### Identidades pendientes y cierre institucional

SOURCE_INTEGRATION_COMMIT=PENDING_AT_PRECOMMIT; SOURCE_PUBLICATION=PENDING. El SHA efectivo de este commit se registra en el recibo externo; no se fuerza una autorreferencia imposible. Pendientes hasta evidencia de su fase: Enterprise promovido/constructor y publicación; GHCR run/attempt/job; cuatro índices OCI y cuatro manifests ejecutables amd64; EC2 checkout; Config.Image; Image ID; StartedAt; salud; smoke y aceptación productiva PO. La referencia local origin/main sólo acredita tracking observado, no una nueva consulta remota.

Después de cada fase se añaden únicamente sus hechos nuevos, no se reconstruyen decisiones ya congeladas aquí. Secuencia posterior: publicación SOURCE efectiva → promoción/publicación Enterprise → GHCR4/4 → despliegue EC2 autorizado → witness técnico → smoke autorizado → aceptación PO → adendas documentales finales SOURCE → adendas propias Enterprise → sincronización documental EC2 fast-forward cuando proceda y esté autorizada → actualización incremental R3 → Material_de_apoyo/paquete íntegro → validación MSE Actual → transferencia Bibliotecario → recibo efectivo e indexación.

Una sincronización exclusivamente documental no reconstruye ni descarga imágenes, no recrea servicios, no ejecuta SQL y preserva identidad runtime/configuración. Esta regla no autoriza ahora acceso ni sincronización EC2.

R3 sigue siendo la única colección institucional, sin R4. Su actualización externa es posterior y no forma parte de este commit: revisar los diez manuales, modificar sólo los afectados, identificar los preservados (08 salvo nueva custodia material), conservar historial y apoyo, preparar inventario, delta por manual, SHA256SUMS10/10, manifest de integridad, evidencias de publicación/sincronización y legado autónomo para MSE3.0/MSE Actual/sucesores. Crear ZIP, copiar o instalar manuales no acredita recepción/indexación Bibliotecario ni cierre institucional. R3_FINAL_UPDATE=PENDING_POST_RELEASE; LIBRARIAN_RECEIPT=PENDING_POST_RELEASE.

Esta actuación autoriza únicamente integración local SOURCE: sin push, Enterprise, GHCR, EC2, producción, SQL, storage físico, DELETE, smoke ni nuevos gates.


## Candidato acumulado integrado DEV — 23/12/2026 — cierre con PERFORMANCE HOLD

ACTION=BBTI_CODEX_INTEGRATED_FINAL_CANDIDATE_CLOSURE_R1. Esta entrada consolida el incremento acumulado y sus adendas externas sin borrar antecedentes. No declara cierre integral ni promoción. **P5_RECOVERY=PASS exacto; PERFORMANCE=HOLD_SQL23514; DELETE=OFF; PRODUCTION=NOT_AUTHORIZED.**

### Composición e identidades separadas

SOURCE centralizado `/home/loxi1/projects/apps/documental-platform`, rama `fix/ocr-effective-custody-gap01-gap02-r1`, HEAD `2e4457a97e7f1dfa212b0cd0d542e85e97aeffcc`, cambios pendientes preservados e índice limpio. El HEAD solo no identifica este candidato. Baseline de composición `e8fd19d3f0bbbb755dad5b2e47e281e7fc74675e`: 60 rutas committed + 40 pendientes − 10 superpuestas = **90 rutas únicas**. Inventario único con clasificación, SHA efectivo, procedencia, artefacto y validación: `/home/loxi1/bbti-evidence/performance-critical-path-effective-delta-review-r1/implementation-dev-r1-20261216/t2-prebuilt-candidate-resume-r1-20261221T205629Z/auth-gateway-lab3005-resume-r2-20261222T142947Z/mvp-effective/accumulated-closure-r1-20261223/focal-resolution-r1/final-runtime-performance-closure-r1/integrated-final-candidate-closure-r1/FINAL_ACCUMULATED_INVENTORY.json`.

- Identidad funcional A: `7532adbcc7ddf2622b0057a4a382e907571fd25c3838f4feb3754f260dbcf30c` (`FINAL_SOURCE_IDENTITY.json`, código y validación; excluye documentos de cierre).
- Build funcional: `ef2f4957843e3c65b38b49f428255cc97b8a188b9fccccb533a00be5795f5667` (`FINAL_BUILD_IDENTITY.json`, 462 archivos). Activado en T2 foreground sesión37056, sin reconstruir artefactos por esta entrada documental.
- Worker correlacionado: `6a1a1da4b3b95c83a669945f0b4a31971a4d89ed455441271ad02f558f45fec6` (`FINAL_WORKER_IDENTITY.json`), Python candidato previamente acreditado, 53 archivos. OCR systemd R24 MainPID4665 preservado; subjects T2 aislados. No se reintrodujo MinIO.
- Configuración: `fe98d624c8a58723dcaf74366e181e911905dbb77baf3c40d35be1e63bdc4299` (`FINAL_CONFIG_IDENTITY.json`); DEV PostgreSQL172.29.0.2/gestion_documental_g2_prodclone_20261028, NATS172.29.0.3, cuenta R2DEV45c5e83f071c47dc00ea3b924b98828e/bucketdata-prod y NAS192.168.0.198/GESTION-DOCUMENTARIA/_DEV_DOCUMENTAL_PLATFORM, con referencias privadas y sin secretos exportados.
- Identidad runtime B: `50f056cd041811df6704f1145e222ba1ff9971df86e2ed1bc7693698dab32fe6` (`FINAL_RUNTIME_IDENTITY.json`), enlaza código/build/config/worker realmente cargados y medidos.
- Identidad documental C: `FINAL_DOCUMENTARY_IDENTITY.json` del expediente, calculada después de esta entrada. Su hash no se incluye dentro de este archivo. El cierre documental posterior no se atribuye al build funcional anterior.

### Cobertura acumulada y revisión focal

Se conservan PERFORMANCE integrado y G2/D24 anteriores, GAP01/GAP02 de fuente OCR efectiva R2/NAS, REV01–REV05, independencia documental/versiones/recuperación DIRECTA/COPIA respecto de originales R2, ajuste visual PO y corrección exclusivamente whitespace de su UI. Evidencias ancestrales válidas/MVP no se repitieron; no se trasladan al resultado nuevo alcances no ejecutados.

DELETE conserva SHA256 como integridad y ETag como concurrencia, If-Match, maxAttempts1, HEAD previo/ausencia posterior, misma sesión propietaria, orden de claves, lease/CAS, intención durable y reconciliación de incertidumbre; sin fallback incondicional. OBS01 exige proveedor físico Cloudflare R2 DEV/PROD, sin sustitución local; mocks sin transporte preservados. OBS02 vincula prueba física DEV y origenMaterializacion con auditoría existente, sin autorización PROD ficticia. Maestros OC_OS/RECEPCIONES y FILE887/CASE_E permanecen HOLD. CSV conserva política independiente deshabilitada. Validación anterior controlada185Jest/61Node y posterior129Jest/63Node se reutiliza según impacto, sin sumarlas como tests únicos de este cierre; no hubo DELETE real.

Correctivo P5 y OBS-P5-01..04: reanudación institucional desde staging exacto con P4/quiescencia/exclusión/CAS, sin nuevoPUT/COPY ni lecturaR2 como fuente. Auditorías de detención anteriores a la última reanudación ya no habilitan otra publicación; se separan generaciones de intento y lease. PostgreSQL verificó siete casos de quiescencia mediante SELECT y sus permisos/contratos efectivos. Diagnóstico SMB conserva fase/NT_STATUS/exit/señal/timeout y errores secundarios sanitizados, sin salida cruda ni credenciales. Conciliación positiva íntegra admite staging histórico/ausente; publicación desde staging conserva exigencias literales. Validación final: **47 pruebas en3suites, typecheck, build aislado y diff-check PASS**. Alcance físico y controlado diferenciados en `P5_REVIEW_RESOLUTION.md`.

### Activación, recuperación y medición efectiva

Preflight coherente y pausa segura acreditados. Se sustituyó sólo el backend T2 propio, manteniendo Auth/Gateway/Web, PostgreSQL/NATS, worker y R24. Las tres flags `R2_NAS_DEV_DELETE_ENABLED`, `R2_NAS_DEV_DELETE_NEW_CONFIRMED` y `R2_NAS_EXPEDIENTES_CSV_DELETE_ENABLED` permanecen false. El proceso temporal carga instrumentación DEV explícita; JIT local sólo mediante grant exclusivo, no configuración global.

Expediente887 no es FILE887 protegido. Recuperación única por Gateway3100/Authrealactor4/workspace8: distribución `7b578f5e-3743-4f35-8ff5-d1192a6cc2db`, grupo348, maestro908/OC946, P3 `b26746a6-722f-8ce8-a55e-830e99d28edc`. Mismo intento `d13a4969-49b7-4118-a15d-69eb6eaca32f`, generaciónoriginal1, lease2. Staging íntegro726bytes/SHA256c223817e7f970f5bf02992da8e1651272c626b1470f8874df8e4b5ea46ed2053. Publicación sin reemplazo, respuesta durableOK y lectura independiente acreditadas; **COPIA COMPLETADO/VERIFICADO**, maestro/P4 preservados. Causa iniciadora histórica no acreditada ni reconstruida.

PERFORMANCE: protocolo históricoF02→candidatofinal adjudicado, sin baseline ejecutable/rebuild/replay907/865. F02=8.402591948s, noSLA ni comparador causal. Antes de confirmar Factura947/candidata910: firma33/33 y precheckfísicoPASS. Primera y única petición `18cc321e-18e0-485d-b345-92a4272b5e36`: **HTTP500 en7.794332299s**, JITAoff/Boff observado; no es una confirmación exitosa ni mejora comparable. Error PostgreSQL23514 `NM_TAMANO_CARGA_IDENTIDAD_NO_CORRESPONDE` duranteP5create. A revirtió; carga725/archivo910 requieren adjudicación de coherencia expediente al confirmar desde custodia original. ReservaB `6ddceb65-8356-8527-a318-eaeb4b08e234` y materializaciónR2 sobreviven sin confirmar, conforme a durabilidad; V1archivo909 sigue actual,910 sigue pendiente, originales R2/NAS y COPIA348 preservados. Sin retry, reparación de datos ni cambio funcional después de medir. Ver `PERFORMANCE_FINAL_REPORT.md` y rawmeasurements.

### HOLD y siguiente secuencia institucional

PERFORMANCE y aceptación exitosaV2 pendientes de adjudicación específica del contrato archivo↔carga/expediente, con postchecks y revalidación de identidad/condiciones antes de cualquier continuación. OP284S/400 frenteS/4000 permanece observación PO, sin modificación. GatewayTEMP HTTP55s sigue siendo límite externo frente al presupuesto interno330s; no garantía de espera E2E. APISPERU se mantiene por referencia DEV acreditada, sin nueva prueba externa.

El delta completo acumulado sigue pendiente de promover; no sólo P5. Producción no contiene necesariamente el baseline acumulado2e4457a. **ONE_INTEGRATED_RELEASE: SOURCE→Enterprise→GHCR4/4→EC2**, con identidad propia Enterprise, blobs/modos/preimágenes conciliados y worker Python/systemd correlacionado. No usar digests históricos como candidato actual ni copiar manifests entre repositorios. Migraciones ya existentes permanecen inmutables; esta actuación no crea ni ejecuta ninguna. Su presencia/compatibilidad/ledger productivo requiere evidencia de la fase autorizada, no se infiere de DEV.

Sin commit/push, promoción Enterprise, workflowGHCR, EC2 ni producción en este mandato. R3 única colección, sinR4: delta propuesto y relevo en `R3_DOCUMENTARY_DELTA.md`/`MSE_ACTUAL_HANDOFF.md`. No se sustituyeron manuales. Paquete/checksums no acreditan recepción ni indexación del Bibliotecario. Los pasos posteriores conservan la secuencia institucional registrada arriba y requieren su adjudicación/autorización.

Expediente definitivo: `/home/loxi1/bbti-evidence/performance-critical-path-effective-delta-review-r1/implementation-dev-r1-20261216/t2-prebuilt-candidate-resume-r1-20261221T205629Z/auth-gateway-lab3005-resume-r2-20261222T142947Z/mvp-effective/accumulated-closure-r1-20261223/focal-resolution-r1/final-runtime-performance-closure-r1/integrated-final-candidate-closure-r1`. Recibo único, inventario, identidades, revisión P5, recuperación física, medición fallida, manifest consolidado y SHA256SUMS preservan los límites. **READY_FOR_PROMOTION=NO; READY_FOR_MSE_ACTUAL_REVIEW=WITH_EXPLICIT_HOLD. NEW_GATES=0.**


## Cierre focal versionado — 23/12/2026 — MVP EXPRESS PASS / PERFORMANCE instrumental HOLD

ACTION=BBTI_MVP_EXPRESS_VERSIONING_FINAL_EVIDENCE_R1; PARENT=BBTI_CODEX_VERSIONING_IDENTITY_FUNCTIONAL_CLOSURE_R1. Esta continuación supera exclusivamente el defecto23514 anterior; conserva su historial y no declara cierreG2/G4 ni promoción. SOURCEfix/ocr-effective-custody-gap01-gap02-r1, HEAD2e4457a97e7f1dfa212b0cd0d542e85e97aeffcc, índice limpio y stashes preservados.

**Causa y correctivo:** nm_tamano_archivo_acreditado(integer,integer,text), SQL0030:169–213, rechazó identidad expediente carga725NULL frente archivo910 proyectado887 dentrodeA. No fue diferencia726bytes/SHA ni omisiónfrontend: file+operationId eselcontratoUI. V2históricasA/B/C tenían cargaNULL yno ejercitaban ese componente. Source derivaexpediente único delsnapshot autorizado alreservar/inserircandidata; completacontextoNULLdurablecompatible dentrodeA conNOWAIT/CAS y evidenciaaditiva, rechazacontradicciones y preservaactororiginal/workspace/fingerprint/replay/NIsinversiones. Sin modificarSQL/migraciones nireparacióndirecta. Archivosintervenidos ydiff: `/home/loxi1/bbti-evidence/performance-critical-path-effective-delta-review-r1/implementation-dev-r1-20261216/t2-prebuilt-candidate-resume-r1-20261221T205629Z/auth-gateway-lab3005-resume-r2-20261222T142947Z/mvp-effective/accumulated-closure-r1-20261223/focal-resolution-r1/final-runtime-performance-closure-r1/integrated-final-candidate-closure-r1/versioning-identity-functional-closure-r1/VERSIONING_SOURCE_MODIFIED_FILES.json` y `VERSIONING_SOURCE.diff`. **84Jest/7suites,typecheck,buildaisladoPASS** reutilizados delcódigoactivado; sin reeditarfuncionaldespués.

**Recuperación910:** misma candidata/reservaB6ddceb65-8356-8527-a318-eaeb4b08e234, objetoR2existente verificado antesdeconfirmar; HTTP201/4.178166832s, V2únicaactual, V1preservada,NASyvisorverificados, P5DIRECTACOMPLETADO; no nuevo upload/candidata. Esrecuperaciónposteriorafallo, no primera confirmacióncomparable. COPIAgrupo348 previamenteCLOSED_PASSno reejecutada.

**MVP EXPRESSPO:** Factura809/758→911/carga726/grupo302 PASSAPI/UI;245715bytes/SHA0567f415447f4699833561465e7c1a056cd5fb5dd6d8319f4f99fd77f9fe25be enNASindependiente, V1preservada. Custodiahistórica nm_contratofalse/noP5, cargaexpedienteNULLarchivo6; no equivalentealramalP5de947. Guía934/897→912/carga727/grupos343y345 PASSAPI/UI;398096bytes/SHA2f6984349e17fae097b89c7b49d64e873acfb256668138e31c84a1b83c8c523b, reserva8eb81509-bd81-8d6a-a26a-5b990ec4b17c. MaestroRECEPCIONESV2 yCOPIAsfebrero/mayo leídosindependientemente, P3/P4/P5íntegros, NI935yV1preservadas, visorNAS200. UI727ejecutóartefactocorregido y contextocarga/archivo6. Versionesescaneadas sinnuevoOCR; no se infiereOCR deprogresogenérico. HTTP500generalizadoprevioGuía coincidió conreemplazoT2 deCodex, GatewayECONNREFUSED3002 a19:53:08UTC; no defectodeGuía.

**PERFORMANCE:** nuevoyúnicotestigoautorizadoFactura949/915/grupo349, primeraconfirmaciónHTTP201/22.998266968s, firma33/33 ypostcheckfuncional/físicoPASS. **JIT_A/B=NOT_ACCREDITED**: grantinstalado0664 ypruebaadyacenteausente; guardafailclosedrechazótratamiento, ceroeventosdeacreditación. Errorinstrumental deCodex documentado; no utilizarcomo muestraJITOFFcomparableF02histórico8.402591948s. transaction_finalization_observed_ms14795.063125 no esCOMMITexclusivo. Mejora causalNO. Preparacióngrantcorregida yrevocacióndelgrantactual sinreinicios; no segundotestigoni reintentos. **PERFORMANCE=HOLD**, requiereautorizaciónfocal deuna muestraadicionalygrant/prueba600acreditadosantesdelHTTP.

**R2/DELETE:**911conservatécnicoUUID ysemánticoV2 conidentidadesdeoperacióndiferentes, ambosSHA/tamaño correctos. Es retenciónesperadaDELETEOFF; ambos tienenpredicadosdeseguridadindependientes, noautoriza barrido.912MAESTRO_RECEPCIONestáprotegido aunqueNASVERIFICADO yCOPIAsCOMPLETADAS; noeliminarmaestro ni origenporflagcontable. Preparaciónexacta próximaaceptaciónDEV en`DELETE_DEV_ACCEPTANCE_PREPARATION.md`: nuevasidentidades/floors revalidados, testigoexclusivo, If-Match/maxAttempts1, auditoría durable yHEAD404/lecturaNAS; **NOACTIVADA**, condicionada aPERFORMANCEyPO. CSV ycontableDELETEfalse, sinproducción.

**Identidades separadas:** funcionalA `f314f23d9d10515ffdaf56ff074d0ba131772354d5b592fd4ed3d6a88e27fc16` (83rutasfuncionales/validación), build `7e461f86b0a6813690cbc4a750bd8625f977f6be7d84f545dcc551f9a57022e0`, worker `6a1a1da4b3b95c83a669945f0b4a31971a4d89ed455441271ad02f558f45fec6`, runtimeB `86998a6163a18f0c0eef859d357d487d3261fb0e3f0cf4c08d130ca63cd592ae` sesiónT2foreground60627. DocumentalC en`FINAL_DOCUMENTARY_IDENTITY.json` trasestaentrada, sinhashcircularenmanifest. Inventarioacumulado91rutas esperado/revalidadoal cierre en`FINAL_ACCUMULATED_INVENTORY.json`. BotoneshorizontalesPO preservadoshash40c753f1c012d80a23af572fd1470370948329f9b32dce7c87a6113ffd5115bf. R24MainPID4665, worker/Auth/Gateway/Web yGAP01/02/OBS01/02preservados.

**Custodia única:** `/home/loxi1/bbti-evidence/performance-critical-path-effective-delta-review-r1/implementation-dev-r1-20261216/t2-prebuilt-candidate-resume-r1-20261221T205629Z/auth-gateway-lab3005-resume-r2-20261222T142947Z/mvp-effective/accumulated-closure-r1-20261223/focal-resolution-r1/final-runtime-performance-closure-r1/integrated-final-candidate-closure-r1/versioning-identity-functional-closure-r1`; recibounificado `RETURN_RECEIPT.txt`, comparacióncausal, lecturasSQL/R2/NAS/visor, evidenciaPOoriginal, firmas33, falloinstrumental ySHA256SUMS. `MSE_ACTUAL_HANDOFF.md` y`R3_DOCUMENTARY_DELTA.md` incorporan continuacióndelosdocumentosexistentes sinmutarcheckpointanterior. Sincommit,push,Enterprise,GHCR,EC2,migraciones,DELETEfísico ointervenciónproductiva.


### Resolución PERFORMANCE definitiva — único testigo adicional918

ACTION=BBTI_CODEX_FINAL_PERFORMANCE_SINGLE_WITNESS_R1. **PERFORMANCE=PASS_VALID_MEASUREMENT; COMPARABILITY=PASS_HISTORICAL_REFERENCE_33/33_JIT_A/B_OFF; DELETE=OFF.** Esta resolución supera el HOLD instrumental anterior y preserva su historia, el SQL23514 resuelto, recuperación910, muestra915 no acreditada, MVP EXPRESS Factura/Guía y P5 grupo348. No declara cierre general de gate ni promoción.

Único testigo adicional: OC950/archivo916, Factura951/V1archivo917, candidata918/carga733, expediente889/grupo350. Antes de confirmar se verificaron firma33/33, contexto durable correcto, objeto semántico HEAD404 y ausencia de reserva V2 previa. Petición única612f13ab-7046-4a23-ba1b-ffa43f098299: **HTTP201/1.833788975s**, V2 actual única, V1 preservada, P3/P5, NAS/R2 y visor independientes PASS. Tamaño726bytes, SHA256648f659d23824353625f63c343ba7578af5b2c35413dade7d87a7a0bbe50af38. No se reutilizó otro testigo ni se reconstruyó F02.

La instalación del grant quedó corregida: archivo y prueba adyacente0600, UID/tipo/tamaño/hash e identidad contextual comprobados contra las rutas efectivas. El preflight READ_ONLY separado no sustituye las trazas de medición. Las trazas reales T2 acreditan A OFF/B OFF con backends8813/8778 y ocurrencias distintas; TREATMENT_ACCREDITED. PostgreSQL global no cambió y el grant consumido fue revocado.

Referencia histórica F02:8.402591948s. Diferencia descriptiva:6.568802973s menor en esta observación; **CAUSAL_IMPROVEMENT_CLAIM=NO**. Materialización R2:1449.983466ms; reserva B:8.368263ms; planificación P5:28.110516ms; finalización transaccional observada:240.200710ms. No sumar intervalos inclusivos ni interpretar este último como COMMIT exclusivo. El despacho comenzó antes de finalizar HTTP, pero la publicación NAS y la finalización del trabajo ocurrieron después, según esta traza.

Preparación DELETE DEV: **sólo archivo918/documento951/V2, carga733 y reserva SQL276/UUIDb7deeb6c-939e-8a0e-a7e3-74bb61e9482b**. Dos objetos R2 exactos —origen UUID y definitivo— inventariados con ETags opacos; pisos918/733/276 y selector951/918. CUSTODIA_CONTABLE; maestros, FILE887, CASE_E,910/911/912/915, V1/917, OC950 y grupo348 excluidos; CSV OFF. Invocador institucional one-shot y retorno T2 OFF preparados. Sólo sintaxis, rechazo sin autorización y preflight OFF verificados; **PHYSICAL_DELETE=NO**. Autorización PO específica pendiente, sin barrido retroactivo ni cambio persistente.

Se preservan identidad funcionalf314f23d9d10515ffdaf56ff074d0ba131772354d5b592fd4ed3d6a88e27fc16, build7e461f86b0a6813690cbc4a750bd8625f977f6be7d84f545dcc551f9a57022e0 y runtime86998a6163a18f0c0eef859d357d487d3261fb0e3f0cf4c08d130ca63cd592ae. Sin cambios funcionales, recompilación ni reinicio. T2 sesión60627, R24 MainPID4665 y worker preservados. Inventario91 rutas:83 funcionales y8 documentales. Botones PO hash40c753f1c012d80a23af572fd1470370948329f9b32dce7c87a6113ffd5115bf intacto.

Recibo unificado, métricas, plan DELETE, comandos futuros y hashes: `/home/loxi1/bbti-evidence/performance-critical-path-effective-delta-review-r1/implementation-dev-r1-20261216/t2-prebuilt-candidate-resume-r1-20261221T205629Z/auth-gateway-lab3005-resume-r2-20261222T142947Z/mvp-effective/accumulated-closure-r1-20261223/focal-resolution-r1/final-runtime-performance-closure-r1/integrated-final-candidate-closure-r1/versioning-identity-functional-closure-r1/final-single-witness`. MSE_ACTUAL_HANDOFF y delta R3 actualizados; no instalación de manuales afirmada. Identidad documental separada en FINAL_DOCUMENTARY_IDENTITY.json, sin hash circular ni atribución al build previo. Sin commit, push, migraciones, producción ni nuevos gates.


### Aceptación física DELETE DEV — archivo918 / reserva276

ACTION=BBTI_CODEX_FINAL_DELETE_DEV_PHYSICAL_ACCEPTANCE_R1. PO autorizó exclusivamente origen técnico y definitivo V2 de951/918/reserva276/carga733, mediante archivo de autorización custodiado. PERFORMANCE y versionado permanecen CLOSED_PASS; no se repitieron. **DELETE físico técnico=PASS; aceptación visual PO=PASS_VISOR_Y_DESCARGA_V1_V2; DELETE efectivo final=OFF.** No habilitación permanente ni autorización de acumulados.

El mecanismo institucional alGuardar([951],[918]) reclamó sólo reserva276 y operó bajo lease/CAS/exclusión física. Trigger efectivo protege claves/contexto confirmados. La guarda instrumental del transporte permitió sólo esas dos claves, If-Match exacto y un intento por objeto; rechazó otros métodos de escritura y repeticiones. Siete pruebas offline de esa guarda PASS. No se implementó otro archivador ni DELETE directo.

OrigenUUID:documentos/2026/12/BBTEC/728da47c-e3a4-4685-a52a-a0ad100a827b__FINAL_V2.pdf; definitivo:documentos/2026/12/BBTEC/OC_963204986_350__FACTURA_P905-922016438_20100246172__V2.pdf. Ambos enviaron If-Match opaco d7233dc6578901d26918f4156d7975e6 (con comillas en HTTP), recibieron204 y luego HEAD404. Origen intentoe9f2a6f0-9baf-4fd8-9629-def7ecfda021; definitivo intento2a15cafb-8c98-424b-9797-844c301b71d5. RequestId SDK no fue proporcionado; CF-Ray a6ea48397bad56b3-LIM y a6ea484f98df9530-LIM observados, sin inventar IDs. Auditoría durable de intención/respuesta/ausencia y estado ELIMINADO_ACREDITADO/COMPLETADO/NAS_VERIFICADO. Exactamente dos DELETE en esta invocación; no se afirma ausencia global de operaciones de terceros.

Postcheck independiente: NASV2 conserva726bytes/SHA648f659d23824353625f63c343ba7578af5b2c35413dade7d87a7a0bbe50af38; V1, maestros916/912, P3/P4/P5 y fingerprintFILE887/CASE_E y otros testigos preservados. Ambos objetos autorizados ausentes; R2 de maestros y V1 presentes. CSV OFF, ninguna nueva candidata ni migración.

El entorno apareció posteriormente sin procesos DEV/registro operativo y con PostgreSQL/NATS detenidos; no se acredita la causa de esa interrupción. Se restauraron los mismos contenedores (IDs/imágenes/IPs), procesos Auth/Gateway/worker y T2 foreground con artefactos/configuración congelados. No recreación, instalación de servicios ni recompilación. R24 sigue activo, unidad y entorno con hashes idénticos; PID actual4663 frente al histórico4665, sin reinicio por esta intervención. No se presenta continuidad ininterrumpida de PID. Configuración ON existió sólo en el proceso operativo ya terminado; T2 restaurado carga tres flagsfalse mediante preload finito verificado.

Source funcionalf314f23d9d10515ffdaf56ff074d0ba131772354d5b592fd4ed3d6a88e27fc16 y build7e461f86b0a6813690cbc4a750bd8625f977f6be7d84f545dcc551f9a57022e0 preservados. Runtime anterior86998a6163a18f0c0eef859d357d487d3261fb0e3f0cf4c08d130ca63cd592ae es histórico; nueva configuración/procesos acreditados enRUNTIME_CONFIG_AFTER.json. Inventario91rutas/83funcionales/8documentales; botonesPOhash40c753f1c012d80a23af572fd1470370948329f9b32dce7c87a6113ffd5115bf preservado. Identidad documental se calcula separadamente, sin atribuir esta actualización al build anterior.

Evidencia única `/home/loxi1/bbti-evidence/performance-critical-path-effective-delta-review-r1/implementation-dev-r1-20261216/t2-prebuilt-candidate-resume-r1-20261221T205629Z/auth-gateway-lab3005-resume-r2-20261222T142947Z/mvp-effective/accumulated-closure-r1-20261223/focal-resolution-r1/final-runtime-performance-closure-r1/integrated-final-candidate-closure-r1/versioning-identity-functional-closure-r1/final-single-witness/delete-physical-acceptance-r1`. Ruta PO: http://localhost:3005/almacen/889/editar?grupoFacturaId=350, Factura951, versiones917/V1 y918/V2. PO confirmó «PASS visual y descarga V1/V2»; se custodiaron respuesta literal y eventos reales del visor200. No queda aceptación visual pendiente; no repetir uploads, confirmaciones ni DELETE. La revisión institucional/promotion productiva requiere autorización separada; sin commit/push/GHCR/EC2/producción.


**Incidencia y comando de continuidad T2:** el PO utilizó T2_GAP01_GAP02_MANUAL_R1.sh, cuya guarda STOP_SOURCE28 conserva28 entradas ancestrales. Fallaron igualdad de conjunto (43 pendientes frente28;15 añadidas) y bytes de3 archivos originales; no falló la longitud28 ni hubo corrupción del candidato final. SOURCE28_EXACT_DIAGNOSIS.json y log original custodiados. No se modificó el instrumento ancestral.

Comando manual canónico vigente:

```bash
bash /home/loxi1/bbti-evidence/performance-critical-path-effective-delta-review-r1/implementation-dev-r1-20261216/T2_FINAL_CANDIDATE_OFF_R1.sh
```

Ese launcher valida Source83, build congelado, dependencias, configuración, propiedad de procesos, worker/R24 y DELETE OFF. Si T2 ya está READY no duplica ni reinicia. Si falta una dependencia o cambió la identidad, se detiene; no adopta otro runtime. La rama de arranque conserva el mecanismo foreground/execve institucional. SHA del launcher5968f536012a9b470de54f8c7c1d77282d2b9134fc82112c5d7d133b778fac31, helperc13abc73d8cc01d3ab38beb934046ad825c6bc694efd2847f2313fcffda7769d. No se hizo otro reinicio para su comprobación. Artefactos funcionales y botones PO permanecen intactos.

**Cierre del alcance DEV:** aceptación técnica y PO PASS, DELETE finalOFF, CSV OFF, habilitación permanente NO AUTORIZADA. Listo para revisión de integración MSE Actual; promoción productiva requiere autorización separada y una release integrada que incluya todo el delta acumulado Source/worker. Observación PO OP284400/4000 y límite externo Gateway55s frente presupuesto internoTEMP330s se conservan, no se adjudican ni corrigen aquí. No afirmar instalación R3 o recepción Bibliotecario: se entrega delta y legado, no esos actos. Recibo definitivo RETURN_RECEIPT.txt, identidad documental separada y SHA256SUMS en el expediente citado.


---

## 2026-12-23 — Publicación integrada GHCR y continuidad predeploy

ACTION=BBTI_GHCR_INTEGRATED_FREEZE_51505608838_R1
Repository=SOURCE

Adenda incremental. Preserva el historial institucional.
No acredita despliegue ni autoriza intervención productiva.

### Identidades acreditadas

- SOURCE funcional publicado: `5288bf91859551633b40df6d5e1915b50df8a68f`.
- Enterprise constructor: `2670699ccdb17a50932558fe7a675b5a5c6f9203`.
- Identidad funcional validada: `f314f23d9d10515ffdaf56ff074d0ba131772354d5b592fd4ed3d6a88e27fc16`.
- Equivalencia funcional SOURCE/Enterprise: 83/83 PASS.
- Matriz de promoción reconciliada: 91/91 PASS.
- Workflow: `.github/workflows/build-images.yml`.
- Build Docker Images #47.
- Run GHCR: `51505608838`.
- Rama main; workflow_dispatch; components=all.
- Resultado SUCCESS; duración 4m17s; cuatro imágenes.
- Job ID y attempt: no recuperados; no inferidos.
- Método institucional: interfaz web; gh CLI excluido.
- Congelación UTC: `2026-12-24T04:12:10.790259+00:00`.
- Índices OCI y manifests ejecutables: 4/4 PASS.
- Checksums del expediente GHCR: 13/13 PASS.

[Run acreditado](https://github.com/BBTI-SAC/documental-platform-bbti-prod/actions/runs/51505608838).

### Imágenes inmutables

Plataforma ejecutable: linux/amd64.
No utilizar latest como identidad de despliegue.

#### api-gateway

- Tag constructor: `ghcr.io/bbti-sac/documental-platform-bbti-prod/api-gateway:2670699ccdb17a50932558fe7a675b5a5c6f9203`.
- Índice OCI: `sha256:fe391d094496cee41572af779ea8725a7224cd2efd6bd144a01ee02e0cc5264d`.
- Manifest ejecutable: `sha256:a606e3fd56c572ab6c1fae81f9114a32eec5173fcb3ace21e95c658805d74bc6`.
- Config digest: `sha256:eb650cb073dbe6be2e6bcadf6b153baed632cc327daae044cec008e95666de6a`.
- Referencia inmutable: `ghcr.io/bbti-sac/documental-platform-bbti-prod/api-gateway@sha256:a606e3fd56c572ab6c1fae81f9114a32eec5173fcb3ace21e95c658805d74bc6`.

#### ms-auth

- Tag constructor: `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-auth:2670699ccdb17a50932558fe7a675b5a5c6f9203`.
- Índice OCI: `sha256:40af382e3cf28bcbe6d7d74f837462058b3955d6c7a02b21c85344ae3fbdaaee`.
- Manifest ejecutable: `sha256:90d05300f526ec78932214ac4a5cb29b1354d03f5770a884ed3b99d72f23be9f`.
- Config digest: `sha256:385f1861a03c2b1dec39164c1974508a942ccd6e3bcee6e7a56247dcfd1047d7`.
- Referencia inmutable: `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-auth@sha256:90d05300f526ec78932214ac4a5cb29b1354d03f5770a884ed3b99d72f23be9f`.

#### ms-documentos

- Tag constructor: `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-documentos:2670699ccdb17a50932558fe7a675b5a5c6f9203`.
- Índice OCI: `sha256:5a90db0d28d526409158331ac435836e4401567e8c8374c137fcf3f28a26ec6e`.
- Manifest ejecutable: `sha256:c2cf309cccc2c7cb943a3bc203ea9657a61829386259a4e4c5fc16f4f521badf`.
- Config digest: `sha256:44159ac17a3132f77586b90952aca5e7acd069051c84127b9878894e47392cba`.
- Referencia inmutable: `ghcr.io/bbti-sac/documental-platform-bbti-prod/ms-documentos@sha256:c2cf309cccc2c7cb943a3bc203ea9657a61829386259a4e4c5fc16f4f521badf`.

#### web-admin

- Tag constructor: `ghcr.io/bbti-sac/documental-platform-bbti-prod/web-admin:2670699ccdb17a50932558fe7a675b5a5c6f9203`.
- Índice OCI: `sha256:4466c04fcef833b90999560a72c72214c8824a845f9bed7324fd2fc5d6fbddfc`.
- Manifest ejecutable: `sha256:dc540279c0d3221bef1dacb61d858031cee941996522866519be39dbbb866d88`.
- Config digest: `sha256:e008dd0a6ea34480158a91e4070ea9e976d026245f424336a4888934c7de2b5e`.
- Referencia inmutable: `ghcr.io/bbti-sac/documental-platform-bbti-prod/web-admin@sha256:dc540279c0d3221bef1dacb61d858031cee941996522866519be39dbbb866d88`.

### Continuidad productiva

- Baseline funcional productivo anterior: `e8fd19d3f0bbbb755dad5b2e47e281e7fc74675e`.
- Constructor productivo anterior: `b8bc77df15c621ca4c93eaa967ee9b0f6c99bc0f`.
- GHCR anterior: run 49619614078.
- Preservar el delta acumulado; no asumir PERFORMANCE ya desplegado.
- PERFORMANCE DEV y DELETE físico focal DEV: CLOSED_PASS.
- Instalación coordinada del worker OCR host: requerida.
- Delta worker: ocho rutas; requirements.txt sin cambios.
- Preservar unidad systemd, venv, configuración, jobs y spools.
- Transición prevista: worker dual primero, backend V2 después; strict sólo tras drenaje y aceptación.
- Activación V2 productiva no autorizada.
- Preservar políticas DELETE productivas existentes y HOLD de maestros.
- Migraciones nuevas requeridas: NO; árbol SQL sin cambios.
- No ejecutar nuevamente migraciones históricas.
- Rollback compatible con custodia NAS; no retorno ciego a R2.
- Observaciones preservadas: Gateway 55s/TEMP 330s; OP284 400/4000.

### Evidencia y límites

- Expediente local: `/home/loxi1/bbti-evidence/performance-critical-path-effective-delta-review-r1/implementation-dev-r1-20261216/t2-prebuilt-candidate-resume-r1-20261221T205629Z/auth-gateway-lab3005-resume-r2-20261222T142947Z/mvp-effective/accumulated-closure-r1-20261223/focal-resolution-r1/final-runtime-performance-closure-r1/integrated-final-candidate-closure-r1/versioning-identity-functional-closure-r1/final-single-witness/delete-physical-acceptance-r1/source-enterprise-integration-r1/ghcr-freeze-51505608838`.
- Recibo: `GHCR_INTEGRATED_FREEZE_R1.json`.
- Inventario: `SHA256SUMS`.
- Procedimiento coordinado: `GHCR_WORKER_EC2_PREPARATION.md`.
- Delta OCR: `OCR_WORKER_DELTA.json`.
- Revisión institucional: `INSTITUTIONAL_REVIEW_AND_EXECUTION_BOUNDARY.md`.
- SOURCE y Enterprise: publicados antes de esta adenda.
- Publicación documental de esta adenda: pendiente de ejecución.
- EC2: no ejecutado ni autorizado.
- Instalación OCR host: no ejecutada ni autorizada.
- Migraciones y DELETE adicional: no autorizados.
- CODEX=PAUSED; NEW_GATES=0.
- ONE_INTEGRATED_RELEASE=PRESERVED.


## Adenda rectora postdeploy — 24/12/2026 — E38-E

ACTION=BBTI_G4_INSTITUTIONAL_FINAL_CLOSURE_R1. NORMAL/R1; ONE_INTEGRATED_RELEASE. Esta adenda supera estados predeploy incompatibles; preserva antecedentes.

SOURCE funcional 5288bf91859551633b40df6d5e1915b50df8a68f; SOURCE predeploy documental 5385f27d41b835b5f1f64ff4ae149ae2f1b2f1e6; Enterprise constructor 2670699ccdb17a50932558fe7a675b5a5c6f9203; Enterprise documental y checkout EC2 al despliegue c7192d5d3ae6041b8a31be6012b76d78b0fe54b5. GHCR 51505608838, 4/4 linux/amd64: conservar los digests completos de la adenda inmediatamente anterior. Release EC2 `/home/ubuntu/releases/documental-platform-bbti/integrated-51505608838-2670699c-r1`. Despliegue E29–E33 y salud PASS según retornos PO; cuatro aplicaciones recreadas con imágenes congeladas, NATS/Traefik preservados. Worker systemd ocho rutas verificadas, DUAL activo, un subscriber OCR; backend V2 OFF. No equiparar instalación con activación V2. SQL0037 previamente aplicado, ledger25/25 reportado; sin nueva migración para este release.

Aceptación PO 24/12 E38-D: Compras, Almacén, Finanzas y Contabilidad PASS funcional 4/4; observaciones técnicas preservadas. E35 testigos OC003120/003012, grupo154, archivos526–532, Factura y Guía V2; asociación accidental de Guía/NI a otra OC observada por PO, sin reparación autorizada. Finanzas OP177 grupo155, documento536, TEMP373, Factura537 archivo533, F053-229548, emisión 15/04/2026, PEN77.57: OCR DONE con revisión manual del importe, PROMOTED, REGULARIZADO, bandeja confirmada. No acredita pago nuevo ni NAS/DELETE físico del archivo533. Recursos gráficos desplegados; aceptación visual pendiente.

E36/E37: cinco maestros protegidos, dos Facturas con DELETE acreditado según retorno; origen técnico residual y acoplamiento de limpieza a DELETE semántico investigados. No autorizar limpieza adicional. HOLD DELETE maestros OC_OS/RECEPCIONES; origen técnico NOT_AUTHORIZED; conservar política PROD vigente sin ampliar alcance, DEV DELETE OFF. OCR V2 HOLD; Gateway55s vs presupuesto interno330s ; observación DEV OP284 del 22/12: obligación PEN400 frente a Factura registrada manualmente por PEN4000, grupo347 REGULARIZADO. Discrepancia de negocio preservada, no defecto demostrado ni reparación autorizada; antecedente LEGADO_INTEGRAL_CONOCIMIENTO_MSE34A_MSE35A_BBTI_2026-12-23_R2_FINAL.md. Regularización automática, vista, independencia de maestros y aislamiento de recuperación pertenecen al siguiente requerimiento; motor diario existente no acredita cron instalado. No afirmar independencia física integral ni recuperación NAS probada.

G4 documental en curso: publicar delta SOURCE, adaptar Enterprise, sincronizar EC2 docs-only sin Docker pull/build/recreate, comparar runtime y configuración, actualizar R3 y apoyo, revisión MSE Actual y recibo Bibliotecario A. Identidades finales de commits documentales se registran en recibos posteriores, sin autorreferencia. R4=NO; NEW_GATES=0; CODEX=PAUSED.
