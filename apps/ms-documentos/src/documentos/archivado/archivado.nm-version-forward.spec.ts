jest.mock('@documental/database',()=>({sql:{}}));
import {ArchivadoDocumentalService} from './archivado-documental.service';
describe('native master versions use institutional materializer, no original R2 requirement',()=>{
 const original={id:70,nm_contrato:true,tipo_documental:'OC',numero:'001',fecha_emision:'2026-12-01'};
 function fixture(){
  const material={conMaestroNm:jest.fn(async(f,ruta,clase,work)=>work({f,ruta,clase})),aplicarMaestroNm:jest.fn()};
  const row:any={id:90,documento_id:71,nm_contrato:true,estado_documental:'confirmado',tipo_documental:'OC',numero:'001',empresa_documental:'BBTEC',empresa_codigo:'BBTEC',cliente_documental:1,cliente_destino_id:1,expediente_documental:6,storage_provider:'r2',storage_key:'documentos/candidate.pdf',siguiente_version:2,documento_mime:'application/pdf'};
  const db:any={unsafe:jest.fn(async(q:string,v:any[])=>q.includes('FROM documentos.ocr_resultados')?[]:q.startsWith('SELECT f.*')?[row]:[v[0]===70?original:{...original,id:71}])};
  const service=new ArchivadoDocumentalService({get:(k:string)=>k==='R2_NAS_ARCHIVE_ENABLED'?'true':undefined} as any,undefined,material as any);
  return{service,db,row,material};
 }
 it('materializes OC version outside business callback from candidate while original may be NAS',async()=>{
  const h=fixture(),work=jest.fn(async p=>p);
  const p=await h.service.conVersionMaestraNm(h.db,70,90,work);
  expect(p).toMatchObject({ruta:'documentos/OC_OS/BBTEC/OC_001__V2.pdf',f:{documento_id:70,version:2,expediente_id:6}});
  expect(h.db.unsafe.mock.calls.some(([q])=>q.includes("v.storage_provider='r2'"))).toBe(false);expect(work).toHaveBeenCalledTimes(1);
 });
 it('rejects identity correction before materializer I/O',async()=>{
  const h=fixture();h.db.unsafe.mockImplementation(async(q,v)=>q.includes('FROM documentos.ocr_resultados')?[]:q.startsWith('SELECT f.*')?[h.row]:[v[0]===70?original:{...original,id:71,numero:'002'}]);
  await expect(h.service.conVersionMaestraNm(h.db,70,90,async()=>null)).rejects.toThrow();expect(h.material.conMaestroNm).not.toHaveBeenCalled();
 });
 it('NI never gains a version',async()=>{const h=fixture();h.row.tipo_documental='NOTA_INGRESO';await expect(h.service.conVersionMaestraNm(h.db,70,90,async()=>null)).rejects.toThrow('NM_NI_SIN_VERSIONES');expect(h.material.conMaestroNm).not.toHaveBeenCalled();});
 it('replay avoids materializing again',async()=>{const h=fixture();h.row.documento_id=70;h.row.metadata={versionado:{accion:'AGREGADO_COMO_VERSION'}};await h.service.conVersionMaestraNm(h.db,70,90,async()=>null);expect(h.material.conMaestroNm).not.toHaveBeenCalled();});
 it('does not recycle an already custodied original as a new version',async()=>{
  const h=fixture();h.row.candidato_confirmado=true;await expect(h.service.conVersionMaestraNm(h.db,70,90,async()=>null)).rejects.toThrow('NM_VERSION_ARCHIVO_NO_ES_CANDIDATO');expect(h.material.conMaestroNm).not.toHaveBeenCalled();
 });

});
