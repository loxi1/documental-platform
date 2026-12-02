# Operación institucional post-MVP integral — 02/12/2026

Este documento conserva procedimientos **ya ejecutados**, no una orden de repetirlos. SQL0029 está aplicada. El despliegue y la aceptación PO de las cuatro áreas están acreditados. NORMAL/R1, máximo cuatro gates y ONE_INTEGRATED_RELEASE. El cierre institucional corresponde a MSE Actual/MSE 3.0; MSE 3.2 ejecuta, y PO autoriza ventanas y riesgos. La recepción nueva del Bibliotecario sigue pendiente.

## Fuentes e identidades

SOURCE funcional `79ee156a1ceaac102c9a5f32a4160aaf317f8f84`; cierre G3 `153918d1fff308ca36553e4a2321afa9bd57b904`. Enterprise constructor `d0438e4b98a8903bac7021b78c8fcb0ee79fd5fb`. Los commits documentales posteriores no cambian el constructor ni las imágenes.

Expediente primario: `/home/loxi1/bbti-evidence/post-mvp-schema-cleanup-r1/g4/2026-12-01/`, especialmente `execution-continuation-r1/REPORT.md`. Conciliación documental: `g4/2026-12-02/documentary-closure-r1/`. En el material institucional `Material_de_apoyo/2026-12-02_POST_MVP_INTEGRAL_G4/` están las copias documentales completas de los cuatro scripts, con sus hashes y dependencias. No tienen autorización automática de ejecución ni sustituyen los originales.

## A. GHCR: run, attempt, job y autenticación

Run `46743743160`: attempt 1, job `142987633466`; attempt 2, job `143007690881`. Ambos terminaron success con el mismo constructor. Se desplegó el attempt 2. La caché inicialmente acreditada correspondía a los manifests amd64 del attempt 1. Un tag basado en SHA puede cambiar al repetir el workflow: no prueba identidad inmutable. La matriz completa está en `GHCR_IDENTITY_RECONCILIATION.md` del apoyo y en `GHCR_ATTEMPTS_AND_RUNTIME.json` del expediente.

Procedimiento de identificación: consultar la API del run, cada attempt y sus jobs; leer los logs del job y separar por step y timestamp las exportaciones BuildKit. Distinguir OCI index, descriptor manifest de `platform.os=linux` / `architecture=amd64` y su `config.digest`. Excluir attestations `unknown/unknown` del ejecutable. Conservar los digests, no asumir que son equivalentes. En este host, el campo Docker `Image` observado coincide con el índice OCI, no con el config digest: es una observación específica, no una regla universal. `Config.Image`, `RepoDigests` y `release.images.yml` coinciden para los cuatro servicios desplegados.

Workflow rector: `.github/workflows/build-images.yml`, ejecución institucional manual `components=all`, `IMAGE_TAG=github.sha`. No se creó otra publicación durante este cierre. Cuando faltaron las identidades attempt 2 en EC2, PO autorizó cuatro pulls exactos, antes de pausar. Forma ejecutada para cada referencia aprobada:

```bash
docker pull --platform linux/amd64 REFERENCIA_OCI_INMUTABLE
docker image inspect REFERENCIA_OCI_INMUTABLE
```

Los valores concretos constan en el manifest de esta release y la matriz, no deben sustituirse por `latest` ni por otro attempt. La ausencia de imágenes es un bloqueo antes de mutar el esquema; requiere resolver el alcance autorizado, no reconstruir imágenes.

Acceso ejecutado por Codex: SSH `ubuntu@34.235.203.61`, clave institucional existente `~/Documentos/accesos-ssh/ec2-documental-prod.pem`, `BatchMode=yes` y `StrictHostKeyChecking=yes`. Docker mantiene su contexto existente; Compose se ejecutó con `sudo -n docker compose`. Un fetch HTTPS inicial falló 128 por falta de autenticación de sesión. Se reutilizó en memoria la autenticación GHCR ya existente de ubuntu (`.docker/config.json`), mediante `GIT_CONFIG_COUNT` y `http.extraheader` efímeros para GitHub, con helper vacío solo en ese proceso y `GIT_TERMINAL_PROMPT=0`. No se modificaron URL, helper ni credenciales persistentes. Ante PAT expirado/403: detener el acceso dependiente y solicitar restitución por la autoridad; no imprimir tokens, ampliar scopes ni buscar otras cuentas. No registrar cabeceras ni URLs temporales de descarga de logs.

## B. EC2, Compose y configuración efectiva

