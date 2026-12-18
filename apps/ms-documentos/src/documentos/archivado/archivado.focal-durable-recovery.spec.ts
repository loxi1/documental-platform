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

describe('Durable focal custody recovery case A',()=>{

 const p5a='af655bf0-dec2-43f2-b10d-dae1dbd907ed';
 const p5b='5c3def98-d8d9-4503-82ed-3a2bd69e88d8';

 const scope={
  empresa:'BBTEC',
  clienteId:1,
  expedienteId:883,
  actorId:5,
  workspaceId:10
 };

 function obligation(id=p5a){
  return {
   id,
   actor:{
    documentoId:924,
    archivoId:885,
    actorId:5,
    workspaceId:10,
    modalidadDespacho:'ARCHIVO_EXACTO',
    distribucionIds:[id]
   },
   origen:{
    id:245,
    documento_id:924,
    archivo_id:885,
    version:1,
    empresa_codigo:'BBTEC',
    cliente_destino_id:1,
    expediente_id:883,
    nas_estado:'PENDIENTE'
   },
   distribucion:{
    id,
    modalidad:'DIRECTA',
    deseada:true
   }
  };
 }

 function fixture(){
  const service:any=new ArchivadoRuntimeService(
   {get:()=> 'true'} as any,
   {} as any,
   {} as any
  );

  const discover=jest.spyOn(
   ArchivadoRepository.prototype,
   'descubrirDistribucionesFocales'
  ).mockResolvedValue([p5a]);

  const authorize=jest.spyOn(
   service,'autorizarDistribucionesFocales'
  ).mockResolvedValue([obligation()]);

  const dispatch=jest.spyOn(
   service,'despacharDistribucionesFocales'
  ).mockResolvedValue(undefined);

  const broad=jest.spyOn(
   service,'procesarContexto'
  ).mockRejectedValue(new Error('UNEXPECTED_BROAD_RECOVERY'));

  const planning=jest.spyOn(
   service,'planificarDistribucionesConfirmadas'
  ).mockRejectedValue(new Error('UNEXPECTED_GROUP_PLANNING'));

  function recover(
   s:any=scope,
   doc=924,
   file=885,
   version=1
  ){
   return service.recuperarCustodiaFocalExistente(
    s,doc,file,version
   );
  }

  function noBroadEffects(){
   expect(broad).not.toHaveBeenCalled();
   expect(planning).not.toHaveBeenCalled();
   expect(sql.unsafe).not.toHaveBeenCalled();
   expect(sql.reserve).not.toHaveBeenCalled();
   expect(sql.begin).not.toHaveBeenCalled();
  }

  return{
   service,discover,authorize,dispatch,
   recover,noBroadEffects
  };
 }

 beforeEach(()=>jest.clearAllMocks());
 afterEach(()=>jest.restoreAllMocks());

 it('recovers durable obligations without postcommit memory',
 async()=>{
  const h=fixture();

  expect(await h.recover()).toEqual({
   estado:'DESPACHO_EVALUADO',
   obligaciones:1
  });

  expect(h.discover).toHaveBeenCalledWith(
   924,885,1,'BBTEC',1,883
  );

  expect(h.authorize).toHaveBeenCalledWith([{
   documentoId:924,
   archivoId:885,
   actorId:5,
   workspaceId:10,
   modalidadDespacho:'ARCHIVO_EXACTO',
   distribucionIds:[p5a]
  }]);

  expect(h.dispatch).toHaveBeenCalledWith([
   obligation()
  ]);

  expect(
   h.authorize.mock.invocationCallOrder[0]
  ).toBeGreaterThan(
   h.discover.mock.invocationCallOrder[0]
  );

  expect(
   h.dispatch.mock.invocationCallOrder[0]
  ).toBeGreaterThan(
   h.authorize.mock.invocationCallOrder[0]
  );

  h.noBroadEffects();
 });

 it('rediscovers the same durable identity in a new instance',
 async()=>{
  const h=fixture();

  const first=await h.recover();

  const restarted:any=new ArchivadoRuntimeService(
   {get:()=> 'true'} as any,
   {} as any,
   {} as any
  );

  const authorize=jest.spyOn(
   restarted,'autorizarDistribucionesFocales'
  ).mockResolvedValue([obligation()]);

  const dispatch=jest.spyOn(
   restarted,'despacharDistribucionesFocales'
  ).mockResolvedValue(undefined);

  const second=await restarted.recuperarCustodiaFocalExistente(
   scope,924,885,1
  );

  expect(second).toEqual(first);
  expect(h.discover).toHaveBeenCalledTimes(2);
  expect(authorize).toHaveBeenCalledTimes(1);
  expect(dispatch).toHaveBeenCalledWith([obligation()]);

  h.noBroadEffects();
 });

 it('returns explicit empty discovery without planning or dispatch',
 async()=>{
  const h=fixture();

  h.discover.mockResolvedValue([]);

  expect(await h.recover()).toEqual({
   estado:'SIN_DISTRIBUCIONES_DESCUBIERTAS',
   obligaciones:0
  });

  expect(h.authorize).not.toHaveBeenCalled();
  expect(h.dispatch).not.toHaveBeenCalled();

  h.noBroadEffects();
 });

 it('authorizes the entire discovered obligation set',
 async()=>{
  const h=fixture();

  h.discover.mockResolvedValue([p5a,p5b]);

  h.authorize.mockResolvedValue([
   obligation(p5a),
   obligation(p5b)
  ]);

  expect(await h.recover()).toEqual({
   estado:'DESPACHO_EVALUADO',
   obligaciones:2
  });

  expect(h.authorize).toHaveBeenCalledWith([
   expect.objectContaining({
    distribucionIds:[p5a,p5b]
   })
  ]);

  expect(h.dispatch).toHaveBeenCalledTimes(1);

  expect(h.dispatch).toHaveBeenCalledWith([
   obligation(p5a),
   obligation(p5b)
  ]);

  h.noBroadEffects();
 });

 it('blocks dispatch when discovery rejects',
 async()=>{
  const h=fixture();

  h.discover.mockRejectedValue(
   new Error('NM_DESCUBRIMIENTO_FOCAL_IDENTIDAD_INCOMPATIBLE')
  );

  await expect(h.recover()).rejects.toThrow(
   'NM_DESCUBRIMIENTO_FOCAL_IDENTIDAD_INCOMPATIBLE'
  );

  expect(h.authorize).not.toHaveBeenCalled();
  expect(h.dispatch).not.toHaveBeenCalled();

  h.noBroadEffects();
 });

 it('blocks dispatch when contextual authorization rejects',
 async()=>{
  const h=fixture();

  h.authorize.mockRejectedValue(
   new Error('NM_DISTRIBUCION_FOCAL_PROPIEDAD_NO_ACREDITADA')
  );

  await expect(h.recover()).rejects.toThrow(
   'NM_DISTRIBUCION_FOCAL_PROPIEDAD_NO_ACREDITADA'
  );

  expect(h.dispatch).not.toHaveBeenCalled();

  h.noBroadEffects();
 });

 it('rejects incomplete authorization cardinality',
 async()=>{
  const h=fixture();

  h.discover.mockResolvedValue([p5a,p5b]);
  h.authorize.mockResolvedValue([obligation()]);

  await expect(h.recover()).rejects.toThrow(
   'NM_RECUPERACION_FOCAL_IDENTIDAD_INCOMPATIBLE'
  );

  expect(h.dispatch).not.toHaveBeenCalled();

  h.noBroadEffects();
 });

 it.each([
  ['version',2],
  ['empresa_codigo','BBTI'],
  ['cliente_destino_id',2],
  ['expediente_id',884]
 ])('rejects authorized origin mismatch: %s',
 async(field,value)=>{
  const h=fixture();

  const o=obligation();

  h.authorize.mockResolvedValue([{
   ...o,
   origen:{
    ...o.origen,
    [field]:value
   }
  }]);

  await expect(h.recover()).rejects.toThrow(
   'NM_RECUPERACION_FOCAL_IDENTIDAD_INCOMPATIBLE'
  );

  expect(h.dispatch).not.toHaveBeenCalled();

  h.noBroadEffects();
 });

 it.each([
  {...scope,expedienteId:null},
  {...scope,expedienteId:0},
  {...scope,actorId:0},
  {...scope,workspaceId:undefined},
  {...scope,clienteId:-1},
  {...scope,empresa:''}
 ])('rejects invalid scope before discovery: %j',
 async(invalid)=>{
  const h=fixture();

  await expect(h.recover(invalid)).rejects.toThrow(
   'NM_RECUPERACION_FOCAL_CONTEXTO_INVALIDO'
  );

  expect(h.discover).not.toHaveBeenCalled();
  expect(h.authorize).not.toHaveBeenCalled();
  expect(h.dispatch).not.toHaveBeenCalled();

  h.noBroadEffects();
 });

 it.each([
  [0,885,1],
  [924,-1,1],
  [924,885,0]
 ])('rejects invalid exact file identity: %j',
 async(doc,file,version)=>{
  const h=fixture();

  await expect(
   h.recover(scope,doc,file,version)
  ).rejects.toThrow(
   'NM_RECUPERACION_FOCAL_CONTEXTO_INVALIDO'
  );

  expect(h.discover).not.toHaveBeenCalled();
  expect(h.dispatch).not.toHaveBeenCalled();

  h.noBroadEffects();
 });

 it('does not certify NAS availability after dispatch evaluation',
 async()=>{
  const h=fixture();

  const result=await h.recover();

  expect(result).toEqual({
   estado:'DESPACHO_EVALUADO',
   obligaciones:1
  });

  expect(result).not.toHaveProperty('nasVerificado');
  expect(result).not.toHaveProperty('custodiaCompletada');

  h.noBroadEffects();
 });

});
