import { getContexto } from "@/lib/auth-storage";
import { api } from "./api";
import { isAxiosError } from "axios";
import type {
  Documento,
  DocumentosListadoResponse,
  DocumentosQueryParams,
} from "@/types/documento";

type ApiEnvelope<T> = {
  success?: boolean;
  data?: T;
};

function unwrap<T>(payload: T | ApiEnvelope<T>): T {
  if (
    payload &&
    typeof payload === "object" &&
    "data" in payload &&
    (payload as ApiEnvelope<T>).data !== undefined
  ) {
    return (payload as ApiEnvelope<T>).data as T;
  }

  return payload as T;
}

function cleanParams(params: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => {
      if (value === undefined || value === null) return false;
      if (typeof value === "string" && value.trim() === "") return false;
      return true;
    }),
  );
}

export async function getDocumentos(params: DocumentosQueryParams = {}) {
  const { data } = await api.get<
    ApiEnvelope<DocumentosListadoResponse> | DocumentosListadoResponse
  >("/documentos", {
    params: cleanParams({
      limit: params.limit ?? 20,
      offset: params.offset ?? 0,
      // Estos filtros quedan listos para cuando el backend los soporte.
      empresa: params.empresa,
      tipo: params.tipo,
      estado: params.estado,
      search: params.search,
    }),
  });

  return unwrap<DocumentosListadoResponse>(data);
}

export async function getDocumento(id: number | string) {
  const { data } = await api.get<ApiEnvelope<Documento> | Documento>(
    `/documentos/${id}`,
  );

  return unwrap<Documento>(data);
}


export type SubirArchivoVersionResponse = {
  archivoId?: number | string | null;
  archivo_id?: number | string | null;
  id?: number | string | null;
  documentoId?: number | string | null;
  documento_id?: number | string | null;
  operationId?: string;
  candidataConfirmada?: boolean;
  [key: string]: unknown;
};

export async function subirArchivoVersion(
  documentoId: number | string,
  file: File,
) {
  const context = getContexto();
  const slot = `version-candidate:${context?.sub}:${context?.workspaceId}:${documentoId}`;
  const signature = JSON.stringify([file.name,file.size,file.type,file.lastModified]);
  // Persist the intention before the request. Never rotate it after an uncertain response.
  const saved = sessionStorage.getItem(slot);
  const operation = saved ? JSON.parse(saved) as {id:string;signature:string|null} : {id:crypto.randomUUID(),signature};
  if (operation.signature !== null && operation.signature !== signature) throw new Error("Hay una carga interrumpida: recupérala antes de adjuntar otro archivo.");
  sessionStorage.setItem(slot,JSON.stringify(operation));
  const formData = new FormData();
  formData.append("file", file);
  formData.append("operationId",operation.id);
  const { data } = await api.post(`/documentos/${documentoId}/archivos/subir-version`,formData);
  const result = unwrap<SubirArchivoVersionResponse>(data);
  if (!result.archivoId || result.operationId !== operation.id) throw new Error("Identidad de carga no acreditada; consulta las operaciones pendientes.");
  sessionStorage.removeItem(slot);
  return result;
}


export type AgregarArchivoComoVersionPayload = {
  tipoVersion?: string;
  observacion?: string;
  marcarComoActual?: boolean;
  recuperacionAlmacen?: { contexto: { expedienteId: number; grupoFacturaId: number; documentoBaseId: number; facturaDocumentoId: number }; documentoIdCandidato: number };
  recuperacionCompras?: { expedienteId: number; principalId: number; documentoIdCandidato: number };
};

export async function agregarArchivoComoVersion(
  documentoId: number | string,
  archivoId: number | string,
  payload: AgregarArchivoComoVersionPayload = {},
) {
  const { data } = await api.post(
    `/documentos/${documentoId}/archivos/${archivoId}/agregar-version`,
    {
      ...(payload.recuperacionAlmacen ? { recuperacionAlmacen: payload.recuperacionAlmacen } : {}),
      ...(payload.recuperacionCompras ? { recuperacionCompras: payload.recuperacionCompras } : {}),
      tipoVersion: payload.tipoVersion ?? "escaneado",
      observacion: payload.observacion ?? "Archivo agregado como versión desde Compras > Editar",
      marcarComoActual: payload.marcarComoActual ?? true,
    },
  );

  return unwrap(data);
}


