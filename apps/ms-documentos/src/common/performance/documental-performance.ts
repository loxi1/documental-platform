import { AsyncLocalStorage } from 'node:async_hooks';
import { performance } from 'node:perf_hooks';
import { randomUUID, createHash } from 'node:crypto';
import { constants, openSync, closeSync, writeSync, fstatSync, readFileSync, lstatSync } from 'node:fs';
import type { Request, Response } from 'express';
import { Observable } from 'rxjs';

type Detail = { purpose?: string; callsite?: string; sdkResult?: string; errorName?: string; errorCode?: string; sdkAttempts?: number; sdkTotalRetryDelayMs?: number; resource?: string; pool?: string; quality?: string; outcome?: string; bytes?: number; documentId?: number; fileId?: number; reservationId?: string; metric?: string; value?: number; conceptualPoint?: string; groupId?: number; httpStatusCode?: number; functionalOutcome?: string; backendPid?: number; transactionRole?: 'A'|'B'; transactionOccurrenceId?: string; experimentalCondition?: 'CONTROL'|'JIT_OFF_LOCAL'; jitEffective?: 'on'|'off'; utcTimestamp?: string; transactionStart?: string; databaseUtc?: string; backendXid?: string; experimentalRunId?: string; fixtureId?: string };
type Event = Detail & { eventSequence?: number; name: string; atMs: number; spanId?: string; parentSpanId?: string };
type Scope = { traceId: string; requestId: string; scenario: string; attemptId: string; events: Event[]; total: number; dropped: number; parent?: string; finished: boolean };
const scope = new AsyncLocalStorage<Scope>();
const parent = new AsyncLocalStorage<string>();
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const namePattern = /^[a-zA-Z0-9_.:-]{1,100}$/;
const destinationPrefix = '/home/loxi1/bbti-evidence/performance-critical-path-effective-delta-review-r1/';
export function performanceEnabled(): boolean {
  return process.env.NODE_ENV === 'development' && process.env.BBTI_PERFORMANCE_TRACE === '1' && !!scope.getStore();
}
export function performanceEvent(name: string, detail: Detail = {}, spanId?: string, parentSpanId?: string): void {
  try {
    if (!performanceEnabled() || !namePattern.test(name)) return;
    const s = scope.getStore()!;
    if (s.total >= 384) { s.dropped++; return; }
    const safe: Detail = {};
    for (const k of ['resource','pool','quality','outcome','metric','conceptualPoint','functionalOutcome','transactionRole','experimentalCondition','jitEffective','purpose','callsite','sdkResult','errorName','errorCode'] as const)
      if (typeof detail[k] === 'string' && namePattern.test(detail[k]!)) (safe as Record<string,unknown>)[k] = detail[k];
    for (const k of ['bytes','documentId','fileId','value','groupId','httpStatusCode','backendPid','sdkAttempts','sdkTotalRetryDelayMs'] as const)
      if (Number.isFinite(detail[k]) && Number(detail[k]) >= 0) (safe as Record<string,unknown>)[k] = detail[k];
    if (detail.reservationId && uuid.test(detail.reservationId)) safe.reservationId = detail.reservationId;
    for(const k of ['transactionOccurrenceId','experimentalRunId','fixtureId'] as const)if(detail[k]&&uuid.test(detail[k]!))safe[k]=detail[k];
    for(const k of ['utcTimestamp','transactionStart','databaseUtc'] as const)if(detail[k]&&detail[k]!.length<=50&&Number.isFinite(Date.parse(detail[k]!)))safe[k]=detail[k];
    if(detail.backendXid&&/^[0-9]{1,30}$/.test(detail.backendXid))safe.backendXid=detail.backendXid;
    if(detail.transactionRole)safe.utcTimestamp=new Date().toISOString();
    s.events.push({ ...safe, eventSequence:s.total+1, name, atMs: performance.now(), spanId, parentSpanId: parentSpanId ?? parent.getStore() ?? s.parent }); s.total++;
  } catch { /* Diagnostics never replace a domain result. */ }
}
export function performanceSpan(name: string, detail: Detail = {}): (outcome?: string, bytes?: number, completion?: Detail) => void {
  if (!performanceEnabled()) return () => {};
  let id:string,start:number;try{id=randomUUID();start=performance.now();}catch{return ()=>{};}
  performanceEvent(name + '.start', detail, id);
  let ended = false;
  return (outcome='OK', bytes?:number, completion:Detail={}) => { if(ended)return; ended=true;
    performanceEvent(name + '.end', {...detail,...completion,outcome, ...(bytes===undefined?{}:{bytes}), value:performance.now()-start}, id);
  };
}
/** Observe native promises only. Never .then() a Postgres.js PendingQuery or replace the returned promise. */
export function observeNative<T>(promise: Promise<T>, fulfilled: (value:T)=>void, rejected?:()=>void): Promise<T> {
  if (performanceEnabled() && promise instanceof Promise && Object.getPrototypeOf(promise) === Promise.prototype) {
    void promise.then(v => {try{fulfilled(v);}catch{}}, () => {try{rejected?.();}catch{}});
  }
  return promise;
}
export function observeTransaction<T, X>(begin: (callback:(tx:X)=>Promise<T>)=>Promise<T>, callback:(tx:X)=>Promise<T>):Promise<T> {
  if (!performanceEnabled()) return begin(callback);
  performanceEvent('transaction.invoke',{quality:'COMPOSITE_INTERVAL'});
  let callbackCompleted:number|undefined;
  const result=begin(tx=>{
    performanceEvent('transaction.callback.enter',{resource:'A',pool:'database.sql',quality:'CONSERVATIVE_LOWER_BOUND'});
    const p=callback(tx);
    return observeNative(p,()=>{callbackCompleted=performance.now();performanceEvent('transaction.callback.completed',{resource:'A',pool:'database.sql',quality:'CONSERVATIVE_LOWER_BOUND'});},()=>performanceEvent('transaction.callback.failed',{resource:'A',outcome:'ERROR'}));
  });
  return observeNative(result,()=>{
    performanceEvent('transaction.resolved',{outcome:'OK',quality:'COMPOSITE_INTERVAL'});
    if(callbackCompleted!==undefined)performanceEvent('transaction.finalization',{metric:'transaction_finalization_observed_ms',value:performance.now()-callbackCompleted,quality:'COMPOSITE_INTERVAL'});
  },()=>performanceEvent('transaction.rejected',{outcome:'ERROR_OR_UNCERTAIN',quality:'COMPOSITE_INTERVAL'}));
}
export function physicalResource(account:string,bucket:string,key:string):string {
  return createHash('sha256').update(JSON.stringify([account,bucket,key])).digest('hex').slice(0,24);
}
export function flushPerformance():void {
  try {
    const s=scope.getStore();if(!s||!performanceEnabled()||!s.events.length)return;
    const file=process.env.BBTI_PERFORMANCE_TRACE_FILE||'';
    if(!file.startsWith(destinationPrefix)||file.includes('/../')||!file.endsWith('.jsonl'))return;
    const batch=s.events.splice(0);
    const fd=openSync(file,constants.O_APPEND|constants.O_CREAT|constants.O_WRONLY|constants.O_NOFOLLOW,0o600);
    try { const st=fstatSync(fd);if(!st.isFile()||(st.mode&0o077)!==0||st.uid!==process.getuid?.()||st.size>8*1024*1024)return;
      const line=JSON.stringify({version:1,processId:process.pid,traceId:s.traceId,requestId:s.requestId,scenario:s.scenario,attemptId:s.attemptId,dropped:s.dropped,events:batch})+'\n';
      if(Buffer.byteLength(line)<=160*1024)writeSync(fd,line);
    } finally {closeSync(fd);}
  }catch { /* Private bounded sink failure must not change business behaviour. */ }
}
export function traceHttp(req:Request,res:Response,next:()=>Observable<unknown>):Observable<unknown> {
  try {
    if(process.env.NODE_ENV!=='development'||process.env.BBTI_PERFORMANCE_TRACE!=='1')return next();
    const requestId=String(req.headers['x-request-id']||'');
    const traceId=String(req.headers['x-bbti-performance-id']||requestId),scenario=req.body?.recuperacionAlmacen||req.body?.recuperacionCompras?'E02':'E01';
    const min=Number(process.env.BBTI_PERFORMANCE_MIN_DOCUMENT_ID),doc=Number(req.params?.documentoId);
    if(!uuid.test(traceId)||!['E01','E02','E03'].includes(scenario)||!Number.isSafeInteger(min)||min<=0||!Number.isSafeInteger(doc)||doc<min||req.method!=='POST'||!String(req.route?.path||'').includes('archivos'))return next();
    const incoming=String(req.headers['x-request-id']||'');
    const s:Scope={traceId,scenario,requestId:uuid.test(incoming)?incoming:randomUUID(),attemptId:randomUUID(),events:[],total:0,dropped:0,finished:false,parent:traceId};
    const finish=()=>scope.run(s,()=>{if(s.finished)return;s.finished=true;performanceEvent('http.response.finished',{conceptualPoint:'T12',outcome:'HTTP_TRANSPORT_FINISHED',httpStatusCode:res.statusCode,functionalOutcome:res.statusCode>=400?'HTTP_ERROR':'NOT_ACCREDITED',quality:'EXACTLY_OBSERVABLE'});flushPerformance();res.removeListener('close',close);});
    const close=()=>scope.run(s,()=>{if(s.finished)return;s.finished=true;performanceEvent('http.response.closed',{outcome:'INCOMPLETE',quality:'EXACTLY_OBSERVABLE'});flushPerformance();res.removeListener('finish',finish);});
    res.once('finish',finish);res.once('close',close);
    return new Observable(subscriber=>scope.run(s,()=>{performanceEvent('http.entry',{conceptualPoint:'T00',documentId:doc,quality:'PARTIALLY_OBSERVABLE'});return next().subscribe(subscriber);}));
  }catch{return next();}
}

