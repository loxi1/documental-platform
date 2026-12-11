jest.mock('@documental/database',()=>({sql:{}}));
import {ArchivadoDocumentalService} from './archivado-documental.service';
import {ArchivadoRepository} from './archivado.repository';
describe('durable planning reuses institutionally authorized business transaction',()=>{
 it('collects exact logical IDs in stable group order without physical I/O',async()=>{
  const query=jest.fn(async()=>[{id:'2',workspace:99},{id:'3',workspace:99}]);const repo=new ArchivadoRepository({query} as any);
  const plan=jest.spyOn(repo,'planificarGrupoNm').mockResolvedValueOnce(['original-uuid']).mockResolvedValueOnce(['other-uuid']);
  expect(await repo.planificarDocumentoNm(701,7,99)).toEqual(['original-uuid','other-uuid']);
  expect(plan.mock.calls).toEqual([[2,7,99],[3,7,99]]);const q=(query.mock.calls[0] as any)[0];expect(q).toContain('a.nm_contrato');expect(q).toContain('a.confirmado_en IS NOT NULL');expect(q).toContain('ORDER BY g.id');
 });
 it('never invents historical plans with no confirmed native source',async()=>{
  const query=jest.fn(async()=>[]);const repo=new ArchivadoRepository({query} as any),plan=jest.spyOn(repo,'planificarGrupoNm');expect(await repo.planificarDocumentoNm(701,7,99)).toEqual([]);expect(plan).not.toHaveBeenCalled();
 });
 it('rejects missing actor without looking for a privileged fallback',async()=>{
  const query=jest.fn();await expect(new ArchivadoRepository({query} as any).planificarDocumentoNm(701,0)).rejects.toThrow();expect(query).not.toHaveBeenCalled();
 });
});


describe('link-only business events persist native distribution plans before commit',()=>{
 afterEach(()=>jest.restoreAllMocks());
 it('uses the existing planner and collector without reserving or moving historical files',async()=>{
  const registrar=jest.fn();const service=new ArchivadoDocumentalService({get:()=> 'true'} as any,{registrar} as any);
  const plan=jest.spyOn(ArchivadoRepository.prototype,'planificarGrupoNm').mockResolvedValue(['existing-uuid']);
  const unsafe=jest.fn(async(q:string)=>q.includes('min(w.id)')?[{workspace:99}]:[{documento_id:701,archivo_id:702}]);
  await service.planificarGrupoConfirmadoNm({unsafe},20,7,99);
  expect(plan).toHaveBeenCalledWith(20,7,99);expect(registrar).toHaveBeenCalledWith(701,702,{actorId:7,workspaceId:99});
  expect(unsafe.mock.calls.some(([q])=>q.includes('INSERT INTO documentos.archivados'))).toBe(false);
 });
 it('propagates a failed durable plan before publishing a postcommit intent',async()=>{
  const registrar=jest.fn();const service=new ArchivadoDocumentalService({get:()=> 'true'} as any,{registrar} as any);
  jest.spyOn(ArchivadoRepository.prototype,'planificarGrupoNm').mockRejectedValue(new Error('PLAN_CONFLICT'));
  await expect(service.planificarGrupoConfirmadoNm({unsafe:async()=>[{workspace:99}]},20,7,99)).rejects.toThrow('PLAN_CONFLICT');expect(registrar).not.toHaveBeenCalled();
 });
});


