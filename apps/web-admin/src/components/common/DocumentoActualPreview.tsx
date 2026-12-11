"use client";
import { useQuery } from '@tanstack/react-query';
import { getDocumentoArchivos } from '@/services/documentos';
import { PreviewDocumento } from './PreviewDocumento';

/** Resolve the current representation; rendering stays in the institutional viewer. */
export function DocumentoActualPreview({documentoId}:{documentoId:number}) {
  const archivos=useQuery({queryKey:['documento-preview-actual',documentoId],queryFn:()=>getDocumentoArchivos(documentoId)});
  const actuales=(archivos.data?.data??[]).filter(f=>f.es_version_actual===true);
  if(archivos.isLoading)return <p>Consultando representación vigente...</p>;
  if(archivos.isError||actuales.length!==1)return <p role="alert">No se pudo acreditar un único archivo vigente para consultar.</p>;
  return <PreviewDocumento archivoId={actuales[0].id}/>;
}
