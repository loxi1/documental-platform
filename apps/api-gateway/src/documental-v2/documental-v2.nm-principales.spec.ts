jest.mock('axios');
import axios from 'axios';
import { DocumentalV2GatewayController } from './documental-v2-gateway.controller';
describe('NM principal lookup preserves institutional authentication',()=>{
 const setup=(actions:string[])=>{const c:any=new (DocumentalV2GatewayController as any)({get:()=>undefined},{});
  jest.spyOn(c,'validateAuthorization').mockResolvedValue({id:4,workspaceId:8});
  jest.spyOn(c,'getWorkspaceActions').mockReturnValue(actions);
  jest.spyOn(c,'buildDocumentosForwardHeaders').mockReturnValue({'x-user-id':'4','x-workspace-id':'8'});
  (axios.request as jest.Mock).mockResolvedValue({data:{data:[]}});return c;};
 beforeEach(()=>jest.clearAllMocks());
 it('ignores user-supplied scope and forwards only bounded search with authenticated headers',async()=>{
  await setup(['documentos.ver']).listarPrincipalesAlmacenNm({texto:'OC 0001',offset:'20',limit:'21',empresaCodigo:'OTHER',actorId:'99'},'Bearer synthetic','req');
  const input=(axios.request as jest.Mock).mock.calls[0][0];expect(input.params).toEqual({texto:'OC 0001',offset:20,limit:21});
  expect(input.headers).toEqual({'x-user-id':'4','x-workspace-id':'8'});
 });
 it('rejects unauthorized reads without proxy',async()=>{await expect(setup([]).listarPrincipalesAlmacenNm({},'Bearer synthetic','req')).rejects.toMatchObject({status:403});expect(axios.request).not.toHaveBeenCalled();});
 it.each([{offset:-1},{limit:52},{limit:'NaN'},{texto:'a'.repeat(201)}])('rejects invalid pagination/query %j',async q=>{
  await expect(setup(['documentos.ver']).listarPrincipalesAlmacenNm(q,'Bearer synthetic','req')).rejects.toMatchObject({status:400});expect(axios.request).not.toHaveBeenCalled();
 });
});
