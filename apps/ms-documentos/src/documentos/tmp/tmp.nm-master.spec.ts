jest.mock('@documental/shared',()=>({NatsSubjects:{OcrProcesarArchivo:'ocr.procesar-archivo'}}));
jest.mock('@documental/database',()=>({sql:{}}));
import {TmpService} from './tmp.service';

describe('OC/OS TEMP master: durable COPY intent',()=>{
 function fixture(){
  const key='documentos/OC_OS/BBTEC/OC_001.pdf';
  const actor={actorId:4,workspaceId:5,empresaCodigo:'BBTEC',clienteDestinoId:1,idempotencyKey:'original',requestId:'req',correlationId:'corr'};
  const row:any={id:90,empresa_codigo:'BBTEC',estado:'almacenada',metadata:{destinoReservado:key,promocionIdentity:'original',archivadoReserva:{nmContrato:true,nmClase:'MAESTRO_OC_OS',key}},
   storage_bucket:'synthetic',storage_key:'documentos/tmp/5/90',content_type:'application/pdf',hash_sha256:'a'.repeat(64),tamano_bytes:3};
  let marked=false,present=false;
  const repo:any={locked:async(_k:any,work:any)=>work({}),own:async()=>row,bind:jest.fn(),
   iniciarCopiaMaestraNm:jest.fn(async()=>{const first=!marked;marked=true;return first;}),
   promoted:jest.fn(async()=>{row.promovida_en='now';row.destino_storage_key=key;}),cleaned:jest.fn(async()=>{row.estado='completada';})};
  const storage:any={statObject:jest.fn(async({key:k}:any)=>({exists:k===row.storage_key||present,hashSha256:row.hash_sha256,tamanoBytes:3})),
   copyObject:jest.fn(async()=>{present=true;}),verifyExistingObject:jest.fn(async()=>{if(!present)throw new Error('ABSENT');}),deleteObject:jest.fn()};
  const archive:any={acreditarDestino:async()=>true,conExclusion:async(_c:any,_r:any,_d:any,work:any)=>work()};
  const service=new TmpService(repo,{get:()=>null} as any,storage,{} as any,{} as any,undefined,undefined,archive);
  return{key,actor,row,repo,storage,service,setPresent:()=>{present=true;}};
 }
 it('commits intent before COPY, proves bytes before SQL promotion',async()=>{
  const h=fixture();await h.service.promote(90,h.actor,h.key);
  expect(h.repo.iniciarCopiaMaestraNm.mock.invocationCallOrder[0]).toBeLessThan(h.storage.copyObject.mock.invocationCallOrder[0]);
  expect(h.storage.verifyExistingObject.mock.invocationCallOrder[0]).toBeLessThan(h.repo.promoted.mock.invocationCallOrder[0]);
 });
 it('lost COPY response plus HEAD absence never authorizes another COPY',async()=>{
  const h=fixture();h.storage.copyObject.mockRejectedValue(new Error('COPY_LOST'));
  await expect(h.service.promote(90,h.actor,h.key)).rejects.toThrow('COPY_LOST');
  await expect(h.service.promote(90,h.actor,h.key)).rejects.toThrow('NM_TEMP_COPIA_INCIERTA_REQUIERE_CONCILIACION');
  expect(h.storage.copyObject).toHaveBeenCalledTimes(1);expect(h.repo.promoted).not.toHaveBeenCalled();expect(h.storage.deleteObject).not.toHaveBeenCalled();
 });
 it('positive existing byte proof reconciles uncertainty without another COPY',async()=>{
  const h=fixture();h.storage.copyObject.mockRejectedValueOnce(new Error('COPY_LOST'));
  await expect(h.service.promote(90,h.actor,h.key)).rejects.toThrow('COPY_LOST');h.setPresent();
  await h.service.promote(90,h.actor,h.key);expect(h.storage.copyObject).toHaveBeenCalledTimes(1);expect(h.repo.promoted).toHaveBeenCalledTimes(1);
 });
 it('unacknowledged durable intent prevents all physical work',async()=>{
  const h=fixture();h.repo.iniciarCopiaMaestraNm.mockRejectedValue(new Error('COMMIT_LOST'));
  await expect(h.service.promote(90,h.actor,h.key)).rejects.toThrow('COMMIT_LOST');expect(h.storage.copyObject).not.toHaveBeenCalled();expect(h.repo.promoted).not.toHaveBeenCalled();
 });
});
