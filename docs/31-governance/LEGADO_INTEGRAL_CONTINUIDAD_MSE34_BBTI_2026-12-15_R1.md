# Legado integral de continuidad MSE3.4 — BBTI — 15/12/2026

ACTION=BBTI_MSE34_INTEGRATED_DOCUMENTARY_CLOSURE_R1
RESULT=DOCUMENTARY_CLOSURE_PASS_WITH_OBSERVATIONS
RELEASE_MODEL=ONE_INTEGRATED_RELEASE
G4_FUNCTIONAL_ACCEPTANCE=PENDING_INSTITUTIONAL_CONSOLIDATION
PROMOTION_AUTHORIZED=NO

## 1. Precedencia, autoridades e identidad

Este documento consolida el incremento correctivo C01–C06, sus continuaciones F01–F05, B01–B04/R5/R6 y CF01–CF05. No reemplaza recibos históricos ni convierte sus estados preparatorios en estados actuales. El mandato documental del15/12 y las respuestas PO de esta actuación son las fuentes institucionales posteriores. MSE3.4 coordina, PO decide reglas/aceptación, MSE Actual gobierna la promoción; Codex conserva las evidencias técnicas y sus límites. NORMAL R1 máximo cuatro gates; no nuevos gates.

SOURCE efectivo: `/home/loxi1/projects/apps/documental-platform`, rama `fix/nm-integrated-corrective-r1`, HEAD `9870287edb244fc30e699c0cbb70c84a43c2495b`. Main local `91e57812a0e027b9ccd68a9fdf3637188cdd953b`. El correctivo base está en HEAD; el delta posterior sigue sin commit. Enterprise local, sólo referencia: `/home/loxi1/projects/apps/documental-platform-bbti-prod`, HEAD `ec682734e900a6de17d7f3ab0abfba9fdd8e55c0`. No se consultó remoto ni EC2 en esta actuación. No equiparar un candidato local validado con una release publicada/desplegada.

Antecedentes: SOURCE funcional `f8cfc005a979531cb7565d0b47073641e7fd8268`; constructor Enterprise `a018358331b2af6dbaf384793ed762320ccf2e86`; GHCR48882338102. La release `integrated-48882338102-a0183583-r1` y el estado G4 técnico PASS proceden de continuidad institucional, no de una inspección runtime actual. El correctivo actual aún no tiene constructor, digests ni despliegue propios. No inventarlos.

## 2. Arquitectura y contratos no negociables

Web Admin presenta; Gateway valida y transporta REST/RPC; MS Documentos aplica dominio, autorización contextual y storage; Auth conserva identidad y contexto separados. PostgreSQL es autoridad durable. Reutilizar carga_operaciones/P3, reclamaciones, reservas, CAS, propiedad física permanente/P4, planificación/distribuciones P5 y ejecutor NAS existente; no un segundo archivador.

- OC/OS conserva identidad documental permanente. Factura–Guía admite N:M. Una Guía tiene un maestro y varias distribuciones justificadas, sin elegir una Factura arbitraria para resolver el maestro.
- Guía–NI es explícita, individual y de exclusividad activa. `grupoGuiaId` equivale al `guiaDocumentoId` canónico. La NI no admite versiones.
- La vinculación NI–Guía se establece al adjuntar, se conserva al recuperar y Guardar confirma sin reasignar. Mostrar serie/número, proveedor y RUC es sólo lectura; sin selector ni nuevo endpoint/payload.
- Maestro OC/OS: `documentos/OC_OS/EMPRESA/...`; recepción Guía/NI: `documentos/RECEPCIONES/EMPRESA/...`, periodo contable NULL. Distribución contable: `documentos/AAAA/MM/EMPRESA/...`, según emisión de la Factura confirmada. Los literales definitivos siguen en SQL/resolutores institucionales, no se inventan aquí.
- SIN_FACTURA es independiente del periodo contable. No habilitar pago sin Factura registrada. OP permanece independiente. Conservar snapshots, estados financieros y maestros sin duplicarlos.
- Materialización definitiva y reserva preceden al commit documental final cuando corresponde. Postcommit publica por identidad exacta, verifica lectura independiente, tamaño/SHA y auditoría. NAS disponible no exige trabajo COMPLETADO. DELETE requiere autorización de clase, evidencia del mismo intento y comprobación posterior; nunca se infiere de igualdad de hash.
- Propietario permanente, UUID, contexto y clasificación no se liberan, fusionan, adoptan ni reasignan para recuperar. Recuperar no equivale a subir/OCR/crear de nuevo. Un efecto externo incierto debe conciliarse, no repetirse ciegamente.