Checkout `/home/ubuntu/apps/documental-platform-bbti-prod`; proyecto `docker`; directorio de proyecto `deployment/docker`; env explícito `deployment/env/.env.production`. Fast-forward autorizado desde `5a6f063c52bd305a85fdde0a97b56a2be229a31c` al constructor. Release integrada `/home/ubuntu/releases/documental-platform-bbti/integrated-46743743160-d0438e4b-r1`.

Orden efectivo de los cinco archivos:

1. `deployment/docker/docker-compose.production.yml` del checkout.
2. `release.images.yml` de la release nueva, solo cuatro imágenes.
3. `/etc/documental-platform/ms-documentos.apisperu.override.yml`.
4. `/home/ubuntu/releases/documental-platform-bbti/integrated-46063953642-3ebdbe26-r1/nas.production.override.yml`.
5. `delete.disabled.override.yml` de esa misma release anterior.

El nombre del último archivo no representa su política efectiva. No borrar la release anterior: sus overrides se reutilizan sin cambios. `rollback.images.yml` conserva referencias anteriores, pero no concede permiso para bajar imágenes después de un cambio de esquema.

Comparar hashes de env y overrides, y el modelo `docker compose ... config --format json` **en memoria**. Solo se admitió el cambio de imágenes. Compose serializa `$` como `$$`: se contrastó `config --environment` con el valor activo antes de corregir el comparador; no se cambió contraseña ni se creó otro override. El hash del conjunto de variables de configuración se conservó por servicio. No imprimir `Config.Env` ni el JSON completo con secretos.

La construcción exacta de argumentos está en `ec2-transition.py.md`, copia del script ejecutado. Usa `--project-name docker --project-directory ... --env-file ...` y los cinco `-f` anteriores. Operaciones efectivamente ejecutadas:

```bash
# Con esos argumentos comunes y una ventana PO activa:
docker compose ... stop --timeout 30 api-gateway ms-auth ms-documentos web-admin
docker compose ... up --detach --no-deps --no-build --pull never --force-recreate api-gateway ms-auth ms-documentos web-admin
```

Los puntos suspensivos no son comandos literales: remiten al constructor `cmd(files)` íntegro del apoyo. No `down`; no recrear NATS, Traefik ni infraestructura. Capturar Id, Config.Image, Image, StartedAt y restartcount antes/después. En sincronización docs-only: fast-forward, hashes y comparación de esos mismos contenedores, sin pull/up/restart.

## C. R2 productivo READ_ONLY

PO ejecutó el original `backup-storage-continuity-r1/R2_READ_ONLY_EC2.sh`; su copia documental completa está en `R2_READ_ONLY_EC2.sh.md`. Usa `docker exec -i -w /app/apps/ms-documentos dp_ms_documentos node -`, ConfigService y la clase compilada `dist/documentos/carga-segura/carga-segura.storage.js`, método `R2CargaSeguraStorage.getArchivadoClient()`.

La factoría vigente resuelve endpoint R2_ENDPOINT/R2_ENDPOINT_URL/CLOUDFLARE_R2_ENDPOINT o account, credenciales R2_* o AWS_*, región R2_REGION/auto y pathstyle. No introducir otro cliente. Antes de solicitar, valida producción, HTTPS, cuenta y bucket `data-prod`. Ejecuta ListObjectsV2 con prefijo `documentos/`, MaxKeys1 y HeadObject del único objeto. Salida: HTTP, tamaño y hash de clave, sin nombre, contenido, credenciales o URL firmada. Sin GET de cuerpo, PUT, COPY ni DELETE. LIST200/HEAD200 es evidencia PO recibida, no un control general repetido por Codex.

Lectura focal autorizada del 02/12: archivos 508–513, NAS verificado, DELETE204 auditado y ausencia del mismo intento, HEAD404 actual con la factoría institucional. Los detalles están en `PROD_ARCHIVE_FOCAL_EVIDENCE.md`. Un 404 aislado no acredita autoría DELETE. La respuesta R2 intermedia del versionado 510 no sustituye su estado final NAS.

## D. NAS, VPN, APISPERU y política

DEV: host192.168.0.198, raíz `_DEV_DOCUMENTAL_PLATFORM`, destino SYNOLOGY_DEV. PROD: OpenVPN existente, host10.77.26.2, shareGESTION-DOCUMENTARIA, raíz PLATAFORMA_DOCUMENTAL, destino SYNOLOGY_PROD. Ruta física `/volume1/GESTION-DOCUMENTARIA/PLATAFORMA_DOCUMENTAL`. No trasladar exclusiones ni IDs DEV a PROD.

