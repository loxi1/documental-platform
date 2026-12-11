import {ArchivadoMoveService} from './archivado-move.service';
describe('Institutional NM NAS distribution executor (offline)',()=>{
 function fixture(){
  const d:any={id:'5fce0a49-398c-499e-808c-327cc7f72859',generacion:'1',modalidad:'COPIA',deseada:true,nas_estado:'PENDIENTE',intento_abierto:false,
   destino_id:'5fce0a49-398c-499e-808c-327cc7f72859',ruta_relativa:'documentos/2026/12/BBTEC/OC_001__GUIA_T001-1_20123456789.pdf',sha256:'a'.repeat(64),tamano_bytes:'3'};
  const origen:any={nas_estado:'VERIFICADO',ruta_relativa:'documentos/RECEPCIONES/BBTEC/OC_001_9__GUIA_T001-1_20123456789.pdf',sha256:d.sha256,tamano_bytes:'3',nm_contrato:true,nm_clase:'MAESTRO_RECEPCION'};
  const repo:any={registrarEjecutorDistribucionDetenido:jest.fn(),quiescenciaDistribucion:jest.fn(async()=>false),leerDistribucionAutorizada:jest.fn(async()=>({distribucion:d,origen})),
   reclamarDistribucion:jest.fn(async()=>({...d,generacion:'2'})),iniciarDistribucion:jest.fn(),renovarDistribucion:jest.fn(),responderDistribucion:jest.fn(),
   acreditarDistribucion:jest.fn(async()=> '78'),finalizarDistribucion:jest.fn(),marcarDistribucionIncierta:jest.fn()};
  const r2:any={leer:jest.fn(),eliminarExacto:jest.fn()};
  const nas:any={leerContenido:jest.fn(()=> (async function*(){yield Buffer.from('abc');})()),
   publicarSinReemplazo:jest.fn(async(row:any,source:any,_renew:any,staging:any)=>{
    for await(const _ of source){}await staging(row.ruta_relativa.slice(0,row.ruta_relativa.lastIndexOf('/'))+'/staging-'+row.reserva_id);
    return{sha256:d.sha256,bytes:3};}),verificar:jest.fn(async()=>({sha256:d.sha256,bytes:3}))};
  const exclusion:any={conExclusion:jest.fn(async(_r:any,work:any)=>work())};
  return{d,origen,repo,r2,nas,service:new ArchivadoMoveService(repo,r2,nas,exclusion)};
 }
 it('reuses transfer, verifies a fresh read and audits before final SQL; master and R2 untouched',async()=>{
  const h=fixture();expect(await h.service.procesarDistribucionExacta(h.d.id,4,5)).toBe('DISTRIBUCION_VERIFICADA');
  expect(h.nas.leerContenido).toHaveBeenCalledWith(h.origen);expect(h.nas.publicarSinReemplazo.mock.calls[0][0].ruta_relativa).toBe(h.d.ruta_relativa);
  expect(h.repo.iniciarDistribucion.mock.invocationCallOrder[0]).toBeLessThan(h.nas.publicarSinReemplazo.mock.invocationCallOrder[0]);
  expect(h.nas.verificar.mock.invocationCallOrder[0]).toBeLessThan(h.repo.acreditarDistribucion.mock.invocationCallOrder[0]);
  expect(h.repo.acreditarDistribucion.mock.invocationCallOrder[0]).toBeLessThan(h.repo.finalizarDistribucion.mock.invocationCallOrder[0]);
  expect(h.r2.leer).not.toHaveBeenCalled();expect(h.r2.eliminarExacto).not.toHaveBeenCalled();
 });
 it('does not publish after an uncertain prior external operation',async()=>{
  const h=fixture();h.d.intento_abierto=true;expect(await h.service.procesarDistribucionExacta(h.d.id,4,5)).toBe('CONCILIACION_REQUERIDA');expect(h.nas.publicarSinReemplazo).not.toHaveBeenCalled();expect(h.repo.reclamarDistribucion).not.toHaveBeenCalled();
 });
 it('corrupt independent read never records availability',async()=>{
  const h=fixture();h.nas.verificar.mockResolvedValue({sha256:'b'.repeat(64),bytes:3});
  await expect(h.service.procesarDistribucionExacta(h.d.id,4,5)).rejects.toThrow('NM_DISTRIBUCION_INTEGRIDAD');expect(h.repo.finalizarDistribucion).not.toHaveBeenCalled();expect(h.repo.marcarDistribucionIncierta).toHaveBeenCalled();
 });
 it.each([true,false])('DIRECTA derives availability from original custody (%s), with no work or delete',async available=>{
  const h=fixture();h.d.modalidad='DIRECTA';h.origen.nas_estado=available?'VERIFICADO':'PENDIENTE';
  expect(await h.service.procesarDistribucionExacta(h.d.id,4,5)).toBe(available?'DIRECTA_DISPONIBLE':'DIRECTA_NO_DISPONIBLE');
  expect(h.repo.reclamarDistribucion).not.toHaveBeenCalled();expect(h.nas.publicarSinReemplazo).not.toHaveBeenCalled();expect(h.r2.eliminarExacto).not.toHaveBeenCalled();
 });
 it('positively reconciles only the exact stopped attempt without COPY or invented response',async()=>{
  const h=fixture();h.d.intento_abierto=true;h.d.intento_operacion='PUBLICAR';h.d.intento_id='bfc2d5fa-79da-4df9-b47d-c44c540a2d11';h.d.nas_estado='INCIERTO';h.repo.quiescenciaDistribucion.mockResolvedValue(true);
  expect(await h.service.procesarDistribucionExacta(h.d.id,4,5)).toBe('DISTRIBUCION_VERIFICADA');
  expect(h.nas.publicarSinReemplazo).not.toHaveBeenCalled();expect(h.repo.iniciarDistribucion).not.toHaveBeenCalled();expect(h.repo.responderDistribucion).not.toHaveBeenCalled();expect(h.repo.finalizarDistribucion).toHaveBeenCalled();
 });
 it('absence during reconciliation neither repeats COPY nor closes the old intent',async()=>{
  const h=fixture();h.d.intento_abierto=true;h.d.intento_operacion='PUBLICAR';h.repo.quiescenciaDistribucion.mockResolvedValue(true);h.nas.verificar.mockRejectedValue(new Error('ABSENT'));
  await expect(h.service.procesarDistribucionExacta(h.d.id,4,5)).rejects.toThrow('ABSENT');expect(h.nas.publicarSinReemplazo).not.toHaveBeenCalled();expect(h.repo.finalizarDistribucion).not.toHaveBeenCalled();
 });
 it('logical retirement never calls physical deletion',async()=>{
  const h=fixture();h.d.deseada=false;expect(await h.service.procesarDistribucionExacta(h.d.id,4,5)).toBe('RETIRADA_NO_AUTORIZADA');expect(h.nas.publicarSinReemplazo).not.toHaveBeenCalled();expect(h.r2.eliminarExacto).not.toHaveBeenCalled();
 });
});
