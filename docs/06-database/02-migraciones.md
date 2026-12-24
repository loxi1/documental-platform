# Estrategia de Migraciones

## Principios

- SQL versionado.
- Sin ORM Sync en producción.
- Orden: Schemas → Tablas → Índices → Constraints → Datos Maestros → Vistas → Funciones → Seeds.
- Registro en `core.schema_migrations(version, descripcion, checksum, ejecutado_en, ejecutado_por)`.
- Validar siempre en LAB/Staging antes de Producción.
- Una migración productiva requiere autorización propia de `DB_WRITE`.
- El deploy de aplicación no autoriza por sí mismo una migración.

## Unidad administrada de migración

Toda migración administrada está formada por:

1. el archivo SQL versionado en `infra/postgres/migrations/`;
2. su checksum SHA-256 exacto registrado en `infra/postgres/migrations/manifest.sha256`.

Por tanto:

`MIGRATION_UNIT = SQL + MANIFEST_SHA256_ENTRY`

Agregar únicamente el archivo `.sql` no completa una migración administrada.

El SHA-256 se calcula sobre los bytes exactos del SQL definitivo. Si cambia el archivo, cambia su identidad y debe volver a validarse.

## Validación antes de integración

Desde la raíz del repositorio deben acreditarse como mínimo:

    (
      cd infra/postgres/migrations &&
      sha256sum -c manifest.sha256
    )
    pnpm --dir packages/database db:migrate:verify

Además:

1. validar la migración en LAB/Staging;
2. ejecutar las pruebas del runner correspondientes;
3. comprobar idempotencia cuando el diseño la requiera;
4. no modificar una migración ya aplicada en producción.

El runner administrado es la autoridad de ejecución. No se sustituye por ejecución SQL manual cuando el runner puede ejecutar la migración.

## Ruta de publicación

La identidad de una migración sigue la ruta controlada:

`development branch → SOURCE main → Enterprise main → checkout productivo EC2 → RDS PROD`

> HISTORICO / SUPERADO_COMO_METODO_ORDINARIO para la ejecución RDS: la promoción de código puede sincronizar EC2, pero la migración se ejecuta exclusivamente desde Enterprise local. El detalle histórico de verificación en EC2 no es una instrucción vigente de escritura. Ver complemento rector del 02/12/2026 al final.

Antes de integrar a SOURCE:

1. cerrar el SQL;
2. registrar su SHA-256 en `manifest.sha256`;
3. validar `sha256sum -c`;
4. validar `db:migrate:verify`;
5. validar LAB/Staging;
6. ejecutar tests requeridos.

Después:

1. integrar, validar y publicar SOURCE main;
2. materializar únicamente el cambio autorizado en Enterprise;
3. verificar en Enterprise la misma identidad del SQL y del manifest;
4. realizar commit/push propio de Enterprise main;
5. actualizar el checkout productivo exclusivamente desde Enterprise main;
6. volver a acreditar en EC2 commit, SQL y checksum antes de cualquier escritura en RDS.

No se ejecuta una migración productiva desde SOURCE, un development branch, un worktree, un index ni desde un SQL que no haya atravesado Enterprise.

## Gate productivo

Antes de `DB_WRITE` deben acreditarse:

1. checkout productivo = `EXPECTED_ENTERPRISE_COMMIT`;
2. SQL productivo = SQL autorizado;
3. entrada de `manifest.sha256` = checksum autorizado;
4. `db:migrate:verify = PASS`;
5. `db:migrate:status = PASS`;
6. migración objetivo = `pending`;
7. ausencia de drift o estado bloqueante;
8. autorización explícita de `DB_WRITE`.

Sólo entonces se ejecuta la migración objetivo mediante el runner administrado:

    migrate --target NNNN

Después de la ejecución deben acreditarse:

- retorno exitoso del runner;
- `db:migrate:status` posterior;
- versión objetivo = `applied`;
- registro correspondiente en `core.schema_migrations`;
- ausencia de drift o estados bloqueantes;
- postcondiciones funcionales o de permisos aplicables.

