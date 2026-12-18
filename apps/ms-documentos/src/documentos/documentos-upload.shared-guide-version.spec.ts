jest.mock('@documental/database',()=>({sql:Object.assign(jest.fn(),{reserve:jest.fn()})}));
import {sql} from '@documental/database';
import {DocumentosUploadService} from './documentos-upload.service';
import {PeriodoDocumentalR2Repository} from './periodo-documental-r2.repository';
const actor={workspaceId:9,empresaCodigo:'BBTEC',clienteDestinoId:1,actorId:2};
const file={buffer:Buffer.from('synthetic'),originalname:'guia.pdf',mimetype:'application/pdf'};
const master={numero:'9435',serie:'TC01',ruc_emisor:'20100246172',grupo_id:309,base_id:827,
 principal_tipo:'OC',principal_numero:'003160',expediente_id:3,version:1,
 ruta_relativa:'documentos/RECEPCIONES/BBTEC/OC_003160_309__GUIA_TC01-9435_20100246172.pdf'};
function fixture({native=true,type='GUIA_REMISION',custodies=[master],invoiceDates=['2026-04-10']}:{native?:boolean;type?:string;custodies?:any[];invoiceDates?:string[]}={}){
 const query=sql as unknown as jest.Mock;
 query.mockImplementation(async(s:TemplateStringsArray)=>{
  const q=s.join('?');
  if(q.includes('JOIN documentos.archivados_documentales'))return custodies;
  if(q.includes('FROM documentos.grupo_factura_documentos v'))return invoiceDates.map((fechaEmision,i)=>({facturaDocumentoId:832+i,fechaEmision,empresaCodigo:'BBTEC',clienteDestinoId:1,expedienteId:3,integridadValida:true}));
  if(q.includes('INSERT INTO documentos.documentos_archivos'))return [{id:900}];
  return [{id:828,cliente_abreviatura:'BBTEC',tipo_documental:type,nm_contrato:native}];
 });
 const repo=new PeriodoDocumentalR2Repository();const historical=jest.spyOn(repo,'resolverParaVersion');
 if(!native)historical.mockResolvedValue({fecha:new Date('2026-04-10T00:00:00Z')} as any);
 const svc:any=new DocumentosUploadService({get:()=> 'true'} as any,{} as any,{} as any,repo);
 const put=jest.spyOn(svc.versionCandidates,'run').mockImplementation(async(...args:any[])=>({archivoId:900,documentoId:828,storageKey:args[6].prefix+'abcdef__guia.pdf'}));
 const submit=svc.subirVersionDocumentoExistente.bind(svc);
 svc.subirVersionDocumentoExistente=(id:any,f:any,input:any,a:any)=>submit(id,f,{operationId:'2ad0188b-de68-4e38-b8b2-311b35484dd6',...input},a);
 jest.spyOn(svc,'resolveBucket').mockReturnValue('dev-bucket');
 return{svc,put,historical,query};
}
describe('native shared Guide candidate admission (offline, no real storage)',()=>{
 beforeEach(()=>jest.clearAllMocks());afterEach(()=>jest.restoreAllMocks());
 it.each([['one invoice',['2026-04-10']],['two invoices same period',['2026-04-10','2026-04-20']],['two invoices different periods',['2026-04-10','2026-05-20']],['without invoice',[]]] as const)(
  'admits %s without reading or selecting an invoice',async (_scenario,dates)=>{
   const h=fixture({invoiceDates:[...dates]});const result=await h.svc.subirVersionDocumentoExistente(828,file,{expedienteId:3,documentoBaseId:827},actor);
   expect(h.historical).not.toHaveBeenCalled();expect(h.put).toHaveBeenCalledTimes(1);
   expect(result.storageKey).toMatch(/^documentos\/RECEPCIONES\/BBTEC\/[0-9a-f-]+__guia[.]pdf$/);
   const qs=h.query.mock.calls.map(c=>c[0].join('?'));
   expect(qs.some(q=>q.includes('INSERT INTO documentos.documentos_archivos'))).toBe(false); // delegated to durable consumer, covered by its transactional tests
   const proof=qs.find(q=>q.includes('JOIN documentos.archivados_documentales'))!;
   expect(proof).not.toMatch(/JOIN documentos[.]documentos factura|factura_documento_id|LIMIT|MIN\(|MAX\(/);
   expect(proof).toContain('g.id=d.nm_grupo_origen');
   expect(proof).toContain('w.usuario_id=');expect(proof).toContain('f.hash_sha256=a.sha256');
  });
 it.each([{custodies:[]},{custodies:[{...master,numero:null}]},{custodies:[{...master,ruta_relativa:'documentos/2026/04/BBTEC/wrong.pdf'}]}])(
  'rejects missing or incomplete immutable master proof before PUT: %j',async options=>{
   const h=fixture(options);await expect(h.svc.subirVersionDocumentoExistente(828,file,{},actor)).rejects.toThrow();expect(h.put).not.toHaveBeenCalled();
   expect(h.query.mock.calls.some(c=>c[0].join('').includes('INSERT'))).toBe(false);
  });
 it.each([{expedienteId:99},{documentoBaseId:999},{workspaceId:99},{clienteDestinoId:99},{empresaCodigo:'BBTI'}])('rejects incompatible requested context before PUT: %j',async input=>{
  const h=fixture();await expect(h.svc.subirVersionDocumentoExistente(828,file,input,actor)).rejects.toThrow();expect(h.put).not.toHaveBeenCalled();
 });
 it.each(['FACTURA','GUIA_REMISION'])('preserves historical resolver for %s',async type=>{
  const h=fixture({native:false,type});const r=await h.svc.subirVersionDocumentoExistente(828,file,{nm_contrato:true},actor);
  expect(h.historical).toHaveBeenCalledWith(expect.objectContaining(actor),828,type);expect(r.storageKey).toMatch(/^documentos\/2026\/04\/BBTEC\//);expect(h.put).toHaveBeenCalledTimes(1);
 });
 it('NI cannot reach PUT or INSERT',async()=>{const h=fixture({type:'NOTA_INGRESO'});await expect(h.svc.subirVersionDocumentoExistente(828,file,{},actor)).rejects.toThrow('NM_NI_SIN_VERSIONES');expect(h.put).not.toHaveBeenCalled();});
 it('rejects contradictory master contexts without an arbitrary selection',async()=>{
  const h=fixture({custodies:[master,{...master,expediente_id:99}]});
  await expect(h.svc.subirVersionDocumentoExistente(828,file,{},actor)).rejects.toThrow('NM_VERSION_CONTEXTO_INCOMPATIBLE');expect(h.put).not.toHaveBeenCalled();
 });
 it('rejects unsupported candidate MIME before any PUT',async()=>{
  const h=fixture();await expect(h.svc.subirVersionDocumentoExistente(828,{...file,mimetype:'text/plain'},{},actor)).rejects.toThrow('NM_VERSION_FORMATO_NO_ADMITIDO');expect(h.put).not.toHaveBeenCalled();
 });
 it('preserves complete workspace/tenant/principal guards in the master proof',async()=>{
  const h=fixture();await h.svc.subirVersionDocumentoExistente(828,file,{},actor);
  const query=h.query.mock.calls.map(c=>c[0].join('?')).find(q=>q.includes('JOIN documentos.archivados_documentales'))!;
  for(const guard of ["d.estado='confirmado'","p.estado='activo'","p.es_principal_activo","w.estado='activo'",
    "sistema.codigo='DOCUMENTAL'","w.cliente_destino_id=c.cliente_destino_id","a.expediente_id=c.expediente_v1_id",
    "a.nm_clase='MAESTRO_RECEPCION'","a.confirmado_en IS NOT NULL","f.storage_key=a.r2_key"])
    expect(query).toContain(guard);
 });

 it('delegates exactly one candidate operation with the validated master prefix and immutable bytes',async()=>{
  const h=fixture();await h.svc.subirVersionDocumentoExistente(828,file,{},actor);
  expect(h.put).toHaveBeenCalledTimes(1);
  expect(h.put.mock.calls[0][6]).toMatchObject({prefix:'documentos/RECEPCIONES/BBTEC/',body:file.buffer,bytes:file.buffer.length});
 });

});
