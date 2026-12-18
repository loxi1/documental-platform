import {autorizarVersionFocal,seleccionarOriginalVersion,identidadVersionFocal} from './archivado-version-focal';

describe('Accepted version contextual authorization (offline)',()=>{
 const scope={empresa:'BBTEC',clienteId:1,expedienteId:33,actorId:5,workspaceId:10};
 function fixture(){
  const f:any={id:91002,documento_id:91001,version:2,estado:'activo',estado_documental:'confirmado',
   empresa_documental:'BBTEC',empresa_codigo:'BBTEC',cliente_destino_id:1,expediente_id:null,workspace_id:999,
   metadata:{versionado:{accion:'AGREGADO_COMO_VERSION',documentoIdDestino:91001,archivoId:91002,version:2}},
   es_version_actual:false,storage_provider:'r2',storage_bucket:'synthetic',storage_key:'candidate.pdf',bytes:726,hash_sha256:'a'.repeat(64)};
  const h={f,principals:[{principal_id:44}],contexts:[{contexto:{empresa:'BBTEC',clienteId:1,expedienteId:33,principalId:44}}],
   originals:[{expediente_id:33,ruta_original:'documentos/2026/12/BBTEC/OC_001.pdf'}],association:true,changedUnderAnchor:false,principalReads:0,anchored:false,queries:[] as string[]};
  const db={query:jest.fn(async(q:string,v:any[])=>{
   h.queries.push(q);
   if(q.includes('SELECT DISTINCT p.id')){h.principalReads++;return h.changedUnderAnchor&&h.anchored?[]:h.principals;}
   if(q.includes('nm_adquirir_anclas')){h.anchored=true;return [];}
   if(q.startsWith('SELECT id FROM documentos.documentos WHERE'))return [{id:91001}];
   if(q.startsWith('SELECT bbti_nm.nm_actor_contexto')){
    if(v[0]!==5||v[1]!==10)throw new Error('NM_ACTOR_CONTEXTO_NO_AUTORIZADO');
    expect(v).toEqual([5,10,44]);return h.contexts;
   }
   if(q.startsWith('SELECT f.*'))return [h.f];
   if(q.includes('SELECT coalesce(a.ruta_relativa'))return h.originals;
   if(q.includes('nm_documento_en_principal'))return [{autorizado:h.association}];
   throw new Error('UNEXPECTED_QUERY');
  })};
  const run=(s:any=scope,confirmacion=false,pre?:any)=>autorizarVersionFocal(db as any,s,91001,91002,2,confirmacion,pre);
  return {h,db,run};
 }
 test('valid accepted noncurrent version; original NAS and another uploader workspace allowed',async()=>{
  const x=fixture();const result=await x.run();
  expect(result.f.es_version_actual).toBe(false);expect(result.f.workspace_id).toBe(999);
  const q=x.h.queries.find(v=>v.includes('SELECT coalesce(a.ruta_relativa'))!;
  expect(q).not.toContain("v.storage_provider='r2'");expect(q).toContain('FOR SHARE OF v');
  expect(x.h.queries.every(q=>!/^\s*(UPDATE|INSERT|DELETE)/.test(q))).toBe(true);
  expect(x.h.queries.join(' ')).not.toMatch(/LIMIT\s+1/);
 });
 test.each(['actorId','workspaceId','clienteId','expedienteId'])('invalid %s before queries',async key=>{
  const x=fixture();await expect(x.run({...scope,[key]:0})).rejects.toThrow('NO_AUTORIZADA');
  expect(x.db.query).not.toHaveBeenCalled();
 });
 test.each(['actorId','workspaceId'])('different positive authenticated %s rejected by institutional SQL before accepted-file access',async key=>{
  const x=fixture();await expect(x.run({...scope,[key]:99})).rejects.toThrow('NM_ACTOR_CONTEXTO_NO_AUTORIZADO');
  expect(x.h.queries.some(q=>q.startsWith('SELECT f.*'))).toBe(false);
 });
 test.each([
  ['documento_id',99],['id',99],['version',3],['estado_documental','borrador'],['estado','anulado'],
  ['empresa_codigo','AJENA'],['empresa_documental','AJENA'],['cliente_destino_id',2],['expediente_id',34]
 ])('wrong accepted row %s rejects',async(key,value)=>{
  const x=fixture();x.h.f[key as string]=value;await expect(x.run()).rejects.toThrow('NO_AUTORIZADA');
 });
 test.each(['accion','documentoIdDestino','archivoId','version'])('acceptance metadata incompatible: %s',async key=>{
  const x=fixture();x.h.f.metadata.versionado[key]='invalid';await expect(x.run()).rejects.toThrow('NO_AUTORIZADA');
 });
 test('acceptance absent rejects',async()=>{const x=fixture();x.h.f.metadata={};await expect(x.run()).rejects.toThrow('NO_AUTORIZADA');});
 test.each(['empresa','clienteId','expedienteId','principalId'])('SQL context mismatch %s',async key=>{
  const x=fixture();(x.h.contexts[0].contexto as any)[key]='other';await expect(x.run()).rejects.toThrow('NO_AUTORIZADA');
 });
 test.each([[],[{principal_id:44},{principal_id:45}]].map(principals=>({principals})))('missing/inactive or ambiguous principal $principals',async({principals})=>{
  const x=fixture();x.h.principals=principals;await expect(x.run()).rejects.toThrow('NO_AUTORIZADA');
 });
 test('actor SQL rejection propagates before reading/mutating accepted file',async()=>{
  const x=fixture();x.db.query.mockRejectedValueOnce(new Error('NM_ACTOR_CONTEXTO_NO_AUTORIZADO'));
  await expect(x.run()).rejects.toThrow('NM_ACTOR');expect(x.db.query).toHaveBeenCalledTimes(1);
 });
 test.each([[],[{expediente_id:33},{expediente_id:33}],[{expediente_id:34}]].map(originals=>({originals})))('original ambiguity/context $originals',async({originals})=>{
  const x=fixture();x.h.originals=originals as any;await expect(x.run()).rejects.toThrow('NO_AUTORIZADA');
 });
 test('active membership rechecked under context/file locks',async()=>{
  const x=fixture();x.h.association=false;await expect(x.run()).rejects.toThrow('NO_AUTORIZADA');
  expect(x.h.queries[1]).toContain('nm_actor_contexto');expect(x.h.queries[2]).toContain('FOR SHARE OF f,d');
 });
 test('ordinary original selector retains R2 predicate and argument contract',async()=>{
  const db={query:jest.fn(async()=>[])};
  await seleccionarOriginalVersion(db as any,{documento_id:1,id:2,empresa_codigo:'BBTEC',cliente_destino_id:1},true);
  expect(db.query).toHaveBeenCalledWith(expect.stringContaining("v.storage_provider='r2'"),[1,2,'BBTEC',1]);
 });
 test('final phase takes institutional update locks before CAS, avoiding shared-lock upgrade',async()=>{
  const x=fixture();const pre=await x.run();x.h.queries.splice(0);await x.run(scope,true,pre);expect(x.h.queries.some(q=>q.includes('FOR UPDATE OF f NOWAIT'))).toBe(true);
 });
 test('immutable identity detects physical or original context drift',async()=>{
  const x=fixture();const v=await x.run();const original=identidadVersionFocal(v);
  v.f.hash_sha256='b'.repeat(64);expect(identidadVersionFocal(v)).not.toBe(original);
 });
 test('institutional anchors in locked phase precede actor and row locks, after committed A0 authorization',async()=>{
  const x=fixture();const pre=await x.run();expect(x.h.queries.some(q=>q.includes('nm_adquirir_anclas'))).toBe(false);
  x.h.queries.splice(0);await x.run(scope,false,pre);
  expect(x.h.queries[0]).toContain('nm_adquirir_anclas');
  expect(x.h.queries.findIndex(q=>q.includes('nm_actor_contexto'))).toBeGreaterThan(0);
  expect(x.db.query.mock.calls.find(c=>c[0].includes('nm_adquirir_anclas'))![1]).toEqual([JSON.stringify([{clase:'DOCUMENTO',llave:'91001',modo:'S'}])]);
 });
 test('membership changing before anchor acquisition rejects under the institutional fence',async()=>{
  const x=fixture();const pre=await x.run();x.h.changedUnderAnchor=true;await expect(x.run(scope,false,pre)).rejects.toThrow('NO_AUTORIZADA');
  expect(x.h.queries.some(q=>q.includes('nm_adquirir_anclas'))).toBe(true);
 });
 test('bad acceptance never invokes guard bookkeeping',async()=>{
  const x=fixture();x.h.f.metadata={};await expect(x.run()).rejects.toThrow('NO_AUTORIZADA');
  expect(x.h.queries.some(q=>q.includes('nm_adquirir_anclas'))).toBe(false);
 });

});
