import { EventEmitter } from 'node:events';
const fs: typeof import('node:fs') = require('node:fs');
import { firstValueFrom, from, of } from 'rxjs';
import { traceHttp, performanceEvent, performanceSpan, observeNative, observeTransaction, flushPerformance } from './documental-performance';

const postgresNative=require(require('node:path').resolve(process.cwd(),'../../node_modules/.pnpm/postgres@3.4.9/node_modules/postgres/cjs/src/index.js'));
const traceId='0906b48d-ffb4-4bb8-b89c-ebe496baa8d4';
function context(work:()=>any){const res=new EventEmitter();const req:any={headers:{'x-request-id':traceId},params:{documentoId:'99999'},method:'POST',route:{path:':documentoId/archivos/:archivoId/agregar-version'}};
 const obs=traceHttp(req,res as any,()=>work());return {res,obs};}
let output:string[]=[];
const original={...process.env};
beforeEach(()=>{process.env.NODE_ENV='development';process.env.BBTI_PERFORMANCE_TRACE='1';process.env.BBTI_PERFORMANCE_MIN_DOCUMENT_ID='90000';process.env.BBTI_PERFORMANCE_TRACE_FILE='/home/loxi1/bbti-evidence/performance-critical-path-effective-delta-review-r1/test.jsonl';output=[];
 jest.spyOn(fs,'openSync').mockReturnValue(99);jest.spyOn(fs,'closeSync').mockImplementation(()=>{});jest.spyOn(fs,'fstatSync').mockReturnValue({isFile:()=>true,mode:0o600,uid:process.getuid!(),size:0} as any);jest.spyOn(fs,'writeSync').mockImplementation(((_fd:number,s:string)=>{output.push(s);return s.length;})as any);
});
afterEach(()=>{jest.restoreAllMocks();process.env={...original};});
it('defaults off and rejects production even when enabled',async()=>{for(const [env,flag] of [['development','0'],['production','1']]){process.env.NODE_ENV=env;process.env.BBTI_PERFORMANCE_TRACE=flag;const h=context(()=>{performanceEvent('test');return of(4);});expect(await firstValueFrom(h.obs)).toBe(4);h.res.emit('finish');}expect(output).toEqual([]);});
it('only explicitly new document range is observable',async()=>{process.env.BBTI_PERFORMANCE_MIN_DOCUMENT_ID='100000';const h=context(()=>of(1));await firstValueFrom(h.obs);h.res.emit('finish');expect(output).toEqual([]);});
it('preserves transaction native promises and order; labels finalization composite',async()=>{const order:string[]=[];let business:Promise<number>;const h=context(()=>from(observeTransaction(async cb=>{order.push('begin');const result=await cb({});order.push('commit');return result;},()=>{order.push('callback');business=Promise.resolve(7);return business;})));
 expect(await firstValueFrom(h.obs)).toBe(7);h.res.emit('finish');expect(order).toEqual(['begin','callback','commit']);const events=output.flatMap(s=>JSON.parse(s).events);expect(events.some(e=>e.metric==='transaction_finalization_observed_ms')).toBe(true);expect(events.some(e=>['T08','T09'].includes(e.conceptualPoint))).toBe(false);});
