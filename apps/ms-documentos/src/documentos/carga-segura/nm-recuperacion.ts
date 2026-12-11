export type NmEstadoRecuperacion = 'SIN_DOCUMENTO_ACREDITADO'|'SIN_OCR_REGISTRADO'|'OCR_REGISTRADO'|
  'BORRADOR_PERSISTIDO'|'CONFIRMACION_SELLADA'|'CANCELACION_PREPARADA'|'REQUIERE_CONCILIACION'|
  'CONFIRMADO'|'CONFIRMADO_SIN_RESULTADO'|'CANCELADA';
/** Derived transport state only; never writes a state or initiates OCR/storage. */
export function estadoRecuperacionNm(input:{documentoId:unknown;archivoId:unknown;documentoEstado?:unknown;metadata?:any;ocr?:unknown;requiereReconciliacion?:boolean}) {
  const metadata=input.metadata??{};
  const resultado=metadata.nmConfirmacion?.resultado;
  const borrador=metadata.nmBorrador;
  let estado:NmEstadoRecuperacion;
  if(resultado && typeof resultado==='object'&&!Array.isArray(resultado))estado='CONFIRMADO';
  else if(input.documentoEstado==='confirmado')estado='CONFIRMADO_SIN_RESULTADO';
  else if(metadata.nmCancelacionFinal)estado='CANCELADA';
  else if(['nmConfirmacion','nmCancelacionPreparada'].some(k=>Object.prototype.hasOwnProperty.call(metadata,k)&&metadata[k]===null))estado='REQUIERE_CONCILIACION';
  else if(metadata.nmCancelacionPreparada)estado='CANCELACION_PREPARADA';
  else if(input.requiereReconciliacion || metadata.r2RecoveryV1?.phase==='PUT_STARTED'&&!input.documentoId)estado='REQUIERE_CONCILIACION';
  else if(!input.documentoId||!input.archivoId)estado='SIN_DOCUMENTO_ACREDITADO';
  else if(metadata.nmConfirmacion)estado='CONFIRMACION_SELLADA';
  else if(borrador && typeof borrador==='object'&&!Array.isArray(borrador))estado='BORRADOR_PERSISTIDO';
  else if(Array.isArray(input.ocr)&&input.ocr.length)estado='OCR_REGISTRADO';
  else estado='SIN_OCR_REGISTRADO';
  const latest=Array.isArray(input.ocr)?input.ocr[0]:null;
  const estadoOcr=String(latest?.estado??'').toUpperCase();
  const payload=latest?.metadata?.metadata??latest?.metadata??{};
  const camposFaltantes=latest?.metadata?.camposFaltantes??payload.camposFaltantes;
  const datos=Object.entries(payload).filter(([k,v])=>['numero','serie','fechaEmision','rucEmisor','rucProveedor','montoTotal','proveedor'].includes(k)&&v!==null&&v!=='');
  const ocr= !latest?'NO_REGISTRADO':/FAIL|ERROR|FALL/.test(estadoOcr)?'FALLIDO':/PENDING|PENDIENTE|PROCESANDO|PROCESS/.test(estadoOcr)?'PENDIENTE':
    !datos.length?'REGISTRADO_VACIO':Array.isArray(camposFaltantes)&&camposFaltantes.length?'REGISTRADO_PARCIAL':'REGISTRADO';
  return {estado,ocr,puedeConfirmar:['SIN_OCR_REGISTRADO','OCR_REGISTRADO','BORRADOR_PERSISTIDO'].includes(estado),
    requiereConciliacion:['REQUIERE_CONCILIACION','CONFIRMADO_SIN_RESULTADO'].includes(estado),
    tieneBorrador:!!borrador&&typeof borrador==='object'&&!Array.isArray(borrador)};
}
