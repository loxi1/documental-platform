jest.mock('@documental/shared',()=>({
 NatsSubjects:{AuthValidateToken:'auth.validate'}
}));

jest.mock('@documental/database',()=>({
 sql:Object.assign(jest.fn(),{
  unsafe:jest.fn(),
  reserve:jest.fn(),
  begin:jest.fn()
 })
}));

import {sql} from '@documental/database';
import {ArchivadoRepository} from './archivado.repository';
import {ArchivadoRuntimeService} from './archivado-runtime.service';

describe('Exact focal batch authorization before physical dispatch',()=>{
 const p5a='af655bf0-dec2-43f2-b10d-dae1dbd907ed';
 const p5b='5c3def98-d8d9-4503-82ed-3a2bd69e88d8';

 const actorA={
  documentoId:924,
  archivoId:885,
  actorId:5,
  workspaceId:10,
  modalidadDespacho:'ARCHIVO_EXACTO' as const,
  distribucionIds:[p5a]
 };

 const actorB={
  documentoId:923,
  archivoId:884,
  actorId:4,
  workspaceId:8,
  modalidadDespacho:'ARCHIVO_EXACTO' as const,
  distribucionIds:[p5b]
 };

 function fixture(){
  const service:any=new ArchivadoRuntimeService(
   {get:()=> 'true'} as any,
   {} as any,
   {} as any
  );

  service.automaticoHabilitado=jest.fn(()=>true);

  const read=jest.spyOn(
   ArchivadoRepository.prototype,
   'leerDistribucionFocalAutorizada'
  ).mockImplementation(async(id,actor,workspace,doc,file)=>({
   distribucion:{
    id,
    documento_id:doc,
    archivo_id:file,
    deseada:true
   },
   origen:{
    documento_id:doc,
    archivo_id:file
   }
  } as Awaited<ReturnType<
   ArchivadoRepository['leerDistribucionFocalAutorizada']
  >>));

  const p3=jest.spyOn(service,'procesarContexto')
   .mockRejectedValue(new Error('UNEXPECTED_P3'));

  const p5=jest.spyOn(service,'procesarDistribucionScoped')
   .mockRejectedValue(new Error('UNEXPECTED_P5'));

  const plan=jest.spyOn(service,'planificarDistribucionesConfirmadas')
   .mockRejectedValue(new Error('UNEXPECTED_PLANNING'));

  const dispatch=jest.spyOn(service,'despacharDistribucionesFocales')
   .mockResolvedValue(undefined);

  function noEffects(despachoEsperado=false){
   expect(p3).not.toHaveBeenCalled();
   expect(p5).not.toHaveBeenCalled();
   expect(plan).not.toHaveBeenCalled();
   if(despachoEsperado){
    expect(dispatch).toHaveBeenCalledTimes(1);
   }else{
    expect(dispatch).not.toHaveBeenCalled();
   }
   expect(sql.unsafe).not.toHaveBeenCalled();
   expect(sql.reserve).not.toHaveBeenCalled();
   expect(sql.begin).not.toHaveBeenCalled();
  }

  return{service,read,dispatch,noEffects};
 }

 beforeEach(()=>jest.clearAllMocks());
 afterEach(()=>jest.restoreAllMocks());

 it.each([
  [[924,0],[885]],
  [[924],[885,0]],
  [[924,-1],[885]],
  [[924],[885,1.5]],
  [[],[885]],
  [[924],[]],
  [[924,Number.MAX_SAFE_INTEGER+1],[885]]
 ])('rejects malformed raw batch %j / %j before SQL',
 async(docs,files)=>{
  const h=fixture();

  await expect(h.service.procesarDocumentosConfirmados(
   docs,files,[actorA]
  )).rejects.toThrow(
   'ARCHIVADO_POSTCOMMIT_ALCANCE_FOCAL_INCOMPATIBLE'
  );

  expect(h.read).not.toHaveBeenCalled();
  h.noEffects();
 });

 it('rejects a malformed distribution UUID before SQL',async()=>{
  const h=fixture();

  await expect(h.service.procesarDocumentosConfirmados(
   [924],[885],[{
    ...actorA,
    distribucionIds:[p5a,'invalid-uuid']
   }]
  )).rejects.toThrow(
   'ARCHIVADO_POSTCOMMIT_ALCANCE_FOCAL_INCOMPATIBLE'
  );

  expect(h.read).not.toHaveBeenCalled();
  h.noEffects();
 });

 it('rejects an empty obligation list before SQL',async()=>{
  const h=fixture();

  await expect(h.service.procesarDocumentosConfirmados(
   [924],[885],[{...actorA,distribucionIds:[]}]
  )).rejects.toThrow(
   'ARCHIVADO_POSTCOMMIT_ALCANCE_FOCAL_INCOMPATIBLE'
  );

  expect(h.read).not.toHaveBeenCalled();
  h.noEffects();
 });

 it('rejects mixed ordinary and focal dispatch',async()=>{
  const h=fixture();

  await expect(h.service.procesarDocumentosConfirmados(
   [924,923],[885,884],[
    actorA,
    {...actorB,modalidadDespacho:'ORDINARIO'}
   ]
  )).rejects.toThrow(
   'ARCHIVADO_POSTCOMMIT_ALCANCE_FOCAL_INCOMPATIBLE'
  );

  expect(h.read).not.toHaveBeenCalled();
  h.noEffects();
 });

 it('rejects an obligation shared across different files',async()=>{
  const h=fixture();

  await expect(h.service.procesarDocumentosConfirmados(
   [924,923],[885,884],[
    actorA,
    {...actorB,distribucionIds:[p5a.toUpperCase()]}
   ]
  )).rejects.toThrow(
   'NM_DISTRIBUCION_FOCAL_IDENTIDAD_INCOMPATIBLE'
  );

  expect(h.read).toHaveBeenCalledTimes(1);
  h.noEffects();
 });

 it('rejects the whole batch when its second obligation is unauthorized',
 async()=>{
  const h=fixture();

  h.read.mockRejectedValueOnce(
   new Error('UNEXPECTED_FIRST_REJECTION')
  );

  // Replace the temporary rejection with an authorized first row.
  h.read.mockReset();

  h.read.mockResolvedValueOnce({
   distribucion:{id:p5a,archivo_id:885,documento_id:924},
   origen:{archivo_id:885,documento_id:924}
  } as Awaited<ReturnType<
   ArchivadoRepository['leerDistribucionFocalAutorizada']
  >>);

  h.read.mockRejectedValueOnce(
   new Error('NM_DISTRIBUCION_FOCAL_PROPIEDAD_NO_ACREDITADA')
  );

  await expect(h.service.procesarDocumentosConfirmados(
   [924,923],[885,884],[actorA,actorB]
  )).rejects.toThrow(
   'NM_DISTRIBUCION_FOCAL_PROPIEDAD_NO_ACREDITADA'
  );

  expect(h.read).toHaveBeenCalledTimes(2);

  expect(h.read).toHaveBeenNthCalledWith(
   1,p5a,5,10,924,885
  );

  expect(h.read).toHaveBeenNthCalledWith(
   2,p5b,4,8,923,884
  );

  h.noEffects();
 });

 it('deduplicates UUID case variants for the same file',async()=>{
  const h=fixture();

  await expect(h.service.procesarDocumentosConfirmados(
   [924],[885],[{
    ...actorA,
    distribucionIds:[p5a,p5a.toUpperCase(),p5a]
   }]
  )).resolves.toBeUndefined();

  expect(h.read).toHaveBeenCalledTimes(1);
  expect(h.read).toHaveBeenCalledWith(p5a,5,10,924,885);

  expect(h.dispatch).toHaveBeenCalledWith([
   expect.objectContaining({
    id:p5a,
    actor:expect.objectContaining({
     documentoId:924,archivoId:885
    })
   })
  ]);

  h.noEffects(true);
 });

 it('authorizes the complete valid batch before delegating physical coordination',
 async()=>{
  const h=fixture();

  await expect(h.service.procesarDocumentosConfirmados(
   [924,923],[885,884],[actorA,actorB]
  )).resolves.toBeUndefined();

  expect(h.read).toHaveBeenCalledTimes(2);
  expect(h.read).toHaveBeenNthCalledWith(1,p5a,5,10,924,885);
  expect(h.read).toHaveBeenNthCalledWith(2,p5b,4,8,923,884);

  expect(h.dispatch).toHaveBeenCalledWith([
   expect.objectContaining({
    id:p5a,
    actor:actorA
   }),
   expect.objectContaining({
    id:p5b,
    actor:actorB
   })
  ]);

  const authorizationOrder=h.read.mock.invocationCallOrder;
  const dispatchOrder=h.dispatch.mock.invocationCallOrder[0];

  expect(dispatchOrder).toBeGreaterThan(
   Math.max(...authorizationOrder)
  );

  h.noEffects(true);
 });
});