## 3. C01–C06: ingeniería base acreditada

| Bloque | Resolución y evidencia | Límite |
|---|---|---|
| C01 | SQL0037 fija anclas/rowlock lógico antes del no-op; sin mutación de revisión/evidencia. Cambio real exige exclusión física, relectura y CAS. PostgreSQL real:55P03 y40001, propietario permanente y no-op durante GuíaPROCESANDO | No es una optimización integral de latencia |
| C02 | Dispatch por identidad persistida, separación legacy/nativo; admite sólo custodia maestra nativa preparada y compatible. Bloquea reserva histórica indebida y doble propietario | No repara reservas productivas ya enfrentadas |
| C03 | Recuperación nativa conserva archivo/documento/operación/P3/revisión/reclamación/contexto. NI usa su Guía reservada y revalida vínculo después de I/O antes de commit | No habilita una NI huérfana inventada ni reasignación |
| C04 | Utilidad nm-observabilidad y recuperación Almacén sanitizan requestId/SQLSTATE/código/origen/recuperabilidad | No publicar SQL, argumentos, credenciales ni contenido |
| C05 | Dictamen de propiedad existente y fixture dual conservan ambas historias, rechazan dueño ajeno antes de I/O | Reparación22/24 requiere decisión y actuación independiente |
| C06 | 163/163 Jest en13 suites finales disjuntas;66TEMP forman parte del subtotal. Typecheck/build aislado con exit0. SQL real y fixture físico DEV distinguidos | No sumar campañas solapadas ni extrapolar a PROD |

Expediente base: `/home/loxi1/bbti-evidence/mse34/nm-integrated-corrective-implementation-r1-20261214T153053Z/`. Fuentes: `MANDATE.md`, `RETURN_RECEIPT.md`, `IMPLEMENTATION_REPORT.md`, `REAL_CONCURRENCY_OWNERSHIP.json`, `LEGACY_REAL_ROLLBACK_RETRY.json`, `TYPECHECK_FINAL.json`, `BUILD_ISOLATED.json`, `PHYSICAL_DEV_STATE.json`. Historial fallido preservado; no ejecutar de nuevo los scripts de fixtures por leer este legado.

Fixture físico autorizado: Guía875/archivo822 y NI876/archivo823, contexto sintético grupo322, sin documentos operativos reutilizados. Motor institucional real:4PUT R2,4PUT NAS,4rename,0DELETE; reintentos sin nuevas escrituras, maestros con periodoNULL y distribuciones2026/04, lectura independiente/hash/tamaño y visor interno. No equivale a aceptación Web/PO ni a prueba productiva. R2 y NAS conservados, sin limpieza. El fixture legacy872/821 acreditó rollback, reserva durable y reintento con una copia simulada; no confundirlo con efecto físico.

## 4. SQL y privilegios

0037 aplicada exclusivamente DEV mediante runner institucional desde SOURCE; destino `172.29.0.2:5432/gestion_documental_g2_prodclone_20261028`, instalador `platform_app`. SHA256 `51a54274d5a7f5327e9108de22038fc5089f552d1d72dcf8ab5aef93e486885b`. `DEV_AFTER_0037.json`: ledger checksum coincidente; función OID19793, propietario OID10, ACL `{platform_app=X/platform_app,bbti_lab3005_app=X/platform_app}`, `search_path=pg_catalog, bbti_nm, pg_temp`; comparación previa/posterior `ownerAclPreserved=true`. `MIGRATION_0037.log` acredita aplicación sólo0037 y omisión de anteriores. No se vuelve a conectar a DB para documentarlo.

SQL0030–0036 permanece congelado. SQL0037 no se reaplica a DEV ni se presume aplicada a PROD. Migraciones PROD anteriores0030–0036 constan acreditadas en el expediente G4 anterior, no son pendientes nuevas. La aplicación productiva0037 necesita aprobación expresa, validación de identidad/checksums/estado previo y backup vigente; sin autorización en esta acción.

