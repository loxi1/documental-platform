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
 it('copies the same exact master version to February/March/May when all original R2 access is forbidden',async()=>{
  const h=fixture(),original=JSON.stringify(h.origen),reads:unknown[]=[];
  h.origen.archivo_id=780;h.origen.version=2;
  const master=JSON.stringify(h.origen);
  h.r2.leer.mockImplementation(()=>{throw new Error('ORIGINAL_R2_REMOVED')});
  h.r2.eliminarExacto.mockImplementation(()=>{throw new Error('NO_DELETE_AUTHORIZATION')});
  for(const month of [2,3,5]){
   h.d.id=`5fce0a49-398c-499e-808c-327cc7f7285${month}`;h.d.destino_id=h.d.id;h.d.grupo_factura_id=100+month;
   h.d.archivo_id=780;h.d.version=2;h.d.periodo_mes=month;
   h.d.ruta_relativa=`documentos/2026/${String(month).padStart(2,'0')}/BBTEC/OC_001__GUIA_T001-1_20123456789__V2.pdf`;
   await expect(h.service.procesarDistribucionExacta(h.d.id,4,5)).resolves.toBe('DISTRIBUCION_VERIFICADA');
   reads.push(h.nas.publicarSinReemplazo.mock.calls.at(-1)![0].ruta_relativa);
   expect(JSON.stringify(h.origen)).toBe(master);
  }
  expect(new Set(reads).size).toBe(3);expect(h.nas.leerContenido).toHaveBeenCalledTimes(3);
  expect(h.r2.leer).not.toHaveBeenCalled();expect(h.r2.eliminarExacto).not.toHaveBeenCalled();
  expect(h.nas.publicarSinReemplazo.mock.calls.every(([target])=>target.archivo_id===780&&target.version===2)).toBe(true);
  expect(original).toContain('MAESTRO_RECEPCION');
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
 it.each(['DIRECTA','COPIA'])(
  'inactive %s never initiates physical work or changes custody',
  async modalidad=>{
   const h=fixture();
   h.d.modalidad=modalidad;
   h.d.deseada=false;
   h.d.trabajo_estado='COMPLETADO';
   h.origen.nas_estado='VERIFICADO';

   const resultado=await h.service.procesarDistribucionExacta(
    h.d.id,4,5
   );

   expect(resultado).toBe(
    modalidad==='DIRECTA'
     ?'DIRECTA_NO_DISPONIBLE'
     :'RETIRADA_NO_AUTORIZADA'
   );

   expect(h.repo.leerDistribucionAutorizada)
    .toHaveBeenCalledTimes(2);

   for(const operation of [
    h.repo.reclamarDistribucion,
    h.repo.iniciarDistribucion,
    h.repo.renovarDistribucion,
    h.repo.responderDistribucion,
    h.repo.acreditarDistribucion,
    h.repo.finalizarDistribucion,
    h.repo.marcarDistribucionIncierta,
    h.repo.registrarEjecutorDistribucionDetenido,
    h.nas.leerContenido,
    h.nas.publicarSinReemplazo,
    h.nas.verificar,
    h.r2.leer,
    h.r2.eliminarExacto
   ])expect(operation).not.toHaveBeenCalled();
  }
 );

 it('DIRECTA completed is unavailable until P3 is verified',
  async()=>{
   const h=fixture();
   h.d.modalidad='DIRECTA';
   h.d.trabajo_estado='COMPLETADO';
   h.d.nas_estado='PENDIENTE';
   h.origen.nas_estado='PENDIENTE';

   expect(await h.service.procesarDistribucionExacta(
    h.d.id,4,5
   )).toBe('DIRECTA_NO_DISPONIBLE');

   expect(h.repo.reclamarDistribucion).not.toHaveBeenCalled();
   expect(h.nas.publicarSinReemplazo).not.toHaveBeenCalled();
   expect(h.nas.verificar).not.toHaveBeenCalled();
   expect(h.r2.eliminarExacto).not.toHaveBeenCalled();
  }
 );

 it('DIRECTA completed derives availability from verified P3',
  async()=>{
   const h=fixture();
   h.d.modalidad='DIRECTA';
   h.d.trabajo_estado='COMPLETADO';
   h.d.nas_estado='PENDIENTE';
   h.origen.nas_estado='VERIFICADO';

   expect(await h.service.procesarDistribucionExacta(
    h.d.id,4,5
   )).toBe('DIRECTA_DISPONIBLE');

   expect(h.repo.reclamarDistribucion).not.toHaveBeenCalled();
   expect(h.nas.publicarSinReemplazo).not.toHaveBeenCalled();
   expect(h.r2.eliminarExacto).not.toHaveBeenCalled();
  }
 );

 it('completed COPIA with verified destination delegates verification',
  async()=>{
   const h=fixture();
   h.d.trabajo_estado='COMPLETADO';
   h.d.nas_estado='VERIFICADO';

   expect(await h.service.procesarDistribucionExacta(
    h.d.id,4,5
   )).toBe('DISTRIBUCION_VERIFICADA');

   expect(h.repo.reclamarDistribucion)
    .toHaveBeenCalledWith(
     expect.objectContaining({id:h.d.id}),
     'VERIFICAR',
     expect.any(Date)
    );

   expect(h.nas.verificar).toHaveBeenCalled();
   expect(h.repo.acreditarDistribucion).toHaveBeenCalled();
   expect(h.repo.finalizarDistribucion).toHaveBeenCalled();

   expect(h.repo.iniciarDistribucion).not.toHaveBeenCalled();
   expect(h.nas.publicarSinReemplazo).not.toHaveBeenCalled();
   expect(h.r2.leer).not.toHaveBeenCalled();
   expect(h.r2.eliminarExacto).not.toHaveBeenCalled();
  }
 );

 it('revalidation observes retirement before claiming physical work',
  async()=>{
   const h=fixture();

   h.repo.leerDistribucionAutorizada
    .mockResolvedValueOnce({
     distribucion:{...h.d,deseada:true},
     origen:h.origen
    })
    .mockResolvedValueOnce({
     distribucion:{...h.d,deseada:false},
     origen:h.origen
    });

   expect(await h.service.procesarDistribucionExacta(
    h.d.id,4,5
   )).toBe('RETIRADA_NO_AUTORIZADA');

   expect(h.repo.reclamarDistribucion).not.toHaveBeenCalled();
   expect(h.nas.leerContenido).not.toHaveBeenCalled();
   expect(h.nas.publicarSinReemplazo).not.toHaveBeenCalled();
   expect(h.nas.verificar).not.toHaveBeenCalled();
   expect(h.repo.acreditarDistribucion).not.toHaveBeenCalled();
   expect(h.r2.eliminarExacto).not.toHaveBeenCalled();
  }
 );

});
