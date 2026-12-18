import {focalFlowFixture} from './archivado.focal-flow.fixture';
import {ArchivadoRepository} from './archivado.repository';
import {autorizarVersionFocal} from './archivado-version-focal';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

describe('MSE35 OBS01–06 incremental adjudication (offline only)',()=>{
 afterEach(()=>jest.restoreAllMocks());
 test('OBS01 representative 887: accepted origin, nm=false, NULL expediente -> original883; exact residual custody reused',async()=>{
  const x=focalFlowFixture({representative:true,residual:true});
  expect(x.file()).toMatchObject({id:887,documento_id:924,version:2,nm_contrato:false,origen_archivo:'AGREGADO_COMO_VERSION',
   expediente_id:null,empresa_codigo:'BBTEC',cliente_destino_id:1});
  await x.run();await new Promise(setImmediate);
  expect(x.file()).toMatchObject({id:887,documento_id:924,version:2,nm_contrato:false,origen_archivo:'AGREGADO_COMO_VERSION',expediente_id:883});
  expect(x.reserve.mock.calls[0][0].nmContrato).toBe(false);
  expect(x.reserve.mock.calls[0][0].contexto).not.toHaveProperty('grupoFacturaId');
  expect(x.storage.copyObject).toHaveBeenCalledTimes(1);expect(x.dispatch).toHaveBeenCalledTimes(1);
 });
 test('OBS02 accepted noncurrent active version remains eligible, without changing its historical state',async()=>{
  const x=focalFlowFixture({representative:true,nas:true});x.file().es_version_actual=false;
  await x.run();expect(x.file().estado).toBe('activo');expect(x.file().es_version_actual).toBe(false);
 });
 test('OBS02 unknown historical state is not silently authorized',async()=>{
  const x=focalFlowFixture({representative:true,nas:true});x.file().estado='historico_no_acreditado';
  await expect(x.run()).rejects.toThrow('NO_AUTORIZADA');expect(x.reserve).not.toHaveBeenCalled();expect(x.dispatch).not.toHaveBeenCalled();
 });
 test('OBS03 A0 closes first; locked B/A1 take anchors -> actor -> document -> file -> original before effects',async()=>{
  const x=focalFlowFixture({representative:true});await x.run();
  expect(x.events.indexOf('A_COMMIT1')).toBeLessThan(x.events.indexOf('ANCHORS_B'));
  for(const c of ['B','A']){
   const anchor=x.events.indexOf('ANCHORS_'+c);
   const actor=c==='A'?x.events.lastIndexOf('AUTH_A'):x.events.indexOf('AUTH_B');
   expect(anchor).toBeLessThan(actor);
   const doc=x.events.indexOf('DOC_LOCK_'+c);expect(actor).toBeLessThan(doc);
   const file=x.events.indexOf('FILE_LOCK_'+c,doc);const original=x.events.indexOf('ORIGINAL_LOCK_'+c,file);
   expect(doc).toBeLessThan(file);expect(file).toBeLessThan(original);
  }
 });
 test.each([false,true])('OBS05 NAS confirmed P3/P4 with existingP5=%s: no materialization/ordinary hook/R2 dependency',async existingP5=>{
  const x=focalFlowFixture({representative:true,nas:true,existingP5});
  expect(x.file().storage_provider).toBe('nas');expect(x.file().storage_bucket).toBeNull();
  expect(x.file().metadata).not.toHaveProperty('archivadoNuevo');expect(x.file().metadata).not.toHaveProperty('archivadoReserva');
  await x.run();await new Promise(setImmediate);
  expect(x.storage.statObject).not.toHaveBeenCalled();expect(x.storage.copyObject).not.toHaveBeenCalled();expect(x.reserve).not.toHaveBeenCalled();
  expect(x.events).not.toContain('POINTERS');expect(x.events).not.toContain('P3_CONFIRM');expect(x.h.p5).toBe(true);
  expect(x.dispatch).toHaveBeenCalledTimes(1);
 });
 test('OBS06 unknown negative eligibility still rejects and suppresses dispatch',async()=>{
  const x=focalFlowFixture({representative:true,nas:true,emptyP5:true});
  await expect(x.run()).rejects.toThrow('ELEGIBILIDAD_NO_ACREDITADA');
  expect(x.dispatch).not.toHaveBeenCalled();expect(x.storage.statObject).not.toHaveBeenCalled();
 });
 test('OBS04 frozen functions retain exact signatures and query-vs-guard behavior',()=>{
  const sql=readFileSync(resolve(__dirname,'../../../../../infra/postgres/migrations/0030_oc_os_guia_nm.sql'),'utf8');
  expect(sql).toMatch(/CREATE FUNCTION bbti_nm.nm_actor_contexto\(p_actor integer,p_workspace integer,p_principal bigint\)\s*RETURNS jsonb/);
  expect(sql).toMatch(/CREATE FUNCTION bbti_nm.nm_documento_en_principal\(\s*p_documento integer, p_principal bigint\s*\)\s*RETURNS boolean/);
  expect(sql).toMatch(/CREATE FUNCTION bbti_nm.nm_adquirir_anclas\(semillas jsonb\)\s*RETURNS void/);
  expect(sql).toContain('INSERT INTO bbti_nm.nm_guardas_integridad');
 });
 test.each(['ORDINARIA','RECONCILIAR_FALTANTES'] as const)('OBS05 planning source predicate is scoped to %s',async mode=>{
  const queries:string[]=[];
  const db={query:jest.fn(async(q:string)=>{
   queries.push(q);
   if(q.includes('SELECT g.id,g.documento_operativo_principal_id'))return [{id:'4',contexto:{empresa:'BBTEC',clienteId:1,expedienteId:883}}];
   return [];
  })};
  await expect(new ArchivadoRepository(db as any).planificarGrupoNm(4,5,10,887,mode)).rejects.toThrow('SIN_CUSTODIA');
  const source=queries.find(q=>q.includes('SELECT a.*,extract(year'))!;
  if(mode==='ORDINARIA'){
   expect(source).toContain("f.origen_archivo='upload_version_candidata'");expect(source).toContain('f.storage_bucket=a.r2_bucket');
   expect(source).toContain("f.metadata#>>'{archivadoReserva,reservaId}'=a.reserva_id::text");
  }else{
   expect(source).not.toContain("f.origen_archivo='upload_version_candidata'");expect(source).not.toContain('f.storage_bucket=a.r2_bucket');
   expect(source).not.toContain("f.metadata#>>'{archivadoReserva,reservaId}'");
   expect(source).toContain("f.metadata#>>'{versionado,documentoIdDestino}'=a.documento_id::text");
   expect(source).toContain('owner.archivado_propietario=a.reserva_id');
  }
 });
 test('OBS03 final authorization without internal A0 proof is refused before SQL',async()=>{
  const db={query:jest.fn()};
  await expect(autorizarVersionFocal(db,{empresa:'BBTEC',clienteId:1,expedienteId:883,actorId:5,workspaceId:10},924,887,2,true))
   .rejects.toThrow('PREAUTORIZACION_REQUERIDA');expect(db.query).not.toHaveBeenCalled();
 });
 test('OBS03 institutional 55P03 remains fail-closed, without automatic retry or physical work',async()=>{
  const x=focalFlowFixture({representative:true,anchorConflict:true});await expect(x.run()).rejects.toMatchObject({code:'55P03'});
  expect(x.reserve).not.toHaveBeenCalled();expect(x.storage.statObject).not.toHaveBeenCalled();expect(x.dispatch).not.toHaveBeenCalled();
 });

 test('OBS05 custody confirmed between A0 and B aborts preparation without rematerializing it',async()=>{
  const x=focalFlowFixture({representative:true,concurrentCustody:true});await expect(x.run()).rejects.toThrow('CONTEXTO_CAMBIO');
  expect(x.h.p3).toBe(true);expect(x.reserve).not.toHaveBeenCalled();expect(x.storage.statObject).not.toHaveBeenCalled();
  expect(x.dispatch).not.toHaveBeenCalled();
 });

});
