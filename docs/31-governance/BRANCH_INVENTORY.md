# Inventario SOURCE y Enterprise

## Continuidad Git reconciliada — 11/11/2026

Acción `MSI_CODEX_GIT_MANIFEST_CONTINUITY_RECONCILIATION_R4`. Fecha del cliente America/Lima. Esta sección prevalece sobre las instantáneas inferiores; sus textos se conservan como antecedentes. Inventario de lectura y edición documental local exclusivamente: sin commits, stage, push, cambios de ramas, integraciones ni promoción.

### Referencias actuales y protección

| Identidad | Estado acreditado |
| --- | --- |
| SOURCE main local y remoto consultado | `89cd4c6e8b33c029bcce50b5d5fefaa4d84979e5`, COMMITTED_AND_PUSHED |
| SOURCE checkout principal | `fix/bbti-finanzas-op-periodo-documental-r1`, HEAD `034a1abc7af9b4fe1a107dbe72ad3893e1f47992`; 40 unstaged + 8 untracked, índice vacío |
| Respaldo SOURCE local y remoto | `backup/source-pending-p3-release-20261103` → `034a1abc7af9b4fe1a107dbe72ad3893e1f47992`, preservado |
| Enterprise main local/remoto y checkout principal | `f80d05e80b522c18ab20751a7e18a9e6f626984c`, limpio antes de estas tres ediciones documentales |
| Base de edición SOURCE existente | `/home/loxi1/projects/apps/documental-platform-almacen-filter-r1`, rama `fix/almacen-bandeja-double-filter-r1`, HEAD igual a main; limpio antes de estas tres ediciones; no se cambió de rama |
| Ancestro SOURCE activo / SOURCE main | `d7c89d53be79a423ee51507b968a462d675b8def`; 7 commits exclusivos de respaldo, sin reintegración automática |
| Ancestro común acreditado SOURCE main / Enterprise main | `9e166aa69a268c6aec0deb64d2cc89e456ae2c9e`; incorporación de producto por contenido, no igualdad de commits |

Los 54 worktrees registrados se identificaron por metadatos y existencia; se leyeron HEAD/estado de todos los presentes. Los registros ausentes marcados prunable **no se eliminaron** y no acreditan conservación de sus antiguos cambios sin commit. No son checkouts activos desconocidos. Todo registro y referencia queda protegido.

De las 48 entradas del SOURCE principal: 41 contenidos no secretos coinciden con main; 4 son versiones anteriores de archivos actualizados por el producto validado; dos son .bak excluidos y una es configuración privada inspeccionada solo por metadatos. Esto no permite borrar el dirty ni tratar los siete commits de respaldo como siete cambios nuevos de producto. Comparación por historia y por contenido son controles distintos.

Archivos de la captura antigua que difieren del producto main actual:

- `apps/ms-documentos/src/documentos/tmp/tmp.service.ts`
- `apps/ms-documentos/src/expedientes/expedientes.controller.ts`
- `apps/ms-documentos/src/expedientes/expedientes.repository.ts`
- `apps/ms-documentos/src/expedientes/expedientes.service.ts`

### UX Compras OC/OS y Subir Facturas — integración acreditada

Complemento `MSI_CODEX_R4_UX_DOCUMENTATION_COMPLETION_R1`, autorizado por PO. La verificación focal `CODEX_R4_UX_CONTINUITY_REPORT` acreditó estos cambios en código; no existe trabajo funcional pendiente de reintegración para este alcance:

| Integración | Commit |
| --- | --- |
| SOURCE producto, ya incluido en main | `1ebdbf4f82ec3cae84b6a6caafc979353af2172a` |
| Enterprise producto, ya incluido en main | `7323e1b0ae62584c08714d06ab5bbf6bbd036292` |

Archivos: `apps/web-admin/src/components/compras/NuevoExpedienteWizard.tsx`, `apps/web-admin/src/components/compras/CompraExpedienteEditor.tsx` y `apps/web-admin/src/components/ocr/OcrValidationModal.tsx`. La revisión R3 comprobó igualdad byte a byte entre candidato, SOURCE main y Enterprise para estos tres componentes. No se repitió esa revisión funcional ni se ejecutaron pruebas en este complemento documental.

Alcance integrado: terminología visible de carga OC/OS y simplificación de acciones del modal de Compras para OC, OS y FACTURA. `accionesComprasSimplificadas` oculta Rechazar OCR y Guardar cambios en ese contexto. Cancelar y X son cierres visuales; Guardar y confirmar es la acción de persistencia/confirmación. Ocultar creación manual solo contrae ese formulario, no un modal OCR. Comportamiento y excepciones de modo: [Manual operativo](../29-operations-manual/README.md).

Esta integración UX no es Mi Perfil ni G2-B, que conservan sus estados independientes. El código integra el producto de 26 archivos publicado mediante GHCR #34 y registrado en el manifest Enterprise `f80d05e8`; la publicación de imágenes no acredita un despliegue productivo posterior al MVP aceptado. No se modifica ese manifest histórico ni se añaden cambios posteriores a sus digests.

### Estados que no deben confundirse

- **ACCEPTED / DEPLOYED histórico:** MVP aceptado por PO el 05/11/2026, SOURCE funcional `88edc03136a446308d8b18fa778bdccf6c002be3`, Enterprise funcional `a57c328cbf62de39aa91ed541ae32b449927a5b6`. Aceptación documental SOURCE `aef47ca8c307449d2d985128196c297102e80a4d` / Enterprise `dcf14470e80519d3a6f1114180a4652a27de4017`. No se revalidó EC2 en R4; es el último despliegue aceptado acreditado localmente.
- **BUILT_NOT_DEPLOYED:** release Enterprise manifest `f80d05e80b522c18ab20751a7e18a9e6f626984c`, producto SOURCE `1ebdbf4f82ec3cae84b6a6caafc979353af2172a` → Enterprise `7323e1b0ae62584c08714d06ab5bbf6bbd036292`, build `2ed7dd0f2e73b58d6d595606af56b8477e9496e8`. Actions#34/run42401171156: SUCCESS, comprobado por API de lectura en R4, fecha 07/11/2026. No prueba despliegue.
- **POST_RELEASE_SOURCE_CHANGES:** `89cd4c6e8b33c029bcce50b5d5fefaa4d84979e5` del 09/11/2026, Almacén, único commit main posterior a la referencia SOURCE `5efcb743...` vigente al publicar GHCR. Enterprise no tiene commits posteriores a f80d05e8. No añadir 89cd4c6e a los digests existentes.
- **IMPLEMENTED_NOT_INTEGRATED:** Mi Perfil UX en el candidato local; G2-B en una exportación sin .git. No forman parte del release GHCR.
- **PARTIAL_HOLD:** P3/R3, PRE_PUT todavía no cerrado funcionalmente.

### Commits posteriores al cierre de aceptación del MVP

El rango se fija en los commits documentales de aceptación del 05/11; no confundir los commits de preflight previos con cambios posteriores al despliegue.

SOURCE `aef47ca8..main`:

```text
65492bb0a6f2b70bf62b28b54677ba0ad273592d docs: update post-MVP successor continuity for NAS preparation
1ebdbf4f82ec3cae84b6a6caafc979353af2172a fix: integrate LAB-validated OCR supplier and Compras Almacen periods
ae478918e4ae7241a2944c2c776a9e486d807648 feat(dev): isolate Auth NATS namespace with unchanged auth default
5efcb743245f38662cb3e4960ee91ad6a7ab2232 docs: record LAB3005 product integration and separate DEV support
89cd4c6e8b33c029bcce50b5d5fefaa4d84979e5 fix(almacen): remove redundant frontend search filtering
```

Enterprise `dcf14470..main`:

```text
44340e491f9b68952978320c30bf2227000fb6bc docs: update post-MVP successor continuity for NAS preparation
7323e1b0ae62584c08714d06ab5bbf6bbd036292 fix: integrate SOURCE LAB-validated OCR and Compras Almacen product
562387e042ee9e7a3d824dd9ecfe0ec079520296 docs: record selective SOURCE product integration into Enterprise
2ed7dd0f2e73b58d6d595606af56b8477e9496e8 ci: prepare selective Documentos Web publication and preflight manifest
f80d05e80b522c18ab20751a7e18a9e6f626984c docs: bind verified Documentos Web GHCR digests and production preflight
```

Siete commits exclusivos de la rama protegida, respecto de SOURCE main:

```text
cdf11b3f88c5ecec88c4023c1905334a02a49751 backup(p3): preserve secure upload recovery and fencing work
3ffb528bd20b90a5f128c1f8f3a4831f6905cca8 backup(temp): preserve invoice RH and document recovery work
3071cfe622e49734bce5c0c7ee2ef1e7030a3105 backup(periodos): preserve documental period and warehouse work
b818fe58e52ac38d6531abc1aba2bafa56496ce5 backup(compras): preserve temporary upload and recovery work
33ef483d0feb728b0794e6454cffce4875bdece1 backup(finanzas): preserve payment support and recovery work
d1454ac11323dd98236e5fdd8b9db4f01ddbae3f backup(core): preserve transversal documental contracts and tests
034a1abc7af9b4fe1a107dbe72ad3893e1f47992 backup(aux): preserve infrastructure and R2 diagnostic utilities
```

### Ramas: historia, publicación y conservación