El runtime definitivo incorpora smbclient4.23.8. Archivo de autenticación montado RO en `/run/secrets/nas-smb.auth`, desde host protegido root:root0600. El proceso y el propietario del archivo deben ser compatibles; no cambiar el original ni usar administrador DSM como servicio. Conservar la comprobación ancestral de TCP445 desde runtime y el listado READ_ONLY de raíz autorizada. Patrón del transporte existente: `smbclient //HOST/SHARE -A AUTHFILE -m SMB3 -c 'cd ROOT; ls'`. Valores, dependencias y límites están en el apoyo anterior y scripts; no escribir testigos físicos ni tocar ACL por documentar.

APISPERU mantiene el override citado: comprobar presencia y huella/configuración sin token, no consumos reales. En este cierre no se repitieron pruebas SMB/VPN/APISPERU cerradas.

Política permanente NUEVOS: decisión `PO-NAS-PROD-NUEVOS-PERMANENTE-20261125-R1`, `permanente:true` explícito, corte DELETE2026-11-25T20:00:00Z, pares BBTEC:1 y BBTI:2. Revocable por flag. Cutoff NAS2026-11-24T22:48:35.970Z independiente. DELETE CSV tiene autorización y flag propios. Preservar identidad física, reserva durable, lease/CAS, exclusión, lectura NAS independiente, SHA/tamaño, If-Match, maxAttempts1 e intención/respuesta/HEAD del mismo intento. No adoptar históricos ni ampliar políticas. La aceptación excepcional HyperBackup/riesgo de mismo volumen mantiene su alcance; no equivale a un backup nuevo de cada documento.

## E. Respaldo PostgreSQL18 y permisos

El cliente Ubuntu16.15 no admite dump del servidor18.3. Se reutilizó PG18.6 del contenedor existente `a7df1f0cf78dc24f80ad3b8219f9a59e8b362a603ce4cc2046588b7265503dd2`, imagen `sha256:4ef4dbc939d61acea57712655ddb4b4ab27419c913f94cca0cd57cb3ea3c2280`, binarios `/usr/bin/pg_dump` y pg_restore. Solo fue cliente hacia RDS; no accedió a la base DEV. El contenedor G2 `2bd0a073…` estaba detenido y su red interna no se tocó. No instalar ni crear infraestructura por rutina.

Script ejecutado sin cambios desde Enterprise local, nunca SOURCE o EC2:

```bash
node /home/loxi1/bbti-evidence/post-mvp-schema-cleanup-r1/g4/2026-12-01/backup-storage-continuity-r1/PROD_BACKUP_PG18.cjs create --r2-readonly-pass
```

La copia íntegra `PROD_BACKUP_PG18.cjs.md` documenta sus dependencias. El flag confirma R2 ya cerrado, no concede permisos. El parser lee solo `deployment/env/.env.production`; valida destino RDS/5432/gestion_documental/document_platform, TLS/18.x, ledger y hashes. Contraseña únicamente por STDIN al shell efímero que exporta PGPASSWORD al cliente; no argv, history, archivo ni informe. Destino libpq explícito y PGOPTIONS read-only, sin fallback DEV.

Dump custom completo, largeobjects, owners/ACL/definiciones/datos, sin --no-owner/--no-acl. Privacidad0700/0600. Los estados de secuencia siguen la semántica normal de pg_dump; no se reajustan ni se atribuyen al mismo instante MVCC si hay concurrencia. Fallo conserva `.partial` y stderr; solo éxito pasa a `.dump`. Verificación integrada: tamaño/SHA256, pg_restore --list, lectura completa `pg_restore --exit-on-error --file=/dev/null` desde STDIN sin --dbname, TABLE DATA y SEQUENCE SET. No restaura ninguna DB.

Backup acreditado:1238461bytes, SHA256 `982c8dc7ca7ef526737b5815ac8a198487bb970ac53bfbb0fa478f941157ebf5`, 49tablas/49TABLEDATA/35secuencias. Dump privado `.../backups/rds-pre0029-20261201T222604Z/gestion_documental_pre0029.dump`: **excluido de los paquetes**. Lectura íntegra no prueba restauración PROD. pg_dump no guarda passwords/roles globales del cluster; un destino de restore necesita los roles aprobados.

Dos intentos previos de0bytes fallaron en LOCK ACCESS SHARE por SELECT ausente en documentos.tmp_expedientes, ownerpostgres. La consulta READ_ONLY confirmó ACL sin permiso y el dump pre0027 conservaba el GRANT histórico. PO ejecutó expresamente `GRANT SELECT ON TABLE documentos.tmp_expedientes TO document_platform;`. Codex no concedió permisos, no excluyó la tabla ni alteró el script para forzar PASS. Después terminó el respaldo. No convertir este GRANT excepcional en paso obligatorio ni ampliar/revocar permisos automáticamente.

