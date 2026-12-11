type Registro=Record<string,any>;
const objeto=(v:unknown):Registro=>v&&typeof v==='object'&&!Array.isArray(v)?v as Registro:{};
/** Persisted relation state (activo) is not the document state (confirmado). */
export function documentoRecepcionVista(value:unknown):Registro|null {
  const root=objeto(value),vista=Object.keys(objeto(root.vista)).length?objeto(root.vista):root;
  const original=objeto(objeto(objeto(vista.metadata).compatibilidad).documentoV1);
  const id=Number(vista.documentoId??vista.documento_id??original.documentoId);
  if(!Number.isSafeInteger(id)||id<=0||original.documentoId!=null&&Number(original.documentoId)!==id)return null;
  return {...vista,...original,documentoId:id,
    tipoDocumental:original.tipoDocumental??vista.tipoDocumental??vista.tipo_documental??objeto(vista.origen).tipoDocumentalV1,
    estado:original.estado??vista.estado};
}
