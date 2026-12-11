jest.mock('@documental/shared',()=>({NatsSubjects:{AuthValidateToken:'auth.validate'}}));
jest.mock('@documental/database',()=>{
 const tx:any={unsafe:jest.fn()};
 return{sql:Object.assign(jest.fn(),{unsafe:jest.fn(),begin:jest.fn(async(work:any)=>work(tx))})};
});
import {sql} from '@documental/database';
import {ArchivadoRuntimeService} from './archivado-runtime.service';
import {ArchivadoRepository} from './archivado.repository';
describe('manual/daily native recovery uses exact existing executor',()=>{
 const scope={empresa:'BBTEC',clienteId:1,expedienteId:6,actorId:7,workspaceId:99};
 function fixture(cutoff='2026-12-01T00:00:00Z'){
  const service:any=new ArchivadoRuntimeService({get:(k:string)=>k==='R2_NAS_ACTIVATION_FROM'?cutoff:'true'} as any,{} as any,{} as any);
  const plan=jest.spyOn(ArchivadoRepository.prototype,'planificarDocumentoNm').mockResolvedValue(['original-uuid']);
  const process=jest.spyOn(service,'procesarDistribucionScoped').mockResolvedValue({resultado:'DISTRIBUCION_VERIFICADA'});
  (sql.unsafe as jest.Mock).mockImplementation(async(q:string)=>q.includes('SELECT DISTINCT a.documento_id')?[{documento_id:701,archivo_id:702,actor_id:7}]:[{id:99}]);
  return{service,plan,process};
 }
 beforeEach(()=>jest.clearAllMocks());afterEach(()=>jest.restoreAllMocks());
 it('recovers durable logical UUID only inside the authorized native cutoff/context',async()=>{
  const h=fixture();expect(await h.service.recuperarDistribucionesNm(scope)).toEqual({recuperadas:1});
  expect(h.plan).toHaveBeenCalledWith(701,7,99);expect(h.process).toHaveBeenCalledWith(scope,'original-uuid');
  const [q,values]=(sql.unsafe as jest.Mock).mock.calls[0];expect(q).toContain('a.nm_contrato');expect(q).toContain('a.confirmado_en>=$5');expect(q).toContain("f.metadata->>'archivadoNuevo'='true'");expect(q).toContain("distrib.trabajo_estado<>'COMPLETADO'");expect(values.slice(0,4)).toEqual(['BBTEC',1,6,7]);
 });
 it('no configured cutoff means no historical discovery and no transfer',async()=>{
  const h=fixture('');expect(await h.service.recuperarDistribucionesNm(scope)).toMatchObject({recuperadas:0});expect(sql.unsafe).not.toHaveBeenCalled();expect(h.plan).not.toHaveBeenCalled();expect(h.process).not.toHaveBeenCalled();
 });
 it('an actor without active workspace cannot plan or execute',async()=>{
  const h=fixture();(sql.unsafe as jest.Mock).mockImplementation(async(q:string)=>q.includes('SELECT DISTINCT a.documento_id')?[{documento_id:701,archivo_id:702,actor_id:7}]:[]);
  expect(await h.service.recuperarDistribucionesNm(scope)).toEqual({recuperadas:0});expect(h.plan).not.toHaveBeenCalled();expect(h.process).not.toHaveBeenCalled();
 });
});
