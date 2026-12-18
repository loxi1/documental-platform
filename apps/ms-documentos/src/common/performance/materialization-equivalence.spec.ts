jest.mock('@documental/database',()=>({sql:{reserve:jest.fn()}}));
import {sql} from '@documental/database';
import {ArchivadoMaterializacionService} from '../../documentos/archivado/archivado-materializacion.service';
import {traceHttp} from './documental-performance';
import {firstValueFrom,from} from 'rxjs';
import {EventEmitter} from 'node:events';
const fs:typeof import('node:fs')=require('node:fs');
function fixture(fail?:Error){const calls:any[]=[];
 const c:any={unsafe:jest.fn(async(q:string,v:any[])=>{calls.push(['reservation',q,v]);if(['BEGIN','COMMIT','ROLLBACK'].includes(q))return Object.assign([],{command:q});if(q.includes('pg_try_advisory_lock'))return[{locked:true}];if(q.includes('pg_advisory_unlock'))return[{pg_advisory_unlock:true}];return[{id:'1'}];}),release:()=>{calls.push(['release']);}};
 (sql.reserve as jest.Mock).mockResolvedValue(c);
 const tx:any={unsafe:async(q:string,v:any[])=>{calls.push(['business',q,v]);if(q.startsWith('SELECT d.id'))return[{id:90001,nm_contrato:false}];if(q.startsWith('SELECT a.reserva_id'))return[];return[{id:'1'}];}};
 const storage:any={statObject:async()=>{calls.push(['head']);return{exists:false};},copyObject:async()=>{calls.push(['copy']);if(fail)throw fail;},verifyExistingObject:async()=>{calls.push(['verify']);}};
 const config:any={get:(k:string)=>({R2_ACCOUNT_ID:'synthetic-account',R2_NAS_DESTINATION:'SYNOLOGY_DEV'}[k])};
 const svc=new ArchivadoMaterializacionService(config,storage);
 const f:any={id:90002,documento_id:90001,tipo_documental:'FACTURA',nm_contrato:false,version:2,origen_archivo:'upload_version_candidata',empresa_codigo:'BBTEC',cliente_destino_id:1,expediente_id:6,workspace_id:9,creado_por:2,storage_bucket:'synthetic',storage_key:'documentos/2026/04/BBTEC/candidate.pdf',documento_mime:'application/pdf',hash_sha256:'a'.repeat(64),bytes:3};
 return{calls,run:()=>svc.conSesion(()=>svc.ejecutar(tx,f,{rutaRelativa:'documentos/2026/04/BBTEC/OP_1__V2.pdf',regla:'R1'},{anio:2026,mes:4}))};}
const original={...process.env};
afterEach(()=>{jest.restoreAllMocks();process.env={...original};});
it.each([false,true])('instrumentation preserves query, reserve, lock, physical and release order (failure=%s)',async fail=>{
 const results:any[]=[];const error=new Error('DOMAIN_ORIGINAL');
 for(const enabled of ['0','1']){
 process.env.NODE_ENV='development';process.env.BBTI_PERFORMANCE_TRACE=enabled;process.env.BBTI_PERFORMANCE_MIN_DOCUMENT_ID='90000';process.env.BBTI_PERFORMANCE_TRACE_FILE='/home/loxi1/bbti-evidence/performance-critical-path-effective-delta-review-r1/private-missing-dir/ignored.jsonl';
 jest.spyOn(fs,'openSync').mockImplementation(()=>{throw Error('DIAGNOSTIC_SINK_FAILED');});
 const h=fixture(fail?error:undefined),res=new EventEmitter(),req:any={headers:{'x-request-id':'0906b48d-ffb4-4bb8-b89c-ebe496baa8d4'},params:{documentoId:'90001'},method:'POST',route:{path:':documentoId/archivos/:archivoId/agregar-version'}};
 const p=firstValueFrom(traceHttp(req,res as any,()=>from(h.run())));
 if(fail)await expect(p).rejects.toBe(error);else await p;
 res.emit('finish');results.push(h.calls);jest.restoreAllMocks();
 }
 expect(results[1]).toEqual(results[0]);
});
