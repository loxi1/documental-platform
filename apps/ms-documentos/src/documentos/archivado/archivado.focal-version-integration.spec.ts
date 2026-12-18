jest.mock('@documental/shared',()=>({NatsSubjects:{AuthValidateToken:'auth.validate'}}));
jest.mock('@documental/database',()=>({sql:Object.assign(jest.fn(),{unsafe:jest.fn(),begin:jest.fn(),reserve:jest.fn()})}));
jest.mock('./archivado-version-focal',()=>({...jest.requireActual('./archivado-version-focal'),autorizarVersionFocal:jest.fn()}));
import {of} from 'rxjs';
import {sql} from '@documental/database';
import {autorizarVersionFocal} from './archivado-version-focal';
import {ArchivadoRuntimeService} from './archivado-runtime.service';
import {ArchivadoDocumentalService} from './archivado-documental.service';
import {ArchivadoPostcommit} from './archivado-postcommit';

describe('Accepted-version focal caller, transaction and postcommit integration',()=>{
 const id='af655bf0-dec2-43f2-b10d-dae1dbd907ed';
 afterEach(()=>jest.restoreAllMocks());
 function fixture(){
  jest.clearAllMocks();
  const events:string[]=[],transactions:any[]=[];
  const h={rejectAuth:false,rejectReconcile:false,rejectCommit:false,rejectRelease:false,contextChanged:false,
   rejectCas:false,plan:true,active:0,committed:false,reconciled:false};
  const proof={f:{id:91002,documento_id:91001,version:2,expediente_id:null,hash_sha256:'a'.repeat(64)},
   original:{expediente_id:33,ruta_original:'documentos/2026/12/BBTEC/OC_001.pdf'},principalId:44,contexto:{}};
  (sql as unknown as jest.Mock).mockResolvedValue([{id:33}]);
  (sql.begin as jest.Mock).mockImplementation(async work=>{
   expect(h.active).toBe(0);h.active++;
   const n=transactions.length+1;
   const tx={unsafe:jest.fn(async(q:string)=>{
    expect(h.active).toBe(1);
    if(q==='SET LOCAL jit=off')return [];
    if(q==='SAME_EXECUTOR'){events.push('RECONCILE_TX'+n);return [{ok:true}];}
    if(q.startsWith('UPDATE documentos.documentos_archivos')){events.push('CAS');return h.rejectCas?[]:[{id:91002}];}
    throw new Error('UNEXPECTED_QUERY');
   })};transactions.push(tx);events.push('BEGIN'+n);
   try{
    const result=await work(tx);
    if(n===2&&h.rejectCommit)throw new Error('COMMIT_FAILED');
    events.push('COMMIT'+n);if(n===2)h.committed=true;return result;
   }catch(e){events.push('ROLLBACK'+n);throw e;}finally{h.active--;}
  });
  (autorizarVersionFocal as jest.Mock).mockImplementation(async(db:any)=>{
   expect(h.active).toBe(1);events.push('AUTHORIZE');
   if(h.rejectAuth)throw new Error('AUTH_REJECTED');
   return h.contextChanged&&transactions.length===2?{...proof,f:{...proof.f,hash_sha256:'b'.repeat(64)}}:proof;
  });
  const config={get:(k:string)=>k==='R2_NAS_ARCHIVE_ENABLED'?'true':undefined};
  const boundary=new ArchivadoPostcommit();
  boundary.conectar(async()=>{expect(h.committed).toBe(true);expect(h.active).toBe(0);events.push('DISPATCH');});
  const material={conSesion:async(work:any)=>{const result=await work();events.push('RELEASE');
   if(h.rejectRelease)throw new Error('EXCLUSION_RELEASE_UNCERTAIN');return result;}};
  const documental=new ArchivadoDocumentalService(config as any,boundary,material as any);
  const prepare=jest.spyOn(documental,'conMaterializacionVersionFocal').mockImplementation(async(_p,_a,_r,work)=>{
   expect(h.active).toBe(0);events.push('PREPARE_OUTSIDE_TRANSACTION');return work(h.plan?{synthetic:true}:undefined);
  });
  const apply=jest.spyOn(documental,'aplicarMaterializacionVersionFocal').mockImplementation(async tx=>{
   expect(tx).toBe(transactions[1]);expect(h.active).toBe(1);events.push('APPLY');
  });
  const hook=jest.spyOn(documental,'registrarDocumentoConfirmado').mockImplementation(async(tx,doc,actor,origin,file,workspace,planning,dispatch,reconcile,external)=>{
   expect(tx).toBe(transactions[1]);expect(origin).toBe('REGULARIZACION_VERSION_FOCAL');expect(external).toBe(true);
   const ids=await reconcile!(doc,file!,2);h.reconciled=true;
   boundary.registrar(doc,file!,{actorId:actor!,workspaceId:workspace,modalidadDespacho:dispatch,distribucionIds:ids});events.push('INTENT');
  });
  const nats={send:jest.fn(()=>of({valid:true,payload:{sub:5,workspaceId:10,sistema:'DOCUMENTAL',empresa:'BBTEC',clienteDestinoId:1,
   permisos:{actions:['documentos.confirmar_ocr']}}}))};
  const service:any=new ArchivadoRuntimeService(config as any,{} as any,nats as any,documental,boundary);
  const wrapper=jest.spyOn(service,'reconciliarCustodiaFocalExistente');
  const reconcile=jest.spyOn(service,'reconciliarCustodiaFocalEnTransaccion').mockImplementation(async(...args:any[])=>{
   expect(h.active).toBe(1);expect(h.committed).toBe(false);
   await args[0].query('SAME_EXECUTOR',[]);
   if(h.rejectReconcile)throw new Error('RECONCILE_FAILED');
   return {obligaciones:1,autorizadas:[{id}]};
  });
  const run=()=>service.confirmarVersionAceptadaFocal(33,91001,91002,2,'Bearer synthetic-offline');
  return {h,events,run,transactions,prepare,apply,hook,wrapper,reconcile};
 }
 test('authorization -> preparation -> same-tx CAS/P3/P4/P5 -> commit -> release -> dispatch',async()=>{
  const x=fixture();await x.run();await new Promise(setImmediate);
  expect(x.events).toEqual(['BEGIN1','AUTHORIZE','COMMIT1','PREPARE_OUTSIDE_TRANSACTION','BEGIN2','AUTHORIZE','CAS','APPLY',
   'RECONCILE_TX2','INTENT','COMMIT2','RELEASE','DISPATCH']);
  expect(x.wrapper).not.toHaveBeenCalled();expect(sql.begin).toHaveBeenCalledTimes(2);
  expect(sql.unsafe).not.toHaveBeenCalled();expect(sql.reserve).not.toHaveBeenCalled();
 });
 test('denied authorization precedes preparation/CAS/mutation/dispatch',async()=>{
  const x=fixture();x.h.rejectAuth=true;await expect(x.run()).rejects.toThrow('AUTH_REJECTED');
  expect(x.prepare).not.toHaveBeenCalled();expect(x.apply).not.toHaveBeenCalled();expect(x.events).not.toContain('CAS');
 });
 test.each(['rejectReconcile','rejectCommit','rejectCas','contextChanged'] as const)('%s rolls back final SQL and suppresses dispatch',async key=>{
  const x=fixture();x.h[key]=true;await expect(x.run()).rejects.toThrow();await new Promise(setImmediate);
  expect(x.events).toContain('ROLLBACK2');expect(x.events).not.toContain('DISPATCH');expect(x.h.committed).toBe(false);
 });
 test('commit success but exclusion release uncertain retains durable work without dispatch',async()=>{
  const x=fixture();x.h.rejectRelease=true;await expect(x.run()).rejects.toThrow('RELEASE_UNCERTAIN');
  await new Promise(setImmediate);expect(x.h.committed).toBe(true);expect(x.events).not.toContain('DISPATCH');
 });
 test('existing P3 goes directly to exact reconciliation without physical apply',async()=>{
  const x=fixture();x.h.plan=false;await x.run();await new Promise(setImmediate);
  expect(x.apply).not.toHaveBeenCalled();expect(x.reconcile).toHaveBeenCalledTimes(1);expect(x.events).toContain('DISPATCH');
 });
});