Runner: `packages/database/src/migrations/cli.ts`, compilado `packages/database/dist/migrations/cli.js`. Gramática real: `verify`, `status`, `migrate [--target NNNN]`. Preparación de una futura0037: desde Enterprise local, no EC2, con configuración institucional protegida y parser seguro; tras autorización el argumento nominal es `node packages/database/dist/migrations/cli.js migrate --target 0037`. No ejecutar aislado de sus precondiciones ni inventar variables/credenciales. Preservar transacción, advisory lock y ledger del runner. Ver `docs/18-runbooks/source-centralizado-procedimiento-2026-12-02.md` y manual05 para el procedimiento institucional base.

## 5. Factura V2 y preflight integrado

F01: una Factura no se convierte en maestro de recepción. Su custodia original contable N:M confirmada acredita el contrato de la versión. Se comprueban grupo/principal/empresa/cliente/workspace/actor/expediente/periodo/ruta/versión antes de reservar o copiar. Las nuevas versiones ordinarias crean la reserva contable nativa correspondiente y planifican por identidad persistida.

F02: las reservas residuales187/194 permanecen CUSTODIA_CONTABLE/nm_contrato=false. Replay de identidad completa y dueño P4 exacto, no adopción por hash. P5DIRECTA admite sólo procedencia contable N:M original comprobada y fuente materializada/versionada con grupo/ruta/periodo/contexto exactos. SQL vigente no exige convertir la clase histórica. No hubo migración para reclasificarlas.

F03: Guía exige serie/número/emisión/RUC y NI número/emisión, tanto en alta como en recuperación mediante el mismo modal; se conservan ceros iniciales. No se acreditó pérdida del contenido del primer formulario668: la carencia identificada fue validación previa, no corrupción OCR demostrada. F04: Guía de NI reservada e inmutable, no selector de sustitución. F05: lectura DEV de15documentos/19archivos,34rutas NAS acreditadas (30lecturas nuevas y4evidencias previas), sin mutaciones; aceptación visual/económica anterior recibida, no repetida.

B01–B03: runtime detenido/DB ausente y restauración PO del contenedor existente quedan como antecedentes en recibosR4/R5. El respaldo `env.before-delete-disable` ya contenía flagsfalse y NO acredita el instante anterior al cambio: conservar FAIL documental, no convertirlo en prueba. HELD_CHECKS faltó porque el instrumento comparaba Date con ISOstring tras SQL exitoso; se normalizó la representación y se generó evidencia final válida. No fue motivo para modificar datos ni omitir controles. MatrizR5 conserva32controles, recibosNO_GO anteriores y revalidaciones explícitas.

B04: una candidata FACTURA ya dirigida a su propio documento confirmado puede carecer de OCR. La proyección identifica únicamente la procedencia de versión persistida y destino autorizado inequívoco, archivo subido/no actual, clave fiscal y metadata coherentes. El writer revalida bajo lock. No habilita cualquier archivo sin OCR ni cambia detección de duplicidad. Reusa Agregar versión con archivoId/documentoId/contexto existentes.85/85Jest/4suites y20/20Node Web, typechecks y builds aisladosBE/Web acreditados; no se suman a163 como campaña disjunta. RuntimeB04 y UI se acreditan en `continuation-r5-20261215T135902Z/`.

## 6. Recuperaciones828/835: estado definitivo acreditado y límites

Secuencia real PO835→828, desviación registrada y aceptada por continuidadR6. Codex no ejecutó POST ni repitió confirmaciones. No recuperar de nuevo, no crearV3 ni modificar reservas187/194.