export function performanceScenario(scenario:'E01'|'E02'|'E03'):void {try{if(performanceEnabled())scope.getStore()!.scenario=scenario;}catch{}}
export function withinPerformance<T>(name:string,work:()=>Promise<T>,detail:Detail={}):Promise<T>{
 if(!performanceEnabled())return work();
 let id:string;try{id=randomUUID();}catch{return work();}
 performanceEvent(name+'.start',detail,id);
 const started=performance.now();
 return parent.run(id,()=>{let p:Promise<T>;try{p=work();}catch(e){performanceEvent(name+'.end',{...detail,outcome:'ERROR',value:performance.now()-started},id);throw e;}
 return observeNative(p,()=>performanceEvent(name+'.end',{...detail,outcome:'OK',value:performance.now()-started},id),()=>performanceEvent(name+'.end',{...detail,outcome:'ERROR',value:performance.now()-started},id));});
}


// Private operator grants are pre-accredited outside this process. No fixture discovery SQL here.
type CausalGrant={requestId:string;documentId:number;fileId:number;actorId:number;workspaceId:number;fixtureId:string;documentType:'FACTURA';expectedVersion:2;candidateState:'NEW_UNVERSIONED';allowReplay:false;accreditedAt:string;expiresAt:string;proofSha256:string};
type CausalScope={mode:'CONTROL'|'JIT_OFF_LOCAL';grant:CausalGrant;runId:string;aOpen:boolean;settled:boolean};
const causal=new AsyncLocalStorage<CausalScope>();
const consumedCausalRequests=new Set<string>();
function causalGrant(documentId:number,fileId:number,actorId:number|undefined,workspaceId:number|undefined,recovery:boolean):CausalScope|undefined{
 try{
  if(!performanceEnabled()||recovery)return;
  const mode=process.env.BBTI_PERFORMANCE_CAUSAL_MODE;if(mode!=='CONTROL'&&mode!=='JIT_OFF_LOCAL')return;
  const current=scope.getStore();if(!current||current.scenario!=='E01')return;
  const filename=process.env.BBTI_PERFORMANCE_CAUSAL_GRANTS_FILE||'';
  if(!filename.startsWith(destinationPrefix)||filename.includes('/../')||!filename.endsWith('.json'))return;
  const stat=lstatSync(filename);if(!stat.isFile()||stat.isSymbolicLink()||stat.uid!==process.getuid?.()||(stat.mode&0o077)!==0||stat.size>16384)return;
  const manifest=JSON.parse(readFileSync(filename,'utf8'));const now=Date.now();
  if(manifest.condition!==mode||manifest.schemaVersion!==1||!uuid.test(manifest.runId)||manifest.operatorAuthorization!=='PO_T5_FIXTURE_PREACCREDITED'||!Array.isArray(manifest.grants)||manifest.grants.length>16)return;
  const grants=manifest.grants.filter((g:CausalGrant)=>g.requestId===current.requestId&&g.documentId===documentId&&g.fileId===fileId&&g.actorId===actorId&&g.workspaceId===workspaceId);
  if(grants.length!==1)return;const g:CausalGrant=grants[0];
  if(![documentId,fileId,actorId,workspaceId].every(v=>Number.isSafeInteger(v)&&Number(v)>0)||documentId<=903||fileId<=859)return;
  if(!uuid.test(g.fixtureId)||g.documentType!=='FACTURA'||g.expectedVersion!==2||g.candidateState!=='NEW_UNVERSIONED'||g.allowReplay!==false||!/^[a-f0-9]{64}$/.test(g.proofSha256))return;
  const at=Date.parse(g.accreditedAt),expiry=Date.parse(g.expiresAt);
  if(!Number.isFinite(at)||!Number.isFinite(expiry)||at>now||expiry<=now||expiry-at>30*60*1000||consumedCausalRequests.has(g.requestId))return;
  const proofPath=filename.slice(0,filename.lastIndexOf('/')+1)+'T5_M1_PROOF_'+g.fixtureId+'.json';
  const proofStat=lstatSync(proofPath);if(!proofStat.isFile()||proofStat.isSymbolicLink()||proofStat.uid!==process.getuid?.()||(proofStat.mode&0o077)!==0||proofStat.size>16384)return;
  const proofBytes=readFileSync(proofPath);if(createHash('sha256').update(proofBytes).digest('hex')!==g.proofSha256)return;
  const proof=JSON.parse(proofBytes.toString());
  if(proof.condition!==mode||proof.schemaVersion!==1||proof.eligible!==true||proof.fixtureId!==g.fixtureId||proof.requestId!==g.requestId||proof.documentId!==documentId||proof.fileId!==fileId||proof.actorId!==actorId||proof.workspaceId!==workspaceId||proof.accreditedAt!==g.accreditedAt||proof.database!=='gestion_documental_g2_prodclone_20261028'||proof.transactionReadOnly!=='on')return;
  consumedCausalRequests.add(g.requestId);return{mode,grant:g,runId:manifest.runId,aOpen:false,settled:false};
 }catch{return;}
}
/** Called only after the existing service authorization; never reads headers as authority. */
export function withAuthorizedCausalFixture<T>(input:{documentId:number;fileId:number;actorId?:number;workspaceId?:number;recovery:boolean;tokenAuthorized:boolean},work:()=>Promise<T>):Promise<T>{
 if(!input.tokenAuthorized)return work();const eligible=causalGrant(input.documentId,input.fileId,input.actorId,input.workspaceId,input.recovery);
 return eligible?causal.run(eligible,work):work();
}
export function causalAEligible():boolean{return performanceEnabled()&&!!causal.getStore()&&!causal.getStore()!.settled;}
/** Keep the original promise; revoke B eligibility before any postcommit dispatch. */
export function causalFunctionalOwner<T>(work:()=>Promise<T>):Promise<T>{
 const c=causal.getStore();if(!causalAEligible()||!c)return work();c.aOpen=true;
 try{return observeNative(work(),()=>{c.aOpen=false;c.settled=true;},()=>{c.aOpen=false;c.settled=true;});}
 catch(error){c.aOpen=false;c.settled=true;throw error;}
}
type CausalExecutor={unsafe:(q:string,values:any[])=>PromiseLike<any[]>};
/** Runs strictly inside A's callback or after B's existing BEGIN. Failures use the owner's rollback. */
export async function accreditCausalTransaction(tx:CausalExecutor,role:'A'|'B'):Promise<void>{
 const c=causal.getStore();if(!performanceEnabled()||!c||!c.aOpen||c.settled)return;
 const occurrence=randomUUID();const detail={transactionRole:role,transactionOccurrenceId:occurrence,experimentalCondition:c.mode,experimentalRunId:c.runId,fixtureId:c.grant.fixtureId,utcTimestamp:new Date().toISOString()};
 performanceEvent('causal.transaction.observation.start',detail);
 try{
  if(c.mode==='JIT_OFF_LOCAL'){
   const treatment=performanceSpan('causal.transaction.treatment',detail);
   try{await tx.unsafe('SET LOCAL jit=off',[]);treatment();}catch(error){treatment('ERROR');throw error;}
  }
  const observation=performanceSpan('causal.transaction.configuration',detail);let rows:any[];
  try{rows=await tx.unsafe("SELECT pg_backend_pid() AS backend_pid,current_setting('jit') AS jit_effective,transaction_timestamp()::text AS transaction_start,clock_timestamp()::text AS database_utc,pg_current_xact_id_if_assigned()::text AS backend_xid",[]);observation();}
  catch(error){observation('ERROR');throw error;}
  const row=rows[0];if(rows.length!==1||!Number.isSafeInteger(Number(row?.backend_pid))||Number(row.backend_pid)<=0||!['on','off'].includes(row.jit_effective)||!Number.isFinite(Date.parse(row.transaction_start))||!Number.isFinite(Date.parse(row.database_utc))||(c.mode==='JIT_OFF_LOCAL'&&row.jit_effective!=='off'))throw new Error('PERFORMANCE_CAUSAL_CONFIGURATION_NOT_ACCREDITED');
  performanceEvent('causal.transaction.configuration.accredited',{...detail,backendPid:Number(row.backend_pid),jitEffective:row.jit_effective,transactionStart:row.transaction_start,databaseUtc:row.database_utc,...(row.backend_xid?{backendXid:String(row.backend_xid)}:{})});
 }catch(error){performanceEvent('causal.transaction.observation.invalid',{...detail,outcome:'ERROR'});throw error;}
}
