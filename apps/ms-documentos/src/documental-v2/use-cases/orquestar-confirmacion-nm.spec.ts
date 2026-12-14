jest.mock('@documental/database',()=>({sql:{reserve:jest.fn()}}));
import { OrquestarConfirmacionDocumentalV2UseCase } from './orquestar-confirmacion-documental-v2.usecase';
import { TmpRepository } from '../../documentos/tmp/tmp.repository';
function fixture(ni=false){
 const events:string[]=[];let open=false,replay=false,documentoConfirmado=false,retiradaDuranteIo=false;
 const o:any={id:50,workspaceId:11,actorId:4,empresaCodigo:'BBTEC',clienteDestinoId:1,expedienteId:6,documentoId:701,archivoId:702,nmRevisionRecuperacion:0,requiereReconciliacion:false,
  nmContextoAlmacen:{principalId:12,grupoOrigenId:20,documentoBaseId:18,guiaDocumentoId:ni?222:null,tipoDocumental:ni?'NOTA_INGRESO':'GUIA_REMISION',tipoRelacion:ni?'adjunto_nota_ingreso':'adjunto_guia'},metadata:ni?{nmReclamacionId:'f7ba57ec-d14b-4a4f-903a-41c69573de6c'}:{}};
 const id='5e3db75d-adbb-410e-a39f-4245ba452262',result={operacionId:50,documentoId:701,archivoId:702};
 const c:any=async(strings:TemplateStringsArray,..._v:any[])=>{
  const q=strings.join('?');events.push(q);
  if(q.includes('SELECT guia.id'))return retiradaDuranteIo&&events.some(e=>e.startsWith('PHYSICAL:'))?[]:[{id:222}];
  if(q.includes('SELECT estado')&&q.includes('FROM documentos.documentos WHERE id='))return documentoConfirmado?[{estado:'confirmado'}]:[];
  if(q.includes('nm_almacen_reclamar_confirmacion'))return[{value:{id,...(replay?{resultado:result}:{})}}];
  if(q.includes('nm_almacen_registrar_confirmacion'))return[{value:result}];
  if(q.includes('SELECT fingerprint'))return[{fingerprint:'a'.repeat(64)}];
  if(q.includes('SELECT f.*,d.nm_contrato'))return[{id:702,documento_id:701,nm_contrato:true,version:1,documento_mime:'application/pdf',principal_tipo:'OC',principal_numero:'001'}];
  return[];
 };
 c.unsafe=jest.fn(async(q:string)=>{events.push(q);if(q==='BEGIN')open=true;if(['COMMIT','ROLLBACK'].includes(q))open=false;return Object.assign([],{command:q});});
 const tmp=new TmpRepository();jest.spyOn(tmp,'lockedBounded').mockImplementation(async(k,w)=>{events.push('MUTEX:'+k);return w(c);});
 const cargas:any={leerAlmacenNm:jest.fn(async()=>o)};
 const legacy:any={prevalidarFormularioNm:jest.fn(async(_tx,_o,m)=>m),confirmarAlmacenNmConExecutor:jest.fn(async()=>{expect(open).toBe(true);events.push('DOC_CONFIRM');return {documento:{id:701}};})};
 const material:any={conMaestroNm:jest.fn(async(_f,r,_class,work)=>{expect(open).toBe(false);events.push('PHYSICAL:'+r);return work({});}),aplicarMaestroNm:jest.fn(async()=>{expect(open).toBe(true);events.push('POINTERS');})};
 const usecase=new OrquestarConfirmacionDocumentalV2UseCase(legacy,{} as any,{} as any,{} as any,{} as any,{} as any,{} as any,{} as any,undefined,tmp,cargas,material);
 const associate=jest.spyOn(usecase as any,'confirmarConExecutor').mockImplementation(async()=>{events.push('ASSOCIATE');});
 const actor={actorId:7,workspaceId:99,requestId:'effective-request'};
 const input={revision:0,confirmacionId:id,ocrResultadoId:8,metadata:ni?{numero:'12'}:{numero:'2',serie:'T001',rucEmisor:'20123456789'}};
 return {usecase,events,input,actor,legacy,material,cargas,tmp,associate,retirarGuiaDuranteIo:()=>{retiradaDuranteIo=true;},replay:()=>{replay=true;},documentoConfirmado:()=>{documentoConfirmado=true;}};
}
describe('NM confirmation coordinator offline',()=>{
 it('Guia confirms without NI in original group, with physical I/O outside SQL transaction',async()=>{
  const h=fixture();expect(await h.usecase.confirmarCargaNm(50,h.input,h.actor)).toEqual({operacionId:50,documentoId:701,archivoId:702,grupoGuiaId:701});
  expect(h.events).toContain('MUTEX:11:BBTEC:50');expect(h.events.some(e=>e.includes('nm_r4_consumir_reclamacion'))).toBe(false);
  expect(h.material.conMaestroNm.mock.calls[0][1]).toBe('documentos/RECEPCIONES/BBTEC/OC_001_20__GUIA_T001-2_20123456789.pdf');
  expect(h.legacy.confirmarAlmacenNmConExecutor.mock.calls[0][4]).toBe(7);expect(h.events.indexOf('POINTERS')).toBeLessThan(h.events.indexOf('DOC_CONFIRM'));
 });
 it('NI fixes original claim identity before physical I/O; explicit link and consumption share final commit',async()=>{
  const h=fixture(true);await h.usecase.confirmarCargaNm(50,h.input,h.actor);
  const index=(text:string)=>h.events.findIndex(e=>e.includes(text));
  expect(index('nm_r4_fijar_identidad')).toBeLessThan(index('PHYSICAL:'));
  expect(index('guia_ni_oc_os')).toBeGreaterThan(index('ASSOCIATE'));expect(index('nm_r4_consumir_reclamacion')).toBeGreaterThan(index('guia_ni_oc_os'));
  expect(index('nm_almacen_registrar_confirmacion')).toBeGreaterThan(index('nm_r4_consumir_reclamacion'));
 });
 it('sealed replay returns original IDs with zero physical work, OCR or new document',async()=>{
  const h=fixture();h.replay();expect(await h.usecase.confirmarCargaNm(50,h.input,h.actor)).toMatchObject({documentoId:701,archivoId:702});
  expect(h.material.conMaestroNm).not.toHaveBeenCalled();expect(h.legacy.confirmarAlmacenNmConExecutor).not.toHaveBeenCalled();
 });
 it('does not commit business effects when applying the physical CAS fails',async()=>{
  const h=fixture();h.material.aplicarMaestroNm.mockRejectedValue(new Error('CAS_LOST'));
  await expect(h.usecase.confirmarCargaNm(50,h.input,h.actor)).rejects.toThrow('CAS_LOST');expect(h.events.at(-1)).toBe('ROLLBACK');expect(h.legacy.confirmarAlmacenNmConExecutor).not.toHaveBeenCalled();
 });
 it('rejects internal metadata before any reservation',async()=>{
  const h=fixture();await expect(h.usecase.confirmarCargaNm(50,{...h.input,metadata:{nmReclamacionId:'forged'}},h.actor)).rejects.toMatchObject({status:400});expect(h.cargas.leerAlmacenNm).not.toHaveBeenCalled();
 });
 it('confirmed document without durable result is held before any new physical work',async()=>{
  const h=fixture();h.documentoConfirmado();await expect(h.usecase.confirmarCargaNm(50,h.input,h.actor)).rejects.toThrow('NM_CONFIRMADO_SIN_RESULTADO_REQUIERE_CONCILIACION');expect(h.material.conMaestroNm).not.toHaveBeenCalled();
 });
 it.each([0,-1,Number.MAX_SAFE_INTEGER+1])('rejects unsafe operation identity %s',async id=>{
  const h=fixture();await expect(h.usecase.recuperarCargaNm(id,h.actor)).rejects.toMatchObject({status:400});expect(h.cargas.leerAlmacenNm).not.toHaveBeenCalled();
 });

});
describe('C06 custody preparation contract',()=>{
 it('returns the exact durable group/load together with the claim before archive preparation',async()=>{
  const id='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',tx:any=jest.fn(async()=>[]);
  const tmp:any={transaction:jest.fn(async(_:any,work:any)=>work(tx)),assertDocumentalScope:jest.fn()};
  const cargas:any={contextoAlmacenNm:jest.fn(async()=>({principalId:264}))};
  const asoc:any={prepararRecepcionNm:jest.fn(async()=>({id}))};
  const uc=new OrquestarConfirmacionDocumentalV2UseCase({} as any,{} as any,{} as any,{} as any,{} as any,asoc,{} as any,{} as any,undefined,tmp,cargas,{} as any);
  const stamp=await uc.prepararFacturaRecepcionNm({}, {id:613}, {expedienteId:3,documentoBaseId:827,metadata:{},recepcion:{grupoFundadorId:309}},
   {actorId:4,workspaceId:8,empresaCodigo:'BBTEC',clienteDestinoId:1,requestId:'test'},'a'.repeat(64));
  expect(stamp).toEqual({reclamacionId:id,principalId:264,grupoFacturaId:309,cargaOperacionId:613,fingerprint:'a'.repeat(64)});
  expect(asoc.prepararRecepcionNm).toHaveBeenCalledTimes(1);
 });
});

