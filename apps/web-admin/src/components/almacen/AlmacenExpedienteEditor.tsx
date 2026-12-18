"use client";
import { VincularGuiaModal } from './VincularGuiaModal';

import { cargarDocumentoAlmacenNm, recuperarCargaAlmacenNm, listarCargasAlmacenNm,
  guardarBorradorAlmacenNm, confirmarCargaAlmacenNm, prepararRecuperacionAlmacenNm,
  type ConfirmacionCargaAlmacenNm, type TipoAlmacenNm } from "@/services/almacen-nm";
import { esMembresiaOperativa, resolverGuiaNiDelGrupo } from "../../lib/almacen-guia-ni";

import { getRecuperacionAlmacen, confirmarRecuperacionAlmacen, type PendienteAlmacen, type ContextoRecuperacionAlmacen } from '@/services/almacen-recuperacion';
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, FilePlus2, FileText, History, Pencil, Save, Trash2, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { AlmacenGrupoFacturaOperativoPanel } from "@/components/almacen/AlmacenGrupoFacturaOperativoPanel";
import { VersionesDocumentoModal } from "@/components/compras/CompraExpedienteEditor";
import { OcrProcessingDialog, type OcrProcessingStep } from "@/components/ocr/OcrProcessingDialog";
import { OcrValidationModal, type OcrValidationFormState } from "@/components/ocr/OcrValidationModal";
import {
  DOCUMENTO_ALMACEN_ADJUNTO_OPTIONS,
  getDocumentoSummary,
  getDocumentoVisualState,
  type DocumentoCargaOption,
} from "@/constants/documentos";
import { useExpediente } from "@/hooks/useExpedientes";
import { api } from "@/services/api";
import {
  prevalidarDocumentoGuiado,
} from "@/services/carga-guiada";
import {
  crearCargaSeguraIdempotencyKey,
  subirDocumentoCargaSegura,
} from "@/services/carga-segura";
import { agregarArchivoComoVersion, actualizarDocumentoManual, getDocumentoArchivos, subirArchivoVersion, getVersionCandidateOperations, recuperarArchivoVersion } from "@/services/documentos";
import { getDocumentoArchivoPreviewUrl } from "@/services/documentos-preview";
import { getDocumentosCandidatosGrupoFacturaV2, asociarDocumentoGrupoFacturaV2, getWorkspaceDocumentalV2 } from "@/services/documental-v2-workspace";
import { getOcrResultado, getOcrResultados } from "@/services/ocr-resultados";
import {
  entityVista,
  getAdjuntosGrupo,
  getGrupoDocumentoPrincipalDocumentoId,
  getGrupoFacturaDocumentoId,
  getGrupoFacturaLabel,
  getGrupoNmFase,
  getGrupoFacturaPersistidoId,
  getGruposFactura,
} from "@/components/documental-v2/workspace-v2-utils";
import {
  confirmarOcrConExpediente,
  editarOcrResultado,
  procesarArchivoOcr,
  rechazarOcrResultado,
  type ProcesarOcrResultado,
} from "@/services/ocr-procesamiento";
import type { CargaGuiadaPayloadPreview } from "@/types/carga-guiada";

type DocumentoVinculado = Record<string, any>;

type AlmacenVersionesModalState = Parameters<typeof VersionesDocumentoModal>[0]["state"];

type AccionAlmacen = DocumentoCargaOption & {
  grupo: "adjunto";
};

type UploadYProcesarArgs = {
  accion: AccionAlmacen;
  file: File;
};

type UploadVersionYProcesarArgs = UploadYProcesarArgs & {
  documentoId: string;
};

type OcrRecoveryIdentity = {
  archivoId: string;
  documentoId: string | null;
  accion: AccionAlmacen;
  filename: string;
};

type OcrRecoveryRow = Record<string, unknown> & {
  id?: number | string | null;
  ocrResultadoId?: number | string | null;
  ocr_resultado_id?: number | string | null;
  archivoId?: number | string | null;
  archivo_id?: number | string | null;
  documentoId?: number | string | null;
  documento_id?: number | string | null;
  grupoFacturaId?: number | null;
  grupo_factura_id?: number | string | null;
  estado?: string | null;
};

const OCR_RECOVERY_MAX_ATTEMPTS = 5;
const OCR_RECOVERY_INTERVAL_MS = 1000;

type AlmacenEditForm = {
  serie: string;
  numero: string;
  fechaEmision: string;
  rucProveedor: string;
  montoTotal: string;
  moneda: string;
  observacion: string;
};
const ALMACEN_TIPOS_DOCUMENTALES_PERMITIDOS = ["FACTURA", "GUIA", "NOTA_INGRESO"] as const;

function positiveInteger(value: unknown) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function normalizeCompare(value: unknown) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function getMetadataRecordFromResultado(resultado: Record<string, unknown> | null | undefined) {
  const metadata = resultado?.metadata;
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    return metadata as Record<string, unknown>;
  }
  return {};
}

function getClienteDetectadoEnOcr(resultado: Record<string, unknown> | null | undefined) {
  const metadata = getMetadataRecordFromResultado(resultado);
  return {
    abreviatura: text(
      resultado?.clienteAbreviatura ??
        resultado?.cliente_abreviatura ??
        metadata.clienteAbreviatura ??
        metadata.cliente_abreviatura,
      "",
    ),
    ruc: text(
      resultado?.clienteRuc ??
        resultado?.cliente_ruc ??
        metadata.clienteRuc ??
        metadata.cliente_ruc,
      "",
    ),
  };
}

function getMensajeMismatchCliente(
  resultado: Record<string, unknown> | null | undefined,
  empresaExpediente: string,
  rucCompradorExpediente: string,
) {
  const detectado = getClienteDetectadoEnOcr(resultado);
  const empresaDetectada = normalizeCompare(detectado.abreviatura);
  const empresaEsperada = normalizeCompare(empresaExpediente);
  const rucDetectado = normalizeCompare(detectado.ruc);
  const rucEsperado = normalizeCompare(rucCompradorExpediente);

  if (empresaDetectada && empresaEsperada && empresaDetectada !== empresaEsperada) {
    return `El OCR detectó cliente ${detectado.abreviatura}, pero el expediente seleccionado es ${empresaExpediente}. No confirmes este documento en este expediente.`;
  }

  if (rucDetectado && rucEsperado && rucDetectado !== rucEsperado) {
    return `El OCR detectó RUC comprador ${detectado.ruc}, pero el expediente seleccionado usa ${rucCompradorExpediente}. No confirmes este documento en este expediente.`;
  }

  return null;
}


function text(value: unknown, fallback = "") {
  if (value === null || value === undefined) return fallback;
  const normalized = String(value).trim();
  return normalized || fallback;
}

function unwrapDocumentos(payload: unknown): DocumentoVinculado[] {
  if (Array.isArray(payload)) return payload as DocumentoVinculado[];
  if (payload && typeof payload === "object") {
    const obj = payload as any;
    if (Array.isArray(obj.data)) return obj.data;
    if (Array.isArray(obj.data?.data)) return obj.data.data;
    if (Array.isArray(obj.documentos)) return obj.documentos;
  }
  return [];
}

function getRelacion(doc: DocumentoVinculado) {
  return text(doc.tipo_relacion ?? doc.tipoRelacion ?? doc.relacion, "");
}

function getCreatedTime(doc: DocumentoVinculado) {
  const raw = String(doc.creado_en ?? doc.creadoEn ?? doc.createdAt ?? doc.actualizado_en ?? "");
  const time = raw ? new Date(raw.replace(" ", "T")).getTime() : 0;
  return Number.isFinite(time) ? time : 0;
}

function ordenarDocumentosPorFecha(documentos: DocumentoVinculado[] = []) {
  return [...documentos].sort((a, b) => getCreatedTime(b) - getCreatedTime(a));
}

function getDocumentosPorRelacion(documentos: DocumentoVinculado[]) {
  const map = new Map<string, DocumentoVinculado[]>();

  for (const doc of documentos) {
    const relacion = getRelacion(doc);
    if (!relacion) continue;
    const current = map.get(relacion) ?? [];
    current.push(doc);
    map.set(relacion, current);
  }

  for (const [relacion, docs] of map.entries()) {
    map.set(relacion, ordenarDocumentosPorFecha(docs));
  }

  return map;
}

function isArchivoVersionOperativa(
  archivo: Record<string, unknown> | null | undefined,
  tipoDocumental?: string,
) {
  const estado = normalizeCompare(archivo?.estado);
  // Confirmed invoice/Guide originals may retain the upload state "subido".
  // Unpromoted version uploads are not operative representations.
  return estado === "ACTIVO" || (["FACTURA", "GUIA_REMISION", "GUIA"].includes(tipoDocumental ?? "") && estado === "SUBIDO" &&
    normalizeCompare(archivo?.tipo_version) === "ORIGINAL" &&
    normalizeCompare(archivo?.origen_archivo) !== "UPLOAD_VERSION_CANDIDATA");
}

