import {createHash} from 'node:crypto';
import {Readable} from 'node:stream';
import {S3Client} from '@aws-sdk/client-s3';
import {ArchivadoR2Adapter} from './archivado-r2.adapter';
import {conExclusionFisica,poseeExclusionFisica} from './archivado-exclusion';
const body=Buffer.from('synthetic-delete-proof'),sha=createHash('sha256').update(body).digest('hex');
const row={reserva_id:'a1000000-0000-4000-8000-000000000001',r2_cuenta:'account',r2_bucket:'bucket',r2_key:'documentos/2026/12/BBTEC/FACTURA.pdf',sha256:sha,tamano_bytes:String(body.length),nas_destino:'SYNOLOGY_DEV',ruta_relativa:'documentos/2026/12/BBTEC/FACTURA.pdf'};
function fixture(options:{strict?:boolean;endpoint?:string;pathStyle?:boolean;status?:number}={}){
 const calls:{method:string;key:string;host:string;ifMatch?:string}[]=[];
 const state={etag:'"opaque-object-token"',headEtag:'"opaque-object-token"',headSize:body.length,metadataSha:sha,headSha:sha,missingEtag:false};
 const client=new S3Client({region:'auto',endpoint:options.endpoint??'https://account.r2.cloudflarestorage.com',forcePathStyle:options.pathStyle??true,maxAttempts:4,
  credentials:{accessKeyId:'synthetic',secretAccessKey:'synthetic'},requestHandler:{handle:async(request:any)=>{
   calls.push({method:request.method,key:request.path,host:request.hostname,ifMatch:request.headers['if-match']});
   if(request.method==='DELETE')return{response:{statusCode:options.status??204,headers:{},body:Buffer.alloc(0)}};
   const head=request.method==='HEAD';
   return{response:{statusCode:200,headers:{'content-length':String(head?state.headSize:body.length),
    ...(state.missingEtag?{}:{etag:head?state.headEtag:state.etag}),'last-modified':'Wed, 23 Dec 2026 00:00:00 GMT',
    'x-amz-meta-sha256':head?state.headSha:state.metadataSha},body:Readable.from(head?[]:[body])}};
  }}});
 const adapter=new ArchivadoR2Adapter(client,'account','bucket',undefined,{exclusionRequerida:options.strict});
 const lock={unsafe:jest.fn(async()=>[{locked:true}])};
 const owned=<T>(work:()=>Promise<T>)=>conExclusionFisica(lock,'account','bucket',row.r2_key,work);
 return{adapter,client,calls,state,lock,owned};
}
describe('Physical DELETE proof is independent from DEV/PROD authorization',()=>{
 it.each([false,true])('SDK Cloudflare strict=%s verifies GET/HEAD and transmits If-Match',async strict=>{
  const f=fixture({strict});expect(f.adapter.requiereVerificacionParaEliminar()).toBe(true);
  await f.owned(async()=>{await f.adapter.verificarParaEliminar(row);expect(await f.adapter.eliminarExacto(row)).toMatchObject({http:204})});
  expect(f.calls.map(x=>x.method)).toEqual(['GET','HEAD','DELETE']);expect(f.calls[2].ifMatch).toBe('"opaque-object-token"');
  expect(f.calls.every(x=>x.host==='account.r2.cloudflarestorage.com')).toBe(true);
  expect(await (f.adapter as any).deleteClient.config.maxAttempts()).toBe(1);
 });
 it('no exclusion rejects before any physical request',async()=>{
  const f=fixture({strict:false});await expect(f.adapter.verificarParaEliminar(row)).rejects.toThrow('SIN_EXCLUSION');expect(f.calls).toEqual([]);
 });
 it('proof cannot survive the owning exclusion scope',async()=>{
  const f=fixture();await f.owned(()=>f.adapter.verificarParaEliminar(row));await expect(f.adapter.eliminarExacto(row)).rejects.toThrow('SIN_EXCLUSION');expect(f.calls.filter(x=>x.method==='DELETE')).toEqual([]);
 });
 it('missing proof never falls back to unconditional DELETE',async()=>{
  const f=fixture();await f.owned(()=>expect(f.adapter.eliminarExacto(row)).rejects.toThrow('IDENTIDAD_NO_ACREDITADA'));expect(f.calls).toEqual([]);
 });
 it('loss of SDK configuration evidence cannot downgrade the physical guard to a mock',async()=>{
  const f=fixture({strict:false});await f.owned(async()=>{
   await f.adapter.verificarParaEliminar(row);Object.defineProperty(f.client,'config',{value:undefined});
   expect(f.adapter.requiereVerificacionParaEliminar()).toBe(true);
   await expect(f.adapter.eliminarExacto(row)).rejects.toThrow('ENDPOINT_NO_ACREDITADO');
  });expect(f.calls.some(x=>x.method==='DELETE')).toBe(false);
 });
 it.each(['account','bucket','key'])('incompatible %s rejected before DELETE',async part=>{
  const f=fixture();await f.owned(async()=>{await f.adapter.verificarParaEliminar(row);
   const changed={...row,...(part==='account'?{r2_cuenta:'other'}:part==='bucket'?{r2_bucket:'other'}:{r2_key:'documentos/other.pdf'})};
   await expect(f.adapter.eliminarExacto(changed)).rejects.toThrow();});expect(f.calls.some(x=>x.method==='DELETE')).toBe(false);
 });
 it.each(['sha','reservation','version'])('proof is bound to durable %s identity',async part=>{
  const f=fixture();await f.owned(async()=>{await f.adapter.verificarParaEliminar(row);
   await expect(f.adapter.eliminarExacto({...row,...(part==='sha'?{sha256:'f'.repeat(64)}:part==='reservation'?{reserva_id:'other'}:{version:2})})).rejects.toThrow('IDENTIDAD_NO_ACREDITADA');});
  expect(f.calls.some(x=>x.method==='DELETE')).toBe(false);
 });
 it.each(['etag','size','metadata'])('replacement of %s rejects after HEAD without DELETE',async part=>{
  const f=fixture();await f.owned(async()=>{await f.adapter.verificarParaEliminar(row);
   if(part==='etag')f.state.headEtag='"replaced"';if(part==='size')f.state.headSize++;if(part==='metadata')f.state.headSha='0'.repeat(64);
   await expect(f.adapter.eliminarExacto(row)).rejects.toThrow('OBJETO_SUSTITUIDO');});expect(f.calls.map(x=>x.method)).toEqual(['GET','HEAD']);
 });
 it('missing ETag rejects verification and cannot authorize DELETE',async()=>{
  const f=fixture();f.state.missingEtag=true;await f.owned(async()=>{await expect(f.adapter.verificarParaEliminar(row)).rejects.toThrow('IDENTIDAD_NO_ACREDITADA');await expect(f.adapter.eliminarExacto(row)).rejects.toThrow('IDENTIDAD_NO_ACREDITADA')});expect(f.calls.some(x=>x.method==='DELETE')).toBe(false);
 });
 it('incorrect GET metadata or hash does not leave a usable proof',async()=>{
  const f=fixture();f.state.metadataSha='0'.repeat(64);await f.owned(async()=>{await expect(f.adapter.verificarParaEliminar(row)).rejects.toThrow('R2_INTEGRIDAD');await expect(f.adapter.eliminarExacto(row)).rejects.toThrow('IDENTIDAD_NO_ACREDITADA')});
 });
 it.each(['https://other.r2.cloudflarestorage.com','http://account.r2.cloudflarestorage.com','https://synthetic.invalid','https://account.r2.cloudflarestorage.com/foreign','https://account.r2.cloudflarestorage.com:8443','http://minio-lab.evil:9000'])('rejects unaccredited endpoint %s before I/O',async endpoint=>{
  const f=fixture({endpoint,strict:false});await f.owned(()=>expect(f.adapter.verificarParaEliminar(row)).rejects.toThrow('ENDPOINT_NO_ACREDITADO'));expect(f.calls).toEqual([]);
 });
 it.each(['http://minio-lab:9000','http://localhost:9000','https://127.0.0.1:9000'])('DEV canonical provider rejects local substitution %s even with DELETE disabled',async endpoint=>{
  const f=fixture({endpoint,strict:false});
  await expect(f.adapter.acreditarProveedor()).rejects.toThrow('ENDPOINT_NO_ACREDITADO');
  await expect(f.adapter.comprobar(row)).rejects.toThrow('ENDPOINT_NO_ACREDITADO');
  await expect(f.adapter.leer(row)).rejects.toThrow('ENDPOINT_NO_ACREDITADO');
  expect(f.calls).toEqual([]);
 });
 it('strict Cloudflare production cannot use local MinIO compatibility',async()=>{
  const f=fixture({endpoint:'http://localhost:9000',strict:true});await f.owned(()=>expect(f.adapter.verificarParaEliminar(row)).rejects.toThrow('ENDPOINT_NO_ACREDITADO'));expect(f.calls).toEqual([]);
 });
 it('503 consumes the proof, uses one DELETE transport attempt and no blind replay',async()=>{
  const f=fixture({status:503});await f.owned(async()=>{await f.adapter.verificarParaEliminar(row);await expect(f.adapter.eliminarExacto(row)).rejects.toThrow();await expect(f.adapter.eliminarExacto(row)).rejects.toThrow('IDENTIDAD_NO_ACREDITADA')});expect(f.calls.filter(x=>x.method==='DELETE')).toHaveLength(1);
 });
 it('technical origin receives its own GET/HEAD/If-Match proof under the same session',async()=>{
  const f=fixture(),origin='documentos/technical.pdf',r={...row,contexto:{modo:'NUEVO',origenMaterializacion:{bucket:'bucket',key:origin}}};
  await conExclusionFisica(f.lock,'account','bucket',origin,async()=>{await f.adapter.verificarOrigen(r as any);await f.adapter.eliminarOrigen(r as any)});
  expect(f.calls.map(x=>x.method)).toEqual(['GET','HEAD','DELETE']);expect(f.calls.every(x=>x.key.includes('technical.pdf'))).toBe(true);expect(f.calls[2].ifMatch).toBe('"opaque-object-token"');
  expect(poseeExclusionFisica('account','bucket',origin)).toBe(false);
 });
});

