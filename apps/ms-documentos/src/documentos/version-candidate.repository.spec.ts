jest.mock('@documental/database',()=>({sql:{}}));
import { VersionCandidateRepository, candidateOperationId, expedienteVersionCandidata } from './version-candidate.repository';
import { createHash } from 'node:crypto';
const actor:any={actorId:4,workspaceId:8,empresaCodigo:'BBTEC',clienteDestinoId:1,requestId:'attempt'};
const key='2ad0188b-de68-4e38-b8b2-311b35484dd6';
const body=Buffer.from('synthetic offline bytes');
const input={name:'version.pdf',mime:'application/pdf',body,bytes:body.length,hash:createHash('sha256').update(body).digest('hex'),prefix:'documentos/2026/12/BBTEC/',area:'ALMACEN',observation:null};
function fixture(){
 let row:any,files:any[]=[],backup:any,inTransaction=false,failInsert=false,proof=true,contextRevision=0;
 const snapshot=()=>({document:{id:1000,type:'FACTURA'},current:[1],groups:[],expedientes:[[1,'BBTEC',1]],revision:contextRevision});
 const events:string[]=[];
 const c:any={release:jest.fn(),unsafe:jest.fn(async(q:string,v:any[]=[])=>{
  if(q==='BEGIN'){inTransaction=true;backup=structuredClone({row,files});events.push('BEGIN');return {command:'BEGIN'};}
  if(q==='COMMIT'){events.push('COMMIT');inTransaction=false;return {command:'COMMIT'};}
  if(q==='ROLLBACK'){events.push('ROLLBACK');if(inTransaction){row=backup.row;files=backup.files;}inTransaction=false;return {command:'ROLLBACK'};}
  if(q.includes('pg_try_advisory_lock'))return [{locked:true}];
  if(q.includes('pg_advisory_unlock'))return [{unlocked:true,pg_advisory_unlock:true}];
  if(q.startsWith('SELECT confirmado_en,r2_estado'))return [];
  if(q.includes('AS snapshot'))return [{snapshot:snapshot()}];
  if(q.includes('SELECT * FROM documentos.carga_operaciones'))return row?[structuredClone(row)]:[];
  if(q.includes('INSERT INTO documentos.carga_operaciones')){
   row={id:90,storage_provider:'r2',storage_bucket:v[12],storage_key:v[13],metadata:JSON.parse(v[14]),payload_fingerprint:v[5],
    expediente_id:v[15],nombre_archivo_original:v[8],content_type:v[9],tamano_bytes:v[10],hash_sha256:v[11],estado:'iniciada'};return [structuredClone(row)];
  }
  if(q.includes("'{versionCandidate,phase}'")&&!q.includes("estado='completada'")){row.metadata.versionCandidate.phase='PUT_STARTED';return [{id:90}];}
  if(q.includes('nm_adquirir_anclas')){events.push('FINAL_GUARD');return [];}
  if(q.includes('INSERT INTO documentos.documentos_archivos')){
   events.push('INSERT_CANDIDATE');if(failInsert)throw Object.assign(Error('guard'),{code:'55P03'});
   files.push({id:7,documento_id:v[0],metadata:JSON.parse(v[6]),hash_sha256:v[3],carga_operacion_id:v[12],expediente_id:v[13],version:1,es_version_actual:false,storage_key:v[2],storage_provider:'r2'});return [{id:7}];
  }
  if(q.includes("estado='completada'")){
   events.push('LINK_OPERATION');row.expediente_id=v[6];row.estado='completada';row.archivo_id=v[2];row.documento_id=v[1];row.metadata.versionCandidate.result=JSON.parse(v[3]);row.metadata.versionCandidate.phase='DELIVERED';return [{id:90}];
  }
  if(q.startsWith('SELECT id,documento_id,version'))return structuredClone(files);
  throw Error('Unexpected SQL in controlled fixture');
 })};
 const db:any={reserve:jest.fn(async()=>c),unsafe:(q:string,v:any[])=>c.unsafe(q,v)};
 const storage:any={conSesionFisica:jest.fn(async(_c:any,_bucket:any,_keys:any,work:any)=>{expect(inTransaction).toBe(false);return work();}),
  putObject:jest.fn(async()=>{events.push('PUT');expect(inTransaction).toBe(false);}),
  verificarUploadNm:jest.fn(async()=>{events.push('VERIFY');expect(inTransaction).toBe(false);if(!proof)throw Error('NO_AUTHENTIC_OBJECT');})};
 const repo=new VersionCandidateRepository(db);
 return {repo,c,db,storage,events,get row(){return row;},get files(){return files;},set failInsert(v:boolean){failInsert=v;},set proof(v:boolean){proof=v;},changeContext(){contextRevision++;},
  run:(file:any=input,op=key)=>repo.run(1000,actor,op,storage,'dev-account','data-prod',file),
  recover:()=>repo.run(1000,actor,key,storage,'dev-account','data-prod')};
}
describe('VERSION_CANDIDATA durable consumer — offline equivalence',()=>{
 it('R01 registers one candidate on the same document, no version confirmation or fictitious movement',async()=>{
  const f=fixture();const r=await f.run();expect(r).toMatchObject({documentoId:1000,archivoId:7,esVersionActual:false});
  expect(f.files).toHaveLength(1);expect(f.row.estado).toBe('completada');expect(f.row.metadata.versionCandidate.phase).toBe('DELIVERED');expect(f.storage.putObject).toHaveBeenCalledTimes(1);
  expect(f.events).toEqual(['BEGIN','COMMIT','BEGIN','COMMIT','PUT','VERIFY','BEGIN','FINAL_GUARD','INSERT_CANDIDATE','LINK_OPERATION','COMMIT']);
  expect(f.db.reserve).toHaveBeenCalledTimes(1);expect(f.c.release).toHaveBeenCalledTimes(1);
  expect(f.c.unsafe.mock.calls.some(([q]:[string])=>q.includes('INSERT INTO documentos.documentos ('))).toBe(false);
 });
 it('new durable load and candidate preserve the same server-derived expediente',async()=>{const f=fixture();await f.run();expect(f.row.expediente_id).toBe(1);expect(f.files[0].expediente_id).toBe(1)});
 it('R04/R05 preserves durable intent after 55P03, recovers without PUT, then replays one file',async()=>{
  const f=fixture();f.failInsert=true;await expect(f.run()).rejects.toMatchObject({code:'55P03'});
  expect(f.row.metadata.versionCandidate.phase).toBe('PUT_STARTED');expect(f.files).toHaveLength(0);
  f.failInsert=false;expect(await f.recover()).toMatchObject({archivoId:7});expect(await f.recover()).toMatchObject({archivoId:7,recuperada:true});
  expect(f.storage.putObject).toHaveBeenCalledTimes(1);expect(f.files).toHaveLength(1);
 });
 it('R03 never retries PUT or assumes a 404 proves quiescence',async()=>{
  const f=fixture();f.storage.putObject.mockRejectedValueOnce(Error('TIMEOUT'));
  await expect(f.run()).rejects.toThrow('TIMEOUT');expect(f.row.metadata.versionCandidate.phase).toBe('PUT_STARTED');
  f.proof=false;await expect(f.recover()).rejects.toThrow('NO_AUTHENTIC_OBJECT');expect(f.storage.putObject).toHaveBeenCalledTimes(1);expect(f.files).toHaveLength(0);
 });
 it('R06 rejects a concurrent holder without physical effects',async()=>{
  const f=fixture();f.c.unsafe.mockImplementationOnce(async()=>[{locked:false}]);await expect(f.run()).rejects.toThrow('VERSION_OPERATION_BUSY');expect(f.storage.putObject).not.toHaveBeenCalled();
 });
 it('R07 rejects mismatched content under the same intention without dispatch',async()=>{
  const f=fixture();await f.run();await expect(f.run({...input,hash:'a'.repeat(64)})).rejects.toThrow('VERSION_OPERATION_FINGERPRINT_CONFLICT');expect(f.storage.putObject).toHaveBeenCalledTimes(1);
 });
 it('R09 revalidates context before recovery without reassigning identity',async()=>{
  const f=fixture();f.failInsert=true;await expect(f.run()).rejects.toBeDefined();f.changeContext();f.failInsert=false;
  await expect(f.recover()).rejects.toThrow('VERSION_OPERATION_CONTEXT_CHANGED');expect(f.storage.putObject).toHaveBeenCalledTimes(1);expect(f.files).toHaveLength(0);
 });
 it('R10/R12 returns a confirmed reference without another PUT, INSERT or version',async()=>{
  const f=fixture();await f.run();f.files[0].metadata.versionado={accion:'AGREGADO_COMO_VERSION'};f.files[0].version=2;f.files[0].es_version_actual=true;f.changeContext();
  expect(await f.recover()).toMatchObject({archivoId:7,candidataConfirmada:true,version:2,esVersionActual:true});expect(f.files).toHaveLength(1);expect(f.storage.putObject).toHaveBeenCalledTimes(1);
 });
 it('R13/R14 uses institutional byte proof and preserves final guards and immutable physical identity',async()=>{
  const f=fixture();await f.run();expect(f.storage.verificarUploadNm).toHaveBeenCalledWith(expect.objectContaining({hashSha256:input.hash,tamanoBytes:input.bytes,operationIdentity:expect.stringMatching(/^version-candidate:90:/)}));
  const q=f.c.unsafe.mock.calls.find(([text]:[string])=>text.includes("estado='completada'"))[0];expect(q).toContain('destino_storage_key=storage_key');expect(q).toContain('promovida_en=now()');expect(f.events.indexOf('FINAL_GUARD')).toBeLessThan(f.events.indexOf('INSERT_CANDIDATE'));
 });
 it('R02 cannot recover a missing operation or invent the original content',async()=>{const f=fixture();await expect(f.recover()).rejects.toThrow('VERSION_OPERATION_NOT_FOUND');expect(f.storage.putObject).not.toHaveBeenCalled();});
 it('R08/R11 identity validation never derives operation identity from content or implies replacement',()=>{
  expect(candidateOperationId(key)).toBe(key);expect(()=>candidateOperationId(input.hash)).toThrow('VERSION_OPERATION_ID_REQUIRED');expect(()=>candidateOperationId(undefined)).toThrow('VERSION_OPERATION_ID_REQUIRED');
 });
 it('R02 retains a PRE_PUT reservation when dispatch fencing rolls back; requires original content',async()=>{
  const f=fixture(),original=f.c.unsafe.getMockImplementation();let stopped=false;
  f.c.unsafe.mockImplementation(async(q:string,v:any[])=>{if(q.includes("'{versionCandidate,phase}'")&&!stopped){stopped=true;throw Object.assign(Error('before dispatch'),{code:'55P03'});}return original(q,v);});
  await expect(f.run()).rejects.toMatchObject({code:'55P03'});expect(f.row.metadata.versionCandidate.phase).toBe('PRE_PUT');
  await expect(f.recover()).rejects.toThrow('VERSION_OPERATION_REQUIRES_ORIGINAL_CONTENT');
  await f.run();expect(f.storage.putObject).toHaveBeenCalledTimes(1);
 });
 it('R05 reads positive completion after an uncertain COMMIT without another PUT or INSERT',async()=>{
  const f=fixture(),original=f.c.unsafe.getMockImplementation();let commits=0,uncertain=false;
  f.c.unsafe.mockImplementation(async(q:string,v:any[])=>{
   if(q==='COMMIT'&&++commits===3){await original(q,v);uncertain=true;throw Error('transport lost');}
   if(q==='ROLLBACK'&&uncertain)throw Error('disconnected');
   return original(q,v);
  });
  await expect(f.run()).rejects.toThrow('transport lost');
  expect(await f.recover()).toMatchObject({archivoId:7,recuperada:true});expect(f.storage.putObject).toHaveBeenCalledTimes(1);expect(f.files).toHaveLength(1);
 });
 it('R08 treats independent legitimate intentions independently without a global hash identity',async()=>{
  const a=fixture(),b=fixture();await a.run();await b.run(input,'4ad0188b-de68-4e38-b8b2-311b35484dd6');
  expect(a.row.metadata.versionCandidate.operationId).not.toBe(b.row.metadata.versionCandidate.operationId);
  expect(a.storage.putObject).toHaveBeenCalledTimes(1);expect(b.storage.putObject).toHaveBeenCalledTimes(1);
 });

 it('integrates the institutional storage adapter with one SDK PUT and one independent GET, no nested reserve',async()=>{
  const f=fixture();const {R2CargaSeguraStorage}=require('./carga-segura/carga-segura.storage');
  const {Readable}=require('node:stream');
  const storage:any=new R2CargaSeguraStorage({get:(k:string)=>k==='R2_ACCOUNT_ID'?'dev-account':undefined});
  let metadata:any;const send=jest.fn(async(command:any)=>{
   if(command.constructor.name==='PutObjectCommand'){metadata=command.input.Metadata;return {};}
   if(command.constructor.name==='GetObjectCommand')return {ContentLength:input.bytes,Metadata:metadata,Body:Readable.from([input.body])};
   throw Error('Unexpected storage request');
  });storage.client={send};
  const result=await f.repo.run(1000,actor,key,storage,'dev-account','data-prod',input);
  expect(result.archivoId).toBe(7);expect(send.mock.calls.map(c=>c[0].constructor.name)).toEqual(['PutObjectCommand','GetObjectCommand']);
  expect(send.mock.calls[0][0].input.IfNoneMatch).toBe('*');expect(f.db.reserve).toHaveBeenCalledTimes(1);
  expect(f.events.filter(e=>e==='BEGIN')).toHaveLength(3);expect(f.files).toHaveLength(1);
 });

 it('rejects an altered persisted physical identity at final CAS despite a successful original byte proof',async()=>{
  const f=fixture();f.storage.verificarUploadNm.mockImplementationOnce(async()=>{f.row.hash_sha256='b'.repeat(64);});
  await expect(f.run()).rejects.toThrow('VERSION_OPERATION_CAS_FAILED');expect(f.files).toHaveLength(0);expect(f.storage.putObject).toHaveBeenCalledTimes(1);
 });

});
