import { ArchivadoDocumentalService } from './archivado-documental.service';

describe('ArchivadoDocumentalService focal hook guards',()=>{

 const documentoId=924;
 const archivoId=887;
 const actorId=5;
 const workspaceId=10;

 function fixture(enabled=true,collector=true){
  const config={
   get:jest.fn((key:string)=>{
    if(key==='R2_NAS_ARCHIVE_ENABLED')
     return enabled?'true':'false';
    return undefined;
   })
  };

  const postcommit={
   registrar:jest.fn()
  };

  const materializacion={
   ejecutar:jest.fn(),
   conSesion:jest.fn()
  };

  const service=new ArchivadoDocumentalService(
   config as any,
   collector?postcommit as any:undefined,
   materializacion as any
  );

  const tx={
   unsafe:jest.fn(async()=>[])
  };

  const reconcile=jest.fn(async()=>[
   'af655bf0-dec2-43f2-b10d-dae1dbd907ed'
  ]);

  return {
   service,tx,postcommit,materializacion,reconcile
  };
 }

 function focal(h:ReturnType<typeof fixture>,
   callback=h.reconcile){
  return h.service.registrarDocumentoConfirmado(
   h.tx as any,
   documentoId,actorId,
   'REGULARIZACION_VERSION_FOCAL',
   archivoId,workspaceId,
   'ARCHIVO_EXACTO','ARCHIVO_EXACTO',
   callback
  );
 }

 function noEffects(h:ReturnType<typeof fixture>){
  expect(h.tx.unsafe).not.toHaveBeenCalled();
  expect(h.reconcile).not.toHaveBeenCalled();
  expect(h.postcommit.registrar).not.toHaveBeenCalled();
  expect(h.materializacion.ejecutar).not.toHaveBeenCalled();
 }

 test('H01 focal disabled rejects before ordinary return',async()=>{
  const h=fixture(false);

  await expect(focal(h)).rejects.toThrow(
   'ARCHIVADO_RECONCILIACION_FOCAL_REQUERIDA'
  );

  noEffects(h);
 });

 test('H02 focal without collector rejects before SQL',async()=>{
  const h=fixture(true,false);

  await expect(focal(h)).rejects.toThrow(
   'ARCHIVADO_RECONCILIACION_FOCAL_REQUERIDA'
  );

  noEffects(h);
 });

 test('H03 focal without callback rejects before SQL',async()=>{
  const h=fixture();

  await expect(
   h.service.registrarDocumentoConfirmado(
    h.tx as any,documentoId,actorId,
    'REGULARIZACION_VERSION_FOCAL',
    archivoId,workspaceId,
    'ARCHIVO_EXACTO','ARCHIVO_EXACTO'
   )
  ).rejects.toThrow(
   'ARCHIVADO_RECONCILIACION_FOCAL_REQUERIDA'
  );

  noEffects(h);
 });

 test('H04 ordinary callback is incompatible',async()=>{
  const h=fixture();

  await expect(
   h.service.registrarDocumentoConfirmado(
    h.tx as any,documentoId,actorId,
    'VERSION_ACEPTADA',
    archivoId,workspaceId,
    'ARCHIVO_EXACTO','ORDINARIO',h.reconcile
   )
  ).rejects.toThrow(
   'ARCHIVADO_RECONCILIACION_FOCAL_INCOMPATIBLE'
  );

  noEffects(h);
 });

 test.each([
  'VERSION_ACEPTADA',
  'VERSION_REPLAY',
  'REGULARIZACION_VERSION_FOCAL'
 ])('H05 ordinary disabled remains no-op: %s',async origen=>{
  const h=fixture(false);

  await expect(
   h.service.registrarDocumentoConfirmado(
    h.tx as any,documentoId,actorId,
    origen,archivoId,workspaceId
   )
  ).resolves.toBeUndefined();

  noEffects(h);
 });

 test.each([
  [0,actorId,workspaceId],
  [archivoId,0,workspaceId],
  [archivoId,actorId,0],
  [1.5,actorId,workspaceId],
  [archivoId,actorId,Number.MAX_SAFE_INTEGER+1]
 ])('H06 invalid focal identity %j',async(file,actor,workspace)=>{
  const h=fixture();

  await expect(
   h.service.registrarDocumentoConfirmado(
    h.tx as any,documentoId,actor,
    'REGULARIZACION_VERSION_FOCAL',
    file,workspace,
    'ARCHIVO_EXACTO','ARCHIVO_EXACTO',
    h.reconcile
   )
  ).rejects.toThrow(
   'ARCHIVADO_DESPACHO_FOCAL_INVALIDO'
  );

  noEffects(h);
 });

 test('H07 focal with document-wide planning rejects',async()=>{
  const h=fixture();

  await expect(
   h.service.registrarDocumentoConfirmado(
    h.tx as any,documentoId,actorId,
    'REGULARIZACION_VERSION_FOCAL',
    archivoId,workspaceId,
    'DOCUMENTO','ARCHIVO_EXACTO',h.reconcile
   )
  ).rejects.toThrow(
   'ARCHIVADO_DESPACHO_FOCAL_INVALIDO'
  );

  noEffects(h);
 });

 test('H08 empty selection fails final focal postcondition',async()=>{
  const h=fixture();

  await expect(focal(h)).rejects.toThrow(
   'ARCHIVADO_RECONCILIACION_FOCAL_INCOMPLETA'
  );

  expect(h.tx.unsafe).toHaveBeenCalled();
  expect(h.reconcile).not.toHaveBeenCalled();
  expect(h.postcommit.registrar).not.toHaveBeenCalled();
  expect(h.materializacion.ejecutar).not.toHaveBeenCalled();
 });

 test('H09 empty ordinary selection preserves historical no-op',async()=>{
  const h=fixture();

  await expect(
   h.service.registrarDocumentoConfirmado(
    h.tx as any,documentoId,actorId,
    'VERSION_REPLAY',archivoId,workspaceId
   )
  ).resolves.toBeUndefined();

  expect(h.tx.unsafe).toHaveBeenCalled();
  expect(h.reconcile).not.toHaveBeenCalled();
  expect(h.postcommit.registrar).not.toHaveBeenCalled();
  expect(h.materializacion.ejecutar).not.toHaveBeenCalled();
 });

});
