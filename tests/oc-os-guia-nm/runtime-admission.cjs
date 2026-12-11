'use strict';
// Controlled DEV repository integration. All documentary changes ROLLBACK; no storage I/O.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {parseEnv}=require('node:util');
const path=require('node:path');
const Module=require('node:module');
const {randomUUID}=require('node:crypto');
const env=parseEnv(readFileSync('.env','utf8'));
const target=new URL(env.DATABASE_URL);
assert.equal(target.hostname,'172.29.0.2');assert.equal(target.port||'5432','5432');
assert.equal(target.pathname,'/gestion_documental_g2_prodclone_20261028');assert.equal(target.username,'bbti_lab3005_app');
process.env.DATABASE_URL=env.DATABASE_URL;
(async()=>{
 const {sql}=await import('../../packages/database/dist/index.js');
 const oldTs=Module._extensions['.ts'],oldLoad=Module._load;
 const ts=require('../../apps/ms-documentos/node_modules/typescript');
 Module._load=function(name,parent,isMain){if(name==='@documental/database')return {sql};return oldLoad.call(this,name,parent,isMain);};
 Module._extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true,emitDecoratorMetadata:true}}).outputText,f);
 let connection;
 try{
  const {CargaSeguraRepository}=require('../../apps/ms-documentos/src/documentos/carga-segura/carga-segura.repository.ts');
  const {TmpRepository,comprasFacturaContext}=require('../../apps/ms-documentos/src/documentos/tmp/tmp.repository.ts');
  const repository=new CargaSeguraRepository(),tmp=new TmpRepository();
  const reserved=await sql.reserve();
  connection=new Proxy(reserved,{apply(target,thisArg,args){
    const query=args[0];const result=Reflect.apply(target,thisArg,args);
    if(Array.isArray(query)&&query.raw){const started=performance.now();return result.catch(error=>{console.error(JSON.stringify({event:'SQL_FAILURE',query:query.join('?'),code:error.code,where:error.where}));throw error;}).finally(()=>{if(query.join('').includes('SET CONSTRAINTS'))console.log(JSON.stringify({event:'DEFERRED_VALIDATION_MS',elapsed:Math.round(performance.now()-started)}));});}
    return result;
  }});
  if(process.env.BBTI_NM_RECEPTION_READONLY==='YES'){
   const stopRead=new Error('RECEPTION_READONLY_ROLLBACK');let verified=false;
   await assert.rejects(tmp.transaction(connection,async tx=>{
    await tx.unsafe('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const [guard]=await tx`SELECT current_setting('transaction_read_only') AS ro,current_database() AS db,host(inet_server_addr()) AS host`;
    assert.equal(guard.ro,'on');assert.equal(guard.db,target.pathname.slice(1));assert.equal(guard.host,target.hostname);
    const [seed]=await tx`SELECT co.empresa_codigo,w.id AS workspace,co.cliente_destino_id AS cliente,
      extract(year from coalesce(guia.fecha,g.creado_en) AT TIME ZONE 'America/Lima')::integer AS anio,
      extract(month from coalesce(guia.fecha,g.creado_en) AT TIME ZONE 'America/Lima')::integer AS mes
      FROM documentos.grupos_factura g JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
      JOIN documentos.contenedores_operativos co ON co.id=p.contenedor_operativo_id JOIN documentos.documentos f ON f.id=g.factura_documento_id AND f.estado='confirmado' AND f.tipo_documental='FACTURA'
      JOIN auth.usuario_workspaces w ON w.empresa_codigo=co.empresa_codigo AND w.cliente_destino_id=co.cliente_destino_id AND w.estado='activo'
      JOIN core.sistemas s ON s.id=w.sistema_id AND s.codigo='DOCUMENTAL' AND s.estado='activo'
      LEFT JOIN LATERAL(SELECT min(d.creado_en AT TIME ZONE 'UTC') AS fecha FROM documentos.grupo_factura_documentos m JOIN documentos.documentos d ON d.id=m.documento_id
        WHERE m.grupo_factura_id=g.id AND m.estado='activo' AND m.tipo_relacion='adjunto_guia' AND d.tipo_documental='GUIA_REMISION' AND d.estado<>'anulado') guia ON true
      WHERE g.estado<>'anulado' AND g.origen_obligacion='FACTURA' AND p.tipo_principal IN ('OC','OS') AND p.estado='activo' AND p.es_principal_activo AND co.estado='activo'
       AND (w.vigencia_desde IS NULL OR w.vigencia_desde<=current_date) AND (w.vigencia_hasta IS NULL OR w.vigencia_hasta>=current_date)
      ORDER BY g.id,w.id LIMIT 1`;
    assert.ok(seed,'Existing authorized DEV reception required');
    const {ExpedientesRepository}=require('../../apps/ms-documentos/src/expedientes/expedientes.repository.ts');const repo=new ExpedientesRepository();
    const f={empresa:seed.empresa_codigo,criterioPeriodo:'CREACION_RECEPCION',tipoPrincipal:'OC,OS',nmFase:'CON_FACTURA',anio:seed.anio,mes:seed.mes,limit:201,offset:0};
    const scope={workspaceId:Number(seed.workspace),clienteDestinoId:Number(seed.cliente)};
    const rows=await repo.getRevisionContable(f,scope,tx);assert.ok(rows.length>0,'Seed month must return at least one reception');
    assert.equal(new Set(rows.map(r=>String(r.grupoFacturaId))).size,rows.length);assert.ok(rows.every(r=>r.nmFase==='CON_FACTURA'&&r.factura_id!=null));
    const page=await repo.getRevisionContable({...f,limit:2,offset:0},scope,tx);assert.deepEqual(page.map(r=>r.grupoFacturaId),rows.slice(0,2).map(r=>r.grupoFacturaId));
    const next=await repo.getRevisionContable({...f,limit:2,offset:2},scope,tx);assert.deepEqual(next.map(r=>r.grupoFacturaId),rows.slice(2,4).map(r=>r.grupoFacturaId));
    const denied=await repo.getRevisionContable(f,{...scope,clienteDestinoId:2147483647},tx);assert.equal(denied.length,0);
    console.log(JSON.stringify({event:'BE01B_REAL_READONLY',rows:rows.length,uniqueGroups:true,pagination:true,otherClientExcluded:true,timezone:'America/Lima'}));verified=true;throw stopRead;
   },true),e=>e===stopRead);assert.equal(verified,true);console.log('BE01B_READONLY_ROLLBACK=PASS');return;
  }
  const stop=new Error('CONTROLLED_TEST_ROLLBACK');
  let reached=false;
  await assert.rejects(tmp.transaction(connection,async tx=>{
   await tx`SET LOCAL statement_timeout='45s'`;
   if(process.env.BBTI_NM_PROFILE_JIT_OFF==='YES'){assert.equal(process.env.BBTI_NM_PROFILE_ONLY,'YES');await tx`SET LOCAL jit=off`;}
   if(process.env.BBTI_NM_PROFILE_ONLY==='YES'){const [settings]=await tx`SELECT current_setting('jit') AS jit,current_setting('statement_timeout') AS statement_timeout`;console.log(JSON.stringify({event:'PROFILE_SETTINGS',...settings}));}
   const [identity]=await tx`SELECT current_user AS actor,current_database() AS db,host(inet_server_addr()) AS host,inet_server_port() AS port`;
   assert.equal(identity.actor,target.username);assert.equal(identity.db,target.pathname.slice(1));assert.equal(identity.host,target.hostname);assert.equal(identity.port,5432);
   const [fixture]=await tx`SELECT p.id AS principal,p.documento_id AS base,co.expediente_v1_id AS expediente,co.empresa_codigo AS empresa,co.cliente_destino_id AS cliente,w.usuario_id AS actor,w.id AS workspace
     FROM documentos.documentos_operativos_principales p JOIN documentos.contenedores_operativos co ON co.id=p.contenedor_operativo_id
     JOIN auth.usuario_workspaces w ON w.empresa_codigo=co.empresa_codigo AND w.cliente_destino_id=co.cliente_destino_id AND w.estado='activo'
     JOIN core.sistemas s ON s.id=w.sistema_id AND s.codigo='DOCUMENTAL' AND s.estado='activo'
     WHERE p.estado='activo' AND p.es_principal_activo AND co.estado='activo' AND p.tipo_principal IN ('OC','OS')
       AND (w.vigencia_desde IS NULL OR w.vigencia_desde<=current_date) AND (w.vigencia_hasta IS NULL OR w.vigencia_hasta>=current_date)
     ORDER BY p.id,w.id LIMIT 1`;
   assert.ok(fixture,'Authorized DEV fixture required');
   const command={actorId:Number(fixture.actor),workspaceId:Number(fixture.workspace),empresaCodigo:fixture.empresa,clienteDestinoId:Number(fixture.cliente),expedienteId:Number(fixture.expediente),documentoBaseId:Number(fixture.base)};
   const context=await repository.contextoAlmacenNm(tx,command);assert.equal(Number(context.principalId),Number(fixture.principal));
   const input={principalId:Number(fixture.principal),grupoFacturaId:null,guiaDocumentoId:null,tipoDocumental:'GUIA_REMISION',hash:'c'.repeat(64),bytes:17,mime:'application/pdf',bucket:'data-prod',filename:'NM_RUNTIME_SYNTHETIC.pdf',fingerprint:'d'.repeat(64),fingerprintVersion:'canonical-json-r2-v2',idempotencyKey:randomUUID(),requestId:'NM_RUNTIME_NO_STORAGE',accion:'RECUPERAR_O_CREAR',aperturaClave:randomUUID()};
   const first=await repository.reservarAlmacenNm(tx,input,command);assert.equal(first.accion,'CONTINUAR_MISMA_OPERACION');
   const replay=await repository.reservarAlmacenNm(tx,input,command);assert.equal(replay.accion,'RECUPERAR');assert.equal(replay.operacion.id,first.operacion.id);
   assert.equal(first.operacion.actorId,command.actorId);assert.equal(first.operacion.workspaceId,command.workspaceId);
   const read=await repository.leerAlmacenNm(tx,first.operacion.id,command);assert.equal(read.id,first.operacion.id);
   const [other]=await tx`SELECT w.usuario_id AS actor,w.id AS workspace FROM auth.usuario_workspaces w
     JOIN core.sistemas s ON s.id=w.sistema_id AND s.codigo='DOCUMENTAL' AND s.estado='activo'
     WHERE w.empresa_codigo=${fixture.empresa} AND w.cliente_destino_id=${fixture.cliente}
       AND w.usuario_id<>${fixture.actor} AND w.id<>${fixture.workspace} AND w.estado='activo'
       AND (w.vigencia_desde IS NULL OR w.vigencia_desde<=current_date) AND (w.vigencia_hasta IS NULL OR w.vigencia_hasta>=current_date)
     ORDER BY w.id LIMIT 1`;
   assert.ok(other,'Second authorized DEV actor required');
   const shared=await repository.reservarAlmacenNm(tx,{...input,idempotencyKey:randomUUID(),fingerprint:'e'.repeat(64)},
      {actorId:Number(other.actor),workspaceId:Number(other.workspace)});
   assert.equal(shared.operacion.id,first.operacion.id);assert.equal(shared.operacion.actorId,command.actorId);
   assert.equal(shared.operacion.workspaceId,command.workspaceId);assert.equal(shared.operacion.payloadFingerprint,input.fingerprint);
   const o=shared.operacion,ctx=o.nmContextoAlmacen,recovery=o.metadata.r2RecoveryV1;
   const key=`documentos/2026/12/${fixture.empresa}/${o.id}__NM_RUNTIME_SYNTHETIC.pdf`;
   const fence={operacionId:o.id,workspaceId:o.workspaceId,actorId:o.actorId,empresaCodigo:o.empresaCodigo,
      clienteDestinoId:o.clienteDestinoId,expedienteId:o.expedienteId,grupoFacturaId:Number(ctx.grupoOrigenId),
      documentoBaseId:Number(ctx.documentoBaseId),canalIngreso:o.canalIngreso,fencingToken:recovery.fencingToken,
      attempt:recovery.attempt,storageBucket:o.storageBucket,storageKey:key};
   assert.equal(await repository.marcarPutStartedProtegidoR2(tx,{...fence,actorId:Number(other.actor),workspaceId:Number(other.workspace)}),false);
   assert.equal(await repository.marcarPutStartedProtegidoR2(tx,fence),true);
   const uncertain=await repository.reservarAlmacenNm(tx,input,command);assert.equal(uncertain.accion,'RECUPERAR');
   assert.equal(uncertain.operacion.metadata.r2RecoveryV1.phase,'PUT_STARTED');assert.equal(uncertain.operacion.metadata.r2RecoveryV1.fencingToken,recovery.fencingToken);
   // SQL-only terminal fixture: no claim of an actual R2 PUT or byte verification.
   // The enclosing strict transaction owns BEGIN/ROLLBACK; the injected adapter only reuses it.
   await tx`SAVEPOINT terminal_fixture`;
   const {CargaSeguraPersistence}=require('../../apps/ms-documentos/src/documentos/carga-segura/carga-segura.persistence.ts');
   const persistence=new CargaSeguraPersistence({transaction:async(c,work)=>work(c)});
   const started=await repository.leerAlmacenNm(tx,o.id,command);
   const terminal=await persistence.persistirProtegidaR2(tx,{operacion:started,identidadOriginal:started,
     command:{...command,actorId:Number(other.actor),workspaceId:Number(other.workspace),idempotencyKey:'effective-alias',
       canalIngreso:started.canalIngreso,tipoDocumental:'GUIA_REMISION',tipoRelacion:'adjunto_guia',esPrincipal:false,
       grupoFacturaId:Number(ctx.grupoOrigenId),documentoBaseId:Number(ctx.documentoBaseId),
       nombreArchivo:'effective-name.pdf',contentType:started.contentType,tamanoBytes:started.tamanoBytes,metadata:{},
       requestId:'NM_RUNTIME_TERMINAL_FIXTURE'},fecha:new Date('2026-12-04T00:00:00Z')},fence);
   assert.ok(terminal.documentoId>0&&terminal.archivoId>0);
   const [proof]=await tx`SELECT d.nm_contrato,d.nm_grupo_origen,f.creado_por,f.workspace_id,o.estado,o.metadata#>>'{r2RecoveryV1,phase}' AS phase
      FROM documentos.documentos d JOIN documentos.documentos_archivos f ON f.documento_id=d.id
      JOIN documentos.carga_operaciones o ON o.id=f.carga_operacion_id WHERE f.id=${terminal.archivoId}`;
   assert.equal(proof.nm_contrato,true);assert.equal(Number(proof.nm_grupo_origen),Number(ctx.grupoOrigenId));
   assert.equal(Number(proof.creado_por),command.actorId);assert.equal(Number(proof.workspace_id),command.workspaceId);
   assert.equal(proof.estado,'completada');assert.equal(proof.phase,'PUT_STARTED');
   const {DocumentosRepository}=require('../../apps/ms-documentos/src/documentos/documentos.repository.ts');
   const {GrupoFacturaDocumentoRepository}=require('../../apps/ms-documentos/src/documental-v2/grupo-factura-documento.repository.ts');
   const docs=new DocumentosRepository(),members=new GrupoFacturaDocumentoRepository();
   const effective={actorId:Number(other.actor),workspaceId:Number(other.workspace)};
   const meta={proveedor:'NM_FIXTURE_ROLLBACK_ONLY',numero:String(terminal.documentoId)+'99',serie:'G2NM',rucEmisor:'20123456789',fechaEmision:'2026-12-04'};
   const confirmationId=randomUUID(),payload={metadata:meta,ocrResultadoId:null};
   const [claim]=await tx`SELECT bbti_nm.nm_almacen_reclamar_confirmacion(${o.id}::bigint,0::bigint,${confirmationId}::uuid,${JSON.stringify(payload)}::jsonb,${effective.actorId}::integer,${effective.workspaceId}::integer,'NM_RUNTIME_CONFIRM') AS value`;
   const completed=await repository.leerAlmacenNm(tx,o.id,effective);
   await docs.confirmarAlmacenNmConExecutor(tx,completed,meta,null,effective.actorId);
   await members.crear({grupoFacturaId:Number(ctx.grupoOrigenId),documentoId:terminal.documentoId,tipoRelacion:'adjunto_guia',creadoPor:effective.actorId},tx);
   const [sealed]=await tx`SELECT bbti_nm.nm_almacen_registrar_confirmacion(${o.id}::bigint,${claim.value.id}::uuid,${terminal.documentoId}::integer,${terminal.archivoId}::integer,${effective.actorId}::integer,${effective.workspaceId}::integer,'NM_RUNTIME_CONFIRM') AS value`;
   assert.equal(Number(sealed.value.documentoId),terminal.documentoId);
   const [group]=await tx`SELECT nm_fase,factura_documento_id FROM documentos.grupos_factura WHERE id=${Number(ctx.grupoOrigenId)}`;
   assert.equal(group.nm_fase,'SIN_FACTURA');assert.equal(group.factura_documento_id,null);
   const [obligations]=await tx`SELECT count(*)::integer AS total FROM documentos.obligaciones_snapshot WHERE grupo_factura_id=${Number(ctx.grupoOrigenId)}`;
   assert.equal(obligations.total,0);
   const niContext=await repository.contextoAlmacenNm(tx,{...command,grupoFacturaId:Number(ctx.grupoOrigenId)});
   const niFingerprint='f'.repeat(64);
   const niClaim=await repository.reclamarNiNm(tx,{guiaId:terminal.documentoId,principalId:Number(ctx.principalId),contexto:niContext,
     fingerprint:niFingerprint,...effective,requestId:'NM_RUNTIME_NI'});
   const niInput={...input,grupoFacturaId:Number(ctx.grupoOrigenId),guiaDocumentoId:terminal.documentoId,tipoDocumental:'NOTA_INGRESO',
     hash:'b'.repeat(64),fingerprint:niFingerprint,idempotencyKey:randomUUID(),filename:'NM_NI_SYNTHETIC.pdf'};
   const niAdmission=await repository.reservarAlmacenNm(tx,niInput,effective);
   await repository.vincularNiNm(tx,niClaim,niAdmission.operacion.id,{...effective,requestId:'NM_RUNTIME_NI'});
   const ni=await repository.leerAlmacenNm(tx,niAdmission.operacion.id,effective),nr=ni.metadata.r2RecoveryV1;
   const niFence={...fence,operacionId:ni.id,workspaceId:ni.workspaceId,actorId:ni.actorId,canalIngreso:ni.canalIngreso,
     fencingToken:nr.fencingToken,attempt:nr.attempt,storageKey:`documentos/2026/12/${fixture.empresa}/${ni.id}__NM_NI_SYNTHETIC.pdf`};
   assert.equal(await repository.marcarPutStartedProtegidoR2(tx,niFence),true);
   const niStarted=await repository.leerAlmacenNm(tx,ni.id,effective);
   const niTerminal=await persistence.persistirProtegidaR2(tx,{operacion:niStarted,identidadOriginal:niStarted,
     command:{...command,...effective,idempotencyKey:ni.idempotencyKey,canalIngreso:ni.canalIngreso,tipoDocumental:'NOTA_INGRESO',tipoRelacion:'adjunto_nota_ingreso',esPrincipal:false,
       grupoFacturaId:Number(ctx.grupoOrigenId),documentoBaseId:Number(ctx.documentoBaseId),nombreArchivo:ni.nombreArchivo,contentType:ni.contentType,tamanoBytes:ni.tamanoBytes,metadata:{},requestId:'NM_RUNTIME_NI'},
       fecha:new Date('2026-12-04T00:00:00Z')},niFence);
   const niMeta={fechaEmision:'2026-12-04',numero:String(niTerminal.documentoId)+'88'};
   await tx`SELECT bbti_nm.nm_r4_fijar_identidad(${niClaim}::uuid,${niFingerprint}::text,${JSON.stringify(niMeta)}::jsonb,
      ${niTerminal.documentoId}::integer,${niTerminal.archivoId}::integer,${effective.actorId}::integer,${effective.workspaceId}::integer,'NM_RUNTIME_NI')`;
   const niConfirmation=randomUUID();
   await tx`SELECT bbti_nm.nm_almacen_reclamar_confirmacion(${ni.id}::bigint,0::bigint,${niConfirmation}::uuid,
     ${JSON.stringify({metadata:niMeta,ocrResultadoId:null})}::jsonb,${effective.actorId}::integer,${effective.workspaceId}::integer,'NM_RUNTIME_NI')`;
   await docs.confirmarAlmacenNmConExecutor(tx,await repository.leerAlmacenNm(tx,ni.id,effective),niMeta,null,effective.actorId);
   await members.crear({grupoFacturaId:Number(ctx.grupoOrigenId),documentoId:niTerminal.documentoId,tipoRelacion:'adjunto_nota_ingreso',creadoPor:effective.actorId},tx);
   await tx`INSERT INTO documentos.documento_relaciones(documento_origen_id,documento_destino_id,tipo_relacion,nm_principal_id,nm_activa,nm_evidencia)
     VALUES(${terminal.documentoId}::integer,${niTerminal.documentoId}::integer,'guia_ni_oc_os',${Number(ctx.principalId)}::bigint,true,
     jsonb_build_array(jsonb_build_object('evento','NM_RUNTIME_NI','actorEfectivoId',${effective.actorId}::integer)))`;
   await tx`SELECT bbti_nm.nm_r4_consumir_reclamacion(${niClaim}::uuid,${niTerminal.documentoId}::integer,${niFingerprint}::text,
     ${effective.actorId}::bigint,${effective.workspaceId}::integer,'NM_RUNTIME_NI')`;
   await tx`SELECT bbti_nm.nm_almacen_registrar_confirmacion(${ni.id}::bigint,${niConfirmation}::uuid,${niTerminal.documentoId}::integer,${niTerminal.archivoId}::integer,
     ${effective.actorId}::integer,${effective.workspaceId}::integer,'NM_RUNTIME_NI')`;
   const [niProof]=await tx`SELECT estado,documento_id FROM bbti_nm.nm_reclamaciones_documentales WHERE id=${niClaim}::uuid`;
   assert.equal(niProof.estado,'CONSUMIDA');assert.equal(Number(niProof.documento_id),niTerminal.documentoId);
   const pairs=await members.listarRelacionesGuiaNi({grupoIds:[Number(ctx.grupoOrigenId)],expedienteId:command.expedienteId,empresa:fixture.empresa,clienteDestinoId:command.clienteDestinoId},tx);
   const pair=pairs.find(r=>Number(r.guiaDocumentoId)===terminal.documentoId);
   assert.equal(pair?.estado,'EXPLICITA');assert.equal(Number(pair.documento.documentoId),niTerminal.documentoId);
   assert.equal(Number(pair.documento.archivoId),niTerminal.archivoId);
   const foreign=await members.listarRelacionesGuiaNi({grupoIds:[Number(ctx.grupoOrigenId)],expedienteId:command.expedienteId,empresa:fixture.empresa,clienteDestinoId:2147483647},tx);
   assert.equal(foreign.length,0);console.log('EXPLICIT_GUIDE_NI_BATCH_SQL=PASS');
   const {DocumentoExistenteReadonlyRepository}=require('../../apps/ms-documentos/src/documental-v2/documento-existente-readonly.repository.ts');
   const candidates=await new DocumentoExistenteReadonlyRepository().listarCandidatosGrupoFactura({empresaCodigo:fixture.empresa,tiposDocumentales:['GUIA_REMISION'],tipoDocumental:'GUIA_REMISION',principalOcOsId:Number(ctx.principalId),texto:meta.numero,limite:50},tx);
   assert.ok(candidates.some(d=>Number(d.id)===terminal.documentoId));assert.ok(candidates.every(d=>d.estado==='confirmado'));console.log('GUIDE_CANDIDATES_SQL=PASS');

   if(process.env.BBTI_NM_C06_SQL==='YES'){
    const {AsociarGrupoFacturaV2UseCase}=require('../../apps/ms-documentos/src/documental-v2/use-cases/asociar-grupo-factura-v2.usecase.ts');
    const {GrupoFacturaRepository}=require('../../apps/ms-documentos/src/documental-v2/grupo-factura.repository.ts');
    const {ObligacionesSnapshotRepository}=require('../../apps/ms-documentos/src/documental-v2/obligaciones-snapshot.repository.ts');
    const gruposRepo=new GrupoFacturaRepository();
    const associate=new AsociarGrupoFacturaV2UseCase(undefined,undefined,gruposRepo,new DocumentoExistenteReadonlyRepository(),undefined,new ObligacionesSnapshotRepository(),members);
    const usuario={id:effective.actorId,workspaceId:effective.workspaceId,empresaCodigo:fixture.empresa,clienteDestinoId:Number(fixture.cliente),requestId:'NM_C06_SQL_ROLLBACK'};
    const facturaMeta={numero:String(niTerminal.documentoId)+'77',serie:'FNM',rucProveedor:'20123456789',proveedor:'NM_FIXTURE_ROLLBACK_ONLY',fechaEmision:'2026-12-04',moneda:'PEN',montoTotal:20};
    const tempActor={actorId:command.actorId,workspaceId:command.workspaceId,empresaCodigo:fixture.empresa,clienteDestinoId:Number(fixture.cliente),idempotencyKey:randomUUID(),requestId:randomUUID(),correlationId:'NM_C06_SQL_ROLLBACK'};
    // The outer strict transaction alone owns BEGIN/ROLLBACK; exercise reserve's SQL, not a nested COMMIT.
    const tmpFixture=new TmpRepository();tmpFixture.transaction=async(c,work)=>work(c);
    const t=await tmpFixture.reserve(tx,tempActor,{name:'NM_C06_SQL_ONLY.pdf',mime:'application/pdf',size:17,hash:'f'.repeat(64)},'9'.repeat(64),'data-prod',comprasFacturaContext(command.expedienteId,command.documentoBaseId));
    const selection={grupoFundadorId:Number(ctx.grupoOrigenId),reclamacionId:randomUUID(),guias:[{grupoFacturaId:Number(ctx.grupoOrigenId),documentoId:terminal.documentoId}]};
    let multigroup;
    if(process.env.BBTI_NM_C06_MULTIGROUP==='YES'){
      const open=async(createdAt)=>{
        if(createdAt){
          // Initial synthetic timestamp, never UPDATE an immutable opening or disable its guard.
          const [g]=await tx`INSERT INTO documentos.grupos_factura(documento_operativo_principal_id,factura_documento_id,origen_obligacion,estado,metadata,creado_por,
            nm_fase,nm_apertura_clave,nm_apertura_contexto,nm_apertura_fingerprint,nm_evidencia,creado_en)
            VALUES(${Number(ctx.principalId)}::bigint,NULL,'FACTURA','pendiente_revision','{}'::jsonb,${usuario.id}::bigint,
              'RESERVADA',${randomUUID()}::uuid,${JSON.stringify(context)}::jsonb,${'7'.repeat(64)},
              jsonb_build_array(jsonb_build_object('evento','APERTURA_FIXTURE_TEMPORAL','actorId',${usuario.id}::integer,'fecha',clock_timestamp())),${createdAt}::timestamptz) RETURNING id`;
          return Number(g.id);
        }
        const [g]=await tx`SELECT bbti_nm.nm_abrir_grupo(${Number(ctx.principalId)}::bigint,${randomUUID()}::uuid,${'7'.repeat(64)},${JSON.stringify(context)}::jsonb,${usuario.id}::bigint) AS id`;return Number(g.id);
      };
      const newGuide=async(group)=>{
        const seed=await repository.reservarAlmacenNm(tx,{...input,grupoFacturaId:group,idempotencyKey:randomUUID(),hash:randomUUID().replaceAll('-','').repeat(2),fingerprint:randomUUID().replaceAll('-','').repeat(2)},command);
        const op=seed.operacion,rc=op.metadata.r2RecoveryV1,key=`documentos/2026/12/${fixture.empresa}/${op.id}__NM_C06_GUIDE.pdf`;
        const ownFence={...fence,operacionId:op.id,workspaceId:op.workspaceId,actorId:op.actorId,grupoFacturaId:group,
          storageBucket:op.storageBucket,storageKey:key,fencingToken:rc.fencingToken,attempt:rc.attempt};
        await repository.marcarPutStartedProtegidoR2(tx,ownFence);
        const state=await repository.leerAlmacenNm(tx,op.id,command);
        const result=await persistence.persistirProtegidaR2(tx,{operacion:state,identidadOriginal:state,
          command:{...command,idempotencyKey:op.idempotencyKey,canalIngreso:op.canalIngreso,tipoDocumental:'GUIA_REMISION',tipoRelacion:'adjunto_guia',esPrincipal:false,
            grupoFacturaId:group,documentoBaseId:command.documentoBaseId,nombreArchivo:'NM_C06_GUIDE.pdf',contentType:op.contentType,tamanoBytes:op.tamanoBytes,metadata:{},requestId:'NM_C06_SQL_FIXTURE'},fecha:new Date('2026-12-04T00:00:00Z')},ownFence);
        const current=await repository.leerAlmacenNm(tx,op.id,command),m={...meta,numero:String(result.documentoId)+'66'};
        await docs.confirmarAlmacenNmConExecutor(tx,current,m,null,usuario.id);
        await members.crear({grupoFacturaId:group,documentoId:result.documentoId,tipoRelacion:'adjunto_guia',creadoPor:usuario.id},tx);
        return result.documentoId;
      };
      const founder=await open(process.env.BBTI_NM_PERIOD_SQL==='YES'?'2024-03-01T12:00:00-05':undefined),emptyAfter=await open();
      const b=await newGuide(founder),unselected=await newGuide(Number(ctx.grupoOrigenId)),d=await newGuide(emptyAfter);
      selection.grupoFundadorId=founder;selection.guias=[{grupoFacturaId:Number(ctx.grupoOrigenId),documentoId:terminal.documentoId},{grupoFacturaId:emptyAfter,documentoId:d}];
      multigroup={founder,emptyAfter,unselected,founderGuide:b,open,newGuide};
    }
    const claim=await associate.prepararRecepcionNm(tx,Number(ctx.principalId),selection,{metadata:facturaMeta},'8'.repeat(64),usuario);
    await tx`SELECT bbti_nm.nm_r4_vincular_carga(${claim.id}::uuid,${t.id}::bigint,${usuario.id}::bigint,${usuario.workspaceId}::integer,${usuario.requestId})`;
    await tx`UPDATE documentos.carga_operaciones SET estado='almacenada',almacenada_en=now(),metadata=metadata||${JSON.stringify({recepcionNm:{reclamacionId:claim.id}})}::jsonb WHERE id=${t.id}::bigint`;
    const [temp]=await tx`SELECT * FROM documentos.carga_operaciones WHERE id=${t.id}::bigint`;
    const f=await docs.materializarTemporalConExecutor(tx,temp,'documentos/2026/12/'+fixture.empresa+'/NM_C06_SQL_ONLY.pdf',
      {tipoDocumental:'FACTURA',expedienteId:command.expedienteId,documentoBaseId:command.documentoBaseId,grupoFacturaId:Number(ctx.grupoOrigenId),tipoRelacion:'adjunto_factura',esPrincipal:false,metadata:facturaMeta},
      {...tempActor,actorId:usuario.id,workspaceId:usuario.workspaceId});
    await tx`UPDATE documentos.carga_operaciones SET documento_id=${f.documentoId},archivo_id=${f.archivoId} WHERE id=${t.id}::bigint`;
    const result=await associate.confirmarRecepcionNm(tx,claim.id,f.documentoId,usuario);
    assert.equal(Number(result.grupoFactura.id),selection.grupoFundadorId);assert.equal(result.idempotente,false);
    const [snapshot]=await tx`SELECT count(*)::integer AS count FROM documentos.obligaciones_snapshot WHERE grupo_factura_id=${selection.grupoFundadorId}::bigint`;
    assert.equal(snapshot.count,1);const replay=await associate.confirmarRecepcionNm(tx,claim.id,f.documentoId,usuario);assert.equal(replay.idempotente,true);
    if(multigroup){
      assert.ok(result.cerrados.includes(multigroup.emptyAfter));assert.ok(!result.cerrados.includes(Number(ctx.grupoOrigenId)));
      const kept=await members.listarPorGrupoFactura(multigroup.founder,tx);assert.ok(kept.some(m=>Number(m.documentoId)===multigroup.founderGuide&&m.estado==='activo'));
      const residual=result.residuales.find(id=>id!==multigroup.founder);assert.ok(residual);
      const rest=await members.listarPorGrupoFactura(residual,tx);assert.ok(rest.some(m=>Number(m.documentoId)===multigroup.unselected&&m.estado==='activo'));
      const paired=await members.listarRelacionesGuiaNi({grupoIds:[multigroup.founder],expedienteId:command.expedienteId,empresa:fixture.empresa,clienteDestinoId:Number(fixture.cliente)},tx);
      assert.ok(paired.some(r=>Number(r.guiaDocumentoId)===terminal.documentoId&&Number(r.documento?.documentoId)===niTerminal.documentoId));
      console.log('C06_EXPLICIT_GUIDES_RESIDUALS_CLOSURE_DERIVED_NI_SQL=PASS');
    }
    if(process.env.BBTI_NM_PERIOD_SQL==='YES'&&multigroup){
      const {ExpedientesRepository}=require('../../apps/ms-documentos/src/expedientes/expedientes.repository.ts');
      const reception=new ExpedientesRepository(),scope={workspaceId:usuario.workspaceId,clienteDestinoId:usuario.clienteDestinoId};
      const filter={empresa:fixture.empresa,criterioPeriodo:'CREACION_RECEPCION',tipoPrincipal:'OC,OS',nmFase:'CON_FACTURA',limit:201,offset:0};
      const selected=selection.guias.map(g=>g.documentoId).sort((a,b)=>a-b);
      await tx`UPDATE documentos.documentos SET creado_en='2026-01-01T04:59:59'::timestamp WHERE id=ANY(${selected.slice(0,-1)}::integer[])`;
      await tx`UPDATE documentos.documentos SET creado_en='2026-01-01T05:00:00'::timestamp WHERE id=${selected.at(-1)}::integer`;
      const dec=await reception.getRevisionContable({...filter,anio:2025,mes:12},scope,tx);
      const jan=await reception.getRevisionContable({...filter,anio:2026,mes:1},scope,tx);
      const feb=await reception.getRevisionContable({...filter,anio:2026,mes:2},scope,tx);
      assert.equal(dec.filter(r=>Number(r.grupoFacturaId)===selection.grupoFundadorId).length,1);
      assert.equal(jan.filter(r=>Number(r.grupoFacturaId)===selection.grupoFundadorId).length,1);
      assert.equal(feb.filter(r=>Number(r.grupoFacturaId)===selection.grupoFundadorId).length,0);
      const residual=await multigroup.open('2025-12-31T23:59:59-05'),sinGuide=await multigroup.newGuide(residual);
      await tx`UPDATE documentos.documentos SET creado_en='2026-01-01T05:00:00'::timestamp WHERE id=${sinGuide}::integer`;
      const sinDec=await reception.getRevisionContable({...filter,nmFase:'SIN_FACTURA',anio:2025,mes:12},scope,tx);
      const sinJan=await reception.getRevisionContable({...filter,nmFase:'SIN_FACTURA',anio:2026,mes:1},scope,tx);
      assert.equal(sinDec.filter(r=>Number(r.grupoFacturaId)===residual).length,1);assert.equal(sinJan.filter(r=>Number(r.grupoFacturaId)===residual).length,0);
      await tx`SAVEPOINT no_guide_projection`;
      await tx`UPDATE documentos.grupo_factura_documentos SET estado='anulado',anulado_por=${usuario.id}::bigint,anulado_en=now(),motivo_anulacion='NM_SQL_PROJECTION_FIXTURE'
        WHERE grupo_factura_id=${selection.grupoFundadorId}::bigint AND estado='activo' AND tipo_relacion='adjunto_guia'`;
      const fallback=await reception.getRevisionContable({...filter,anio:2024,mes:3},scope,tx);assert.equal(fallback.filter(r=>Number(r.grupoFacturaId)===selection.grupoFundadorId).length,1);
      await tx`ROLLBACK TO SAVEPOINT no_guide_projection`;await tx`RELEASE SAVEPOINT no_guide_projection`;
      console.log('BE01_SYNTHETIC_PET_BOUNDARY_MULTIMONTH_SIN_FALLBACK_SQL=PASS');
    }
    if(process.env.BBTI_NM_P45_SQL==='YES'){
      const {ArchivadoRepository}=require('../../apps/ms-documentos/src/documentos/archivado/archivado.repository.ts');
      const arch=new ArchivadoRepository({query:async(q,params)=>await tx.unsafe(q,params)});
      for(const item of [{doc:terminal.documentoId,file:terminal.archivoId},{doc:niTerminal.documentoId,file:niTerminal.archivoId}]){
        const [source]=await tx`SELECT f.*,bbti_nm.nm_ruta_maestra(f.documento_id,f.version,'pdf') AS ruta,
          bbti_nm.nm_tamano_archivo_acreditado(f.id,f.documento_id,f.hash_sha256) AS bytes
          FROM documentos.documentos_archivos f WHERE f.id=${item.file}::integer`;
        // SQL-only identity fixture. No claim that this path contains a physical R2/NAS object.
        await tx`UPDATE documentos.documentos_archivos SET storage_key=${source.ruta},ruta_archivo=${source.ruta} WHERE id=${item.file}::integer`;
        const reserva=randomUUID();
        await arch.reservar({reservaId:reserva,empresa:fixture.empresa,clienteId:Number(fixture.cliente),expedienteId:command.expedienteId,
          workspaceId:Number(source.workspace_id),contexto:{origen:'NM_P45_SQL_FIXTURE_ONLY'},regla:'NM_MAESTRO_RECEPCION',
          cuenta:'nm-synthetic-account',bucket:source.storage_bucket,key:source.ruta,sha256:source.hash_sha256,bytes:Number(source.bytes),
          nasDestino:'SYNOLOGY_DEV',ruta:source.ruta,actorId:usuario.id,nmContrato:true,nmClase:'MAESTRO_RECEPCION',anio:null,mes:null});
        await arch.confirmar(reserva,item.file,item.doc,1);
      }
      const ids=await arch.planificarGrupoNm(selection.grupoFundadorId,usuario.id,usuario.workspaceId);assert.equal(ids.length,2);
      const again=await arch.planificarGrupoNm(selection.grupoFundadorId,usuario.id,usuario.workspaceId);assert.deepEqual(again,ids);
      const [planned]=await tx`SELECT count(*)::integer AS count,count(DISTINCT documento_id)::integer AS docs FROM bbti_nm.distribuciones_documentales WHERE id=ANY(${ids}::uuid[])`;
      assert.equal(planned.count,2);assert.equal(planned.docs,2);
      const loaded=await arch.leerDistribucionAutorizada(ids[0],usuario.id,usuario.workspaceId);assert.equal(loaded.distribucion.modalidad,'COPIA');
      const token=randomUUID(),attempt=randomUUID();
      const claimed=await arch.reclamarDistribucion({id:ids[0],generacion:String(loaded.distribucion.generacion),token,actorId:usuario.id},'PUBLICAR',new Date(Date.now()+120000));
      const lease={id:ids[0],generacion:String(claimed.generacion),token,actorId:usuario.id};
      await arch.iniciarDistribucion(lease,attempt,null);await arch.marcarDistribucionIncierta(lease,'NM_SQL_RESPONSE_LOST_SIMULATION');
      const [uncertain]=await tx`SELECT intento_abierto,intento_id,nas_estado FROM bbti_nm.distribuciones_documentales WHERE id=${ids[0]}::uuid`;
      assert.equal(uncertain.intento_abierto,true);assert.equal(uncertain.intento_id,attempt);assert.equal(uncertain.nas_estado,'INCIERTO');
      console.log('P45_DURABLE_PLANNING_REPLAY_TYPED_INTENT_SQL=PASS');
    }
    await tx`SET CONSTRAINTS ALL IMMEDIATE`;console.log('C06_SAME_FOUNDER_CLAIM_SNAPSHOT_REPLAY_SQL=PASS');
   }
   if(process.env.BBTI_NM_PROFILE_ONLY!=='YES'){
   const rejected=async(label,work,match)=>{
    await tx.unsafe('SAVEPOINT nm_negative');
    let error;try{await work();}catch(e){error=e;}
    await tx.unsafe('ROLLBACK TO SAVEPOINT nm_negative');await tx.unsafe('RELEASE SAVEPOINT nm_negative');
    assert.ok(error,'Expected rejection: '+label);assert.ok(match(error),label+': '+error.code+' '+error.message);
    console.log('NEGATIVE_'+label+'=PASS');
   };
   await rejected('SECOND_NI',()=>repository.reclamarNiNm(tx,{guiaId:terminal.documentoId,principalId:Number(ctx.principalId),contexto:niContext,
      fingerprint:'e'.repeat(64),...effective,requestId:'NM_SECOND_NI'}).then(id=>{
       // Reclaiming the existing consumed claim is deliberately idempotent, not a second NI.
       assert.equal(id,niClaim);return tx`SELECT bbti_nm.nm_r4_crear_reclamacion(${randomUUID()}::uuid,'NOTA_INGRESO',NULL,
        ${terminal.documentoId}::integer,${Number(ctx.principalId)}::bigint,${JSON.stringify(niContext)}::jsonb,${'e'.repeat(64)},NULL,NULL,
        ${effective.actorId}::bigint,${effective.workspaceId}::integer,'NM_SECOND_NI')`;
      }),e=>e.code==='23514');
   await rejected('NI_VERSION',()=>tx`UPDATE documentos.documentos_archivos SET version=2 WHERE id=${niTerminal.archivoId}`,e=>e.code==='23514'||/NM_NOTA_INGRESO_NO_ADMITE_VERSIONES/.test(e.message));
   await rejected('WRONG_GUIDE',()=>tx`UPDATE documentos.documentos SET nm_guia_id=${Number(ctx.documentoBaseId)}::integer WHERE id=${niTerminal.documentoId}`,e=>e.code==='23514');
   await rejected('WRONG_CLAIM_FINGERPRINT',()=>tx`SELECT bbti_nm.nm_r4_consumir_reclamacion(${niClaim}::uuid,${niTerminal.documentoId}::integer,${'a'.repeat(64)},${effective.actorId}::bigint,${effective.workspaceId}::integer,'NM_BAD_FP')`,e=>e.code==='23514');
   await rejected('CONSUMED_CLAIM_OTHER_DOCUMENT',()=>tx`SELECT bbti_nm.nm_r4_consumir_reclamacion(${niClaim}::uuid,${terminal.documentoId}::integer,${niFingerprint},${effective.actorId}::bigint,${effective.workspaceId}::integer,'NM_BAD_DOC')`,e=>e.code==='23514');
   await rejected('UNAUTHORIZED_ACTOR',()=>repository.leerAlmacenNm(tx,ni.id,{actorId:2147483647,workspaceId:effective.workspaceId}),e=>e.code==='23514'&&e.message==='NM_ACTOR_CONTEXTO_NO_AUTORIZADO');
   await rejected('OTHER_PRINCIPAL_CONTEXT',()=>repository.contextoAlmacenNm(tx,{...command,grupoFacturaId:Number(ctx.grupoOrigenId),documentoBaseId:2147483647}),e=>e.message==='NM_CONTEXTO_SOLICITADO_INCOMPATIBLE');
   const [same]=await tx`SELECT bbti_nm.nm_almacen_reclamar_confirmacion(${ni.id}::bigint,0::bigint,${randomUUID()}::uuid,
     ${JSON.stringify({metadata:niMeta,ocrResultadoId:null})}::jsonb,${effective.actorId}::integer,${effective.workspaceId}::integer,'NM_SAME_REPLAY') AS value`;
   assert.equal(same.value.id,niConfirmation);assert.equal(Number(same.value.resultado.archivoId),niTerminal.archivoId);
   await rejected('DIFFERENT_CONFIRMATION_PAYLOAD',()=>tx`SELECT bbti_nm.nm_almacen_reclamar_confirmacion(${ni.id}::bigint,0::bigint,${randomUUID()}::uuid,
      ${JSON.stringify({metadata:{...niMeta,numero:'DIFFERENT'},ocrResultadoId:null})}::jsonb,${effective.actorId}::integer,${effective.workspaceId}::integer,'NM_BAD_REPLAY')`,e=>e.code==='23514'&&e.message==='NM_CONFIRMACION_EXISTENTE_DIFERENTE');
   await rejected('MISSING_EXPLICIT_GUIDE_LINK',async()=>{
    await tx`UPDATE documentos.documento_relaciones SET nm_activa=false,nm_evidencia=nm_evidencia||jsonb_build_array(jsonb_build_object('evento','NM_NEGATIVE_TEST'))
      WHERE tipo_relacion='guia_ni_oc_os' AND documento_destino_id=${niTerminal.documentoId}`;
    await tx`SET CONSTRAINTS ALL IMMEDIATE`;
   },e=>e.code==='23514');
   console.log('SAME_PAYLOAD_SEALED_REPLAY=PASS');
   }

   if(process.env.BBTI_NM_PROFILE_ONLY==='YES'){
    const started=performance.now();
    const nodes=await tx`WITH RECURSIVE cierre(clase,llave) AS (
      VALUES ('PRINCIPAL'::text,${String(ctx.principalId)}::text),('GRUPO'::text,${String(ctx.grupoOrigenId)}::text),
        ('DOCUMENTO'::text,${String(terminal.documentoId)}::text),('DOCUMENTO'::text,${String(niTerminal.documentoId)}::text)
      UNION SELECT dep.clase,dep.llave FROM cierre v CROSS JOIN LATERAL bbti_nm.nm_dependientes(v.clase,v.llave) dep)
      SELECT clase,count(*)::integer AS nodes FROM cierre GROUP BY clase ORDER BY clase`;
    const [locks]=await tx`SELECT count(*)::integer AS total,count(*) FILTER(WHERE NOT granted)::integer AS waiting FROM pg_locks WHERE pid=pg_backend_pid()`;
    const queue=await tx`SELECT tipo,clase,count(*)::integer AS nodes FROM bbti_nm.nm_validaciones_pendientes WHERE transaccion=pg_current_xact_id() AND pendiente GROUP BY tipo,clase`;
    console.log(JSON.stringify({event:'FOCAL_GRAPH_PROFILE',elapsedMs:Math.round(performance.now()-started),nodes,locks,queue}));
   }
   await tx`SET CONSTRAINTS ALL IMMEDIATE`;
   await tx`ROLLBACK TO SAVEPOINT terminal_fixture`;
   await tx`RELEASE SAVEPOINT terminal_fixture`;
   assert.equal(await repository.marcarReconciliacionProtegidaR2(tx,{...fence,errorCodigo:'NM_RUNTIME_SYNTHETIC_UNCERTAIN'}),true);
   const pending=await repository.leerAlmacenNm(tx,o.id,{actorId:Number(other.actor),workspaceId:Number(other.workspace)});
   assert.equal(pending.requiereReconciliacion,true);assert.equal(pending.metadata.r2RecoveryV1.phase,'PUT_STARTED');
   await tx`SET CONSTRAINTS ALL IMMEDIATE`;reached=true;throw stop;
  },true),e=>e===stop);
  assert.equal(reached,true);console.log('INSTITUTIONAL_REPOSITORY_ADMISSION=PASS\nSHARED_ACTOR_IDENTITY=PASS\nORIGINAL_OWNER_CAS=PASS\nUNCERTAIN_FENCE_PRESERVED=PASS\nTERMINAL_SQL_FIXTURE=PASS\nMANUAL_GUIDE_CONFIRMATION_SQL=PASS\nSIN_FACTURA_WITHOUT_OBLIGATION=PASS\nNI_CLAIM_LINK_CONSUMPTION_SQL=PASS\nSTRICT_TRANSACTION_ROLLBACK=PASS\nSTORAGE_IO=NONE');
 }finally{
  if(connection)connection.release();Module._load=oldLoad;if(oldTs)Module._extensions['.ts']=oldTs;else delete Module._extensions['.ts'];await sql.end({timeout:5});
 }
})().catch(e=>{console.error(JSON.stringify({code:e.code,message:e.message,where:e.where}));process.exitCode=1;});
