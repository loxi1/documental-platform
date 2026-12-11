import {ArchivadoRepository} from './archivado.repository';
const lease={id:'1',generacion:'2',token:'12345678-1234-1234-1234-123456789abc'};
const uuid='12345678-1234-1234-1234-123456789abc';
describe('HF01 staging bound to leased durable source',()=>{
 it.each(['documentos/OC_OS/BBTEC','documentos/RECEPCIONES/BBTI','documentos/2026/12/BBTEC'])('admits only authorized parent %s',async parent=>{
  const query=jest.fn(async()=>[{id:'1'}]);await new ArchivadoRepository({query} as any).registrarStaging(lease,parent+'/staging-'+uuid);
  const [q,p]=query.mock.calls[0] as any;expect(p).toEqual([lease.id,lease.token,lease.generacion,parent+'/staging-'+uuid]);
  for(const guard of ['lease_hasta>clock_timestamp()','regexp_replace(ruta_relativa','empresa_codigo',"nm_clase='MAESTRO_OC_OS'","nm_clase='MAESTRO_RECEPCION'","nm_clase='CUSTODIA_CONTABLE'"])expect(q).toContain(guard);
 });
 it.each(['documentos/OC_OS/BBTEC/../staging-'+uuid,'documentos/RECEPCIONES/BBTI/staging-foo','documentos/2026/13/BBTI/staging-'+uuid,'documentos/OTHER/BBTEC/staging-'+uuid,'documentos/OC_OS/BBTEC/staging-'+uuid+'/x'])('rejects malformed %s before SQL',async ruta=>{
  const query=jest.fn();await expect(new ArchivadoRepository({query} as any).registrarStaging(lease,ruta)).rejects.toThrow('ARCHIVADO_STAGING_INVALIDO');expect(query).not.toHaveBeenCalled();
 });
 it('rejects a valid-shaped path with a different parent/company/class or stale lease',async()=>{
  const query=jest.fn(async()=>[]);await expect(new ArchivadoRepository({query} as any).registrarStaging(lease,'documentos/OC_OS/BBTI/staging-'+uuid)).rejects.toThrow('ARCHIVADO_STAGING_CONTEXTO_O_LEASE_INVALIDO');
 });
});
