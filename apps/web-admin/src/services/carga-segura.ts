import { api } from "./api";
import type { CargaGuiadaPayloadPreview } from "@/types/carga-guiada";
import type {
  CargaSeguraOrigen,
  CargaSeguraUploadOptions,
  CargaSeguraUploadPayload,
  CargaSeguraUploadResponse,
} from "@/types/carga-segura";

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

function randomId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function crearCargaSeguraIdempotencyKey(
  origen: CargaSeguraOrigen,
  expedienteId: string | number,
  areaOrigen: string = "compras",
) {
  return `${areaOrigen.toLowerCase()}:${origen}:${expedienteId}:${randomId()}`;
}

function normalizeCargaSeguraResponse(
  response: CargaSeguraUploadResponse,
): CargaSeguraUploadResponse {
  return {
    ...response,
    cargaOperacionId: response.cargaOperacionId ?? response.operacionId ?? null,
  };
}

export function buildCargaSeguraPayloadDesdeGuiada(
  payload: CargaGuiadaPayloadPreview,
): CargaSeguraUploadPayload {
  if (payload.expedienteId === undefined || payload.expedienteId === null || payload.expedienteId === "") {
    throw new Error("Carga segura requiere expedienteId.");
  }

  const tipoRelacion = payload.tipoRelacionSugerida ?? null;

  return {
    areaOrigen: payload.areaOrigen,
    tipoDocumental: payload.tipoEsperado,
    expedienteId: payload.expedienteId,
    documentoBaseId: payload.documentoBaseId ?? null,
    grupoFacturaId: payload.grupoFacturaId ?? null,
    tipoRelacion,
    esPrincipal: payload.esPrincipal ?? String(tipoRelacion ?? "").startsWith("principal_"),
    canalIngreso: payload.canalIngreso,
    observacion: payload.observacion ?? null,
    metadata: {
      areaOrigen: payload.areaOrigen,
      observacion: payload.observacion ?? null,
      origenFrontend: `web-admin-${String(payload.areaOrigen).toLowerCase()}`,
      contratoOrigen: "carga-guiada-prevalidacion",
    },
  };
}

function buildCargaSeguraFormData(
  payload: CargaSeguraUploadPayload,
  file: File,
) {
  const formData = new FormData();

  formData.append("archivo", file);
  formData.append("expedienteId", String(payload.expedienteId));

  if (payload.documentoBaseId !== undefined && payload.documentoBaseId !== null) {
    formData.append("documentoBaseId", String(payload.documentoBaseId));
  }

  if (payload.grupoFacturaId !== undefined && payload.grupoFacturaId !== null) {
    formData.append("grupoFacturaId", String(payload.grupoFacturaId));
  }

  formData.append("tipoDocumental", String(payload.tipoDocumental));

  if (payload.tipoRelacion) {
    formData.append("tipoRelacion", String(payload.tipoRelacion));
  }

  formData.append("esPrincipal", String(payload.esPrincipal));
  formData.append("canalIngreso", payload.canalIngreso);

  const metadata = payload.metadata ?? {};
  const metadataSeguro = {
    ...metadata,
    ...(payload.observacion ? { observacion: payload.observacion } : {}),
  };

  if (Object.keys(metadataSeguro).length > 0) {
    formData.append("metadata", JSON.stringify(metadataSeguro));
  }

  return formData;
}

export async function subirDocumentoCargaSegura(
  payload: CargaGuiadaPayloadPreview | CargaSeguraUploadPayload,
  file: File,
  options: CargaSeguraUploadOptions,
) {
  if (!options.idempotencyKey?.trim()) {
    throw new Error("Carga segura requiere idempotency-key.");
  }

  const securePayload =
    "tipoEsperado" in payload
      ? buildCargaSeguraPayloadDesdeGuiada(payload)
      : payload;

  const formData = buildCargaSeguraFormData(securePayload, file);

  const { data } = await api.post<
    ApiEnvelope<CargaSeguraUploadResponse> | CargaSeguraUploadResponse
  >("/documentos/carga-segura", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
      "idempotency-key": options.idempotencyKey,
    },
  });

  return normalizeCargaSeguraResponse(unwrap<CargaSeguraUploadResponse>(data));
}

export type ComprasTempContext = {
  tipoDocumental: 'OC' | 'OS' | 'FACTURA'; expedienteId: number;
  canalIngreso?: 'COMPRAS_NUEVO_UPLOAD_PRINCIPAL' | 'COMPRAS_EDITAR_UPLOAD';
  documentoBaseId?: number; grupoFacturaId?: number;
  recepcion?: RecepcionFacturaCompras;
};
export type RecepcionFacturaCompras = {grupoFundadorId:number;reclamacionId:string;
  guias:Array<{grupoFacturaId:number;documentoId:number}>};