it('does not touch thenables or change original native promise identity',async()=>{const then=jest.fn(()=>{throw Error('lazy query executed');});const lazy={then} as any;const p=Promise.resolve(4);const h=context(()=>{expect(observeNative(lazy,()=>{})).toBe(lazy);expect(observeNative(p,()=>{throw Error('sink');})).toBe(p);return from(p);});expect(await firstValueFrom(h.obs)).toBe(4);h.res.emit('finish');expect(then).not.toHaveBeenCalled();});
it('retains the original exception and does not report finalization success',async()=>{const error=new Error('PRIVATE_SQL_PARAMETERS');const h=context(()=>from(observeTransaction(async cb=>await cb({}),async()=>{throw error;})));await expect(firstValueFrom(h.obs)).rejects.toBe(error);h.res.emit('close');expect(output.join('')).not.toContain('PRIVATE_SQL_PARAMETERS');expect(output.join('')).not.toContain('transaction_finalization_observed_ms');});
it('diagnostic sink failure cannot alter the operation',async()=>{jest.mocked(fs.writeSync).mockImplementation(()=>{throw Error('sink unavailable');});const h=context(()=>{performanceEvent('test');return of(1);});expect(await firstValueFrom(h.obs)).toBe(1);expect(()=>h.res.emit('finish')).not.toThrow();});
it('bounds events and sanitizes arbitrary values',async()=>{const h=context(()=>{for(let i=0;i<1000;i++)performanceEvent('test',{resource:'https://secret',bytes:4,...({password:'hidden'}as any)});return of(1);});await firstValueFrom(h.obs);h.res.emit('finish');const x=JSON.parse(output[0]);expect(x.events.length).toBeLessThanOrEqual(384);expect(x.dropped).toBeGreaterThan(0);expect(output[0]).not.toContain('hidden');expect(output[0]).not.toContain('https://secret');});
it('HTTP finish is distinct from handler completion and close is not finish',async()=>{const h=context(()=>of(1));await firstValueFrom(h.obs);expect(output).toEqual([]);h.res.emit('close');const e=JSON.parse(output[0]).events;expect(e.some(x=>x.name==='http.response.finished')).toBe(false);expect(e.some(x=>x.name==='http.response.closed')).toBe(true);});
it('flush never emits into an unsafe destination',async()=>{process.env.BBTI_PERFORMANCE_TRACE_FILE='/tmp/unsafe.jsonl';const h=context(()=>{const done=performanceSpan('work');done();flushPerformance();return of(1);});await firstValueFrom(h.obs);h.res.emit('finish');expect(output).toEqual([]);});
it('records bounded synthetic overhead OFF/ON without claiming HTTP overhead',async()=>{
 const samples:{mode:string;trials:number;operations:number;totalMs:number}[]=[];
 for(const flag of ['0','1']){process.env.BBTI_PERFORMANCE_TRACE=flag;const start=performance.now();
  for(let n=0;n<30;n++){const h=context(()=>{for(let i=0;i<20;i++){const end=performanceSpan('synthetic.work');end();}return of(7);});expect(await firstValueFrom(h.obs)).toBe(7);h.res.emit('finish');}
  samples.push({mode:flag==='1'?'ON':'OFF',trials:30,operations:600,totalMs:performance.now()-start});
 }
 expect(samples.every(s=>Number.isFinite(s.totalMs))).toBe(true);
 console.info('BBTI_PERFORMANCE_SYNTHETIC_OVERHEAD='+JSON.stringify({samples,limitation:'Synthetic helper/log-sink mock only; no HTTP/transaction overhead conclusion'}));
});

it('rejects actual Postgres.js lazy Query even though it extends Promise',async()=>{
 const postgres=postgresNative;
 const sql=postgres('postgres://unused:unused@127.0.0.1:1/unused',{max:1,connect_timeout:1});
 const query=sql.unsafe('SELECT 1');const originalThen=query.then;let calls=0;query.then=function(...args:any[]){calls++;return originalThen.apply(this,args);};
 const h=context(()=>{expect(observeNative(query,()=>{})).toBe(query);return of(1);});
 expect(await firstValueFrom(h.obs)).toBe(1);h.res.emit('finish');expect(calls).toBe(0);await sql.end({timeout:0});
});

it('HTTP500 finishes transport without claiming functional success; HTTP2xx is not documentary proof',async()=>{
 for(const status of [500,201]){const h=context(()=>of(1));(h.res as any).statusCode=status;await firstValueFrom(h.obs);h.res.emit('finish');}
 const ends=output.flatMap(s=>JSON.parse(s).events).filter(e=>e.name==='http.response.finished');
 expect(ends.map(e=>[e.outcome,e.httpStatusCode,e.functionalOutcome])).toEqual([['HTTP_TRANSPORT_FINISHED',500,'HTTP_ERROR'],['HTTP_TRANSPORT_FINISHED',201,'NOT_ACCREDITED']]);
});

