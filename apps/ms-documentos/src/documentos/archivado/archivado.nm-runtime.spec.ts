jest.mock('@documental/shared',()=>({NatsSubjects:{AuthValidateToken:'auth.validate'}}));
jest.mock('@documental/database',()=>({sql:{unsafe:jest.fn(),reserve:jest.fn()}}));
import {sql} from '@documental/database';
import {ArchivadoRuntimeService} from './archivado-runtime.service';
describe('NM exact distribution runtime (offline)',()=>{
 const id='5fce0a49-398c-499e-808c-327cc7f72859';
 function fixture(){
  const c:any={unsafe:jest.fn(async(q:string)=>q.includes('unlock')?[{unlocked:true}]:[{locked:true}]),release:jest.fn()};
  const service:any=new ArchivadoRuntimeService({get:()=> 'true'} as any,{} as any,{} as any);
  service.scope=jest.fn(async(expedienteId:number)=>({empresa:'BBTEC',clienteId:1,expedienteId,actorId:4,workspaceId:5}));
  const executor={procesarDistribucionExacta:jest.fn(async()=> 'DISTRIBUCION_VERIFICADA')};
  service.construirEjecutor=jest.fn(async()=>executor);
  (sql.reserve as jest.Mock).mockResolvedValue(c);
  (sql.unsafe as jest.Mock).mockResolvedValue([{distribucion:{destino_id:id,empresa_codigo:'BBTEC',cliente_destino_id:1,expediente_id:6},origen:{}}]);
  return{service,c,executor};
 }
 beforeEach(()=>jest.clearAllMocks());
 it('retains nm-destino on the same reserved session supplied to all executor SQL',async()=>{
  const h=fixture();expect(await h.service.procesarDistribucion(6,id,'Bearer synthetic')).toEqual({distribucionId:id,resultado:'DISTRIBUCION_VERIFICADA'});
  expect(h.service.scope).toHaveBeenCalledWith(6,'Bearer synthetic',true);
  expect(h.service.construirEjecutor).toHaveBeenCalledWith(expect.any(Object),undefined,h.c);
  expect(h.c.unsafe.mock.calls[0][1]).toEqual(['nm-destino:'+id]);expect(h.c.unsafe.mock.calls[1][0]).toContain('pg_advisory_unlock');expect(h.c.release).toHaveBeenCalledTimes(1);
 });
 it('refuses occupied destination before constructing a physical executor',async()=>{
  const h=fixture();h.c.unsafe.mockResolvedValue([{locked:false}]);
  await expect(h.service.procesarDistribucion(6,id,'Bearer synthetic')).rejects.toThrow('NM_DESTINO_EN_OPERACION_EXTERNA');expect(h.service.construirEjecutor).not.toHaveBeenCalled();expect(h.c.release).toHaveBeenCalledTimes(1);
 });
 it('rejects a foreign expediente before reserving any physical execution session',async()=>{
  const h=fixture();await expect(h.service.procesarDistribucion(99,id,'Bearer synthetic')).rejects.toThrow('NM_DISTRIBUCION_CONTEXTO_NO_AUTORIZADO');expect(sql.reserve).not.toHaveBeenCalled();
 });
 it('does not return a session to the pool when its unlock is not accredited',async()=>{
  const h=fixture();h.c.unsafe.mockImplementation(async(q:string)=>q.includes('unlock')?[{unlocked:false}]:[{locked:true}]);
  await expect(h.service.procesarDistribucion(6,id,'Bearer synthetic')).rejects.toThrow('NM_DESTINO_UNLOCK_NO_ACREDITADO');expect(h.c.release).not.toHaveBeenCalled();
 });
});
