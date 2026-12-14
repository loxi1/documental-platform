jest.mock('@documental/database',()=>({sql:jest.fn()}));
import {DocumentalV2Controller} from './documental-v2.controller';
describe('NM controller context and public errors',()=>{
 const headers={'x-user-id':'7','x-workspace-id':'99','x-request-id':'effective-request'};
 function setup(){const usecase={confirmarCargaNm:jest.fn(),recuperarCargaNm:jest.fn(),guardarBorradorNm:jest.fn()};return{usecase,controller:new (DocumentalV2Controller as any)(...Array(15).fill({}),usecase) as DocumentalV2Controller};}
 it('uses forwarded effective actor, never body ownership',async()=>{
  const h=setup();h.usecase.confirmarCargaNm.mockResolvedValue({documentoId:1});
  const body:any={revision:0,confirmacionId:'uuid',metadata:{},actorId:999,workspaceId:999};
  await h.controller.confirmarCargaNm(50,body,headers);
  expect(h.usecase.confirmarCargaNm).toHaveBeenCalledWith(50,body,{actorId:7,workspaceId:99,requestId:'effective-request'});
 });
 it.each([['23514','NM_ACTOR_CONTEXTO_NO_AUTORIZADO',403],['40001','serialization',409],['23514','NM_CONFIRMACION_STALE_O_EN_CONCILIACION',409],['42702','SQL private text',503],['OCR_VALIDACION_INVALIDA','Missing required field',400]])('maps %s without leaking SQL',async(code,message,status)=>{
  const h=setup();h.usecase.recuperarCargaNm.mockRejectedValue({code,message});
  try{await h.controller.recuperarCargaNm(50,headers);throw new Error('Expected error');}catch(e:any){expect(e.getStatus()).toBe(status);if(code==='42702')expect(JSON.stringify(e.getResponse())).not.toContain(message);}
 });
});

describe('NM observability does not expose SQL or arguments',()=>{
 it('captures request, SQLSTATE and safe domain code before HTTP mapping',async()=>{
  const usecase={confirmarCargaNm:jest.fn().mockRejectedValue({code:'55P03',message:'NM_DESTINO_EN_OPERACION_EXTERNA',query:'private SQL',parameters:['secret']})};
  const controller=new (DocumentalV2Controller as any)(...Array(15).fill({}),usecase);
  const warn=jest.spyOn((controller as any).nmLogger,'warn').mockImplementation(()=>{});
  await expect(controller.confirmarCargaNm(50,{} as any,{'x-user-id':'7','x-workspace-id':'99','x-request-id':'request-safe'})).rejects.toMatchObject({status:409});
  expect(warn).toHaveBeenCalledWith({event:'NM_OPERATION_REJECTED',source:'documental-v2',requestId:'request-safe',sqlstate:'55P03',nmCode:'NM_DESTINO_EN_OPERACION_EXTERNA',recovery:'REOPEN_REQUIRED'});
  expect(JSON.stringify(warn.mock.calls)).not.toMatch(/private SQL|secret/);
 });
});
