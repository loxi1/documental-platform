import {ArchivadoRepository} from './archivado.repository';

describe('Exact missing P5 reconciliation',()=>{

 const existingId='af655bf0-dec2-43f2-b10d-dae1dbd907ed';
 const reserveId='a96e09a3-5d2d-839e-a93c-76ceb931f167';
 const mode='RECONCILIAR_FALTANTES' as const;

 function fixture(){
  const creates:any[]=[];
  const comparisons:any[]=[];
  const selected:any[]=[];

  const state={
   groups:[339],
   existing:new Map<number,any[]>(),
   incompatible:false,
   includeOther:false
  };

  function source(group:number){
   return {
    archivo_id:885,
    documento_id:924,
    version:1,
    empresa_codigo:'BBTEC',
    cliente_destino_id:1,
    expediente_id:883,
    nm_clase:'CUSTODIA_CONTABLE',
    reserva_id:reserveId,
    nas_destino:'SYNOLOGY_DEV',
    sha256:'a'.repeat(64),
    tamano_bytes:726,
    anio:2026,
    mes:group===339?12:11,
    ruta:`documentos/2026/${group===339?'12':'11'}/BBTEC/test.pdf`
   };
  }

  let activeGroup=339;

  const query=jest.fn(async(q:string,v:any[])=>{
   if(q.includes('min(w.id)')){
    return state.groups.map(id=>({
     id:String(id),workspace:10
    }));
   }

   if(q.includes('FOR UPDATE NOWAIT')){
    activeGroup=Number(v[0]);
    return [{
     contexto:{
      empresa:'BBTEC',
      clienteId:1,
      expedienteId:883
     }
    }];
   }

   if(q.includes('extract(year FROM factura.fecha_emision)')){
    const a=source(activeGroup);

    return state.includeOther
     ?[a,{...a,archivo_id:884,documento_id:923}]
     :[a];
   }

   if(q.includes('SELECT id FROM bbti_nm.distribuciones_documentales')){
    selected.push({group:activeGroup,args:v});
    return state.existing.get(activeGroup)??[];
   }

   if(q.includes('jsonb_populate_record')){
    const p=JSON.parse(v[0]);
    comparisons.push(p);

    return state.incompatible?[]:[{id:p.id}];
   }

   if(q.includes('nm_crear_distribucion')){
    const p=JSON.parse(v[0]);
    creates.push(p);
    return [];
   }

   throw new Error('UNEXPECTED_QUERY:'+q);
  });

  const repo=new ArchivadoRepository({query} as any);

  const reconcile=()=>repo.planificarDocumentoNm(
   924,5,10,885,mode
  );

  return {
   repo,query,state,creates,comparisons,
   selected,reconcile
  };
 }

 it('R01 creates a missing obligation using institutional writer',
 async()=>{
  const h=fixture();

  const ids=await h.reconcile();

  expect(ids).toHaveLength(1);
  expect(h.creates).toHaveLength(1);
  expect(h.creates[0]).toEqual(expect.objectContaining({
   id:ids[0],
   archivo_id:885,
   documento_id:924,
   version:1,
   grupo_factura_id:339
  }));
  expect(h.comparisons).toHaveLength(0);
 });

 it('R02 reuses an existing compatible UUID without writer replay',
 async()=>{
  const h=fixture();

  h.state.existing.set(339,[{id:existingId}]);

  expect(await h.reconcile()).toEqual([existingId]);
  expect(h.comparisons).toHaveLength(1);
  expect(h.comparisons[0].id).toBe(existingId);
  expect(h.creates).toHaveLength(0);
 });

 it('R03 does not rewrite an existing undesired obligation',
 async()=>{
  const h=fixture();

  const persisted={id:existingId,deseada:false};

  h.state.existing.set(339,[persisted]);

  expect(await h.reconcile()).toEqual([existingId]);

  expect(h.creates).toHaveLength(0);
  expect(persisted.deseada).toBe(false);

  expect(h.query.mock.calls.some(([q])=>
   /\bUPDATE\b\s+bbti_nm\.distribuciones_documentales/i.test(q)
  )).toBe(false);
 });

 it('R04 rejects incompatible immutable identity',
 async()=>{
  const h=fixture();

  h.state.existing.set(339,[{id:existingId}]);
  h.state.incompatible=true;

  await expect(h.reconcile()).rejects.toThrow(
   'NM_PLAN_RECONCILIACION_IDENTIDAD_INCOMPATIBLE'
  );

  expect(h.creates).toHaveLength(0);
 });

 it('R05 rejects incompatible existing cardinality',
 async()=>{
  const h=fixture();

  h.state.existing.set(339,[
   {id:existingId},
   {id:'5c3def98-d8d9-4503-82ed-3a2bd69e88d8'}
  ]);

  await expect(h.reconcile()).rejects.toThrow(
   'NM_PLAN_RECONCILIACION_IDENTIDAD_INCOMPATIBLE'
  );

  expect(h.creates).toHaveLength(0);
  expect(h.comparisons).toHaveLength(0);
 });

 it('R06 reconciles partial coverage creating only the missing P5',
 async()=>{
  const h=fixture();

  h.state.groups=[339,340];
  h.state.existing.set(339,[{id:existingId}]);

  const ids=await h.reconcile();

  expect(ids).toHaveLength(2);
  expect(ids[0]).toBe(existingId);
  expect(h.comparisons).toHaveLength(1);
  expect(h.creates).toHaveLength(1);
  expect(h.creates[0].grupo_factura_id).toBe(340);
  expect(h.creates[0].archivo_id).toBe(885);
 });

 it('R07 preserves every eligible period from institutional planning',
 async()=>{
  const h=fixture();

  h.state.groups=[339,340];

  expect(await h.reconcile()).toHaveLength(2);

  expect(h.creates.map(p=>[
   p.grupo_factura_id,p.periodo_anio,
   p.periodo_mes,p.archivo_id
  ])).toEqual([
   [339,2026,12,885],
   [340,2026,11,885]
  ]);
 });

 it('R08 excludes unrelated custodians',
 async()=>{
  const h=fixture();

  h.state.includeOther=true;

  expect(await h.reconcile()).toHaveLength(1);
  expect(h.creates).toHaveLength(1);
  expect(h.creates[0].archivo_id).toBe(885);
  expect(h.selected).toHaveLength(1);
 });

 it('R09 rejects reconciliation without exact file',
 async()=>{
  const h=fixture();

  await expect(h.repo.planificarDocumentoNm(
   924,5,10,undefined,mode
  )).rejects.toThrow(
   'NM_PLAN_RECONCILIACION_CONTEXTO_INVALIDO'
  );

  expect(h.query).not.toHaveBeenCalled();
 });

 it('R10 rejects reconciliation without workspace',
 async()=>{
  const h=fixture();

  await expect(h.repo.planificarDocumentoNm(
   924,5,undefined,885,mode
  )).rejects.toThrow(
   'NM_PLAN_RECONCILIACION_CONTEXTO_INVALIDO'
  );

  expect(h.query).not.toHaveBeenCalled();
 });

 it('R11 empty eligible groups return no planned IDs',
 async()=>{
  const h=fixture();

  h.state.groups=[];

  expect(await h.reconcile()).toEqual([]);
  expect(h.creates).toHaveLength(0);
  expect(h.comparisons).toHaveLength(0);
 });

 it('R13 preserves JSON object transport for both planning modes',
 async()=>{
  for(const focal of [true,false]){
   const h=fixture();

   if(focal){
    await h.reconcile();
   }else{
    await h.repo.planificarDocumentoNm(924,5,10,885);
   }

   const calls=h.query.mock.calls.filter(([q])=>
    q.includes('nm_crear_distribucion')
   );

   expect(calls).toHaveLength(1);

   const [query,args]=calls[0];

   expect(query).toContain(
    'nm_crear_distribucion($1::text::jsonb,$2::bigint)'
   );

   expect(typeof args[0]).toBe('string');
   expect(args[1]).toBe(5);

   expect(JSON.parse(args[0])).toEqual(
    expect.objectContaining({
     archivo_id:885,
     documento_id:924,
     version:1,
     grupo_factura_id:339
    })
   );
  }
 });

 it('R14 preserves JSON object transport for immutable comparison',
 async()=>{
  const h=fixture();

  h.state.existing.set(339,[{id:existingId}]);

  await h.reconcile();

  const calls=h.query.mock.calls.filter(([q])=>
   q.includes('jsonb_populate_record')
  );

  expect(calls).toHaveLength(1);

  const [query,args]=calls[0];

  expect(query).toContain('$1::text::jsonb');
  expect(typeof args[0]).toBe('string');
  expect(JSON.parse(args[0]).id).toBe(existingId);

  expect(h.creates).toHaveLength(0);
 });

 it('R12 preserves institutional writer replay in ordinary mode',
 async()=>{
  const h=fixture();

  h.state.existing.set(339,[{id:existingId}]);

  expect(await h.repo.planificarDocumentoNm(
   924,5,10,885
  )).toEqual([existingId]);

  expect(h.creates).toHaveLength(1);
  expect(h.creates[0].id).toBe(existingId);
  expect(h.comparisons).toHaveLength(0);
 });

});
