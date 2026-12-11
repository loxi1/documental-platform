jest.mock('@documental/database',()=>({sql:{}}));
import {AsociarGrupoFacturaV2UseCase} from './asociar-grupo-factura-v2.usecase';

describe('O08 C06 — founder intact, exact donors and audited closure (offline coordinator)',()=>{
 function fixture(deny=false){
  let id=1;const groups=new Map([10,20,30,40].map(n=>[n,{id:n,nm_fase:'SIN_FACTURA',estado:'pendiente_revision'}]));
  const members:any[]=[];for(const[g,docs]of [[10,[100,101,102]],[20,[200,201,202,203]],[30,[300,301]],[40,[400]]] as const)
   for(const d of docs)members.push({id:id++,grupoFacturaId:g,documentoId:d,tipoRelacion:[102,202,203,301].includes(d)?'adjunto_nota_ingreso':'adjunto_guia',estado:'activo'});
  const relations=[[100,102],[200,202],[201,203],[300,301]];const originalRelations=JSON.stringify(relations);
  const selection={grupoFundadorId:10,reclamacionId:'5fce0a49-398c-499e-808c-327cc7f72859',guias:[{grupoFacturaId:20,documentoId:200},{grupoFacturaId:30,documentoId:300}]};
  const r:any={id:selection.reclamacionId,estado:'ACTIVA',principal_id:99,fingerprint:'a'.repeat(64),documento_id:900,contexto:{recepcion:selection}};
  let snapshots=0;const audits:any[]=[];const statements:string[]=[];
  const active=(g:number)=>members.filter(m=>m.grupoFacturaId===g&&m.estado==='activo');
  const tx:any=jest.fn(async(strings:TemplateStringsArray,...v:any[])=>{
   const q=strings.join('?');statements.push(q);
   if(q.includes('nm_r4_bloquear_reclamacion'))return[{r}];
   if(q.includes('nm_actor_contexto'))return[{contexto:{empresa:deny?'BBTI':'BBTEC',clienteId:1}}];
   if(q.includes('SELECT * FROM documentos.documentos'))return[{id:900,tipo_documental:'FACTURA',estado:'confirmado'}];
   if(q.includes('nm_clave_fila'))return[{clave:'BBTEC|FACTURA|20123456789|F001|0001'}];
   if(q.includes('nm_r4_crear_reclamacion'))return[{reclamacion:r}];
   if(q.includes('SELECT id,nm_fase,factura_documento_id'))return v[0].map((g:number)=>groups.get(g));
   if(q.includes('SELECT m.id FROM documentos.grupo_factura_documentos'))return active(v[0]).filter(m=>m.documentoId===v[1]);
   if(q.includes('UPDATE documentos.grupo_factura_documentos m')){
    for(const m of active(v[2]))if(m.tipoRelacion==='adjunto_nota_ingreso'&&relations.some(([g,n])=>g===v[3]&&n===m.documentoId))m.estado='anulado';return[];
   }
   if(q.includes('UPDATE documentos.grupos_factura g')){
    const groupId=v[v.length-1];if(active(groupId).length)return[];
    const group:any=groups.get(groupId);group.estado='anulado';audits.push({evento:'RECEPCION_VACIA_CERRADA',grupoId:groupId,actor:4});return[{id:groupId}];
   }
   if(q.includes('nm_r4_confirmar_factura')){snapshots++;r.estado='CONSUMIDA';const g:any=groups.get(10);g.nm_fase='CON_FACTURA';g.facturaDocumentoId=900;return[];}
   if(q.includes('INSERT INTO core.auditoria_eventos')){audits.push(JSON.parse(v[v.length-1]));return[];}
   if(q.includes('SELECT id FROM documentos.documentos_archivos'))return[];
   throw new Error('Unexpected statement '+q);
  });
  const repo:any={buscarPorId:jest.fn(async(g:number)=>groups.get(g))};
  const membership:any={listarPorGrupoFactura:jest.fn(async(g:number)=>members.filter(m=>m.grupoFacturaId===g)),
   anular:jest.fn(async({id}:any)=>{members.find(m=>m.id===id).estado='anulado';}),
   buscarActivoPorGrupoDocumentoRelacion:jest.fn(async(p:any)=>active(p.grupoFacturaId).find(m=>m.documentoId===p.documentoId&&m.tipoRelacion===p.tipoRelacion)),
   crear:jest.fn(async(p:any)=>{members.push({...p,id:id++,estado:'activo'});})};
  const uc=new AsociarGrupoFacturaV2UseCase({}as any,{}as any,repo,{}as any,{}as any,{}as any,membership);
  const actor={id:4,workspaceId:8,empresaCodigo:'BBTEC',clienteDestinoId:1,requestId:'O08_OFFLINE'};
  return{run:()=>uc.confirmarRecepcionNm(tx,r.id,900,actor),uc,tx,r,members,active,groups,relations,originalRelations,audits,selection,snapshots:()=>snapshots};
 }
 it('retains every founder Guide/NI, moves only chosen donor Guides, preserves residual and closes only empty donor',async()=>{
  const f=fixture(),out=await f.run();
  expect(f.active(10).map(m=>m.documentoId).sort()).toEqual([100,101,102,200,300]);
  expect(f.active(20).map(m=>m.documentoId).sort()).toEqual([201,203]);
  expect(f.active(30)).toHaveLength(0);expect(out.cerrados).toEqual([30]);expect(out.residuales).toEqual([20]);
  expect(f.groups.get(20)?.nm_fase).toBe('SIN_FACTURA');expect(f.groups.get(20)?.estado).not.toBe('anulado');
  expect(f.active(40).map(m=>m.documentoId)).toEqual([400]);
  expect(JSON.stringify(f.relations)).toBe(f.originalRelations);expect(f.snapshots()).toBe(1);
  expect(f.audits).toContainEqual({evento:'RECEPCION_VACIA_CERRADA',grupoId:30,actor:4});
  expect(f.audits.some(a=>a.actorEfectivoId===4&&a.cerrados?.includes(30)&&a.residuales?.includes(20))).toBe(true);
  expect(f.tx.mock.calls.some(([q]:any)=>q.join('').includes('nm_abrir_grupo'))).toBe(false);
 });
 it('replay returns existing result without a second snapshot, movement or audit',async()=>{
  const f=fixture();await f.run();const before=JSON.stringify({members:f.members,audits:f.audits});
  expect((await f.run()).idempotente).toBe(true);expect(f.snapshots()).toBe(1);expect(JSON.stringify({members:f.members,audits:f.audits})).toBe(before);
 });
 it('rejects another tenant context before membership movements',async()=>{
  const f=fixture(true),before=JSON.stringify(f.members);await expect(f.run()).rejects.toThrow('NM_RECEPCION_CONTEXTO_NO_AUTORIZADO');
  expect(JSON.stringify(f.members)).toBe(before);expect(f.snapshots()).toBe(0);
 });
 it('rejects a non-member donor Guide instead of inferring by invoice or position',async()=>{
  const f=fixture();f.selection.guias[0].documentoId=999;const before=JSON.stringify(f.members);
  await expect(f.run()).rejects.toThrow('NM_GUIA_SELECCION_NO_ELEGIBLE');expect(JSON.stringify(f.members)).toBe(before);expect(f.snapshots()).toBe(0);
 });
});