jest.mock('@documental/database',()=>({sql:{reserve:jest.fn()}}));
jest.mock('@documental/shared',()=>({NatsSubjects:{AuthValidateToken:'auth.validate-token'}}));
import {sql} from '@documental/database';
import {ArchivadoRuntimeService} from './archivado-runtime.service';
describe('Runtime physical executor retains the owning materialization/postcommit session',()=>{
 it('acquires sorted origin/destination locks on the supplied owner, without another connection or A transaction',async()=>{
  const f=fixture({strict:false});const cfg={get:(key:string)=>({NODE_ENV:'development',R2_NAS_ARCHIVE_ENABLED:'true',R2_ACCOUNT_ID:'account',R2_BUCKET:'bucket'} as Record<string,string>)[key]};
  const service=new ArchivadoRuntimeService(cfg as any,{getArchivadoClient:()=>f.client} as any,{} as any);
  jest.spyOn(service as any,'nas').mockReturnValue({});jest.spyOn(service as any,'eliminacionDevAutorizada').mockReturnValue(true);jest.spyOn(service as any,'permitido').mockResolvedValue(true);
  const owner={unsafe:jest.fn(async()=>[{locked:true,pg_advisory_unlock:true}]),release:jest.fn()};
  const exact={id:1,archivoId:2,documentoId:3,version:1,autorizado:true};
  const executor:any=await (service as any).construirEjecutor({empresa:'BBTEC',clienteId:1,expedienteId:6},exact,owner);
  const r={...row,contexto:{origenMaterializacion:{bucket:'bucket',key:'documentos/000-origin.pdf'}}};
  await executor.disponibilidad.conExclusion(r,async()=>{
   expect(poseeExclusionFisica('account','bucket',row.r2_key)).toBe(true);
   expect(poseeExclusionFisica('account','bucket','documentos/000-origin.pdf')).toBe(true);
   await executor.r2.verificarParaEliminar(r);await executor.r2.eliminarExacto(r);
  });
  expect(sql.reserve).not.toHaveBeenCalled();expect(owner.release).not.toHaveBeenCalled();
  const locks=owner.unsafe.mock.calls.filter((c:any[])=>c[0].includes('pg_try_advisory_lock'));
  expect(locks.map((c:any[])=>JSON.parse(c[1][0].slice('r2-nas:'.length))[2])).toEqual(['documentos/000-origin.pdf',row.r2_key]);
  expect(owner.unsafe.mock.calls.every((c:any[])=>!/^BEGIN|^COMMIT|^ROLLBACK/.test(c[0]))).toBe(true);
  expect(f.calls.map(x=>x.method)).toEqual(['GET','HEAD','DELETE']);
 });
});
