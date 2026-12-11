import {ArchivadoRepository,DistribucionNmLease} from './archivado.repository';
describe('P4/P5 typed SQL transition adapters (offline)',()=>{
 const lease:DistribucionNmLease={id:'53fae47c-720c-4cc5-a872-f78ef85c8727',token:'5012ff3b-432a-4716-b8df-df74ca72e338',generacion:'9007199254740993',actorId:7};
 const intento='eb2c2e55-c621-4ad7-b25b-194b19de2e01';
 it('preserves bigint generation text and calls only six approved typed functions',async()=>{
  const query=jest.fn(async()=>[{id:lease.id}]);const repo=new ArchivadoRepository({query} as any);
  await repo.reclamarDistribucion(lease,'PUBLICAR',new Date('2099-01-01'));
  await repo.renovarDistribucion(lease,new Date('2099-01-02'));
  await repo.iniciarDistribucion(lease,intento,null);
  await repo.responderDistribucion(lease,intento,true,'OK');
  await repo.marcarDistribucionIncierta(lease,'NM_IO_INCIERTO');
  await repo.finalizarDistribucion(lease,'123');
  const names=['reclamar','renovar','iniciar','respuesta','incierta','finalizar'];
  query.mock.calls.forEach((call:any,index)=>{expect(call[0]).toContain('bbti_nm.nm_distribucion_'+names[index]);expect(call[1][1]).toBe(lease.generacion);expect(call[0]).not.toContain('UPDATE');});
 });
 it.each([{actorId:0},{token:'forged'},{id:'other'},{generacion:'1.5'}])('invalid lease %j performs no SQL',async change=>{
  const query=jest.fn();await expect(new ArchivadoRepository({query} as any).iniciarDistribucion({...lease,...change},intento,null)).rejects.toThrow('NM_LEASE_DISTRIBUCION_INVALIDO');expect(query).not.toHaveBeenCalled();
 });
 it('rejects arbitrary response codes, malformed audit identities and unsanitized errors',async()=>{
  const query=jest.fn(),repo=new ArchivadoRepository({query} as any);
  await expect(repo.responderDistribucion(lease,intento,true,'EXECUTE' as any)).rejects.toThrow();
  await expect(repo.finalizarDistribucion(lease,'1;other')).rejects.toThrow();
  await expect(repo.marcarDistribucionIncierta(lease,'stack or secret')).rejects.toThrow();expect(query).not.toHaveBeenCalled();
 });
});
