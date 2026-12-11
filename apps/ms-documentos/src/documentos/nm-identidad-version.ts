import {ConflictException} from '@nestjs/common';
/** D10: versions cannot silently correct commercial identity or emission date. */
export function exigirIdentidadVersionNm(original:Record<string,any>,candidate:Record<string,any>):void {
  const fields:[string,string[]][]=[['tipo_documental',['tipoDocumental','tipo_documental']],['ruc_emisor',['rucEmisor','rucProveedor','ruc','ruc_emisor']],['serie',['serie']],['numero',['numero']],['fecha_emision',['fechaEmision','fecha_emision']]];
  const value=(x:any,date=false)=>x==null?'':date?(x instanceof Date?x.toISOString():String(x)).slice(0,10):String(x).trim();
  for(const [column,aliases]of fields){
    const key=aliases.find(k=>Object.prototype.hasOwnProperty.call(candidate,k));
    if(key!==undefined&&value(candidate[key],column==='fecha_emision')!==value(original[column],column==='fecha_emision'))
      throw new ConflictException({code:'NM_CORRECCION_COMERCIAL_REQUIERE_PROCEDIMIENTO',message:'Una versión no puede cambiar identidad ni fecha de emisión.',details:{campo:column}});
  }
}

/** D8: semantic admission before definitive materialization, independently from archive activation. */
export async function exigirIdentidadPermanenteOcos(db:{unsafe:(q:string,v:any[])=>PromiseLike<any[]>},
  empresa:string,tipo:string,numero:string):Promise<void>{
  if(!['OC','OS'].includes(tipo))return;
  const rows=await db.unsafe(`SELECT id,estado FROM documentos.documentos
    WHERE upper(btrim(cliente_abreviatura))=upper(btrim($1::text))
      AND tipo_documental=$2 AND btrim(numero)=btrim($3::text) ORDER BY id LIMIT 1`,[empresa,tipo,numero]);
  if(rows.length)throw new ConflictException({code:'OC_OS_IDENTIDAD_PERMANENTE_EXISTENTE',
    message:'La identidad OC/OS está reservada permanentemente. Utilice consulta o versión; la anulación no autoriza recreación.',
    details:{documentoId:Number(rows[0].id),estado:rows[0].estado}});
}
