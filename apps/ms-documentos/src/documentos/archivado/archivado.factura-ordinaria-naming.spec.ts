import {resolverNombreArchivado,resolverMaestroNm} from './archivado-nomenclatura';
describe('ordinary and financial accounting names bound to destination group',()=>{
 const base={empresa:'BBTEC',periodo:{anio:'2026',mes:'04'},version:1,extension:'pdf',grupoFacturaId:302};
 it('preserves master independently from accounting group',()=>{
  expect(resolverMaestroNm({empresa:'BBTEC',tipo:'OC',numero:'003120',version:1,extension:'pdf'})).toBe('documentos/OC_OS/BBTEC/OC_003120.pdf');
  expect(resolverNombreArchivado({...base,tipo:'OC',numero:'003120'})).toMatchObject({nombre:'OC_003120_302.pdf'});
 });
 it.each(['FACTURA','TRANSFERENCIA','DETRACCION'])('keeps group and zeros for %s and its accepted version',tipo=>{
  const x={...base,tipo,numero:'0028224',serie:'F001',ruc:'20131044179',banco:'BCP',numeroOperacion:'269511161',principal:{tipo:'OC' as const,numero:'003120'}};
  const r=resolverNombreArchivado(x);expect(r.estado).toBe('RESUELTO');if(r.estado!=='RESUELTO')throw Error('unresolved');
  expect(r.nombre.startsWith('OC_003120_302__')).toBe(true);
  expect(resolverNombreArchivado({...x,version:2,baseOriginal:r.rutaRelativa})).toMatchObject({nombre:r.nombre.replace('.pdf','__V2.pdf')});
  expect(resolverNombreArchivado({...x,grupoFacturaId:303,version:2,baseOriginal:r.rutaRelativa})).toMatchObject({estado:'BLOQUEADO'});
 });
 it('keeps OP independent and historical version names unchanged',()=>{
  expect(resolverNombreArchivado({...base,tipo:'ORDEN_PAGO',numero:'0000000246',grupoFacturaId:undefined})).toMatchObject({nombre:'OP_0000000246.pdf'});
  expect(resolverNombreArchivado({...base,tipo:'FACTURA',version:2,baseOriginal:'documentos/2026/04/BBTEC/OC_003120__FACTURA_F001-0028224_20131044179.pdf'})).toMatchObject({nombre:'OC_003120__FACTURA_F001-0028224_20131044179__V2.pdf'});
 });
});
