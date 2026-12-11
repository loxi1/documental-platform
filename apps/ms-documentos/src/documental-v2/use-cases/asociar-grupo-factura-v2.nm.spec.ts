jest.mock('@documental/database',()=>({sql:{}}));
import {AsociarGrupoFacturaV2UseCase} from './asociar-grupo-factura-v2.usecase';
describe('C06 explicit reception contract',()=>{
 const uuid='5fce0a49-398c-499e-808c-327cc7f72859';
 const usecase=()=>new AsociarGrupoFacturaV2UseCase({} as any,{} as any,{} as any,{} as any,{} as any,{} as any,{} as any);
 const selection=()=>({grupoFundadorId:30,reclamacionId:uuid,guias:[{grupoFacturaId:33,documentoId:400},{grupoFacturaId:30,documentoId:300}]});
 it('canonicalizes explicit guides without changing the caller or selecting others',()=>{
  const input=selection(),result=usecase().normalizarRecepcion(input);
  expect(result.guias).toEqual([{grupoFacturaId:30,documentoId:300},{grupoFacturaId:33,documentoId:400}]);expect(input.guias[0].documentoId).toBe(400);expect(result.grupoFundadorId).toBe(30);
 });
 it.each([{grupoFundadorId:0},{reclamacionId:'forged'},{guias:[{grupoFacturaId:30,documentoId:300},{grupoFacturaId:33,documentoId:300}]},{guias:[{grupoFacturaId:30,documentoId:300,actorId:9}]},{invented:true}])('rejects invalid or injected selection %j',change=>{
  expect(()=>usecase().normalizarRecepcion({...selection(),...change} as any)).toThrow();
 });
 it('rejects an absent authenticated actor before SQL',async()=>{
  const tx=jest.fn();await expect(usecase().prepararRecepcionNm(tx as any,20,selection(),{documentoId:10},'a'.repeat(64),{})).rejects.toThrow('NM_RECEPCION_ACTOR_INVALIDO');expect(tx).not.toHaveBeenCalled();
 });
});