`exclusivos` es el número de commits fuera de main por ascendencia, no una afirmación de cambios funcionales faltantes. `no publicados` cuenta commits no alcanzables desde ninguna rama anunciada por el servidor. COMMITTED_AND_PUSHED puede significar publicado mediante main u otra rama; no implica que la rama local del mismo nombre exista en el servidor. El estado origin/* local no se actualizó mediante fetch.

#### SOURCE

| Rama | HEAD | Exclusivos main | Merge-base main | No publicados | Publicación | Upstream local |
| --- | --- | ---: | --- | ---: | --- | --- |
| `backup/pre-2-1C-178cf9db` | `178cf9db6bb1c337c8cc6551c648b1d5cd107e50` | 0 | `178cf9db6bb1c337c8cc6551c648b1d5cd107e50` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `backup/regularizacion-2-1C-0f5117fc` | `0f5117fcaf27de77d1cfb14ff71fef1c40f4da88` | 3 | `4217af700419692f6ffd01d6ff72beae6b5da623` | 3 | COMMITTED_NOT_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `—` |
| `backup/source-pending-p3-release-20261103` | `034a1abc7af9b4fe1a107dbe72ad3893e1f47992` | 7 | `d7c89d53be79a423ee51507b968a462d675b8def` | 0 | COMMITTED_AND_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `origin/backup/source-pending-p3-release-20261103` |
| `chore/documental-v2-preparacion-activacion-2-1C` | `303b8afded8c5634dbd1f0d1a58b93893b2fc295` | 0 | `303b8afded8c5634dbd1f0d1a58b93893b2fc295` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `chore/estabiliza-docker-puertos-post-mvp` | `6cb2ae5131d3a24966f38e6184795c56e51c5455` | 0 | `6cb2ae5131d3a24966f38e6184795c56e51c5455` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/chore/estabiliza-docker-puertos-post-mvp` |
| `chore/tech-workspace-resolution-diagnostico-2-1C` | `303b8afded8c5634dbd1f0d1a58b93893b2fc295` | 0 | `303b8afded8c5634dbd1f0d1a58b93893b2fc295` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `demo/frontend-final-2-1C` | `48e2335305ea5978e75246ee96649a0e79c57d2c` | 0 | `48e2335305ea5978e75246ee96649a0e79c57d2c` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/demo/frontend-final-2-1C` |
| `demo/local-flujo-documental-2-1C` | `d8297bac0dcec49ea0758c1d10b8e1e99a8bb923` | 0 | `d8297bac0dcec49ea0758c1d10b8e1e99a8bb923` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `docs/continuidad-mvp-upload-erp` | `87392d29793f7d7031d0804a7d19af09f7da3dc7` | 1 | `9e166aa69a268c6aec0deb64d2cc89e456ae2c9e` | 0 | COMMITTED_AND_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `origin/docs/continuidad-mvp-upload-erp` |
| `docs/source-development-release-standard-r1` | `189f22ff8e51791584bcf421c83c4db7ac950132` | 0 | `189f22ff8e51791584bcf421c83c4db7ac950132` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `docs/sprint-2-1B-contrato-tecnico` | `15b00c5c48352db36b671faab474d4469f33f81b` | 1 | `ffc6ca62b66e391f0e175e0d72a146ff6a30e2f2` | 0 | COMMITTED_AND_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `origin/docs/sprint-2-1B-contrato-tecnico` |
| `docs/sprint-2-1C-contrato-carga-documental-segura` | `c7c4eb80a521515c7cb45f32c060c9062ba27027` | 0 | `c7c4eb80a521515c7cb45f32c060c9062ba27027` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/docs/sprint-2-1C-contrato-carga-documental-segura` |
| `docs/standard-minimal-patch-g2-r1` | `88305c864df33368c47e770e45a05c29355735c7` | 0 | `88305c864df33368c47e770e45a05c29355735c7` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `docs/technical-manuals-institutional-alignment-r1` | `88305c864df33368c47e770e45a05c29355735c7` | 0 | `88305c864df33368c47e770e45a05c29355735c7` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `entregable/mvp-multiarea-ui` | `d00a9e76da6d6caaa9a52896e451be1b0bdae408` | 3 | `99d6f6959298a889eed69b594f6c29f638265268` | 3 | COMMITTED_NOT_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `—` |
| `feat/auth-users-standard-g2-r1` | `a393932aea98c5e1b0736694b980997ebd4b0f98` | 0 | `a393932aea98c5e1b0736694b980997ebd4b0f98` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `feat/documental-v2-adaptador-gateway-carga-segura-2-1C` | `c389031a62d080689fe3e590a92e9a2a8fd875be` | 2 | `5e338276ac14c5d8829890a7e72237f1a488455b` | 0 | COMMITTED_AND_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `origin/feat/documental-v2-adaptador-gateway-carga-segura-2-1C` |
| `feat/documental-v2-auditoria-visual-2-0D2` | `8df67eb35341dd78d765e19960d91c3f677369e9` | 0 | `8df67eb35341dd78d765e19960d91c3f677369e9` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/feat/documental-v2-auditoria-visual-2-0D2` |
| `feat/documental-v2-carga-segura-2-1C` | `a04f3278e94b3d56edadb5178e75fe8b2df494d0` | 0 | `a04f3278e94b3d56edadb5178e75fe8b2df494d0` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/feat/documental-v2-carga-segura-2-1C` |
| `feat/documental-v2-carga-segura-backend-2-1C` | `ce0fe4fbe8d73752d86d5e5edbc4585299fba591` | 0 | `ce0fe4fbe8d73752d86d5e5edbc4585299fba591` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/feat/documental-v2-carga-segura-backend-2-1C` |
| `feat/documental-v2-consolidacion-2-0D0` | `0f42defaed7fd42a1ae1e3d97130cb61bc04b23d` | 0 | `0f42defaed7fd42a1ae1e3d97130cb61bc04b23d` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/feat/documental-v2-consolidacion-2-0D0` |
| `feat/documental-v2-exposicion-interna-carga-segura-2-1C` | `4c05f596fe6a3af600f9b571bd0c75bd1f3dd746` | 2 | `5e338276ac14c5d8829890a7e72237f1a488455b` | 2 | COMMITTED_NOT_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `—` |
| `feat/documental-v2-gateway-carga-segura-2-1C` | `4c05f596fe6a3af600f9b571bd0c75bd1f3dd746` | 2 | `5e338276ac14c5d8829890a7e72237f1a488455b` | 2 | COMMITTED_NOT_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `—` |
| `feat/documental-v2-model` | `83dd09de1e0eb1906729a7e55d1254dad4852656` | 0 | `83dd09de1e0eb1906729a7e55d1254dad4852656` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/feat/documental-v2-model` |
| `feat/documental-v2-operacion-2-0A` | `6d27671e0f6c606f4700e410767adf99b72077b1` | 0 | `6d27671e0f6c606f4700e410767adf99b72077b1` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `feat/documental-v2-operacion-2-0B` | `7c1afe7ea18f376a84527e38e8bd08d068e76db4` | 0 | `7c1afe7ea18f376a84527e38e8bd08d068e76db4` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/feat/documental-v2-operacion-2-0B` |
| `feat/documental-v2-operacion-2-0C` | `8e7457cc78983233988c5c5599053db8aeced009` | 0 | `8e7457cc78983233988c5c5599053db8aeced009` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/feat/documental-v2-operacion-2-0C` |
| `feat/documental-v2-operacion-2-1B` | `303b8afded8c5634dbd1f0d1a58b93893b2fc295` | 0 | `303b8afded8c5634dbd1f0d1a58b93893b2fc295` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/feat/documental-v2-operacion-2-1B` |
| `feat/documental-v2-trazabilidad-2-0D1` | `070d24177d545a9816252c3dcbca86146bc9a556` | 0 | `070d24177d545a9816252c3dcbca86146bc9a556` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/feat/documental-v2-trazabilidad-2-0D1` |
| `feat/documental-v2-trazabilidad-consulta-2-0D1B` | `baef72d5d2393421a7aefd0f87efbd2f015c3ca5` | 0 | `baef72d5d2393421a7aefd0f87efbd2f015c3ca5` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/feat/documental-v2-trazabilidad-consulta-2-0D1B` |
| `feat/documental-v2-ux-carga-segura-2-1C` | `40ca51fb209711ea5c727a8044d1f4f20f5eef68` | 8 | `5e338276ac14c5d8829890a7e72237f1a488455b` | 8 | COMMITTED_NOT_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `—` |
| `feat/g2b-auth-version-r1` | `89cd4c6e8b33c029bcce50b5d5fefaa4d84979e5` | 0 | `89cd4c6e8b33c029bcce50b5d5fefaa4d84979e5` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `feat/op-regularization-feedback-ux` | `96e9d8d9064acd0cb5c8f2c9938ff8bf7cc9fc32` | 0 | `96e9d8d9064acd0cb5c8f2c9938ff8bf7cc9fc32` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `feat/test-failures-finanzas-filter` | `d7c89d53be79a423ee51507b968a462d675b8def` | 0 | `d7c89d53be79a423ee51507b968a462d675b8def` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `feature/r7-revision-contable-proveedores-op` | `081dbbc3547ecf2a3f2877177eb4e5c3cc6d0d17` | 0 | `081dbbc3547ecf2a3f2877177eb4e5c3cc6d0d17` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `fix/almacen-bandeja-double-filter-r1` | `89cd4c6e8b33c029bcce50b5d5fefaa4d84979e5` | 0 | `89cd4c6e8b33c029bcce50b5d5fefaa4d84979e5` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `fix/almacen-propagacion-contexto-v2` | `dc31e962da6732866358ae6d667047bc6974b874` | 4 | `99d6f6959298a889eed69b594f6c29f638265268` | 4 | COMMITTED_NOT_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `—` |
| `fix/api-gateway-workspace-resolution-2-1C` | `b66b1ba2343b12f13606c59e45664167162a37ac` | 0 | `b66b1ba2343b12f13606c59e45664167162a37ac` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/fix/api-gateway-workspace-resolution-2-1C` |
| `fix/bbti-finanzas-op-periodo-documental-r1` | `034a1abc7af9b4fe1a107dbe72ad3893e1f47992` | 7 | `d7c89d53be79a423ee51507b968a462d675b8def` | 0 | COMMITTED_AND_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `—` |
| `fix/compras-recuperacion-validacion-pendiente` | `91f14d7dc6ed51bfbf023e92baa354492ccdbd99` | 0 | `91f14d7dc6ed51bfbf023e92baa354492ccdbd99` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/fix/compras-recuperacion-validacion-pendiente` |
| `fix/demo-frontend-adjuntos-ocr` | `48e2335305ea5978e75246ee96649a0e79c57d2c` | 0 | `48e2335305ea5978e75246ee96649a0e79c57d2c` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/demo/frontend-final-2-1C` |
| `fix/mvp-aislamiento-visual-compras` | `d67a70267d64cd127412985fb745c4d072f2c7ce` | 3 | `99d6f6959298a889eed69b594f6c29f638265268` | 3 | COMMITTED_NOT_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `—` |
| `fix/ocr-temp-r2-filename-compat` | `5ef5c03e06c2c600103b71b41dc55551641dab38` | 0 | `5ef5c03e06c2c600103b71b41dc55551641dab38` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/fix/ocr-temp-r2-filename-compat` |
| `fix/proveedor-ruc-fallback-api` | `d8aeb9eb976d3c0aa98cdb7b7c96f2c03da0b21c` | 0 | `d8aeb9eb976d3c0aa98cdb7b7c96f2c03da0b21c` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `integracion/mvp-multiarea-cardinalidad` | `02f7a9f9d8abfe0192d86d19df77bccf7705692e` | 0 | `02f7a9f9d8abfe0192d86d19df77bccf7705692e` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/integracion/mvp-multiarea-cardinalidad` |
| `main` | `89cd4c6e8b33c029bcce50b5d5fefaa4d84979e5` | 0 | `89cd4c6e8b33c029bcce50b5d5fefaa4d84979e5` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/main` |
| `preserve/p8-ocr-infra-20261006` | `e3f0b39486a6e6d9204f8b6f44ebe1cfc3119efb` | 18 | `f5bf8ee5bdbc2630514b5e2126db3c3125665b4a` | 0 | COMMITTED_AND_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `origin/preserve/p8-ocr-infra-20261006` |
| `release/demo-v1` | `52c4b52f23575db6e08a39da8f8a9cb402217976` | 0 | `52c4b52f23575db6e08a39da8f8a9cb402217976` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `release/mvp-almacen-finanzas-20260909` | `0ff8fd55cfb0672f7fa57e3700f5750c10f15b68` | 15 | `f5bf8ee5bdbc2630514b5e2126db3c3125665b4a` | 0 | COMMITTED_AND_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `origin/release/mvp-almacen-finanzas-20260909` |
| `release/mvp-presentacion-2026-08` | `2003111159d339627f22bd7e50cf4d89714202cf` | 0 | `2003111159d339627f22bd7e50cf4d89714202cf` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/release/mvp-presentacion-2026-08` |
| `release/mvp-presentacion-2026-08-bbtec` | `8134dc335814db486ae3e917aa1b56c36dc11e8b` | 0 | `8134dc335814db486ae3e917aa1b56c36dc11e8b` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `release/v2-foundation` | `2bee587753b97b46bd180949027697d08e19fb3e` | 0 | `2bee587753b97b46bd180949027697d08e19fb3e` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `respaldo/integracion-documental-1557945c` | `a6d9185bdf3643d7286e500d75839f719cb6158c` | 0 | `a6d9185bdf3643d7286e500d75839f719cb6158c` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `respaldo/legado-sprint-2-1c-c7c4eb8` | `c7c4eb80a521515c7cb45f32c060c9062ba27027` | 0 | `c7c4eb80a521515c7cb45f32c060c9062ba27027` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `revision/fix-p0-aislamiento-principal-integracion` | `d3de32d779dd18e27f7ea9621e37267098e4f258` | 2 | `cf2bc3728630a993f2744042d44c36f0a361b6e3` | 2 | COMMITTED_NOT_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `—` |
| `revision/mvp-multiarea-consolidacion-preflight` | `d67a70267d64cd127412985fb745c4d072f2c7ce` | 3 | `99d6f6959298a889eed69b594f6c29f638265268` | 3 | COMMITTED_NOT_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `—` |
| `revision/mvp-ui-candidato-limpio` | `d00a9e76da6d6caaa9a52896e451be1b0bdae408` | 3 | `99d6f6959298a889eed69b594f6c29f638265268` | 3 | COMMITTED_NOT_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `—` |
| `show-current` | `034a1abc7af9b4fe1a107dbe72ad3893e1f47992` | 7 | `d7c89d53be79a423ee51507b968a462d675b8def` | 0 | COMMITTED_AND_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `—` |
| `test/fase3-validacion-integrada` | `759d19e44fb87b9bd85612fa64af936794b45770` | 2 | `cf2bc3728630a993f2744042d44c36f0a361b6e3` | 2 | COMMITTED_NOT_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `—` |
| `test/integracion-exposicion-carga-segura-2-1C` | `8d41aba1b2ee89d3448acb644b59e705c7f2fe6b` | 0 | `8d41aba1b2ee89d3448acb644b59e705c7f2fe6b` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `ux/bbtec-mvp` | `8b882690720cd685447843c466475cb9bec99f05` | 0 | `8b882690720cd685447843c466475cb9bec99f05` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `ux/bbti-demo-almacen-cleanup` | `d43ba6068733b393484e1e8d0aec9959345c9881` | 0 | `d43ba6068733b393484e1e8d0aec9959345c9881` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/ux/bbti-demo-almacen-cleanup` |
| `ux/bbti-presentacion-cleanup` | `8b882690720cd685447843c466475cb9bec99f05` | 0 | `8b882690720cd685447843c466475cb9bec99f05` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/ux/bbti-presentacion-cleanup` |
| `ux/compras-bandeja-ocos` | `3620822ded183d405d2dcbf055fc4ddb0d4d0fed` | 0 | `3620822ded183d405d2dcbf055fc4ddb0d4d0fed` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `ux/op-02-adjuntar-pago` | `5a67559088af2e7d9336c42b05a835a20b49569b` | 2 | `0c2c8a1367ddac0b7d4f2ba4bd22f4a0e4ba8332` | 2 | COMMITTED_NOT_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `—` |
| `ux/refinamiento-operativo-mvp` | `02f7a9f9d8abfe0192d86d19df77bccf7705692e` | 0 | `02f7a9f9d8abfe0192d86d19df77bccf7705692e` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `ux/refinamiento-operativo-mvp-final` | `8c1d65b7379f800a62755f4d9db4ff0ef7990916` | 0 | `8c1d65b7379f800a62755f4d9db4ff0ef7990916` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/ux/refinamiento-operativo-mvp-arch` |
#### Enterprise

| Rama | HEAD | Exclusivos main | Merge-base main | No publicados | Publicación | Upstream local |
| --- | --- | ---: | --- | ---: | --- | --- |
| `backup/enterprise-pre-promotion-r2-20260930` | `980f4baefd67ab796290471f014fb93f4788f923` | 0 | `980f4baefd67ab796290471f014fb93f4788f923` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `chore/c1-manual-ghcr-workflow` | `cd8232035e39a3e9f7ece385973b5e6b13767b2f` | 0 | `cd8232035e39a3e9f7ece385973b5e6b13767b2f` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `hotfix/prod-ocr-temp-filename-20261006` | `afab7f19b5344f297d960e861e6bf35b2457af43` | 1 | `22d2319b9c000bdffa817553a56ffdb6927ed74d` | 1 | COMMITTED_NOT_PUSHED; NOT_INTEGRATED_BY_ANCESTRY | `—` |
| `integration/enterprise-r2-po-20261023` | `e1f099faeb4dfdc9f2b49b9984fe211935875ff3` | 0 | `e1f099faeb4dfdc9f2b49b9984fe211935875ff3` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `—` |
| `main` | `f80d05e80b522c18ab20751a7e18a9e6f626984c` | 0 | `f80d05e80b522c18ab20751a7e18a9e6f626984c` | 0 | COMMITTED_AND_PUSHED; INTEGRATED | `origin/main` |

La rama remota SOURCE `review/c1-minimal-publishable-r1`, SHA `95bba524391bbe46ba3a3d601407b55356455f9d`, está anunciada en el servidor y su objeto existe localmente; no tiene ref origin/* local. Se registra sin fetch ni creación de referencias.

### Worktrees: observación previa y cambios documentales R4

Counts previos con índices staged/unstaged separados; `untracked` usa la agrupación normal de Git. No se inspeccionaron secretos ni se limpió ningún árbol. Las únicas modificaciones R4 previstas se indican expresamente.

| Repositorio | Ruta registrada | HEAD | Rama | Estado |
| --- | --- | --- | --- | --- |
| SOURCE | `/home/loxi1/projects/apps/documental-platform` | `034a1abc7af9b4fe1a107dbe72ad3893e1f47992` | `fix/bbti-finanzas-op-periodo-documental-r1` | 0 staged; 40 unstaged; 8 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-adaptador-gateway-carga-segura-2-1C` | `8d41aba1b2ee89d3448acb644b59e705c7f2fe6b` | `test/integracion-exposicion-carga-segura-2-1C` | 0 staged; 7 unstaged; 1 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-almacen-filter-r1` | `89cd4c6e8b33c029bcce50b5d5fefaa4d84979e5` | `fix/almacen-bandeja-double-filter-r1` | 0 staged; 0 unstaged; 0 untracked + 3 documentos R4 sin stage |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-carga-segura-2-1C` | `a04f3278e94b3d56edadb5178e75fe8b2df494d0` | `feat/documental-v2-carga-segura-2-1C` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-carga-segura-backend-2-1C` | `ce0fe4fbe8d73752d86d5e5edbc4585299fba591` | `feat/documental-v2-carga-segura-backend-2-1C` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-diag-scope-r2` | `ac2241fbff4892128d5c56f95c737f08abd373df` | `DETACHED` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-diag-scope-r2-ac2241fb` | `ac2241fbff4892128d5c56f95c737f08abd373df` | `DETACHED` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-exposicion-interna-2-1C` | `4c05f596fe6a3af600f9b571bd0c75bd1f3dd746` | `feat/documental-v2-exposicion-interna-carga-segura-2-1C` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-fase3-runtime` | `759d19e44fb87b9bd85612fa64af936794b45770` | `test/fase3-validacion-integrada` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-g2b-auth-version-r1` | `89cd4c6e8b33c029bcce50b5d5fefaa4d84979e5` | `feat/g2b-auth-version-r1` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-gateway-carga-segura-2-1C` | `4c05f596fe6a3af600f9b571bd0c75bd1f3dd746` | `feat/documental-v2-gateway-carga-segura-2-1C` | 0 staged; 1 unstaged; 1 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-main-integration` | `28be9e2af6ab0ea0df17eabd44fb9eb1d8c3e35d` | `DETACHED` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-mvp-candidate-f5bf8ee5` | `b78b1c8393e336271be8097d787a8991ca458b3a` | `DETACHED` | 0 staged; 1 unstaged; 1 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-mvp-candidate-r6` | `6af54aff62f1a1d5520b112f903501f9b0317955` | `DETACHED` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-op02-ux` | `5a67559088af2e7d9336c42b05a835a20b49569b` | `ux/op-02-adjuntar-pago` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-source-r2-isolated` | `dfc81aaa99567e9744fab93baccd71d24e29e30a` | `DETACHED` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-test-compras-carga-segura` | `a6d9185bdf3643d7286e500d75839f719cb6158c` | `respaldo/integracion-documental-1557945c` | 0 staged; 8 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-test-failures-finanzas-filter` | `d7c89d53be79a423ee51507b968a462d675b8def` | `feat/test-failures-finanzas-filter` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/documental-platform-ux-carga-segura-2-1C` | `40ca51fb209711ea5c727a8044d1f4f20f5eef68` | `feat/documental-v2-ux-carga-segura-2-1C` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/paquetes_revision/documental-platform-almacen-escritura-v2` | `dc31e962da6732866358ae6d667047bc6974b874` | `fix/almacen-propagacion-contexto-v2` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/paquetes_revision/documental-platform-bbtec-mvp` | `8b882690720cd685447843c466475cb9bec99f05` | `ux/bbtec-mvp` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/paquetes_revision/documental-platform-bbtec-mvp-desde-bbti` | `8134dc335814db486ae3e917aa1b56c36dc11e8b` | `release/mvp-presentacion-2026-08-bbtec` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/paquetes_revision/documental-platform-bbti-demo-almacen-cleanup` | `d43ba6068733b393484e1e8d0aec9959345c9881` | `ux/bbti-demo-almacen-cleanup` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/paquetes_revision/documental-platform-bbti-presentacion-cleanup` | `8b882690720cd685447843c466475cb9bec99f05` | `ux/bbti-presentacion-cleanup` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/paquetes_revision/documental-platform-compras-bandeja-ocos` | `2003111159d339627f22bd7e50cf4d89714202cf` | `release/mvp-presentacion-2026-08` | 0 staged; 1 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/paquetes_revision/documental-platform-fix-p0-integracion` | `d3de32d779dd18e27f7ea9621e37267098e4f258` | `revision/fix-p0-aislamiento-principal-integracion` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/paquetes_revision/documental-platform-fix-proveedor-ruc` | `d8aeb9eb976d3c0aa98cdb7b7c96f2c03da0b21c` | `fix/proveedor-ruc-fallback-api` | 0 staged; 2 unstaged; 1 untracked |
| SOURCE | `/home/loxi1/projects/apps/paquetes_revision/documental-platform-mvp-consolidacion-preflight` | `d67a70267d64cd127412985fb745c4d072f2c7ce` | `revision/mvp-multiarea-consolidacion-preflight` | 0 staged; 2 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/paquetes_revision/documental-platform-mvp-ui-candidato-limpio` | `d00a9e76da6d6caaa9a52896e451be1b0bdae408` | `revision/mvp-ui-candidato-limpio` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/paquetes_revision/documental-platform-mvp-ui-entregable` | `d00a9e76da6d6caaa9a52896e451be1b0bdae408` | `entregable/mvp-multiarea-ui` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/paquetes_revision/documental-platform-release-mvp-2026-08` | `3620822ded183d405d2dcbf055fc4ddb0d4d0fed` | `DETACHED` | 0 staged; 0 unstaged; 1 untracked |
| SOURCE | `/home/loxi1/projects/apps/paquetes_revision/documental-platform-ux-operativa` | `02f7a9f9d8abfe0192d86d19df77bccf7705692e` | `ux/refinamiento-operativo-mvp` | 0 staged; 3 unstaged; 0 untracked |
| SOURCE | `/home/loxi1/projects/apps/paquetes_revision/documental-platform-ux-operativa-final` | `8c1d65b7379f800a62755f4d9db4ff0ef7990916` | `ux/refinamiento-operativo-mvp-final` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/tmp/bbti-controlled-release-r1/source-main` | `89cd4c6e8b33c029bcce50b5d5fefaa4d84979e5` | `main` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| SOURCE | `/tmp/bbti-op-ux-g2-worktree` | `96e9d8d9064acd0cb5c8f2c9938ff8bf7cc9fc32` | `feat/op-regularization-feedback-ux` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| SOURCE | `/tmp/bbti-source-development-release-standard-r1` | `189f22ff8e51791584bcf421c83c4db7ac950132` | `docs/source-development-release-standard-r1` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| SOURCE | `/tmp/bbti-source-main-integration-20261107` | `5efcb743245f38662cb3e4960ee91ad6a7ab2232` | `DETACHED` | 0 staged; 0 unstaged; 0 untracked |
| SOURCE | `/tmp/bbti-standard-minimal-patch-g2-r1` | `88305c864df33368c47e770e45a05c29355735c7` | `docs/standard-minimal-patch-g2-r1` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| SOURCE | `/tmp/bbti-technical-manuals-institutional-alignment-r1` | `88305c864df33368c47e770e45a05c29355735c7` | `docs/technical-manuals-institutional-alignment-r1` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| SOURCE | `/tmp/documental-functional-recovery-r13` | `f5bf8ee5bdbc2630514b5e2126db3c3125665b4a` | `DETACHED` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| SOURCE | `/tmp/documental-g2-r10-index-validation` | `f65ae4b72213b862cd04da7ae9f5c031af0f0b20` | `DETACHED` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| SOURCE | `/tmp/documental-platform-p11-main-replay` | `d0b0f8eacc9494661aec7f18262b7e9aa9dfaa90` | `DETACHED` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| SOURCE | `/tmp/documental-platform-p8-preservation` | `e3f0b39486a6e6d9204f8b6f44ebe1cfc3119efb` | `preserve/p8-ocr-infra-20261006` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| SOURCE | `/tmp/r28-p6-isolated` | `6655edc139fe1d4dfd6cbb5d0aa299368811091a` | `DETACHED` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| SOURCE | `/tmp/r3-p11-source-main-integration` | `1a0bd9cae68246ef95fb349fb5be337fd434eb2b` | `DETACHED` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| SOURCE | `/tmp/r4_p2_source_final_integration` | `5ef5c03e06c2c600103b71b41dc55551641dab38` | `DETACHED` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| SOURCE | `/tmp/r4_p2_source_final_integration_r4` | `5ef5c03e06c2c600103b71b41dc55551641dab38` | `DETACHED` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| SOURCE | `/tmp/r4_p2_source_integration_r1` | `5ef5c03e06c2c600103b71b41dc55551641dab38` | `DETACHED` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| Enterprise | `/home/loxi1/projects/apps/documental-platform-bbti-prod` | `f80d05e80b522c18ab20751a7e18a9e6f626984c` | `main` | 0 staged; 0 unstaged; 0 untracked + 3 documentos R4 sin stage |
| Enterprise | `/home/loxi1/projects/apps/documental-platform-enterprise-mvp-candidate-r2` | `51ad3f7204149b5fe012c46d048f1f9af9b0c5a4` | `DETACHED` | 0 staged; 11 unstaged; 0 untracked |
| Enterprise | `/tmp/c1-enterprise-workflow-minimal-patch-r1` | `cd8232035e39a3e9f7ece385973b5e6b13767b2f` | `chore/c1-manual-ghcr-workflow` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| Enterprise | `/tmp/documental-enterprise-ocr-r19` | `7a5eb9909aca14bcc473af6a5303cd9a46f20566` | `DETACHED` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| Enterprise | `/tmp/documental-enterprise-r3-paso2-YbrI6V` | `655eb17a3eecd2e810a55787095de4f0f3525a6a` | `DETACHED` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |
| Enterprise | `/tmp/documental-release-promotion-rehearsal-r1` | `96cb7b929b34dd681876401d1b0181112b91c178` | `DETACHED` | ABSENT_PRUNABLE_METADATA_ONLY; contenido anterior NOT_VERIFIED |

### Organización futura propuesta; ninguna limpieza ejecutada

1. Mantener el checkout SOURCE dirty y las ramas backup como archivos de trabajo protegidos, sin reset, stash, restore ni selección masiva.
2. Para trabajo futuro autorizado, partir de main limpio en una rama/worktree de propósito único; no crearlos ahora. Mi Perfil, G2-B y P3 conservan alcance y aceptación separados.
3. Las ramas INTEGRATED con worktree limpio son candidatas únicamente a revisión posterior de cierre. Esa clasificación no autoriza borrar ramas ni worktrees.
4. Las ramas con commits exclusivos o cambios locales y todos los detached dirty requieren conservación. Los registros prunable requieren autorización y reconciliación de evidencia anterior antes de cualquier limpieza.
5. Esta actualización permanece sin commit en los dos worktrees identificados. SOURCE main y Enterprise main no se actualizan por editar docs.

### Manifests y publicación

- `RELEASE_MANIFEST.md`: historial de release; el Enterprise f80d05e8 y los manifests SOURCE/Enterprise conservan bytes e identidades. No se añadieron Almacén 89, Mi Perfil ni G2-B al release publicado.
- `BRANCH_INVENTORY.md`: inventario de continuidad Git actualizado por R4, sin representar un nuevo release.
- `MANIFEST_RECONCILIATION.md`: cierre histórico Actions#28 del16/10, no inventario Git vigente; conservado sin modificación.
- YAML operativos Docker/infraestructura: no editados.
- `infra/postgres/migrations/manifest.sha256`: manifest de migraciones, SHA256 `ff291e6e99b28edbb9ea9ca743083a06f77d704460142fb42a23f91153533d5b`; 12 entradas comprobadas contra SQL local en SOURCE/Enterprise, sin ejecución SQL. No contiene 0025 ni fue modificado. Integridad de archivos no acredita ledger ni aplicación en una base.

Estados por frente, evidencias, límites y próximos gates: [Operations Manual](../29-operations-manual/README.md#continuidad-vigente--11112026). Esta reconciliación documental no habilita integración funcional, migración, build ni despliegue.

---


## Estado vigente de continuidad — 05/11/2026

Acción `POST_MVP_SUCCESSOR_CONTINUITY_UPDATE_R1`. Esta sección prevalece sobre las instantáneas históricas inferiores y sus pendientes ya superados. No se repite el inventario general ni se reabre la reconciliación del release.

- SOURCE funcional: `88edc03136a446308d8b18fa778bdccf6c002be3`.
- Enterprise funcional / origen de imágenes: `a57c328cbf62de39aa91ed541ae32b449927a5b6`.
- Aceptación documental SOURCE: `aef47ca8c307449d2d985128196c297102e80a4d`.
- Aceptación documental Enterprise: `dcf14470e80519d3a6f1114180a4652a27de4017`.
- Inventario funcional: 101 archivos, sin cambios. EC2 mantiene el runtime del despliegue aceptado; esta actualización de continuidad no se sincroniza a EC2.

SOURCE main se mantiene en el worktree limpio y aislado `/tmp/bbti-controlled-release-r1/source-main`; Enterprise main en `/home/loxi1/projects/apps/documental-platform-bbti-prod`. Los SHA anteriores identifican el cierre de aceptación, no pretenden ser el HEAD posterior a esta edición. El commit documental que introduce esta sección se identifica por su acción en Git; su publicación SOURCE → Enterprise se registra en la evidencia externa `successor-continuity-update.json` del directorio canónico de release. No crea candidato ni otra promoción funcional.

El checkout SOURCE de trabajo `/home/loxi1/projects/apps/documental-platform` permanece en `fix/bbti-finanzas-op-periodo-documental-r1`, HEAD `034a1abc7af9b4fe1a107dbe72ad3893e1f47992`, con sus 48 entradas dirty protegidas. No limpiar, restaurar ni incorporar automáticamente ese contenido a otro release. Las otras ramas/worktrees de las instantáneas inferiores son antecedentes, no candidatos o asignaciones actuales.

MVP_STATUS=ACCEPTED_WITH_OBSERVATIONS; PO_ACCEPTANCE=APPROVED; DOCUMENTARY_CLOSURE=PASS; RELEASE_RECONCILIATION=NOT_REQUIRED. Próximo frente NAS_PREPARATION: MSI, supervisión MSII y autoridad PO, aislado del MVP y sin sustitución presunta de R2. Véanse el [Operations Manual](../29-operations-manual/README.md#continuidad-vigente--05112026) y el [manifest rector](RELEASE_MANIFEST.md) para aceptación y observaciones abiertas. Esta edición no modifica el manifest ni se sincroniza a EC2.

---

## Instantánea histórica — 26/10/2026

Acción: `BBTI_POST_DEPLOY_CONTINUITY_AND_NEXT_BRANCH_R1`. Observación: `2026-10-26T22:52:56.914616+00:00`. Esta sección prevalece sobre las instantáneas inferiores; no requiere reconciliación histórica.

| Repositorio | Rama | HEAD | Árbol | Remoto main / estado previo |
|---|---|---|---|---|
| SOURCE | main | `a393932aea98c5e1b0736694b980997ebd4b0f98` | `34fd8c0ad68bf8a404224d95c7d4065e3e45d959` | Igualdad remota consultada; limpio antes de esta edición |
| Enterprise | main | `d60b6af89a99e6a4bdb2a48e7d6891d7ee4b59ac` | `2ae8d7af78d889a9c247f7c6285f26ce2af78425` | Igualdad remota consultada; limpio |

EC2 coincide con Enterprise, main limpio. Identidad de runtime y límites en el [manifiesto canónico](RELEASE_MANIFEST.md); continuidad en [Operations Manual](../29-operations-manual/README.md#continuidad-vigente--26102026).

Rama histórica `feat/auth-users-standard-g2-r1` conservada. Nueva rama `feat/test-failures-finanzas-filter`, base `a393932aea98c5e1b0736694b980997ebd4b0f98`, worktree `/home/loxi1/projects/apps/documental-platform-test-failures-finanzas-filter`: preparación local autorizada, sin cambios funcionales ni push. Se creó desde main limpio antes de estas ediciones documentales; no contiene este cierre aún sin commit. Integrar el cierre documental mediante autorización específica antes del desarrollo; después comprobar compatibilidad y actualizar esa rama sin descartar cambios.

Inventario completo observado de refs locales y worktrees: `/home/loxi1/evidencias/documental-platform/post-deploy-continuity-r1/git-observation.json`. Incluye registros históricos y prunable; no se inspeccionaron ni limpiaron sus árboles. No borrar ramas, worktrees ni respaldos C04/C06.

Pendiente actual: únicamente los cinco documentos de este cierre, sin stage/commit/push. La evidencia externa no es contenido pendiente de integración Git. No hubo cambios documentales previos al cierre en los dos main inspeccionados.

---

## Nota de uso — estándar R1, 26/10/2026

Consultar el [estándar canónico R1](../23-standards/11-source-development-and-release.md), aprobado por PO, ratificado por MI e integrado en SOURCE. El inventario inferior es una instantánea histórica del 23/10, no un bloqueo vigente. PO acredita reconciliación cerrada; el inicio de esta orden verificó main limpio en `c56250a0095ad3af8250952291087561a8ac30e0`, igual a origin/main local y remoto consultado. Se conserva íntegro el inventario como antecedente, sin repetirlo ni reabrir sus expedientes.


Observación directa local: 2026-10-23T22:38:18.421118-05:00. Acción BBTI_R2_DOCUMENTATION_AND_BRANCH_INVENTORY_UPDATE_R1. Sin fetch: las ramas remotas son refs locales; frescura respecto del servidor no acreditada. Inventario anterior a las ediciones documentales de esta orden.

## SOURCE

Ruta: `/home/loxi1/projects/apps/documental-platform`. HEAD: `c7478f6b771eee4725ee048f545c9b65baa8f648`.

Divergencia main...origin/main (local exclusivo / remoto exclusivo): `1	1`; merge-base: `707f32e5af5b37fc1b1295227ba340a79c4beff9`.

### Ramas locales, upstreams y worktrees asociados

```text
  backup/pre-2-1C-178cf9db                                178cf9db docs(documental-v2): add Sprint 2.1B bloque 2 validation notes
  backup/regularizacion-2-1C-0f5117fc                     0f5117fc test(documentos): validar headers de auditoria en controlador OCR
  chore/documental-v2-preparacion-activacion-2-1C         303b8afd feat(api-gateway): add secure document upload adapter
  chore/estabiliza-docker-puertos-post-mvp                6cb2ae51 [origin/chore/estabiliza-docker-puertos-post-mvp] chore(deploy): documenta urls internas de servicios
  chore/tech-workspace-resolution-diagnostico-2-1C        303b8afd feat(api-gateway): add secure document upload adapter
  demo/frontend-final-2-1C                                48e23353 [origin/demo/frontend-final-2-1C] fix(web): distinguish unknown secure upload errors
  demo/local-flujo-documental-2-1C                        d8297bac fix(ms-documentos): permitir adjuntos con advertencia OCR
  docs/continuidad-mvp-upload-erp                         87392d29 [origin/docs/continuidad-mvp-upload-erp] docs: documenta continuidad MVP y plan post-MVP
  docs/sprint-2-1B-contrato-tecnico                       15b00c5c [origin/docs/sprint-2-1B-contrato-tecnico] docs: finalize Sprint 2.1B technical contract
  docs/sprint-2-1C-contrato-carga-documental-segura       c7c4eb80 [origin/docs/sprint-2-1C-contrato-carga-documental-segura] docs(documental-v2): add Sprint 2.1C GO-0 baseline package
+ entregable/mvp-multiarea-ui                             d00a9e76 (/home/loxi1/projects/apps/paquetes_revision/documental-platform-mvp-ui-entregable) fix(web): isolate purchase attachments by selected principal
  feat/documental-v2-adaptador-gateway-carga-segura-2-1C  c389031a [origin/feat/documental-v2-adaptador-gateway-carga-segura-2-1C] fix(api-gateway): clean secure upload controller diagnostics
  feat/documental-v2-auditoria-visual-2-0D2               8df67eb3 [origin/feat/documental-v2-auditoria-visual-2-0D2] test(web): add visual evidence for Documental V2 activity history
+ feat/documental-v2-carga-segura-2-1C                    a04f3278 (/home/loxi1/projects/apps/documental-platform-carga-segura-2-1C) [origin/feat/documental-v2-carga-segura-2-1C] fix(database): harden verified migration file loading
+ feat/documental-v2-carga-segura-backend-2-1C            ce0fe4fb (/home/loxi1/projects/apps/documental-platform-carga-segura-backend-2-1C) [origin/feat/documental-v2-carga-segura-backend-2-1C] test(documentos): type secure upload compensation factory
  feat/documental-v2-consolidacion-2-0D0                  0f42defa [origin/feat/documental-v2-consolidacion-2-0D0] docs: consolidate Documental V2 operational architecture
+ feat/documental-v2-exposicion-interna-carga-segura-2-1C 4c05f596 (/home/loxi1/projects/apps/documental-platform-exposicion-interna-2-1C) feat(ms-documentos): expose secure document upload endpoint
+ feat/documental-v2-gateway-carga-segura-2-1C            4c05f596 (/home/loxi1/projects/apps/documental-platform-gateway-carga-segura-2-1C) feat(ms-documentos): expose secure document upload endpoint
  feat/documental-v2-model                                83dd09de [origin/feat/documental-v2-model] test(web): update Workspace V2 validation evidence
  feat/documental-v2-operacion-2-0A                       6d27671e fix(web): update Workspace V2 operational label
  feat/documental-v2-operacion-2-0B                       7c1afe7e [origin/feat/documental-v2-operacion-2-0B] feat(web): add Workspace V2 invoice group creation UI
  feat/documental-v2-operacion-2-0C                       8e7457cc [origin/feat/documental-v2-operacion-2-0C] feat(web): add Workspace V2 invoice group document association UI
  feat/documental-v2-operacion-2-1B                       303b8afd [origin/feat/documental-v2-operacion-2-1B: behind 1] feat(api-gateway): add secure document upload adapter
  feat/documental-v2-trazabilidad-2-0D1                   070d2417 [origin/feat/documental-v2-trazabilidad-2-0D1] docs: document operational V2 audit instrumentation
  feat/documental-v2-trazabilidad-consulta-2-0D1B         baef72d5 [origin/feat/documental-v2-trazabilidad-consulta-2-0D1B] docs(documental-v2): clarify canonical traceability query
+ feat/documental-v2-ux-carga-segura-2-1C                 40ca51fb (/home/loxi1/projects/apps/documental-platform-ux-carga-segura-2-1C) fix(web): distinguish unknown secure upload errors
+ feat/op-regularization-feedback-ux                      96e9d8d9 (/tmp/bbti-op-ux-g2-worktree) docs(release): consolida manifiestos y runbooks MVP Actions 28
  feature/r7-revision-contable-proveedores-op             081dbbc3 feat(finanzas): unifica detalle de orden de pago
+ fix/almacen-propagacion-contexto-v2                     dc31e962 (/home/loxi1/projects/apps/paquetes_revision/documental-platform-almacen-escritura-v2) fix(web): propagate V2 group context in almacen and finanzas
  fix/api-gateway-workspace-resolution-2-1C               b66b1ba2 [origin/fix/api-gateway-workspace-resolution-2-1C] fix(workspace): make Nest builds and Jest tests resolve workspace packages
  fix/compras-recuperacion-validacion-pendiente           91f14d7d [origin/fix/compras-recuperacion-validacion-pendiente] perf: elimina lectura QR automatica del worker OCR
  fix/demo-frontend-adjuntos-ocr                          48e23353 [origin/demo/frontend-final-2-1C] fix(web): distinguish unknown secure upload errors
  fix/mvp-aislamiento-visual-compras                      d67a7026 fix(web): isolate compras attachments by principal document
  fix/ocr-temp-r2-filename-compat                         5ef5c03e [origin/fix/ocr-temp-r2-filename-compat] fix(documental): corrige persistencia TEMP de Factura y RH
+ fix/proveedor-ruc-fallback-api                          d8aeb9eb (/home/loxi1/projects/apps/paquetes_revision/documental-platform-fix-proveedor-ruc) feat(documental): integrate V2 confirmation orchestration and multiprincipal flow
  integracion/mvp-multiarea-cardinalidad                  02f7a9f9 [origin/integracion/mvp-multiarea-cardinalidad: behind 36] fix(documentos): resolve providers by RUC and stabilize confirmation
* main                                                    c7478f6b [origin/main: ahead 1, behind 1] fix(gateway): propaga contexto en consultas contables
+ preserve/p8-ocr-infra-20261006                          e3f0b394 (/tmp/documental-platform-p8-preservation) [origin/preserve/p8-ocr-infra-20261006] chore(ocr): preserva bootstrap OCR de host
  release/demo-v1                                         52c4b52f docs: define phased backend implementation strategy for documental V2
  release/mvp-almacen-finanzas-20260909                   0ff8fd55 [origin/release/mvp-almacen-finanzas-20260909] test(documentos): alinea contratos de confirmacion
+ release/mvp-presentacion-2026-08                        20031111 (/home/loxi1/projects/apps/paquetes_revision/documental-platform-compras-bandeja-ocos) [origin/release/mvp-presentacion-2026-08] feat(documental): vincula proveedor operativo y valida facturas
+ release/mvp-presentacion-2026-08-bbtec                  8134dc33 (/home/loxi1/projects/apps/paquetes_revision/documental-platform-bbtec-mvp-desde-bbti) test(ms-documentos): actualizar specs post estabilizacion MVP
  release/v2-foundation                                   2bee5877 feat(documentos): expose documental V2 endpoints
+ respaldo/integracion-documental-1557945c                a6d9185b (/home/loxi1/projects/apps/documental-platform-test-compras-carga-segura) fix(api-gateway): expose contenedores operativos contracts
  respaldo/legado-sprint-2-1c-c7c4eb8                     c7c4eb80 docs(documental-v2): add Sprint 2.1C GO-0 baseline package
+ revision/fix-p0-aislamiento-principal-integracion       d3de32d7 (/home/loxi1/projects/apps/paquetes_revision/documental-platform-fix-p0-integracion) fix(documental-v2): isolate invoice groups by explicit principal
+ revision/mvp-multiarea-consolidacion-preflight          d67a7026 (/home/loxi1/projects/apps/paquetes_revision/documental-platform-mvp-consolidacion-preflight) fix(web): isolate compras attachments by principal document
+ revision/mvp-ui-candidato-limpio                        d00a9e76 (/home/loxi1/projects/apps/paquetes_revision/documental-platform-mvp-ui-candidato-limpio) fix(web): isolate purchase attachments by selected principal
+ test/fase3-validacion-integrada                         759d19e4 (/home/loxi1/projects/apps/documental-platform-fase3-runtime) fix(documental-v2): isolate invoice groups by explicit principal
+ test/integracion-exposicion-carga-segura-2-1C           8d41aba1 (/home/loxi1/projects/apps/documental-platform-adaptador-gateway-carga-segura-2-1C) feat(api-gateway): expose Modelo A reversal endpoints
+ ux/bbtec-mvp                                            8b882690 (/home/loxi1/projects/apps/paquetes_revision/documental-platform-bbtec-mvp) feat(web): refine invoice-centric accounting finance and warehouse workflows
+ ux/bbti-demo-almacen-cleanup                            d43ba606 (/home/loxi1/projects/apps/paquetes_revision/documental-platform-bbti-demo-almacen-cleanup) [origin/ux/bbti-demo-almacen-cleanup] refine warehouse presentation workflow
+ ux/bbti-presentacion-cleanup                            8b882690 (/home/loxi1/projects/apps/paquetes_revision/documental-platform-bbti-presentacion-cleanup) [origin/ux/bbti-presentacion-cleanup] feat(web): refine invoice-centric accounting finance and warehouse workflows
  ux/compras-bandeja-ocos                                 3620822d fix transfer OCR provider extraction
+ ux/op-02-adjuntar-pago                                  5a675590 (/home/loxi1/projects/apps/documental-platform-op02-ux) chore: limpia formato de vista de pagos OP
+ ux/refinamiento-operativo-mvp                           02f7a9f9 (/home/loxi1/projects/apps/paquetes_revision/documental-platform-ux-operativa) fix(documentos): resolve providers by RUC and stabilize confirmation
+ ux/refinamiento-operativo-mvp-final                     8c1d65b7 (/home/loxi1/projects/apps/paquetes_revision/documental-platform-ux-operativa-final) [origin/ux/refinamiento-operativo-mvp-arch] feat(web): complete finance payment validation workflow
```

### Ramas locales y refs remotas conocidas

```text
  backup/pre-2-1C-178cf9db
  backup/regularizacion-2-1C-0f5117fc
  chore/documental-v2-preparacion-activacion-2-1C
  chore/estabiliza-docker-puertos-post-mvp
  chore/tech-workspace-resolution-diagnostico-2-1C
  demo/frontend-final-2-1C
  demo/local-flujo-documental-2-1C
  docs/continuidad-mvp-upload-erp
  docs/sprint-2-1B-contrato-tecnico
  docs/sprint-2-1C-contrato-carga-documental-segura
+ entregable/mvp-multiarea-ui
  feat/documental-v2-adaptador-gateway-carga-segura-2-1C
  feat/documental-v2-auditoria-visual-2-0D2
+ feat/documental-v2-carga-segura-2-1C
+ feat/documental-v2-carga-segura-backend-2-1C
  feat/documental-v2-consolidacion-2-0D0
+ feat/documental-v2-exposicion-interna-carga-segura-2-1C
+ feat/documental-v2-gateway-carga-segura-2-1C
  feat/documental-v2-model
  feat/documental-v2-operacion-2-0A
  feat/documental-v2-operacion-2-0B
  feat/documental-v2-operacion-2-0C
  feat/documental-v2-operacion-2-1B
  feat/documental-v2-trazabilidad-2-0D1
  feat/documental-v2-trazabilidad-consulta-2-0D1B
+ feat/documental-v2-ux-carga-segura-2-1C
+ feat/op-regularization-feedback-ux
  feature/r7-revision-contable-proveedores-op
+ fix/almacen-propagacion-contexto-v2
  fix/api-gateway-workspace-resolution-2-1C
  fix/compras-recuperacion-validacion-pendiente
  fix/demo-frontend-adjuntos-ocr
  fix/mvp-aislamiento-visual-compras
  fix/ocr-temp-r2-filename-compat
+ fix/proveedor-ruc-fallback-api
  integracion/mvp-multiarea-cardinalidad
* main
+ preserve/p8-ocr-infra-20261006
  release/demo-v1
  release/mvp-almacen-finanzas-20260909
+ release/mvp-presentacion-2026-08
+ release/mvp-presentacion-2026-08-bbtec
  release/v2-foundation
+ respaldo/integracion-documental-1557945c
  respaldo/legado-sprint-2-1c-c7c4eb8
+ revision/fix-p0-aislamiento-principal-integracion
+ revision/mvp-multiarea-consolidacion-preflight
+ revision/mvp-ui-candidato-limpio
+ test/fase3-validacion-integrada
+ test/integracion-exposicion-carga-segura-2-1C
+ ux/bbtec-mvp
+ ux/bbti-demo-almacen-cleanup
+ ux/bbti-presentacion-cleanup
  ux/compras-bandeja-ocos
+ ux/op-02-adjuntar-pago
+ ux/refinamiento-operativo-mvp
+ ux/refinamiento-operativo-mvp-final
  remotes/origin/chore/estabiliza-docker-puertos-post-mvp
  remotes/origin/demo/frontend-final-2-1C
  remotes/origin/docs/continuidad-mvp-upload-erp
  remotes/origin/docs/sprint-2-1B-contrato-tecnico
  remotes/origin/docs/sprint-2-1C-contrato-carga-documental-segura
  remotes/origin/feat/documental-v2-adaptador-gateway-carga-segura-2-1C
  remotes/origin/feat/documental-v2-auditoria-visual-2-0D2
  remotes/origin/feat/documental-v2-carga-segura-2-1C
  remotes/origin/feat/documental-v2-carga-segura-backend-2-1C
  remotes/origin/feat/documental-v2-consolidacion-2-0D0
  remotes/origin/feat/documental-v2-model
  remotes/origin/feat/documental-v2-operacion-2-0A
  remotes/origin/feat/documental-v2-operacion-2-0B
  remotes/origin/feat/documental-v2-operacion-2-0C
  remotes/origin/feat/documental-v2-operacion-2-1B
  remotes/origin/feat/documental-v2-trazabilidad-2-0D1
  remotes/origin/feat/documental-v2-trazabilidad-consulta-2-0D1B
  remotes/origin/fix/api-gateway-workspace-resolution-2-1C
  remotes/origin/fix/compras-recuperacion-validacion-pendiente
  remotes/origin/fix/ocr-temp-r2-filename-compat
  remotes/origin/integracion/mvp-multiarea-cardinalidad
  remotes/origin/main
  remotes/origin/preserve/p8-ocr-infra-20261006
  remotes/origin/release/demo-v1
  remotes/origin/release/mvp-almacen-finanzas-20260909
  remotes/origin/release/mvp-presentacion-2026-08
  remotes/origin/release/v2-foundation
  remotes/origin/test/integracion-exposicion-carga-segura-2-1C
  remotes/origin/ux/bbti-demo-almacen-cleanup
  remotes/origin/ux/bbti-presentacion-cleanup
  remotes/origin/ux/refinamiento-operativo-mvp-arch
  remotes/test-multiarea/backup/pre-2-1C-178cf9db
  remotes/test-multiarea/backup/regularizacion-2-1C-0f5117fc
  remotes/test-multiarea/chore/documental-v2-preparacion-activacion-2-1C
  remotes/test-multiarea/chore/tech-workspace-resolution-diagnostico-2-1C
  remotes/test-multiarea/demo/frontend-final-2-1C
  remotes/test-multiarea/demo/local-flujo-documental-2-1C
  remotes/test-multiarea/docs/sprint-2-1B-contrato-tecnico
  remotes/test-multiarea/docs/sprint-2-1C-contrato-carga-documental-segura
  remotes/test-multiarea/feat/documental-v2-adaptador-gateway-carga-segura-2-1C
  remotes/test-multiarea/feat/documental-v2-auditoria-visual-2-0D2
  remotes/test-multiarea/feat/documental-v2-carga-segura-2-1C
  remotes/test-multiarea/feat/documental-v2-carga-segura-backend-2-1C
  remotes/test-multiarea/feat/documental-v2-consolidacion-2-0D0
  remotes/test-multiarea/feat/documental-v2-exposicion-interna-carga-segura-2-1C
  remotes/test-multiarea/feat/documental-v2-gateway-carga-segura-2-1C
  remotes/test-multiarea/feat/documental-v2-model
  remotes/test-multiarea/feat/documental-v2-operacion-2-0A
  remotes/test-multiarea/feat/documental-v2-operacion-2-0B
  remotes/test-multiarea/feat/documental-v2-operacion-2-0C
  remotes/test-multiarea/feat/documental-v2-operacion-2-1B
  remotes/test-multiarea/feat/documental-v2-trazabilidad-2-0D1
  remotes/test-multiarea/feat/documental-v2-trazabilidad-consulta-2-0D1B
  remotes/test-multiarea/feat/documental-v2-ux-carga-segura-2-1C
  remotes/test-multiarea/fix/api-gateway-workspace-resolution-2-1C
  remotes/test-multiarea/fix/demo-frontend-adjuntos-ocr
  remotes/test-multiarea/main
  remotes/test-multiarea/release/demo-v1
  remotes/test-multiarea/release/v2-foundation
  remotes/test-multiarea/respaldo/integracion-documental-1557945c
  remotes/test-multiarea/respaldo/legado-sprint-2-1c-c7c4eb8
  remotes/test-multiarea/test/integracion-exposicion-carga-segura-2-1C
```

### Remotos (sin credenciales)

```text
origin	git@github.com:loxi1/documental-platform.git (fetch)
origin	git@github.com:loxi1/documental-platform.git (push)
test-multiarea	/home/loxi1/projects/apps/documental-platform-test-compras-carga-segura (fetch)
test-multiarea	/home/loxi1/projects/apps/documental-platform-test-compras-carga-segura (push)
```

### Últimos commits

```text
c7478f6b fix(gateway): propaga contexto en consultas contables
707f32e5 docs(database): aclara estado de migraciones
d85f989c test(documental-v2): completa cobertura OP principal
96e9d8d9 docs(release): consolida manifiestos y runbooks MVP Actions 28
ca49e734 fix(mvp): reconcilia flujos validados de contabilidad y compras
e542d0ff fix(contabilidad): restaura contexto de bandeja OP
444d4071 fix(finanzas): corrige parser de periodo al editar OP
5554422a docs(deploy): close R4-P2 deployment documentation gap
```

### Commits exclusivos frente a origin/main local

```text
> 95bba524 fix(op): recover promoted regularization with verified persisted identity
< c7478f6b fix(gateway): propaga contexto en consultas contables
```

### Worktrees registrados, no inspeccionados individualmente

```text
worktree /home/loxi1/projects/apps/documental-platform
HEAD c7478f6b771eee4725ee048f545c9b65baa8f648
branch refs/heads/main

worktree /home/loxi1/projects/apps/documental-platform-adaptador-gateway-carga-segura-2-1C
HEAD 8d41aba1b2ee89d3448acb644b59e705c7f2fe6b
branch refs/heads/test/integracion-exposicion-carga-segura-2-1C

worktree /home/loxi1/projects/apps/documental-platform-carga-segura-2-1C
HEAD a04f3278e94b3d56edadb5178e75fe8b2df494d0
branch refs/heads/feat/documental-v2-carga-segura-2-1C

worktree /home/loxi1/projects/apps/documental-platform-carga-segura-backend-2-1C
HEAD ce0fe4fbe8d73752d86d5e5edbc4585299fba591
branch refs/heads/feat/documental-v2-carga-segura-backend-2-1C

worktree /home/loxi1/projects/apps/documental-platform-diag-scope-r2
HEAD ac2241fbff4892128d5c56f95c737f08abd373df
detached

worktree /home/loxi1/projects/apps/documental-platform-diag-scope-r2-ac2241fb
HEAD ac2241fbff4892128d5c56f95c737f08abd373df
detached

worktree /home/loxi1/projects/apps/documental-platform-exposicion-interna-2-1C
HEAD 4c05f596fe6a3af600f9b571bd0c75bd1f3dd746
branch refs/heads/feat/documental-v2-exposicion-interna-carga-segura-2-1C

worktree /home/loxi1/projects/apps/documental-platform-fase3-runtime
HEAD 759d19e44fb87b9bd85612fa64af936794b45770
branch refs/heads/test/fase3-validacion-integrada

worktree /home/loxi1/projects/apps/documental-platform-gateway-carga-segura-2-1C
HEAD 4c05f596fe6a3af600f9b571bd0c75bd1f3dd746
branch refs/heads/feat/documental-v2-gateway-carga-segura-2-1C

worktree /home/loxi1/projects/apps/documental-platform-main-integration
HEAD 28be9e2af6ab0ea0df17eabd44fb9eb1d8c3e35d
detached

worktree /home/loxi1/projects/apps/documental-platform-mvp-candidate-f5bf8ee5
HEAD b78b1c8393e336271be8097d787a8991ca458b3a
detached

worktree /home/loxi1/projects/apps/documental-platform-mvp-candidate-r6
HEAD 6af54aff62f1a1d5520b112f903501f9b0317955
detached

worktree /home/loxi1/projects/apps/documental-platform-op02-ux
HEAD 5a67559088af2e7d9336c42b05a835a20b49569b
branch refs/heads/ux/op-02-adjuntar-pago

worktree /home/loxi1/projects/apps/documental-platform-source-r2-isolated
HEAD dfc81aaa99567e9744fab93baccd71d24e29e30a
detached

worktree /home/loxi1/projects/apps/documental-platform-test-compras-carga-segura
HEAD a6d9185bdf3643d7286e500d75839f719cb6158c
branch refs/heads/respaldo/integracion-documental-1557945c

worktree /home/loxi1/projects/apps/documental-platform-ux-carga-segura-2-1C
HEAD 40ca51fb209711ea5c727a8044d1f4f20f5eef68
branch refs/heads/feat/documental-v2-ux-carga-segura-2-1C

worktree /home/loxi1/projects/apps/paquetes_revision/documental-platform-almacen-escritura-v2
HEAD dc31e962da6732866358ae6d667047bc6974b874
branch refs/heads/fix/almacen-propagacion-contexto-v2

worktree /home/loxi1/projects/apps/paquetes_revision/documental-platform-bbtec-mvp
HEAD 8b882690720cd685447843c466475cb9bec99f05
branch refs/heads/ux/bbtec-mvp

worktree /home/loxi1/projects/apps/paquetes_revision/documental-platform-bbtec-mvp-desde-bbti
HEAD 8134dc335814db486ae3e917aa1b56c36dc11e8b
branch refs/heads/release/mvp-presentacion-2026-08-bbtec

worktree /home/loxi1/projects/apps/paquetes_revision/documental-platform-bbti-demo-almacen-cleanup
HEAD d43ba6068733b393484e1e8d0aec9959345c9881
branch refs/heads/ux/bbti-demo-almacen-cleanup

worktree /home/loxi1/projects/apps/paquetes_revision/documental-platform-bbti-presentacion-cleanup
HEAD 8b882690720cd685447843c466475cb9bec99f05
branch refs/heads/ux/bbti-presentacion-cleanup

worktree /home/loxi1/projects/apps/paquetes_revision/documental-platform-compras-bandeja-ocos
HEAD 2003111159d339627f22bd7e50cf4d89714202cf
branch refs/heads/release/mvp-presentacion-2026-08

worktree /home/loxi1/projects/apps/paquetes_revision/documental-platform-fix-p0-integracion
HEAD d3de32d779dd18e27f7ea9621e37267098e4f258
branch refs/heads/revision/fix-p0-aislamiento-principal-integracion

worktree /home/loxi1/projects/apps/paquetes_revision/documental-platform-fix-proveedor-ruc
HEAD d8aeb9eb976d3c0aa98cdb7b7c96f2c03da0b21c
branch refs/heads/fix/proveedor-ruc-fallback-api

worktree /home/loxi1/projects/apps/paquetes_revision/documental-platform-mvp-consolidacion-preflight
HEAD d67a70267d64cd127412985fb745c4d072f2c7ce
branch refs/heads/revision/mvp-multiarea-consolidacion-preflight

worktree /home/loxi1/projects/apps/paquetes_revision/documental-platform-mvp-ui-candidato-limpio
HEAD d00a9e76da6d6caaa9a52896e451be1b0bdae408
branch refs/heads/revision/mvp-ui-candidato-limpio

worktree /home/loxi1/projects/apps/paquetes_revision/documental-platform-mvp-ui-entregable
HEAD d00a9e76da6d6caaa9a52896e451be1b0bdae408
branch refs/heads/entregable/mvp-multiarea-ui

worktree /home/loxi1/projects/apps/paquetes_revision/documental-platform-release-mvp-2026-08
HEAD 3620822ded183d405d2dcbf055fc4ddb0d4d0fed
detached

worktree /home/loxi1/projects/apps/paquetes_revision/documental-platform-ux-operativa
HEAD 02f7a9f9d8abfe0192d86d19df77bccf7705692e
branch refs/heads/ux/refinamiento-operativo-mvp

worktree /home/loxi1/projects/apps/paquetes_revision/documental-platform-ux-operativa-final
HEAD 8c1d65b7379f800a62755f4d9db4ff0ef7990916
branch refs/heads/ux/refinamiento-operativo-mvp-final

worktree /tmp/bbti-op-ux-g2-worktree
HEAD 96e9d8d9064acd0cb5c8f2c9938ff8bf7cc9fc32
branch refs/heads/feat/op-regularization-feedback-ux
prunable gitdir file points to non-existent location

worktree /tmp/documental-functional-recovery-r13
HEAD f5bf8ee5bdbc2630514b5e2126db3c3125665b4a
detached
prunable gitdir file points to non-existent location

worktree /tmp/documental-g2-r10-index-validation
HEAD f65ae4b72213b862cd04da7ae9f5c031af0f0b20
detached
prunable gitdir file points to non-existent location

worktree /tmp/documental-platform-p11-main-replay
HEAD d0b0f8eacc9494661aec7f18262b7e9aa9dfaa90
detached
prunable gitdir file points to non-existent location

worktree /tmp/documental-platform-p8-preservation
HEAD e3f0b39486a6e6d9204f8b6f44ebe1cfc3119efb
branch refs/heads/preserve/p8-ocr-infra-20261006
prunable gitdir file points to non-existent location

worktree /tmp/r28-p6-isolated
HEAD 6655edc139fe1d4dfd6cbb5d0aa299368811091a
detached
prunable gitdir file points to non-existent location

worktree /tmp/r3-p11-source-main-integration
HEAD 1a0bd9cae68246ef95fb349fb5be337fd434eb2b
detached
prunable gitdir file points to non-existent location

worktree /tmp/r4_p2_source_final_integration
HEAD 5ef5c03e06c2c600103b71b41dc55551641dab38
detached
prunable gitdir file points to non-existent location

worktree /tmp/r4_p2_source_final_integration_r4
HEAD 5ef5c03e06c2c600103b71b41dc55551641dab38
detached
prunable gitdir file points to non-existent location

worktree /tmp/r4_p2_source_integration_r1
HEAD 5ef5c03e06c2c600103b71b41dc55551641dab38
detached
prunable gitdir file points to non-existent location

```

### Estado previo de archivos

```text
 M apps/api-gateway/src/documental-v2/documental-v2-gateway.controller.spec.ts
 M apps/api-gateway/src/documental-v2/documental-v2-gateway.controller.ts
 M apps/api-gateway/src/documentos/documentos.controller.ts
 M apps/ms-documentos/src/documental-v2/finanzas/grupo-financiero.dto.ts
 M apps/ms-documentos/src/documental-v2/finanzas/grupo-financiero.spec.ts
 M apps/ms-documentos/src/documental-v2/finanzas/orden-pago.controller.ts
 M apps/ms-documentos/src/documental-v2/finanzas/orden-pago.service.spec.ts
 M apps/ms-documentos/src/documental-v2/finanzas/orden-pago.service.ts
 M apps/ms-documentos/src/documental-v2/finanzas/orden-pago.upload-pendiente.spec.ts
 M apps/ms-documentos/src/documental-v2/grupo-factura-documento.repository.ts
 M apps/ms-documentos/src/documental-v2/grupo-factura.service.ts
 M apps/ms-documentos/src/documental-v2/use-cases/asociar-documento-grupo-factura-v2.finanzas.spec.ts
 M apps/ms-documentos/src/documental-v2/use-cases/asociar-documento-grupo-factura-v2.usecase.ts
 M apps/ms-documentos/src/documental-v2/use-cases/orquestar-confirmacion-documental-v2.usecase.ts
 M apps/ms-documentos/src/documental-v2/use-cases/orquestar-confirmacion-documental-v2.validacion-pendiente-pago.spec.ts
 M apps/ms-documentos/src/documentos/carga-segura/http/carga-segura-http.filter.ts
 M apps/ms-documentos/src/documentos/documentos.repository.ts
 M apps/ms-documentos/src/documentos/factura-temp/factura-temp-materialization.repository.spec.ts
 M apps/ms-documentos/src/documentos/factura-temp/factura-temp-materialization.repository.ts
 M apps/ms-documentos/src/documentos/tmp/tmp.repository.ts
 M apps/ms-documentos/src/documentos/tmp/tmp.service.spec.ts
 M apps/ms-documentos/src/documentos/tmp/tmp.service.ts
 M apps/web-admin/src/app/finanzas/ordenes-pago/[ordenPagoId]/adjuntar-pago/page.tsx
 M apps/web-admin/src/app/finanzas/ordenes-pago/[ordenPagoId]/ver/page.tsx
 M apps/web-admin/src/components/finanzas/FinanzasExpedienteEditor.tsx
 M apps/web-admin/src/components/finanzas/FinanzasGrupoFacturaPagoPanel.tsx
 M apps/web-admin/src/components/finanzas/FinanzasPaymentPanel.tsx
 M apps/web-admin/src/components/finanzas/OrdenPagoAdjuntarPagoView.tsx
 M apps/web-admin/src/components/finanzas/OrdenPagoAdjuntarPagoView.upload-pendiente.test.cjs
 M apps/web-admin/src/components/finanzas/OrdenPagoVerView.contract.test.cjs
 M apps/web-admin/src/components/finanzas/OrdenPagoVerView.tsx
 M apps/web-admin/src/components/finanzas/RegularizarOrdenPagoModal.tsx
 M apps/web-admin/src/components/ocr/OcrValidationModal.tsx
 M apps/web-admin/src/services/finanzas.ts
 M deployment/docker/docker-compose.lab.yml
 M docs/31-governance/07-release-process.md
?? apps/ms-documentos/src/documental-v2/finanzas/orden-pago.observar-confirmado.spec.ts
?? apps/ms-documentos/src/documentos/documentos.op-observacion.spec.ts
?? apps/ms-documentos/src/documentos/tmp/tmp.replacement-g2.spec.ts
?? apps/web-admin/src/components/finanzas/FinanzasPagoOcr.persistencia.test.cjs
?? apps/web-admin/src/components/finanzas/OrdenPagoAdjuntarPagoView.documentary-parity.test.cjs
?? apps/web-admin/src/components/finanzas/OrdenPagoAdjuntarPagoView.ocr-consulta.test.cjs
?? apps/web-admin/src/components/finanzas/OrdenPagoAdjuntarPagoView.payment-support.test.cjs
?? apps/web-admin/src/components/finanzas/RegularizarOrdenPagoModal.temp-recovery.test.cjs
?? apps/web-admin/src/components/ocr/OcrValidationModal.initial-upload.test.cjs
```

### Diferencial rastreado previo

```text
M	apps/api-gateway/src/documental-v2/documental-v2-gateway.controller.spec.ts
M	apps/api-gateway/src/documental-v2/documental-v2-gateway.controller.ts
M	apps/api-gateway/src/documentos/documentos.controller.ts
M	apps/ms-documentos/src/documental-v2/finanzas/grupo-financiero.dto.ts
M	apps/ms-documentos/src/documental-v2/finanzas/grupo-financiero.spec.ts
M	apps/ms-documentos/src/documental-v2/finanzas/orden-pago.controller.ts
M	apps/ms-documentos/src/documental-v2/finanzas/orden-pago.service.spec.ts
M	apps/ms-documentos/src/documental-v2/finanzas/orden-pago.service.ts
M	apps/ms-documentos/src/documental-v2/finanzas/orden-pago.upload-pendiente.spec.ts
M	apps/ms-documentos/src/documental-v2/grupo-factura-documento.repository.ts
M	apps/ms-documentos/src/documental-v2/grupo-factura.service.ts
M	apps/ms-documentos/src/documental-v2/use-cases/asociar-documento-grupo-factura-v2.finanzas.spec.ts
M	apps/ms-documentos/src/documental-v2/use-cases/asociar-documento-grupo-factura-v2.usecase.ts
M	apps/ms-documentos/src/documental-v2/use-cases/orquestar-confirmacion-documental-v2.usecase.ts
M	apps/ms-documentos/src/documental-v2/use-cases/orquestar-confirmacion-documental-v2.validacion-pendiente-pago.spec.ts
M	apps/ms-documentos/src/documentos/carga-segura/http/carga-segura-http.filter.ts
M	apps/ms-documentos/src/documentos/documentos.repository.ts
M	apps/ms-documentos/src/documentos/factura-temp/factura-temp-materialization.repository.spec.ts
M	apps/ms-documentos/src/documentos/factura-temp/factura-temp-materialization.repository.ts
M	apps/ms-documentos/src/documentos/tmp/tmp.repository.ts
M	apps/ms-documentos/src/documentos/tmp/tmp.service.spec.ts
M	apps/ms-documentos/src/documentos/tmp/tmp.service.ts
M	apps/web-admin/src/app/finanzas/ordenes-pago/[ordenPagoId]/adjuntar-pago/page.tsx
M	apps/web-admin/src/app/finanzas/ordenes-pago/[ordenPagoId]/ver/page.tsx
M	apps/web-admin/src/components/finanzas/FinanzasExpedienteEditor.tsx
M	apps/web-admin/src/components/finanzas/FinanzasGrupoFacturaPagoPanel.tsx
M	apps/web-admin/src/components/finanzas/FinanzasPaymentPanel.tsx
M	apps/web-admin/src/components/finanzas/OrdenPagoAdjuntarPagoView.tsx
M	apps/web-admin/src/components/finanzas/OrdenPagoAdjuntarPagoView.upload-pendiente.test.cjs
M	apps/web-admin/src/components/finanzas/OrdenPagoVerView.contract.test.cjs
M	apps/web-admin/src/components/finanzas/OrdenPagoVerView.tsx
M	apps/web-admin/src/components/finanzas/RegularizarOrdenPagoModal.tsx
M	apps/web-admin/src/components/ocr/OcrValidationModal.tsx
M	apps/web-admin/src/services/finanzas.ts
M	deployment/docker/docker-compose.lab.yml
M	docs/31-governance/07-release-process.md
```

### Índice preparado previo

```text
(vacío)
```

## Enterprise

Ruta: `/home/loxi1/projects/apps/documental-platform-bbti-prod`. HEAD: `e1f099faeb4dfdc9f2b49b9984fe211935875ff3`.

Divergencia main...origin/main (local exclusivo / remoto exclusivo): `0	0`; merge-base: `e1f099faeb4dfdc9f2b49b9984fe211935875ff3`.

### Ramas locales, upstreams y worktrees asociados

```text
  backup/enterprise-pre-promotion-r2-20260930 980f4bae chore: agrega validacion de auditoria de cargas
+ chore/c1-manual-ghcr-workflow               cd823203 (/tmp/c1-enterprise-workflow-minimal-patch-r1) chore(ci): require manual GHCR image publishing
  hotfix/prod-ocr-temp-filename-20261006      afab7f19 fix(ocr): preserve temp original filename for extraction
* integration/enterprise-r2-po-20261023       e1f099fa integrate(enterprise): promote PO-accepted R2 candidate with observations
  main                                        e1f099fa [origin/main] integrate(enterprise): promote PO-accepted R2 candidate with observations
```

### Ramas locales y refs remotas conocidas

```text
  backup/enterprise-pre-promotion-r2-20260930
+ chore/c1-manual-ghcr-workflow
  hotfix/prod-ocr-temp-filename-20261006
* integration/enterprise-r2-po-20261023
  main
  remotes/origin/HEAD -> origin/main
  remotes/origin/main
  remotes/personal/chore/estabiliza-docker-puertos-post-mvp
  remotes/personal/demo/frontend-final-2-1C
  remotes/personal/docs/continuidad-mvp-upload-erp
  remotes/personal/docs/sprint-2-1B-contrato-tecnico
  remotes/personal/docs/sprint-2-1C-contrato-carga-documental-segura
  remotes/personal/feat/documental-v2-adaptador-gateway-carga-segura-2-1C
  remotes/personal/feat/documental-v2-auditoria-visual-2-0D2
  remotes/personal/feat/documental-v2-carga-segura-2-1C
  remotes/personal/feat/documental-v2-carga-segura-backend-2-1C
  remotes/personal/feat/documental-v2-consolidacion-2-0D0
  remotes/personal/feat/documental-v2-model
  remotes/personal/feat/documental-v2-operacion-2-0A
  remotes/personal/feat/documental-v2-operacion-2-0B
  remotes/personal/feat/documental-v2-operacion-2-0C
  remotes/personal/feat/documental-v2-operacion-2-1B
  remotes/personal/feat/documental-v2-trazabilidad-2-0D1
  remotes/personal/feat/documental-v2-trazabilidad-consulta-2-0D1B
  remotes/personal/fix/api-gateway-workspace-resolution-2-1C
  remotes/personal/fix/compras-recuperacion-validacion-pendiente
  remotes/personal/integracion/mvp-multiarea-cardinalidad
  remotes/personal/main
  remotes/personal/release/demo-v1
  remotes/personal/release/mvp-almacen-finanzas-20260909
  remotes/personal/release/mvp-presentacion-2026-08
  remotes/personal/release/v2-foundation
  remotes/personal/test/integracion-exposicion-carga-segura-2-1C
  remotes/personal/ux/bbti-demo-almacen-cleanup
  remotes/personal/ux/bbti-presentacion-cleanup
  remotes/personal/ux/refinamiento-operativo-mvp-arch
```

### Remotos (sin credenciales)

```text
origin	https://github.com/BBTI-SAC/documental-platform-bbti-prod.git (fetch)
origin	https://github.com/BBTI-SAC/documental-platform-bbti-prod.git (push)
personal	https://github.com/loxi1/documental-platform.git (fetch)
personal	https://github.com/loxi1/documental-platform.git (push)
```

### Últimos commits

```text
e1f099fa integrate(enterprise): promote PO-accepted R2 candidate with observations
cd823203 chore(ci): require manual GHCR image publishing
21ed7df4 fix(op): promote minimal C1 recovery closure
874bad75 docs(release): consolida manifiestos y runbooks MVP Actions 28
6a615514 fix(mvp): promueve reconciliacion funcional de SOURCE
32b0a2b9 fix(contabilidad): restaura contexto de bandeja OP
de64a1b8 fix(finanzas): recupera calendario OP y parser de periodo
1aafaa0b docs(deploy): sync R4-P2 deployment documentation
```

### Commits exclusivos frente a origin/main local

```text
(vacío)
```

### Worktrees registrados, no inspeccionados individualmente

```text
worktree /home/loxi1/projects/apps/documental-platform-bbti-prod
HEAD e1f099faeb4dfdc9f2b49b9984fe211935875ff3
branch refs/heads/integration/enterprise-r2-po-20261023

worktree /home/loxi1/projects/apps/documental-platform-enterprise-mvp-candidate-r2
HEAD 51ad3f7204149b5fe012c46d048f1f9af9b0c5a4
detached

worktree /tmp/c1-enterprise-workflow-minimal-patch-r1
HEAD cd8232035e39a3e9f7ece385973b5e6b13767b2f
branch refs/heads/chore/c1-manual-ghcr-workflow
prunable gitdir file points to non-existent location

worktree /tmp/documental-enterprise-ocr-r19
HEAD 7a5eb9909aca14bcc473af6a5303cd9a46f20566
detached
prunable gitdir file points to non-existent location

worktree /tmp/documental-enterprise-r3-paso2-YbrI6V
HEAD 655eb17a3eecd2e810a55787095de4f0f3525a6a
detached
prunable gitdir file points to non-existent location

worktree /tmp/documental-release-promotion-rehearsal-r1
HEAD 96cb7b929b34dd681876401d1b0181112b91c178
detached
prunable gitdir file points to non-existent location

```

### Estado previo de archivos

```text
(vacío)
```

### Diferencial rastreado previo

```text
(vacío)
```

### Índice preparado previo

```text
(vacío)
```

## Respaldo externo y límites

Ruta: `/home/loxi1/Documentos/DocumentalPlatformBBTI/respaldos/SOURCE_MAIN_DIRTY_WORKTREE_EXTERNAL_BACKUP_R1_20261021T214504Z_439989`. Inventario de 45 rutas: 45/45 copias coinciden con SHA-256 del manifest; 41/45 archivos actuales coinciden con ese respaldo antes de editar documentación. No se generó ni alteró respaldo externo. Esta comparación no acredita equivalencia funcional de los commits divergentes.

SOURCE mantiene 36 modificados y nueve nuevos preexistentes, índice vacío. Enterprise estaba limpio; su rama activa integration/enterprise-r2-po-20261023, main y origin/main local están en R2. No se escribirá Enterprise durante esta orden. Los demás worktrees listados son ubicaciones registradas, no candidatos autorizados ni runtime acreditado.

## Decisiones pendientes

Conservar cambios SOURCE y separar por contrato/hunk en expediente posterior. La historia divergente no se reconcilió. No se eligió merge/rebase/cherry-pick ni se ejecutó staging. El documento 07-release-process.md ya modificado permanece protegido. Producción reportada R2: [manifest](RELEASE_MANIFEST.md); [estándar Git](../23-standards/07-git.md). Las adiciones documentales de esta orden permanecen sin stage.


## Cierre documental y observación posterior — 11/11/2026

Acción: MSE_UNIFIED_MANIFEST_CONTINUITY_G2B_APPLY_R1.

Sin repetir el inventario: publicación R4 SOURCE `d343a1bfb9ecc4f933ea425486de892fe74009b1` / Enterprise `85b6486ecbf7ae2c652cafd84f2217b0e43590a2`. Las instantáneas anteriores de ediciones sin commit y HEAD previos se conservan como antecedentes.

Checkout EC2 observado: `f80d05e80b522c18ab20751a7e18a9e6f626984c`, limpio. No confundirlo con los commits documentales R4 posteriores. Documentos/Web GHCR#34: RUNNING_OBSERVED; aceptación posterior NOT_VERIFIED. Digests y límites: adenda unificada del RELEASE_MANIFEST.

G2-B: backend E2E y revocación global PASS, nueve archivos candidatos, delta final NOT_ESTABLISHED, ampliable por interceptor/UX. Integración SOURCE/Enterprise y UX3005 pendientes; producción G2-B NOT_EXECUTED; trazabilidad versionada auth_version pendiente. No anticipar commits ni ampliar este inventario al contenido funcional de otros frentes.

Evidencias durables: `/home/loxi1/bbti-evidence/unified-manifest-continuity-g2b-r2/{ec2-ghcr-identity.json,g2b-backend-e2e.json,g2b-candidate-inventory.json}`.


## Referencias focales pendientes — 11/11/2026

- **Almacén — modal OCR Guía/NI:** implementación focal únicamente local en el worktree `documental-platform-almacen-filter-r1`; 31 pruebas focales PASS. Sin commit funcional, integración Enterprise, publicación GHCR ni despliegue acreditados. Aceptación UX no acreditada. Independiente del doble filtro integrado en SOURCE mediante `89cd4c6e`.
- **Factura TEMP334:** incidencia independiente; último estado reportado `RESERVED_INCOMPLETE`. Recuperación diseñada, no implementada ni ejecutada. Reparación productiva no autorizada. No forma parte del release ni constituye funcionalidad cerrada.


---

## Actualización de vigencia SOURCE — 17/11/2026

ACTION: BBTI_SOURCE_DOCUMENTARY_CONTINUITY_R1.

SOURCE canónico:
`/home/loxi1/projects/apps/documental-platform`.

Rama main, baseline previo a esta adenda:
`9359b9720328d0bb4c429e90330c997269be5dc3`.

HEAD y origin/main local coincidían y el checkout
estaba limpio antes de esta edición documental.
No constituye consulta nueva del remoto.

La situación histórica de 48 cambios del checkout
SOURCE en `fix/bbti-finanzas-op-periodo-documental-r1`,
HEAD `034a1abc7af9b4fe1a107dbe72ad3893e1f47992`,
queda superada como estado operativo vigente.

Respaldo protegido: 40 archivos tracked modificados,
8 untracked, 0 staged; custodia acreditada 48/48 en:

`/home/loxi1/bbti-evidence/source-original-48-backup-20261116T204534Z/`

Comparación histórica: 40 idénticos, 5 con contenido
superado por main, 1 configuración sensible y 2 bak.
No restaurar indiscriminadamente sobre main.
No interpretar los 48 como un delta funcional pendiente.
Preservar el respaldo privado.

Las tres custodias de recuperación del runtime anterior
quedaron liberadas el 17/11 sin sustituir los servicios
SOURCE acreditados. No confundir custodia de memoria
con rama Git ni con autorización de borrar respaldos.

Enterprise es un repositorio independiente:
`/home/loxi1/projects/apps/documental-platform-bbti-prod`,
main observado `e691d48179605465d796a9f6cb7a47d9ad5401a3`,
limpio y coincidente con su origin/main local.

No se declara eliminada ninguna rama o worktree histórico.
No se autoriza limpieza de candidatos, contenedores
o respaldos mediante esta actualización.

Para futuros requerimientos aplicar el estándar
docs/23-standards/11-source-development-and-release.md
y docs/23-standards/07-git.md:
SOURCE main limpio y sincronizado, rama focal cuando
corresponda, aceptación, integración y actualización
del inventario según el ciclo real de la rama.

### Precedencia del estado funcional

Las referencias historicas al modal OCR Guia/NI
como implementacion exclusivamente local preceden
a la integracion SOURCE y Enterprise posterior.

La historia funcional G3 y G4-A consta en el
RELEASE_MANIFEST.md. La aceptacion SOURCE LAB del
17/11 acredita Guia, version y NI con las observaciones
registradas por MSII.

No inferir cierre Git o eliminacion del worktree
historico, ni aceptacion productiva de G4-A.


---

## Ratificación funcional y arquitectónica PO — 17/11/2026

La aceptación PO queda ratificada como PASS.
No reabrir la reconciliación de los 48 archivos
originales ni restaurar ramas históricas sobre main.

El cierre actual es exclusivamente documental.
NAS DEV constituye otro entregable.

### Manuales técnicos permanentes

Colección instalada por el PO el 17/11/2026:

`~/Documentos/importantesProyectos/Documentacion_tecnica/BBTI_MANUALES_2026-11-17/`

Punto de entrada: `00_LEER_PRIMERO_BBTI.md`.

Nueve manuales cubren arquitectura, operación SOURCE,
Git y releases, R2/OCR, producción, aceptación,
autonomía y custodia de los 48 archivos históricos.

No repetir investigaciones cerradas. Consultar el manual
específico y la documentación institucional vigente.
Las referencias Git de los manuales se actualizarán
después de la publicación SOURCE y Enterprise.


---

## R3 Factura TEMP - consolidacion documental G3 - 19/11/2026

ACTION: BBTI_FACTURA_TEMP_G3_DOCUMENTARY_FINALIZATION_R1

- Base SOURCE: `8807b4a9a99870396ec35a7ef1011cec1402c745`.
- Rama focal: `feat/compras-factura-temp-recovery-r1`.
- Commit funcional SOURCE local: `793152d3cdc9ab752cfb699839358255a1db25c5`.
- Inventario funcional: 12 archivos, +593/-45.
- Commit documental e integracion SOURCE main: pendientes.
- Publicacion remota de R3: pendiente.

### Estado Git observado y alcance

SOURCE canonico:
`/home/loxi1/projects/apps/documental-platform`.

Rama focal `feat/compras-factura-temp-recovery-r1` con commit funcional `793152d3cdc9ab752cfb699839358255a1db25c5`.
Padre funcional: `8807b4a9a99870396ec35a7ef1011cec1402c745`.

Commit funcional: 12 archivos, +593/-45.
Sin cambios funcionales pendientes reportados.
Cuatro documentos pendientes antes de esta adenda;
se incorporan manifest e inventario al cierre,
para un total documental previsto de seis rutas.

SOURCE main, origin/main y remoto se verificaran
antes de integrar. No se declara realizada la
integracion, publicacion o eliminacion de la rama.

Enterprise es un repositorio independiente.
No se modifica ni consulta mediante esta adenda.

No borrar ramas, worktrees ni custodias historicas.

CROSS_USER_RECOVERY=PASS_PO.
CROSS_USER_CONFIRMATION=NOT_ACCREDITED.
G4=NOT_AUTHORIZED.


---

## Consolidación de continuidad del release integrado — 19/11/2026

ACTION: BBTI_INTEGRATED_RELEASE_SOURCE_DOCUMENTARY_CONSOLIDATION_R1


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

### Estado de Enterprise y del checkout EC2

Repositorio Enterprise independiente:

`/home/loxi1/projects/apps/documental-platform-bbti-prod`

Baseline acreditada por MSE Actual:

`f26f292d2c07c9a75feba9db782c5b30982b1060`

Main limpio en la última comprobación institucional.
Compatibilidad de doce rutas funcionales/test: 12/12 PASS.

Checkout productivo EC2 del despliegue del 18/11:

`f26f292d2c07c9a75feba9db782c5b30982b1060`

GHCR run anterior: 44327350315, publicación 4/4.

Consultar RELEASE_MANIFEST.md para identidades OCI
y evidencia del despliegue técnico anterior.

No se acredita una nueva consulta Enterprise o EC2
mediante esta edición SOURCE.

No existe promoción Enterprise R3 ejecutada.

Preservar ramas, worktrees y custodias anteriores.
No reabrir la reconciliación histórica de 48 archivos.

La presente consolidación modifica exclusivamente
cuatro documentos institucionales. El delta técnico
G3 y el contrato API permanecen íntegros.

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

### Inventario y procedencia

La rama de desarrollo R3 queda preservada.

La promocion Enterprise comprendio:

- 12 rutas funcionales/test provenientes de SOURCE.
- 5 rutas documentales adaptadas.
- Compatibilidad funcional: 12/12 PASS.
- Historial Enterprise independiente preservado.

El delta tecnico G3 SOURCE permanece como evidencia
historica. No trasladar retrospectivamente los resultados
productivos a las pruebas SOURCE.

Las nuevas identidades documentales no modifican
la identidad funcional ni las imagenes desplegadas.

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


---

## Continuidad SOURCE integrada R2-NAS - 24/11/2026

ACTION=BBTI_NAS_INTEGRATED_RELEASE_SOURCE_PREPARATION_R1

Esta adenda actualiza exclusivamente la identidad SOURCE y
las referencias del requerimiento R2-NAS. Los antecedentes
inferiores o anteriores se conservan sin reescritura.

### Identidades acreditadas

| Referencia | HEAD | Situacion |
| --- | --- | --- |
| SOURCE main | `18d0e1bd53d40da002872471924af41d001dd8bb` | Base publicada; delta local aceptado pendiente de commit |
| origin/main | `18d0e1bd53d40da002872471924af41d001dd8bb` | Coincidente con HEAD y remoto consultado |
| `feat/r2-nas-archive-r1` | `18d0e1bd53d40da002872471924af41d001dd8bb` | Referencia historica de desarrollo NAS; preservada |
| `feat/g2-nas-integral-candidate-r1` | `18d0e1bd53d40da002872471924af41d001dd8bb` | Referencia historica de integracion; preservada |

Las dos ramas NAS conservan cero commits exclusivos respecto
de SOURCE main en la identidad acreditada.

La integracion funcional se realizo por contenido en SOURCE
principal y permanece pendiente de commit institucional.
No se declara merge, publicacion de las ramas por su nombre,
ni igualdad de sus arboles de trabajo actuales.

No reutilizar los candidatos como origen de publicacion.
El origen autorizado es SOURCE principal, rama main.

### Composicion y proteccion

- Aceptacion funcional DEV: PASS_PO.
- Ingenieria: CLOSED.
- Checkpoint final previo a esta adenda: 71/71 PASS.
- Composicion funcional propuesta: 70 archivos.
- Composicion documental propuesta: 2 archivos.
- Exclusiones locales: 1 script de recuperacion historica.
- Huella funcional: `141941aec973f7dc198418bb9faa3c1948fdd2c5d2192b3e68a1b03fb1430b22`.

No se eliminan ramas, worktrees ni referencias.
No se ejecuta worktree prune ni limpieza historica.

SOURCE_COMMIT=NOT_AUTHORIZED
SOURCE_PUSH=NOT_AUTHORIZED
ENTERPRISE=HOLD
GHCR=HOLD
EC2=HOLD

Las identidades de los commits resultantes se registraran
despues de su ejecucion y publicacion efectivas, bajo
autorizacion de MSE Actual.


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
### Custodia focal

La composición NAS ya publicada y la corrección CSP no son trabajo pendiente de ramas históricas. SOURCE conserva `apps/ms-documentos/scripts/` no rastreado: excluido de staging/publicación, sin ejecutar ni modificar. No se modifica ninguna rama/worktree/backup ni se reabre inventario histórico. Enterprise conserva historia independiente y sus 166 líneas previas de33b646a7 íntegramente; esta revisión solo añade cierre PO. La sincronización remota de esta nueva revisión no está ejecutada.
### Continuidad institucional y siguiente acción legítima

PO conserva autorización y aceptación. MSE Actual/MSE 2.0: arquitectura, gobierno de release/manuales/Bibliotecario; MSE 3.0: dirección técnica; MSE 3.1: operación DEV y ejecución delegada; Codex ejecutor. Máximo cuatro gates: G1/G2/G3 cerrados; esta actualización pertenece a G4 y no crea G5.
Documentos versionados gobiernan; colección externa permanente `BBTI_MANUALES_2026-11-18_R3`, revisión 25/11/2026, subordinada. Antecedentes19/11/24/11 no son tareas actuales. No reabrir Factura TEMP, custodias de los 48 archivos, SMB/VPN, migración 0026, ingeniería NAS ni aceptación transversal. No extender PASS_PO a otros requerimientos independientes.

Esta revisión es documental local: commit/push SOURCE y Enterprise pendientes de autorización específica. Historial Enterprise propio preservado; no copiar manifest/inventario completo desde SOURCE. Procedencia funcional SOURCE `4776f2e907e64e3eaaacf5d6cff2874a907a3785`; el futuro SHA documental SOURCE se registrará externamente al publicarlo, sin autorreferencias imposibles. EC2 sync=PENDING hasta autorización/acceso y ejecución docs-only fast-forward; sin pull de imágenes ni recreate.
Paquete Bibliotecario y legado en `/home/loxi1/bbti-evidence/nas-institutional-closure-20261125-r1/`; transferencia/indexación=PENDING_MSE_ACTUAL_VALIDATION. No crear R4. Próximo paso: revisión MSE Actual/PO del diff y autorización focal publicación SOURCE→Enterprise→sync documentalEC2. Futuro DELETE productivo y respaldo NAS son decisiones separadas, no ejecutar en este cierre.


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

## 2026-11-26 — Inventario focal CSV y aceptación G3 PO

ACTION=BBTI_EXPEDIENTES_CSV_INCREMENTAL_IMPORT_R1.

SOURCE base:
`b37ed88720115f12b6078cc0fae0dc4119f1f89e`.

Rama: `feat/expedientes-csv-import-r1`.

G1=CLOSED_PASS.
G2=CLOSED_PASS_WITH_OBSERVATIONS.
G3_FUNCTIONAL_ACCEPTANCE_PO=PASS.
G3_SOURCE_INTEGRATION=AUTHORIZED.
G4=NOT_AUTHORIZED.

Inventario técnico: 12 archivos modificados y 17 nuevos.
Dos adendas institucionales adicionales.
Total previsto de consolidación: 31 rutas.

### Rutas técnicas autorizadas

- `apps/api-gateway/src/expedientes/expedientes.controller.importacion.spec.ts`
- `apps/api-gateway/src/expedientes/expedientes.controller.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-importacion-csv.spec.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-importacion-delete.spec.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-move.service.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-r2.adapter.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-runtime.service.ts`
- `apps/ms-documentos/src/documentos/archivado/archivado-smb.adapter.ts`
- `apps/ms-documentos/src/expedientes/expedientes-csv.parser.spec.ts`
- `apps/ms-documentos/src/expedientes/expedientes-csv.parser.ts`
- `apps/ms-documentos/src/expedientes/expedientes-importacion-nomenclatura.spec.ts`
- `apps/ms-documentos/src/expedientes/expedientes-importacion-nomenclatura.ts`
- `apps/ms-documentos/src/expedientes/expedientes-importacion.archivado.spec.ts`
- `apps/ms-documentos/src/expedientes/expedientes-importacion.repository.spec.ts`
- `apps/ms-documentos/src/expedientes/expedientes-importacion.repository.ts`
- `apps/ms-documentos/src/expedientes/expedientes-importacion.service.spec.ts`
- `apps/ms-documentos/src/expedientes/expedientes-importacion.service.ts`
- `apps/ms-documentos/src/expedientes/expedientes.compras-periodo.spec.ts`
- `apps/ms-documentos/src/expedientes/expedientes.controller.facturas-pendientes.spec.ts`
- `apps/ms-documentos/src/expedientes/expedientes.controller.importacion.spec.ts`
- `apps/ms-documentos/src/expedientes/expedientes.controller.ts`
- `apps/ms-documentos/src/expedientes/expedientes.module.ts`
- `apps/web-admin/src/app/revision-contable/expedientes/page.tsx`
- `apps/web-admin/src/components/expedientes/ImportarCentrosCostoModal.tsx`
- `apps/web-admin/src/lib/expedientes-csv.parser.ts`
- `apps/web-admin/src/services/expedientes-mantenimiento.ts`
- `infra/postgres/migrations/0027_expedientes_importaciones_csv.sql`
- `infra/postgres/migrations/0028_expedientes_importaciones_modificados.sql`
- `infra/postgres/migrations/manifest.sha256`

### Rutas documentales autorizadas

- `docs/31-governance/RELEASE_MANIFEST.md`
- `docs/31-governance/BRANCH_INVENTORY.md`

Excluir .env, credenciales, CSV de prueba, respaldos,
evidencias externas y scripts históricos custodiados.

Stage explícito por rutas; no git add . ni git add -A.
Commit focal e integración fast-forward autorizados por PO.
Publicación SOURCE main autorizada.
Identidades efectivas pendientes de recibos Git.

No nuevo checkout, worktree, rama, LAB ni gate.
Enterprise conserva historia independiente.
No promoción ni despliegue durante G3.
ONE_INTEGRATED_RELEASE preservado.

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

## 2026-11-26 — Conciliación final del inventario CSV productivo

ACTION=BBTI_EXPEDIENTES_CSV_INCREMENTAL_IMPORT_R1.

SOURCE baseline:
`b37ed88720115f12b6078cc0fae0dc4119f1f89e`.

SOURCE funcional integrado y publicado:
`d5cdbf3fb0a7e9ecf476cde27c94137c3b22a3d8`.

Enterprise parent:
`56d3bb882f22e860fb39d11ecf157252b95837b4`.

Enterprise constructor publicado:
`a9ad9d401c5907ff3576cec9b1905c9a556300f4`.

Inventario focal técnico precedente preservado:
12 archivos modificados, 17 nuevos, total 29.
Identidad blobs/modos SOURCE -> Enterprise 29/29.
Adaptaciones técnicas: 0.
Dos adendas documentales propias.
Total promoción funcional: 31 rutas.

G3_SOURCE_INTEGRATION=PASS.
ENTERPRISE_PROMOTION=PASS.
GHCR_RUN_ID=45901981158.
GHCR_IMAGES=4/4_PASS.
MIGRATION_0027_PROD=PASS.
MIGRATION_0028_PROD=PASS.
EC2_DEPLOYMENT=PASS.
RUNNING_IMAGE_IDENTITIES=4/4_MATCH.
RUNTIME_READINESS=PASS.
PRODUCTION_FUNCTIONAL_ACCEPTANCE_PO=PASS.

Las referencias G4=NOT_AUTHORIZED anteriores son históricas.
G4 autorizado y ejecutado hasta aceptación productiva.
G4_6=IN_PROGRESS.

Importación productiva 1, BBTI/cliente2/workspace4.
Cuatro registros, cero inserciones, una modificación,
tres existentes, cero duplicados CSV.
Auditoría 22, expediente 119, código 030104.
Código, estado y metadata preservados.
Inventario total 668 expedientes antes/después.

CSV_NAS_INTEGRITY=PASS.
CSV_R2_DELETE_AUDIT=PASS.
CSV_BUSINESS_AUDIT_DETAIL=PASS.
CSV_STORAGE_AUDIT_EVENTS=6/6.

CSV_DELETE_EFFECTIVE=true.
ACCOUNTING_DELETE_POLICY_PRESERVED=PASS.

Las referencias completas de imágenes, migraciones,
respaldo, aceptación y observaciones se encuentran
en la adenda contemporánea de RELEASE_MANIFEST.md.

### Delta documental de cierre

Únicas rutas autorizadas:

- docs/31-governance/RELEASE_MANIFEST.md
- docs/31-governance/BRANCH_INVENTORY.md

Adendas exclusivamente aditivas.
Sin modificación de código, SQL, manifest de migraciones,
workflows, Compose, variables ni dependencias.

No incorporar CSV, respaldos, secretos, evidencias externas
ni archivos históricos custodiados.

No git add . ni git add -A.
Stage explícito de las dos rutas.
Preservar historias independientes SOURCE y Enterprise.
Sin copia integral de repositorios.

### Conciliación histórica

recuperar-nas-554-555.cjs ausente de ambos repositorios
en preflight documental final.
Custodia externa acreditada previamente.
SHA256:
`34eddbcf018428a14f39bcfa162de2a65d4528da35469310006527d974250adf`.

No recrear ni ejecutar el script.
Referencias históricas preservadas y contextualizadas.

HISTORICAL_SCRIPT_CUSTODY=PASS.
HISTORICAL_SCRIPT_EXECUTED=NO.

### Continuidad institucional

Publicación documental SOURCE, adendas Enterprise propias
y sincronización EC2 exclusivamente documental.
No rebuild GHCR ni recreate de servicios.

SHA finales documentales y comprobación de runtime
preservado se acreditarán en recibos posteriores.

Entrega MSE Actual para actualización incremental R3,
Bibliotecario y continuidad sucesora.
No afirmar indexación ni aceptación institucional pendiente.

CODEX_REQUIRED=NO.
NEW_GATE=NO.
NEW_LAB=NO.
NEW_R4=NO.
ONE_INTEGRATED_RELEASE=PRESERVED.


---

## 2026-11-27 — Inventario focal Compras, duplicados y TEMP

ACTION=BBTI_COMPRAS_DUPLICATE_NAVIGATION_UX_R1.

G1=CLOSED_PASS.
G2=CLOSED_PASS.
PO_FUNCTIONAL_ACCEPTANCE=PASS.

### Identidades SOURCE autorizadas

SOURCE baseline:
`3437e945a187c7a8dab98a2f549093b0a70a4448`.

Rama funcional:
`fix/compras-duplicate-navigation-ux-r1`.

Árbol técnico congelado:
`f43e648c691691fcec3f8cd097cfe447d0c14ba4`.

14 archivos modificados, 5 nuevos, total técnico 19.
Dos rutas documentales adicionales.
Delta SOURCE autorizado: 21 archivos.

### Rutas técnicas modificadas (14)

- `apps/ms-documentos/src/documentos/documentos-upload.service.ts`
- `apps/ms-documentos/src/documentos/documentos.controller.ts`
- `apps/ms-documentos/src/documentos/documentos.repository.correccion-confirmado.spec.ts`
- `apps/ms-documentos/src/documentos/documentos.repository.ts`
- `apps/ms-documentos/src/documentos/documentos.service.ts`
- `apps/ms-documentos/src/documentos/tmp/tmp.overwrite-recovery-closure.spec.ts`
- `apps/ms-documentos/src/documentos/tmp/tmp.repository.ts`
- `apps/ms-documentos/src/documentos/tmp/tmp.service.ts`
- `apps/web-admin/src/components/almacen/AlmacenExpedienteEditor.tsx`
- `apps/web-admin/src/components/compras/CompraExpedienteEditor.recuperacion.test.cjs`
- `apps/web-admin/src/components/compras/CompraExpedienteEditor.tsx`
- `apps/web-admin/src/components/compras/NuevoExpedienteWizard.tsx`
- `apps/web-admin/src/constants/documentos.ts`
- `apps/web-admin/src/types/carga-guiada.ts`

### Rutas técnicas nuevas (5)

- `apps/ms-documentos/src/documentos/documentos-upload.duplicate-navigation.spec.ts`
- `apps/ms-documentos/src/documentos/documentos.ocr-exacto.spec.ts`
- `apps/ms-documentos/src/documentos/documentos.repository.ocr-exacto.spec.ts`
- `apps/ms-documentos/src/documentos/tmp/tmp.cross-tab.spec.ts`
- `apps/web-admin/src/components/compras/CompraExpedienteEditor.duplicate-navigation.test.cjs`

### Rutas documentales autorizadas (2)

- `docs/31-governance/RELEASE_MANIFEST.md`
- `docs/31-governance/BRANCH_INVENTORY.md`

Adendas exclusivamente aditivas.
Preservar íntegramente los 19 archivos técnicos aceptados.

Sin migraciones, cambios de dependencias, workflows,
Compose ni configuración productiva.

Excluir credenciales, .env, respaldos, evidencias externas,
PDF de prueba, artefactos de build y scripts históricos.

### Integración y publicación SOURCE

Mandato institucional MSE Actual y autorización PO
del 27/11/2026 acreditados.

Stage explícito por rutas.
No git add . ni git add -A.
Verificación del árbol técnico antes de las adendas.
Verificación de composición final: 19 + 2.

Commit focal e integración fast-forward autorizados.
Publicación SOURCE main autorizada.
No force push.

Identidades finales mediante recibo Git externo.
Las observaciones técnicas aceptadas se preservan
en la adenda contemporánea de RELEASE_MANIFEST.md.

### Frontera institucional

Enterprise conserva su historia independiente.
Release productivo precedente preservado.

ENTERPRISE_PROMOTION=NO.
GHCR_BUILD=NO.
EC2_INTERVENTION=NO.
R3_UPDATE=NO.
G4=NOT_STARTED.

CODEX_REQUIRED=NO.
NEW_GATE=NO.
NEW_LAB=NO.
NEW_R4=NO.
ONE_INTEGRATED_RELEASE=PRESERVED.


---

## 2026-11-30 — Cierre productivo e inventario documental Compras R1

ACTION=BBTI_COMPRAS_DUPLICATE_NAVIGATION_UX_R1.

Esta adenda actualiza el estado institucional del inventario
focal del 27/11/2026 sin modificar su contenido histórico.

### Identidades funcionales acreditadas

SOURCE baseline:
`3437e945a187c7a8dab98a2f549093b0a70a4448`.

Rama funcional:
`fix/compras-duplicate-navigation-ux-r1`.

SOURCE funcional integrado y publicado:
`4812d81bb004a7c8754bb054dd1209844a0a5ab0`.

Árbol técnico congelado:
`f43e648c691691fcec3f8cd097cfe447d0c14ba4`.

Árbol final SOURCE:
`582815db2d1330057c1a259e6e89658b6636cd48`.

Enterprise baseline:
`c5263d962339173a0073c5d0d1ad6b970e910b69`.

Enterprise constructor publicado:
`3ebdbe2610d7d7d02c0eadf2c77aedcc0c7c5b31`.

Árbol final Enterprise:
`22e3e1389087e8d4c660e1ecd9a2e085c6c25942`.

Equivalencia técnica SOURCE/Enterprise: 19/19 PASS.

Se preservan los 14 archivos técnicos modificados
y los 5 archivos técnicos nuevos del inventario anterior.

### Release integrado productivo

GHCR run: 46063953642.
GHCR_BUILD=SUCCESS.
COMPONENTS=ALL.
IMAGES=4/4.
PLATFORM=linux/amd64.

EC2 release:
`integrated-46063953642-3ebdbe26-r1`.

G1=CLOSED_PASS.
G2=CLOSED_PASS.
G3=CLOSED_PASS.
G4.1=CLOSED_PASS.
G4.2=CLOSED_PASS.
G4.3=CLOSED_PASS.
G4.4=CLOSED_PASS.
G4.5=CLOSED_PASS_WITH_OBSERVATIONS.

PO_ACCEPTANCE=APPROVED_WITH_OBSERVATIONS.
PO_ACCEPTANCE_DATE=2026-11-30.
PRODUCTION_RELEASE=OPERATIONAL.

### Alcance del cierre G4.6

Cierre exclusivamente documental autorizado por PO.

Rutas autorizadas:

- `docs/31-governance/RELEASE_MANIFEST.md`
- `docs/31-governance/BRANCH_INVENTORY.md`

Adendas exclusivamente aditivas.
Sin modificación de los 19 archivos técnicos.
Sin cambios en código, dependencias, migraciones,
workflows, Compose ni configuración productiva.

SOURCE documental se publica primero.
Enterprise incorpora el cierre preservando su historia propia.
EC2 sincroniza posteriormente el checkout documental.

No se reconstruyen imágenes ni se recrean contenedores
por estas adendas exclusivamente documentales.

Las identidades finales de los commits documentales
y la sincronización EC2 se acreditarán mediante
recibos Git externos de G4.6.

### Continuidad y observaciones

OBS-01 a OBS-05: DEFERRED_BY_PO.
OBS-06: PENDING_SEPARATE_EVALUATION.

Reconciliación histórica carga_segura R2/NAS:
DEFERRED_BY_PO.

Cambio efectivo de fecha de emisión productiva:
NOT_EXECUTED.

No se autorizan intervenciones sobre TEMP 351,
reserva 10 ni registros históricos mediante este cierre.

El detalle de las pruebas, evidencias, digests,
aceptación PO y observaciones consta en la adenda
del 30/11/2026 de RELEASE_MANIFEST.md.

### Frontera institucional

G4.6=IN_PROGRESS.

DOCUMENTATION_ONLY=YES.
FUNCTIONAL_CODE_CHANGES=NO.
GHCR_REBUILD=NO.
CONTAINER_RECREATION=NO.
NEW_MIGRATIONS=NO.
DATABASE_WRITE=NO.
STORAGE_WRITE=NO.
CODEX_REQUIRED=NO.
NEW_GATE=NO.
NEW_LAB=NO.
NEW_R4=NO.
ONE_INTEGRATED_RELEASE=PRESERVED.

Actualización incremental Bibliotecario R3:
pendiente del cierre institucional acreditado.

---

## 2026-12-01 — Inventario integrado post-MVP SOURCE G3

ACTION=BBTI_POST_MVP_INTEGRAL_G3_EXECUTION_R1

Adenda incremental. Preserva el historial anterior.

### Identidades SOURCE

Repositorio:
`/home/loxi1/projects/apps/documental-platform`.

Rama:
`feat/post-mvp-schema-cleanup-r1`.

Baseline:
`16d5737a7049dd6de25fb3f2df439134bf942022`.

Commit estructural:
`858978450e8343608a9da4c10ac76bda39d5ba92`.

Commit funcional:
`79ee156a1ceaac102c9a5f32a4160aaf317f8f84`.

Arbol funcional:
`13dd0834d6f8065d30848730e39eaff786d226f2`.

### Inventario tecnico acreditado

Checkpoint G2/G3:
21 archivos versionados modificados.
7 archivos nuevos.
28 archivos totales.
0 staged inicialmente.

Comparacion SOURCE/checkpoint: 28/28 PASS.
Custodia G2 reportada: 47/47 hashes.

Commit estructural: 2 archivos.
Commit funcional: 26 archivos.
Delta integrado: +1313/-27.

Worktree limpio tras commit funcional.

Inventario por contrato:

- Coherencia comercial OC/OS: 12 archivos.
- Regularizadores Factura/RH OP: 10 archivos.
- Recuperacion Web regularizadores: 2 archivos.
- Visor compartido: 2 archivos.
- SQL0029 y manifest: 2 archivos.

### Rutas tecnicas exactas

- A `apps/api-gateway/src/documentos/documentos.correccion-comercial.spec.ts`
- M `apps/ms-documentos/src/documental-v2/auditoria-operativa-v2.repository.ts`
- M `apps/ms-documentos/src/documental-v2/documento-operativo-principal.repository.ts`
- M `apps/ms-documentos/src/documental-v2/use-cases/asociar-grupo-factura-v2.usecase.spec.ts`
- M `apps/ms-documentos/src/documental-v2/use-cases/asociar-grupo-factura-v2.usecase.ts`
- M `apps/ms-documentos/src/documentos/archivado/archivado-nomenclatura.ts`
- M `apps/ms-documentos/src/documentos/archivado/archivado-op-regularizadores.integration.spec.ts`
- A `apps/ms-documentos/src/documentos/archivado/archivado-op-subtypes.dev.integration.spec.ts`
- M `apps/ms-documentos/src/documentos/documentos.controller.ts`
- A `apps/ms-documentos/src/documentos/documentos.provider-postgres.integration.spec.ts`
- A `apps/ms-documentos/src/documentos/documentos.repository.coherencia-comercial.spec.ts`
- M `apps/ms-documentos/src/documentos/documentos.repository.ts`
- A `apps/ms-documentos/src/documentos/documentos.service.coherencia-comercial.spec.ts`
- M `apps/ms-documentos/src/documentos/documentos.service.ts`
- M `apps/ms-documentos/src/documentos/factura-temp/factura-temp-materialization.repository.ts`
- M `apps/ms-documentos/src/documentos/factura-temp/factura-temp-materialization.service.spec.ts`
- M `apps/ms-documentos/src/documentos/factura-temp/factura-temp-materialization.service.ts`
- M `apps/ms-documentos/src/documentos/identidad-documental.ts`
- M `apps/ms-documentos/src/documentos/recibo-honorario-temp/recibo-honorario-temp-materialization.repository.ts`
- M `apps/ms-documentos/src/documentos/recibo-honorario-temp/recibo-honorario-temp-materialization.service.spec.ts`
- M `apps/ms-documentos/src/documentos/recibo-honorario-temp/recibo-honorario-temp-materialization.service.ts`
- A `apps/web-admin/src/components/common/PreviewDocumento.test.cjs`
- M `apps/web-admin/src/components/common/PreviewDocumento.tsx`
- M `apps/web-admin/src/components/finanzas/RegularizarOrdenPagoModal.temp-recovery.test.cjs`
- M `apps/web-admin/src/components/finanzas/RegularizarOrdenPagoModal.tsx`
- M `apps/web-admin/src/services/documentos.ts`
- A `infra/postgres/migrations/0029_retiro_tablas_documentales_historicas.sql`
- M `infra/postgres/migrations/manifest.sha256`

### Frontera tecnica

Gateway: una prueba nueva, sin delta runtime.
Auth: sin cambios.
Runner institucional: sin modificaciones.
Manifest: 17/17 PASS.
Dieciseis entradas historicas: BYTE_IDENTICAL.

SQL0029 SHA256:
`be0134dedae1d07e88a31484f29c6001eeb351d271ef033383da105e05408bc5`.

SQL0029 DEV: CLOSED_PASS.
SQL0029 PROD: NOT_EXECUTED.

Sin nuevas dependencias, configuraciones runtime,
workflows ni Compose.

### Aceptacion y observaciones

COMPRAS=PASS_PO.
ALMACEN=PASS_PO.
FINANZAS=PASS_PO.
CONTABILIDAD=PASS_PO.

MS_DOCUMENTOS_FINAL_BUILD=PASS.
WEB_FINAL_BUILD=PASS.
WEB_STATIC_PAGES=22/22.
DIFF_CHECK=PASS.
RUNTIME_DEV_RESTORED=PASS_REPORTED.

OBS01=DEFERRED_BY_PO.
OBS02=DEFERRED_BY_PO.
OBS03=ACCEPTED_WITH_LIMITATIONS.
OBS04=ACCEPTED.
OBS05=ACCEPTED.

Ratificacion PO: 01/12/2026.
ORIGINAL_TEST_RESULTS=PRESERVED.

Detalle tecnico, limitaciones, evidencias fisicas,
estado del ledger DEV y recuperacion en la adenda
correspondiente de RELEASE_MANIFEST.md.

### Consolidacion documental

Rutas autorizadas:

- `docs/31-governance/RELEASE_MANIFEST.md`
- `docs/31-governance/BRANCH_INVENTORY.md`

Adendas exclusivamente aditivas.
Sin cambios posteriores al arbol funcional acreditado
fuera de estas dos rutas documentales.

### Integracion y continuidad

G1=CLOSED_PASS_WITH_CONDITIONS.
G2=CLOSED_PASS_WITH_OBSERVATIONS.

G3_COMMIT=AUTHORIZED.
G3_INTEGRATION=AUTHORIZED.
G3_PUBLICATION=AUTHORIZED.

Integracion trazable prevista mediante fast-forward,
condicionada a que main conserve el baseline acreditado.

La identidad documental final, ancestry, arbol,
limpieza y equivalencia remota se acreditaran
mediante recibo externo de cierre G3.

G4_AUTHORIZED=NO.
ENTERPRISE_PROMOTION=NOT_EXECUTED.
GHCR_PUBLICATION=NOT_EXECUTED.
PRODUCTION_MIGRATION=NOT_EXECUTED.
EC2_DEPLOY=NOT_EXECUTED.

ONE_INTEGRATED_RELEASE=PRESERVED.

SOURCE main -> Enterprise main -> GHCR -> EC2.

Publicacion GHCR futura integral 4/4.

No generar nueva coleccion R4.
No involucrar Bibliotecario antes del cierre
institucional correspondiente.


## 2026-12-02 — Continuidad documental post-MVP integral

Antes del cierre: SOURCE main limpio en153918d1fff308ca36553e4a2321afa9bd57b904 (funcional79ee156a1ceaac102c9a5f32a4160aaf317f8f84); Enterprise main limpio en d0438e4b98a8903bac7021b78c8fcb0ee79fd5fb, constructor del run46743743160 attempt2/job143007690881. EC2 pasó por FF al constructor y su release integrada, técnico/POPASS.

Cierre autorizado SOURCE→Enterprise→EC2 exclusivamente documental, FF y push normal sin force, staging explícito, sin nueva rama/worktree, build, pull o recreación. No incorporar Finanzas/TEMP/P3/R3 históricos ni cambiar SQL0029/manifest.sha256. Cada repositorio mantiene historia propia. Los SHA documentales finales se registran externamente al publicar; no confundirlos con el constructor. Ver [manifest](RELEASE_MANIFEST.md) y [runbook rector](../18-runbooks/post-mvp-integral-g4-operacion-2026-12-02.md).


## Directriz permanente PO — custodia e inicio ordinario — 02/12/2026

SOURCE main acumula todo el código funcional. Desarrollo en rama del mismo `/home/loxi1/projects/apps/documental-platform`, creada con git switch; reintegración validada en main. No crear worktrees/candidatos/LAB como método ordinario; excepciones justificadas y autorizadas PO. Preservar inventarios y custodias históricas; no poda, limpieza ni incorporación automática de ramas. Enterprise conserva su historia como destino de promoción. Este complemento es exclusivamente documental; nuevos commits acreditados en final-complement-r1. El constructor GHCR sigue d0438e4b98a8903bac7021b78c8fcb0ee79fd5fb.


## Adenda propuesta — 14/12/2026 — OC/OS–Guía N:M post-deploy

Esta adenda, preparada para revisión MSE3.4, complementa los estados históricos sin borrarlos. Tras aprobar e incorporar el delta, su estado fechado prevalece para este requerimiento. No autoriza ejecución, reparación, publicación ni cierre funcional por su lectura.

Este registro complementa snapshots anteriores; no rehace inventarios históricos ni autoriza limpiar custodias. CandidatoSOURCE174 rutas; Enterprise171 rutas efectivas;170blobs/modos no documentales idénticos, manifestEnterprise aditivo con historia propia. Tres harnesses DEV sóloSOURCE excluidos de runtime/autoejecución. Rama feat/oc-os-guia-nm-r1 preservada; G3 acreditó main publicado/sincronizado y stashes preservados. Identidades actuales locales e índice se capturan antes de cualquier futura incorporación; no atribuir un nuevo fetch remoto a este reporte.

Ver [manifiesto canónico de release](../31-governance/RELEASE_MANIFEST.md), adenda propuesta del14/12, para el tuple de identidad/versiones/digests. El constructor no se reemplaza por commits documentales.

G1–G3 se preservan cerrados/consolidados con sus observaciones. `G4_TECHNICAL_DEPLOYMENT=PASS`; `G4_FUNCTIONAL_ACCEPTANCE=PENDING`. SQL0030–0036 están aplicadas y acreditadas, no pendientes de reejecución. Incidencias NI mantienen abierta la aceptación. Estado técnico de despliegue recibido del mandato actual, sin nueva inspección EC2.

No crear rama, stage, commit o push en esta consolidación. Una futura publicación documental requiere autorización; no mover el constructor por generar propuestas.


## Continuidad focal — 14/12/2026 — Rama correctiva N:M

`fix/nm-integrated-corrective-r1` creada por mandato MSE3.4 desde SOURCE main `91e57812a0e027b9ccd68a9fdf3637188cdd953b`. HEAD permanece en ese baseline; incremento local tracked/untracked sin stage, commit, push ni integración main. Directorio único `/home/loxi1/projects/apps/documental-platform`; sin worktrees/candidatos/LAB. Dos stashes institucionales preservados, sin aplicar/eliminar.

C01–C06 desarrollados y validados en DEV,0037 autorizada/aplicada sólo DEV;0030–0036 y main preservados. Validaciones y código completo en expediente `nm-integrated-corrective-implementation-r1-20261214T153053Z`. Sin promoción Enterprise/GHCR/EC2 ni nuevas migraciones productivas. G4 funcional pendiente; código no activado en T2 por esta actuación. No iniciar recuperación NORMAL, PERFORMANCE o ASYNC_QUEUE.


## Adenda local — consolidación MSE3.5 — 15/12/2026

SOURCE permanece en rama `main`, HEAD `e8fd19d3f0bbbb755dad5b2e47e281e7fc74675e`. Esta actuación añade documentación local sin crear rama, stash, stage, commit o push. Se preservan inventarios21/36 y la historia institucional propia del repositorio.

Cambios autorizados: RELEASE_MANIFEST, esta adenda de inventario y nuevo legado MSE3.5. Enterprise incorpora además cuatro recursos públicos canónicos que ya existen correctamente en SOURCE. No modificar SOURCE para fabricar un delta gráfico. La futura promoción Enterprise tendrá contenido funcional gráfico además de documentación y deberá integrarse con el siguiente release, no activarse como sync documental.

El inventario final con SHA256, blobs y modos, preimágenes y diff-check queda en `/home/loxi1/bbti-evidence/mse34/final-post-publication-documentary-consolidation-r1-20261215T173312Z/final-postcheck-continuation-documentary-preparation-r1-20261215T222334Z/documentary`. La comparación acumulada debe incluir los recursos requeridos del baseline funcional, aunque estén fuera del delta correctivo incremental. No confundir el HEAD de documentación futuro con el constructor GHCRb8bc77df. Postcheck final ejecutado y adjudicado CLOSED_PASS_WITH_OBSERVATIONS; cierre institucional G4 pendiente de publicación y custodia documental.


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


### T5-M1 — causal PERFORMANCE preparada, 2026-12-16

Rama feat/documental-performance-r1, HEADbase536784051b64b0dd2b36c5127d6111b8d86d88ad. Cuatro archivosruntime existentes ampliados instrumentalmente y un speccausal nuevo; grantsprivadas vinculadas aAuth/request/actor/workspace/fixture/proof/condición, defaultOFF. Aobserva dentrocallback antesSQLfuncional; cadaBtrasBEGIN, SETLOCALjitoff sóloexperimental, SELECTJIT/PID/UTC/XID-if-assigned sinforzarXID. Recuperación/replaynoautorizado/postcommit/producción excluidos. SQLfuncional/0037/CF05/custodia preservados. 46/46focales y6/6contratoB PASS; typechecksin emisiónPASS. Cuatro fallos enfixturesGuía/NI deejecuciónampliada preservados sinreparaciónajenadelta. Observadoruna conexiónREAD_ONLYpreflightDEV/rol/instanciaPASS,0backendsenlamuestra, A/Befectivos pendientes. T2R4PID3885126 y147JSsin cambios; nobuild/reinicio/activaciónni operacionesdocumentales/físicas. Recibo T5_M1_RETURN_RECEIPT.md, comandos/inventario/T5_M1_SHA256SUMS en expedientePERFORMANCEúnico. RESULT=MINIMUM_CAUSAL_INSTRUMENTATION_PREPARED; ALT01/02HOLD, FIRST_OPTIMIZATION=NOT_SELECTED; sincommit/push/producción.

### PERFORMANCE SDK — actualización incremental 2026-12-17

`feat/documental-performance-r1`, HEAD base536784051b64b0dd2b36c5127d6111b8d86d88ad; worktree acumulado preservado. Delta instrumental: helper/sdk tests, finalización de span con allowlist SDK, `statObject()` y dos callsites de materialización; sin optimización funcional. Adenda RELEASE_MANIFEST documenta continuidad OP276, DELETE deshabilitado y residuo696 sin autorización de limpieza. Build único SDK y75 pruebas PASS; artefactos e instrumentos anteriores preservados.

Estado efectivo HOLD: preparación F03 V1 satisfecha, upload candidata500/55P03 antes del INSERT persistido; no repetir automáticamente, F04 no iniciado. T2 neutral OFF y testigos protegidos intactos. No adjudicar resultados de segundo par ni extrapolar JIT a PROD. Custodia: expediente PERFORMANCE original, `T5_SDK_RETURN_RECEIPT.txt`/`T5_SDK_FINAL_SHA256SUMS`. Sin commit/push, migración, producción ni nuevos gates.

### VERSION_CANDIDATA — delta SOURCE 2026-12-17

Rama `feat/documental-performance-r1`, HEADbase536784051b64b0dd2b36c5127d6111b8d86d88ad. Implementación directa SOURCE; repositorio/consumidor y spec nuevos, servicio/controller de documentos, filtros TEMP/Carga Segura, transporte Gateway, identidad/recuperación cliente y UI mínima Almacén; pruebas actualizadas al contrato estable. Sin nuevo documento lógico, tabla, migración, worker/cola/servicio o cambio de confirmador existente. Incremento R4/T5/SDK y stashes preservados.

190 pruebas backend+5Gateway+5cliente offline; typechecks/diffcheckPASS. Sin build ni activación backend; T4 detenido por PO tras advertir riesgo HMR de Next dev (no declarar runtime Web previo íntegramente acreditado). F03HOLD/F04NOT_STARTED. Próximo: revisión MSE, adaptación del contrato de ejecutor T5 y autorización focal de validación efectiva/activación integrada; ninguna operación física autorizada por esta adenda. Evidencias `VERSION_CANDIDATE_IMPLEMENTATION_*` en expediente PERFORMANCE original. Sin commit/push/producción/nuevos gates; ONE_INTEGRATED_RELEASE preservado.

### PERFORMANCE G2 — continuidad archive-focal y validación efectiva 2026-12-18

Rama `feat/documental-performance-r1`, HEAD `536784051b64b0dd2b36c5127d6111b8d86d88ad`; incremento PERFORMANCE acumulado en worktree, índice y 2 stashes preservados. La continuidad posterior a VERSION_CANDIDATA comprende la secuencia archive-focal I02→I04C, integración transaccional E2-F y correcciones OBS. E2-F quedó implementado directamente en SOURCE sobre el working tree recibido, con autorización prematerialización, misma transacción caller/executor, aislamiento ante fallo de COMMIT y despacho postcommit posterior a COMMIT y liberación confirmados; 62 pruebas nuevas + 230 regresiones = 292 PASS, typecheck/diff-check PASS. Sus resultados eran offline y no constituían cierre G2 ni autorización de recuperación física.

OBS01–OBS05 fueron corregidos/verificados incrementalmente; OBS06 conserva fail-closed y `LEGITIMATE_NEGATIVE=HOLD_NOT_ACCREDITED`. Resultado OBS: 13 pruebas nuevas, regresión 303 PASS, total 316/316 en 21 suites, typecheck/diff-check PASS. Esta capa seguía reservando SQL/concurrencia PostgreSQL efectivos y no activó entrada pública ni operaciones físicas.

Validación final D24 no añadió código (`SOURCE_MODIFICATIONS=NONE`): escenario1 `PASS_CONCURRENCY_PROTECTED_BEFORE_CAS`, con el segundo competidor detenido por la guarda DOCUMENTO antes del CAS —no se acredita carrera de dos CAS—; escenario2 `PASS_EFFECTIVE_REAL_COMMIT_POSTCOMMIT_INTERCEPTED`, con COMMIT PostgreSQL real, visibilidad independiente previa a release, coordinador/ejecutor reales e intercepción en la primera lectura NAS. Cero R2/NAS físicos, DELETE R2 o cambios de registros protegidos. `FILE_887=HOLD_PROTECTED`; `CASE_E=HOLD_FAIL_CLOSED`. Sin migraciones, commit/push, Enterprise ni producción; `NEW_GATES=0`.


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


## Adenda rectora postdeploy — 24/12/2026 — E38-E

Inventario E38-A/B/C: main SOURCE limpio, tracking local origin/main coincidente con 5385f27d41b835b5f1f64ff4ae149ae2f1b2f1e6; rama fix/ocr-effective-custody-gap01-gap02-r1 integrada en 5288bf91859551633b40df6d5e1915b50df8a68f; feat/documental-performance-r1 en 2e4457a97e7f1dfa212b0cd0d542e85e97aeffcc. Enterprise main limpio c7192d5d3ae6041b8a31be6012b76d78b0fe54b5, constructor 2670699ccdb17a50932558fe7a675b5a5c6f9203. Tracking local no equivale a consulta remota nueva. Stashes SOURCE preservados ca0cb20161e6896ae941cc1c78e262cdedf86e71 y 7394d66a5aafc3a1c7fd19fbc6b11392f536a412. Inventarios completos de refs/worktrees en expediente E38-B; preservar ramas, tags, worktrees y stashes, sin limpieza. GHCR y EC2 ejecutados, aceptación PO 4/4 PASS; cierre documental pendiente. No inventar SHA del commit que contiene esta adenda.
Consultar `docs/31-governance/RELEASE_MANIFEST.md`, adenda postdeploy del 24/12/2026, como fuente única de identidades. Esta actualización no autoriza ejecución ni cambios runtime.