| Archivo | Identidad y versiones | Reserva/propiedad/P5 | NAS verificado |
|---|---|---|---|
|828|doc878/grupo323;825V1 conservada,828V2 actual única|187 UUID b353e246-d669-8a60-a585-f0558914d753, clasefalse preservada;P4 íntegro;P5DIRECTA df543e9a-6679-48bd-a775-38340d449bb2|225061bytes;SHA c9a3c626a2592caeb9326d9fdbc815f6ebb7da2a1b8fc6acb0ea3a0ce762db5d|
|835|doc884/grupo324;834V1 conservada,835V2 actual única|194 UUID2e877bc3-981c-836b-a8d1-82270a4cf3f5, clasefalse preservada;P4 íntegro;P5DIRECTA aa973970-a89b-494a-af5f-80f38e9ea7a4|221024bytes;SHA9ebcd4f38af75965355ab0e8dc152a12c7f7de4117465c4f2f6467732e5e6a3f|

Rutas NAS: `documentos/2026/04/BBTEC/OC_003163_323__FACTURA_E001-2085_10804081351__V2.pdf` y `documentos/2026/04/BBTEC/OC_003171_324__FACTURA_FM48-14276_20511914125__V2.pdf`. Ambos originalesR2 técnicos/semánticos conservados y verificados por HEAD/GET; sin intención/respuesta DELETE. NASVERIFICADO con trabajoREINTENTABLE/ARCHIVADO_DELETE_DESHABILITADO es coherente con políticafalse. P5DIRECTA deriva disponibilidad de su fuente, no del nas_estado brutoPENDIENTE.

828 tiene aceptación PO previa explícita de dos versiones/V2visible/V1accesible/sin pendiente/GuíaNIintactas. En esta actuación PO respondió **«PASS»** a la consulta conjunta por aceptación835 (V2/V1/visor/descarga), favicon visual y nueva FacturaV2 preventiva. Se registra PASS_PO para esos tres puntos, sin inventar archivoId/requestId/fecha de ejecución del nuevo test preventivo. Su identificación y auditoría técnica específica permanecen NOT_ACCREDITED; ese PASS no se transforma en postcheck técnico nuevo ni se traslada aPROD.

Fuente: `.../continuation-r5-20261215T135902Z/recovery828-20261215T141652Z/RETURN_RECEIPT.md`, `FILE828_INVARIANTS.json`, `PO835_OBSERVED_INVARIANTS.json`, físicos, `PO828_FUNCTIONAL_ACCEPTANCE.md`; respuestaPO de cierre custodiada en el expediente actual.

## 7. CF01–CF05 y faviconR6

|ID|Contrato/resultado|Evidencia y límite|
|---|---|---|
|CF01|Gateway incorpora NM_CONFLICTO_RECUPERABLE; upstream409/NM válido→409 sanitizado;500 permanece500 aunque coincida código|carga-segura.contract.ts/mapper.ts y nueva nm-conflict.spec.ts con5casos. Archivo y contrato presentes; log de suiteGateway posterior no localizado, resultado de campaña no inventado|
|CF02|NM_ADMISSION_CONFLICT registra requestId,expediente/grupo/Guía/tipo,códigoNM,SQLSTATE válido y constraint filtrado|CargaSeguraService y spec; no error íntegro/SQL/secretos al cliente. No acredita causa histórica del rechazo|
|CF03|Prueba NI posterior PASS_PO:operación674,Guía892,grupo324,NI000009939,emisión30/10/2026,confirmación29dfb9fb-0468-4a97-beda-cc826d6e3bea|Recibo institucional del mandato; éxito posterior no demuestra que CF01/02 resolvieran la causa del500/409 anterior|
|CF04|Identidad visible Guía sólo lectura, resuelta desde su ID persistido; sin selector, payload oHTTPnuevo|13/13pruebas/typecheckWeb/diffPASS comunicados por MSE; backup cf04-ni-guia-visible-20261215T154231Z contiene3fuentes. Log de ejecución no adjunto. PASS_PO:GuíaE001-0004161/SOLTRAK/RUC20511914125,guia896,NI000009940,op676,doc897,file848|
|CF05|CLOSED_PASS_WITH_OBSERVATIONS; preservar TmpRepository.transaction/lockedBounded y errores originales, sesiones inciertas fail-closed|Inspección estática MSE ratificada por mandato. 25P01 podría ser rollback tras fin de transacción, causa exactaNOT_DETERMINED. Sin relación causal probada con rechazoNI; no cambiar ni silenciar advertencias|