export type DocumentoArchivoVersion = {
  id: number;
  documento_id: number;
  nombre_archivo?: string | null;
  ruta_archivo?: string | null;
  hash_sha256?: string | null;
  tipo_version?: string | null;
  area_origen?: string | null;
  estado?: string | null;
  creado_en?: string | null;
  origen_archivo?: string | null;
  observacion?: string | null;
  storage_provider?: string | null;
  storage_bucket?: string | null;
  storage_key?: string | null;
  version?: number | null;
  es_version_actual?: boolean | null;
  versionado?: Record<string, unknown> | null;
  ocr_resultado_id?: number | null;
  ocr_estado?: string | null;
  ocr_validado_en?: string | null;
  ocr_versionado?: Record<string, unknown> | null;
};

export type DocumentoArchivosVersionesResponse = {
  documentoId: number | string;
  documento?: Record<string, unknown> | null;
  total: number;
  archivos?: DocumentoArchivoVersion[];
  data: DocumentoArchivoVersion[];
};

export async function getDocumentoArchivos(documentoId: number | string) {
  const { data } = await api.get<
    ApiEnvelope<DocumentoArchivosVersionesResponse> | DocumentoArchivosVersionesResponse
  >(`/documentos/${documentoId}/archivos`);

  return unwrap<DocumentoArchivosVersionesResponse>(data);
}


export type ActualizarDocumentoManualPayload = {
  tipoDocumental?: string;
  ocrResultadoId?: number;
  metadata?: Record<string, unknown>;
  observacion?: string;
  motivo?: string;
  origen?: string;
};

export async function actualizarDocumentoManual(
  documentoId: number | string,
  payload: ActualizarDocumentoManualPayload,
) {
  try {
    const { data } = await api.patch(`/documentos/${documentoId}/editar`, payload);
    return unwrap(data);
  } catch (error) {
    // Keep the HTTP status/domain code on the original error, while the editor
    // displays the domain message instead of Axios' generic HTTP 409 message.
    if (isAxiosError(error)) {
      const body = error.response?.data;
      const message = body?.error?.message ?? body?.message;
      if (typeof message === "string" && message.trim()) error.message = message;
    }
    throw error;
  }
}


export type VersionCandidateOperation = {operationId:string;nombre:string;estado:string;phase:string;archivoId:number|null};
export async function getVersionCandidateOperations(documentoId:string|number) {
  const {data}=await api.get(`/documentos/${documentoId}/archivos`,{params:{operacionesVersion:true}});
  return unwrap<{operacionesVersion:VersionCandidateOperation[]}>(data).operacionesVersion;
}
export async function recuperarArchivoVersion(documentoId:string|number,operationId:string) {
  const form=new FormData();form.append("operationId",operationId);form.append("recuperar","true");
  let data:ApiEnvelope<SubirArchivoVersionResponse>|SubirArchivoVersionResponse;
  try { data=(await api.post(`/documentos/${documentoId}/archivos/subir-version`,form)).data; }
  catch(error) {
    const payload=(error as {response?:{data?:{message?:unknown;error?:{message?:unknown}}}})?.response?.data;
    const message=payload?.error?.message??payload?.message;
    if(message==='VERSION_OPERATION_REQUIRES_ORIGINAL_CONTENT') {
      const context=getContexto(),slot=`version-candidate:${context?.sub}:${context?.workspaceId}:${documentoId}`;
      // Explicit server operation selection, not hash-based discovery or a new intention.
      sessionStorage.setItem(slot,JSON.stringify({id:operationId,signature:null}));
      throw new Error("El contenido original no se almacenó. Selecciona el mismo archivo mediante Agregar versión para continuar esta operación; no se creará otra identidad.");
    }
    throw error;
  }
  const result=unwrap<SubirArchivoVersionResponse>(data);
  if(result.operationId!==operationId || !result.archivoId)throw new Error("Identidad de recuperación no acreditada.");
  const context=getContexto(),slot=`version-candidate:${context?.sub}:${context?.workspaceId}:${documentoId}`;
  const saved=sessionStorage.getItem(slot);
  if(saved && JSON.parse(saved).id===operationId)sessionStorage.removeItem(slot);
  return result;
}
