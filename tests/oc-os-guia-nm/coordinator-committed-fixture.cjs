'use strict';
// Application coordinator + real DEV PostgreSQL commits; physical adapters are strictly in-memory.
// Not HTTP/JWT acceptance, not R2/NAS physical acceptance. No automatic cleanup.
const assert=require('node:assert/strict');
const {randomUUID,createHash}=require('node:crypto');
const {mkdirSync,writeFileSync,existsSync}=require('node:fs');
const path=require('node:path');
module.exports=async({sql,repository,tmp})=>{
 assert.equal(process.env.BBTI_NM_COMMITTED_FIXTURE_AUTHORIZED,'PO_APPROVED_DEV_COORDINATOR_ONLY');
 const directory=process.env.BBTI_NM_COORDINATOR_EVIDENCE;
 const root='/home/loxi1/bbti-evidence/oc-os-guia-nm-r1/g2/';
 assert.ok(directory&&directory.startsWith(root)&&!directory.includes('..'));
 mkdirSync(directory,{recursive:true,mode:0o700});
 const filename=path.join(directory,'state.json');assert.equal(existsSync(filename),false,'Preserve existing state; do not rerun blindly');
 const state={marker:'NM_COORDINATOR_SQL_ONLY',fixtureId:randomUUID(),steps:[],created:[],physicalIo:'NONE',cleanup:'NOT_EXECUTED'};
 const save=(step,data)=>{state.steps.push({step,data});writeFileSync(filename,JSON.stringify(state,null,2),{mode:0o600});};
 const [identity]=await sql`SELECT current_user,current_database(),host(inet_server_addr()) AS host,inet_server_port() AS port`;
 assert.equal(identity.current_user,'bbti_lab3005_app');assert.equal(identity.current_database,'gestion_documental_g2_prodclone_20261028');assert.equal(identity.host,'172.29.0.2');assert.equal(identity.port,5432);
 const [ledger]=await sql`SELECT checksum FROM core.schema_migrations WHERE version='0035'`;
 assert.equal(ledger?.checksum,'f58569e9e78a9df83e0aa97426b1dc4b2b20d8d242354164f40fa6707badfd77');save('IDENTITY',identity);
 const [seed]=await sql`SELECT p.id AS principal,p.documento_id AS base,co.expediente_v1_id AS expediente,co.empresa_codigo AS empresa,co.cliente_destino_id AS cliente,
   w.usuario_id AS actor,w.id AS workspace FROM documentos.documentos_operativos_principales p
   JOIN documentos.contenedores_operativos co ON co.id=p.contenedor_operativo_id
   JOIN auth.usuario_workspaces w ON w.empresa_codigo=co.empresa_codigo AND w.cliente_destino_id=co.cliente_destino_id AND w.estado='activo'
   JOIN core.sistemas sistema ON sistema.id=w.sistema_id AND sistema.codigo='DOCUMENTAL' AND sistema.estado='activo'
   WHERE p.estado='activo' AND p.es_principal_activo AND p.tipo_principal IN ('OC','OS') AND co.estado='activo'
     AND (w.vigencia_desde IS NULL OR w.vigencia_desde<=current_date) AND (w.vigencia_hasta IS NULL OR w.vigencia_hasta>=current_date)
   ORDER BY p.id,w.id LIMIT 1`;
 assert.ok(seed);
 const [other]=await sql`SELECT w.usuario_id AS actor,w.id AS workspace FROM auth.usuario_workspaces w
   JOIN core.sistemas sistema ON sistema.id=w.sistema_id AND sistema.codigo='DOCUMENTAL' AND sistema.estado='activo'
   WHERE w.empresa_codigo=${seed.empresa} AND w.cliente_destino_id=${seed.cliente} AND w.usuario_id<>${seed.actor} AND w.estado='activo'
     AND (w.vigencia_desde IS NULL OR w.vigencia_desde<=current_date) AND (w.vigencia_hasta IS NULL OR w.vigencia_hasta>=current_date)
   ORDER BY w.id LIMIT 1`;
 assert.ok(other);
 const actor={actorId:Number(other.actor),workspaceId:Number(other.workspace),requestId:randomUUID()};
 const original={actorId:Number(seed.actor),workspaceId:Number(seed.workspace),empresaCodigo:seed.empresa,clienteDestinoId:Number(seed.cliente),expedienteId:Number(seed.expediente),documentoBaseId:Number(seed.base)};
 const base=path.resolve('apps/ms-documentos/src');
 const load=p=>require(path.join(base,p+'.ts'));
 const {DocumentosRepository}=load('documentos/documentos.repository');
 const {CargaSeguraPersistence}=load('documentos/carga-segura/carga-segura.persistence');
 const {ContenedorOperativoRepository}=load('documental-v2/contenedor-operativo.repository');
 const {DocumentoOperativoPrincipalRepository}=load('documental-v2/documento-operativo-principal.repository');
 const {DocumentoExistenteReadonlyRepository}=load('documental-v2/documento-existente-readonly.repository');
 const {GrupoFacturaRepository}=load('documental-v2/grupo-factura.repository');
 const {GrupoFacturaDocumentoRepository}=load('documental-v2/grupo-factura-documento.repository');
 const {AuditoriaOperativaV2Repository}=load('documental-v2/auditoria-operativa-v2.repository');
 const {ObligacionesSnapshotRepository}=load('documental-v2/obligaciones-snapshot.repository');
 const {V1DocumentalReadOnlyRepository}=load('documental-v2/adapters/v1-documental-readonly.repository');
 const {MaterializarContextoOperativoV2UseCase}=load('documental-v2/use-cases/materializar-contexto-operativo-v2.usecase');
 const {AsociarDocumentoPrincipalV2UseCase}=load('documental-v2/use-cases/asociar-documento-principal-v2.usecase');
 const {AsociarGrupoFacturaV2UseCase}=load('documental-v2/use-cases/asociar-grupo-factura-v2.usecase');
 const {AsociarDocumentoGrupoFacturaV2UseCase}=load('documental-v2/use-cases/asociar-documento-grupo-factura-v2.usecase');
 const {OrquestarConfirmacionDocumentalV2UseCase}=load('documental-v2/use-cases/orquestar-confirmacion-documental-v2.usecase');
 const {ArchivadoMaterializacionService}=load('documentos/archivado/archivado-materializacion.service');
 const {ArchivadoDocumentalService}=load('documentos/archivado/archivado-documental.service');
 const {ArchivadoPostcommit}=load('documentos/archivado/archivado-postcommit');
 const {conExclusionFisica}=load('documentos/archivado/archivado-exclusion');
 const objects=new Map(),counts={copy:0,put:0,deleteTemporary:0,definitiveDelete:0};
 const digest=b=>createHash('sha256').update(b).digest('hex');
 const storage={
  conSesionFisica:async(c,bucket,keys,work)=>{const ordered=[...new Set(keys)].sort();const lock=i=>i===ordered.length?work():conExclusionFisica(c,'syntheticaccount',bucket,ordered[i],()=>lock(i+1));return lock(0);},
  statObject:async({key})=>{const o=objects.get(key);return o?{exists:true,hashSha256:digest(o.bytes),tamanoBytes:o.bytes.length}:{exists:false};},
  copyObject:async i=>{assert.ok(objects.has(i.sourceKey));assert.equal(objects.has(i.destinationKey),false);counts.copy++;objects.set(i.destinationKey,{bytes:objects.get(i.sourceKey).bytes,identity:i.operationIdentity});return{kind:'CREATED',provider:'r2',bucket:i.bucket,key:i.destinationKey};},
  verifyExistingObject:async i=>{const o=objects.get(i.destinationKey);assert.ok(o);assert.equal(o.identity,i.operationIdentity);assert.equal(digest(o.bytes),i.hashSha256);assert.equal(o.bytes.length,i.tamanoBytes);},
  deleteObject:async i=>{if(!i.key.startsWith('documentos/tmp/')){counts.definitiveDelete++;throw Error('DEFINITIVE_DELETE_FORBIDDEN');}assert.ok(objects.has(i.key));objects.delete(i.key);counts.deleteTemporary++;},
  putObject:async()=>{counts.put++;throw Error('NO_PHYSICAL_UPLOAD_IN_THIS_TEST');},
 };
 const config={get:k=>({NODE_ENV:'development',R2_ACCOUNT_ID:'syntheticaccount',R2_NAS_DESTINATION:'SYNOLOGY_DEV',R2_NAS_ARCHIVE_ENABLED:'true'}[k])};
 const postcommit=new ArchivadoPostcommit(); // No runtime processor: no physical adapters or native services are started.
 const materializer=new ArchivadoMaterializacionService(config,storage),archive=new ArchivadoDocumentalService(config,postcommit,materializer);
 const docs=new DocumentosRepository(archive),co=new ContenedorOperativoRepository(),principals=new DocumentoOperativoPrincipalRepository(),read=new DocumentoExistenteReadonlyRepository(),groups=new GrupoFacturaRepository(),members=new GrupoFacturaDocumentoRepository(),audit=new AuditoriaOperativaV2Repository();
 const associate=new AsociarGrupoFacturaV2UseCase(co,principals,groups,read,audit,new ObligacionesSnapshotRepository(),members,postcommit);
 const coordinator=new OrquestarConfirmacionDocumentalV2UseCase(docs,read,groups,
   new MaterializarContextoOperativoV2UseCase(new V1DocumentalReadOnlyRepository(),co,audit),
   new AsociarDocumentoPrincipalV2UseCase(co,principals,read,audit),associate,
   new AsociarDocumentoGrupoFacturaV2UseCase(co,principals,groups,members,read,audit),principals,archive,tmp,repository,materializer);
 let loseFinalCommit=false,losses=0;
 const reserveOriginal=sql.reserve;
 sql.reserve=async()=>{
  const c=await reserveOriginal.call(sql);let final=false;
  return new Proxy(c,{apply(t,self,args){const q=args[0];if(Array.isArray(q)&&q.raw&&q.join('').includes('nm_almacen_registrar_confirmacion'))final=true;return Reflect.apply(t,self,args);},
    get(t,k){if(k==='unsafe')return async(q,...args)=>{const result=await t.unsafe(q,...args);if(q==='COMMIT'&&final&&loseFinalCommit){loseFinalCommit=false;losses++;throw Error('TEST_COMMIT_RESPONSE_LOST');}return result;};return Reflect.get(t,k);}});
 };
 try{
  const persistence=new CargaSeguraPersistence(tmp);
  async function seedLoad(type,group,guide){
   const bytes=Buffer.from('%PDF-1.4\n% NM_COORDINATOR_SQL_ONLY '+type+' '+state.fixtureId+'\n%%EOF\n');
   const op=await tmp.lockedBounded('nm-coordinator-seed:'+state.fixtureId+':'+type,c=>tmp.transaction(c,async tx=>{
    const context=await repository.contextoAlmacenNm(tx,{...original,grupoFacturaId:group});
    const fingerprint=digest(Buffer.from(state.fixtureId+type));
    const result=await repository.reservarAlmacenNm(tx,{principalId:Number(seed.principal),grupoFacturaId:group,guiaDocumentoId:guide,
      tipoDocumental:type,hash:digest(bytes),bytes:bytes.length,mime:'application/pdf',bucket:'data-prod',filename:'NM_COORDINATOR_SQL_ONLY_'+type+'.pdf',
      fingerprint,fingerprintVersion:'canonical-json-r2-v2',idempotencyKey:randomUUID(),requestId:state.fixtureId,accion:'RECUPERAR_O_CREAR',aperturaClave:randomUUID()},original);
    const o=result.operacion,ctx=o.nmContextoAlmacen;
    if(type==='NOTA_INGRESO'){
      const id=await repository.reclamarNiNm(tx,{guiaId:guide,principalId:Number(seed.principal),contexto:context,fingerprint,...original,requestId:state.fixtureId});
      await repository.vincularCargaNm(tx,id,o.id,{...original,requestId:state.fixtureId});
    }
    const rc=o.metadata.r2RecoveryV1,key=`documentos/2026/12/${seed.empresa}/${o.id}__NM_COORDINATOR_SQL_ONLY.pdf`;
    const fence={operacionId:o.id,workspaceId:o.workspaceId,actorId:o.actorId,empresaCodigo:o.empresaCodigo,clienteDestinoId:o.clienteDestinoId,
      expedienteId:o.expedienteId,grupoFacturaId:Number(ctx.grupoOrigenId),documentoBaseId:Number(ctx.documentoBaseId),canalIngreso:o.canalIngreso,
      fencingToken:rc.fencingToken,attempt:rc.attempt,storageBucket:o.storageBucket,storageKey:key};
    await repository.marcarPutStartedProtegidoR2(tx,fence);
    // No nested COMMIT: persistence reuses its caller's transaction just as the application reservation path.
    const physicalSeed=new CargaSeguraPersistence({transaction:async(connection,work)=>work(connection)});
    const current=await repository.leerAlmacenNm(tx,o.id,original);
    const terminal=await physicalSeed.persistirProtegidaR2(tx,{operacion:current,identidadOriginal:current,
      command:{...original,idempotencyKey:o.idempotencyKey,canalIngreso:o.canalIngreso,tipoDocumental:type,
        tipoRelacion:type==='NOTA_INGRESO'?'adjunto_nota_ingreso':'adjunto_guia',esPrincipal:false,grupoFacturaId:Number(ctx.grupoOrigenId),
        nombreArchivo:'NM_COORDINATOR_SQL_ONLY_'+type+'.pdf',contentType:o.contentType,tamanoBytes:o.tamanoBytes,metadata:{},requestId:state.fixtureId},fecha:new Date()},fence);
    return{operacionId:o.id,...terminal,contexto:ctx,key,bytes};
   },true));
   objects.set(op.key,{bytes:op.bytes,identity:null});delete op.bytes;state.created.push({tipo:type,...op});save('SEED_'+type,op);return op;
  }
  const guia=await seedLoad('GUIA_REMISION',null,null);
  const number=String(Date.now());
  const guideInput={revision:0,confirmacionId:randomUUID(),ocrResultadoId:null,metadata:{numero:number,serie:'GNM',rucEmisor:'20123456789',proveedor:'NM_COORDINATOR_SQL_ONLY',fechaEmision:'2026-12-04'}};
  loseFinalCommit=true;const results=await Promise.allSettled([coordinator.confirmarCargaNm(guia.operacionId,guideInput,actor),coordinator.confirmarCargaNm(guia.operacionId,guideInput,actor)]);
  assert.equal(losses,1);assert.ok(results.some(r=>r.status==='rejected'&&r.reason.message==='TEST_COMMIT_RESPONSE_LOST'));
  assert.ok(results.some(r=>r.status==='fulfilled'));const afterCopy=counts.copy;
  const replay=await coordinator.confirmarCargaNm(guia.operacionId,guideInput,actor);assert.equal(Number(replay.documentoId),guia.documentoId);assert.equal(counts.copy,afterCopy);save('GUIDE_CONCURRENCY_COMMIT_LOSS_REPLAY',{documentoId:guia.documentoId,copyCount:counts.copy});
  const ni=await seedLoad('NOTA_INGRESO',Number(guia.contexto.grupoOrigenId),guia.documentoId);
  const niInput={revision:0,confirmacionId:randomUUID(),ocrResultadoId:null,metadata:{numero:number+'1',fechaEmision:'2026-12-04'}};
  const niResults=await Promise.all([coordinator.confirmarCargaNm(ni.operacionId,niInput,actor),coordinator.confirmarCargaNm(ni.operacionId,niInput,actor)]);
  assert.equal(Number(niResults[0].documentoId),ni.documentoId);assert.equal(Number(niResults[1].documentoId),ni.documentoId);assert.equal(counts.copy,afterCopy+1);save('NI_CONCURRENCY_REPLAY',{documentoId:ni.documentoId});
  assert.equal(counts.definitiveDelete,0);assert.equal(counts.put,0);
  const [final]=await sql`SELECT count(*)::integer AS docs FROM documentos.documentos WHERE id=ANY(${[guia.documentoId,ni.documentoId]}::integer[]) AND estado='confirmado'`;
  assert.equal(final.docs,2);save('PASS',{counts,losses,physicalIo:'NONE',postgresCommits:'REAL',limitations:'Not HTTP/JWT or physical storage acceptance'});
  console.log('REAL_COORDINATOR_CONCURRENCY_AND_COMMIT_LOSS=PASS\nPHYSICAL_STORAGE_IO=NONE\nEVIDENCE='+filename);
 }catch(error){save('HOLD',{code:error.code??null,message:String(error.message).slice(0,300)});throw error;}
 finally{sql.reserve=reserveOriginal;}
};
