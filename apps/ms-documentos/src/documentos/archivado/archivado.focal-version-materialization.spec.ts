jest.mock('@documental/database',()=>({sql:{reserve:jest.fn()}}));
import {sql} from '@documental/database';
import {ArchivadoMaterializacionService} from './archivado-materializacion.service';
import {ArchivadoRepository} from './archivado.repository';
import {ArchivadoDocumentalService} from './archivado-documental.service';

describe('Focal phased institutional materializer (all physical calls mocked)',()=>{
 afterEach(()=>jest.restoreAllMocks());
 const path='documentos/2026/12/BBTEC/OC_001__V2.pdf';
 function fixture(){
  const events:string[]=[],objects=new Set<string>();let b=false,a=false;
  const h={unlock:true,rejectVerify:false,rejectFinal:false,rejectAuthAt:0,authCount:0,group:4};
  const session={release:jest.fn(()=>events.push('SESSION_RELEASE')),unsafe:jest.fn(async(q:string)=>{
   if(q==='BEGIN'){expect(b).toBe(false);b=true;events.push('B_BEGIN');return Object.assign([],{command:'BEGIN'});}
   if(q==='COMMIT'||q==='ROLLBACK'){b=false;events.push('B_'+q);return Object.assign([],{command:q});}
   if(q.includes('SELECT d.id,d.nm_contrato')){expect(b).toBe(true);return [{id:91001,nm_contrato:false}];}
   if(q.startsWith('SELECT pg_try')){expect(b).toBe(false);events.push('LOCK');return [{locked:true}];}
   if(q.startsWith('SELECT pg_advisory_unlock')){events.push('UNLOCK');return [{pg_advisory_unlock:h.unlock}];}
   if(q.includes('SELECT a.reserva_id'))return [];
   throw new Error('UNEXPECTED_B_QUERY');
  })};
  (sql.reserve as jest.Mock).mockResolvedValue(session);
  const storage={statObject:jest.fn(async()=>{expect(a||b).toBe(false);events.push('STAT');return {exists:objects.has(path)};}),
   copyObject:jest.fn(async()=>{expect(a||b).toBe(false);events.push('COPY');objects.add(path);}),
   verifyExistingObject:jest.fn(async()=>{expect(a||b).toBe(false);events.push('VERIFY');if(h.rejectVerify)throw new Error('INTEGRITY');})};
  const config={get:(k:string)=>({R2_ACCOUNT_ID:'dev-account',R2_NAS_DESTINATION:'SYNOLOGY_DEV',R2_NAS_ARCHIVE_ENABLED:'true'}[k])};
  const service=new ArchivadoMaterializacionService(config as any,storage as any);
  const custody=jest.spyOn(service as any,'custodiaFacturaNm').mockImplementation(async()=>{expect(b).toBe(true);return h.group;});
  const reserve=jest.spyOn(ArchivadoRepository.prototype,'reservar').mockImplementation(async()=>{expect(b).toBe(true);expect(a).toBe(false);events.push('DURABLE_RESERVE');return 'RESERVADO';});
  const confirm=jest.spyOn(ArchivadoRepository.prototype,'confirmar').mockImplementation(async()=>{expect(a).toBe(true);expect(b).toBe(false);events.push('CONFIRM');});
  const f={id:91002,documento_id:91001,version:2,nm_contrato:false,tipo_documental:'FACTURA',origen_archivo:'upload_version_candidata',
   documento_mime:'application/pdf',storage_provider:'r2',storage_bucket:'synthetic-dev',storage_key:'candidate.pdf',empresa_codigo:'BBTEC',
   cliente_destino_id:1,expediente_id:33,workspace_id:999,creado_por:4,bytes:726,hash_sha256:'a'.repeat(64)};
  const revalidate=jest.fn(async(tx:any)=>{expect(tx).toBe(session);expect(b).toBe(true);events.push('AUTHORIZE');
   if(++h.authCount===h.rejectAuthAt)throw new Error('REVOKED');});
  const tx={unsafe:jest.fn(async()=>{expect(a).toBe(true);expect(b).toBe(false);events.push('APPLY_SQL');return [{id:f.id}];})};
  const work=jest.fn(async(plan:any)=>{
   expect(b).toBe(false);events.push('A_BEGIN');a=true;
   try{await service.aplicarVersionAceptadaFocal(tx,plan);if(h.rejectFinal)throw new Error('A_ROLLBACK');events.push('A_COMMIT');}
   finally{a=false;}
  });
  const run=()=>service.conVersionAceptadaFocal(f,{rutaRelativa:path,regla:'R1'},{anio:2026,mes:12},
   {actorId:5,workspaceId:10},revalidate,work);
  return {h,service,session,storage,reserve,confirm,work,revalidate,events,objects,run,f,custody};
 }
 test('durable authorization/reservation commits before I/O; final pointers/P3 share caller transaction',async()=>{
  const x=fixture();await x.run();
  expect(x.revalidate).toHaveBeenCalledTimes(2);expect(x.reserve).toHaveBeenCalledTimes(1);
  expect(x.storage.copyObject).toHaveBeenCalledTimes(1);expect(x.storage.verifyExistingObject).toHaveBeenCalledTimes(1);
  expect(x.events.indexOf('DURABLE_RESERVE')).toBeLessThan(x.events.indexOf('COPY'));
  expect(x.events.lastIndexOf('B_COMMIT')).toBeLessThan(x.events.indexOf('COPY'));
  expect(x.events.indexOf('VERIFY')).toBeLessThan(x.events.indexOf('A_BEGIN'));
  expect(x.events.indexOf('A_COMMIT')).toBeLessThan(x.events.indexOf('UNLOCK'));
  expect(x.events.at(-1)).toBe('SESSION_RELEASE');
 });
 test('revalidation failure before permanent reserve prevents all physical I/O',async()=>{
  const x=fixture();x.h.rejectAuthAt=2;await expect(x.run()).rejects.toThrow('REVOKED');
  expect(x.reserve).not.toHaveBeenCalled();expect(x.storage.statObject).not.toHaveBeenCalled();expect(x.work).not.toHaveBeenCalled();
 });
 test('physical integrity failure preserves durable reservation and never enters final transaction',async()=>{
  const x=fixture();x.h.rejectVerify=true;await expect(x.run()).rejects.toThrow('INTEGRITY');
  expect(x.reserve).toHaveBeenCalledTimes(1);expect(x.work).not.toHaveBeenCalled();expect(x.confirm).not.toHaveBeenCalled();
 });
 test('SQL rollback keeps physical object/durable ownership; replay verifies without another COPY',async()=>{
  const x=fixture();x.h.rejectFinal=true;await expect(x.run()).rejects.toThrow('A_ROLLBACK');
  expect(x.objects.has(path)).toBe(true);x.h.rejectFinal=false;await x.run();
  expect(x.storage.copyObject).toHaveBeenCalledTimes(1);expect(x.storage.verifyExistingObject).toHaveBeenCalledTimes(3);
  expect(x.reserve.mock.calls[0][0].reservaId).toBe(x.reserve.mock.calls[1][0].reservaId);
 });
 test('unaccredited unlock retains session and rejects success; no automatic release/reuse',async()=>{
  const x=fixture();x.h.unlock=false;await expect(x.run()).rejects.toThrow('LIBERACION_INCIERTA');
  expect(x.session.release).not.toHaveBeenCalled();await expect(x.run()).rejects.toThrow('CONEXION_RETENIDA');
 });
 test('native missing custody is rejected; no native reclassification or alternate materializer',async()=>{
  const x=fixture();x.f.nm_contrato=true;await expect(x.run()).rejects.toThrow('COORDINADOR_REQUERIDO');
  expect(x.reserve).not.toHaveBeenCalled();expect(x.storage.statObject).not.toHaveBeenCalled();
 });
 test('original period/nomenclature reused; another uploader workspace is not substituted',async()=>{
  const x=fixture();const documental=new ArchivadoDocumentalService({get:(k:string)=>k==='R2_NAS_ARCHIVE_ENABLED'?'true':undefined} as any,undefined,x.service);
  const proof:any={f:{...x.f,metadata:{archivadoNuevo:true}},original:{expediente_id:33,ruta_original:'documentos/2026/12/BBTEC/OC_001__FACTURA_F001-9_20100246172.pdf'}};
  const prep=jest.spyOn(x.service,'conVersionAceptadaFocal').mockResolvedValue(undefined);
  await documental.conMaterializacionVersionFocal(proof,{actorId:5,workspaceId:10},x.revalidate,x.work);
  expect(prep.mock.calls[0][0].workspace_id).toBe(999);
  expect(prep.mock.calls[0][1].rutaRelativa).toBe('documentos/2026/12/BBTEC/OC_001__FACTURA_F001-9_20100246172__V2.pdf');
 });
 test.each(['BOUND','RESERVED','NEW'] as const)('preparation %s leaves physical work to existing custody/confirmation path',async branch=>{
  const x=fixture();const d=new ArchivadoDocumentalService({get:(k:string)=>k==='R2_NAS_ARCHIVE_ENABLED'?'true':undefined} as any,undefined,x.service);
  const proof:any={f:{...x.f,custodias_confirmadas:branch==='BOUND'?1:0,metadata:branch==='RESERVED'?{archivadoReserva:{reservaId:'existing'}}:{}},original:{expediente_id:33}};
  const work=jest.fn();await d.conMaterializacionVersionFocal(proof,{actorId:5,workspaceId:10},x.revalidate,work);
  expect(work).toHaveBeenCalledWith();expect(x.storage.statObject).not.toHaveBeenCalled();
 });
 test('final focal hook refuses a missing preparation instead of doing physical I/O inside caller transaction',async()=>{
  const x=fixture();const postcommit={registrar:jest.fn()};
  const d=new ArchivadoDocumentalService({get:(k:string)=>k==='R2_NAS_ARCHIVE_ENABLED'?'true':undefined} as any,postcommit as any,x.service);
  const f={...x.f,version:1,tipo_documental:'OC',numero:'001',fecha_emision_documental:'2026-12-16',storage_key:'documentos/2026/12/BBTEC/candidate.pdf',metadata:{archivadoNuevo:true},documento_metadata:{}};
  const tx={unsafe:jest.fn(async(q:string)=>q.startsWith('SELECT f.*')?[f]:[])};
  const material=jest.spyOn(x.service,'ejecutar');
  await expect(d.registrarDocumentoConfirmado(tx,91001,5,'REGULARIZACION_VERSION_FOCAL',91002,10,
    'ARCHIVO_EXACTO','ARCHIVO_EXACTO',async()=>['af655bf0-dec2-43f2-b10d-dae1dbd907ed'],true))
    .rejects.toThrow('ARCHIVADO_FOCAL_PREPARACION_REQUERIDA');
  expect(material).not.toHaveBeenCalled();expect(x.storage.copyObject).not.toHaveBeenCalled();expect(postcommit.registrar).not.toHaveBeenCalled();
 });

});
