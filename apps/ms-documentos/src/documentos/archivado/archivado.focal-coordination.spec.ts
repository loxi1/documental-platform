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
import {ArchivadoRuntimeService} from './archivado-runtime.service';

describe('Institutional focal P3/P5 coordination D9 D10',()=>{

 const reservaA='a96e09a3-5d2d-839e-a93c-76ceb931f167';
 const reservaB='13d3ec30-2b54-8382-a099-136c2f4ab3d5';

 const p5a='af655bf0-dec2-43f2-b10d-dae1dbd907ed';
 const p5b='5c3def98-d8d9-4503-82ed-3a2bd69e88d8';

 // Synthetic offline obligations; no database fixtures are created.
 const p5c='10000000-0000-4000-8000-000000000001';
 const p5d='10000000-0000-4000-8000-000000000002';

 function obligation(
  id:string,
  group:'A'|'B'='A',
  modalidad:'DIRECTA'|'COPIA'='DIRECTA',
  deseada=true
 ){
  const a=group==='A';
  const reserva=a?reservaA:reservaB;
  const documentoId=a?924:923;
  const archivoId=a?885:884;

  const origen={
   id:a?245:244,
   reserva_id:reserva,
   archivo_id:archivoId,
   documento_id:documentoId,
   version:1,
   empresa_codigo:'BBTEC',
   cliente_destino_id:1,
   expediente_id:'883',
   confirmado_en:'2026-12-17T22:16:56Z',
   nas_destino:'SYNOLOGY_DEV',
   ruta_relativa:`documentos/original-${group}.pdf`,
   sha256:'a'.repeat(64),
   tamano_bytes:'726',
   nas_estado:'VERIFICADO'
  };

  return{
   id,
   actor:{
    documentoId,
    archivoId,
    actorId:a?5:4,
    workspaceId:a?10:8,
    modalidadDespacho:'ARCHIVO_EXACTO',
    distribucionIds:[id]
   },
   origen,
   distribucion:{
    id,
    modalidad,
    deseada,
    documento_id:documentoId,
    archivo_id:archivoId,
    version:1,
    empresa_codigo:'BBTEC',
    cliente_destino_id:1,
    expediente_id:'883',
    origen_archivado_uuid:reserva,
    destino_id:modalidad==='DIRECTA'?reserva:id,
    trabajo_estado:'COMPLETADO',
    nas_estado:'PENDIENTE'
   }
  };
 }

 function fixture(){
  const service:any=new ArchivadoRuntimeService(
   {get:()=> 'true'} as any,
   {} as any,
   {} as any
  );

  const events:string[]=[];

  const admission=jest.spyOn(service,'permitido')
   .mockResolvedValue(true);

  const p3=jest.fn(async(id:number)=>{
   events.push(`P3:${id}`);
   return 'SIN_TRABAJO' as const;
  });

  const build=jest.spyOn(service,'construirEjecutor')
   .mockResolvedValue({procesarReservaExacta:p3});

  const p5=jest.spyOn(service,'procesarDistribucionScoped')
   .mockImplementation(async(...args:unknown[])=>{
    events.push(`P5:${String(args[1])}`);
    return{resultado:'DISTRIBUCION_VERIFICADA'};
   });

  const context=jest.spyOn(service,'procesarContexto')
   .mockRejectedValue(new Error('UNEXPECTED_CONTEXT'));

  const summary=jest.spyOn(service,'resumenScope')
   .mockRejectedValue(new Error('UNEXPECTED_SUMMARY'));

  const planning=jest.spyOn(service,'planificarDistribucionesConfirmadas')
   .mockRejectedValue(new Error('UNEXPECTED_PLANNING'));

  function noBroadEffects(){
   expect(context).not.toHaveBeenCalled();
   expect(summary).not.toHaveBeenCalled();
   expect(planning).not.toHaveBeenCalled();
   expect(sql.unsafe).not.toHaveBeenCalled();
   expect(sql.reserve).not.toHaveBeenCalled();
   expect(sql.begin).not.toHaveBeenCalled();
  }

  return{service,events,p3,p5,build,admission,noBroadEffects};
 }

 beforeEach(()=>jest.clearAllMocks());
 afterEach(()=>jest.restoreAllMocks());

 it('executes one exact P3 for three P5 of the same reservation',
 async()=>{
  const h=fixture();

  await h.service.despacharDistribucionesFocales([
   obligation(p5a),
   obligation(p5c,'A','COPIA'),
   obligation(p5d,'A','COPIA')
  ]);

  expect(h.p3).toHaveBeenCalledTimes(1);
  expect(h.p3).toHaveBeenCalledWith(
   245,885,924,'BBTEC',1,883,1
  );

  expect(h.build).toHaveBeenCalledWith(
   {
    empresa:'BBTEC',
    clienteId:1,
    expedienteId:883,
    actorId:5,
    workspaceId:10
   },
   {
    id:245,
    archivoId:885,
    documentoId:924,
    version:1,
    autorizado:true
   }
  );

  expect(h.p5).toHaveBeenCalledTimes(3);

  expect(h.events).toEqual([
   'P3:245',
   `P5:${p5a}`,
   `P5:${p5c}`,
   `P5:${p5d}`
  ]);

  h.noBroadEffects();
 });

 it('keeps different permanent reservations independent',async()=>{
  const h=fixture();

  await h.service.despacharDistribucionesFocales([
   obligation(p5a),
   obligation(p5b,'B','COPIA')
  ]);

  expect(h.p3).toHaveBeenCalledTimes(2);

  expect(h.p3).toHaveBeenNthCalledWith(
   1,245,885,924,'BBTEC',1,883,1
  );

  expect(h.p3).toHaveBeenNthCalledWith(
   2,244,884,923,'BBTEC',1,883,1
  );

  expect(h.p5).toHaveBeenNthCalledWith(
   2,
   {
    empresa:'BBTEC',
    clienteId:1,
    expedienteId:883,
    actorId:4,
    workspaceId:8
   },
   p5b
  );

  h.noBroadEffects();
 });

 it('delegates completed DIRECTA and COPIA without skipping either',
 async()=>{
  const h=fixture();

  await h.service.despacharDistribucionesFocales([
   obligation(p5a),
   obligation(p5c,'A','COPIA')
  ]);

  expect(h.p3).toHaveBeenCalledTimes(1);
  expect(h.p5).toHaveBeenCalledTimes(2);

  expect(h.p5).toHaveBeenNthCalledWith(
   1,expect.objectContaining({actorId:5}),p5a
  );

  expect(h.p5).toHaveBeenNthCalledWith(
   2,expect.objectContaining({actorId:5}),p5c
  );

  h.noBroadEffects();
 });

 it('all inactive P5 avoid P3 but retain institutional evaluation',
 async()=>{
  const h=fixture();

  await h.service.despacharDistribucionesFocales([
   obligation(p5a,'A','DIRECTA',false),
   obligation(p5c,'A','COPIA',false)
  ]);

  expect(h.admission).not.toHaveBeenCalled();
  expect(h.build).not.toHaveBeenCalled();
  expect(h.p3).not.toHaveBeenCalled();
  expect(h.p5).toHaveBeenCalledTimes(2);

  expect(h.events).toEqual([
   `P5:${p5a}`,`P5:${p5c}`
  ]);

  h.noBroadEffects();
 });

 it('mixed active and inactive obligations trigger P3 only once',
 async()=>{
  const h=fixture();

  await h.service.despacharDistribucionesFocales([
   obligation(p5a,'A','DIRECTA',false),
   obligation(p5c,'A','COPIA',true)
  ]);

  expect(h.p3).toHaveBeenCalledTimes(1);
  expect(h.p5).toHaveBeenCalledTimes(2);

  expect(h.events).toEqual([
   'P3:245',`P5:${p5a}`,`P5:${p5c}`
  ]);

  h.noBroadEffects();
 });

 it('rejects a malformed later identity before any physical delegation',
 async()=>{
  const h=fixture();

  const invalid=obligation(p5b,'B','COPIA');
  invalid.origen.id=Number.MAX_SAFE_INTEGER+1;

  await expect(
   h.service.despacharDistribucionesFocales([
    obligation(p5a),invalid
   ])
  ).rejects.toThrow(
   'NM_DESPACHO_FOCAL_IDENTIDAD_NO_ACREDITADA'
  );

  expect(h.build).not.toHaveBeenCalled();
  expect(h.p3).not.toHaveBeenCalled();
  expect(h.p5).not.toHaveBeenCalled();

  h.noBroadEffects();
 });

 it('rejects incompatible snapshots of the same permanent reservation',
 async()=>{
  const h=fixture();

  const invalid=obligation(p5c,'A','COPIA');
  invalid.origen.sha256='b'.repeat(64);

  await expect(
   h.service.despacharDistribucionesFocales([
    obligation(p5a),invalid
   ])
  ).rejects.toThrow(
   'NM_DESPACHO_FOCAL_RESERVA_INCOMPATIBLE'
  );

  expect(h.build).not.toHaveBeenCalled();
  expect(h.p3).not.toHaveBeenCalled();
  expect(h.p5).not.toHaveBeenCalled();

  h.noBroadEffects();
 });

 it('a failed P3 never dispatches its P5 or substitutes another origin',
 async()=>{
  const h=fixture();

  h.p3.mockRejectedValueOnce(new Error('P3_FAILURE'));

  await h.service.despacharDistribucionesFocales([
   obligation(p5a),
   obligation(p5c,'A','COPIA'),
   obligation(p5b,'B','COPIA')
  ]);

  expect(h.p3).toHaveBeenCalledTimes(2);
  expect(h.p5).toHaveBeenCalledTimes(1);

  expect(h.p5).toHaveBeenCalledWith(
   expect.objectContaining({
    actorId:4,workspaceId:8
   }),
   p5b
  );

  h.noBroadEffects();
 });

 it('a failed P5 preserves independent obligations without replanning',
 async()=>{
  const h=fixture();

  h.p5.mockRejectedValueOnce(new Error('P5_FAILURE'));

  await h.service.despacharDistribucionesFocales([
   obligation(p5a),
   obligation(p5c,'A','COPIA'),
   obligation(p5b,'B','COPIA')
  ]);

  expect(h.p3).toHaveBeenCalledTimes(2);
  expect(h.p5).toHaveBeenCalledTimes(3);

  expect(h.p5).toHaveBeenNthCalledWith(
   2,expect.objectContaining({actorId:5}),p5c
  );

  expect(h.p5).toHaveBeenNthCalledWith(
   3,expect.objectContaining({actorId:4}),p5b
  );

  h.noBroadEffects();
 });

 it('an empty authorized batch never initiates physical work',
 async()=>{
  const h=fixture();

  await h.service.despacharDistribucionesFocales([]);

  expect(h.build).not.toHaveBeenCalled();
  expect(h.p3).not.toHaveBeenCalled();
  expect(h.p5).not.toHaveBeenCalled();

  h.noBroadEffects();
 });

 it('D11 treats SIN_TRABAJO as neutral and delegates P5 evaluation',
 async()=>{
  const h=fixture();
  const o=obligation(p5a);


  await h.service.despacharDistribucionesFocales([o]);

  expect(h.admission).toHaveBeenCalledTimes(1);
  expect(h.admission).toHaveBeenCalledWith(o.origen);
  expect(h.p3).toHaveBeenCalledTimes(1);
  expect(h.p5).toHaveBeenCalledTimes(1);
  expect(h.events).toEqual(['P3:245',`P5:${p5a}`]);

  h.noBroadEffects();
 });

 it('D11 does not infer NAS availability from a normal P3 return',
 async()=>{
  const h=fixture();
  const o=obligation(p5a);
  o.origen.nas_estado='PENDIENTE';

  h.p5.mockResolvedValueOnce({
   resultado:'DIRECTA_NO_DISPONIBLE'
  });

  await h.service.despacharDistribucionesFocales([o]);

  expect(h.p3).toHaveBeenCalledTimes(1);
  expect(h.p5).toHaveBeenCalledTimes(1);
  expect(o.origen.nas_estado).toBe('PENDIENTE');

  h.noBroadEffects();
 });

 it('D12 rejects P3 admission but evaluates existing verified custody P5',
 async()=>{
  const h=fixture();
  const o=obligation(p5a);

  h.admission.mockResolvedValueOnce(false);

  await h.service.despacharDistribucionesFocales([o]);

  expect(h.admission).toHaveBeenCalledWith(o.origen);
  expect(h.build).not.toHaveBeenCalled();
  expect(h.p3).not.toHaveBeenCalled();
  expect(h.p5).toHaveBeenCalledTimes(1);
  expect(h.events).toEqual([`P5:${p5a}`]);

  h.noBroadEffects();
 });

 it('D12 rejected P3 admission does not certify pending NAS',
 async()=>{
  const h=fixture();
  const o=obligation(p5a);
  o.origen.nas_estado='PENDIENTE';

  h.admission.mockResolvedValueOnce(false);
  h.p5.mockResolvedValueOnce({
   resultado:'DIRECTA_NO_DISPONIBLE'
  });

  await h.service.despacharDistribucionesFocales([o]);

  expect(h.build).not.toHaveBeenCalled();
  expect(h.p3).not.toHaveBeenCalled();
  expect(h.p5).toHaveBeenCalledTimes(1);
  expect(o.origen.nas_estado).toBe('PENDIENTE');

  h.noBroadEffects();
 });

 it('D12 preserves actual institutional DEV exclusion for file 546',
 async()=>{
  const h=fixture();
  const o=obligation(p5a);

  o.actor.archivoId=546;
  o.origen.archivo_id=546;
  o.distribucion.archivo_id=546;

  // Restore the real institutional admission method.
  h.admission.mockRestore();

  const nativeAdmission=jest.spyOn(h.service,'permitido');
  const eligibility=jest.spyOn(h.service,'nuevoAutorizado');

  await h.service.despacharDistribucionesFocales([o]);

  expect(nativeAdmission).toHaveBeenCalledWith(o.origen);
  expect(eligibility).not.toHaveBeenCalled();
  expect(h.build).not.toHaveBeenCalled();
  expect(h.p3).not.toHaveBeenCalled();
  expect(h.p5).toHaveBeenCalledTimes(1);

  h.noBroadEffects();
 });

 it('D12 admission exception isolates its reservation before physical work',
 async()=>{
  const h=fixture();

  h.admission.mockRejectedValueOnce(
   new Error('P3_ADMISSION_UNCERTAIN')
  );

  await h.service.despacharDistribucionesFocales([
   obligation(p5a),
   obligation(p5c,'A','COPIA'),
   obligation(p5b,'B','COPIA')
  ]);

  expect(h.admission).toHaveBeenCalledTimes(2);
  expect(h.p3).toHaveBeenCalledTimes(1);
  expect(h.p3).toHaveBeenCalledWith(
   244,884,923,'BBTEC',1,883,1
  );
  expect(h.p5).toHaveBeenCalledTimes(1);
  expect(h.events).toEqual(['P3:244',`P5:${p5b}`]);

  h.noBroadEffects();
 });

 it('D12 evaluates admission once for multiple active P5 of one reserve',
 async()=>{
  const h=fixture();

  await h.service.despacharDistribucionesFocales([
   obligation(p5a),
   obligation(p5c,'A','COPIA'),
   obligation(p5d,'A','COPIA')
  ]);

  expect(h.admission).toHaveBeenCalledTimes(1);
  expect(h.p3).toHaveBeenCalledTimes(1);
  expect(h.p5).toHaveBeenCalledTimes(3);

  h.noBroadEffects();
 });


 it('integrated focal entry authorizes the entire batch before P3/P5',
 async()=>{
  const h=fixture();
  const a=obligation(p5a);
  const b=obligation(p5b,'B','COPIA');

  jest.spyOn(h.service,'automaticoHabilitado')
   .mockReturnValue(true);

  const authorization=jest.spyOn(
   h.service,'autorizarDistribucionesFocales'
  ).mockImplementation(async()=>{
   h.events.push('AUTHORIZATION_COMPLETE');
   return[a,b];
  });

  await h.service.procesarDocumentosConfirmados(
   [924,923],[885,884],[a.actor,b.actor]
  );

  expect(authorization).toHaveBeenCalledTimes(1);
  expect(authorization).toHaveBeenCalledWith([
   a.actor,b.actor
  ]);

  expect(h.events).toEqual([
   'AUTHORIZATION_COMPLETE',
   'P3:245',`P5:${p5a}`,
   'P3:244',`P5:${p5b}`
  ]);

  h.noBroadEffects();
 });

 it('integrated focal entry never dispatches a rejected batch',
 async()=>{
  const h=fixture();
  const a=obligation(p5a);
  const b=obligation(p5b,'B','COPIA');

  jest.spyOn(h.service,'automaticoHabilitado')
   .mockReturnValue(true);

  jest.spyOn(
   h.service,'autorizarDistribucionesFocales'
  ).mockRejectedValue(
   new Error('FOCAL_AUTHORIZATION_REJECTED')
  );

  await expect(
   h.service.procesarDocumentosConfirmados(
    [924,923],[885,884],[a.actor,b.actor]
   )
  ).rejects.toThrow('FOCAL_AUTHORIZATION_REJECTED');

  expect(h.admission).not.toHaveBeenCalled();
  expect(h.build).not.toHaveBeenCalled();
  expect(h.p3).not.toHaveBeenCalled();
  expect(h.p5).not.toHaveBeenCalled();

  h.noBroadEffects();
 });

});