`MIGRATION_EXECUTED != MIGRATION_CLOSED`

La migración sólo puede cerrarse después del witness posterior.

## Separación respecto del deploy

`APPLICATION_RELEASE != DB_MIGRATION_AUTHORIZATION`

Una release puede contener simultáneamente cambios de aplicación y un `migration set`, pero conservan gates independientes.

Docker/GHCR no ejecuta ni revierte automáticamente migraciones de RDS.

`APPLICATION_ROLLBACK != DB_ROLLBACK != RDS_RESTORE`

El orden entre migración y actualización de aplicación debe definirse para cada release según su compatibilidad. No debe inferirse automáticamente.

## Fronteras

- PostgreSQL productivo vive en AWS RDS.
- El baseline sirve para reconstrucción limpia y no sustituye migraciones incrementales sobre una base productiva existente.
- Seeds no equivalen a migraciones estructurales.
- GIS permanece fuera del alcance salvo autorización explícita.
- OCR productivo mantiene una frontera operativa separada.

## Referencias

- `../18-runbooks/deploy-produccion.md`
- `../29-operations-manual/06-actualizar-version.md`
- `../31-governance/07-release-process.md`

### Regla de compatibilidad y orden por release

La publicación del SQL y de su entrada SHA-256 en el manifest, la ejecución de la migración y la actualización de la aplicación son actos distintos.

Antes de ejecutar una migración en producción, el SQL y el manifest autorizados deben haber atravesado la ruta de publicación indicada en este documento y su identidad debe estar acreditada en el checkout productivo. Esta publicación no ejecuta ni autoriza por sí sola la migración.

El orden entre la ejecución autorizada de la migración y la actualización de la aplicación debe definirse para cada release según la compatibilidad de esquema, las dependencias funcionales, el estado del ledger y las autorizaciones correspondientes. No existe una secuencia universal «migración → aplicación» o «aplicación → migración».

La ejecución productiva de migraciones mantiene su autorización independiente de DB_WRITE y sus verificaciones previas y posteriores.

Si el release no contiene migración:

`DB_MIGRATION=NOT_APPLICABLE`

No se ejecutan migraciones pendientes por efecto automático del deploy.


---

## 2026-11-25 — Cierre institucional documental NAS R1

Repository=SOURCE. Esta adenda prevalece únicamente sobre estados históricos incompatibles de NAS; no reescribe antecedentes ni autoriza acciones por su lectura.

SOURCE conserva excluidos los scripts locales de recuperación no rastreados.

### Migraciones cerradas y regla vigente de ejecución

0025 auth_version aplicada y preservada. 0026 `infra/postgres/migrations/0026_archivados_documentales.sql`, SHA256 `609bb06532b8bcc745a0caff695bd60e20eb98079e33436b542c9aae0343aae6`, aplicada DEV/PROD. RDS 24/11: ejecución ENTERPRISE_LOCAL, ledger 0→1, tabla documentos.archivados_documentales, owner document_platform, cuatro índices y dos triggers acreditados; CREATE temporal revocado. `RDS_MIGRATION_0026=CLOSED_PASS`, esquema PASS y seguridad restaurada PASS (evidencia heredada, no SQL nuevo).
Precedencia sobre recetas históricas que mandan ejecutar desde EC2: runner institucional `@documental/database`, DEV exclusivamente desde SOURCE local y PROD exclusivamente desde Enterprise local, con autorización DB_WRITE específica, checksum, transacción, advisory lock y ledger. EC2 no es origen de ejecución de migraciones. No repetir 0025/0026 ni editar SQL aplicado/manifest.sha256/ledger. GIS/gis_db excluidos. La publicación documental no ejecuta migraciones.


## 02/12/2026 — SQL0029 aplicada y operación PG18

