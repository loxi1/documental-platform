jest.mock('@documental/database',()=>({sql:{}}));
import {VersionCandidateRepository,expedienteVersionCandidata} from './version-candidate.repository';
const actor:any={actorId:5,workspaceId:10,empresaCodigo:'BBTEC',clienteDestinoId:1};
function fixture(type='FACTURA',native=false){
 const snapshot:any={document:{id:947,type,native},current:[[909,1,'a']],groups:[[348,'ok',947,1,2,true,3,'activo','BBTEC',1,887]],expedientes:[[887,'BBTEC',1]]};
 const file:any={id:910,documento_id:947,carga_operacion_id:725,origen_archivo:'upload_version_candidata',expediente_id:null,workspace_id:10,empresa_codigo:'BBTEC',cliente_destino_id:1,hash_sha256:'a'.repeat(64),creado_por:5,metadata:{versionCandidateOperationId:'operation'}};
 const load:any={id:725,actor_id:5,canal_ingreso:'VERSION_CANDIDATA',estado:'completada',archivo_id:910,documento_id:947,workspace_id:10,empresa_codigo:'BBTEC',cliente_destino_id:1,hash_sha256:file.hash_sha256,tamano_bytes:726,expediente_id:null,metadata:{versionCandidate:{operationId:'operation',documentId:947,phase:'DELIVERED',fence:'fence',snapshot:structuredClone(snapshot)}}};
 const calls:{q:string;v:any[]}[]=[];let cas=true;
 const tx:any={unsafe:jest.fn(async(q:string,v:any[]=[])=>{calls.push({q,v});
  if(q.includes('SELECT * FROM documentos.carga_operaciones'))return[structuredClone(load)];
  if(q.includes('AS snapshot'))return[{snapshot:structuredClone(snapshot)}];
  if(q.startsWith('UPDATE documentos.carga_operaciones')){if(!cas)return[];load.expediente_id=v[1];return[{id:725}]}
  if(q.startsWith('UPDATE documentos.documentos_archivos'))return cas?[{id:910}]:[];
  throw Error('UNEXPECTED_SQL');
 })};
 const repo=new VersionCandidateRepository({reserve:()=>{throw Error('NO_NEW_CONNECTION')}});return{snapshot,file,load,calls,tx,repo,set cas(x:boolean){cas=x},run:()=>repo.vincularContextoConfirmacion(tx,file,actor)};
}
describe('Durable version context shared by Factura and Guia',()=>{
 it.each([['FACTURA',false],['GUIA_REMISION',false],['GUIA_REMISION',true]] as const)('completes compatible persisted NULL atomically for %s native=%s',async(type,native)=>{
  const f=fixture(type,native);await f.run();expect(f.file.expediente_id).toBe(887);expect(f.load.expediente_id).toBe(887);expect(f.load.workspace_id).toBe(10);
  expect(f.calls[0].q).toContain('FOR UPDATE NOWAIT');expect(f.calls.every(c=>!/^BEGIN|^COMMIT/.test(c.q))).toBe(true);
  const update=f.calls.find(c=>c.q.startsWith('UPDATE documentos.carga_operaciones'))!;expect(update.q).toContain("'{versionCandidateEvidence}'");expect(JSON.parse(update.v[7]).event).toBe('CONTEXT_CONFIRMED');
 });
 it('reuses a complete matching context without rewriting it',async()=>{const f=fixture();f.load.expediente_id=887;f.file.expediente_id=887;await f.run();expect(f.calls.some(c=>c.q.startsWith('UPDATE'))).toBe(false)});
 it.each(['file','load'] as const)('rejects contradictory %s expediente without reassignment',async part=>{const f=fixture();f[part].expediente_id=888;await expect(f.run()).rejects.toThrow('CONTEXT_CHANGED');expect(f.calls.some(c=>c.q.startsWith('UPDATE'))).toBe(false)});
 it('rejects changed context snapshot before any update',async()=>{const f=fixture();f.snapshot.current=[[999,2,'b']];await expect(f.run()).rejects.toThrow('CONTEXT_CHANGED');expect(f.calls.some(c=>c.q.startsWith('UPDATE'))).toBe(false)});
 it('rejects wrong load identity even when sizes are equal',async()=>{const f=fixture();f.load.documento_id=123;await expect(f.run()).rejects.toThrow('IDENTITY_CONFLICT');expect(f.calls.some(c=>c.q.startsWith('UPDATE'))).toBe(false)});
 it('fails CAS without mutating the file',async()=>{const f=fixture();f.cas=false;await expect(f.run()).rejects.toThrow('CAS_FAILED');expect(f.file.expediente_id).toBeNull()});
 it('preserves legacy versions without a durable candidate load',async()=>{const f=fixture();f.file.carga_operacion_id=null;await f.run();expect(f.calls).toEqual([])});
 it('keeps NI and other origins outside this durable writer',async()=>{const f=fixture('NOTA_INGRESO');f.file.origen_archivo='ALMACEN_NI';await f.run();expect(f.calls).toEqual([])});
 it('keeps shared guide multi-period context unambiguous without choosing a Factura',()=>{const f=fixture('GUIA_REMISION',true);f.snapshot.groups.push([349,'ok',948,1,2,true,3,'activo','BBTEC',1,887]);expect(expedienteVersionCandidata(f.snapshot)).toBe(887)});
 it('rejects shared guide contradictory contexts',()=>{const f=fixture('GUIA_REMISION',true);f.snapshot.expedientes.push([888,'BBTEC',1]);expect(()=>expedienteVersionCandidata(f.snapshot)).toThrow('CONTEXT_AMBIGUOUS')});
 it('preserves legitimate absent expediente for other contextual consumers',()=>{expect(expedienteVersionCandidata({groups:[],expedientes:[]})).toBeNull()});
 it('retains SQL23514 guard predicates; it does not detach the durable load',async()=>{const f=fixture();await f.run();expect(f.file.carga_operacion_id).toBe(725);expect(f.load.archivo_id).toBe(910);expect(f.load.hash_sha256).toBe(f.file.hash_sha256);expect(f.load.metadata.versionCandidate.snapshot.expedientes[0][0]).toBe(887)});
});