function getArchivoId(source: Record<string, unknown> | null | undefined) {
  const value = source?.archivoId ?? source?.archivo_id ?? source?.id;
  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

function getMetadataLogicaVigenteParaVersion(
  doc: DocumentoVinculado,
  option: DocumentoCargaOption | null | undefined,
  contexto: { codigoExpediente: string; rucComprador: string },
): Partial<OcrValidationFormState> {
  const metadata =
    doc?.metadata && typeof doc.metadata === "object" && !Array.isArray(doc.metadata)
      ? (doc.metadata as Record<string, unknown>)
      : {};

  const value = (...keys: string[]) => {
    for (const source of [doc as Record<string, unknown>, metadata]) {
      for (const key of keys) {
        const candidate = source?.[key];
        if (candidate !== null && candidate !== undefined && String(candidate).trim() !== "") {
          return String(candidate).trim();
        }
      }
    }
    return "";
  };

  const rucEmisor = value(
    "rucEmisor", "ruc_emisor", "rucProveedor", "ruc_proveedor", "proveedorRuc", "ruc",
  );
  const razonSocial = value(
    "razonSocial", "razon_social", "razonSocialEmisor", "razon_social_emisor",
    "proveedor", "proveedorNombre",
  );

  return {
    tipoDocumental: normalizeTipoDocumentalParaBackend(
      value("tipoDocumental", "tipo_documental") || option?.tipoEsperado || "FACTURA",
    ),
    numero: value("numero"),
    serie: value("serie"),
    fechaEmision: value("fechaEmision", "fecha_emision", "fecha"),
    proveedor: razonSocial,
    rucProveedor: rucEmisor,
    rucComprador: value("rucComprador", "ruc_comprador") || contexto.rucComprador,
    rucEmisor,
    razonSocial,
    montoTotal: value("montoTotal", "monto_total", "total"),
    moneda: value("moneda"),
    cotizacion: value("cotizacion"),
    codigoExpediente:
      value("codigoExpediente", "codigo_expediente") || contexto.codigoExpediente,
    documentoRelacionado: value(
      "documentoRelacionado", "documento_relacionado", "ordenCompra", "orden_compra",
    ),
    observacion: value("observacion"),
  };
}

function getOcrResultadoId(source: Record<string, unknown> | null | undefined) {
  const value =
    source?.ocrResultadoId ??
    source?.ocr_resultado_id ??
    source?.ocrId ??
    source?.id;

  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

function getRecordValue(source: Record<string, unknown> | null | undefined, path: string[]) {
  let current: unknown = source;

  for (const key of path) {
    if (!current || typeof current !== "object") return null;
    current = (current as Record<string, unknown>)[key];
  }

  return current ?? null;
}

function getUploadDocumentoId(source: Record<string, unknown> | null | undefined) {
  const value =
    source?.documentoId ??
    source?.documento_id ??
    getRecordValue(source, ["data", "documentoId"]) ??
    getRecordValue(source, ["data", "documento_id"]);

  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

function getRecoveryArchivoId(source: Record<string, unknown> | null | undefined) {
  const value = source?.archivoId ?? source?.archivo_id;
  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

function getRecoveryDocumentoId(source: Record<string, unknown> | null | undefined) {
  const value = source?.documentoId ?? source?.documento_id;
  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

function getRecoveryGrupoFacturaId(source: Record<string, unknown> | null | undefined) {
  return positiveInteger(source?.grupoFacturaId ?? source?.grupo_factura_id);
}

function getRecoveryAccion(
  source: Record<string, unknown> | null | undefined,
): AccionAlmacen | null {
  const relacion = text(
    source?.tipoRelacionSugerida ??
      getRecordValue(source, ["contextoCarga", "tipoRelacionSugerida"]) ??
      getRecordValue(source, ["metadata", "contextoCarga", "tipoRelacionSugerida"]),
    "",
  );

  if (relacion) {
    const byRelacion = DOCUMENTO_ALMACEN_ADJUNTO_OPTIONS.find(
      (item) => item.tipoRelacionSugerida === relacion,
    );
    if (byRelacion) {
      return { ...byRelacion, grupo: "adjunto" };
    }
  }

  const tipo = normalizeTipoDocumentalParaBackend(
    text(source?.tipoPropuesto ?? source?.tipo_propuesto, ""),
  );
  const byTipo = DOCUMENTO_ALMACEN_ADJUNTO_OPTIONS.find(
    (item) => normalizeTipoDocumentalParaBackend(item.tipoEsperado) === tipo,
  );

  return byTipo ? { ...byTipo, grupo: "adjunto" } : null;
}

function isRecoverableOcrTimeout(error: unknown) {
  const candidate = error as {
    code?: unknown;
    message?: unknown;
    response?: { status?: unknown };
  };
  const code = String(candidate?.code ?? "").trim().toUpperCase();
  const status = Number(candidate?.response?.status ?? 0);
  const message = String(candidate?.message ?? "").toLowerCase();

  return (
    code === "ECONNABORTED" ||
    code === "ETIMEDOUT" ||
    status === 504 ||
    message.includes("timeout") ||
    message.includes("timed out")
  );
}

function getTipoRelacionResultado(resultado: Record<string, unknown> | null, accion: AccionAlmacen | null) {
  return text(
    accion?.tipoRelacionSugerida ??
      resultado?.tipoRelacionSugerida ??
      getRecordValue(resultado, ["contextoCarga", "tipoRelacionSugerida"]) ??
      getRecordValue(resultado, ["metadata", "contextoCarga", "tipoRelacionSugerida"]),
    "adjunto_guia",
  );
}

function normalizeTipoDocumentalParaBackend(tipoDocumental: string) {
  const tipo = String(tipoDocumental || "").trim().toUpperCase();
  if (tipo === "GUIA" || tipo === "GUÍA") return "GUIA_REMISION";
  if (tipo === "NI" || tipo === "NOTA INGRESO") return "NOTA_INGRESO";
  return tipo;
}

function getTipoRelacionPorTipoDocumental(tipoDocumental: string, fallback: string) {
  const tipo = normalizeTipoDocumentalParaBackend(tipoDocumental);
  if (tipo === "FACTURA") return "adjunto_factura";
  if (tipo === "GUIA_REMISION") return "adjunto_guia";
  if (tipo === "NOTA_INGRESO") return "adjunto_nota_ingreso";
  return fallback || "adjunto_guia";
}

function getDocumentoId(doc: DocumentoVinculado) {
  return text(doc.documento_id ?? doc.documentoId ?? doc.id, "");
}

function getTipoDocumentalDoc(doc: DocumentoVinculado) {
  return normalizeTipoDocumentalParaBackend(text(doc.tipo_documental ?? doc.tipoDocumental, ""));
}

function getDocOcrMetadata(doc: DocumentoVinculado) {
  const metadata = doc.metadata;
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return {};
  const root = metadata as Record<string, any>;
  const ocr = root.ocr && typeof root.ocr === "object" ? root.ocr : {};
  const ocrMetadata = ocr.metadata && typeof ocr.metadata === "object" ? ocr.metadata : {};
  return { ...root, ...ocrMetadata } as Record<string, any>;
}

function getAlmacenEditForm(doc: DocumentoVinculado): AlmacenEditForm {
  const metadata = getDocOcrMetadata(doc);
  return {
    serie: text(metadata.serie ?? doc.serie, ""),
    numero: text(metadata.numero ?? doc.numero, ""),
    fechaEmision: text(metadata.fechaEmision ?? doc.fecha_emision, ""),
    rucProveedor: text(metadata.rucProveedor ?? metadata.rucEmisor ?? metadata.ruc ?? metadata.proveedorRuc ?? doc.ruc_emisor, ""),
    montoTotal: text(metadata.montoTotal ?? doc.monto_total, ""),
    moneda: text(metadata.moneda ?? doc.moneda, ""),
    observacion: "",
  };
}

function getAlmacenResumen(doc: DocumentoVinculado) {
  const metadata = getDocOcrMetadata(doc);
  const tipo = getTipoDocumentalDoc(doc);
  const tipoLabel =
    tipo === "NOTA_INGRESO" ? "Nota ingreso" : tipo === "GUIA_REMISION" ? "Guía" : tipo === "FACTURA" ? "Factura" : tipo || "Documento";
  const numero = text([metadata.serie ?? doc.serie, metadata.numero ?? doc.numero].filter(Boolean).join("-"), "Sin número");

  return {
    id: getDocumentoId(doc),
    archivoId: getArchivoId(doc as Record<string, unknown>),
    tipo,
    label: tipoLabel,
    numero,
    fecha: text(metadata.fechaEmision ?? doc.fecha_emision, "Sin fecha"),
    proveedor: text(metadata.proveedor ?? metadata.razonSocial ?? metadata.razonSocialEmisor ?? doc.razon_social_emisor, ""),
    monto: text(metadata.montoTotal ?? doc.monto_total, ""),
    moneda: text(metadata.moneda ?? doc.moneda, ""),
    archivo: text(doc.nombre_archivo ?? doc.nombreArchivo, ""),
  };
}

function resolverContextoVisualGuiaNi(
  guiaDocumentoId: number | null | undefined,
  guias: readonly DocumentoVinculado[],
) {
  const id = positiveInteger(guiaDocumentoId);
  if (id === null) return undefined;

  const coincidencias = guias.filter(doc =>
    getDocumentoId(doc) === String(id) &&
    getTipoDocumentalDoc(doc) === 'GUIA_REMISION' &&
    String(doc.estado ?? '').toLowerCase() === 'confirmado'
  );

  const guia = coincidencias.length === 1 ? coincidencias[0] : null;
  if (!guia) return { guiaDocumentoId: id, identidadDisponible: false };

  const resumen = getAlmacenResumen(guia);
  const datos = getAlmacenEditForm(guia);

  return {
    guiaDocumentoId: id,
    identidadDisponible: true,
    numero: resumen.numero,
    proveedor: resumen.proveedor,
    ruc: datos.rucProveedor,
  };
}

function normalizeAmount(value: string) {
  const normalized = value.replace(/,/g, "").trim();
  return normalized || undefined;
}

function emptyToUndefined(value: string | null | undefined) {
  const normalized = String(value ?? "").trim();
  return normalized || undefined;
}

function buildMetadataDesdeFormulario(
  form: OcrValidationFormState,
  context: {
    codigoExpediente?: string;
    rucComprador?: string;
    clienteAbreviatura?: string;
    expedienteId?: string | number;
    tipoRelacion?: string;
  },
) {
  const tipo = normalizeTipoDocumentalParaBackend(String(form.tipoDocumental || ""));
  const codigoExpediente = emptyToUndefined(form.codigoExpediente) ?? emptyToUndefined(context.codigoExpediente);
  const rucComprador =
    emptyToUndefined(form.rucComprador) ??
    emptyToUndefined(context.rucComprador);
  const rucEmisorCapturado =
    tipo === "NOTA_INGRESO" ? undefined : emptyToUndefined(form.rucEmisor);
  const rucProveedorCapturado =
    tipo === "NOTA_INGRESO" ? undefined : emptyToUndefined(form.rucProveedor);
  const rucEmisor =
    tipo === "GUIA_REMISION"
      ? rucEmisorCapturado ?? rucProveedorCapturado
      : rucEmisorCapturado;
  const rucProveedor =
    tipo === "GUIA_REMISION"
      ? rucEmisor
      : rucProveedorCapturado ?? rucEmisor;
  const razonSocial = tipo === "NOTA_INGRESO" ? undefined : emptyToUndefined(form.razonSocial);
  const proveedor = tipo === "NOTA_INGRESO" ? undefined : emptyToUndefined(form.proveedor) ?? razonSocial;

  return {
    tipoDocumental: tipo,
    clienteAbreviatura: emptyToUndefined(context.clienteAbreviatura),
    numero: emptyToUndefined(form.numero),
    serie: emptyToUndefined(form.serie),
    fechaEmision: emptyToUndefined(form.fechaEmision),
    proveedor,
    razonSocial,
    ruc: tipo === "FACTURA" || tipo === "GUIA_REMISION" ? rucEmisor ?? rucProveedor : undefined,
    rucEmisor,
    rucProveedor,
    rucComprador,
    montoTotal: normalizeAmount(form.montoTotal),
    moneda: emptyToUndefined(form.moneda),
    cotizacion: emptyToUndefined(form.cotizacion),
    codigoExpediente,
    claveDocumental: tipo === "NOTA_INGRESO" ? undefined : emptyToUndefined(form.claveDocumental),
    documentoRelacionado: tipo === "NOTA_INGRESO" ? undefined : emptyToUndefined(form.documentoRelacionado),
    contextoValidacion: {
      origen: "ALMACEN_EDITAR_MODAL",
      expedienteId: context.expedienteId,
      codigoExpediente,
      tipoRelacionSugerida: context.tipoRelacion,
      confirmadoDesde: "almacen_editar",
    },
  };
}

function buildResultadoConContexto(
  resultado: ProcesarOcrResultado,
  accion: AccionAlmacen,
  extra: {
    archivoId: string;
    filename: string;
    uploadResponse: Record<string, unknown>;
  },
) {
  const metadataOriginal = resultado.metadata;
  const metadata =
    metadataOriginal && typeof metadataOriginal === "object" && !Array.isArray(metadataOriginal)
      ? metadataOriginal
      : {};

  return {
    ...resultado,
    archivoId: resultado.archivoId ?? extra.archivoId,
    nombreArchivo: extra.filename,
    tipoDocumental: resultado.tipoDocumental ?? normalizeTipoDocumentalParaBackend(accion.tipoEsperado),
    tipoRelacionSugerida: accion.tipoRelacionSugerida,
    contextoCarga: {
      origen: "ALMACEN_EDITAR_UPLOAD",
      grupo: "adjunto",
      accion: accion.label,
      archivoId: extra.archivoId,
      filename: extra.filename,
      tipoEsperado: accion.tipoEsperado,
      tipoRelacionSugerida: accion.tipoRelacionSugerida,
      confiabilidad: accion.confiabilidad,
      upload: extra.uploadResponse,
    },
    metadata: {
      ...metadata,
      contextoCarga: {
        origen: "ALMACEN_EDITAR_UPLOAD",
        grupo: "adjunto",
        accion: accion.label,
        archivoId: extra.archivoId,
        filename: extra.filename,
        tipoEsperado: accion.tipoEsperado,
        tipoRelacionSugerida: accion.tipoRelacionSugerida,
        confiabilidad: accion.confiabilidad,
        upload: extra.uploadResponse,
      },
    },
  };
}

function getRucComprador(expediente: any, empresa: string) {
  const rucs: Record<string, string> = {
    BBTEC: "20299922821",
    BBTI: "20565747356",
    CIMA: "20613521004",
    TARMA: "20614307197",
    HUANCA: "20612122416",
    KIMBIRI: "20609856140",
  };

  return text(
    expediente?.rucComprador ??
      expediente?.ruc_comprador ??
      expediente?.clienteDestinoRuc ??
      expediente?.cliente_destino_ruc ??
      expediente?.ruc ??
      rucs[empresa],
    "",
  );
}

function DocumentoResumen({
  doc,
  option,
  onVer,
  onEditar,
  onAgregarVersion,
  onVersiones,
  onQuitar,
  puedeModificar = false,
  soloAcciones = false,
  loadingArchivoId,
}: {
  doc?: DocumentoVinculado | null;
  option?: DocumentoCargaOption;
  onVer?: (doc: DocumentoVinculado) => void;
  onEditar?: (doc: DocumentoVinculado) => void;
  onAgregarVersion?: (doc: DocumentoVinculado) => void;
  onVersiones?: (doc: DocumentoVinculado) => void;
  onQuitar?: (doc: DocumentoVinculado) => void;
  puedeModificar?: boolean;
  soloAcciones?: boolean;
  loadingArchivoId?: string | null;
}) {
  const documentoId = doc ? getDocumentoId(doc) : "";
  const tipoDocumentalActual = doc ? getTipoDocumentalDoc(doc) : "";
  const versionableEnAlmacen = Boolean(
    documentoId &&
      ["FACTURA", "GUIA_REMISION", "GUIA"].includes(tipoDocumentalActual),
  );

  const candidateQueryClient = useQueryClient();
  const candidateQuery = useQuery({
    queryKey:["version-candidate-operations",String(documentoId)],
    queryFn:()=>getVersionCandidateOperations(documentoId),
    enabled:Boolean(puedeModificar && versionableEnAlmacen),
    retry:false,
  });
  const [candidateNotice,setCandidateNotice] = useState("");
  const [recoveredCandidate,setRecoveredCandidate] = useState<{documentId:string;fileId:string}|null>(null);
  const recoveryMutation = useMutation({
    mutationFn:(operationId:string)=>recuperarArchivoVersion(documentoId,operationId),
    onSuccess:async(result)=>{
      if (result.candidataConfirmada) {setRecoveredCandidate(null);setCandidateNotice("Esta candidata ya fue confirmada; consulta su historial.");}
      else if(result.archivoId){setRecoveredCandidate({documentId:String(documentoId),fileId:String(result.archivoId)});setCandidateNotice("Candidata recuperada sin nueva carga. Confirma la versión sólo si corresponde.");}
      await candidateQuery.refetch();
    },
    onError:(error:Error)=>setCandidateNotice(`No se recuperó la candidata. ${error.message}. No repitas cargas; conserva la operación.`),
  });
  const recoveredConfirmMutation = useMutation({
    mutationFn:async()=>{
      if(!recoveredCandidate || recoveredCandidate.documentId!==String(documentoId))throw new Error("El contexto cambió.");
      const versions=await getDocumentoArchivos(documentoId);
      const file=(versions.data??versions.archivos??[]).find(f=>String(f.id)===recoveredCandidate.fileId);
      if(file?.versionado?.accion==="AGREGADO_COMO_VERSION")return;
      await agregarArchivoComoVersion(documentoId,recoveredCandidate.fileId,{tipoVersion:"escaneado",observacion:"Confirmación explícita de candidata recuperada",marcarComoActual:true});
    },
    onSuccess:async()=>{setRecoveredCandidate(null);setCandidateNotice("Versión confirmada.");await Promise.all([candidateQuery.refetch(),versionesQuery.refetch(),
      candidateQueryClient.invalidateQueries({queryKey:["expediente-documentos"]}),
      candidateQueryClient.invalidateQueries({queryKey:["almacen-editor-workspace-v2"]})]);},
    onError:(error:Error)=>{setRecoveredCandidate(null);setCandidateNotice(`Resultado de confirmación pendiente de conciliación: ${error.message}. Consulta el historial antes de repetir.`);},
  });

  const versionesQuery = useQuery({
    queryKey: ["almacen-documento-versiones-contador", String(documentoId)],
    queryFn: () => getDocumentoArchivos(documentoId),
    enabled: versionableEnAlmacen,
  });

  const archivosVersiones =
    versionesQuery.data?.data ?? versionesQuery.data?.archivos ?? [];
  const cantidadVersionesOperativas = archivosVersiones.filter((archivo) =>
    isArchivoVersionOperativa(archivo as Record<string, unknown>, tipoDocumentalActual),
  ).length;

  if (!doc) {
    const visual = getDocumentoVisualState(null);
    return (
      <div className={`mt-3 rounded-lg border border-dashed px-3 py-2 text-xs ${visual.className}`}>
        <div className="font-medium text-muted-foreground">Pendiente de carga</div>
      </div>
    );
  }

  const visual = getDocumentoVisualState(doc);
  const summary = getDocumentoSummary(doc, option);
  const archivoId = getArchivoId(doc as Record<string, unknown>);
  const abriendo = Boolean(archivoId && loadingArchivoId === archivoId);

  const acciones = (
    <div className="mt-2 flex flex-wrap items-center justify-end gap-1 border-t pt-2">
        {puedeModificar && (candidateQuery.data??[]).map(operation=>(
          <Button key={operation.operationId} type="button" variant="outline" size="sm"
            disabled={recoveryMutation.isPending || recoveredConfirmMutation.isPending}
            onClick={()=>recoveryMutation.mutate(operation.operationId)}>
            Recuperar carga candidata: {operation.nombre}
          </Button>
        ))}
        {recoveredCandidate?.documentId===String(documentoId) && <Button type="button" size="sm"
          disabled={recoveredConfirmMutation.isPending || recoveryMutation.isPending}
          onClick={()=>recoveredConfirmMutation.mutate()}>Confirmar versión recuperada</Button>}
        {candidateNotice && <p role="status" className="w-full text-xs text-muted-foreground">{candidateNotice}</p>}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          title="Ver documento"
          aria-label="Ver documento"
          onClick={() => onVer?.(doc)}
          disabled={abriendo || !onVer}
        >
          <Eye className="h-3.5 w-3.5" />
        </Button>

        {puedeModificar &&
        !["FACTURA", "GUIA_REMISION", "GUIA", "NOTA_INGRESO"].includes(
          getTipoDocumentalDoc(doc),
        ) ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title="Editar datos"
            aria-label="Editar datos"
            onClick={() => onEditar?.(doc)}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        ) : null}

        {documentoId &&
        ["FACTURA", "GUIA_REMISION", "GUIA"].includes(tipoDocumentalActual) ? (
          <>
            {onAgregarVersion ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2"
              title="Agregar versión"
              aria-label="Agregar versión"
              disabled={!onAgregarVersion}
              onClick={() => onAgregarVersion?.(doc)}
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Agregar versión
            </Button>
            ) : null}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2"
            title={`Versiones (${cantidadVersionesOperativas})`}
            aria-label={`Versiones (${cantidadVersionesOperativas})`}
            disabled={!onVersiones}
            onClick={() => onVersiones?.(doc)}
          >
            <History className="h-3.5 w-3.5" />
            Versiones ({cantidadVersionesOperativas})
          </Button>
          </>
        ) : null}

        {puedeModificar &&
        !["FACTURA", "GUIA_REMISION", "GUIA", "NOTA_INGRESO"].includes(
          getTipoDocumentalDoc(doc),
        ) ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive hover:text-destructive"
            title="Quitar del expediente"
            aria-label="Quitar del expediente"
            onClick={() => onQuitar?.(doc)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        ) : null}
      </div>
  );

  if (soloAcciones) return acciones;

  return (
    <div className={`mt-1 rounded-lg border px-3 py-2 text-xs ${visual.className}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-semibold text-foreground">{summary.title}</div>
          <div className="mt-1 truncate text-muted-foreground">{summary.providerLine}</div>
          {summary.details ? <div className="mt-1 text-muted-foreground">{summary.details}</div> : null}
        </div>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] ${visual.badgeClassName}`}>
          {visual.label}
        </span>
      </div>

      {acciones}
    </div>
  );
}

function DocumentosExistentes({
  documentos,
  option,
  onVer,
  onEditar,
  onAgregarVersion,
  onVersiones,
  onQuitar,
  puedeModificar = false,
  loadingArchivoId,
}: {
  documentos?: DocumentoVinculado[];
  option: DocumentoCargaOption;
  onVer?: (doc: DocumentoVinculado) => void;
  onEditar?: (doc: DocumentoVinculado) => void;
  onAgregarVersion?: (doc: DocumentoVinculado) => void;
  onVersiones?: (doc: DocumentoVinculado) => void;
  onQuitar?: (doc: DocumentoVinculado) => void;
  puedeModificar?: boolean;
  loadingArchivoId?: string | null;
}) {
  const ordenados = ordenarDocumentosPorFecha(documentos ?? []);

  if (!ordenados.length) return <DocumentoResumen option={option} />;

  return (
    <div className="mt-3 space-y-3">
      {ordenados.map((doc, index) => (
        <DocumentoResumen
          key={String(doc.documento_id ?? doc.documentoId ?? index)}
          doc={doc}
          option={option}
          onVer={onVer}
          onEditar={onEditar}
              onAgregarVersion={onAgregarVersion}
          onVersiones={onVersiones}
          onQuitar={onQuitar}
          puedeModificar={puedeModificar}
          loadingArchivoId={loadingArchivoId}
        />
      ))}
    </div>
  );
}


function msiiEditorRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function msiiEditorText(value: unknown) {
  if (value === null || value === undefined) return "";
  const normalized = String(value).trim();
  return normalized && normalized !== "null" && normalized !== "undefined" ? normalized : "";
}

function msiiEditorTipo(value: unknown) {
  return msiiEditorText(value)
    .replace(/^PRINCIPAL_/i, "")
    .replace(/^ADJUNTO_/i, "")
    .replaceAll("_", " ")
    .toUpperCase();
}

function msiiEditorDocumentoLabel(record: Record<string, unknown> | null, fallback: string) {
  if (!record) return fallback;

  const tipo = msiiEditorTipo(
    record.tipoDocumental ??
      record.tipo_documental ??
      record.tipoDocumento ??
      record.tipo_documento ??
      record.tipoRelacion ??
      record.tipo_relacion,
  );
  const serie = msiiEditorText(record.serie ?? record.serieDocumento ?? record.serie_documento);
  const numero = msiiEditorText(record.numero ?? record.numeroDocumento ?? record.numero_documento);

  if (!tipo && !serie && !numero) return fallback;

  const correlativo = [serie, numero].filter(Boolean).join("-");
  return [tipo || fallback, correlativo].filter(Boolean).join(" ");
}



function msiiEditorRecordId(value: unknown) {
  const record = msiiEditorRecord(value);
  if (!record) return "";

  return (
    msiiEditorText(record.id) ||
    msiiEditorText(record.documentoId) ||
    msiiEditorText(record.documento_id) ||
    msiiEditorText(record.documentoPrincipalId) ||
    msiiEditorText(record.documento_principal_id)
  );
}

function msiiEditorFindRecordById(source: unknown, targetId: unknown): Record<string, unknown> | null {
  const expected = msiiEditorText(targetId);
  if (!expected) return null;

  if (Array.isArray(source)) {
    for (const item of source) {
      const found = msiiEditorFindRecordById(item, expected);
      if (found) return found;
    }
    return null;
  }

  const record = msiiEditorRecord(source);
  if (!record) return null;

  if (msiiEditorRecordId(record) === expected) return record;

  for (const value of Object.values(record)) {
    if (!value || typeof value !== "object") continue;
    const found = msiiEditorFindRecordById(value, expected);
    if (found) return found;
  }

  return null;
}

function msiiEditorPrincipalGrupoLabel(source: unknown, documentoBaseId: unknown) {
  const documentoId = msiiEditorText(documentoBaseId);
  const principal = msiiEditorFindRecordById(source, documentoId);

  if (!documentoId) return "OC/OS asociado";
  if (!principal) return "OC/OS asociado";

  return msiiEditorDocumentoLabel(principal, "OC/OS asociado");
}

function msiiEditorFacturaGrupoLabel(source: unknown, facturaDocumentoId: unknown, fallback: string) {
  const facturaId = msiiEditorText(facturaDocumentoId);
  const factura = msiiEditorFindRecordById(source, facturaId);

  if (!facturaId) return fallback;
  if (!factura) return fallback;

  return msiiEditorDocumentoLabel(factura, fallback);
}

function msiiEditorProveedorGrupo(
  source: unknown,
  facturaDocumentoId: unknown,
  documentoBaseId: unknown,
) {
  const candidatos = [
    msiiEditorText(facturaDocumentoId),
    msiiEditorText(documentoBaseId),
  ].filter(Boolean);

  for (const documentoId of candidatos) {
    const doc = msiiEditorFindRecordById(source, documentoId);
    if (!doc) continue;

    const metadata = msiiEditorRecord(doc.metadata);

    const proveedor = msiiEditorText(
      metadata?.proveedor ??
        metadata?.razonSocial ??
        metadata?.razonSocialEmisor ??
        doc.razon_social_emisor ??
        doc.proveedorNombre,
    );

    const ruc = msiiEditorText(
      metadata?.rucProveedor ??
        metadata?.rucEmisor ??
        metadata?.ruc ??
        metadata?.proveedorRuc ??
        doc.ruc_emisor ??
        doc.proveedorRuc,
    );

    if (proveedor && ruc) {
      return { documentoId, proveedor, ruc };
    }
  }

  return null;
}

export function AlmacenExpedienteEditor({ id }: { id: string | number }) {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const { data: expediente, isLoading, error } = useExpediente(id);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ocrRecoveryRef = useRef<OcrRecoveryIdentity | null>(null);
  const recoveryGenerationRef = useRef(0);
  const router = useRouter();
  const autoRecuperadaRef = useRef<string | null>(null);
  const guiaDestinoRef = useRef<number | null>(null);
  const nmAbiertoRef = useRef<{
    operacionId: number; expedienteId: number; documentoBaseId: number; grupoVistaId: number;
    revision: number; confirmacionId: string; ocrResultadoId: number | null;
    guiaDocumentoId: number | null;
    sello: ConfirmacionCargaAlmacenNm | null;
  } | null>(null);
  const [modalGuiaAbierto, setModalGuiaAbierto] = useState(false);
  const [consultaGuiaId, setConsultaGuiaId] = useState<number|null>(null);

  const [modalAbierto, setModalAbierto] = useState(false);
  const [resultadoModal, setResultadoModal] = useState<ProcesarOcrResultado | null>(null);
  const [accionActual, setAccionActual] = useState<AccionAlmacen | null>(null);
  const [versionDocumentoDestinoId, setVersionDocumentoDestinoId] = useState<string | null>(null);
  const [versionDocumentoDestinoDoc, setVersionDocumentoDestinoDoc] =
    useState<DocumentoVinculado | null>(null);
  const [mensajeValidacion, setMensajeValidacion] = useState<string | null>(null);
  const [processingStep, setProcessingStep] = useState<OcrProcessingStep>("idle");
  const [processingFileName, setProcessingFileName] = useState<string | null>(null);
  const [processingError, setProcessingError] = useState<string | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [versionesModal, setVersionesModal] =
    useState<AlmacenVersionesModalState>(null);
  const [versionesLoading, setVersionesLoading] = useState(false);
  const [versionesError, setVersionesError] = useState<string | null>(null);
  const [versionesModalDoc, setVersionesModalDoc] =
    useState<DocumentoVinculado | null>(null);
  const [adjuntoModalDoc, setAdjuntoModalDoc] = useState<DocumentoVinculado | null>(null);
  const [adjuntoModalMode, setAdjuntoModalMode] = useState<"ver" | "editar" | null>(null);
  const [adjuntoModalUrl, setAdjuntoModalUrl] = useState<string | null>(null);
  const [adjuntoModalError, setAdjuntoModalError] = useState<string | null>(null);
  const [adjuntoEditForm, setAdjuntoEditForm] = useState<AlmacenEditForm>({
    serie: "",
    numero: "",
    fechaEmision: "",
    rucProveedor: "",
    montoTotal: "",
    moneda: "",
    observacion: "",
  });

  const grupoFacturaId = positiveInteger(searchParams.get("grupoFacturaId"));

  useEffect(() => {
    recoveryGenerationRef.current += 1;
    ocrRecoveryRef.current = null;
    nmAbiertoRef.current = null;
    guiaDestinoRef.current = null;
    setModalAbierto(false);
    setModalGuiaAbierto(false);
  }, [id, grupoFacturaId]);

  useEffect(() => {
    return () => {
      recoveryGenerationRef.current += 1;
      ocrRecoveryRef.current = null;
    };
  }, []);
  const workspaceQuery = useQuery({
    queryKey: ["almacen-editor-workspace-v2", String(id)],
    enabled: Boolean(id),
    queryFn: () => getWorkspaceDocumentalV2(id),
  });

  const gruposFactura = useMemo(
    () => (workspaceQuery.data ? getGruposFactura(workspaceQuery.data) : []),
    [workspaceQuery.data],
  );
  const grupoFacturaSeleccionado = useMemo(
    () =>
      grupoFacturaId === null
        ? null
        : gruposFactura.find(
            (grupo) => positiveInteger(getGrupoFacturaPersistidoId(grupo)) === grupoFacturaId,
          ) ?? null,
    [grupoFacturaId, gruposFactura],
  );
  const documentoBaseId = positiveInteger(
    grupoFacturaSeleccionado
      ? getGrupoDocumentoPrincipalDocumentoId(grupoFacturaSeleccionado)
      : null,
  );
  const facturaDocumentoId = positiveInteger(
    grupoFacturaSeleccionado
      ? getGrupoFacturaDocumentoId(grupoFacturaSeleccionado)
      : null,
  );
  const nmFase = getGrupoNmFase(grupoFacturaSeleccionado);

  const contextoDocumentalListo =
    !workspaceQuery.isLoading &&
    !workspaceQuery.isError &&
    grupoFacturaId !== null &&
    grupoFacturaSeleccionado !== null &&
    documentoBaseId !== null;

  const recepcionSinFactura =
    contextoDocumentalListo &&
    facturaDocumentoId === null &&
    nmFase === "SIN_FACTURA";

  // El contexto SIN_FACTURA opera por recepción, sin inventar Factura ni periodo.
  const contextoV2Listo =
    contextoDocumentalListo &&
    (facturaDocumentoId !== null || nmFase === "SIN_FACTURA" || nmFase === "RESERVADA");
  const contextoV2Mensaje = workspaceQuery.isLoading
    ? "Validando el grupo documental seleccionado..."
    : workspaceQuery.isError
      ? "No se pudo consultar la trazabilidad documental. Regrese a Almacén y vuelva a abrir la operación desde el grupo correspondiente."
      : grupoFacturaId === null
        ? "Falta seleccionar un grupo documental. Regrese a Almacén y vuelva a abrir la recepción correspondiente."
        : !grupoFacturaSeleccionado
          ? "El grupo documental indicado no pertenece al expediente abierto."
          : documentoBaseId === null
            ? "No se pudo resolver la OC/OS asociada a esta recepción."
            : recepcionSinFactura
              ? "Recepción Sin Factura: adjunte o recupere una Guía."
              : nmFase === "RESERVADA"
                ? "Recepción reservada: recupere su carga pendiente."
                : nmFase === "SIN_FACTURA"
                  ? "El estado de la recepción no coincide con su contexto documental."
                  : facturaDocumentoId === null
                    ? "No se pudo resolver la factura asociada a esta recepción."
                    : null;
  function requireContextoV2() {
    if (
      !contextoV2Listo ||
      grupoFacturaId === null ||
      documentoBaseId === null
    ) {
      throw new Error(
        contextoV2Mensaje ??
          "No se pudo determinar de forma segura la factura y la OC/OS asociada.",
      );
    }

    return { grupoFacturaId, documentoBaseId, facturaDocumentoId };
  }

  function ensureRecoveryGeneration(generation: number) {
    if (generation !== recoveryGenerationRef.current) {
      throw new Error("OCR_RECOVERY_CANCELLED");
    }
  }

  async function revalidarContextoV2Actual(generation: number) {
    ensureRecoveryGeneration(generation);
    const currentGrupoFacturaId = positiveInteger(
      new URLSearchParams(window.location.search).get("grupoFacturaId"),
    );
    if (currentGrupoFacturaId === null) {
      throw new Error("El grupo documental ya no está seleccionado.");
    }

    const workspaceActual = await getWorkspaceDocumentalV2(id);
    ensureRecoveryGeneration(generation);
    const gruposActuales = getGruposFactura(workspaceActual);
    const grupoActual =
      gruposActuales.find(
        (grupo) => positiveInteger(getGrupoFacturaPersistidoId(grupo)) === currentGrupoFacturaId,
      ) ?? null;
    const documentoBaseActual = positiveInteger(
      grupoActual ? getGrupoDocumentoPrincipalDocumentoId(grupoActual) : null,
    );
    const facturaDocumentoActual = positiveInteger(
      grupoActual ? getGrupoFacturaDocumentoId(grupoActual) : null,
    );

    if (!grupoActual || documentoBaseActual === null || (facturaDocumentoActual === null && getGrupoNmFase(grupoActual) !== "SIN_FACTURA")) {
      throw new Error(
        "El contexto documental cambió durante la recuperación. Vuelva a abrir la recepción desde el grupo correspondiente.",
      );
    }

    return {
      grupoFacturaId: currentGrupoFacturaId,
      documentoBaseId: documentoBaseActual,
      facturaDocumentoId: facturaDocumentoActual,
    };
  }

  async function resolverOcrResultadoIdConfirmado(
    documentoId: string,
    archivoId: string,
  ) {
    const contextoActual = requireContextoV2();

    const rows = (await getOcrResultados({
      grupoFacturaId: contextoActual.grupoFacturaId,
    })) as unknown as OcrRecoveryRow[];

    const matches = rows.filter((row) => {
      if (getRecoveryGrupoFacturaId(row) !== contextoActual.grupoFacturaId) {
        return false;
      }
      if (getRecoveryArchivoId(row) !== archivoId) {
        return false;
      }
      return getRecoveryDocumentoId(row) === documentoId;
    });

    if (matches.length !== 1) {
      throw new Error(
        `OCR_CONFIRMADO_NO_UNIVOCO: esperado 1 resultado para documento ${documentoId} / archivo ${archivoId}, encontrados ${matches.length}.`,
      );
    }

    const ocrResultadoId = positiveInteger(getOcrResultadoId(matches[0]));
    if (ocrResultadoId === null) {
      throw new Error(
        "OCR_RESULTADO_REQUERIDO: el resultado OCR encontrado no contiene un identificador válido.",
      );
    }

    const detalle = (await getOcrResultado(ocrResultadoId)) as unknown as OcrRecoveryRow;

    if (getRecoveryGrupoFacturaId(detalle) !== contextoActual.grupoFacturaId) {
      throw new Error("OCR_CONFIRMADO_GROUP_MISMATCH: el OCR ya no pertenece al grupo seleccionado.");
    }
    if (getRecoveryArchivoId(detalle) !== archivoId) {
      throw new Error("OCR_CONFIRMADO_ARCHIVO_MISMATCH: el OCR ya no pertenece al archivo seleccionado.");
    }
    if (getRecoveryDocumentoId(detalle) !== documentoId) {
      throw new Error("OCR_CONFIRMADO_DOCUMENTO_MISMATCH: el OCR ya no pertenece al documento seleccionado.");
    }

    return ocrResultadoId;
  }

  async function recuperarOcrPersistido(
    recovery: OcrRecoveryIdentity,
    generation: number,
  ): Promise<ProcesarOcrResultado> {
    for (let attempt = 1; attempt <= OCR_RECOVERY_MAX_ATTEMPTS; attempt += 1) {
      ensureRecoveryGeneration(generation);
      const contextoRecovery = await revalidarContextoV2Actual(generation);
      const rows = (await getOcrResultados({
        estado: "pendiente_validacion",
        grupoFacturaId: contextoRecovery.grupoFacturaId,
      })) as unknown as OcrRecoveryRow[];
      ensureRecoveryGeneration(generation);

      const matches = rows.filter((row) => {
        if (getRecoveryGrupoFacturaId(row) !== contextoRecovery.grupoFacturaId) {
          return false;
        }

        const rowArchivoId = getRecoveryArchivoId(row);
        if (rowArchivoId !== recovery.archivoId) return false;

        if (recovery.documentoId) {
          return getRecoveryDocumentoId(row) === recovery.documentoId;
        }

        return true;
      });

      if (matches.length > 1) {
        throw new Error(
          "RECOVERY_AMBIGUOUS: se encontraron múltiples resultados OCR para el mismo archivo/documento.",
        );
      }

      if (matches.length === 1) {
        const ocrResultadoId = positiveInteger(getOcrResultadoId(matches[0]));
        if (ocrResultadoId === null) {
          throw new Error("El resultado OCR recuperado no contiene un identificador válido.");
        }

        const detalle = (await getOcrResultado(ocrResultadoId)) as unknown as OcrRecoveryRow;
        ensureRecoveryGeneration(generation);

        if (getRecoveryGrupoFacturaId(detalle) !== contextoRecovery.grupoFacturaId) {
          throw new Error(
            "RECOVERY_GROUP_MISMATCH: el detalle OCR ya no pertenece al grupo documental seleccionado.",
          );
        }

        const estado = text(detalle.estado, "").toLowerCase();
        if (estado !== "pendiente_validacion") {
          await queryClient.invalidateQueries({ queryKey: ["ocr-resultados"] });
          await queryClient.invalidateQueries({ queryKey: ["expediente-documentos", String(id)] });
          throw new Error(
            `El OCR terminó con estado ${estado || "desconocido"}; no se abrirá una validación pendiente inexistente.`,
          );
        }

        await revalidarContextoV2Actual(generation);
        ensureRecoveryGeneration(generation);

        const resultado: ProcesarOcrResultado = {
          ...detalle,
          ocrResultadoId,
          archivoId: getRecoveryArchivoId(detalle) ?? recovery.archivoId,
          documentoId: getRecoveryDocumentoId(detalle) ?? recovery.documentoId,
        };

        return buildResultadoConContexto(resultado, recovery.accion, {
          archivoId: recovery.archivoId,
          filename: recovery.filename,
          uploadResponse: {
            archivoId: recovery.archivoId,
            documentoId: recovery.documentoId,
            filename: recovery.filename,
          },
        });
      }

      if (attempt < OCR_RECOVERY_MAX_ATTEMPTS) {
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, OCR_RECOVERY_INTERVAL_MS);
        });
        ensureRecoveryGeneration(generation);
      }
    }

    throw new Error(
      "RECOVERY_NOT_FOUND: el OCR pudo continuar después del timeout, pero no apareció dentro de la ventana de recuperación. No se reprocesó automáticamente.",
    );
  }

  const [recuperacionAbierta, setRecuperacionAbierta] = useState<{ fila: PendienteAlmacen; contexto: ContextoRecuperacionAlmacen; soloVer: boolean } | null>(null);
  useEffect(() => {
    if (recuperacionAbierta) { setRecuperacionAbierta(null); setModalAbierto(false); }
  }, [id, grupoFacturaId]);
  const recuperacionOcupadaRef = useRef(false);
  const [recuperacionOcupada, setRecuperacionOcupada] = useState(false);
  const contextoRecuperacion = contextoV2Listo && grupoFacturaId && documentoBaseId && facturaDocumentoId
    ? { expedienteId: Number(id), grupoFacturaId, documentoBaseId, facturaDocumentoId } : null;
  const contextoRecuperacionRef = useRef(contextoRecuperacion);
  contextoRecuperacionRef.current = contextoRecuperacion;
  const recuperacionQuery = useQuery({
    queryKey: ['almacen-recuperacion', String(id), grupoFacturaId, documentoBaseId, facturaDocumentoId],
    enabled: Boolean(contextoRecuperacion),
    queryFn: () => getRecuperacionAlmacen(contextoRecuperacion!),
  });
  const pendientesRecuperacion = contextoRecuperacion && recuperacionQuery.data &&
    Object.entries(contextoRecuperacion).every(([k,v]) => recuperacionQuery.data?.contexto[k as keyof ContextoRecuperacionAlmacen] === v)
    ? recuperacionQuery.data.data : [];
  function contextoRecuperacionVigente(contexto: ContextoRecuperacionAlmacen) {
    return Object.entries(contexto).every(([k,v]) => contextoRecuperacionRef.current?.[k as keyof ContextoRecuperacionAlmacen] === v);
  }
  async function refrescarRecuperacionAlmacen(expedienteId: number) {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['almacen-recuperacion', String(expedienteId)] }),
      queryClient.invalidateQueries({ queryKey: ['almacen-ocr-pendientes-grupo', String(expedienteId)] }),
      queryClient.invalidateQueries({ queryKey: ['expediente-documentos', String(expedienteId)] }),
      queryClient.invalidateQueries({ queryKey: ['almacen-editor-workspace-v2', String(expedienteId)] }),
      queryClient.invalidateQueries({ queryKey: ['almacen-nm-pendientes', String(expedienteId)] }),
      queryClient.invalidateQueries({ queryKey: ['almacen-documento-versiones-contador'] }),
      queryClient.invalidateQueries({ queryKey: ['ocr-resultados'] }),
    ]);
    // The history modal uses a direct GET, rather than a separate query cache.
    if (versionesModalDoc) {
      const documentoId = getDocumentoId(versionesModalDoc);
      const response = await getDocumentoArchivos(documentoId);
      setVersionesModal(current => current?.documentoId === documentoId ? { ...current, archivos: response.data ?? [] } : current);
    }
  }
  async function abrirRecuperacionAlmacen(fila: PendienteAlmacen, soloVer = false) {
    const contexto = contextoRecuperacionRef.current;
    if (!contexto || recuperacionOcupadaRef.current || modalAbierto) return;
    recuperacionOcupadaRef.current = true; setRecuperacionOcupada(true);
    try {
      const accion = DOCUMENTO_ALMACEN_ADJUNTO_OPTIONS.find(o => normalizeTipoDocumentalParaBackend(o.tipoEsperado) === fila.tipoDocumental);
      if (!accion) throw new Error('Tipo recuperado inválido');
      let metadata = {};
      if (fila.ocrResultadoId) {
        const detalle = await getOcrResultado(fila.ocrResultadoId);
        if (!contextoRecuperacionVigente(contexto)) return;
        const grupoOcr = getRecoveryGrupoFacturaId(detalle as unknown as OcrRecoveryRow);
        const versionFacturaDelContexto = fila.tipoDocumental === 'FACTURA' && fila.documentoId === contexto.facturaDocumentoId;
        if (Number(detalle.id) !== fila.ocrResultadoId || Number(detalle.documento_id) !== fila.documentoId || Number(detalle.archivo_id) !== fila.archivoId ||
          !['pendiente_validacion','editado'].includes(detalle.estado) ||
          (grupoOcr == null ? !versionFacturaDelContexto : grupoOcr !== contexto.grupoFacturaId))
          throw new Error('El OCR cambió; actualiza los pendientes');
        metadata = (detalle.metadata as any)?.metadata ?? detalle.metadata ?? {};
      }
      if (!contextoRecuperacionVigente(contexto)) return;
      setAccionActual({ ...accion, grupo: "adjunto" }); setVersionDocumentoDestinoId(null); setVersionDocumentoDestinoDoc(null);
      setResultadoModal({ ocrResultadoId: fila.ocrResultadoId ?? undefined, archivoId: fila.archivoId, documentoId: fila.documentoId,
        tipoDocumental: fila.tipoDocumental, metadata } as ProcesarOcrResultado);
      setRecuperacionAbierta({ fila, contexto, soloVer: soloVer || (fila.tipoDocumental === 'FACTURA' && !fila.ocrResultadoId) }); setModalAbierto(true);
    } catch (error) {
      setMensajeValidacion(error instanceof Error ? error.message : 'No se pudo abrir el pendiente');
      await refrescarRecuperacionAlmacen(contexto.expedienteId);
    } finally { recuperacionOcupadaRef.current = false; setRecuperacionOcupada(false); }
  }
  async function guardarRecuperacionAlmacen(form: OcrValidationFormState, confirmar = false) {
    const abierto = recuperacionAbierta;
    if (!abierto || abierto.soloVer || !contextoRecuperacionVigente(abierto.contexto)) throw new Error('El contexto cambió');
    const metadata = buildMetadataDesdeFormulario(form, { codigoExpediente: codigo, rucComprador, clienteAbreviatura: empresa,
      expedienteId: id, tipoRelacion: abierto.fila.tipoDocumental === 'FACTURA' ? 'adjunto_factura' : abierto.fila.tipoDocumental === 'GUIA_REMISION' ? 'adjunto_guia' : 'adjunto_nota_ingreso' });
    delete metadata.claveDocumental;
    if (confirmar) {
      if (abierto.fila.tipoDocumental === 'FACTURA') throw new Error('Guarda los cambios y revisa la correspondencia en Documentos identificados. La versión se agrega desde su caja.');
      await confirmarRecuperacionAlmacen(abierto.fila, abierto.contexto, metadata);
      setModalAbierto(false); setRecuperacionAbierta(null);
    } else {
      if (!abierto.fila.ocrResultadoId) throw new Error('El documento manual solo permite confirmar');
      await editarOcrResultado(abierto.fila.ocrResultadoId, { tipoPropuesto: abierto.fila.tipoDocumental, metadata });
      const detalle = await getOcrResultado(abierto.fila.ocrResultadoId);
      if (contextoRecuperacionVigente(abierto.contexto)) setResultadoModal(current => ({ ...current, metadata: (detalle.metadata as any)?.metadata ?? detalle.metadata } as ProcesarOcrResultado));
    }
    await refrescarRecuperacionAlmacen(abierto.contexto.expedienteId);
  }
  async function agregarVersionRecuperacionAlmacen(fila: PendienteAlmacen) {
    const contexto = contextoRecuperacionRef.current;
    if (!contexto || recuperacionOcupadaRef.current || modalAbierto || !['GUIA_REMISION','FACTURA'].includes(fila.tipoDocumental) ||
      fila.accionSugerida !== 'AGREGAR_VERSION' || !fila.documentoIdDestino) return;
    recuperacionOcupadaRef.current = true; setRecuperacionOcupada(true);
    try {
      await agregarArchivoComoVersion(fila.documentoIdDestino, fila.archivoId, { tipoVersion: 'evidencia', marcarComoActual: true,
        recuperacionAlmacen: { contexto, documentoIdCandidato: fila.documentoId } });
    } catch (error) { setMensajeValidacion(error instanceof Error ? error.message : 'No se pudo agregar la versión'); }
    finally {
      // A lost response is not proof of rollback. Reconcile before another user action.
      try { await refrescarRecuperacionAlmacen(contexto.expedienteId); }
      finally { recuperacionOcupadaRef.current = false; setRecuperacionOcupada(false); }
    }
  }

  const ocrPendientesGrupoQuery = useQuery({
    queryKey: ["almacen-ocr-pendientes-grupo", String(id), grupoFacturaId],
    enabled: contextoV2Listo && grupoFacturaId !== null,
    queryFn: async () => {
      const contextoActual = requireContextoV2();
      const rows = (await getOcrResultados({
        estado: "pendiente_validacion",
        grupoFacturaId: contextoActual.grupoFacturaId,
      })) as unknown as OcrRecoveryRow[];

      return rows.filter(
        (row) => getRecoveryGrupoFacturaId(row) === contextoActual.grupoFacturaId,
      );
    },
  });

  async function reanudarOcrPendienteGrupo(row: OcrRecoveryRow) {
    const generation = recoveryGenerationRef.current + 1;
    recoveryGenerationRef.current = generation;
    ocrRecoveryRef.current = null;

    setProcessingError(null);
    setProcessingStep("processing_ocr");

    try {
      const contextoActual = await revalidarContextoV2Actual(generation);

      if (getRecoveryGrupoFacturaId(row) !== contextoActual.grupoFacturaId) {
        throw new Error(
          "RECOVERY_GROUP_MISMATCH: el OCR seleccionado no pertenece a la Factura actual.",
        );
      }

      const ocrResultadoId = positiveInteger(getOcrResultadoId(row));
      if (ocrResultadoId === null) {
        throw new Error("El resultado OCR pendiente no contiene un identificador válido.");
      }

      const detalle = (await getOcrResultado(
        ocrResultadoId,
      )) as unknown as OcrRecoveryRow;
      ensureRecoveryGeneration(generation);

      if (getRecoveryGrupoFacturaId(detalle) !== contextoActual.grupoFacturaId) {
        throw new Error(
          "RECOVERY_GROUP_MISMATCH: el detalle OCR no pertenece a la Factura actual.",
        );
      }

      const estado = text(detalle.estado, "").toLowerCase();
      if (estado !== "pendiente_validacion") {
        await ocrPendientesGrupoQuery.refetch();
        throw new Error(
          `El OCR ya no está pendiente de validación (${estado || "estado desconocido"}).`,
        );
      }

      const accion = getRecoveryAccion(detalle);
      if (!accion) {
        throw new Error(
          "No se pudo determinar de forma contractual si el pendiente corresponde a Guía o Nota de ingreso.",
        );
      }

      const archivoId = getRecoveryArchivoId(detalle);
      if (!archivoId) {
        throw new Error("El resultado OCR pendiente no contiene archivoId.");
      }

      const filename = text(
        detalle.nombreArchivo ?? detalle.nombre_archivo,
        `Documento pendiente ${ocrResultadoId}`,
      );

      const resultado = {
        ...detalle,
        ocrResultadoId,
        archivoId,
        documentoId: getRecoveryDocumentoId(detalle),
      } as unknown as ProcesarOcrResultado;

      const resultadoConContexto = buildResultadoConContexto(resultado, accion, {
        archivoId,
        filename,
        uploadResponse: {
          archivoId,
          documentoId: getRecoveryDocumentoId(detalle),
          filename,
        },
      });

      ensureRecoveryGeneration(generation);
      setAccionActual(accion);
      setResultadoModal(resultadoConContexto);
      setProcessingFileName(filename);
      setProcessingStep("ready");

      const empresaActual = text(
        (expediente as any)?.empresa_codigo ?? (expediente as any)?.empresaCodigo,
        "",
      );
      const rucCompradorActual = getRucComprador(expediente, empresaActual);
      setMensajeValidacion(
        getMensajeMismatchCliente(
          resultadoConContexto as Record<string, unknown>,
          empresaActual,
          rucCompradorActual,
        ),
      );

      window.setTimeout(() => {
        setProcessingStep("idle");
        setModalAbierto(true);
      }, 150);
    } catch (error) {
      if (error instanceof Error && error.message === "OCR_RECOVERY_CANCELLED") {
        return;
      }

      const message =
        error instanceof Error
          ? error.message
          : "No se pudo reanudar el OCR pendiente de esta Factura.";

      setProcessingStep("error");
      setProcessingError(message);
    }
  }

  const documentosQuery = useQuery({
    queryKey: ["expediente-documentos", String(id)],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/expedientes/${id}/documentos`);
      return unwrapDocumentos(data);
    },
  });

  const documentos = documentosQuery.data ?? [];

  // C06 may finish in Compras while this workspace remains cached. Shared
  // document refreshes must invalidate membership projections and discovery too.
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: ['almacen-editor-workspace-v2', String(id)] });
    void queryClient.invalidateQueries({ queryKey: ['almacen-nm-pendientes', String(id)] });
  }, [documentosQuery.dataUpdatedAt, id, queryClient]);


const principalGrupoSeleccionado = grupoFacturaSeleccionado
    ? msiiEditorPrincipalGrupoLabel([workspaceQuery.data, documentos], documentoBaseId)
    : null;

  const facturaGrupoSeleccionado = grupoFacturaSeleccionado
    ? msiiEditorFacturaGrupoLabel([workspaceQuery.data, documentos], facturaDocumentoId, getGrupoFacturaLabel(grupoFacturaSeleccionado))
    : null;

  const documentosGrupoSeleccionadoIds = useMemo(() => {
    if (grupoFacturaId === null || !grupoFacturaSeleccionado) {
      return null;
    }

    const ids = new Set<string>();

    if (facturaDocumentoId !== null) {
      ids.add(String(facturaDocumentoId));
    }

    for (const adjunto of getAdjuntosGrupo(grupoFacturaSeleccionado).filter(esMembresiaOperativa)) {
      const vista = entityVista<Record<string, unknown>>(adjunto);
      const documentoId = getDocumentoId(vista as DocumentoVinculado);
      if (documentoId) {
        ids.add(documentoId);
      }
    }

    return ids;
  }, [grupoFacturaId, grupoFacturaSeleccionado, facturaDocumentoId]);

  const documentosPorRelacion = useMemo(
    () => getDocumentosPorRelacion(documentos),
    [documentos],
  );

  const documentosPorRelacionVisibles = useMemo(() => {
    if (!documentosGrupoSeleccionadoIds) {
      return grupoFacturaId === null
        ? documentosPorRelacion
        : new Map<string, DocumentoVinculado[]>();
    }

    const visibles = new Map<string, DocumentoVinculado[]>();

    for (const [relacion, documentosRelacion] of documentosPorRelacion.entries()) {
      visibles.set(
        relacion,
        documentosRelacion.filter((documento) => {
          const documentoId = getDocumentoId(documento);
          return Boolean(
            documentoId &&
              documentosGrupoSeleccionadoIds.has(documentoId),
          );
        }),
      );
    }

    return visibles;
  }, [documentosPorRelacion, documentosGrupoSeleccionadoIds, grupoFacturaId]);

  const relacionesGuiaNiVisibles = useMemo(() => {
    const relaciones = new Map<
      string,
      ReturnType<typeof resolverGuiaNiDelGrupo>
    >();

    if (
      !contextoDocumentalListo ||
      grupoFacturaId === null ||
      nmFase === "RESERVADA"
    ) {
      return relaciones;
    }

    const guias =
      documentosPorRelacionVisibles.get("adjunto_guia") ?? [];

    for (const guia of guias) {
      const guiaId = getDocumentoId(guia);
      const id = positiveInteger(guiaId);

      if (!guiaId || id === null) continue;

      relaciones.set(
        guiaId,
        resolverGuiaNiDelGrupo(
          grupoFacturaSeleccionado,
          grupoFacturaId,
          id,
        ),
      );
    }

    return relaciones;
  }, [
    contextoDocumentalListo,
    grupoFacturaId,
    grupoFacturaSeleccionado,
    nmFase,
    documentosPorRelacionVisibles,
  ]);

  const notasIngresoVinculadas = useMemo(() => {
    const ids = new Set<string>();

    for (const relacion of relacionesGuiaNiVisibles.values()) {
      if (
        relacion.estado === "EXPLICITA" &&
        relacion.documentoId !== null
      ) {
        ids.add(String(relacion.documentoId));
      }
    }

    return ids;
  }, [relacionesGuiaNiVisibles]);

  function renderNotaIngresoDeGuia(guia: DocumentoVinculado) {
    const guiaId = getDocumentoId(guia);
    const relacion = guiaId
      ? relacionesGuiaNiVisibles.get(guiaId)
      : undefined;

    const mensaje = (texto: string) => (
      <div className="mt-3 rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
        {texto}
      </div>
    );

    if (!relacion || relacion.estado === "NO_CONSULTADA") {
      return mensaje("Vinculación pendiente de consulta.");
    }

    if (relacion.estado === "INCONSISTENTE") {
      return mensaje("No se pudo verificar la vinculación.");
    }

    if (relacion.estado === "NO_ACREDITADA") {
      const optionNi = DOCUMENTO_ALMACEN_ADJUNTO_OPTIONS.find(x => normalizeTipoDocumentalParaBackend(x.tipoEsperado) === 'NOTA_INGRESO');
      return <div className="mt-3 flex min-h-32 flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-background p-4 text-center text-sm">
        <p className="text-muted-foreground">Sin nota de ingreso</p>
        {optionNi && guiaId && <Button type="button" variant="outline" size="sm" className="h-8 gap-2 px-3" disabled={!contextoV2Listo || modalAbierto}
          onClick={() => iniciarSeleccionArchivo(optionNi, Number(guiaId))}>
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          Adjuntar NI
        </Button>}
      </div>;
    }

    const option = DOCUMENTO_ALMACEN_ADJUNTO_OPTIONS.find(
      item =>
        normalizeTipoDocumentalParaBackend(item.tipoEsperado) ===
        "NOTA_INGRESO",
    );

    const documento = relacion.documento;

    if (
      !option ||
      !documento ||
      relacion.documentoId === null ||
      getDocumentoId(documento) !== String(relacion.documentoId) ||
      getTipoDocumentalDoc(documento) !== "NOTA_INGRESO"
    ) {
      return mensaje("No se pudo verificar la nota de ingreso vinculada.");
    }

    const archivoId = positiveInteger(documento.archivoId);

    return (
      <DocumentoResumen
        doc={{
          ...documento,
          fecha_emision: documento.fechaEmision,
          razon_social_emisor: documento.razonSocialEmisor,
          ruc_emisor: documento.rucEmisor,
        }}
        option={option}
        onVer={
          archivoId !== null
            ? doc => abrirAdjuntoModal(doc, "ver", String(archivoId))
            : undefined
        }
        puedeModificar={false}
        loadingArchivoId={previewLoadingId}
      />
    );
  }

  const actualizarAdjuntoMutation = useMutation({
    mutationFn: async ({ doc, form }: { doc: DocumentoVinculado; form: AlmacenEditForm }) => {
      const documentoId = getDocumentoId(doc);
      if (!documentoId) throw new Error("No se encontró documentoId del adjunto.");

      const tipoDocumental = getTipoDocumentalDoc(doc) || "NOTA_INGRESO";
      const esNotaIngreso = tipoDocumental === "NOTA_INGRESO";
      const esConfirmado = text(doc.estado, "").toLowerCase() === "confirmado";

      const archivoId = getArchivoId(doc as Record<string, unknown>);
      if (esConfirmado && !archivoId) {
        throw new Error(
          "CORRECCION_CONFIRMADA_SIN_ARCHIVO: no se pudo resolver el archivo del documento.",
        );
      }

      const ocrResultadoId = esConfirmado
        ? await resolverOcrResultadoIdConfirmado(documentoId, archivoId!)
        : undefined;

      const proveedorGrupo = esNotaIngreso
        ? null
        : msiiEditorProveedorGrupo(
            [workspaceQuery.data, documentos],
            facturaDocumentoId,
            documentoBaseId,
          );

      if (!esNotaIngreso && !proveedorGrupo) {
        throw new Error(
          "PROVEEDOR_GRUPO_NO_RESUELTO: no se pudo resolver proveedor/RUC de la factura seleccionada ni de su OC/OS.",
        );
      }

      const rucProveedor = esNotaIngreso
        ? undefined
        : emptyToUndefined(form.rucProveedor);

      if (!esNotaIngreso && proveedorGrupo && rucProveedor !== proveedorGrupo.ruc) {
        throw new Error(
          `RUC_PROVEEDOR_NO_COINCIDE_GRUPO: use ${proveedorGrupo.ruc} (${proveedorGrupo.proveedor}).`,
        );
      }

      const metadata = {
        tipoDocumental,
        clienteAbreviatura: empresa,
        serie: esNotaIngreso ? undefined : emptyToUndefined(form.serie),
        numero: form.numero,
        fechaEmision: form.fechaEmision,
        rucProveedor,
        rucEmisor: rucProveedor,
        ruc: rucProveedor,
        proveedor: esNotaIngreso ? undefined : proveedorGrupo?.proveedor,
        proveedorNombre: esNotaIngreso ? undefined : proveedorGrupo?.proveedor,
        razonSocial: esNotaIngreso ? undefined : proveedorGrupo?.proveedor,
        razonSocialEmisor: esNotaIngreso ? undefined : proveedorGrupo?.proveedor,
        montoTotal: tipoDocumental === "FACTURA" ? normalizeAmount(form.montoTotal) : undefined,
        moneda: tipoDocumental === "FACTURA" ? emptyToUndefined(form.moneda) : undefined,
        codigoExpediente: codigo,
        rucComprador,
        contextoValidacion: {
          origen: "ALMACEN_EDITAR_DOCUMENTO",
          expedienteId: id,
          codigoExpediente: codigo,
          tipoRelacionSugerida: getRelacion(doc),
          confirmadoDesde: "almacen_editar_documento",
        },
      };

      return actualizarDocumentoManual(documentoId, {
        tipoDocumental,
        ocrResultadoId,
        metadata,
        observacion: form.observacion || "Edición de documento desde Almacén",
        motivo: esConfirmado
          ? "Corrección manual de datos del documento confirmado"
          : undefined,
        origen: esConfirmado ? "ALMACEN_EDITAR_DOCUMENTO" : undefined,
});
    },
    onSuccess: () => {
      setMensajeValidacion("Documento actualizado desde Almacén.");
      cerrarAdjuntoModal();
      queryClient.invalidateQueries({ queryKey: ["expediente-documentos", String(id)] });
    },
    onError: (err) => {
      setAdjuntoModalError(`No se pudo guardar. ${(err as Error).message}`);
    },
  });

  async function cargarModalNm(operacionId: number, accion: AccionAlmacen, generation: number) {
    const contexto = requireContextoV2();
    const r = await recuperarCargaAlmacenNm(operacionId);
    ensureRecoveryGeneration(generation);
    const inicial = prepararRecuperacionAlmacenNm(r, { expedienteId: Number(id), documentoBaseId: contexto.documentoBaseId });
    const tipo = normalizeTipoDocumentalParaBackend(accion.tipoEsperado);
    if (r.contexto.tipoDocumental !== tipo || (tipo === 'GUIA_REMISION' && Number(r.contexto.grupoOrigenId) !== contexto.grupoFacturaId) ||
        (tipo === 'NOTA_INGRESO' && Number(r.contexto.guiaDocumentoId) !== guiaDestinoRef.current))
      throw new Error('La carga no corresponde a la Guía o recepción seleccionada.');
    const confirmacionId = inicial.confirmacionId ?? crypto.randomUUID();
    nmAbiertoRef.current = { operacionId, expedienteId: Number(id), documentoBaseId: contexto.documentoBaseId,
      grupoVistaId: contexto.grupoFacturaId, revision: r.revision, confirmacionId,
      ocrResultadoId: inicial.ocrResultadoId,
      guiaDocumentoId: tipo === 'NOTA_INGRESO'
        ? Number(r.contexto.guiaDocumentoId)
        : null,
      sello: inicial.sellada ? { revision: r.revision, confirmacionId, ocrResultadoId: inicial.ocrResultadoId, metadata: inicial.metadata } : null };
    return { archivoId: r.archivoId, documentoId: r.documentoId, tipoDocumental: tipo,
      ocrResultadoId: inicial.ocrResultadoId, metadata: inicial.metadata } as unknown as ProcesarOcrResultado;
  }

  const guiasActivasPendientesNm = useMemo(() =>
    (documentosPorRelacionVisibles.get('adjunto_guia') ?? [])
      .map(getDocumentoId).filter(value => positiveInteger(value) !== null).sort(),
    [documentosPorRelacionVisibles]);
  const pendientesNmQuery = useQuery({
    queryKey: ['almacen-nm-pendientes', String(id), documentoBaseId, grupoFacturaId, guiasActivasPendientesNm],
    enabled: contextoV2Listo && documentoBaseId !== null && grupoFacturaId !== null,
    queryFn: async () => {
      const ctx = requireContextoV2();
      const listas = await Promise.all([listarCargasAlmacenNm({ expedienteId: Number(id), documentoBaseId: ctx.documentoBaseId,
        grupoFacturaId: ctx.grupoFacturaId }), ...guiasActivasPendientesNm.map(guia => listarCargasAlmacenNm({ expedienteId: Number(id),
          documentoBaseId: ctx.documentoBaseId, grupoFacturaId: ctx.grupoFacturaId, guiaDocumentoId: Number(guia) }))]);
      return Array.from(new Map(listas.flat().map(r => [r.operacionId, r])).values());
    },
  });

  async function recuperarPendienteNm(fila: NonNullable<typeof pendientesNmQuery.data>[number]) {
    const option = DOCUMENTO_ALMACEN_ADJUNTO_OPTIONS.find(x => normalizeTipoDocumentalParaBackend(x.tipoEsperado) === fila.tipoDocumental);
    if (!option) return;
    const generation = ++recoveryGenerationRef.current;
    guiaDestinoRef.current = fila.guiaDocumentoId;
    setVersionDocumentoDestinoId(null); setRecuperacionAbierta(null);
    try {
      const accion: AccionAlmacen = { ...option, grupo: 'adjunto' };
      const resultado = await cargarModalNm(fila.operacionId, accion, generation);
      setAccionActual(accion); setResultadoModal(resultado); setModalAbierto(true);
    } catch (error) { setMensajeValidacion((error as Error).message); }
  }

  const operacionSolicitada = positiveInteger(searchParams.get('operacionId'));
  useEffect(() => {
    if (!contextoV2Listo || !operacionSolicitada || !pendientesNmQuery.data) return;
    const key = `${id}:${grupoFacturaId}:${operacionSolicitada}`;
    if (autoRecuperadaRef.current === key) return;
    const fila = pendientesNmQuery.data.find(x => x.operacionId === operacionSolicitada);
    if (!fila) return;
    autoRecuperadaRef.current = key;
    void recuperarPendienteNm(fila);
  }, [id, grupoFacturaId, operacionSolicitada, contextoV2Listo, pendientesNmQuery.data]);

  function comprobarModalNm() {
    const abierto = nmAbiertoRef.current, ctx = requireContextoV2();
    if (!abierto || abierto.expedienteId !== Number(id) || abierto.documentoBaseId !== ctx.documentoBaseId || abierto.grupoVistaId !== ctx.grupoFacturaId)
      throw new Error('El contexto documental cambió; recupere la operación desde su recepción.');
    return abierto;
  }

  function metadataModalNm(form: OcrValidationFormState) {
    const metadata = buildMetadataDesdeFormulario(form, { clienteAbreviatura: empresa, rucComprador });
    // El servidor conserva el contexto original. El formulario sólo envía datos documentales.
    const { contextoValidacion: _contexto, ...datos } = metadata;
    return datos;
  }

  function consultarGuiasVinculables() {
    requireContextoV2(); setConsultaGuiaId(null); setModalGuiaAbierto(true);
  }

  const cargaRealMutation = useMutation<ProcesarOcrResultado | null, Error, UploadYProcesarArgs>({
    mutationFn: async ({ accion, file }) => {
      const contextoV2 = requireContextoV2();
      const recoveryGeneration = recoveryGenerationRef.current + 1;
      recoveryGenerationRef.current = recoveryGeneration;
      ocrRecoveryRef.current = null;

      setProcessingFileName(file.name);
      setProcessingError(null);
      setProcessingStep("prevalidating");

      const tipoDocumental = normalizeTipoDocumentalParaBackend(accion.tipoEsperado) as TipoAlmacenNm;
      if (!['GUIA_REMISION', 'NOTA_INGRESO'].includes(tipoDocumental)) throw new Error('Tipo de recepción inválido.');
      const admission = await cargarDocumentoAlmacenNm({
        expedienteId: Number(id), documentoBaseId: contextoV2.documentoBaseId,
        grupoFacturaId: contextoV2.grupoFacturaId, guiaDocumentoId: guiaDestinoRef.current,
        tipoDocumental, recepcionIntencion: 'RECUPERAR_O_CREAR', aperturaClave: null,
      }, file, crearCargaSeguraIdempotencyKey('editar', id, 'almacen'));
      ensureRecoveryGeneration(recoveryGeneration);
      if (['CONSULTAR_VINCULAR','RECUPERAR_DOCUMENTO'].includes(admission.accion) && tipoDocumental === 'GUIA_REMISION') {
        setConsultaGuiaId(admission.documentoId); setModalGuiaAbierto(true); setProcessingStep('idle'); return null;
      }
      if (admission.requiereReconciliacion || ['CANCELADA','CONCILIAR_SIN_PUT'].includes(admission.accion)) {
        throw new Error('La operación existente requiere consulta o conciliación; no se repetirá carga ni OCR. Actualice pendientes.');
      }
      // OCR sólo al crear una Guía; recuperar o reintentar nunca solicita OCR.
      if (admission.nuevoDocumento && tipoDocumental === 'GUIA_REMISION' && admission.archivoId) {
        setProcessingStep('processing_ocr');
        try {
          await procesarArchivoOcr(String(admission.archivoId), { tipoEsperado: tipoDocumental,
            areaOrigen: 'ALMACEN', clienteAbreviatura: empresa, expedienteId: id,
            documentoBaseId: contextoV2.documentoBaseId, tipoRelacionSugerida: accion.tipoRelacionSugerida,
            canalIngreso: 'ALMACEN_LEGACY_UPLOAD_GUIA', reprocesar: false });
        } catch (error) {
          if (!isRecoverableOcrTimeout(error)) throw error;
        }
      }
      ensureRecoveryGeneration(recoveryGeneration);
      return cargarModalNm(admission.operacionId, accion, recoveryGeneration);

    },
    onSuccess: (resultado, { accion }) => {
      if (!resultado) return;
      recoveryGenerationRef.current += 1;
      ocrRecoveryRef.current = null;
      const empresaActual = text((expediente as any)?.empresa_codigo ?? (expediente as any)?.empresaCodigo, "");
      const rucCompradorActual = getRucComprador(expediente, empresaActual);
      const mismatch = getMensajeMismatchCliente(resultado as Record<string, unknown>, empresaActual, rucCompradorActual);

      setAccionActual(accion);
      setResultadoModal(resultado);
      setMensajeValidacion(mismatch);
      setProcessingStep("ready");
      queryClient.invalidateQueries({ queryKey: ["expediente-documentos", String(id)] });

      const generation = recoveryGenerationRef.current;
      window.setTimeout(() => {
        if (generation !== recoveryGenerationRef.current) return;
        setProcessingStep("idle");
        setModalAbierto(true);
      }, 450);
    },
    onError: (err, { accion }) => {
      recoveryGenerationRef.current += 1;
      ocrRecoveryRef.current = null;
      if (err.message === "OCR_RECOVERY_CANCELLED") return;

      setAccionActual(accion);
      const message = `No se pudo cargar/procesar OCR para ${accion.label}. ${err.message}`;
      setProcessingStep("error");
      setProcessingError(message);
      setMensajeValidacion(message);
    },
  });

  const versionFacturaDirectaMutation = useMutation<
    void,
    Error,
    UploadVersionYProcesarArgs
  >({
    mutationFn: async ({ accion, file, documentoId }) => {
      const tipoEsperado = normalizeTipoDocumentalParaBackend(
        accion.tipoEsperado,
      );

      if (tipoEsperado !== "FACTURA" && tipoEsperado !== "GUIA_REMISION") {
        throw new Error(
          "Solo Factura y Guía admiten adjuntar una versión sin OCR nuevo.",
        );
      }

      setProcessingFileName(file.name);
      setProcessingError(null);
      setProcessingStep("uploading");

      const uploadResponse = await subirArchivoVersion(documentoId, file);
      const archivoId = getArchivoId(
        uploadResponse as Record<string, unknown>,
      );

      if (!archivoId) {
        throw new Error(
          "El upload directo de versión no devolvió archivoId.",
        );
      }

      await resolverVersionAntiguaAlmacen(documentoId, archivoId, {
        tipoVersion: "escaneado",
        observacion:
          "Archivo agregado como evidencia del documento existente desde Almacén, sin OCR nuevo.",
        marcarComoActual: true,
      });
    },

    onSuccess: async (_, { documentoId }) => {
      setProcessingStep("idle");
      setModalAbierto(false);
      setVersionDocumentoDestinoId(null);
      setVersionDocumentoDestinoDoc(null);

      setMensajeValidacion(
        `Archivo agregado como nueva versión del documento ${documentoId}.`,
      );

      await Promise.all([
        queryClient.invalidateQueries({queryKey:["version-candidate-operations",String(documentoId)]}),
        queryClient.invalidateQueries({
          queryKey: ["expediente-documentos", String(id)],
        }),
        queryClient.invalidateQueries({
          queryKey: ["almacen-editor-workspace-v2", String(id)],
        }),
        queryClient.invalidateQueries({
          queryKey: ["almacen-documento-versiones-contador", String(documentoId)],
        }),
      ]);
    },

    onError: async (err, { documentoId }) => {
      setProcessingStep("error");
      setProcessingError(
        `No se pudo agregar la nueva versión del documento. ${err.message}`,
      );
      setMensajeValidacion(
        `No se pudo agregar la nueva versión del documento. ${err.message}`,
      );

      // Una respuesta perdida no demuestra rollback:
      // reconciliar antes de permitir otro intento.
      await refrescarRecuperacionAlmacen(Number(id));
      await queryClient.invalidateQueries({queryKey:["version-candidate-operations",String(documentoId)]});

      queryClient.invalidateQueries({
        queryKey: ["expediente-documentos", String(id)],
      });
      queryClient.invalidateQueries({
        queryKey: ["almacen-editor-workspace-v2", String(id)],
      });
      queryClient.invalidateQueries({
        queryKey: ["almacen-documento-versiones-contador", String(documentoId)],
      });
    },
  });

  function iniciarSeleccionArchivo(option: DocumentoCargaOption, guiaId: number | null = null) {
    guiaDestinoRef.current = guiaId;
    nmAbiertoRef.current = null;
    setRecuperacionAbierta(null);
    recoveryGenerationRef.current += 1;
    ocrRecoveryRef.current = null;

    if (!contextoV2Listo) {
      setMensajeValidacion(
        contextoV2Mensaje ??
          "No se pudo determinar de forma segura la factura y la OC/OS asociada. Regrese a Almacén y vuelva a abrir la operación desde el grupo correspondiente.",
      );
      return;
    }

    setVersionDocumentoDestinoId(null);
    setVersionDocumentoDestinoDoc(null);
    setAccionActual({ ...option, grupo: "adjunto" });
    setMensajeValidacion(null);
    fileInputRef.current?.click();
  }

  function iniciarSeleccionVersion(
    doc: DocumentoVinculado,
    option: DocumentoCargaOption,
  ) {
    if (!contextoV2Listo) {
      setMensajeValidacion(
        contextoV2Mensaje ??
          "No se pudo determinar de forma segura la factura y la OC/OS asociada.",
      );
      return;
    }

    const documentoId = getDocumentoId(doc);
    if (!documentoId) {
      setMensajeValidacion("No se pudo resolver documentoId para agregar la versión.");
      return;
    }

    const tipo = normalizeTipoDocumentalParaBackend(option.tipoEsperado);

    if (tipo !== "FACTURA" && tipo !== "GUIA_REMISION") {
      setMensajeValidacion("Solo Factura y Guía admiten nuevas versiones en Almacén.");
      return;
    }

    setVersionDocumentoDestinoId(documentoId);
    setVersionDocumentoDestinoDoc(doc);
    setAccionActual({ ...option, grupo: "adjunto" });
    setMensajeValidacion(null);
    fileInputRef.current?.click();
  }

  function onArchivoSeleccionado(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file || !accionActual) return;


    if (versionDocumentoDestinoId) {
      const tipoEsperado = normalizeTipoDocumentalParaBackend(
        accionActual.tipoEsperado,
      );

      if (tipoEsperado === "FACTURA" || tipoEsperado === "GUIA_REMISION") {
        versionFacturaDirectaMutation.mutate({
          accion: accionActual,
          file,
          documentoId: versionDocumentoDestinoId,
        });
        return;
      }

      setMensajeValidacion("Solo Factura y Guía admiten nuevas versiones en Almacén.");
      return;
    }

    cargaRealMutation.mutate({ accion: accionActual, file });
  }

  if (isLoading) {
    return (
      <main className="space-y-4">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-64 w-full" />
      </main>
    );
  }

  if (error || !expediente) {
    return <main className="p-6 text-red-600">No se pudo cargar el expediente.</main>;
  }

  const codigo = text((expediente as any).codigo_expediente ?? (expediente as any).codigoExpediente, "");
  const empresa = text((expediente as any).empresa_codigo ?? (expediente as any).empresaCodigo, "");
  const descripcion = text((expediente as any).descripcion, "");
  const rucComprador = getRucComprador(expediente, empresa);
  const procesando = cargaRealMutation.isPending || versionFacturaDirectaMutation.isPending;
  const archivoIdModal = getArchivoId(resultadoModal as Record<string, unknown> | null) ?? undefined;

  async function persistirEdicionOcr(form: OcrValidationFormState, observacion: string) {
    const resultadoActual = resultadoModal as Record<string, unknown> | null;
    const ocrResultadoId = getOcrResultadoId(resultadoActual);

    if (!ocrResultadoId) {
      throw new Error("No se encontró ocrResultadoId para guardar la validación.");
    }

    const tipoRelacion = getTipoRelacionResultado(resultadoActual, accionActual);
    const metadata = buildMetadataDesdeFormulario(form, {
      codigoExpediente: codigo,
      rucComprador,
      clienteAbreviatura: empresa,
      expedienteId: id,
      tipoRelacion,
    });

    await editarOcrResultado(ocrResultadoId, {
      tipoPropuesto: normalizeTipoDocumentalParaBackend(String(form.tipoDocumental || accionActual?.tipoEsperado || "")),
      metadata,
      observacion,
    });

    queryClient.invalidateQueries({ queryKey: ["ocr-resultados"] });
    queryClient.invalidateQueries({ queryKey: ["expediente-documentos", String(id)] });

    return { ocrResultadoId, tipoRelacion, metadata };
  }

  async function guardarCambiosOcr(form: OcrValidationFormState) {
    if (nmAbiertoRef.current) {
      const abierto = comprobarModalNm();
      if (abierto.sello) throw new Error('Confirmación sellada: recupere su resultado sin editar el contenido.');
      const r = await guardarBorradorAlmacenNm(abierto.operacionId, abierto.revision, metadataModalNm(form));
      abierto.revision = r.revision;
      setMensajeValidacion('Borrador guardado.');
      return;
    }
    await persistirEdicionOcr(form, "Edición manual desde Almacén > Adjuntar");
    setMensajeValidacion(`Cambios OCR guardados para ${accionActual?.label ?? "documento"}.`);
  }

  async function confirmarOcrFinal(form: OcrValidationFormState) {
    if (nmAbiertoRef.current) {
      const abierto = comprobarModalNm();
      abierto.sello ??= { revision: abierto.revision, confirmacionId: abierto.confirmacionId,
        ocrResultadoId: abierto.ocrResultadoId, metadata: metadataModalNm(form) };
      await confirmarCargaAlmacenNm(abierto.operacionId, abierto.sello);
      nmAbiertoRef.current = null;
      setModalAbierto(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['almacen-editor-workspace-v2', String(id)] }),
        queryClient.invalidateQueries({ queryKey: ['expediente-documentos', String(id)] }),
        queryClient.invalidateQueries({ queryKey: ['almacen-nm-pendientes', String(id)] }),
      ]);
      setMensajeValidacion('Documento confirmado en su recepción.');
      return;
    }
    const contextoV2 = requireContextoV2();
    const resultadoActual = resultadoModal as Record<string, unknown> | null;
    const ocrResultadoId = getOcrResultadoId(resultadoActual);

    if (!ocrResultadoId) {
      throw new Error("No se encontró ocrResultadoId para confirmar la validación.");
    }

    const mismatch = getMensajeMismatchCliente(resultadoActual, empresa, rucComprador);
    if (mismatch) {
      setMensajeValidacion(mismatch);
      throw new Error(mismatch);
    }

    const tipoRelacionBase = getTipoRelacionResultado(resultadoActual, accionActual);
    const tipoRelacionFinal = getTipoRelacionPorTipoDocumental(
      normalizeTipoDocumentalParaBackend(String(form.tipoDocumental || accionActual?.tipoEsperado || "")),
      tipoRelacionBase,
    );

    const metadata = buildMetadataDesdeFormulario(
      {
        ...form,
        codigoExpediente: text(form.codigoExpediente, codigo),
        rucComprador: text(form.rucComprador, rucComprador),
      },
      {
        codigoExpediente: text(form.codigoExpediente, codigo),
        rucComprador,
        clienteAbreviatura: empresa,
        expedienteId: id,
        tipoRelacion: tipoRelacionFinal,
      },
    );

    await confirmarOcrConExpediente(ocrResultadoId, {
      expedienteId: id,
      documentoBaseId: contextoV2.documentoBaseId,
      grupoFacturaId: contextoV2.grupoFacturaId,
      tipoRelacion: tipoRelacionFinal,
      esPrincipal: false,
      orden: 20,
      metadata,
      observacion: "Guardar y confirmar adjunto desde Almacén",
    });

    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["ocr-resultados"] }),
      queryClient.invalidateQueries({ queryKey: ["expediente-documentos", String(id)] }),
      queryClient.invalidateQueries({ queryKey: ["almacen-editor-workspace-v2", String(id)] }),
    ]);

    setModalAbierto(false);
    setMensajeValidacion(`Documento confirmado y vinculado al expediente ${codigo || id}.`);
  }

  async function resolverVersionAntiguaAlmacen(documentoId: string | number, archivoId: string | number, options: { tipoVersion: string; observacion: string; marcarComoActual: boolean }) {
    try {
      const response = await getDocumentoArchivos(documentoId);
      const existente = (response.data ?? []).find(a => String(a.id) === String(archivoId));
      if (
        existente &&
        existente.versionado?.accion === 'AGREGADO_COMO_VERSION'
      ) return;
      await agregarArchivoComoVersion(documentoId, archivoId, options);
    } finally {
      await refrescarRecuperacionAlmacen(Number(id));
    }
  }

  async function confirmarVersionDocumentoExistente() {
    const documentoIdDestino = versionDocumentoDestinoId;
    const archivoIdCandidato = archivoIdModal;

    if (!documentoIdDestino || !archivoIdCandidato) {
      throw new Error(
        "No se pudo resolver el documento destino o el archivo candidato de la versión.",
      );
    }

    await resolverVersionAntiguaAlmacen(documentoIdDestino, archivoIdCandidato, {
      tipoVersion: "escaneado",
      observacion:
        "Nueva representación física confirmada como versión desde Almacén tras validación humana.",
      marcarComoActual: true,
    });

    setModalAbierto(false);
    setVersionDocumentoDestinoId(null);
    setVersionDocumentoDestinoDoc(null);
    setMensajeValidacion(
      `Archivo confirmado como nueva versión del documento ${documentoIdDestino}.`,
    );

    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["ocr-resultados"] }),
      queryClient.invalidateQueries({ queryKey: ["expediente-documentos", String(id)] }),
      queryClient.invalidateQueries({ queryKey: ["almacen-editor-workspace-v2", String(id)] }),
      queryClient.invalidateQueries({
        queryKey: ["almacen-documento-versiones-contador", String(documentoIdDestino)],
      }),
    ]);
  }

  async function agregarDuplicadoComoVersion(details: { documentoIdExistente?: number | string; archivoIdActual?: number | string }) {
    const documentoIdExistente =
      versionDocumentoDestinoId ?? details.documentoIdExistente;
    const archivoIdActual =
      details.archivoIdActual ??
      getArchivoId(resultadoModal as Record<string, unknown> | null);

    if (!documentoIdExistente || !archivoIdActual) {
      throw new Error("No se encontró el documento existente o el archivo nuevo para agregar como versión.");
    }

    await resolverVersionAntiguaAlmacen(documentoIdExistente, archivoIdActual, {
      tipoVersion: "escaneado",
      observacion: "Archivo escaneado agregado como versión desde Almacén",
      marcarComoActual: true,
    });

    setModalAbierto(false);
    setVersionDocumentoDestinoId(null);
    setVersionDocumentoDestinoDoc(null);
    setMensajeValidacion(`Archivo agregado como nueva versión del documento ${documentoIdExistente}.`);
    queryClient.invalidateQueries({ queryKey: ["ocr-resultados"] });
    queryClient.invalidateQueries({ queryKey: ["expediente-documentos", String(id)] });
    queryClient.invalidateQueries({ queryKey: ["almacen-editor-workspace-v2", String(id)] });
  }

  async function rechazarOcrFinal(form: OcrValidationFormState) {
    const resultadoActual = resultadoModal as Record<string, unknown> | null;
    const ocrResultadoId = getOcrResultadoId(resultadoActual);

    if (!ocrResultadoId) {
      throw new Error("No se encontró ocrResultadoId para rechazar el OCR.");
    }

    await rechazarOcrResultado(
      ocrResultadoId,
      `Rechazado desde Almacén. Tipo: ${form.tipoDocumental}. Documento: ${form.serie ? `${form.serie}-` : ""}${form.numero || "sin número"}`,
    );

    setModalAbierto(false);
    setMensajeValidacion(`OCR rechazado para ${accionActual?.label ?? "documento"}.`);
    queryClient.invalidateQueries({ queryKey: ["ocr-resultados"] });
    queryClient.invalidateQueries({ queryKey: ["expediente-documentos", String(id)] });
  }

  async function abrirHistorialVersiones(
    doc: DocumentoVinculado,
    option: DocumentoCargaOption,
  ) {
    const documentoId = getDocumentoId(doc);

    if (!documentoId) {
      setMensajeValidacion("No se pudo resolver el documento para consultar versiones.");
      return;
    }

    const summary = getDocumentoSummary(doc, option);
    const contextoLabel = `Almacén · ${option.label}`;

    setVersionesModalDoc(doc);
    setVersionesModal({
      documentoId,
      titulo: summary.title,
      contextoLabel,
      archivos: [],
    });
    setVersionesLoading(true);
    setVersionesError(null);

    try {
      const response = await getDocumentoArchivos(documentoId);
      setVersionesModal({
        documentoId,
        titulo: summary.title,
        contextoLabel,
        archivos: response.data ?? [],
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "No se pudo cargar el historial de versiones.";
      setVersionesError(message);
    } finally {
      setVersionesLoading(false);
    }
  }

  async function abrirPreviewVersion(archivoId: number | string) {
    const doc = versionesModalDoc;

    if (!doc) {
      setVersionesError(
        "No se pudo resolver el documento del historial seleccionado.",
      );
      return;
    }

    // Flujo UX intencional: Historial -> Visor, nunca dos modales superpuestos.
    setVersionesModal(null);
    setVersionesModalDoc(null);
    setVersionesError(null);

    await abrirAdjuntoModal(doc, "ver", String(archivoId));
  }

  async function abrirAdjuntoModal(
    doc: DocumentoVinculado,
    mode: "ver" | "editar",
    archivoIdSeleccionado?: string,
  ) {
    const archivoId =
      archivoIdSeleccionado ??
      getArchivoId(doc as Record<string, unknown>);
    if (!archivoId) {
      setMensajeValidacion("Este documento no tiene archivo asociado para visualizar.");
      return;
    }

    setAdjuntoModalDoc(doc);
    setAdjuntoModalMode(mode);
    setAdjuntoModalUrl(null);
    setAdjuntoModalError(null);

    if (mode === "editar") {
      setAdjuntoEditForm(getAlmacenEditForm(doc));
    }

    try {
      setPreviewLoadingId(archivoId);
      const preview = await getDocumentoArchivoPreviewUrl(archivoId);
      setAdjuntoModalUrl(preview.signedUrl);
    } catch (err) {
      setAdjuntoModalError(`No se pudo abrir el documento. ${(err as Error).message}`);
    } finally {
      setPreviewLoadingId(null);
    }
  }

  function cerrarAdjuntoModal() {
    setAdjuntoModalDoc(null);
    setAdjuntoModalMode(null);
    setAdjuntoModalUrl(null);
    setAdjuntoModalError(null);
  }

  function setAdjuntoField<K extends keyof AlmacenEditForm>(field: K, value: AlmacenEditForm[K]) {
    setAdjuntoEditForm((current) => ({ ...current, [field]: value }));
  }

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        onChange={onArchivoSeleccionado}
      />

      <main className="space-y-4">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
<div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold">Almacén</h1>
              <span className="rounded-full border px-2 py-0.5 text-xs font-medium">{codigo || "SIN EXPEDIENTE"}</span>
              {empresa ? <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">{empresa}</span> : null}
              {descripcion ? <p className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">{descripcion}</p> : null}
            </div>            
          </div>

          <Button asChild variant="outline" size="sm">
            <Link href="/almacen">Volver</Link>
          </Button>
        </div>

        {mensajeValidacion ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
            {mensajeValidacion}
          </div>
        ) : null}

        {!contextoV2Listo ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
            {contextoV2Mensaje}
          </div>
        ) : (
          <span className="sr-only">
            grupoFacturaId {grupoFacturaId} · documentoBaseId {documentoBaseId} · facturaDocumentoId {facturaDocumentoId}
          </span>
        )}

        <AlmacenGrupoFacturaOperativoPanel
          expedienteId={id}
          grupoFacturaId={grupoFacturaId}
          modo="editar"
          renderAccionesDocumento={(documentoId, tipo, grupoId) => {
            if (
              !contextoDocumentalListo ||
              String(grupoFacturaId) !== grupoId ||
              documentosQuery.isError ||
              documentosQuery.isLoading
            ) return null;

            const esperado = tipo === "FACTURA"
              ? facturaDocumentoId
              : documentoBaseId;

            if (esperado === null || String(esperado) !== documentoId) {
              return null;
            }

            const candidatos = documentos.filter((doc) => {
              if (getDocumentoId(doc) !== documentoId) return false;

              const tipoDoc = getTipoDocumentalDoc(doc);

              return tipo === "FACTURA"
                ? tipoDoc === "FACTURA"
                : ["OC", "OS", "ORDEN_COMPRA", "ORDEN_SERVICIO",
                   "ORDEN_DE_COMPRA", "ORDEN_DE_SERVICIO"].includes(tipoDoc);
            });

            if (candidatos.length !== 1) return null;

            const doc = candidatos[0];
            const facturaOption = DOCUMENTO_ALMACEN_ADJUNTO_OPTIONS.find(
              (item) =>
                normalizeTipoDocumentalParaBackend(item.tipoEsperado) === "FACTURA",
            );

            return (
              <DocumentoResumen
                doc={doc}
                option={tipo === "FACTURA" ? facturaOption : undefined}
                soloAcciones
                onVer={(d) => abrirAdjuntoModal(d, "ver")}
                onAgregarVersion={
                  tipo === "FACTURA" && facturaOption && contextoV2Listo
                    ? (d) => iniciarSeleccionVersion(d, facturaOption)
                    : undefined
                }
                onVersiones={
                  tipo === "FACTURA" && facturaOption
                    ? (d) => abrirHistorialVersiones(d, facturaOption)
                    : undefined
                }
                loadingArchivoId={previewLoadingId}
              />
            );
          }}
        />

        {grupoFacturaId !== null ? (
        <Card id="adjuntar-guia-ni" className="scroll-mt-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-center text-sm font-semibold">
              DOCUMENTOS DE ALMACÉN
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center justify-center gap-2 py-2">
              <Button type="button" size="sm" disabled={!contextoV2Listo || modalAbierto || cargaRealMutation.isPending}
                onClick={() => { const option = DOCUMENTO_ALMACEN_ADJUNTO_OPTIONS.find(x => normalizeTipoDocumentalParaBackend(x.tipoEsperado) === 'GUIA_REMISION'); if (option) { iniciarSeleccionArchivo(option); } }}>
                <FilePlus2 className="h-4 w-4" />
                Adjuntar Guía
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={!contextoV2Listo || modalGuiaAbierto || modalAbierto}
                onClick={() => void consultarGuiasVinculables()}>
                Vincular Guía
              </Button>
            </div>

            {(['PENDIENTE_OCR','IDENTIFICADO'] as const).map(clasificacion => (
              <div key={clasificacion} className="rounded-lg border px-3 py-2">
                <h3 className="text-xs font-semibold">{clasificacion === 'PENDIENTE_OCR' ? 'PENDIENTES DE OCR' : 'DOCUMENTOS IDENTIFICADOS'}</h3>
                <div className="grid gap-2 md:grid-cols-3">
                  {pendientesRecuperacion.filter(p => p.clasificacion === clasificacion).map(fila => (
                    <div key={`${fila.documentoId}:${fila.archivoId}`} className="mt-2 rounded-lg border p-2 text-xs">
                      <p className="break-words font-medium">{fila.filename}</p>
                      <p className="text-xs text-muted-foreground">{fila.tipoDocumental === 'FACTURA' ? 'Factura' : fila.tipoDocumental === 'GUIA_REMISION' ? 'Guía' : 'Nota de ingreso'} · {fila.estadoOcr ?? 'Sin OCR'}</p>
                      <div className="mt-2 flex gap-2">
                        <Button disabled={recuperacionOcupada || modalAbierto} variant="outline" size="sm" onClick={() => void abrirRecuperacionAlmacen(fila, true)}>Ver</Button>
                        {['GUIA_REMISION','FACTURA'].includes(fila.tipoDocumental) && fila.accionSugerida === 'AGREGAR_VERSION'
                          ? <Button disabled={recuperacionOcupada || modalAbierto} size="sm" onClick={() => void agregarVersionRecuperacionAlmacen(fila)}>Agregar versión</Button>
                          : <Button disabled={recuperacionOcupada || modalAbierto || (fila.tipoDocumental === 'FACTURA' && !fila.ocrResultadoId)} size="sm" onClick={() => void abrirRecuperacionAlmacen(fila)}>Editar</Button>}
                      </div>
                      {fila.tipoDocumental === 'FACTURA' && !fila.ocrResultadoId ? <p className="mt-2 text-xs text-muted-foreground">{fila.accionSugerida === 'AGREGAR_VERSION'
                        ? 'Versión pendiente vinculada a esta Factura. Continúa con el mismo archivo, sin otra carga ni OCR.'
                        : 'Archivo conservado. Sin identidad de destino acreditada no se puede continuar su versión.'}</p> : null}
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {recuperacionQuery.isError ? <p className="text-sm text-red-600">No se pudieron consultar los pendientes.</p> : null}

            <div className="space-y-2">
              <Button type="button" variant="outline" size="sm" disabled={!contextoV2Listo || modalAbierto || pendientesNmQuery.isFetching}
                onClick={() => void refrescarRecuperacionAlmacen(Number(id))}>Actualizar pendientes de recepción</Button>
              {pendientesNmQuery.isError && <p>No se pudieron consultar los pendientes N:M.</p>}
              {pendientesNmQuery.data?.map(fila => <div key={fila.operacionId}>
                {fila.filename} · {fila.tipoDocumental} · Carga {fila.operacionId}
                <Button type="button" size="sm" disabled={modalAbierto || cargaRealMutation.isPending}
                  onClick={() => void recuperarPendienteNm(fila)}>Recuperar</Button>
              </div>)}

            </div>

            <div className="space-y-4">
              {DOCUMENTO_ALMACEN_ADJUNTO_OPTIONS.filter(
                (item) =>
                  normalizeTipoDocumentalParaBackend(item.tipoEsperado) !== "FACTURA",
              ).map((item) => {
                const tipo = normalizeTipoDocumentalParaBackend(item.tipoEsperado);
                const documentosRelacion =
                  documentosPorRelacionVisibles.get(item.tipoRelacionSugerida) ?? [];

                const documentosItem =
                  tipo === "NOTA_INGRESO"
                    ? documentosRelacion.filter(
                        doc => !notasIngresoVinculadas.has(
                          getDocumentoId(doc) ?? "",
                        ),
                      )
                    : documentosRelacion;

                if (
                  tipo === "NOTA_INGRESO" &&
                  documentosItem.length === 0
                ) {
                  return null;
                }

                if (tipo === "GUIA_REMISION" || tipo === "GUIA") {
                  return (
                    <div key={item.tipoRelacionSugerida} className="space-y-3">
                      {ordenarDocumentosPorFecha(documentosItem).map((doc) => (
                        <div
                          key={getDocumentoId(doc)}
                          className="rounded-xl border p-3"
                        >
                          <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground">
                            CONTEXTO DOCUMENTAL
                          </h3>

                          <div className="grid gap-3 md:grid-cols-2">
                            <div className={relacionesGuiaNiVisibles.get(getDocumentoId(doc) ?? '')?.estado === 'NO_ACREDITADA'
                              ? 'min-w-0 flex flex-col [&>div:last-child]:flex-1' : 'min-w-0'}>
                              <div className="text-xs font-medium text-muted-foreground">
                                GUÍA DE REMISIÓN
                              </div>
                              <DocumentoResumen
                                doc={doc}
                                option={item}
                                onVer={(d) => abrirAdjuntoModal(d, "ver")}
                                onEditar={(d) => abrirAdjuntoModal(d, "editar")}
                                onAgregarVersion={
                                  contextoV2Listo
                                    ? (d) => iniciarSeleccionVersion(d, item)
                                    : undefined
                                }
                                onVersiones={(d) => abrirHistorialVersiones(d, item)}
                                puedeModificar
                                loadingArchivoId={previewLoadingId}
                              />
                            </div>

                            <div className={relacionesGuiaNiVisibles.get(getDocumentoId(doc) ?? '')?.estado === 'NO_ACREDITADA'
                              ? 'min-w-0 flex flex-col' : 'min-w-0'}>
                              <div className="text-xs font-medium text-muted-foreground">
                                NOTA DE INGRESO
                              </div>
                              {renderNotaIngresoDeGuia(doc)}
                            </div>
                          </div>
                        </div>
                      ))}

                      {!documentosItem.length ? (
                        <div className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                          Aún no se ha adjuntado ninguna Guía.
                        </div>
                      ) : null}
                    </div>
                  );
                }

                return (
                  <div key={item.tipoRelacionSugerida} className="rounded-xl border p-4">
                    <div className="font-medium">{item.label}</div>
                    <DocumentosExistentes
                      documentos={documentosItem}
                      option={item}
                      onVer={(doc) => abrirAdjuntoModal(doc, "ver")}
                      onEditar={(doc) => abrirAdjuntoModal(doc, "editar")}
                      onAgregarVersion={(doc) => iniciarSeleccionVersion(doc, item)}
                      onVersiones={(doc) => abrirHistorialVersiones(doc, item)}
                      onQuitar={(doc) => {
                        const resumen = getAlmacenResumen(doc);
                        setMensajeValidacion(
                          `Quitar legacy pendiente de backend: se retirará ${resumen.label} ${resumen.numero} del expediente, conservando el archivo y auditoría.`,
                        );
                      }}
                      puedeModificar
                      loadingArchivoId={previewLoadingId}
                    />
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
        ) : null}
      </main>

      <VersionesDocumentoModal
        state={versionesModal}
        loading={versionesLoading}
        error={versionesError}
        onClose={() => {
          setVersionesModal(null);
          setVersionesModalDoc(null);
          setVersionesError(null);
        }}
        onPreview={abrirPreviewVersion}
      />

      {adjuntoModalDoc && adjuntoModalMode ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="flex h-[88vh] w-full max-w-[min(1500px,96vw)] flex-col overflow-hidden rounded-2xl border bg-background shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b px-4 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-base font-semibold">
                    {adjuntoModalMode === "editar" ? "Editar documento" : "Ver documento"}
                  </h2>
                  <Badge variant="secondary">{getAlmacenResumen(adjuntoModalDoc).label}</Badge>
                  <span className="text-sm text-muted-foreground">{getAlmacenResumen(adjuntoModalDoc).numero}</span>
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {getAlmacenResumen(adjuntoModalDoc).proveedor || "Sin proveedor"} · {getAlmacenResumen(adjuntoModalDoc).fecha}
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={cerrarAdjuntoModal}>
                <X className="h-4 w-4" />
                <span className="sr-only">Cerrar</span>
              </Button>
            </div>

            {adjuntoModalMode === "ver" ? (
              <div className="min-h-0 flex-1 p-4">
                {adjuntoModalError ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    {adjuntoModalError}
                  </div>
                ) : adjuntoModalUrl ? (
                  <iframe title="Documento de almacén" src={adjuntoModalUrl} className="h-full w-full rounded-xl border bg-muted" />
                ) : (
                  <div className="flex h-full items-center justify-center rounded-xl border bg-muted text-sm text-muted-foreground">
                    Cargando documento...
                  </div>
                )}
              </div>
            ) : (
              <div className="grid min-h-0 flex-1 gap-4 p-4 lg:grid-cols-3">
                <div className="min-h-0 lg:col-span-2">
                  {adjuntoModalError ? (
                    <div className="h-full rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                      {adjuntoModalError}
                    </div>
                  ) : adjuntoModalUrl ? (
                    <iframe title="Documento de almacén" src={adjuntoModalUrl} className="h-full w-full rounded-xl border bg-muted" />
                  ) : (
                    <div className="flex h-full items-center justify-center rounded-xl border bg-muted text-sm text-muted-foreground">
                      Cargando documento...
                    </div>
                  )}
                </div>

                <div className="flex min-h-0 flex-col rounded-xl border bg-muted/20 p-4">
                  <div className="shrink-0">
                    <h3 className="font-semibold">Datos del documento</h3>
                    <p className="text-xs text-muted-foreground">Corrige solo los valores principales.</p>
                  </div>

                  <div className="mt-3 grid shrink-0 gap-2">
                    {getTipoDocumentalDoc(adjuntoModalDoc) !== "NOTA_INGRESO" ? (
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium uppercase text-muted-foreground">Serie</label>
                        <Input className="h-8" value={adjuntoEditForm.serie} onChange={(e) => setAdjuntoField("serie", e.target.value)} />
                      </div>
                    ) : null}

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium uppercase text-muted-foreground">Número</label>
                      <Input className="h-8" value={adjuntoEditForm.numero} onChange={(e) => setAdjuntoField("numero", e.target.value)} />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium uppercase text-muted-foreground">Fecha emisión</label>
                      <Input className="h-8" type="date" value={adjuntoEditForm.fechaEmision} onChange={(e) => setAdjuntoField("fechaEmision", e.target.value)} />
                    </div>

                    {getTipoDocumentalDoc(adjuntoModalDoc) !== "NOTA_INGRESO" ? (
                      <>
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium uppercase text-muted-foreground">RUC emisor</label>
                          <Input className="h-8" value={adjuntoEditForm.rucProveedor} onChange={(e) => setAdjuntoField("rucProveedor", e.target.value)} />
                        </div>
                        {getTipoDocumentalDoc(adjuntoModalDoc) === "FACTURA" ? (
                          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium uppercase text-muted-foreground">Monto total</label>
                              <Input className="h-8" value={adjuntoEditForm.montoTotal} onChange={(e) => setAdjuntoField("montoTotal", e.target.value)} />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium uppercase text-muted-foreground">Moneda</label>
                              <Input className="h-8" value={adjuntoEditForm.moneda} onChange={(e) => setAdjuntoField("moneda", e.target.value)} />
                            </div>
                          </div>
                        ) : null}
                      </>
                    ) : null}

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium uppercase text-muted-foreground">Observación</label>
                      <Input className="h-8" value={adjuntoEditForm.observacion} onChange={(e) => setAdjuntoField("observacion", e.target.value)} />
                    </div>
                  </div>

                  <div className="mt-auto flex shrink-0 justify-end gap-2 pt-4">
                    <Button type="button" variant="outline" size="sm" onClick={cerrarAdjuntoModal}>
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={actualizarAdjuntoMutation.isPending}
                      onClick={() => actualizarAdjuntoMutation.mutate({ doc: adjuntoModalDoc, form: adjuntoEditForm })}
                    >
                      <Save className="h-4 w-4" />
                      {actualizarAdjuntoMutation.isPending ? "Guardando..." : "Guardar"}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}

      <OcrProcessingDialog
        open={processingStep !== "idle"}
        step={processingStep}
        filename={processingFileName}
        documentLabel={accionActual?.label}
        errorMessage={processingError}
        onClose={() => {
          recoveryGenerationRef.current += 1;
          ocrRecoveryRef.current = null;
          setProcessingStep("idle");
          setProcessingError(null);
        }}
      />

      {modalGuiaAbierto && documentoBaseId && grupoFacturaId && <VincularGuiaModal
        expedienteId={Number(id)} documentoBaseId={documentoBaseId} grupoFacturaId={grupoFacturaId}
        destino={(() => {
          const principal = documentos.filter(doc =>
            getDocumentoId(doc) === String(documentoBaseId) &&
            ["OC", "OS", "ORDEN_COMPRA", "ORDEN_SERVICIO",
             "ORDEN_DE_COMPRA", "ORDEN_DE_SERVICIO"].includes(getTipoDocumentalDoc(doc))
          );
          const facturas = facturaDocumentoId === null ? [] : documentos.filter(doc =>
            getDocumentoId(doc) === String(facturaDocumentoId) &&
            getTipoDocumentalDoc(doc) === "FACTURA"
          );
          const oc = principal.length === 1 ? principal[0] : null;
          const factura = facturas.length === 1 ? facturas[0] : null;
          const tipo = oc ? getTipoDocumentalDoc(oc) : "";
          const prefijo = ["OS", "ORDEN_SERVICIO", "ORDEN_DE_SERVICIO"].includes(tipo) ? "OS" : "OC";
          const ocDatos = oc ? getAlmacenResumen(oc) : null;
          const facturaDatos = factura ? getAlmacenResumen(factura) : null;
          const emision = factura
            ? msiiEditorText(factura.fecha_emision ?? factura.fechaEmision)
            : "";
          const fecha = /^(\d{4})-(0[1-9]|1[0-2])-\d{2}(?:$|T| )/.exec(emision);
          const proveedorDoc = factura ?? (facturaDocumentoId === null ? oc : null);
          const proveedorDatos = proveedorDoc ? getAlmacenResumen(proveedorDoc) : null;

          return {
            orden: ocDatos ? `${prefijo} ${ocDatos.numero}` : "OC/OS no informada",
            factura: facturaDocumentoId === null
              ? nmFase === "SIN_FACTURA" ? "Sin Factura" : "Recepción reservada"
              : facturaDatos?.numero ?? "Factura no informada",
            periodo: facturaDocumentoId === null
              ? "No aplica"
              : fecha ? `${fecha[2]}-${fecha[1]}` : "No informado",
            empresa,
            proveedor: proveedorDatos?.proveedor || "Proveedor no informado",
            ruc: proveedorDoc ? getAlmacenEditForm(proveedorDoc).rucProveedor : "",
          };
        })()}
        consultaDocumentoId={consultaGuiaId} onClose={()=>setModalGuiaAbierto(false)}
        onLinked={async()=>{await Promise.all([
          queryClient.invalidateQueries({queryKey:['almacen-editor-workspace-v2',String(id)]}),
          queryClient.invalidateQueries({queryKey:['expediente-documentos',String(id)]}),
          queryClient.invalidateQueries({queryKey:['almacen-nm-pendientes',String(id)]}),
        ]);}} onRecover={(operacionId,grupoId)=>{
          setModalGuiaAbierto(false);router.push(`/almacen/${id}/editar?grupoFacturaId=${grupoId}&operacionId=${operacionId}`);
        }}/>}

      <OcrValidationModal
        open={modalAbierto && (!recuperacionAbierta || contextoRecuperacionVigente(recuperacionAbierta.contexto))}
        readOnly={recuperacionAbierta?.soloVer ?? false}
        modo={(nmAbiertoRef.current && !nmAbiertoRef.current.ocrResultadoId) || (recuperacionAbierta && !recuperacionAbierta.fila.ocrResultadoId) ? 'pendiente_manual_almacen' : 'ocr'}
        resultado={resultadoModal}
        contextoGuiaNi={
          nmAbiertoRef.current &&
          nmAbiertoRef.current.expedienteId === Number(id) &&
          nmAbiertoRef.current.documentoBaseId === documentoBaseId &&
          nmAbiertoRef.current.grupoVistaId === grupoFacturaId
            ? resolverContextoVisualGuiaNi(
                nmAbiertoRef.current.guiaDocumentoId,
                documentosPorRelacionVisibles.get('adjunto_guia') ?? [],
              )
            : undefined
        }
        fallbackArchivoId={archivoIdModal}
        expedienteContexto={{
          id,
          codigo,
          descripcion,
          empresa,
          rucComprador,
        }}
        onClose={() => {
          setModalAbierto(false);
          nmAbiertoRef.current = null;
          setRecuperacionAbierta(null);
          setVersionDocumentoDestinoId(null);
          setVersionDocumentoDestinoDoc(null);
        }}
        onSave={recuperacionAbierta ? (recuperacionAbierta.fila.ocrResultadoId ? form => guardarRecuperacionAlmacen(form) : undefined) : versionDocumentoDestinoId ? undefined : guardarCambiosOcr}
        onConfirm={recuperacionAbierta ? form => guardarRecuperacionAlmacen(form, true) : versionDocumentoDestinoId ? undefined : confirmarOcrFinal}
        onReject={nmAbiertoRef.current ? undefined : recuperacionAbierta ? (recuperacionAbierta.fila.ocrResultadoId ? async form => {
          const abierto = recuperacionAbierta;
          if (abierto.soloVer || !contextoRecuperacionVigente(abierto.contexto)) throw new Error('El contexto cambió');
          await rechazarOcrFinal(form);
          setRecuperacionAbierta(null);
          await refrescarRecuperacionAlmacen(abierto.contexto.expedienteId);
        } : undefined) : versionDocumentoDestinoId ? undefined : rechazarOcrFinal}
        onAgregarComoVersion={
          nmAbiertoRef.current || recuperacionAbierta || versionDocumentoDestinoId ? undefined : agregarDuplicadoComoVersion
        }
        modoVersionDocumentoExistente={
          versionDocumentoDestinoId &&
          versionDocumentoDestinoDoc &&
          archivoIdModal
            ? {
                documentoId: versionDocumentoDestinoId,
                archivoId: archivoIdModal,
                metadataVigente: getMetadataLogicaVigenteParaVersion(
                  versionDocumentoDestinoDoc,
                  accionActual,
                  { codigoExpediente: codigo, rucComprador },
                ),
              }
            : undefined
        }
        onConfirmarVersion={
          versionDocumentoDestinoId
            ? confirmarVersionDocumentoExistente
            : undefined
        }
        tiposDocumentalesPermitidos={ALMACEN_TIPOS_DOCUMENTALES_PERMITIDOS}
        tipoDocumentalInicial={accionActual?.tipoEsperado}
        tipoDocumentalBloqueado={Boolean(accionActual?.tipoEsperado)}
        formularioContexto="ALMACEN"
      />
    </>
  );
}