export function normalizarRecepcionCompras(r:RecepcionFacturaCompras):RecepcionFacturaCompras {
  if(!r||!Number.isSafeInteger(r.grupoFundadorId)||r.grupoFundadorId<=0||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(r.reclamacionId)||
    !Array.isArray(r.guias)||r.guias.length>100||r.guias.some(g=>!Number.isSafeInteger(g.grupoFacturaId)||g.grupoFacturaId<=0||!Number.isSafeInteger(g.documentoId)||g.documentoId<=0)||
    new Set(r.guias.map(g=>g.documentoId)).size!==r.guias.length)throw new Error('Selección de regularización inválida.');
  return {grupoFundadorId:r.grupoFundadorId,reclamacionId:r.reclamacionId,
    guias:r.guias.map(g=>({grupoFacturaId:g.grupoFacturaId,documentoId:g.documentoId})).sort((a,b)=>a.grupoFacturaId-b.grupoFacturaId||a.documentoId-b.documentoId)};
}
export type ComprasTempResult = Record<string, any> & { tempId: number; tempIdentity: string; tempContextKey: string };
function comprasTempContextKey(context: ComprasTempContext) {
  return `bbti:compras-temp:${context.expedienteId}:${context.tipoDocumental}:${context.documentoBaseId ?? ''}`;
}
export type FacturaTempPendiente = { tempId: number; nombreOriginal: string; actorId: number;
  creadoEn: string; ocrEstado: string; tieneBorrador: boolean; reservada: boolean };