CF04: confirmación `b77ba7cb-ba5b-4d9e-b8b0-20be01a0eb81`, requestId `4bc9502a-84f1-4716-bea8-52cf9fbb646f`, respuesta success=true `2026-12-15T15:53:17.106Z` (10:53:17PET). Aceptación visual/recuperación CONFORME recibida del mandato, sin replay. Preservar banco, snapshots, asociaciones y estados de estos testigos.

FaviconR6: App Router efectivo `apps/web-admin/src/app/favicon.ico` prevalecía en metadata automática sobre el recurso de public. SHA anteriorNext `2b8ad2d33455a8f736fc3a8ebf8f0bdea8848ad4c0db48a2833bd0f9cd775932`. Al retomar la corrección mínima ya estaba en workingtree; se conservó. Asset actual y public:14135bytes/SHA `8f747692e4c46623a1794a8e57e14e3c7f00a21f9adbb507a459ee6ce68bcad7`. `/login` anunció `/favicon.ico?favicon.418v9wahqlich.ico`; esa URL exacta devolvió200/image-x-icon/hashcoincidente. TypecheckWeb/diffPASS, sin reinicios ni limpiar.next. No repetir build sólo por documentación; build de release vigente corresponde a promoción posterior. PO confirma ahora PASS visual. Los4assets públicos se preservaron; antecedente54de... es ancestro, no restauración automática.

## 8. Operación nativa y políticas protegidas

T1Auth3001, T2Documentos3002, T3Gateway3000, T4Web3005. El PO controla terminales; no nuevos PID/timers/supervisores, servicios niLAB. NODE_ENVdevelopment; PostgresDEV institucional arriba descrito, R2cuenta45c5e83f071c47dc00ea3b924b98828e/bucketdata-prod, NAS192.168.0.198/shareGESTION-DOCUMENTARIA/root_DEV_DOCUMENTAL_PLATFORM. El nombrebucket no acredita entorno: contrastar cuenta/endpoint y destinoNAS al autorizar futuras operaciones.

FlagsDEV acreditados: `R2_NAS_DEV_DELETE_ENABLED=false` y `R2_NAS_DEV_DELETE_NEW_CONFIRMED=false`. CSVtrue independiente, no equivale a autorización documental. No restaurartrue por leer antiguos comandos. La última acreditación runtime está enR5/postcheck828; esta edición no reabre readiness ni revalida procesos.

Arranque T2 protegido existente: `.../final-functional-r1-20261214T224900Z/controlled-recovery-preflight-r1-20261214T232105Z/T2_CONTROLLED_NO_DOCUMENT_DELETE.sh`. Este bloque fue leído: SOURCEcentral, Node24.16.0/distcanónico existente, puerto3002libre, parsernode:util.parseEnv, validaciónDB/NAS/corte/límites y flagsfalse/false, CSVindependiente; luego Nodeforeground constdioinherit. Es referencia custodiada, **no ejecutarla ahora**. No source.env, credenciales visibles ni arranque alternativo. Para códigoTS nuevo coordinar parada sólo del rol afectado; Nextbuild requiereT4detenido o compilación aislada temporal acreditada. Un build no activa Node dist por sí solo. Docs-only no requiere build ni reinicio.

## 9. Rendimiento y cuatro frentes separados

**A. Correctivo actual y cierre productivo.** Completar la evidencia técnica pendiente y revisión MSE. MSE3.4/PO conservan el cierre Git SOURCE; MSE Actual decide la promoción integrada. Esta edición no declara G4 cerrado.

**B. Reparación histórica productiva NI361.** Documento526/archivo519/operación361/reservas22 y24 constituye una acción separada. No reintentar, liberar, reclasificar, fusionar ni reasignar propietarios. El precedente187/194 conserva propietarios exactos y no autoriza resolver un choque de identidades diferentes. Igual SHA no equivale a autorización.

**C. Recuperación documental integral futura.** Requerimiento NORMAL independiente, no iniciado. El rescate dirigido B04 no es un mecanismo universal. No incorpora limpieza histórica.

**D. PERFORMANCE y ASYNC_QUEUE.** El dictamen `BBTI_PERFORMANCE_ARCHITECTURE_DICTAMEN_INTEGRAL_2026-12-14_R1.md` se recuperó íntegro de Descargas y se custodia con su hash. Preservar sus ocho propuestas:

