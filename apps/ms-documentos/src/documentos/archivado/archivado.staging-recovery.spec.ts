import {createHash} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {ArchivadoSmbAdapter} from './archivado-smb.adapter';
import {ArchivadoMoveService} from './archivado-move.service';
import {ArchivadoRepository} from './archivado.repository';
const bytes=Buffer.from('abc'),sha256=createHash('sha256').update(bytes).digest('hex');
const id='5fce0a49-398c-499e-808c-327cc7f72859',attempt='bfc2d5fa-79da-4df9-b47d-c44c540a2d11';
const row:any={reserva_id:id,nas_destino:'SYNOLOGY_DEV',ruta_relativa:'documentos/2026/12/BBTEC/OC_001_9.pdf',sha256,tamano_bytes:'3'};
const original={id:attempt,generacion:'1',staging:`documentos/2026/12/BBTEC/staging-${attempt}/payload.bin`};
function smb(){
 const adapter=new ArchivadoSmbAdapter({host:'192.168.0.198',share:'GESTION-DOCUMENTARIA',raiz:'_DEV_DOCUMENTAL_PLATFORM',usuario:'documental_platform_dev',authFile:'/synthetic/not-used',destino:'SYNOLOGY_DEV'});
 const state={present:false,missing:false,corrupt:false,collision:false,uncertain:false};const commands:string[]=[];
 const command=jest.spyOn(adapter as any,'comando').mockImplementation(async(...args:any[])=>{
  const c=String(args[0]);commands.push(c);
  if(c.startsWith('allinfo '))return state.present?'OK':'ABSENT';
  if(c.startsWith('get ')){if(state.missing)return'ABSENT';await writeFile(c.split(' ').at(-1)!,state.corrupt?Buffer.from('bad'):bytes);return'OK';}
  if(c.startsWith('rename ')){state.present=true;if(state.uncertain)throw new Error('ARCHIVADO_SMB_IO_FAILED');return state.collision?'COLLISION':'OK';}
  throw new Error('NO_NEW_PUT_COPY_OR_MKDIR');
 });
 const verify=jest.spyOn(adapter,'verificar').mockResolvedValue({sha256,bytes:3});const renew=jest.fn(async()=>{}),audit=jest.fn(async()=>{});
 const run=()=>adapter.recuperarPublicacionDesdeStaging(row,original,renew,audit);return{adapter,state,commands,command,verify,renew,audit,run};
}
describe('Bounded SMB staging recovery; transport-free only',()=>{
 it('reads only the exact existing stage and publishes once after durable callback and renewal',async()=>{
  const h=smb();expect(await h.run()).toMatchObject({publicacion:'PUBLICADO',prueba:{sha256,bytes:3}});
  expect(h.commands.map(c=>c.split(' ')[0])).toEqual(['allinfo','get','rename']);expect(h.commands[1]).toContain(original.staging);
  expect(h.renew).toHaveBeenCalledTimes(3);expect(h.audit).toHaveBeenCalledWith({sha256,bytes:3});expect(h.verify).toHaveBeenCalledWith(row);
 });
 it.each(['missing','corrupt'] as const)('holds for %s staging without publication',async kind=>{
  const h=smb();h.state[kind]=true;await expect(h.run()).rejects.toThrow(kind==='missing'?'STAGING_AUSENTE':'STAGING_INTEGRIDAD');expect(h.commands.some(c=>c.startsWith('rename '))).toBe(false);expect(h.audit).not.toHaveBeenCalled();
 });
 it('rejects foreign staging after destination absence without get or rename',async()=>{
  const h=smb();await expect(h.adapter.recuperarPublicacionDesdeStaging(row,{...original,staging:original.staging.replace(attempt,id)},h.renew,h.audit)).rejects.toThrow('INTENTO_NO_COINCIDE');expect(h.commands.map(c=>c.split(' ')[0])).toEqual(['allinfo']);
 });
 it('existing identical destination uses positive reconciliation without touching staging',async()=>{
  const h=smb();h.state.present=true;expect((await h.run()).publicacion).toBe('YA_PRESENTE');expect(h.commands).toHaveLength(1);expect(h.audit).not.toHaveBeenCalled();
 });
 it.each([null,'historical/staging-reference'])('existing valid destination accepts historical staging %s without publishing',async staging=>{
  const h=smb();h.state.present=true;expect((await h.adapter.recuperarPublicacionDesdeStaging(row,{...original,staging:staging as any},h.renew,h.audit)).publicacion).toBe('YA_PRESENTE');expect(h.commands).toHaveLength(1);expect(h.audit).not.toHaveBeenCalled();
 });
 it('existing incompatible destination never touches staging',async()=>{
  const h=smb();h.state.present=true;h.verify.mockRejectedValue(new Error('ARCHIVADO_NAS_INTEGRIDAD'));await expect(h.run()).rejects.toThrow('INTEGRIDAD');expect(h.commands).toHaveLength(1);
 });
 it.each([false,true])('publication race collision incompatible=%s never retries rename',async incompatible=>{
  const h=smb();h.state.collision=true;if(incompatible)h.verify.mockRejectedValue(new Error('ARCHIVADO_NAS_INTEGRIDAD'));
  if(incompatible)await expect(h.run()).rejects.toThrow('INTEGRIDAD');else expect((await h.run()).publicacion).toBe('COLLISION');
  expect(h.commands.filter(c=>c.startsWith('rename '))).toHaveLength(1);
 });
 it('lease lost after journal prevents publication',async()=>{
  const h=smb();h.renew.mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('LEASE_CAS_LOST'));await expect(h.run()).rejects.toThrow('LEASE_CAS_LOST');expect(h.commands.some(c=>c.startsWith('rename '))).toBe(false);
 });
 it('failed durable resume intent prevents publication',async()=>{
  const h=smb();h.audit.mockRejectedValue(new Error('RESUME_CAS_LOST'));await expect(h.run()).rejects.toThrow('RESUME_CAS_LOST');expect(h.commands.some(c=>c.startsWith('rename '))).toBe(false);
 });
 it('uncertain response is not retried; later verified destination reconciles without another rename',async()=>{
  const h=smb();h.state.uncertain=true;await expect(h.run()).rejects.toThrow('SMB_IO_FAILED');expect((await h.run()).publicacion).toBe('YA_PRESENTE');expect(h.commands.filter(c=>c.startsWith('rename '))).toHaveLength(1);
 });
});
function executor(){
 const d:any={...row,id,destino_id:id,documento_id:20,archivo_id:30,modalidad:'COPIA',deseada:true,generacion:'1',lease_token:'old',intento_abierto:true,intento_operacion:'PUBLICAR',intento_id:attempt,intento_generacion:'1',staging_relativa:original.staging,respuesta:null};
 const origin:any={...row,nas_estado:'VERIFICADO'};
 const repo:any={leerDistribucionAutorizada:jest.fn(async()=>({distribucion:d,origen:origin})),leerDistribucionFocalAutorizada:jest.fn(async()=>({distribucion:{...d},origen:origin})),quiescenciaDistribucion:jest.fn(async()=>true),reclamarDistribucion:jest.fn(async(l:any)=>{Object.assign(d,{generacion:'2',lease_token:l.token});return{...d}}),renovarDistribucion:jest.fn(async()=>{}),registrarReanudacionDistribucion:jest.fn(async()=>{}),responderDistribucion:jest.fn(async()=>{}),acreditarDistribucion:jest.fn(async()=> '78'),finalizarDistribucion:jest.fn(async()=>{}),marcarDistribucionIncierta:jest.fn(async()=>{}),registrarEjecutorDistribucionDetenido:jest.fn(async()=>{})};
 const nas:any={recuperarPublicacionDesdeStaging:jest.fn(async(_r:any,_i:any,renew:any,journal:any)=>{await renew();await journal({sha256,bytes:3});return{publicacion:'PUBLICADO',prueba:{sha256,bytes:3}}}),verificar:jest.fn(async()=>({sha256,bytes:3})),publicarSinReemplazo:jest.fn(),leerContenido:jest.fn()};
 const r2:any={leer:jest.fn(),eliminarExacto:jest.fn()};let owned=false;
 const service=new ArchivadoMoveService(repo,r2,nas,{conExclusion:async(_r:any,work:any)=>{owned=true;try{return await work()}finally{owned=false}}}as any);
 return{d,repo,nas,r2,service,owned:()=>owned,run:()=>service.procesarDistribucionExacta(id,4,8)};
}
describe('Same-attempt institutional recovery',()=>{
 it('claims CONCILIAR, revalidates P4, journals, records real response and independent proof before finalization',async()=>{
  const h=executor();h.repo.registrarReanudacionDistribucion.mockImplementation(async()=>{expect(h.owned()).toBe(true)});
  expect(await h.run()).toBe('DISTRIBUCION_VERIFICADA');expect(h.repo.reclamarDistribucion).toHaveBeenCalledWith(expect.objectContaining({id}),'CONCILIAR',expect.any(Date));
  expect(h.nas.recuperarPublicacionDesdeStaging.mock.calls[0][1]).toEqual(original);expect(h.d.intento_id).toBe(attempt);expect(h.d.intento_generacion).toBe('1');
  expect(h.repo.responderDistribucion).toHaveBeenCalledWith(expect.objectContaining({generacion:'2'}),attempt,true,'OK');
  expect(h.nas.verificar.mock.invocationCallOrder[0]).toBeLessThan(h.repo.acreditarDistribucion.mock.invocationCallOrder[0]);expect(h.repo.acreditarDistribucion.mock.invocationCallOrder[0]).toBeLessThan(h.repo.finalizarDistribucion.mock.invocationCallOrder[0]);
  expect(h.nas.publicarSinReemplazo).not.toHaveBeenCalled();expect(h.nas.leerContenido).not.toHaveBeenCalled();expect(h.r2.leer).not.toHaveBeenCalled();
 });
 it('missing durable quiescence holds without claim or physical work',async()=>{const h=executor();h.repo.quiescenciaDistribucion.mockResolvedValue(false);expect(await h.run()).toBe('CONCILIACION_REQUERIDA');expect(h.repo.reclamarDistribucion).not.toHaveBeenCalled();expect(h.nas.recuperarPublicacionDesdeStaging).not.toHaveBeenCalled()});
 it('JSON bigint numbers from the authorized read match typed bigint strings from claim',async()=>{const h=executor();h.repo.leerDistribucionFocalAutorizada.mockImplementation(async()=>({distribucion:{...h.d,generacion:2,intento_generacion:1},origen:{}}));expect(await h.run()).toBe('DISTRIBUCION_VERIFICADA');expect(h.nas.recuperarPublicacionDesdeStaging.mock.calls[0][1].generacion).toBe('1')});
 it('lost claim CAS prevents any physical work',async()=>{const h=executor();h.repo.reclamarDistribucion.mockRejectedValue(new Error('CAS_LOST'));await expect(h.run()).rejects.toThrow('CAS_LOST');expect(h.nas.recuperarPublicacionDesdeStaging).not.toHaveBeenCalled()});
 it('context changed after claim prevents physical work',async()=>{const h=executor();h.repo.leerDistribucionFocalAutorizada.mockImplementation(async()=>({distribucion:{...h.d,deseada:false},origen:{}}));await expect(h.run()).rejects.toThrow('CONTEXTO_CAMBIO');expect(h.nas.recuperarPublicacionDesdeStaging).not.toHaveBeenCalled()});
 it('missing staging preserves open attempt and original error',async()=>{const h=executor();h.nas.recuperarPublicacionDesdeStaging.mockRejectedValue(new Error('NM_STAGING_AUSENTE'));await expect(h.run()).rejects.toThrow('STAGING_AUSENTE');expect(h.repo.finalizarDistribucion).not.toHaveBeenCalled();expect(h.d.intento_abierto).toBe(true);expect(h.repo.registrarEjecutorDistribucionDetenido).toHaveBeenCalledWith(expect.anything(),8,attempt,{original:'NM_STAGING_AUSENTE'})});
 it('records original and secondary sanitized errors without replacing the original',async()=>{const h=executor();h.nas.recuperarPublicacionDesdeStaging.mockRejectedValue(new Error('ARCHIVADO_SMB_IO_FAILED'));h.repo.marcarDistribucionIncierta.mockRejectedValue(new Error('55P03'));let error:any;try{await h.run()}catch(e){error=e}expect(error).toBeInstanceOf(AggregateError);expect(error.errors[0].message).toBe('ARCHIVADO_SMB_IO_FAILED');expect(h.repo.registrarEjecutorDistribucionDetenido).toHaveBeenLastCalledWith(expect.anything(),8,attempt,{original:'ARCHIVADO_SMB_IO_FAILED',secundario:'55P03'})});
 it('positive destination never invents another response',async()=>{const h=executor();h.d.respuesta={exito:true};h.nas.recuperarPublicacionDesdeStaging.mockResolvedValue({publicacion:'YA_PRESENTE',prueba:{sha256,bytes:3}});expect(await h.run()).toBe('DISTRIBUCION_VERIFICADA');expect(h.repo.responderDistribucion).not.toHaveBeenCalled()});
 it('durable resume audit fences ownership, lease, attempt, identity and quiescence with consecutive binds',async()=>{
  let captured:any;const repo=new ArchivadoRepository({query:async(q,v)=>{captured={q,v};return[{id:'1'}]as any}});
  await repo.registrarReanudacionDistribucion({id,generacion:'2',token:attempt,actorId:4},8,attempt,{sha256,bytes:3});
  expect([...new Set([...captured.q.matchAll(/\$(\d+)/g)].map((m:any)=>Number(m[1])))].sort((a:any,b:any)=>a-b)).toEqual([1,2,3,4,5,6,7,8]);expect(captured.v).toHaveLength(8);
  for(const text of ["p.propietario_tipo='DISTRIBUCION'","d.operacion='CONCILIAR'",'d.lease_hasta>clock_timestamp()',"d.intento_operacion='PUBLICAR'",'d.respuesta IS NULL','NM_EJECUTOR_DISTRIBUCION_DETENIDO'])expect(captured.q).toContain(text);
 });
 it('quiescence query rejects any resume newer than the stop or not covered by lease generation',async()=>{
  let query='';const repo=new ArchivadoRepository({query:async(q)=>{query=q;return[]as any}});
  expect(await repo.quiescenciaDistribucion(id)).toBe(false);
  for(const field of ['NM_REANUDACION_STAGING_VERIFICADO','r.id>=e.id',"(e.despues->>'generacionLease') IS NULL","(e.despues->>'generacionLease')::bigint<(r.despues->>'generacionLease')::bigint"])expect(query).toContain(field);
 });
 it('stop audit records lease generation distinct from original attempt generation',async()=>{
  let query='';const repo=new ArchivadoRepository({query:async(q)=>{query=q;return[{id:'1'}]as any}});
  await repo.registrarEjecutorDistribucionDetenido({id,generacion:'3',token:attempt,actorId:4},8,attempt,{original:'ERROR'});
  expect(query).toContain("'generacionIntento',d.intento_generacion,'generacionLease',d.generacion");
 });
 it('SMB diagnostics reach durable original and secondary error records without raw output',async()=>{
  const h=executor(),error=Object.assign(new Error('ARCHIVADO_SMB_IO_FAILED'),{diagnosticoSmb:{fase:'rename',ntStatus:['NT_STATUS_ACCESS_DENIED','secret-value'],exitCode:1,signal:null,timeout:false,raw:'SECRET'}});
  h.nas.recuperarPublicacionDesdeStaging.mockRejectedValue(error);await expect(h.run()).rejects.toThrow('SMB_IO_FAILED');
  const detail=h.repo.registrarEjecutorDistribucionDetenido.mock.calls[0][3];expect(detail.smb.ntStatus).toEqual(['NT_STATUS_ACCESS_DENIED']);expect(JSON.stringify(detail)).not.toContain('SECRET');
 });

});