## F. Preflight estructural y SQL0029

Inspección: BEGIN REPEATABLE READ READ ONLY; SET LOCAL search_path=pg_catalog,public; SET LOCAL row_security=off; SELECT que acredita contexto, identidad y TLS; ROLLBACK final. El primer instrumento omitió el contexto de deparse: los defaults de cierres_contables.id y documentos_origenes.id aparecían sin `documentos.`. Misma snapshot y row_securityoff: cuatro diferencias→cero→las mismas cuatro al restaurar SOLO search_path. No cambiar defaults ni relajar EXCEPT. HOLD y error ANY42883 se conservaron; el cast oid[] corrigió únicamente el instrumento, no SQL0029.

SQL0029 está aplicada, hash `be0134dedae1d07e88a31484f29c6001eeb351d271ef033383da105e05408bc5`. Ledger16→17, históricos16 idénticos; nueve candidatas vacías retiradas,29 documentales protegidas. La tabla adicional PROD es tmp_expedientes:661filas, OID/owner/ACL y fingerprint conservados. Total49→40, documentos39→30, core7/auth3. No forzar48/39 del G2. Se comparó estructura de29; **no** datos de todas sus filas. No ejecutar de nuevo SQL0029 ni cambiar su manifest.

## G. Ventana, preparación del runner y restablecimiento

Preparar release completa antes de parar: Git FF exacto, run/attempt/digests locales y backup, modelo y overrides. PO confirmó suspensión de usuarios y ventana. Se detuvo ordinariamente OCR systemd y Compose stop --timeout30 de cuatro apps, sin down ni purga de colas/trabajos. NATS, Traefik y RDS intactos. Pausa completa22:48:17UTC; consulta focal pg_stat_activity: cero otros client backends. El control operativo de ventana más locks de SQL0029 protege la transición; una lectura aislada no bloquea futuras conexiones administrativas.

`packages/database/package.json`: build=`tsc`; verify/status/migrate encadenan `pnpm build && node dist/migrations/cli.js ...`. tsconfig NodeNext/ES2022, rootDirsrc y outDirdist. MSE acreditó preparación verify/status antes deG4.3; dist local tenía mtime01/12 16:42PET. Codex reutilizó ese compilado; no lo recompiló en la ventana ni inventa un log autónomo de compilación no custodiado. En preparación futura se usan los scripts versionados y configuración autorizada: el comando aislado no basta.

Invocación real desde Enterprise:

```bash
node packages/database/dist/migrations/cli.js migrate --target 0029
```

El wrapper `migration-execute.cjs` cargó DATABASE_URL con parseEnv, verificó HEAD/hash/target/TLS/backup/pausa y llamó mediante spawnSync al CLI existente con env protegido. Copia documental completa en apoyo. No SQL DDL manual. El runner valida SQL+manifest, adquiere advisory lock, ejecuta BEGIN, SQL e INSERT ledger y COMMIT o ROLLBACK. La migración exige READ COMMITTED y sus locks5s/statement60s, no el contexto READ_ONLY de inspección. Exit0, aplicada solo0029;16omitidas. El lector auxiliar emitió WARNING25P01 por ROLLBACK redundante después de cerrar su transacción; no fue fallo de migración ni hubo reintento.

Restablecimiento: cuatro imágenes exactas, READY Auth/Documentos/Gateway y Weblogin200; running, linux/amd64, restart0. OCR se inició si antes estaba activo. Estado técnico restablecido22:49:19UTC y HTTP públicos API/Web200. PO aceptó después los cuatro módulos. Health no sustituye aceptación visual.

## H. Recuperación y alcance real

Antes de COMMIT, rollback del runner revierte DDL y ledger; G2 probó fallo posterior a DROP y rollback íntegro. Después no existe rollback desde otra sesión ni permiso implícito para bajar imágenes. Recuperación focal exige orden compensatoria, definiciones/auxiliares aprobados, roles/ACL, ledger y preservación del trabajo posterior. No editar0029 aplicada, quitar ledger ni `pg_restore --clean` destructivo sin autorización. G2 restore acreditó48tablas, datos, owners/ACL, secuencias y ledger, sin comparar OID entre DB. No se ejecutó restauración productiva nueva ni se presume RPO.

Mantener observaciones: RENDICION sin beneficiario elegible (23/24 conceptos físicos, no24PASS); límites físicos por alias bancario y NULL legítimo; históricos de almacenamiento y caducidad TEMP diferidos. No reabrirlos para cerrar documentos. R3 única, diez manuales;08 histórico idéntico, apoyo separado, delta contra base instalada30/11 y recibo Bibliotecario requerido.
