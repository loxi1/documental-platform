jest.mock('@documental/shared',()=>({
 NatsSubjects:{AuthValidateToken:'auth.validate'}
}));

jest.mock('@documental/database',()=>({
 sql:Object.assign(jest.fn(),{
  unsafe:jest.fn(),
  reserve:jest.fn(),
  begin:jest.fn()
 })
}));

import {sql} from '@documental/database';
import {ArchivadoRepository} from './archivado.repository';
import {ArchivadoRuntimeService} from './archivado-runtime.service';

describe('Focal transactional reconciliation case B',()=>{

 const p5a='af655bf0-dec2-43f2-b10d-dae1dbd907ed';
 const p5b='5c3def98-d8d9-4503-82ed-3a2bd69e88d8';

 const scope={
  empresa:'BBTEC',
  clienteId:1,
  expedienteId:883,
  actorId:5,
  workspaceId:10
 };

 function fixture(){
  const service:any=new ArchivadoRuntimeService(
   {get:()=> 'true'} as any,
   {} as any,
   {} as any
  );

  const events:string[]=[];
  const repositories:ArchivadoRepository[]=[];

  let active=false;
  let committed=false;
  let rolledBack=false;
  let custody:any[]=[{id:'245'}];
  let existing:string[]=[p5a];
  let planned:string[]=[p5a,p5b];
  let persisted:string[]=[p5a,p5b];

  let discoveryCount=0;
  let authorizationCount=0;
  let rejectAuthorizationAt=0;
  let wrongOrigin=false;
  let rejectPlanning=false;

  const tx={
   unsafe:jest.fn(async(q:string,v?:unknown[])=>{
    expect(active).toBe(true);

    if(q==='SET LOCAL jit=off'){
     events.push('JIT_LOCAL');
     return [];
    }

    if(q.includes('SELECT a.id')
       &&q.includes('destinos_fisicos_documentales')){
     events.push('P3');
     expect(v).toEqual([924,885,1,'BBTEC',1,883]);
     expect(q).toContain("po.propietario_tipo='ARCHIVADO'");
     expect(q).toContain('a.confirmado_en IS NOT NULL');
     return custody;
    }

    throw new Error('UNEXPECTED_TRANSACTION_QUERY');
   })
  };

  (sql.begin as jest.Mock).mockImplementation(
   async(work:any)=>{
    events.push('BEGIN');
    active=true;
    try{
     const result=await work(tx);
     committed=true;
     events.push('COMMIT');
     return result;
    }catch(error){
     rolledBack=true;
     events.push('ROLLBACK');
     throw error;
    }finally{
     active=false;
    }
   }
  );

  function registerRepository(repo:ArchivadoRepository){
   expect(active).toBe(true);
   repositories.push(repo);
  }

  const discover=jest.spyOn(
   ArchivadoRepository.prototype,
   'descubrirDistribucionesFocales'
  ).mockImplementation(async function(
   this:ArchivadoRepository,...args:any[]
  ){
   registerRepository(this);
   expect(args).toEqual([924,885,1,'BBTEC',1,883]);

   discoveryCount++;
   events.push('DISCOVER_'+discoveryCount);

   return discoveryCount===1?existing:persisted;
  });

  const plan=jest.spyOn(
   ArchivadoRepository.prototype,
   'planificarDocumentoNm'
  ).mockImplementation(async function(
   this:ArchivadoRepository,...args:any[]
  ){
   registerRepository(this);
   events.push('PLAN');

   expect(args).toEqual([
    924,5,10,885,'RECONCILIAR_FALTANTES'
   ]);

   if(rejectPlanning)
    throw new Error('TEST_PLANNING_FAILURE');

   return planned;
  });

  const authorize=jest.spyOn(
   ArchivadoRepository.prototype,
   'leerDistribucionFocalAutorizada'
  ).mockImplementation(async function(
   this:ArchivadoRepository,
   id:string,actor:number,workspace:number,
   doc:number,file:number
  ){
   registerRepository(this);

   authorizationCount++;
   events.push('AUTH_'+id);

   expect([actor,workspace,doc,file]).toEqual([
    5,10,924,885
   ]);

   if(authorizationCount===rejectAuthorizationAt)
    throw new Error('TEST_P4_AUTHORIZATION_FAILURE');

   return {
    origen:{
     id:wrongOrigin?999:245,
     documento_id:924,
     archivo_id:885,
     version:1,
     empresa_codigo:'BBTEC',
     cliente_destino_id:1,
     expediente_id:883
    },
    distribucion:{
     id,
     modalidad:'DIRECTA',
     deseada:id!==p5a
    }
   } as any;
  });

  const dispatch=jest.spyOn(
   service,'despacharDistribucionesFocales'
  ).mockRejectedValue(new Error('UNEXPECTED_DISPATCH'));

  const broad=jest.spyOn(
   service,'procesarContexto'
  ).mockRejectedValue(new Error('UNEXPECTED_BROAD_RECOVERY'));

  function run(s:any=scope,doc=924,file=885,version=1){
   return service.reconciliarCustodiaFocalExistente(
    s,doc,file,version
   );
  }

  function protectedEffects(){
   expect(dispatch).not.toHaveBeenCalled();
   expect(broad).not.toHaveBeenCalled();
   expect(sql.unsafe).not.toHaveBeenCalled();
   expect(sql.reserve).not.toHaveBeenCalled();
   expect(sql).not.toHaveBeenCalled();
  }

  function sameRepository(){
   expect(repositories.length).toBeGreaterThan(0);
   expect(new Set(repositories).size).toBe(1);
  }

  return{
   run,events,discover,plan,authorize,tx,
   protectedEffects,sameRepository,

   setExisting:(v:string[])=>{existing=v;},
   setPlanned:(v:string[])=>{planned=v;},
   setPersisted:(v:string[])=>{persisted=v;},
   setCustody:(v:any[])=>{custody=v;},

   rejectAuthorization:(n:number)=>{
    rejectAuthorizationAt=n;
   },
   rejectOrigin:()=>{wrongOrigin=true;},
   rejectPlan:()=>{rejectPlanning=true;},

   get committed(){return committed;},
   get rolledBack(){return rolledBack;}
  };
 }

 beforeEach(()=>jest.clearAllMocks());
 afterEach(()=>jest.restoreAllMocks());

 it('reconciles partial obligations before commit',
 async()=>{
  const h=fixture();
  const result=await h.run();

  expect(result.estado).toBe('OBLIGACIONES_RECONCILIADAS');
  expect(result.obligaciones).toBe(2);
  expect(result.autorizadas.map((o:any)=>o.id))
   .toEqual([p5b,p5a].sort());

  expect(h.events).toEqual([
   'BEGIN','JIT_LOCAL','P3','DISCOVER_1',
   'AUTH_'+p5a,'PLAN','DISCOVER_2',
   ...[p5a,p5b].sort().map(id=>'AUTH_'+id),
   'COMMIT'
  ]);

  expect(h.committed).toBe(true);
  expect(h.rolledBack).toBe(false);
  h.sameRepository();
  h.protectedEffects();
 });

 it('plans missing obligations when discovery is empty',
 async()=>{
  const h=fixture();
  h.setExisting([]);

  const result=await h.run();

  expect(result.obligaciones).toBe(2);
  expect(h.plan).toHaveBeenCalledTimes(1);
  expect(h.authorize).toHaveBeenCalledTimes(2);
  expect(h.committed).toBe(true);
  h.sameRepository();
  h.protectedEffects();
 });

 it('preserves inactive durable obligations',
 async()=>{
  const h=fixture();

  h.setPlanned([p5b]);

  const result=await h.run();
  const inactive=result.autorizadas.find(
   (o:any)=>o.id===p5a
  );

  expect(inactive.distribucion.deseada).toBe(false);
  expect(result.obligaciones).toBe(2);
  h.sameRepository();
  h.protectedEffects();
 });

 it('deduplicates the complete durable identity union',
 async()=>{
  const h=fixture();

  h.setPlanned([p5a,p5b,p5a,p5b.toUpperCase()]);

  const result=await h.run();

  expect(result.obligaciones).toBe(2);
  expect(h.authorize).toHaveBeenCalledTimes(3);
  expect(h.committed).toBe(true);
  h.protectedEffects();
 });

 it('blocks existing incompatible ownership before planning',
 async()=>{
  const h=fixture();
  h.rejectAuthorization(1);

  await expect(h.run()).rejects.toThrow(
   'TEST_P4_AUTHORIZATION_FAILURE'
  );

  expect(h.plan).not.toHaveBeenCalled();
  expect(h.rolledBack).toBe(true);
  expect(h.committed).toBe(false);
  h.protectedEffects();
 });

 it('rolls back when final authorization rejects',
 async()=>{
  const h=fixture();
  h.rejectAuthorization(3);

  await expect(h.run()).rejects.toThrow(
   'TEST_P4_AUTHORIZATION_FAILURE'
  );

  expect(h.plan).toHaveBeenCalledTimes(1);
  expect(h.rolledBack).toBe(true);
  expect(h.committed).toBe(false);
  h.sameRepository();
  h.protectedEffects();
 });

 it('rolls back when institutional planning fails',
 async()=>{
  const h=fixture();
  h.rejectPlan();

  await expect(h.run()).rejects.toThrow(
   'TEST_PLANNING_FAILURE'
  );

  expect(h.discover).toHaveBeenCalledTimes(1);
  expect(h.rolledBack).toBe(true);
  expect(h.committed).toBe(false);
  h.protectedEffects();
 });

 it('rejects a planned identity not visible in the transaction',
 async()=>{
  const h=fixture();
  h.setPersisted([p5a]);

  await expect(h.run()).rejects.toThrow(
   'NM_RECUPERACION_FOCAL_P5_NO_DURABLE'
  );

  expect(h.rolledBack).toBe(true);
  expect(h.committed).toBe(false);
  h.protectedEffects();
 });

 it('rejects disappearance of a previously discovered identity',
 async()=>{
  const h=fixture();

  h.setPlanned([p5b]);
  h.setPersisted([p5b]);

  await expect(h.run()).rejects.toThrow(
   'NM_RECUPERACION_FOCAL_P5_NO_DURABLE'
  );

  expect(h.rolledBack).toBe(true);
  h.protectedEffects();
 });

 it('fails closed when no obligation is established',
 async()=>{
  const h=fixture();

  h.setExisting([]);
  h.setPlanned([]);
  h.setPersisted([]);

  await expect(h.run()).rejects.toThrow(
   'NM_RECUPERACION_FOCAL_ELEGIBILIDAD_NO_ACREDITADA'
  );

  expect(h.authorize).not.toHaveBeenCalled();
  expect(h.rolledBack).toBe(true);
  h.protectedEffects();
 });

 it.each([
  ['missing',[]],
  ['ambiguous',[{id:245},{id:246}]]
 ])('rejects %s P3 ownership',async(_name,rows)=>{
  const h=fixture();
  h.setCustody(rows as any[]);

  await expect(h.run()).rejects.toThrow(
   'NM_RECUPERACION_FOCAL_P3_NO_ACREDITADO'
  );

  expect(h.discover).not.toHaveBeenCalled();
  expect(h.plan).not.toHaveBeenCalled();
  expect(h.rolledBack).toBe(true);
  h.protectedEffects();
 });

 it('rejects an incompatible P3 returned by authorization',
 async()=>{
  const h=fixture();
  h.rejectOrigin();

  await expect(h.run()).rejects.toThrow(
   'NM_RECUPERACION_FOCAL_IDENTIDAD_INCOMPATIBLE'
  );

  expect(h.plan).not.toHaveBeenCalled();
  expect(h.rolledBack).toBe(true);
  h.protectedEffects();
 });

 it.each([
  ['actor',{actorId:0}],
  ['workspace',{workspaceId:0}],
  ['expediente',{expedienteId:null}],
  ['tenant',{clienteId:0}],
  ['company',{empresa:''}]
 ])('rejects invalid %s before opening a transaction',
 async(_name,delta)=>{
  const h=fixture();

  await expect(h.run({...scope,...delta})).rejects.toThrow(
   'NM_RECUPERACION_FOCAL_CONTEXTO_INVALIDO'
  );

  expect(sql.begin).not.toHaveBeenCalled();
  expect(h.events).toEqual([]);
  h.protectedEffects();
 });

});
