jest.mock('@documental/database',()=>({sql:{}}));
import {TmpRepository} from './tmp.repository';
describe('A20 original free and bound TEMP context',()=>{
 const input={tipoDocumental:'FACTURA',expedienteId:6,documentoBaseId:18,grupoFacturaId:20};
 const tx=()=>jest.fn(async()=>[{id:1}]) as any;
 it.each([
  {expediente_id:7,metadata:{}},
  {expediente_id:6,metadata:{comprasFactura:{expedienteId:6,documentoBaseId:19}}},
  {expediente_id:6,metadata:{borradorDocumental:{expedienteId:6,documentoBaseId:19}}},
  {expediente_id:null,metadata:{comprasFactura:{expedienteId:7,documentoBaseId:18}}},
 ])('rejects contradictions before SQL or effects: %j',async row=>{
  const c=tx();await expect(new TmpRepository().assertDocumentalScope(c,row as any,input)).rejects.toThrow();expect(c).not.toHaveBeenCalled();
 });
 it('preserves a genuinely free TEMP and checks canonical target',async()=>{
  const c=tx();await new TmpRepository().assertDocumentalScope(c,{expediente_id:null,metadata:{},empresa_codigo:'BBTEC',cliente_destino_id:1} as any,input);expect(c).toHaveBeenCalledTimes(3);
 });
});