function facturasTempPath(context: ComprasTempContext) {
  if (context.tipoDocumental !== 'FACTURA' || !Number.isSafeInteger(context.expedienteId) || context.expedienteId <= 0 ||
      !Number.isSafeInteger(context.documentoBaseId) || context.documentoBaseId! <= 0) throw new Error('Contexto de factura inválido');
  return `/documentos/tmp/compras-facturas/${context.expedienteId}/${context.documentoBaseId}`;
}
export async function listarFacturasTempCompras(context: ComprasTempContext): Promise<FacturaTempPendiente[]> {
  let response = (await api.get(facturasTempPath(context))).data;
  // El objeto funcional también contiene data; no confundirlo con el envelope HTTP.
  for (let i = 0; i < 2 && !response?.contexto && response?.data; i++) response = response.data;
  if (response?.contexto?.expedienteId !== context.expedienteId || response?.contexto?.documentoBaseId !== context.documentoBaseId ||
      !Array.isArray(response.data)) throw new Error('Respuesta de pendientes fuera de contexto');
  return response.data;
}
// La recuperación es lectura: el OCR inicial se ejecuta exclusivamente en cargarTemporalCompras.
export async function recuperarTemporalCompras(context: ComprasTempContext, tempId?: number): Promise<ComprasTempResult | null> {
  const contextKey = comprasTempContextKey(context);
  const record = tempId === undefined ? sessionStorage.getItem(contextKey) : null;
  if (tempId === undefined && !record) return null;
  const identity = record ? JSON.parse(record) : { tempId };
  if (!Number.isSafeInteger(identity.tempId) || identity.tempId <= 0) throw new Error('La reserva TEMP no devolvió respuesta. Reintenta seleccionando el mismo archivo.');
  let path = tempId === undefined ? `/documentos/tmp/${identity.tempId}` : `${facturasTempPath(context)}/${identity.tempId}`;
  const row = unwrap<any>((await api.get(path)).data);
  const shared = row.comprasFactura;
  if (shared) {
    if (shared.expedienteId !== context.expedienteId || shared.documentoBaseId !== context.documentoBaseId || context.tipoDocumental !== 'FACTURA')
      throw new Error('TEMP fuera del contexto seleccionado');
    path = `${facturasTempPath(context)}/${identity.tempId}`;
  }
  const result: any = row.ocrCandidate?.resultado ?? {};
  const preview = row.documentalResult ? null : unwrap<any>((await api.get(`${path}/preview-url`)).data);
  const draft = row.borradorDocumental?.metadata;
  return { ...result, ...(draft ?? {}), tempId: identity.tempId, tempIdentity: identity.key ?? '', tempContextKey: contextKey,
    comprasFactura: shared ?? null, ocrEstado: row.ocrCandidate?.status ?? 'ABSENT',
    id: null, documentoId: null, documento_id: null, archivoId: null, archivo_id: null, ocrResultadoId: null, ocr_resultado_id: null,
    tipoDocumental: context.tipoDocumental, tipoEsperado: context.tipoDocumental,
    metadata: { ...(result.metadata?.metadata ?? result.metadata ?? {}), ...(draft ?? {}), tipoDocumental: context.tipoDocumental },
    nombreArchivo: row.nombreOriginal, signedUrl: preview?.signedUrl ?? preview?.url,
    archivo: { nombreArchivo: row.nombreOriginal, signedUrl: preview?.signedUrl ?? preview?.url },
    recepcion: row.borradorDocumental?.recepcion ?? null,
    documentalResult: row.documentalResult, temporal: true };
}
export async function cargarTemporalCompras(file: File, context: ComprasTempContext): Promise<ComprasTempResult> {
  if(context.recepcion) {
    if(context.tipoDocumental!=='FACTURA')throw new Error('La regularización requiere Factura.');
    context={...context,recepcion:normalizarRecepcionCompras(context.recepcion)};
  }
  const contextKey = comprasTempContextKey(context);
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())))
    .map(v => v.toString(16).padStart(2, '0')).join('');
  const previous = sessionStorage.getItem(contextKey);
  let record = previous ? JSON.parse(previous) : null;
  if (record && record.hash !== hash) {
    if (context.tipoDocumental === 'FACTURA' && record.tempId) record = null;
    else throw new Error('Existe una carga TEMP pendiente. Recupérala antes de seleccionar otro archivo.');
  }
  if (!record) { record = { key: randomId(), hash }; sessionStorage.setItem(contextKey, JSON.stringify(record)); }
  if (!record.tempId) {
    const form = new FormData(); form.append('archivo', file);
    if (context.tipoDocumental === 'FACTURA') {
      facturasTempPath(context);
      form.append('comprasFactura', JSON.stringify({ expedienteId: context.expedienteId, documentoBaseId: context.documentoBaseId }));
    }
    const row = unwrap<any>((await api.post('/documentos/tmp', form, { headers: { 'Idempotency-Key': record.key } })).data);
    if (!Number.isSafeInteger(row.tempId) || row.tempId <= 0) throw new Error('TEMP sin identidad válida');
    record.tempId = row.tempId; sessionStorage.setItem(contextKey, JSON.stringify(record));
  }
  const row = unwrap<any>((await api.get(`/documentos/tmp/${record.tempId}`)).data);
  if (context.recepcion) {
    const previo = row.borradorDocumental?.recepcion;
    if (previo && JSON.stringify(normalizarRecepcionCompras(previo))!==JSON.stringify(context.recepcion))
      throw new Error('La Factura tiene otra selección de regularización persistida. Recupere su registro original.');
    if (!previo && !row.documentalResult) {
      await validarTemporalCompras({tempId:record.tempId,tempIdentity:record.key,tempContextKey:contextKey,
        tipoDocumental:'FACTURA',comprasFactura:{expedienteId:context.expedienteId,documentoBaseId:context.documentoBaseId},
        recepcion:context.recepcion}, {expedienteId:context.expedienteId,documentoBaseId:context.documentoBaseId,
          tipoRelacion:'adjunto_factura',esPrincipal:false,metadata:row.borradorDocumental?.metadata??{}},true);
    }
  }
  if (!row.ocrCandidate && !row.documentalResult) {
    try {
      await api.post(`/documentos/tmp/${record.tempId}/procesar-ocr`, { tipoEsperado: context.tipoDocumental,
        ...(['OC','OS'].includes(context.tipoDocumental) && context.canalIngreso ? { canalIngreso: context.canalIngreso } : {}) },
        { headers: { 'Idempotency-Key': record.key } });
    } catch { /* El resultado persistido, incluso fallido/parcial, se recupera sin otro intento OCR. */ }
  }
  return (await recuperarTemporalCompras(context))!;
}
export async function validarTemporalCompras(result: ComprasTempResult, input: Record<string, any>, draft = false) {
  const data = { ...input, expedienteId: Number(input.expedienteId),
    ...(result.recepcion ? {recepcion: result.recepcion} : {}),
    ...(input.documentoBaseId == null ? {} : { documentoBaseId: Number(input.documentoBaseId) }),
    tipoDocumental: result.tipoDocumental };
  const path = result.comprasFactura
    ? `${facturasTempPath({ ...result.comprasFactura, tipoDocumental: 'FACTURA' })}/${result.tempId}`
    : `/documentos/tmp/${result.tempId}`;
  const response = unwrap<any>((await api.post(`${path}/promover`,
    draft ? { borradorDocumental: data } : { confirmacionDocumental: data },
    { headers: result.comprasFactura ? {} : { 'Idempotency-Key': result.tempIdentity } })).data);
  if (!draft) {
    const record = sessionStorage.getItem(result.tempContextKey);
    if (record && JSON.parse(record).tempId === result.tempId) sessionStorage.removeItem(result.tempContextKey);
  }
  return response;
}
