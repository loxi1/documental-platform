jest.mock('@documental/database',()=>({sql:{}}));
jest.mock('@documental/shared',()=>({NatsSubjects:{}}));
import {ConflictException,NotFoundException} from '@nestjs/common';
import {DocumentosService} from './documentos.service';
import {observarConflictoNm} from '../documental-v2/nm-observabilidad';
describe('historical Almacen entry preserves native recovery and sanitized errors',()=>{
 function service(error:any){
  const s:any=Object.create(DocumentosService.prototype),warn=jest.fn();
  s.nmRecoveryLogger={warn};s.scopeRecuperacionAlmacen=jest.fn(async()=>({empresa:'BBTEC',clienteDestinoId:1,workspaceId:8,actorId:4}));
  s.orquestarConfirmacionV2={executeRecuperacionAlmacen:jest.fn().mockRejectedValue(error)};return {s,warn};
 }
 it('maps a PostgreSQL native conflict safely on the old endpoint, preserving requestId',async()=>{
  const h=service({code:'23505',message:'NM_DESTINO_PERTENECE_A_OTRA_IDENTIDAD',query:'private SELECT',parameters:['secret'],where:'private SQL'});
  await expect(h.s.confirmarRecuperacionAlmacen(526,519,{contexto:{},metadata:{}},'Bearer not-a-real-token','request-historical')).rejects.toMatchObject({status:409});
  expect(h.warn).toHaveBeenCalledWith(expect.objectContaining({source:'recuperacion-almacen',requestId:'request-historical',sqlstate:'23505',nmCode:'NM_DESTINO_PERTENECE_A_OTRA_IDENTIDAD',recovery:'REOPEN_REQUIRED'}));expect(JSON.stringify(h.warn.mock.calls)).not.toMatch(/private SELECT|private SQL|secret|Bearer/);
 });
 it('logs and preserves a native HttpException on the old entry',async()=>{
  const h=service(new ConflictException('NM_RECUPERACION_CONTEXTO_INCOMPATIBLE'));
  await expect(h.s.confirmarRecuperacionAlmacen(1,2,{contexto:{},metadata:{}},'Bearer x','req-safe')).rejects.toMatchObject({status:409});
  expect(h.warn).toHaveBeenCalledWith(expect.objectContaining({nmCode:'NM_RECUPERACION_CONTEXTO_INCOMPATIBLE'}));
 });
 it('does not report SQL defects as recovered conflicts or expose SQL',async()=>{
  const h=service({code:'42702',message:'SELECT secret FROM private',parameters:['password']});
  try{await h.s.confirmarRecuperacionAlmacen(1,2,{contexto:{},metadata:{}},'Bearer x','req-safe');throw Error('missing error');}catch(e:any){expect(e.getStatus()).toBe(503);expect(JSON.stringify(e.getResponse())).not.toMatch(/SELECT|secret|password/);}
  expect(h.warn).toHaveBeenCalledWith(expect.objectContaining({sqlstate:'42702',recovery:'INTERNAL_FAILURE'}));
 });
 it('keeps the legacy missing-candidate 409 contract',async()=>{const h=service(new NotFoundException('Candidate not found'));await expect(h.s.confirmarRecuperacionAlmacen(1,2,{contexto:{},metadata:{}},'Bearer x','req-safe')).rejects.toMatchObject({status:409});});
 it('rejects injected request identity and omits arbitrary error payloads',()=>{
  const warn=jest.fn();observarConflictoNm({code:'23505',message:'NM_CODE\nprivate',detail:'secret',where:'secret'}, {warn},'recuperacion-almacen','req\nsecret');
  expect(warn).toHaveBeenCalledWith(expect.objectContaining({requestId:undefined,nmCode:undefined}));expect(JSON.stringify(warn.mock.calls)).not.toContain('secret');
 });
});