0029 fue aplicada desde Enterprise local por el runner institucional, hash `be0134dedae1d07e88a31484f29c6001eeb351d271ef033383da105e05408bc5`. Ledger17;16checksums anteriores idénticos; nueve vacías retiradas,29 protegidas estructuralmente y tmp_expedientes661filas conservada. PROD49→40, documentos39→30; core7/auth3. No forzar los conteos G2 ni modificar/repetir0029.

El [runbook rector](../18-runbooks/post-mvp-integral-g4-operacion-2026-12-02.md) documenta cliente18.6, parser seguro, compilación/dist, dump/TOC/lectura completa, SELECT excepcional restituido porPO, RRREADONLY/deparse frente a READCOMMITTED mutante, locks/ledger y recuperación. No GRANT automático ni excluir una tabla para forzar backupPASS. Un respaldo legible no acredita restauración productiva.


## Complemento rector — futuras migraciones — 02/12/2026

Prevalece sobre recetas históricas que ubican la escritura RDS en EC2 o exigen otro LAB por tarea. DEV desde SOURCE principal y PROD desde Enterprise local, nunca EC2; cada requerimiento se desarrolla en rama dentro del SOURCE único. Las pruebas aisladas SQL0029 fueron excepcionales y autorizadas; no son un harness de uso productivo ni requisito ordinario universal.

Mantener SQL/checksums históricos y ledger inmutables. Versionar nuevas migraciones, seeds y aprovisionamiento; no repetir seeds iniciales sobre bases operativas. El manifest actual contiene entradas relativas al directorio de migraciones: verificar allí mediante `(cd infra/postgres/migrations && sha256sum -c manifest.sha256)`. Acreditar destino y comportamiento del runner antes de verify/status/write. Evaluar compatibilidad esquema/runtime en ambas direcciones y decidir orden migración/deploy por release; las fronteras DB_WRITE y despliegue son autorizaciones de alcance dentro del gate, no nuevos gates.

La migración SQL0029 permanece aplicada y congelada; no se reejecuta. Ventana, GRANT excepcional y herramientas G2 no se convierten en política permanente. Rollback de imágenes, rollback transaccional y recuperación posterior a COMMIT son distintos. Detalle y comandos: [procedimiento rector](../18-runbooks/source-centralizado-procedimiento-2026-12-02.md#5-futuras-migraciones-y-aprovisionamiento).


## Adenda propuesta — 14/12/2026 — OC/OS–Guía N:M post-deploy

Esta adenda, preparada para revisión MSE3.4, complementa los estados históricos sin borrarlos. Tras aprobar e incorporar el delta, su estado fechado prevalece para este requerimiento. No autoriza ejecución, reparación, publicación ni cierre funcional por su lectura.

SQL0030–0036 fueron ejecutadas mediante runner institucional desde Enterprise local el11/12, target0036, exit0; postcheck ledger24 y siete checksums coincidentes. El anterior estado PREPARED_NOT_EXECUTED es evidenciaG3 histórica. No reaplicar ni editar SQL/manifest ya aplicados. Nombres, SHA completos, backup y recibos están en el [manifiesto](../31-governance/RELEASE_MANIFEST.md).

BackupPG18 pre0030 con lectura completa y catálogo146/146PASS no acredita restorePROD ni cubre escrituras posteriores. La recuperación correctiva requiere autorización y evidencia actual; no usar el runner ni modificar ledger por una consolidación documental. Conserva máximocuatro gates, sin nuevosLAB ni migraciones por defecto.


## Adenda rectora postdeploy — 24/12/2026 — E38-E

SQL0037 PROD previamente aplicado mediante runner institucional Enterprise local, ledger25/25 reportado. SHA256 51a54274d5a7f5327e9108de22038fc5089f552d1d72dcf8ab5aef93e486885b. Árbol SQL sin cambios para release 51505608838; no reaplicar ni modificar ledger.
Consultar `docs/31-governance/RELEASE_MANIFEST.md`, adenda postdeploy del 24/12/2026, como fuente única de identidades. Esta actualización no autoriza ejecución ni cambios runtime.