describe('Guide version fan-out uses linked invoice periods, independently of payments',()=>{
 afterEach(()=>jest.restoreAllMocks());
 it('plans the same version for every authorized linked invoice and keeps its exact period/path',async()=>{
  const payloads:any[]=[];
  const query=jest.fn(async(q:string,v:any[])=>{
   if(q.includes('min(w.id)'))return [{id:'309',workspace:9},{id:'310',workspace:9}];
   if(q.includes('FOR UPDATE NOWAIT'))return [{contexto:{empresa:'BBTEC',clienteId:1,expedienteId:3}}];
   if(q.includes('extract(year FROM factura.fecha_emision)'))return [{archivo_id:780,documento_id:828,version:2,
     empresa_codigo:'BBTEC',cliente_destino_id:1,expediente_id:3,nm_clase:'MAESTRO_RECEPCION',
     reserva_id:'f494e28f-6b34-8b43-a0e3-7cba3c2f0433',nas_destino:'SYNOLOGY_DEV',sha256:'a'.repeat(64),tamano_bytes:245446,
     anio:2026,mes:v[0]===309?4:5,ruta:`documentos/2026/${v[0]===309?'04':'05'}/BBTEC/OC_003160_309__GUIA_TC01-9435_20100246172__V2.pdf`}];
   if(q.includes('nm_crear_distribucion'))payloads.push(JSON.parse(v[0]));
   return [];
  });
  const repo=new ArchivadoRepository({query} as any);
  const ids=await repo.planificarDocumentoNm(828,2,9);
  expect(ids).toHaveLength(2);expect(payloads.map(p=>[p.grupo_factura_id,p.periodo_mes,p.version,p.archivo_id])).toEqual([[309,4,2,780],[310,5,2,780]]);
  expect(payloads.map(p=>p.ruta_relativa)).toEqual(expect.arrayContaining([
    expect.stringContaining('/2026/04/'),expect.stringContaining('/2026/05/')
  ]));
  expect(query.mock.calls.every(([q])=>!q.includes('documentoReferenciado'))).toBe(true);
  expect(query.mock.calls[0][0]).toContain('nm_justificaciones');
  expect(query.mock.calls[0][1]).toEqual([828,2,9]);
 });
 it('confirming the master version persists the plan and emits the authenticated actor',async()=>{
  const registrar=jest.fn(),plan=jest.spyOn(ArchivadoRepository.prototype,'planificarDocumentoNm').mockResolvedValue(['distribution']);
  const confirmar=jest.spyOn(ArchivadoRepository.prototype,'confirmar').mockResolvedValue(undefined);
  const service=new ArchivadoDocumentalService({get:(k:string)=>k==='R2_NAS_ARCHIVE_ENABLED'?'true':undefined} as any,{registrar} as any);
  const file={id:780,documento_id:828,version:2,metadata:{archivadoReserva:{reservaId:'master'}},empresa_codigo:'BBTEC',cliente_destino_id:1};
  const tx={unsafe:jest.fn(async(q:string)=>q.includes('SELECT f.*')?[file]:[])};
  await service.registrarDocumentoConfirmado(tx,828,2,'VERSION_ACEPTADA',780,9);
  expect(confirmar).toHaveBeenCalledWith('master',780,828,2);
  expect(plan).toHaveBeenCalledWith(828,2,9,780);expect(registrar).toHaveBeenCalledWith(828,780,{actorId:2,workspaceId:9});
  expect(confirmar.mock.invocationCallOrder[0]).toBeLessThan(plan.mock.invocationCallOrder[0]);
  expect(plan.mock.invocationCallOrder[0]).toBeLessThan(registrar.mock.invocationCallOrder[0]);
 });
});

describe('exact version planning excludes unrelated custodians before business COMMIT',()=>{
 afterEach(()=>jest.restoreAllMocks());
 it('persists only V4 once per linked group, without re-creating the six other sources of each group',async()=>{
  const creates:any[]=[];
  const query=jest.fn(async(q:string,v:any[])=>{
   if(q.includes('min(w.id)'))return [{id:'309',workspace:9},{id:'310',workspace:9}];
   if(q.includes('FOR UPDATE NOWAIT'))return [{contexto:{empresa:'BBTEC',clienteId:1,expedienteId:3}}];
   if(q.includes('extract(year FROM factura.fecha_emision)'))return [775,780,783,789,779,781,782].map(id=>({
    archivo_id:id,documento_id:id===789?828:999,version:id===789?4:1,
    empresa_codigo:'BBTEC',cliente_destino_id:1,expediente_id:3,nm_clase:'MAESTRO_RECEPCION',reserva_id:'master',
    nas_destino:'SYNOLOGY_DEV',sha256:'a'.repeat(64),tamano_bytes:10,anio:2026,mes:v[0]===309?4:5,ruta:'approved.pdf'
   }));
   if(q.includes('nm_crear_distribucion')){
    const p=JSON.parse(v[0]);if(p.archivo_id!==789)throw Error('UNRELATED_SLOW_WORK_MUST_NOT_ENTER_CONFIRMATION');creates.push(p);
   }
   return [];
  });
  const repo=new ArchivadoRepository({query} as any);
  expect(await repo.planificarDocumentoNm(828,2,9,789)).toHaveLength(2);
  expect(creates.map(p=>[p.grupo_factura_id,p.archivo_id,p.version,p.periodo_mes])).toEqual([[309,789,4,4],[310,789,4,5]]);
  expect(query.mock.calls.filter(([q])=>q.includes('SELECT id FROM bbti_nm.distribuciones_documentales'))).toHaveLength(2);
 });
 it('does not silently commit if an eligible group lacks the exact confirmed custody',async()=>{
  const query=jest.fn(async(q:string)=>q.includes('FOR UPDATE NOWAIT')?[{contexto:{empresa:'BBTEC',clienteId:1,expedienteId:3}}]:[]);
  await expect(new ArchivadoRepository({query} as any).planificarGrupoNm(309,2,9,789)).rejects.toThrow('NM_PLAN_VERSION_SIN_CUSTODIA');
  expect(query.mock.calls.some(([q])=>q.includes('nm_crear_distribucion'))).toBe(false);
 });
});
