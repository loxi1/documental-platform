jest.mock('axios');
import axios from 'axios';
import {DocumentalV2GatewayController} from './documental-v2-gateway.controller';
describe('NM gateway existing JWT and permission boundary',()=>{
 function setup(actions:string[]){const controller:any=new (DocumentalV2GatewayController as any)({get:()=>undefined},{});
  jest.spyOn(controller,'validateAuthorization').mockResolvedValue({id:7,workspaceId:99});
  jest.spyOn(controller,'getWorkspaceActions').mockReturnValue(actions);
  jest.spyOn(controller,'buildDocumentosForwardHeaders').mockReturnValue({'x-user-id':'7','x-workspace-id':'99'});
  (axios.request as jest.Mock).mockResolvedValue({data:{data:{operacionId:50}}});return controller;}
 beforeEach(()=>jest.clearAllMocks());
 it('requires confirmation AND contextual association permissions',async()=>{
  const c=setup(['documentos.confirmar_ocr']);await expect(c.confirmarCargaNm('50','Bearer synthetic','request',{})).rejects.toMatchObject({status:403});expect(axios.request).not.toHaveBeenCalled();
 });
 it('forwards authorized identity using existing headers and exact route',async()=>{
  const c=setup(['documentos.confirmar_ocr','documentos.vincular_expediente']);await c.confirmarCargaNm('50','Bearer synthetic','request',{});
  expect(axios.request).toHaveBeenCalledWith(expect.objectContaining({method:'POST',url:expect.stringContaining('/documental-v2/almacen/cargas/50/confirmar'),headers:{'x-user-id':'7','x-workspace-id':'99'}}));
 });
 it('rejects malformed IDs and disallowed reads before proxy',async()=>{
  await expect(setup(['documentos.ver']).recuperarCargaNm('50/other','Bearer synthetic','request')).rejects.toMatchObject({status:400});
  await expect(setup([]).recuperarCargaNm('50','Bearer synthetic','request')).rejects.toMatchObject({status:403});expect(axios.request).not.toHaveBeenCalled();
 });
});