// Explicit selection supplements the reserved native identity; it never replaces it.
describe('NI canonical guide selection',()=>{
 it('accepts explicit reserved guide and creates the missing relation in the final transaction',async()=>{
  const h=fixture(true);expect(await h.usecase.confirmarCargaNm(50,{...h.input,grupoGuiaId:222},h.actor)).toMatchObject({grupoGuiaId:222});
  expect(h.events.some(e=>e.includes('guia_ni_oc_os'))).toBe(true);
 });
 it('rejects another guide before physical preparation',async()=>{const h=fixture(true);await expect(h.usecase.confirmarCargaNm(50,{...h.input,grupoGuiaId:223},h.actor)).rejects.toThrow('NM_GUIA_SELECCION_CONTRADICE_RESERVA');expect(h.material.conMaestroNm).not.toHaveBeenCalled();});
});

describe('NI final link validation',()=>{
 it('does not commit a prepared NI after its guide link changes while materializing',async()=>{const h=fixture(true);h.retirarGuiaDuranteIo();await expect(h.usecase.confirmarCargaNm(50,h.input,h.actor)).rejects.toThrow('NM_NI_GUIA_CONTEXTO_NO_ACREDITADO');expect(h.material.aplicarMaestroNm).not.toHaveBeenCalled();expect(h.legacy.confirmarAlmacenNmConExecutor).not.toHaveBeenCalled();expect(h.events.at(-1)).toBe('ROLLBACK');});
});
