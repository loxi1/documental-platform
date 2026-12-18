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

describe('Exact focal P4 authorization (offline)',()=>{
 const id='53fae47c-720c-4cc5-a872-f78ef85c8727';
 const actorId=7,workspaceId=10,documentoId=924,archivoId=885;

 it.each(['DIRECTA','COPIA'])(
  'returns the same authorized SQL row for %s with one query',
  async modalidad=>{
   const row={
    distribucion:{id,modalidad,deseada:true},
    origen:{reserva_id:id}
   };
   const query=jest.fn(async(_sql:string,_args:unknown[])=>[row]);
   const repo=new ArchivadoRepository({query} as any);

   const result=await repo.leerDistribucionFocalAutorizada(
    id,actorId,workspaceId,documentoId,archivoId
   );

   expect(result).toBe(row);
   expect(query).toHaveBeenCalledTimes(1);

   const [sql,args]=query.mock.calls[0];
   expect(args).toEqual([
    id,actorId,workspaceId,documentoId,archivoId
   ]);

   expect(sql).toContain('bbti_nm.nm_actor_contexto');
   expect(sql).toContain('d.id=$1::uuid');
   expect(sql).toContain('d.documento_id=$4::integer');
   expect(sql).toContain('d.archivo_id=$5::integer');
   expect(sql).toContain('a.expediente_id=d.expediente_id');
   expect(sql).toContain('a.confirmado_en IS NOT NULL');
   expect(sql).toContain('po.archivado_propietario=a.reserva_id');
   expect(sql).toContain('pd.distribucion_propietario=d.id');
   expect(sql).toContain('pd.id=d.id');
   expect(sql).toContain('pd.id=po.id');
   expect(sql).toContain('f.hash_sha256=a.sha256');

   for(const transient of [
    'archivadoNuevo','f.storage_provider',
    'f.storage_bucket','f.storage_key',
    'd.deseada','doc.nm_contrato','f.es_version_actual'
   ])expect(sql).not.toContain(transient);
  }
 );

 it.each(['DIRECTA','COPIA'])(
  'returns persisted %s deseada=false without changing it',
  async modalidad=>{
   const row={
    distribucion:{id,modalidad,deseada:false},
    origen:{reserva_id:id}
   };
   const query=jest.fn(async()=>[row]);
   const repo=new ArchivadoRepository({query} as any);

   const result=await repo.leerDistribucionFocalAutorizada(
    id,actorId,workspaceId,documentoId,archivoId
   );

   expect(result).toBe(row);
   expect(result.distribucion.deseada).toBe(false);
   expect(query).toHaveBeenCalledTimes(1);
  }
 );

 it.each([0,2])(
  'rejects SQL cardinality %s',
  async count=>{
   const query=jest.fn(async()=>Array.from(
    {length:count},()=>({distribucion:{id},origen:{}})
   ));
   const repo=new ArchivadoRepository({query} as any);

   await expect(repo.leerDistribucionFocalAutorizada(
    id,actorId,workspaceId,documentoId,archivoId
   )).rejects.toThrow(
    'NM_DISTRIBUCION_FOCAL_PROPIEDAD_NO_ACREDITADA'
   );
  }
 );

 it.each([
  [0,885],
  [924,0],
  [-1,885],
  [924,1.5],
  [Number.MAX_SAFE_INTEGER+1,885]
 ])('rejects malformed identity %s/%s before SQL',async(doc,file)=>{
  const query=jest.fn();
  const repo=new ArchivadoRepository({query} as any);

  await expect(repo.leerDistribucionFocalAutorizada(
   id,actorId,workspaceId,doc,file
  )).rejects.toThrow(
   'NM_DISTRIBUCION_FOCAL_IDENTIDAD_INVALIDA'
  );

  expect(query).not.toHaveBeenCalled();
 });

 it('rejects invalid workspace before SQL',async()=>{
  const query=jest.fn();
  const repo=new ArchivadoRepository({query} as any);

  await expect(repo.leerDistribucionFocalAutorizada(
   id,actorId,0,documentoId,archivoId
  )).rejects.toThrow('NM_WORKSPACE_DISTRIBUCION_INVALIDO');

  expect(query).not.toHaveBeenCalled();
 });

 it('rejects malformed UUID before SQL',async()=>{
  const query=jest.fn();
  const repo=new ArchivadoRepository({query} as any);

  await expect(repo.leerDistribucionFocalAutorizada(
   'forged',actorId,workspaceId,documentoId,archivoId
  )).rejects.toThrow();

  expect(query).not.toHaveBeenCalled();
 });

 it('preserves ordinary reader scope and three parameters',async()=>{
  const row={distribucion:{id},origen:{}};
  const query=jest.fn(async(_sql:string,_args:unknown[])=>[row]);
  const repo=new ArchivadoRepository({query} as any);

  expect(await repo.leerDistribucionAutorizada(
   id,actorId,workspaceId
  )).toBe(row);

  expect(query).toHaveBeenCalledTimes(1);
  const [sql,args]=query.mock.calls[0];

  expect(args).toEqual([id,actorId,workspaceId]);
  expect(sql).toContain('bbti_nm.nm_actor_contexto');
  expect(sql).toContain('a.confirmado_en IS NOT NULL');
  expect(sql).not.toContain('destinos_fisicos_documentales');
  expect(sql).not.toContain('$4');
  expect(sql).not.toContain('$5');
 });
});