| Decisión | Propuesta, todavía no implementada por esta actuación |
|---|---|
| DA01 | Separar admisión, ejecución intensiva y finalización durable |
| DA02 | Presupuestar conexiones y evitar esperas anidadas antes de ampliar el pool |
| DA03 | SQL set-based, funciones focales y agregación antes de paginar, preservando invariantes |
| DA04 | Controlar concurrencia y threads nativos con medición de recursos |
| DA05 | PostgreSQL como autoridad durable, NATS como señal y Python como ejecutor; comparar JetStream sin adoptarlo por defecto |
| DA06 | Reutilizar P3/P4/P5, leases, generaciones, CAS y propiedad permanente |
| DA07 | HTTP200/201 sólo con contrato cumplido;202 sólo para admisión durable consultable; timeout significa resultado incierto |
| DA08 | Reutilización selectiva por operación, origen, tipo, estado y contexto |

El dictamen no acredita benchmark actual, dispatcher outbox activo ni una causa cuantitativa única. No convertir objetivos aspiracionales en SLA o resultados. Su estado histórico del14/12 para C03–C06 se supera exclusivamente mediante los recibos posteriores, no editando el dictamen original.

Observaciones828:45.904s desde marca transaccional now() hasta HTTP;38.011s desde intención P5 hasta HTTP; CLAIM NAS8ms después de HTTP y primera verificación1.242s después del CLAIM. Esas marcas no miden request start ni COMMIT ACK. La causa interna anterior a HTTP no está acreditada. No atribuirla a NAS, SQL, COMMIT, OCR o JIT sin medición causal. La respuesta HTTP conserva un storage_key técnico anterior, mientras DB y custodia física son semánticos y correctos: observación abierta, sin cambio funcional en este cierre. No aumentar timeouts ni abrir ASYNC_QUEUE.

Se conservan O01/O02 aceptados con límites, O04 residual global, O05 histórico857/858 sin reparar, O14 diferido, O15 harness DEV históricos y regularización histórica Guía–NI diferida D1=B. No reabrir campañas ni gates para documentarlos.

## 10. Promoción y reversibilidad: preparación, no autorización

Cadena única: SOURCE → Enterprise → GHCR4/4 → EC2 → aceptación PO → cierre documental. Antes de promover, revisar inventario tracked/untracked, diff, pruebas correspondientes a CF posteriores y compilaciones de sus snapshots. Los builds R5 no certifican por herencia el último Gateway o CF04.

MSE3.4/PO conservan el cierre Git. No git add indiscriminado, reset, clean ni stash pop. Mantener los scripts locales DEV fuera de promoción según inventario institucional. Enterprise conserva historial y constructor propios. Comparar blobs y modos funcionales promovidos; registrar commits, workflow y digests OCI/amd64 reales. No completar campos con identidades futuras.

Para0037 PROD se requieren autorización expresa, comprobación del archivo/manifest/función previa, propietario, ACL, search_path, ledger y precondiciones. Preparar backup consistente con cliente PG18 compatible y recuperación aprobada. Preparar las cuatro imágenes antes de la interrupción si corresponde; MSE Actual decide ventana y transición. Ejecutar migraciones sólo desde Enterprise local con runner institucional. No SQL manual ni edición directa en producción. No repetir0030–0036 ya aplicadas.

Antes de COMMIT, el runner conserva su rollback y registra el fallo sin fabricar ledger. Si se pierde la conexión, el resultado es desconocido: conciliar ledger, checksum, función y estado mediante READ_ONLY antes de reintentar. Después de COMMIT no revertir imágenes ciegamente: acreditar compatibilidad con esquema y estado documental y obtener decisión institucional. Restore productivo no está acreditado ni es fallback automático; backups históricos no cubren mutaciones actuales.

0037 reemplaza una función conservando firma/ACL/propietario. No existe en este expediente una prueba actual del runtime anterior sobre PROD posterior a0037. La compatibilidad operativa y la ventana deben acreditarse en el preflight autorizado de promoción, no inferirse del éxito DEV.

## 11. Cobertura, inventario y custodia

