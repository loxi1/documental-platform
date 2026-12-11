jest.mock('@documental/database',()=>({sql:{begin:jest.fn()}}));
jest.mock('@documental/shared',()=>({NatsSubjects:{}}));
import {sql} from '@documental/database';
import {DocumentosRepository} from './documentos.repository';
describe('OCR writer cannot overwrite an identity before ordinary version validation',()=>{
 function fixture(consumed=false){
  const current={id:70,estado:'confirmado',nm_contrato:!consumed,nm_consumida:consumed,tipo_documental:'FACTURA',ruc_emisor:'20123456789',serie:'F001',numero:'001',fecha_emision:'2026-12-01'};
  const calls:string[]=[];const tx:any=async(strings:TemplateStringsArray)=>{const q=strings.join('?');calls.push(q);return q.includes('SELECT d.*,EXISTS')?[current]:[{id:70}];};
  (sql.begin as jest.Mock).mockImplementation(async w=>w(tx));return {calls,current,tx};
 }
 it.each([false,true])('rejects different OCR identity before SQL UPDATE for native/consumed=%s',async consumed=>{
  const h=fixture(consumed);await expect(new DocumentosRepository().updateDocumentoOcrResult({documentoId:70,tipoDocumental:'FACTURA',estado:'confirmado',metadata:{metadata:{numero:'002'}}})).rejects.toThrow('Una versión no puede cambiar identidad');
  expect(h.calls.some(q=>q.trim().startsWith('UPDATE')||q.trim().startsWith('INSERT'))).toBe(false);
 });
 it('keeps invoice detail and document update on the supplied transaction',async()=>{
  const h=fixture();await new DocumentosRepository().updateDocumentoOcrResult({documentoId:70,tipoDocumental:'FACTURA',estado:'confirmado',metadata:{metadata:{numero:'001',fechaEmision:'2026-12-01'}}},h.tx);
  expect(sql.begin).not.toHaveBeenCalled();expect(h.calls.some(q=>q.includes('INSERT INTO documentos.documentos_factura'))).toBe(true);
 });
 beforeEach(()=>jest.clearAllMocks());
});
