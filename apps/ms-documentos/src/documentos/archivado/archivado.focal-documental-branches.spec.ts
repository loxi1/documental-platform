jest.mock('@documental/database',()=>({sql:{}}));

import {ArchivadoDocumentalService}
 from './archivado-documental.service';
import {ArchivadoRepository}
 from './archivado.repository';

describe('Focal documental hook branch matrix',()=>{

 const doc=91001;
 const file=91002;
 const actor=5;
 const workspace=10;

 const id='af655bf0-dec2-43f2-b10d-dae1dbd907ed';
 const id2='5c3def98-d8d9-4503-82ed-3a2bd69e88d8';

 type Branch='BOUND'|'RESERVED'|'MATERIALIZE'|'NEW';

 afterEach(()=>jest.restoreAllMocks());

 function fixture(branch:Branch){

  const events:string[]=[];

  const row:any={
   id:file,
   documento_id:doc,
   version:1,
   nm_contrato:false,
   tipo_documental:'OC',
   numero:'001',
   empresa_codigo:'BBTEC',
   cliente_destino_id:1,
   expediente_id:91003,
   workspace_id:workspace,
   storage_provider:'r2',
   storage_bucket:'synthetic-dev',
   storage_key:'documentos/2026/12/BBTEC/candidate.pdf',
   hash_sha256:'a'.repeat(64),
   bytes:726,
   documento_mime:'application/pdf',
   fecha_emision_documental:'2026-12-16',
   origen_archivo:'SYNTHETIC_TEST',
   documento_metadata:{},
   metadata:{}
  };

  if(branch==='RESERVED'){
   row.metadata.archivadoReserva={
    reservaId:'280deb75-5a72-873e-a7ad-066cc0e709fa'
   };
  }

  if(branch==='MATERIALIZE')
   row.metadata.archivadoNuevo=true;

  const tx={
   unsafe:jest.fn(async(q:string,_v:any[])=>{
    if(q.startsWith('SELECT f.*')){
     events.push('SELECT');
     return [row];
    }

    if(q.includes('SELECT id FROM documentos.archivados_documentales')
      &&q.includes('confirmado_en IS NOT NULL')){
     events.push('BOUND_CHECK');
     return branch==='BOUND'?[{id:91004}]:[];
    }

    if(q.includes('archivadoBloqueo')){
     events.push('BLOCK');
     return [];
    }

    throw new Error('UNEXPECTED_SQL:'+q);
   })
  };

  const config={
   get:(k:string)=>{
    if(k==='R2_NAS_ARCHIVE_ENABLED')return 'true';
    if(k==='R2_ACCOUNT_ID')return 'a'.repeat(32);
    if(k==='R2_NAS_DESTINATION')return 'SYNOLOGY_DEV';
    return undefined;
   }
  };

  const collector={
   registrar:jest.fn(()=>{
    events.push('REGISTER');
   })
  };

  const material={
   ejecutar:jest.fn(async(..._args:any[])=>{
    events.push('MATERIALIZE');
   })
  };

  const reserve=jest.spyOn(
   ArchivadoRepository.prototype,'reservar'
  ).mockImplementation(async()=>{
   events.push('RESERVE');
   return undefined as any;
  });

  const confirm=jest.spyOn(
   ArchivadoRepository.prototype,'confirmar'
  ).mockImplementation(async()=>{
   events.push('CONFIRM');
   return undefined as any;
  });

  const ordinary=jest.spyOn(
   ArchivadoRepository.prototype,'planificarDocumentoNm'
  ).mockImplementation(async()=>{
   events.push('ORDINARY_PLAN');
   return [id2];
  });

  const reconcile=jest.fn(
   async(_d:number,_f:number,_v:number)=>{
    events.push('RECONCILE');
    return [id.toUpperCase(),id2,id];
   }
  );

  const service=new ArchivadoDocumentalService(
   config as any,collector as any,material as any
  );

  const run=()=>service.registrarDocumentoConfirmado(
   tx as any,doc,actor,
   'REGULARIZACION_VERSION_FOCAL',
   file,workspace,
   'ARCHIVO_EXACTO','ARCHIVO_EXACTO',
   reconcile
  );

  return {
   row,tx,events,collector,material,
   reserve,confirm,ordinary,reconcile,service,run
  };
 }

 const branches:Array<{
  branch:Branch;
  expected:string[];
 }>= [
  {
   branch:'BOUND',
   expected:['SELECT','BOUND_CHECK','RECONCILE','REGISTER']
  },
  {
   branch:'RESERVED',
   expected:['SELECT','BOUND_CHECK','CONFIRM','RECONCILE','REGISTER']
  },
  {
   branch:'MATERIALIZE',
   expected:['SELECT','BOUND_CHECK','MATERIALIZE','RECONCILE','REGISTER']
  },
  {
   branch:'NEW',
   expected:['SELECT','BOUND_CHECK','RESERVE','CONFIRM','RECONCILE','REGISTER']
  }
 ];

 test.each(branches)(
  'B01 positive focal branch $branch',
  async({branch,expected})=>{
   const h=fixture(branch);

   await h.run();

   expect(h.events).toEqual(expected);
   expect(h.reconcile).toHaveBeenCalledTimes(1);
   expect(h.reconcile).toHaveBeenCalledWith(doc,file,1);

   expect(h.ordinary).not.toHaveBeenCalled();

   expect(h.collector.registrar).toHaveBeenCalledTimes(1);
   expect(h.collector.registrar).toHaveBeenCalledWith(
    doc,file,{
     actorId:actor,
     workspaceId:workspace,
     modalidadDespacho:'ARCHIVO_EXACTO',
     distribucionIds:[id,id2].sort()
    }
   );

   expect(h.reserve).toHaveBeenCalledTimes(
    branch==='NEW'?1:0
   );

   expect(h.confirm).toHaveBeenCalledTimes(
    ['NEW','RESERVED'].includes(branch)?1:0
   );

   expect(h.material.ejecutar).toHaveBeenCalledTimes(
    branch==='MATERIALIZE'?1:0
   );

   if(branch==='MATERIALIZE'){
    expect(h.material.ejecutar.mock.calls[0][0]).toBe(h.tx);
    expect(h.material.ejecutar.mock.calls[0][1]).toBe(h.row);
   }
  }
 );

 test.each(branches)(
  'B02 reconciliation failure prevents registration: $branch',
  async({branch})=>{
   const h=fixture(branch);

   h.reconcile.mockRejectedValueOnce(
    new Error('FOCAL_RECONCILIATION_REJECTED')
   );

   await expect(h.run()).rejects.toThrow(
    'FOCAL_RECONCILIATION_REJECTED'
   );

   expect(h.collector.registrar).not.toHaveBeenCalled();
   expect(h.ordinary).not.toHaveBeenCalled();
  }
 );

 test.each([
  {ids:[]},
  {ids:['invalid-uuid']},
  {ids:[id,'invalid-uuid']}
 ])('B03 malformed or empty obligations $ids',async({ids})=>{
  const h=fixture('BOUND');

  h.reconcile.mockResolvedValueOnce(ids);

  await expect(h.run()).rejects.toThrow(
   'ARCHIVADO_RECONCILIACION_FOCAL_OBLIGACIONES'
  );

  expect(h.collector.registrar).not.toHaveBeenCalled();
  expect(h.ordinary).not.toHaveBeenCalled();
 });

 test('B04 blocked identity cannot silently succeed',async()=>{
  const h=fixture('NEW');

  h.row.storage_key='invalid/path.pdf';

  await expect(h.run()).rejects.toThrow(
   'ARCHIVADO_RECONCILIACION_FOCAL_INCOMPLETA'
  );

  expect(h.events).toEqual([
   'SELECT','BOUND_CHECK','BLOCK'
  ]);

  expect(h.reconcile).not.toHaveBeenCalled();
  expect(h.collector.registrar).not.toHaveBeenCalled();
  expect(h.reserve).not.toHaveBeenCalled();
  expect(h.confirm).not.toHaveBeenCalled();
  expect(h.material.ejecutar).not.toHaveBeenCalled();
 });

 test('B05 ordinary replay retains exact planning without focal dispatch',async()=>{
  const h=fixture('BOUND');

  await h.service.registrarDocumentoConfirmado(
   h.tx as any,doc,actor,
   'VERSION_REPLAY',file,workspace
  );

  expect(h.events).toEqual([
   'SELECT','BOUND_CHECK','ORDINARY_PLAN','REGISTER'
  ]);

  expect(h.ordinary).toHaveBeenCalledWith(
   doc,actor,workspace,file
  );

  expect(h.reconcile).not.toHaveBeenCalled();

  expect(h.collector.registrar).toHaveBeenCalledWith(
   doc,file,{actorId:actor,workspaceId:workspace}
  );
 });

 test('B06 audit origin alone cannot activate focal dispatch',async()=>{
  const h=fixture('BOUND');

  await h.service.registrarDocumentoConfirmado(
   h.tx as any,doc,actor,
   'REGULARIZACION_VERSION_FOCAL',file,workspace
  );

  expect(h.ordinary).toHaveBeenCalledWith(
   doc,actor,workspace
  );

  expect(h.reconcile).not.toHaveBeenCalled();

  expect(h.collector.registrar).toHaveBeenCalledWith(
   doc,file,{actorId:actor,workspaceId:workspace}
  );
 });

 test('B07 materializer failure prevents reconciliation',async()=>{
  const h=fixture('MATERIALIZE');

  h.material.ejecutar.mockRejectedValueOnce(
   new Error('MATERIALIZATION_FAILED')
  );

  await expect(h.run()).rejects.toThrow(
   'MATERIALIZATION_FAILED'
  );

  expect(h.reconcile).not.toHaveBeenCalled();
  expect(h.collector.registrar).not.toHaveBeenCalled();
  expect(h.ordinary).not.toHaveBeenCalled();
 });

});
