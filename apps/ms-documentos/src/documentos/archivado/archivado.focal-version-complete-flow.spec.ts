import {focalFlowFixture as fixture} from './archivado.focal-flow.fixture';
jest.mock('@documental/shared',()=>({NatsSubjects:{AuthValidateToken:'auth.validate'}}));
jest.mock('@documental/database',()=>({sql:Object.assign(jest.fn(),{reserve:jest.fn(),begin:jest.fn()})}));
import {of} from 'rxjs';
import {sql} from '@documental/database';
import {ArchivadoRuntimeService} from './archivado-runtime.service';
import {ArchivadoDocumentalService} from './archivado-documental.service';
import {ArchivadoMaterializacionService} from './archivado-materializacion.service';
import {ArchivadoPostcommit} from './archivado-postcommit';
import {ArchivadoRepository} from './archivado.repository';

/** Real application collaborators, only SQL/storage boundaries and SQL-domain methods mocked.
 * No fixtures, connections, SQL or physical calls leave this process. */
describe('Focal accepted version complete application flow offline',()=>{
 afterEach(()=>jest.restoreAllMocks());
 const p5='af655bf0-dec2-43f2-b10d-dae1dbd907ed';
 const original='documentos/2026/12/BBTEC/OC_001_4__FACTURA_F001-9_20100246172.pdf';
 const destination=original.replace('.pdf','__V2.pdf');
 test('all real application collaborators preserve order and executor through semantic copy/confirmation/P5/dispatch',async()=>{
  const x=fixture();await x.run();await new Promise(setImmediate);
  for(const [a,b] of [['DURABLE','COPY'],['COPY','VERIFY'],['VERIFY','A_BEGIN2'],['AUTH_A','CAS'],['CAS','POINTERS'],['POINTERS','P3_CONFIRM'],
   ['P3_CONFIRM','P5_PLAN'],['P5_PLAN','A_COMMIT2'],['A_COMMIT2','UNLOCK'],['UNLOCK','RELEASE'],['RELEASE','DISPATCH']])
   expect(x.events.indexOf(a)).toBeLessThan(x.events.indexOf(b));
  expect(x.h.p3&&x.h.p5).toBe(true);expect(x.file().storage_key).toBe(destination);
  expect(x.storage.copyObject).toHaveBeenCalledTimes(1);expect(x.dispatch).toHaveBeenCalledTimes(1);
 });
 test.each(['failReconcile','failCommit'] as const)('%s: final SQL rolls back; durable reservation/object remain and dispatch is suppressed',async key=>{
  const x=fixture();x.h[key]=true;await expect(x.run()).rejects.toThrow();await new Promise(setImmediate);
  expect(x.events).toContain('A_ROLLBACK2');expect(x.h.durable).toBe(true);expect(x.destinations.has(destination)).toBe(true);
  expect(x.h.p3||x.h.p5).toBe(false);expect(x.file().expediente_id).toBeNull();expect(x.dispatch).not.toHaveBeenCalled();
 });
 test('commit acknowledged but unlock unaccredited: durable confirmation remains, session retained, no dispatch',async()=>{
  const x=fixture();x.h.unlock=false;await expect(x.run()).rejects.toThrow('LIBERACION_INCIERTA');await new Promise(setImmediate);
  expect(x.h.p3&&x.h.p5).toBe(true);expect(x.session.release).not.toHaveBeenCalled();expect(x.dispatch).not.toHaveBeenCalled();
 });
 test('lost commit acknowledgement does not dispatch; durable reread/replay recovers without another COPY or acceptance',async()=>{
  const x=fixture();x.h.uncertainCommit=true;await expect(x.run()).rejects.toThrow('COMMIT_UNCERTAIN');
  await new Promise(setImmediate);expect(x.h.p3&&x.h.p5).toBe(true);expect(x.dispatch).not.toHaveBeenCalled();
  x.h.uncertainCommit=false;await x.run();await new Promise(setImmediate);
  expect(x.storage.copyObject).toHaveBeenCalledTimes(1);expect(x.dispatch).toHaveBeenCalledTimes(1);
  expect(x.file().version).toBe(2);expect(x.events).toContain('A_OUTCOME_UNKNOWN');
 });

});
