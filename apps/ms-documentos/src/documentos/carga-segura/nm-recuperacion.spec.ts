import {estadoRecuperacionNm} from './nm-recuperacion';
describe('canonical derived recovery, no OCR or storage effects',()=>{
 const base={documentoId:1,archivoId:2};
 it.each([
  [{documentoId:null,archivoId:null},'SIN_DOCUMENTO_ACREDITADO'],
  [base,'SIN_OCR_REGISTRADO'],
  [{...base,ocr:[{estado:'fallido',metadata:null}]},'OCR_REGISTRADO'],
  [{...base,metadata:{nmBorrador:{numero:''}}},'BORRADOR_PERSISTIDO'],
  [{...base,metadata:{nmBorrador:null}},'SIN_OCR_REGISTRADO'],
  [{...base,metadata:{nmConfirmacion:null}},'REQUIERE_CONCILIACION'],
  [{...base,metadata:{nmCancelacionFinal:{tipo:'PREPUT_GUIA'}}},'CANCELADA'],
  [{...base,metadata:{nmConfirmacion:{id:'intent'}}},'CONFIRMACION_SELLADA'],
  [{...base,metadata:{nmCancelacionPreparada:{}}},'CANCELACION_PREPARADA'],
  [{...base,requiereReconciliacion:true},'REQUIERE_CONCILIACION'],
  [{...base,documentoEstado:'confirmado'},'CONFIRMADO_SIN_RESULTADO'],
  [{...base,metadata:{nmConfirmacion:{resultado:{documentoId:1}}}},'CONFIRMADO'],
 ])('projects %j as %s',(input,estado)=>expect(estadoRecuperacionNm(input).estado).toBe(estado));
 it('does not permit confirming sealed, cancelled or inconsistent states',()=>{
  for(const input of [{...base,documentoEstado:'confirmado'},{...base,metadata:{nmConfirmacion:{}}},{...base,metadata:{nmCancelacionPreparada:true}}])expect(estadoRecuperacionNm(input).puedeConfirmar).toBe(false);
 });
 it.each([
  [[], 'NO_REGISTRADO'],
  [[{estado:'fallido'}],'FALLIDO'],
  [[{estado:'procesando'}],'PENDIENTE'],
  [[{estado:'DONE',metadata:{metadata:{}}}],'REGISTRADO_VACIO'],
  [[{estado:'DONE',metadata:{metadata:{numero:'1'},camposFaltantes:['fechaEmision']}}],'REGISTRADO_PARCIAL'],
 ])('reports OCR availability separately without reprocessing', (ocr,expected)=>expect(estadoRecuperacionNm({...base,ocr}).ocr).toBe(expected));

});
