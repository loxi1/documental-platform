jest.mock('@documental/database',()=>({sql:Object.assign(jest.fn(),{begin:jest.fn()})}));
import {sql} from '@documental/database';
import {OrquestarConfirmacionDocumentalV2UseCase} from './orquestar-confirmacion-documental-v2.usecase';
describe('recovery dispatch uses persisted native identity',()=>{
 function setup(tipo='GUIA_REMISION'){
  const original:any={id:50,documentoId:701,archivoId:702,empresaCodigo:'BBTEC',clienteDestinoId:1,expedienteId:3,nmRevisionRecuperacion:8,
   nmContextoAlmacen:{tipoDocumental:tipo,documentoBaseId:827,grupoOrigenId:309,guiaDocumentoId:tipo==='NOTA_INGRESO'?700:null},metadata:{}};
  (sql as unknown as jest.Mock).mockResolvedValue([{nm_contrato:true,carga_operacion_id:50}]);
  const legacy={confirmarRecuperacionAlmacenConExecutor:jest.fn()};
  const tmp={lockedBounded:jest.fn(async(_k,w)=>w({})),transaction:jest.fn(async(_c,w)=>w({}))};
  const cargas={leerAlmacenNm:jest.fn(async()=>original)};
  const usecase=new OrquestarConfirmacionDocumentalV2UseCase(legacy as any,...Array(7).fill({}) as [any,any,any,any,any,any,any],undefined,tmp as any,cargas as any,{} as any);
  const confirm=jest.spyOn(usecase,'confirmarCargaNm').mockResolvedValue({documentoId:701,archivoId:702} as any);
  const input={contexto:{expedienteId:3,documentoBaseId:827,grupoFacturaId:309},scope:{empresa:'BBTEC',clienteDestinoId:1,workspaceId:99,actorId:7},requestId:'request-native',metadata:{numero:'12'},ocrResultadoId:null};
  return {usecase,confirm,input,original,legacy};
 }
 it.each(['GUIA_REMISION','NOTA_INGRESO'])('routes %s to original operation/CAS with no historical writer or new upload',async tipo=>{
  const h=setup(tipo);await h.usecase.executeRecuperacionAlmacen(701,702,h.input);
  expect(h.confirm).toHaveBeenCalledWith(50,expect.objectContaining({revision:8,metadata:h.input.metadata,ocrResultadoId:null}),{actorId:7,workspaceId:99,requestId:'request-native'});expect(h.legacy.confirmarRecuperacionAlmacenConExecutor).not.toHaveBeenCalled();
 });
 it('preserves reserved confirmation identity',async()=>{const h=setup();h.original.metadata.nmConfirmacion={id:'original'};await h.usecase.executeRecuperacionAlmacen(701,702,h.input);expect(h.confirm.mock.calls[0][1].confirmacionId).toBe('original');});
 it.each(['empresa','clienteDestinoId','expedienteId','grupoFacturaId','documentoBaseId'])('rejects incompatible %s before native preparation',async field=>{
  const h=setup();if(field in h.input.scope)(h.input.scope as any)[field]='other';else(h.input.contexto as any)[field]=999;
  await expect(h.usecase.executeRecuperacionAlmacen(701,702,h.input)).rejects.toThrow('NM_RECUPERACION_CONTEXTO_INCOMPATIBLE');expect(h.confirm).not.toHaveBeenCalled();
 });
 it('requires explicit canonical guide rather than inferring a missing NI association',async()=>{const h=setup('NOTA_INGRESO');h.original.nmContextoAlmacen.guiaDocumentoId=null;await expect(h.usecase.executeRecuperacionAlmacen(701,702,h.input)).rejects.toThrow('NM_NI_VINCULACION_EXPLICITA_REQUERIDA');expect(h.confirm).not.toHaveBeenCalled();});
 it('legacy classification keeps the existing transactional writer',async()=>{
  const h=setup();(sql as unknown as jest.Mock).mockResolvedValue([{nm_contrato:false}]);
  (sql.begin as jest.Mock).mockImplementation(async w=>w({}));h.legacy.confirmarRecuperacionAlmacenConExecutor.mockResolvedValue({legacy:true});
  jest.spyOn(h.usecase as any,'confirmarConExecutor').mockResolvedValue('legacy-confirmed');
  expect(await h.usecase.executeRecuperacionAlmacen(701,702,h.input)).toBe('legacy-confirmed');expect(h.confirm).not.toHaveBeenCalled();expect(h.legacy.confirmarRecuperacionAlmacenConExecutor).toHaveBeenCalled();
 });
});