Entrada:20 archivos (15 modificados y5 nuevos): Gateway4, MS Documentos8, Web6 y Docs2. El delta de doce archivos R5 se distingue de favicon/R6, CF01 y CF02. CF04 modifica archivos que ya pertenecían al delta anterior; no sumar etapas como si fueran disjuntas. Los cuatro assets de public no añaden un delta Git efectivo y se preservan por hash.

Esta acción añade únicamente este legado a SOURCE y adendas documentales a RELEASE_MANIFEST y la nota R6:21 archivos finales si no hay escrituras concurrentes. SOURCE_INVENTORY.json y la validación final son la autoridad del conteo. Código, SQL, assets, índice, main, referencia de stash y Enterprise se comparan antes/después. No se ejecutaron campañas funcionales, SQL ni escrituras físicas durante esta actuación.

R3 conserva diez manuales: se actualizan00–07 y09 mediante adendas focales;08 permanece byte-idéntico. Se custodian antes/después, diff por manual, SHA256SUMS y paquete ZIP para Bibliotecario. Instalación local y recepción/indexación son operaciones distintas. No hay indexación persistente acreditada sin un recibo efectivo.

Expediente: `/home/loxi1/bbti-evidence/mse34/integrated-documentary-closure-r1-20261215T160315Z`.

Entregables: RETURN_RECEIPT.md, CHECKPOINT.md, OBLIGATION_COVERAGE_MATRIX.md, SOURCE_INVENTORY.json, DOCUMENTARY_DELTA.md, MANIFEST.sha256, fuentes seleccionadas, validación y paquete R3. No exportar .env, tokens, cookies, URLs firmadas, dependencias ni builds.

## 12. Pendientes explícitos y siguiente acción

1. Recuperar log y resultado final de la suite Gateway CF01. Sus cinco casos están presentes, pero su ejecución posterior no quedó acreditada. CF04:13/13/typecheck/diff son recibo institucional, sin logs adjuntos. MSE decide si recuperar la evidencia o ejecutar la regresión focal necesaria; no repetir campañas por rutina.
2. Identificar archivo/documento/reserva/requestId de la nueva FacturaV2 preventiva aceptada por PO. No se aportó un postcheck técnico individual. La aceptación835/favicon ya fue recibida y no se solicita de nuevo.
3. Consolidación institucional G4, publicación Git, promoción,0037 PROD, GHCR, despliegue correctivo y aceptación productiva permanecen separados y no autorizados por esta acción.
4. Preservar latencia, proyección HTTP antigua,25P01 sin causa determinada y respaldo env no probatorio del estado anterior. No ocultarlos bajo el éxito funcional NI o la corrección del favicon.
5. Entregar el paquete a Bibliotecario y obtener recibo real. Indexación persistente continúa HOLD por acceso hasta nueva evidencia.

Siguiente acción: MSE3.4 revisa el recibo e inventario, completa las evidencias faltantes y emite su adjudicación. PO/MSE3.4 conservan cierre Git; MSE Actual decide continuidad productiva. No autorizar por inferencia22/24/361, DELETE ni nuevos alcances.

## Continuidad posterior al cierre Codex — 2026-12-15 R1

Validación técnica definitiva MSE 3.4:

- API Gateway: 129/129.
- MS Documentos: 302/302.
- Web Admin: 33/33.
- Total: 464/464.
- Typecheck: 3/3 PASS.
- Build: 3/3 PASS.
- Postcheck nueva Factura V2: NOT_ACCREDITED.
- Recuperaciones históricas 828 y 835: PASS.
- SQL 0037 DEV: CLOSED_PASS.
- SQL 0037 PROD: PENDING_NOT_EXECUTED.

La adjudicación completa y las restricciones se encuentran en
RELEASE_MANIFEST.md, sección MSE 3.4 — Validación final SOURCE
2026-12-15 R1.

MSE 3.5, denominación provisional, incorporado como sucesor
en preparación y colaborador operativo supervisado.
MSE 3.4 conserva la dirección del cierre vigente.
MSE Actual conserva la gobernanza institucional.

No repetir pruebas acreditadas ni solicitar nuevas
intervenciones a Codex para este cierre.

La colección R3 emitida por Codex permanece como evidencia
histórica. Las adendas posteriores constituyen un delta
documental incremental pendiente de consolidación institucional.
