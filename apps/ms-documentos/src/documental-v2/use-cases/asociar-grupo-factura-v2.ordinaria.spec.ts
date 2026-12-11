jest.mock('@documental/database',()=>({sql:{}}));
import {AsociarGrupoFacturaV2UseCase} from './asociar-grupo-factura-v2.usecase';
describe('ordinary invoice has a durable server founder, independent of C06',()=>{
 const usuario={id:4,workspaceId:8,empresaCodigo:'BBTEC',clienteDestinoId:1,requestId:'test'};
 function fixture(){const groups=new Map<string,number>(),calls:string[]=[];let stamp:any;
  const ctx={empresa:'BBTEC',clienteId:1,expedienteId:6,documentoBaseId:10,principalId:20};
  const tx:any=async(q:TemplateStringsArray,...v:any[])=>{const s=q.join('?');calls.push(s);
   if(s.includes('nm_actor_contexto'))return [{contexto:ctx}];
   if(s.includes('nm_clave_formulario'))return [{clave:'BBTEC|FACTURA|20131044179|F001|0001'}];
   if(s.includes('nm_abrir_grupo')){const key=v[1];if(!groups.has(key))groups.set(key,300+groups.size);return [{id:groups.get(key)}];}
   if(s.includes('nm_r4_crear_reclamacion')){stamp={id:v[0],grupo_factura_id:v[1],principal_id:v[2],contexto:JSON.parse(v[3]),fingerprint:v[4],carga_operacion_id:50,tipo:'FACTURA',estado:'ACTIVA'};return [{r:stamp}];}
   if(s.includes('nm_r4_bloquear_reclamacion'))return [{r:stamp}];
   if(s.includes('nm_r4_confirmar_factura')){stamp.estado='CONSUMIDA';return [];}
   return [];
  };const groupsRepo={buscarPorId:jest.fn(async(id:number)=>({id}))};
  const uc=new AsociarGrupoFacturaV2UseCase({} as any,{} as any,groupsRepo as any,{} as any,{} as any,{} as any,{} as any);
  return {uc,tx,calls,groups,ctx,get stamp(){return stamp;}};
 }
 it('replay uses the same server group and distinct TEMP gets its own founder',async()=>{
  const h=fixture();const a=await h.uc.prepararFacturaOrdinariaNm(h.tx,20,50,{numero:'0001'},'a'.repeat(64),usuario);
  const b=await h.uc.prepararFacturaOrdinariaNm(h.tx,20,50,{numero:'0001'},'a'.repeat(64),usuario);
  const c=await h.uc.prepararFacturaOrdinariaNm(h.tx,20,51,{numero:'0002'},'b'.repeat(64),usuario);
  expect(a).toEqual(b);expect(c.grupoFacturaId).not.toBe(a.grupoFacturaId);expect(h.calls.some(s=>s.includes("nm_fase='SIN_FACTURA'"))).toBe(false);
 });
 it('confirmation uses the original SQL atomic snapshot/consumption and replay',async()=>{
  const h=fixture(),s=await h.uc.prepararFacturaOrdinariaNm(h.tx,20,50,{numero:'0001'},'a'.repeat(64),usuario);
  expect((await h.uc.confirmarFacturaOrdinariaNm(h.tx,s,90,usuario)).idempotente).toBe(false);
  expect((await h.uc.confirmarFacturaOrdinariaNm(h.tx,s,90,usuario)).idempotente).toBe(true);
  expect(h.calls.some(q=>q.includes('INSERT INTO documentos.grupos_factura'))).toBe(false);
  await expect(h.uc.confirmarFacturaOrdinariaNm(h.tx,{...s,cargaOperacionId:51},90,usuario)).rejects.toThrow('RECLAMACION_DIFERENTE');
 });
 it('tenant mismatch fails before reserving group',async()=>{
  const h=fixture();h.ctx.empresa='OTHER';await expect(h.uc.prepararFacturaOrdinariaNm(h.tx,20,50,{},'a'.repeat(64),usuario)).rejects.toThrow('CONTEXTO_NO_AUTORIZADO');expect(h.groups.size).toBe(0);
 });
});
