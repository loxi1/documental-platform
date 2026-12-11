jest.mock('@documental/shared',()=>({NatsSubjects:{OcrProcesarArchivo:'lab.ocr.procesar-archivo'}}));
jest.mock('@documental/database',()=>({sql:{}}));
import {TmpService} from './tmp.service';
import {TmpController} from './tmp.controller';
import {TmpRepository, COMPRAS_FACTURA_ACCESS, comprasFacturaContext} from './tmp.repository';
import {Subject, of} from 'rxjs';
describe('G2 TEMP documental, storage/DB simulados',()=>{
 const actor={actorId:6,workspaceId:12,empresaCodigo:'BBTI',clienteDestinoId:2,idempotencyKey:'confirm',requestId:'req',correlationId:'req'};
 const input=(t='OC')=>({tipoDocumental:t,expedienteId:118,esPrincipal:t!=='FACTURA',tipoRelacion:t==='FACTURA'?'adjunto_factura':`principal_${t.toLowerCase()}`,...(t==='FACTURA'?{documentoBaseId:10}:{}),metadata:{fechaEmision:'2026-01-31',numero:'1'}});
 let row:any,repo:any,storage:any,docs:any,v2:any,svc:TmpService,objects:Set<string>,commit:jest.Mock;
 beforeEach(()=>{
  row={id:50,estado:'almacenada',metadata:{},expira_en:new Date(Date.now()+3600000),workspace_id:12,empresa_codigo:'BBTI',cliente_destino_id:2,actor_id:6,storage_provider:'r2',storage_bucket:'lab',storage_key:'documentos/tmp/12/50',nombre_archivo_original:'a.pdf',tamano_bytes:9,hash_sha256:'a'.repeat(64)};
  objects=new Set([row.storage_key]);commit=jest.fn();let queue=Promise.resolve();
  const tx:any=jest.fn(async()=>{row.metadata.documentalResult={documentoId:90,archivoId:91,tempId:50};return [];});
  repo={locked:jest.fn((_:any,f:any)=>{const p=queue.then(()=>f(tx));queue=p.catch(()=>undefined);return p;}),own:jest.fn(async(_:any,id:any,a:any)=>{if(a.workspaceId!==12)throw Error('scope');return structuredClone(row);}),assertDocumentalScope:jest.fn(async()=>undefined),saveDocumentalMetadata:jest.fn(async(_:any,__:any,m:any)=>{row.metadata=m;}),bind:jest.fn(async()=>undefined),promoted:jest.fn(async(_:any,__:any,___:any,d:any,i:any)=>{await commit();await i.persist(tx,structuredClone(row),d);row.metadata.integration.completed=true;row.promovida_en=new Date();row.destino_storage_key=d;}),cleaned:jest.fn(async()=>{row.estado='completada';})};
  const identities=new Map<string,string>();
  storage={statObject:jest.fn(async(o:any)=>({exists:objects.has(o.key),tamanoBytes:9,hashSha256:row.hash_sha256})),
    copyObject:jest.fn(async(o:any)=>{objects.add(o.destinationKey);identities.set(o.destinationKey,o.operationIdentity);}),
    verifyExistingObject:jest.fn(async(o:any)=>{
      if(!objects.has(o.destinationKey)||identities.get(o.destinationKey)!==o.operationIdentity||
         o.hashSha256!==row.hash_sha256||o.tamanoBytes!==9)throw Error('DESTINATION_IDENTITY_CONFLICT');
    }),
    deleteObject:jest.fn(async(o:any)=>{objects.delete(o.key);identities.delete(o.key);})};
  docs={validarTemporalAntesDeReserva:jest.fn(async()=>undefined),materializarTemporalConExecutor:jest.fn(async()=>({documentoId:90,archivoId:91,confirmed:{documento:{id:90},tipoDocumental:'OC'}}))};v2={prepararFacturaOrdinariaNm:jest.fn(async()=>({reclamacionId:'11111111-1111-4111-a111-111111111111',grupoFacturaId:302,principalId:20,cargaOperacionId:50,fingerprint:'server'})),integrarTemporalConExecutor:jest.fn(async(_:any,c:any)=>c)};
  svc=new TmpService(repo,{get:()=> 'lab'} as any,storage,{} as any,{} as any,docs,v2);
 });
 it('A adjunta; B y C confirman concurrentemente con identidad original y una sola materialización',async()=>{
  row.idempotency_key='original-upload';row.metadata.comprasFactura=comprasFacturaContext(118,10);
  // Asignaciones personales distintas dentro del ámbito autorizado de Compras.
  repo.own.mockImplementation(async(_:any,id:any,a:any)=>{
    if(id!==50 || ![12,13,14].includes(a.workspaceId) || a.empresaCodigo!=='BBTI' || a.clienteDestinoId!==2) throw Error('scope');
    return structuredClone(row);
  });
  const b={...actor,actorId:7,workspaceId:13,idempotencyKey:'consulta',[COMPRAS_FACTURA_ACCESS]:row.metadata.comprasFactura};
  const c={...b,actorId:8,workspaceId:14};
  await Promise.all([svc.documental(50,b,input('FACTURA')),svc.documental(50,c,input('FACTURA'))]);
  expect(row.actor_id).toBe(6);expect(row.workspace_id).toBe(12);expect(row.metadata.promocionIdentity).toBe('original-upload');
  expect(row.metadata.integration.identity).toBe('original-upload');
  expect(docs.materializarTemporalConExecutor).toHaveBeenCalledTimes(1);
  expect(docs.materializarTemporalConExecutor.mock.calls[0][4].actorId).toBe(7);
  expect(v2.integrarTemporalConExecutor.mock.calls[0][3].usuarioId).toBe(7);
  expect(repo.promoted.mock.calls[0][2].actorId).toBe(7);
  expect(repo.promoted.mock.calls[0][2].workspaceId).toBe(13);
 });
 it('no permite mover factura contextual a otro expediente/principal ni a grupo ajeno',async()=>{
  row.metadata.comprasFactura=comprasFacturaContext(118,10);
  for(const delta of [{expedienteId:119},{documentoBaseId:11},{grupoFacturaId:20},{tipoDocumental:'OC',esPrincipal:true,tipoRelacion:'principal_oc'}]){
    await expect(svc.documental(50,actor,{...input('FACTURA'),...delta})).rejects.toThrow('CONTEXT_CONFLICT');
  }
  expect(storage.copyObject).not.toHaveBeenCalled();expect(repo.saveDocumentalMetadata).not.toHaveBeenCalled();
 });
 it('confirmaciones compartidas con datos incompatibles mantienen conflicto',async()=>{
  row.idempotency_key='original-upload';row.metadata.comprasFactura=comprasFacturaContext(118,10);
  const b={...actor,actorId:7,[COMPRAS_FACTURA_ACCESS]:row.metadata.comprasFactura};
  await svc.documental(50,b,input('FACTURA'));
  const changed=input('FACTURA');changed.metadata.numero='different';
  await expect(svc.documental(50,{...b,actorId:8},changed)).rejects.toThrow('IDEMPOTENCY_CONFLICT');
  expect(docs.materializarTemporalConExecutor).toHaveBeenCalledTimes(1);
 });
 it.each(['OC','OS','FACTURA'])('%s usa fecha documental',async t=>{expect(await svc.documental(50,actor,input(t))).toEqual({documentoId:90,archivoId:91,tempId:50});expect(row.destino_storage_key).toBe('documentos/2026/01/BBTI/50__a.pdf');expect(v2.integrarTemporalConExecutor).toHaveBeenCalledTimes(1);expect(objects.has(row.storage_key)).toBe(false);});
 it('ordinary invoice reserves server founder before naming/COPY and carries its exact stamp into confirmation',async()=>{
  const events:string[]=[],stamp={reclamacionId:'11111111-1111-4111-a111-111111111111',grupoFacturaId:302,principalId:20,cargaOperacionId:50,fingerprint:'server'};
  v2.prepararFacturaOrdinariaNm.mockImplementation(async()=>{events.push('group');return stamp;});
  const archive={
    acreditarDestino:jest.fn(async()=>false),
    conExclusion:jest.fn(async(
      _c:any,_row:any,_destination:string,
      ejecutar:()=>Promise<any>
    )=>ejecutar()),
    confirmar:jest.fn(async()=>undefined),
    prepararCompras:jest.fn(async(...args:any[])=>{events.push('name');expect(args[6]).toBe(stamp);return {destination:args[3],reserva:null,bloqueo:undefined};})};
  const copy=storage.copyObject;storage.copyObject=jest.fn(async(o:any)=>{events.push('copy');return copy(o);});
  svc=new TmpService(repo,{get:()=> 'lab'} as any,storage,{} as any,{} as any,docs,v2,archive as any);
  await svc.documental(50,actor,input('FACTURA'));
  expect(events).toEqual(['group','name','copy']);expect(row.metadata.facturaNm).toEqual(stamp);
  expect(v2.integrarTemporalConExecutor.mock.calls[0][4]).toEqual(stamp);
  await svc.documental(50,actor,input('FACTURA'));
  expect(v2.prepararFacturaOrdinariaNm).toHaveBeenCalledTimes(1);expect(storage.copyObject).toHaveBeenCalledTimes(1);
 });
 it.each([undefined,'2026-02-30','2026-13-01','2026-01-31T23:00:00Z'])('rechaza fecha %s antes de storage',async f=>{const x=input();x.metadata.fechaEmision=f as any;await expect(svc.documental(50,actor,x)).rejects.toThrow('DATE_INVALID');expect(repo.saveDocumentalMetadata).not.toHaveBeenCalled();});
 it('borrador sin archivoId simulado',async()=>{const r=await svc.documental(50,actor,input(),true);expect(r.borradorDocumental).toEqual(input());expect(r).not.toHaveProperty('archivoId');expect(storage.copyObject).not.toHaveBeenCalled();});
 it('rechaza vencimiento previo a reserva',async()=>{row.expira_en=new Date(0);await expect(svc.documental(50,actor,input())).rejects.toThrow('EXPIRED');expect(storage.copyObject).not.toHaveBeenCalled();});
 it('confirmación concurrente y repetida integra una vez',async()=>{await Promise.all([svc.documental(50,actor,input()),svc.documental(50,actor,input())]);expect(docs.materializarTemporalConExecutor).toHaveBeenCalledTimes(1);expect(storage.copyObject).toHaveBeenCalledTimes(1);});
 it('payload diferente con misma identidad entra en conflicto',async()=>{await svc.documental(50,actor,input());const x=input();x.metadata.numero='2';await expect(svc.documental(50,actor,x)).rejects.toThrow('IDEMPOTENCY_CONFLICT');});
 it('reintento tras copia y fallo DB conserva reserva incluso vencida',async()=>{commit.mockRejectedValueOnce(Error('commit'));await expect(svc.documental(50,actor,input())).rejects.toThrow('commit');row.expira_en=new Date(0);await svc.documental(50,actor,input());expect(storage.copyObject).toHaveBeenCalledTimes(1);expect(storage.verifyExistingObject).toHaveBeenCalledTimes(1);});
 it('fallo antes de copia recuperable',async()=>{storage.copyObject.mockRejectedValueOnce(Error('copy'));await expect(svc.documental(50,actor,input())).rejects.toThrow('copy');expect(docs.materializarTemporalConExecutor).not.toHaveBeenCalled();await svc.documental(50,actor,input());});
 it('delete fallido conserva definitivo y no reintegra',async()=>{storage.deleteObject.mockRejectedValueOnce(Error('delete'));await svc.documental(50,actor,input());expect(objects.has(row.destino_storage_key)).toBe(true);await svc.documental(50,actor,input());expect(docs.materializarTemporalConExecutor).toHaveBeenCalledTimes(1);});
 it('conserva destino histórico reservado',async()=>{storage.copyObject.mockRejectedValueOnce(Error('copy'));await expect(svc.documental(50,actor,input())).rejects.toThrow();row.metadata.destinoReservado='documentos/carga-segura/2025/12/BBTI/50__a.pdf';await svc.documental(50,actor,input());expect(row.destino_storage_key).toContain('/2025/12/');});
 it('scope rechazado antes de copia',async()=>{repo.assertDocumentalScope.mockRejectedValueOnce(Error('scope'));await expect(svc.documental(50,actor,input())).rejects.toThrow('scope');expect(storage.copyObject).not.toHaveBeenCalled();});
 it('contrato mixto rechazado',()=>{expect(()=>new TmpController(svc).promote({} as any,'50',{destinoStorageKey:'x',confirmacionDocumental:input()})).toThrow();});
 it('OCR tardío no modifica una materialización admitida',async()=>{
   const response=new Subject<any>();let entered!:()=>void;
   const started=new Promise<void>(r=>{entered=r;});
   const nats={send:jest.fn(()=>{entered();return response;})};
   repo.ocrProcessing=jest.fn(async(_:any,__:any,t:any,identity:any)=>{
     row.metadata.ocrCandidate={status:'PROCESSING',tipoEsperado:t,...identity};
   });repo.ocrDone=jest.fn();
   const service=new TmpService(repo,{get:()=> 'lab'} as any,storage,nats as any,{} as any,docs,v2);
   const pending=service.procesarOcr(50,actor,'OC');await started;
   row.metadata.integration={consumer:'COMPRAS_TEMP_DOCUMENTAL',identity:actor.idempotencyKey,completed:false};
   row.metadata.destinoReservado='documentos/2026/01/BBTI/50__a.pdf';
   row.metadata.promocionIdentity=actor.idempotencyKey;
   row.metadata.borradorDocumental=input();
   const reserved=structuredClone(row);
   response.next({ok:true,metadata:{numero:'1'}});response.complete();
   await expect(pending).rejects.toThrow('STALE_RESULT_DISCARDED');
   expect(repo.ocrDone).not.toHaveBeenCalled();expect(nats.send).toHaveBeenCalledTimes(1);
   expect(row).toEqual(reserved);
 });
 it('errores de validación no reservan ni copian',async()=>{
   docs.validarTemporalAntesDeReserva.mockRejectedValueOnce(Error('metadata invalid'));
   await expect(svc.documental(50,actor,input())).rejects.toThrow('metadata invalid');
   expect(repo.saveDocumentalMetadata).not.toHaveBeenCalled();expect(storage.copyObject).not.toHaveBeenCalled();
 });
 it('relación existente rechazada por integración conserva fuente y reserva para recuperación',async()=>{
   v2.integrarTemporalConExecutor.mockRejectedValueOnce(Error('existing relation'));
   await expect(svc.documental(50,actor,input())).rejects.toThrow('existing relation');
   expect(storage.deleteObject).not.toHaveBeenCalled();expect(row.metadata.integration.completed).toBe(false);
 });
 it('tenant contradictorio se rechaza antes de storage',async()=>{
   const x:any=input();x.metadata.empresaCodigo='OTHER';
   await expect(svc.documental(50,actor,x)).rejects.toThrow('TENANT_CONFLICT');expect(storage.copyObject).not.toHaveBeenCalled();
 });

 it.each([{rows:[]},{rows:[{id:50}]}])('repository devuelve aceptación y aplica condición en el UPDATE',async ({rows})=>{
   let query='';
   const c:any=jest.fn(async(s:TemplateStringsArray)=>{query=s.join('?');return rows;});
   const accepted=await new TmpRepository().ocrDone(c,50,'FACTURA',{ok:true},{storageKey:row.storage_key,attemptId:'attempt'});
   expect(accepted).toBe(rows.length===1);
   expect(query).toContain("(metadata #>> '{integration,consumer}') IS DISTINCT FROM 'COMPRAS_TEMP_DOCUMENTAL'");
   expect(query).toContain('RETURNING id');expect(c).toHaveBeenCalledTimes(1);
 });
 it('service descarta si el UPDATE atómico no acepta el resultado',async()=>{
   repo.ocrProcessing=jest.fn(async(_:any,__:any,t:any,identity:any)=>{row.metadata.ocrCandidate={status:'PROCESSING',tipoEsperado:t,...identity};});
   repo.ocrDone=jest.fn(async()=>false);
   const nats={send:jest.fn(()=>of({ok:true}))};
   const service=new TmpService(repo,{get:()=> 'lab'} as any,storage,nats as any,{} as any,docs,v2);
   await expect(service.procesarOcr(50,actor,'OS')).rejects.toThrow('STALE_RESULT_DISCARDED');
   expect(row.metadata.ocrCandidate.status).toBe('PROCESSING');
 });

 it('C06 sealed recovery reuses verified copy and normalized founder without new claim, group or COPY',async()=>{
  const {createHash}=require('node:crypto');const raw:any={...input('FACTURA'),recepcion:{grupoFundadorId:309,reclamacionId:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',guias:[{grupoFacturaId:309,documentoId:828}]}};
  const normalized={...raw,grupoFacturaId:309};const canonical=(v:any):any=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
  const fp=createHash('sha256').update(JSON.stringify(canonical(normalized))).digest('hex'),key='documentos/2026/01/BBTI/OC_003160_309__FACTURA_F001-1_20100246172.pdf';
  v2.normalizarRecepcionNm=jest.fn((x:any)=>x);v2.prepararFacturaRecepcionNm=jest.fn();
  row.content_type='application/pdf';
  row.metadata={integration:{consumer:'COMPRAS_TEMP_DOCUMENTAL',identity:actor.idempotencyKey,completed:false},documentalFingerprint:fp,
   destinoReservado:key,promocionIdentity:actor.idempotencyKey,borradorDocumental:normalized,
   recepcionNm:{reclamacionId:raw.recepcion.reclamacionId,principalId:20,fingerprint:fp},archivadoReserva:{key,nmContrato:true,nmClase:'CUSTODIA_CONTABLE'}};
  await storage.copyObject({destinationKey:key,operationIdentity:`tmp:50:${actor.idempotencyKey}`});storage.copyObject.mockClear();
  repo.iniciarCopiaMaestraNm=jest.fn(async()=>false);
  const archive:any={conConfirmacion:(f:any)=>f(),conExclusion:(_:any,__:any,___:any,f:any)=>f(),acreditarDestino:jest.fn(async()=>true),confirmar:jest.fn(async()=>{})};
  svc=new TmpService(repo,{get:()=> 'lab'} as any,storage,{} as any,{} as any,docs,v2,archive);
  await svc.documental(50,actor,raw);
  expect(storage.copyObject).not.toHaveBeenCalled();expect(storage.verifyExistingObject).toHaveBeenCalled();
  expect(v2.prepararFacturaRecepcionNm).not.toHaveBeenCalled();expect(v2.prepararFacturaOrdinariaNm).not.toHaveBeenCalled();
  expect(docs.materializarTemporalConExecutor).toHaveBeenCalledTimes(1);
  const changed={...raw,metadata:{...raw.metadata,numero:'different'}};
  await expect(svc.documental(50,actor,changed)).rejects.toThrow('IDEMPOTENCY_CONFLICT');
 });

});
