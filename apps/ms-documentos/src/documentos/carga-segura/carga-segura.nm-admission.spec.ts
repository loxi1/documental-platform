jest.mock('@documental/database',()=>({sql:{reserve:jest.fn()}}));
import {createHash} from 'node:crypto';
import {CargaSeguraService} from './carga-segura.service';
import {TmpRepository} from '../tmp/tmp.repository';

function scenario(action='CONTINUAR_MISMA_OPERACION',ni=false){
 const body=Buffer.from('%PDF synthetic NM');const events:string[]=[];let open=false,uncertain=false;
 const row:any={id:50,workspaceId:11,actorId:4,empresaCodigo:'BBTEC',clienteDestinoId:1,expedienteId:6,
   canalIngreso:ni?'ALMACEN_LEGACY_UPLOAD_NOTA_INGRESO':'ALMACEN_LEGACY_UPLOAD_GUIA',estado:'iniciada',documentoId:null,archivoId:null,
   nombreArchivo:'original.pdf',contentType:'application/pdf',tamanoBytes:body.length,hashSha256:createHash('sha256').update(body).digest('hex'),
   storageBucket:'data-prod',storageKey:null,idempotencyKey:'original-key',payloadFingerprint:'a'.repeat(64),fingerprintVersion:'canonical-json-r2-v2',
   iniciadaEn:new Date('2026-12-04T00:00:00Z'),expiraEn:new Date('2099-01-01'),requiereReconciliacion:false,
   nmRevisionRecuperacion:0,nmContextoAlmacen:{principalId:12,grupoOrigenId:20,documentoBaseId:18,guiaDocumentoId:ni?222:null},
   metadata:{r2RecoveryV1:{version:1,phase:'PRE_PUT',attempt:1,fencingToken:'server-fence'}}};
 const c:any=jest.fn();c.unsafe=jest.fn(async (q:string)=>{events.push(q);if(q==='BEGIN')open=true;
   if(q==='COMMIT'){if(uncertain&&events.includes('CAS'))throw new Error('COMMIT_LOST');open=false;}
   if(q==='ROLLBACK')open=false;return Object.assign([],{command:q});});
 const tmp=new TmpRepository();jest.spyOn(tmp,'lockedBounded').mockImplementation(async(key,work)=>{events.push('MUTEX:'+key);return work(c);});
 const repo:any={contextoAlmacenNm:jest.fn(async()=>({principalId:12,empresa:'BBTEC',clienteId:1,expedienteId:6,documentoBaseId:18})),
   reservarAlmacenNm:jest.fn(async()=>({accion:action,operacion:structuredClone(row)})),
   leerAlmacenNm:jest.fn(async()=>structuredClone(row)),
   reclamarNiNm:jest.fn(async()=>{events.push('NI_CLAIM');return 'claim-id';}),
   vincularNiNm:jest.fn(async()=>{events.push('NI_LINK');row.metadata.nmReclamacionId='claim-id';}),
   marcarPutStartedProtegidoR2:jest.fn(async()=>{events.push('CAS');row.metadata.r2RecoveryV1.phase='PUT_STARTED';return true;}),
   marcarReconciliacionProtegidaR2:jest.fn(async()=>{events.push('UNCERTAIN');return true;})};
 const storage:any={conSesionFisica:jest.fn(async(_c:any,_b:any,_k:any,work:any)=>{events.push('PHYSICAL_LOCK');return work();}),
   putObject:jest.fn(async input=>{expect(open).toBe(false);events.push('PUT');return {kind:'CREATED',provider:'r2',bucket:input.bucket,key:input.key};}),
   verificarUploadNm:jest.fn(async()=>{expect(open).toBe(false);events.push('VERIFY');}),deleteObject:jest.fn()};
 const persistence:any={persistirProtegidaR2:jest.fn(async()=>{events.push('PERSIST');row.documentoId=701;row.archivoId=702;row.estado='completada';})};
 const compensation:any={compensate:jest.fn()};
 const config:any={get:(key:string)=>({DOCUMENTOS_CARGA_SEGURA_2_1C_ENABLED:'true',R2_BUCKET:'data-prod'}[key])};
 const service=new CargaSeguraService(config,repo,storage,persistence,compensation,{} as any,tmp);
 const command:any={workspaceId:99,actorId:7,empresaCodigo:'BBTEC',clienteDestinoId:1,expedienteId:6,documentoBaseId:18,grupoFacturaId:20,
   idempotencyKey:'effective-key',requestId:'request-effective',correlationId:'correlation',canalIngreso:row.canalIngreso,
   tipoDocumental:ni?'NOTA_INGRESO':'GUIA_REMISION',tipoRelacion:ni?'adjunto_nota_ingreso':'adjunto_guia',
   recepcionIntencion:'RECUPERAR_O_CREAR',guiaDocumentoId:ni?222:null,esPrincipal:false,nombreArchivo:'user-b.pdf',contentType:row.contentType,
   archivo:body,tamanoBytes:body.length,metadata:{}};
 return {service,command,row,repo,storage,persistence,compensation,events,tmp,uncertainCommit:()=>{uncertain=true;}};
}

