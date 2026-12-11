jest.mock('@documental/database',()=>({sql:{}}));
import {ArchivadoDocumentalService} from './archivado-documental.service';
describe('Compras OC/OS: no semantic fallback after NM master admission',()=>{
 function fixture(collision=false){
  const values:any={R2_NAS_ARCHIVE_ENABLED:'true',NODE_ENV:'development',R2_ACCOUNT_ID:'syntheticaccount',R2_NAS_DESTINATION:'SYNOLOGY_DEV'};
  const tx:any={unsafe:jest.fn(async(q:string)=>q.startsWith('INSERT')?(collision?[]:[{id:'1'}]):[])};
  const service=new ArchivadoDocumentalService({get:(k:string)=>values[k]} as any);
  const row:any={id:900,empresa_codigo:'BBTEC',cliente_destino_id:1,workspace_id:4,storage_bucket:'synthetic',content_type:'application/pdf',hash_sha256:'a'.repeat(64),tamano_bytes:3};
  const input:any={tipoDocumental:'OC',expedienteId:6,metadata:{numero:'001',fechaEmision:'2026-12-04'}};
  return{tx,service,row,input};
 }
 it.each(['OC','OS'])('reserves %s once with NULL master period and literal definitive route',async tipo=>{
  const h=fixture();h.input.tipoDocumental=tipo;
  const r=await h.service.prepararCompras(h.tx,h.row,h.input,'documentos/2026/12/BBTEC/900__technical.pdf',{actorId:4},'a'.repeat(64));
  expect(r.destination).toBe(`documentos/OC_OS/BBTEC/${tipo}_001.pdf`);expect(r.reserva).toMatchObject({nmContrato:true,nmClase:'MAESTRO_OC_OS'});
  const params=h.tx.unsafe.mock.calls[0][1];expect(params[7]).toBeNull();expect(params[8]).toBeNull();
 });
 it('permanent path collision cannot silently materialize to a technical path',async()=>{
  const h=fixture(true);await expect(h.service.prepararCompras(h.tx,h.row,h.input,'documentos/2026/12/BBTEC/900__technical.pdf',{actorId:4},'a'.repeat(64))).rejects.toThrow('NM_MAESTRO_DESTINO_OCUPADO');
 });
 it('invalid approved name fails before reservation rather than returning a technical destination',async()=>{
  const h=fixture();h.input.metadata.numero='not-approved';
  await expect(h.service.prepararCompras(h.tx,h.row,h.input,'documentos/2026/12/BBTEC/900__technical.pdf',{actorId:4},'a'.repeat(64))).rejects.toThrow('NM_MAESTRO_NOMBRE_NO_APROBADO');expect(h.tx.unsafe).not.toHaveBeenCalled();
 });
});
