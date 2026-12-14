jest.mock('@documental/database',()=>({sql:{}}));
import {ArchivadoDocumentalService} from './archivado-documental.service';
import {ArchivadoMaterializacionService} from './archivado-materializacion.service';
import {ArchivadoRepository} from './archivado.repository';
describe('persisted native custody admission',()=>{
 afterEach(()=>jest.restoreAllMocks());
 const file={id:999,documento_id:1000,nm_contrato:true,tipo_documental:'NOTA_INGRESO',version:1,metadata:{},empresa_codigo:'BBTEC',cliente_destino_id:1};
 it('blocks native document before period resolution, legacy reservation or copy',async()=>{
  const material={ejecutar:jest.fn()},post={registrar:jest.fn()};
  const service=new ArchivadoDocumentalService({get:(k:string)=>k==='R2_NAS_ARCHIVE_ENABLED'?'true':undefined} as any,post as any,material as any);
  const tx={unsafe:jest.fn(async(q:string)=>q.includes('SELECT f.*')?[file]:[])};
  await expect(service.registrarDocumentoConfirmado(tx,1000,2,'RECOVERY',999,9)).rejects.toThrow('NM_RECUPERACION_COORDINADOR_REQUERIDO');
  expect(material.ejecutar).not.toHaveBeenCalled();expect(post.registrar).not.toHaveBeenCalled();
 });
 it('rejects a native file bearing a historical reservation rather than adopting it',async()=>{
  const confirm=jest.spyOn(ArchivadoRepository.prototype,'confirmar');
  const service=new ArchivadoDocumentalService({get:(k:string)=>k==='R2_NAS_ARCHIVE_ENABLED'?'true':undefined} as any);
  const tx={unsafe:jest.fn(async(q:string)=>q.includes('SELECT f.*')?[{...file,metadata:{archivadoReserva:{reservaId:'historical'}}}]:[])};
  await expect(service.registrarDocumentoConfirmado(tx,1000,2,'RECOVERY',999,9)).rejects.toThrow('NM_RECUPERACION_COORDINADOR_REQUERIDO');expect(confirm).not.toHaveBeenCalled();
 });
 it('deep materializer uses persisted classification even if caller omits or forges native flag',async()=>{
  const storage={statObject:jest.fn()},service=new ArchivadoMaterializacionService({get:()=>undefined} as any,storage as any);
  const tx={unsafe:jest.fn(async()=>[{id:1000,nm_contrato:true}])};
  await expect(service.ejecutar(tx,{...file,nm_contrato:false},{rutaRelativa:'legacy.pdf',regla:'OLD'},{anio:2026,mes:12})).rejects.toThrow('NM_RECUPERACION_COORDINADOR_REQUERIDO');expect(storage.statObject).not.toHaveBeenCalled();expect(tx.unsafe).toHaveBeenCalledTimes(1);
 });
});