describe('NM shared P3 coordinator (offline)',()=>{
 it('uses original canonical mutex and owner CAS, keeps effective actor separate',async()=>{
   const h=scenario();const r=await h.service.ejecutar(h.command);
   expect(r).toMatchObject({kind:'NM_ALMACEN',accion:'CONTINUAR_MISMA_OPERACION',documentoId:701,archivoId:702,nuevoDocumento:true,actorOriginalId:4});
   expect(h.events).toContain('MUTEX:11:BBTEC:50');expect(h.events).not.toContain('MUTEX:99:BBTEC:50');
   expect(h.repo.marcarPutStartedProtegidoR2).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({workspaceId:11,actorId:4}));
   expect(h.persistence.persistirProtegidaR2.mock.calls[0][1]).toMatchObject({command:{actorId:7,workspaceId:99},identidadOriginal:{actorId:4,workspaceId:11}});
   expect(h.storage.putObject).toHaveBeenCalledTimes(1);expect(h.storage.verificarUploadNm).toHaveBeenCalledTimes(1);
   expect(h.compensation.compensate).not.toHaveBeenCalled();expect(h.storage.deleteObject).not.toHaveBeenCalled();
 });
 it.each(['RECUPERAR','CONSULTAR_VINCULAR','RECUPERAR_DOCUMENTO'])('preserves %s and existing identities without PUT or persistence',async action=>{
   const h=scenario(action);h.row.documentoId=701;h.row.archivoId=702;
   const r=await h.service.ejecutar(h.command);expect(r).toMatchObject({accion:action,documentoId:701,nuevoDocumento:false});
   expect(h.storage.putObject).not.toHaveBeenCalled();expect(h.persistence.persistirProtegidaR2).not.toHaveBeenCalled();
 });
 it('cancelled alias rolls back admission, never creates a new document',async()=>{
   const h=scenario('CANCELADA');expect(await h.service.ejecutar(h.command)).toMatchObject({accion:'CANCELADA',nuevoDocumento:false});
   expect(h.events).toContain('ROLLBACK');expect(h.storage.putObject).not.toHaveBeenCalled();
 });
 it('CONCILIAR_SIN_PUT means zero new PUT, HEAD adoption, or legacy compensation',async()=>{
   const h=scenario('CONCILIAR_SIN_PUT');expect(await h.service.ejecutar(h.command)).toMatchObject({accion:'CONCILIAR_SIN_PUT'});
   expect(h.storage.putObject).not.toHaveBeenCalled();expect(h.storage.verificarUploadNm).not.toHaveBeenCalled();expect(h.compensation.compensate).not.toHaveBeenCalled();
 });
 it('NI claim and binding exist before PUT_STARTED and PUT',async()=>{
   const h=scenario('CONTINUAR_MISMA_OPERACION',true);await h.service.ejecutar(h.command);
   expect(h.events.indexOf('NI_CLAIM')).toBeLessThan(h.events.indexOf('CAS'));expect(h.events.indexOf('NI_LINK')).toBeLessThan(h.events.indexOf('PUT'));
 });
 it('commit uncertainty does not initiate PUT',async()=>{
   const h=scenario();h.uncertainCommit();expect(await h.service.ejecutar(h.command)).toMatchObject({accion:'CONCILIAR_SIN_PUT',nuevoDocumento:false});
   expect(h.storage.putObject).not.toHaveBeenCalled();expect(h.persistence.persistirProtegidaR2).not.toHaveBeenCalled();
 });
 it('uncertain PUT never retries or compensates destructively',async()=>{
   const h=scenario();h.storage.putObject.mockRejectedValue(new Error('NETWORK_LOST'));
   expect(await h.service.ejecutar(h.command)).toMatchObject({accion:'CONCILIAR_SIN_PUT',nuevoDocumento:false});
   expect(h.storage.putObject).toHaveBeenCalledTimes(1);expect(h.repo.marcarReconciliacionProtegidaR2).toHaveBeenCalled();
   expect(h.compensation.compensate).not.toHaveBeenCalled();expect(h.storage.deleteObject).not.toHaveBeenCalled();
 });
 it('recovers PUT_STARTED using only verified bytes and original fence, never another PUT',async()=>{
   const h=scenario('CONCILIAR_SIN_PUT');
   Object.assign(h.row,{estado:'requiere_reconciliacion',requiereReconciliacion:true,storageKey:'documentos/2026/12/BBTEC/50__original.pdf'});
   Object.assign(h.row.metadata.r2RecoveryV1,{phase:'PUT_STARTED',storageKey:h.row.storageKey,storageBucket:'data-prod'});
   const r=await h.service.ejecutar(h.command);
   expect(r).toMatchObject({accion:'CONCILIAR_SIN_PUT',documentoId:701,archivoId:702,nuevoDocumento:true});
   expect(h.storage.putObject).not.toHaveBeenCalled();expect(h.repo.marcarPutStartedProtegidoR2).not.toHaveBeenCalled();
   expect(h.storage.verificarUploadNm).toHaveBeenCalledWith(expect.objectContaining({key:h.row.storageKey,operationIdentity:'nm:50:1:server-fence'}));
   expect(h.persistence.persistirProtegidaR2.mock.calls[0][3]).toEqual({operationIdentity:'nm:50:1:server-fence',hashSha256:h.row.hashSha256,tamanoBytes:h.row.tamanoBytes});
 });
 it('failed byte verification keeps reconciliation and never persists or deletes',async()=>{
   const h=scenario('CONCILIAR_SIN_PUT');h.row.storageKey='documentos/2026/12/BBTEC/50__original.pdf';
   Object.assign(h.row.metadata.r2RecoveryV1,{phase:'PUT_STARTED',storageKey:h.row.storageKey,storageBucket:'data-prod'});
   h.storage.verificarUploadNm.mockRejectedValue(new Error('HASH_MISMATCH'));
   expect(await h.service.ejecutar(h.command)).toMatchObject({accion:'CONCILIAR_SIN_PUT',nuevoDocumento:false});
   expect(h.persistence.persistirProtegidaR2).not.toHaveBeenCalled();expect(h.storage.putObject).not.toHaveBeenCalled();expect(h.storage.deleteObject).not.toHaveBeenCalled();
 });
 it('returns recoverable conflict when admission mutex is busy without any new PUT',async()=>{
   const h=scenario();(h.tmp.lockedBounded as jest.Mock).mockRejectedValueOnce(new Error('P3_MUTEX_BUSY'));
   await expect(h.service.ejecutar(h.command)).rejects.toMatchObject({status:409});expect(h.storage.putObject).not.toHaveBeenCalled();
 });
 it('rejects unauthorized context without physical effects',async()=>{
   const h=scenario();h.repo.contextoAlmacenNm.mockRejectedValue(new Error('NM_CONTEXTO_SOLICITADO_INCOMPATIBLE'));
   await expect(h.service.ejecutar(h.command)).rejects.toMatchObject({status:409});expect(h.storage.putObject).not.toHaveBeenCalled();
 });
 it('does not accept internal protocol metadata',async()=>{
   const h=scenario();h.command.metadata={nmReclamacionId:'forged'};
   await expect(h.service.ejecutar(h.command)).rejects.toMatchObject({code:'CARGA_SEGURA_SOLICITUD_INVALIDA'});
   expect(h.repo.reservarAlmacenNm).not.toHaveBeenCalled();
 });
 it('NI OTRA_RECEPCION is rejected before claim, alias or transport',async()=>{
   const h=scenario('CONTINUAR_MISMA_OPERACION',true);h.command.recepcionIntencion='OTRA_RECEPCION';
   await expect(h.service.ejecutar(h.command)).rejects.toThrow();expect(h.repo.reclamarNiNm).not.toHaveBeenCalled();expect(h.repo.reservarAlmacenNm).not.toHaveBeenCalled();expect(h.storage.putObject).not.toHaveBeenCalled();
 });

});