const {ArchivadoRepository:PlanningRepository}=require('../../documentos/archivado/archivado.repository');
function plannerQuery(failAt=0){let n=0;const calls:any[]=[];const originalError=new Error('ORIGINAL_EXECUTOR_FAILURE');
 const query=jest.fn((q:string,p:any[])=>{calls.push([q,p]);const index=++n;
  // Lazy executor result, consumed exactly once by the original await path.
  let consumed=false;return {then(resolve:any,reject:any){if(consumed)throw Error('DOUBLE_CONSUMPTION');consumed=true;
   if(index===failAt)return Promise.reject(originalError).then(resolve,reject);
   const rows=q.includes('min(w.id)')?[{id:'328',workspace:10}]:q.includes('FOR UPDATE NOWAIT')?[{contexto:{empresa:'BBTEC',clienteId:1,expedienteId:879}}]:q.includes('extract(year FROM factura.fecha_emision)')?[851,853].map(id=>({archivo_id:id,documento_id:900,version:id===851?1:2,empresa_codigo:'BBTEC',cliente_destino_id:1,expediente_id:879,nm_clase:'CUSTODIA_CONTABLE',reserva_id:traceId,nas_destino:'SYNOLOGY_DEV',sha256:'a'.repeat(64),tamano_bytes:726,anio:2026,mes:12,ruta:'documentos/2026/12/BBTEC/test.pdf'})):q.includes('SELECT id FROM bbti_nm.distribuciones_documentales')?[{id:traceId}]:[{nm_crear_distribucion:traceId}];
   return Promise.resolve(rows).then(resolve,reject);}} as any;});return{query,calls,originalError};
}
it('P5 boundaries preserve SQL, lazy consumption, parameters, order and results OFF/ON',async()=>{
 const runs:any[]=[];
 for(const flag of ['0','1']){output=[];process.env.BBTI_PERFORMANCE_TRACE=flag;const db=plannerQuery();const h=context(()=>from(new PlanningRepository(db).planificarDocumentoNm(900,5,10,853)));const result=await firstValueFrom(h.obs);h.res.emit('finish');runs.push({calls:db.calls,result});
  if(flag==='1'){const records=output.map(s=>JSON.parse(s)),events=records.flatMap(s=>s.events);expect(records.every(s=>s.dropped===0)).toBe(true);expect(events.length).toBeLessThan(384);
   for(const name of ['groups','group_context','sources','existing','create'])expect(events.filter(e=>e.name===`distribution.plan.${name}.end`&&e.outcome==='OK')).toHaveLength(1);
   expect(events.filter(e=>e.name==='distribution.plan.sources.selection').map(e=>[e.metric,e.value])).toEqual([['selected_count',1],['discarded_count',1]]);
   expect(events.find(e=>e.name==='distribution.plan.create.result')).toMatchObject({value:1,quality:'MUTATIONS_NOT_OBSERVABLE'});
  }}expect(runs[0]).toEqual(runs[1]);
});
it('each P5 boundary closes on failure and propagates the original error without further queries',async()=>{
 for(const [index,name]of ['groups','group_context','sources','existing','create'].entries()){output=[];const db=plannerQuery(index+1);const h=context(()=>from(new PlanningRepository(db).planificarDocumentoNm(900,5,10,853)));await expect(firstValueFrom(h.obs)).rejects.toBe(db.originalError);h.res.emit('finish');expect(db.calls).toHaveLength(index+1);const events=output.flatMap(s=>JSON.parse(s).events);expect(events.some(e=>e.name===`distribution.plan.${name}.end`&&e.outcome==='ERROR')).toBe(true);expect(events.some(e=>e.name==='distribution.plan_document.end'&&e.outcome==='ERROR')).toBe(true);}
});
it('retains SDK diagnostic fields and opaque parent/span correlation in v1 schema',async()=>{
 const h=context(()=>{const end=performanceSpan('io.r2.head',{purpose:'SEMANTIC_DESTINATION',callsite:'materialization.execute'});end('ABSENT_OR_ERROR',undefined,{sdkResult:'ABSENT_HTTP404',httpStatusCode:404,sdkAttempts:1,sdkTotalRetryDelayMs:0});return of(1);});
 await firstValueFrom(h.obs);h.res.emit('finish');const row=JSON.parse(output[0]),events=row.events.filter(e=>e.name.startsWith('io.r2.head.'));
 expect(row.version).toBe(1);expect(events).toHaveLength(2);expect(events[0].spanId).toBe(events[1].spanId);expect(events[1].parentSpanId).toBe(traceId);expect(events[1]).toMatchObject({sdkResult:'ABSENT_HTTP404',sdkAttempts:1,sdkTotalRetryDelayMs:0});
});
