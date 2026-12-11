import {exigirIdentidadVersionNm,exigirIdentidadPermanenteOcos} from './nm-identidad-version';
describe('D10 immutable ordinary version identity',()=>{
 const original={tipo_documental:'FACTURA',ruc_emisor:'20123456789',serie:'F001',numero:'00012',fecha_emision:'2026-12-07'};
 it('preserves zeros and accepts same semantic identity with audit-only changes',()=>{
  expect(()=>exigirIdentidadVersionNm(original,{rucEmisor:'20123456789',numero:'00012',serie:'F001',fechaEmision:'2026-12-07',actorVersion:7})).not.toThrow();
 });
 it.each([{numero:'12'},{rucProveedor:'20999999999'},{serie:'F002'},{fechaEmision:'2026-12-06'},{fechaEmision:'2026-11-07'},{tipoDocumental:'OC'},{numero:null}])('blocks unauthorized correction %j',candidate=>{
  expect(()=>exigirIdentidadVersionNm(original,candidate)).toThrow('Una versión no puede cambiar identidad');
 });
 it('permits file-only improvement without inventing metadata',()=>expect(()=>exigirIdentidadVersionNm(original,{resolucion:300})).not.toThrow());
});

describe('D8 permanent OCOS admission',()=>{
 it.each(['anulado','duplicado_versionado','confirmado'])('does not release %s identity before materialization',async estado=>{
  const unsafe=jest.fn(async()=>[{id:70,estado}]);await expect(exigirIdentidadPermanenteOcos({unsafe},'BBTEC','OC','00012')).rejects.toMatchObject({response:{code:'OC_OS_IDENTIDAD_PERMANENTE_EXISTENTE'}});
  expect((unsafe.mock.calls[0] as any)[1]).toEqual(['BBTEC','OC','00012']);expect((unsafe.mock.calls[0] as any)[0]).not.toContain('estado<>');
 });
 it('keeps company/type/number separate without converting leading zeroes',async()=>{
  const unsafe=jest.fn(async()=>[]);await exigirIdentidadPermanenteOcos({unsafe},'BBTI','OS','00012');expect((unsafe.mock.calls[0] as any)[1]).toEqual(['BBTI','OS','00012']);
 });
});
