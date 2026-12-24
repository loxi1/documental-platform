"use client";
import { resolverGuiaNiDelGrupo } from '../../lib/almacen-guia-ni';
import { getWorkspaceDocumentalV2 } from '@/services/documental-v2-workspace';
import { entityVista, getAdjuntosGrupo, getGruposFactura, getGrupoFacturaPersistidoId, getGrupoFacturaDocumentoId, getGrupoDocumentoPrincipalDocumentoId } from '@/components/documental-v2/workspace-v2-utils';
import type { WorkspaceV2GrupoFactura } from '@/types/documental-v2-workspace';
import { RegularizarFacturaRecepcionModal } from './RegularizarFacturaRecepcionModal';
import type { RecepcionFacturaCompras } from '@/services/carga-segura';
import { cargarTemporalCompras, recuperarTemporalCompras, validarTemporalCompras, listarFacturasTempCompras, type ComprasTempResult } from "@/services/carga-segura";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FilePlus2, History, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Modal } from "@/components/ui/modal";
import { PreviewDocumento } from "@/components/common/PreviewDocumento";
import { OcrValidationModal, type OcrValidationFormState } from "@/components/ocr/OcrValidationModal";
import { OcrProcessingDialog, type OcrProcessingStep } from "@/components/ocr/OcrProcessingDialog";
import {
  DOCUMENTO_ADJUNTO_OPTIONS,
  DOCUMENTO_ALMACEN_ADJUNTO_OPTIONS,
  DOCUMENTO_PRINCIPAL_OPTIONS,
  getDocumentoSummary,
  getDocumentoVisualState,
  type DocumentoCargaOption,
} from "../../constants/documentos";
import { useExpediente } from "@/hooks/useExpedientes";
import { prevalidarDocumentoGuiado } from "@/services/carga-guiada";
import {
  crearCargaSeguraIdempotencyKey,
  subirDocumentoCargaSegura,
} from "@/services/carga-segura";
import { api } from "@/services/api";
import { getContexto } from "@/lib/auth-storage";
import { getFacturasPendientes, type FacturaPendienteValidacion } from "@/services/expedientes";
import { getOcrResultado } from "@/services/ocr-resultados";
import { buscarProveedoresCatalogo } from "@/services/ocr-procesamiento";
import {
  agregarArchivoComoVersion,
  actualizarDocumentoManual,
  getDocumentoArchivos,
  type DocumentoArchivoVersion,
} from "@/services/documentos";
import {
  confirmarFacturaManualConExpediente,
  confirmarOcrConExpediente,
  editarOcrResultado,
  procesarArchivoOcr,
  rechazarOcrResultado,
  type ProcesarOcrResultado,
} from "@/services/ocr-procesamiento";
import type { CargaGuiadaPayloadPreview, CargaGuiadaPrevalidacionResponse } from "@/types/carga-guiada";

function text(value: unknown, fallback = "") {
  if (value === null || value === undefined) return fallback;
  const normalized = String(value).trim();
  return normalized || fallback;
}

function descripcionAmigable(expediente: any) {
  const descripcion = text(expediente.descripcion, "");
  const descripcionTecnica = descripcion.toLowerCase();

  if (
    descripcion &&
    !descripcionTecnica.includes("expediente documental de prueba") &&
    !descripcionTecnica.includes("expediente creado desde ocr")
  ) {
    return descripcion;
  }

  const codigo = text(expediente.codigo_expediente ?? expediente.codigoExpediente, "");
  const clave = text(expediente.clave_principal ?? expediente.clavePrincipal, "");

  if (clave && !codigo) return "Factura directa";
  if (codigo.startsWith("05")) return "Orden de Producción";
  if (codigo.startsWith("03")) return "Centro de costo";

  return "";
}

type AccionCargaGuiada = DocumentoCargaOption & {
  grupo: "principal" | "adjunto";
};

type PrevalidacionExistenteUI = {
  documentoId?: string | number | null;
  archivoId?: string | number | null;
  expedienteId?: string | number | null;
  principalDocumentoId?: string | number | null;
  tipoDocumental?: string;
  estadoDocumento?: string;
};

type UploadYProcesarArgs = {
  accion: AccionCargaGuiada;
  file: File;
};

type OcrUploadRecovery = {
  archivoId: string;
  documentoId: string | null;
  filename: string;
  accion: AccionCargaGuiada;
  ocrPayload: Parameters<typeof procesarArchivoOcr>[1];
  uploadResponse: Record<string, unknown>;
};

type DocumentoVinculado = Record<string, any>;

// Informative projection only: memberships establish the group; the canonical relation establishes NI.
function proyectarGuiasNiCompras(
  grupos: WorkspaceV2GrupoFactura[], principalDocumentoId: number | null,
  facturaDocumentoId: number | null, documentos: DocumentoVinculado[],
) {
  const candidatos = grupos.filter(grupo => {
    const persistido = grupo.persistido as Record<string, unknown> | null | undefined;
    return persistido && persistido.estado !== 'anulado' &&
      Number(getGrupoFacturaDocumentoId(grupo)) === facturaDocumentoId &&
      Number(getGrupoDocumentoPrincipalDocumentoId(grupo)) === principalDocumentoId;
  });
  if (!principalDocumentoId || !facturaDocumentoId || candidatos.length !== 1)
    return { grupoFacturaId: null, estado: 'NO_ACREDITADO', parejas: [] };
  const grupo = candidatos[0];
  const grupoFacturaId = Number(getGrupoFacturaPersistidoId(grupo));
  if (!Number.isSafeInteger(grupoFacturaId) || grupoFacturaId <= 0)
    return { grupoFacturaId: null, estado: 'NO_ACREDITADO', parejas: [] };
  const miembros = getAdjuntosGrupo(grupo).filter(miembro => {
    const vista = entityVista<Record<string, any>>(miembro);
    const persistido = miembro.persistido as Record<string, unknown> | null | undefined;
    return vista.tipoRelacion === 'adjunto_guia' && persistido?.estado === 'activo' &&
      Number(persistido.grupoFacturaId) === grupoFacturaId;
  });
  const guiaIds = miembros.map(miembro => Number(entityVista<Record<string, any>>(miembro).documentoId));
  if (guiaIds.some(id => !Number.isSafeInteger(id) || id <= 0) || new Set(guiaIds).size !== guiaIds.length)
    return { grupoFacturaId, estado: 'NO_ACREDITADO', parejas: [] };
  const parejas = miembros.map(miembro => {
    const vista = entityVista<Record<string, any>>(miembro);
    const guiaId = Number(vista.documentoId);
    const documento = documentos.find(d => getDocumentoId(d) === guiaId);
    const original = vista.metadata?.compatibilidad?.documentoV1 ?? {};
    const guia = { ...original, ...documento, documentoId: guiaId, tipoDocumental: 'GUIA_REMISION' };
    const relacion = resolverGuiaNiDelGrupo(grupo, grupoFacturaId, guiaId);
    return { guia, relacion };
  });
  return { grupoFacturaId, estado: grupo.consultaGuiaNi === 'COMPLETA' ? 'COMPLETA' : 'NO_CONSULTADA', parejas };
}

type ExpedienteDocumentosResponse = {
  success?: boolean;
  data?: DocumentoVinculado[] | { data?: DocumentoVinculado[] };
};

function unwrapDocumentos(payload: ExpedienteDocumentosResponse | DocumentoVinculado[] | any): DocumentoVinculado[] {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.data?.data)) return payload.data.data;
  return [];
}

function pickDocValue(doc: DocumentoVinculado | undefined, keys: string[], fallback = "—") {
  if (!doc) return fallback;

  for (const key of keys) {
    const value = doc[key];
    if (value !== null && value !== undefined && String(value).trim() !== "") {
      return String(value);
    }
  }

  return fallback;
}

function getRelacion(doc: DocumentoVinculado) {
  return text(doc.tipo_relacion ?? doc.tipoRelacion ?? doc.relacion, "");
}

function normalizeDocumentoId(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;

  const normalized = Number(value);
  return Number.isFinite(normalized) && normalized > 0 ? normalized : null;
}

function getDocumentoBaseId(doc: DocumentoVinculado | null | undefined): number | null {
  if (!doc) return null;

  const ocr = doc.metadata?.ocr;
  const audit = Array.isArray(ocr?.audit) ? ocr.audit : [];
  const ultimoAudit = audit.length ? audit[audit.length - 1] : null;

  const candidatos = [
    doc.documentoBaseId,
    doc.documento_base_id,
    doc.documentoPrincipalId,
    doc.documento_principal_id,
    doc.metadata?.documentoBaseId,
    ocr?.metadata?.documentoBaseId,
    ocr?.contextoCarga?.documentoBaseId,
    ocr?.contextoValidacion?.documentoBaseId,
    ultimoAudit?.cambios?.metadata?.documentoBaseId,
    ultimoAudit?.cambios?.contextoValidacion?.documentoBaseId,
  ];

  for (const candidato of candidatos) {
    const id = normalizeDocumentoId(candidato);
    if (id !== null) return id;
  }

  return null;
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

function isTipoRelacionPrincipal(relacion: string) {
  return relacion.startsWith("principal_");
}

function isDocumentoPrincipalActivo(doc: DocumentoVinculado | null | undefined) {
  if (!doc) return false;
  return (
    doc.esPrincipal === true ||
    doc.es_principal === true ||
    String(doc.esPrincipal ?? "").toLowerCase() === "true" ||
    String(doc.es_principal ?? "").toLowerCase() === "true" ||
    String(doc.es_principal ?? "").toLowerCase() === "t"
  );
}

const ESTADO_VISUAL_PRIORIDAD: Record<string, number> = {
  error: 70,
  rechazado: 60,
  pendiente_validacion: 50,
  validado: 40,
  confirmado: 40,
  pendiente_ocr: 30,
  subido: 20,
  pendiente_carga: 10,
};

function getCreatedTime(doc: DocumentoVinculado) {
  const raw = String(doc.creado_en ?? doc.creadoEn ?? doc.createdAt ?? doc.actualizado_en ?? "");
  const time = raw ? new Date(raw.replace(" ", "T")).getTime() : 0;
  return Number.isFinite(time) ? time : 0;
}

function pickDocumentoPrincipalActual(
  documentos: DocumentoVinculado[],
) {
  const candidatos = documentos
    .filter(isDocumentoPrincipalActivo)
    .map((doc) => {
      const relacion = getRelacion(doc);
      const option =
        DOCUMENTO_PRINCIPAL_OPTIONS.find((item) => item.tipoRelacionSugerida === relacion) ??
        DOCUMENTO_PRINCIPAL_OPTIONS.find((item) => item.tipoEsperado === text(doc.tipo_documental ?? doc.tipoDocumental, "")) ??
        DOCUMENTO_PRINCIPAL_OPTIONS[0];
      const visual = getDocumentoVisualState(doc);
      const estado = String((visual as any).state ?? doc.estado ?? doc.archivo_estado ?? "");
      return {
        option,
        doc,
        relacion,
        prioridad: ESTADO_VISUAL_PRIORIDAD[estado] ?? 0,
        createdTime: getCreatedTime(doc),
      };
    })
    .filter(Boolean) as Array<{
      option: DocumentoCargaOption;
      doc: DocumentoVinculado;
      relacion: string;
      prioridad: number;
      createdTime: number;
    }>;

  if (!candidatos.length) return null;

  return candidatos.sort((a, b) => {
    if (b.prioridad !== a.prioridad) return b.prioridad - a.prioridad;
    return b.createdTime - a.createdTime;
  })[0];
}

function prevalidacionCargaMessage(resultado: CargaGuiadaPrevalidacionResponse) {
  const accion = String(resultado.accionSugerida ?? "");
  const motivo = String(resultado.motivo ?? "");
  const duplicado = resultado.duplicados?.[0];
  const principal = resultado.principalActivo;

  if (accion === "abrir_existente" || resultado.duplicadoArchivo || motivo.includes("DUPLICADO")) {
    return [
      "Este archivo ya fue cargado anteriormente. Puedes abrir el documento existente.",
      "No es necesario volver a adjuntarlo.",
    ].filter(Boolean).join("\n");
  }

  if (accion === "bloquear" && motivo === "PRINCIPAL_ACTIVO_EXISTENTE") {
    const tipoPrincipal = String(
      principal?.tipoDocumental ?? resultado.tipoEsperado ?? "",
    ).toUpperCase();

    const etiquetaPrincipal =
      tipoPrincipal === "OC"
        ? "Orden de Compra"
        : tipoPrincipal === "OS"
          ? "Orden de Servicio"
          : tipoPrincipal === "FACTURA"
            ? "Factura"
            : "documento";

    return [
      `Este expediente ya contiene una ${etiquetaPrincipal} principal activa.`,
      principal?.numero
        ? `${etiquetaPrincipal} actual: ${String(principal.numero)}.`
        : null,
      "El nuevo documento debe registrarse como una operación independiente antes de asociar facturas, guías u otros documentos.",
      "No se reemplazará automáticamente el documento existente.",
    ].filter(Boolean).join("\n");
  }

  if (resultado.codigoExpedienteCoincide === false || motivo === "CODIGO_EXPEDIENTE_NO_COINCIDE") {
    return [
      "El código detectado en el documento no coincide con el centro de costo seleccionado.",
      resultado.codigoExpedienteSeleccionado ? `Centro de costo seleccionado: ${resultado.codigoExpedienteSeleccionado}.` : null,
      resultado.codigoExpedienteDetectado ? `Código detectado en documento: ${resultado.codigoExpedienteDetectado}.` : null,
    ].filter(Boolean).join("\n");
  }

  if (accion === "vincular_existente") {
    return "El documento ya existe. La vinculación de existentes queda pendiente de contrato funcional.";
  }

  if (accion === "requiere_confirmacion") {
    return "La prevalidación requiere confirmación explícita. No se continuará automáticamente.";
  }

  return "La prevalidación no autorizó continuar con la carga.";
}

function toIdValue(value: unknown): string | number | null | undefined {
  if (typeof value === 'string' || typeof value === 'number') {
    return value;
  }

  if (value === null || value === undefined) {
    return value;
  }

  return undefined;
}

function getPrevalidacionExistente(
  resultado: CargaGuiadaPrevalidacionResponse,
): PrevalidacionExistenteUI | null {
  const identidades = new Set((resultado.duplicados ?? []).map(row => [row.documentoId, row.archivoId, row.expedienteId, row.principalDocumentoId].join(":")));
  if (identidades.size > 1) return null;
  const duplicado = resultado.duplicados?.[0];
  const documentoExistente =
    resultado.documentoExistente as Record<string, unknown> | null | undefined;
  const identidad = duplicado ?? documentoExistente;
  const documentoId = toIdValue(identidad?.documentoId ?? identidad?.documento_id ?? identidad?.id);
  const archivoId = toIdValue(identidad?.archivoId ?? identidad?.archivo_id);
  const expedienteId = toIdValue(identidad?.expedienteId ?? identidad?.expediente_id);

  if (!documentoId && !archivoId && !expedienteId) return null;

  const tipoDocumental = text(identidad?.tipoDocumental ?? identidad?.tipo_documental).toUpperCase();
  const estadoDocumento = text(identidad?.estadoDocumento ?? identidad?.estado).toLowerCase();
  const principalDocumentoId = identidad && Object.prototype.hasOwnProperty.call(identidad, "principalDocumentoId")
    ? toIdValue(identidad.principalDocumentoId)
    : (tipoDocumental === "OC" || tipoDocumental === "OS" ? documentoId : null);
  return { documentoId, archivoId, expedienteId, tipoDocumental, estadoDocumento, principalDocumentoId };
}

function accionesDuplicadoCompras(existente: PrevalidacionExistenteUI | null, principalId: unknown) {
  const factura = existente?.tipoDocumental === "FACTURA";
  const mismaOrden = String(existente?.principalDocumentoId) === String(principalId);
  const contextual = Boolean(existente?.expedienteId && existente?.principalDocumentoId);
  return {
    verPdf: Boolean(existente?.archivoId),
    verOrden: contextual && (!factura || !mismaOrden),
    continuar: Boolean(factura && ["pendiente_ocr", "pendiente_validacion"].includes(existente?.estadoDocumento ?? "") &&
      contextual && existente.documentoId && existente.archivoId),
    etiquetaVer: mismaOrden ? "Ver" : "Ver PDF",
  };
}

class PrevalidacionDetuvoCarga extends Error {
  existente: PrevalidacionExistenteUI | null;

  constructor(message: string, existente: PrevalidacionExistenteUI | null) {
    super(message);
    this.name = "PrevalidacionDetuvoCarga";
    this.existente = existente;
  }
}

function DocumentoExistenteResumen({
  documentos,
  option,
  onVerValidar,
  onVerVersiones,
  mostrarContenido = true,
}: {
  documentos?: DocumentoVinculado[];
  option: DocumentoCargaOption;
  onVerValidar?: (doc: DocumentoVinculado) => void;
  onVerVersiones?: (doc: DocumentoVinculado) => void;
  mostrarContenido?: boolean;
}) {
  const principal = documentos?.[0];
  const total = documentos?.length ?? 0;

  if (!principal || !mostrarContenido) {
    const visual = getDocumentoVisualState(null);
    return (
      <div className={`mt-3 rounded-lg border border-dashed px-3 py-2 text-xs ${visual.className}`}>
        <div className="font-medium text-muted-foreground">
          {mostrarContenido ? visual.label : "Disponible para carga"}
        </div>
        {!mostrarContenido && total > 0 ? (
          <div className="mt-1 text-[11px] text-muted-foreground">
            Tiene {total} documento{total > 1 ? "s" : ""} histórico{total > 1 ? "s" : ""}. No se muestra como principal activo.
          </div>
        ) : null}
      </div>
    );
  }

  const visual = getDocumentoVisualState(principal);
  const summary = getDocumentoSummary(principal, option);

  return (
    <div className={`mt-3 rounded-lg border px-3 py-2 text-xs ${visual.className}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-semibold text-foreground">{summary.title}</div>
          <div className="mt-1 truncate text-muted-foreground">{summary.providerLine}</div>
          {summary.details ? (
            <div className="mt-1 text-muted-foreground">{summary.details}</div>
          ) : null}
        </div>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] ${visual.badgeClassName}`}>
          {visual.label}
        </span>
      </div>

      <div className="mt-2 border-t pt-2 text-[11px] text-muted-foreground">
        {summary.archivo ? <div className="truncate">Archivo: {summary.archivo}</div> : null}
        {summary.archivoId ? <div>Archivo ID: {summary.archivoId}</div> : null}
      </div>

      <div
        className={`mt-2 grid gap-2 ${
          isOcosPrincipalOption(option) ? "sm:grid-cols-1" : "sm:grid-cols-2"
        }`}
      >
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 text-xs"
          onClick={() => onVerValidar?.(principal)}
        >
          {isDocumentoConfirmado(principal) ? "Ver" : "Ver / Validar"}
        </Button>
      </div>
    </div>
  );
}


function DocumentoAdjuntoRelacionResumen({
  documentos,
  option,
  onVerValidar,
  onVerVersiones,
}: {
  documentos?: DocumentoVinculado[];
  option: DocumentoCargaOption;
  onVerValidar?: (doc: DocumentoVinculado) => void;
  onVerVersiones?: (doc: DocumentoVinculado) => void;
}) {
  const ordenados = ordenarDocumentosPorFecha(documentos ?? []);
  const total = ordenados.length;

  if (!total) {
    const visual = getDocumentoVisualState(null);
    return (
      <div className={`mt-3 rounded-lg border border-dashed px-3 py-2 text-xs ${visual.className}`}>
        <div className="font-medium text-muted-foreground">Pendiente de carga</div>
        <div className="mt-1 text-[11px] text-muted-foreground">
          Se vinculará como {option.tipoRelacionSugerida}; no reemplaza el documento principal.
        </div>
      </div>
    );
  }

  return (
    <div className="mt-3 space-y-2">
      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span>
          {total} adjunto{total > 1 ? "s" : ""} confirmado{total > 1 ? "s" : ""}
        </span>
        <span className="rounded-full border px-2 py-0.5 text-[10px]">
          No principal
        </span>
      </div>

      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
        {ordenados.map((doc) => {
          const visual = getDocumentoVisualState(doc);
          const summary = getDocumentoSummary(doc, option);
          const key = String(doc.documento_id ?? doc.documentoId ?? doc.archivo_id ?? summary.displayName);

          return (
            <div key={key} className={`rounded-lg border px-3 py-2 text-xs ${visual.className}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-foreground">{summary.title}</div>
                  <div className="mt-1 truncate text-muted-foreground">{summary.providerLine}</div>
                  {summary.details ? (
                    <div className="mt-1 text-muted-foreground">{summary.details}</div>
                  ) : null}
                </div>
                <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] ${visual.badgeClassName}`}>
                  {visual.label}
                </span>
              </div>

              <div className="mt-2 border-t pt-2 text-[11px] text-muted-foreground">
                {summary.archivo ? <div className="truncate">Archivo: {summary.archivo}</div> : null}
                {summary.archivoId ? <div>Archivo ID: {summary.archivoId}</div> : null}
                <div>Relación: {option.tipoRelacionSugerida}</div>
              </div>

              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => onVerValidar?.(doc)}
                >
                  {isDocumentoConfirmado(doc) ? "Ver" : "Ver / Validar"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => onVerVersiones?.(doc)}
                >
                  <History className="h-3.5 w-3.5" />
                  Versiones
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}


function formatMontoHumano(value: unknown, moneda: unknown) {
  const numero = Number(String(value ?? "").replace(/,/g, ""));
  if (!Number.isFinite(numero)) return "";

  const codigoMoneda = text(moneda, "").toUpperCase();
  const prefijo =
    codigoMoneda === "SOLES" || codigoMoneda === "PEN"
      ? "S/"
      : codigoMoneda === "USD" || codigoMoneda === "DOLARES"
        ? "US$"
        : codigoMoneda
          ? `${codigoMoneda} `
          : "";

  return `${prefijo} ${numero.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`.trim();
}

function formatFechaHumana(value: unknown) {
  const raw = text(value, "");
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : raw;
}

function DocumentoHumanoCard({
  doc,
  option,
  onVer,
  onValidar,
  onEditar,
  onVersiones,
  readOnly = false,
}: {
  doc: DocumentoVinculado;
  option: DocumentoCargaOption;
  onVer: (doc: DocumentoVinculado) => void;
  onValidar?: (doc: DocumentoVinculado) => void;
  onEditar?: (doc: DocumentoVinculado) => void;
  onVersiones?: (doc: DocumentoVinculado) => void;
  readOnly?: boolean;
}) {
  const visual = getDocumentoVisualState(doc);
  const summary = getDocumentoSummary(doc, option);
  const proveedor = pickDocValue(doc, ["razon_social_emisor", "razonSocialEmisor"], "");
  const ruc = pickDocValue(doc, ["ruc_emisor", "rucEmisor"], "");
  const monto = formatMontoHumano(doc.monto_total ?? doc.montoTotal, doc.moneda);
  const fecha = formatFechaHumana(doc.fecha_emision ?? doc.fechaEmision);
  const detalle = [monto, fecha].filter(Boolean).join(" · ");
  const tituloLimpio = summary.title
  .replace(
    /^(FACTURA|GUIA_REMISION|GUIA|GUÍA|NOTA_INGRESO|NOTA INGRESO|TRANSFERENCIA|DETRACCION|DETRACCIÓN)\s*[·-]?\s*/i,
    "",
  )
  .trim();

  return (
    <div className="rounded-xl border bg-background p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-semibold text-foreground">
            {tituloLimpio || summary.title}
          </div>
          {proveedor ? (
            <div
              className="mt-1 line-clamp-2 break-words text-sm text-muted-foreground"
              title={proveedor}
            >
              {proveedor}
            </div>
          ) : null}
          {ruc ? <div className="mt-1 text-xs text-muted-foreground">RUC {ruc}</div> : null}
          {detalle ? (
            <div className="mt-1 text-sm text-muted-foreground">{detalle}</div>
          ) : summary.details ? (
            <div className="mt-1 text-sm text-muted-foreground">{summary.details}</div>
          ) : null}
        </div>
        <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs ${visual.badgeClassName}`}>
          {visual.label}
        </span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => onVer(doc)}>
          Ver
        </Button>
        {!readOnly && (isOcosPrincipalOption(option) || isFacturaOption(option)) ? (
          isDocumentoConfirmado(doc) ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onEditar?.(doc)}
            >
              Editar
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onValidar?.(doc)}
            >
              Validar
            </Button>
          )
        ) : null}
      </div>
    </div>
  );
}

function FacturaPendienteCard({ pendiente, readOnly, loading, onValidar, onVer, onVersion }: {
  pendiente: FacturaPendienteValidacion;
  readOnly: boolean;
  loading: boolean;
  onValidar: () => void;
  onVer: () => void;
  onVersion: () => void;
}) {
  const tieneOcr = pendiente.accionSugerida === "VALIDAR_OCR";
  return (
    <div className="rounded-xl border bg-background p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="break-words font-semibold">{pendiente.filename}</div>
          {pendiente.fechaCarga ? (
            <div className="mt-1 text-xs text-muted-foreground">
              Cargado: {formatFechaHumana(pendiente.fechaCarga)}
            </div>
          ) : null}
        </div>
        <span className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground">
          {pendiente.accionSugerida === "AGREGAR_VERSION" ? "Posible copia de factura confirmada" : tieneOcr ? "OCR pendiente de confirmación" : "Sin resultado OCR"}
        </span>
      </div>
      <div className="mt-4 space-y-2">
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={loading} onClick={onVer}>Ver</Button>
          <Button type="button" variant="outline" size="sm" disabled={readOnly || loading}
            onClick={pendiente.accionSugerida === "AGREGAR_VERSION" ? onVersion : onValidar}>
            {pendiente.accionSugerida === "AGREGAR_VERSION" ? "Agregar versión" : "Continuar registro"}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {readOnly
            ? "Vista de solo lectura."
            : pendiente.accionSugerida === "AGREGAR_VERSION"
              ? "Revisa la copia antes de agregarla como versión de la factura existente."
            : tieneOcr
              ? "Revisa los datos y el PDF ya guardados."
              : "Completa manualmente los datos de la factura sobre el PDF ya guardado."}
          {" "}El PDF ya está guardado; no vuelvas a cargarlo.
        </p>
      </div>
    </div>
  );
}

type VersionesDocumentoModalState = {
  documentoId: string;
  titulo: string;
  contextoLabel: string;
  archivos: DocumentoArchivoVersion[];
};

export function VersionesDocumentoModal({
  state,
  loading,
  error,
  onClose,
  onPreview,
}: {
  state: VersionesDocumentoModalState | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onPreview: (archivoId: number | string) => void;
}) {
  const archivos = state?.archivos ?? [];

  return (
    <Modal
      isOpen={Boolean(state)}
      onClose={onClose}
      className="mx-4 max-w-5xl p-5 md:p-6"
    >
      <div className="space-y-4">
        <div className="pr-10">
          <div className="mb-2 inline-flex rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300">
           {state?.contextoLabel ?? "Documento"}
          </div>
          <div className="flex items-center gap-2 text-lg font-semibold">
            <History className="h-5 w-5" />
            Historial de versiones
          </div>
          <div className="mt-1 text-sm text-muted-foreground">
            Documento {state?.documentoId ?? "—"} · {state?.titulo ?? "Documento"}
          </div>
        </div>

        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : archivos.length ? (
          <div className="max-h-[60vh] overflow-y-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-background text-xs uppercase text-muted-foreground">
                <tr className="border-b">
                  <th className="px-3 py-2 text-left">Versión</th>
                  <th className="px-3 py-2 text-left">Archivo</th>
                  <th className="px-3 py-2 text-left">Tipo</th>
                  <th className="px-3 py-2 text-left">Estado</th>
                  <th className="px-3 py-2 text-left">Fecha</th>
                  <th className="px-3 py-2 text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {archivos.map((archivo) => {
                  const actual = archivo.es_version_actual === true || String(archivo.es_version_actual).toLowerCase() === "t";
                  return (
                    <tr key={archivo.id} className="border-b last:border-b-0">
                      <td className="px-3 py-2 align-top">
                        <div className="font-medium">v{archivo.version ?? "—"}</div>
                        <div className="text-xs text-muted-foreground">ID {archivo.id}</div>
                        {actual ? (
                          <span className="mt-1 inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                            Actual
                          </span>
                        ) : null}
                      </td>
                      <td className="max-w-[260px] px-3 py-2 align-top">
                        <div className="truncate font-medium">{archivo.nombre_archivo ?? "Archivo"}</div>
                        <div className="truncate text-xs text-muted-foreground">{archivo.storage_key ?? archivo.ruta_archivo ?? "—"}</div>
                      </td>
                      <td className="px-3 py-2 align-top">{archivo.tipo_version ?? "—"}</td>
                      <td className="px-3 py-2 align-top">
                        <div>{archivo.estado ?? "—"}</div>
                        {archivo.ocr_estado ? <div className="text-xs text-muted-foreground">OCR: {archivo.ocr_estado}</div> : null}
                      </td>
                      <td className="px-3 py-2 align-top text-xs text-muted-foreground">
                        {formatFechaVersion(archivo.creado_en)}
                      </td>
                      <td className="px-3 py-2 text-right align-top">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs"
                          onClick={() => onPreview(archivo.id)}
                        >
                          Ver
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
            No hay versiones registradas para este documento.
          </div>
        )}

        <div className="flex justify-end">
          <Button type="button" variant="outline" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      </div>
    </Modal>
  );
}

const RUC_COMPRADOR_POR_EMPRESA: Record<string, string> = {
  BBTEC: "20299922821",
  BBTI: "20565747356",
  CIMA: "20613521004",
  TARMA: "20614307197",
  HUANCA: "20612122416",
  KIMBIRI: "20609856140",
};

function getRucComprador(expediente: any, empresa: string) {
  return text(
    expediente?.rucComprador ??
      expediente?.ruc_comprador ??
      expediente?.clienteDestinoRuc ??
      expediente?.cliente_destino_ruc ??
      expediente?.ruc ??
      RUC_COMPRADOR_POR_EMPRESA[empresa],
    "",
  );
}

function getArchivoId(source: Record<string, unknown> | null | undefined) {
  const value =
    source?.archivoId ??
    source?.archivo_id ??
    source?.id;

  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

function getDocumentoId(
  source: Record<string, unknown> | null | undefined,
): number | null {
  const value =
    source?.documentoId ??
    source?.documento_id ??
    source?.id;

  if (value === null || value === undefined || value === "") return null;

  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function getDocumentoPrincipalLabel(
  source: Record<string, unknown> | null | undefined,
): string {
  const tipo = text(
    source?.tipoDocumental ??
      source?.tipo_documental ??
      source?.tipo ??
      source?.tipoPrincipal,
    "Documento principal",
  );
  const serie = text(
    source?.serie ??
      source?.serieDocumento ??
      source?.serie_documento,
    "",
  );
  const numero = text(
    source?.numero ??
      source?.numeroDocumento ??
      source?.numero_documento ??
      source?.codigoDocumento ??
      source?.codigo_documento,
    "",
  );

  const identidad = [serie, numero].filter(Boolean).join("-");
  return identidad ? `${tipo} ${identidad}` : tipo;
}

function formatFechaVersion(value: unknown) {
  const raw = text(value, "");
  if (!raw) return "—";
  const date = new Date(raw.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleString("es-PE", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function parseRecordLocal(value: unknown): Record<string, unknown> | null {
  if (!value) return null;
  if (typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

function isDocumentoConfirmado(doc: DocumentoVinculado | null | undefined) {
  const estado = text(doc?.estado ?? doc?.documento_estado ?? doc?.ocr_estado, "").toLowerCase();
  return estado === "confirmado" || estado === "validado";
}

function isOcosPrincipalOption(option: DocumentoCargaOption) {
  return (
    option.tipoRelacionSugerida === "principal_oc" ||
    option.tipoRelacionSugerida === "principal_os"
  );
}

function isFacturaOption(option: DocumentoCargaOption) {
  return option.tipoRelacionSugerida === "adjunto_factura";
}

function buildResultadoLecturaDesdeDocumento(
  doc: DocumentoVinculado,
  option: DocumentoCargaOption,
  accion: AccionCargaGuiada,
  archivoId: string,
): ProcesarOcrResultado {
  const metadataDocumento = parseRecordLocal(doc.metadata) ?? {};
  const ocrMetadata = parseRecordLocal((metadataDocumento.ocr as Record<string, unknown> | undefined)?.metadata) ?? {};
  const metadata = {
    ...ocrMetadata,
    tipoDocumental: text(doc.tipo_documental ?? doc.tipoDocumental ?? ocrMetadata.tipoDocumental, option.tipoEsperado),
    clienteAbreviatura: text(doc.cliente_abreviatura ?? doc.clienteAbreviatura ?? ocrMetadata.clienteAbreviatura, ""),
    serie: text(doc.serie ?? ocrMetadata.serie, ""),
    numero: text(doc.numero ?? ocrMetadata.numero, ""),
    fechaEmision: text(doc.fecha_emision ?? doc.fechaEmision ?? ocrMetadata.fechaEmision, ""),
    proveedor: text(doc.razon_social_emisor ?? doc.razonSocialEmisor ?? ocrMetadata.proveedor ?? ocrMetadata.razonSocial, ""),
    razonSocial: text(doc.razon_social_emisor ?? doc.razonSocialEmisor ?? ocrMetadata.razonSocial ?? ocrMetadata.proveedor, ""),
    rucEmisor: text(doc.ruc_emisor ?? doc.rucEmisor ?? ocrMetadata.rucEmisor ?? ocrMetadata.ruc, ""),
    rucProveedor: text(doc.ruc_emisor ?? doc.rucEmisor ?? ocrMetadata.rucProveedor ?? ocrMetadata.ruc, ""),
    rucComprador: text(ocrMetadata.rucComprador ?? doc.ruc_comprador ?? doc.rucComprador, ""),
    montoTotal: text(doc.monto_total ?? doc.montoTotal ?? ocrMetadata.montoTotal, ""),
    moneda: text(doc.moneda ?? ocrMetadata.moneda, ""),
    cotizacion: text(ocrMetadata.cotizacion, ""),
    codigoExpediente: text(ocrMetadata.codigoExpediente, ""),
    claveDocumental: text(doc.clave_documental ?? doc.claveDocumental ?? ocrMetadata.claveDocumental, ""),
    archivo: {
      filename: text(doc.nombre_archivo ?? doc.nombreArchivo ?? doc.filename, "Documento existente"),
      storageProvider: text(doc.storage_provider ?? doc.storageProvider, "r2"),
      storageBucket: text(doc.storage_bucket ?? doc.storageBucket, ""),
      storageKey: text(doc.storage_key ?? doc.storageKey, ""),
    },
    contextoCarga: {
      origen: "COMPRAS_EDITAR_VER_SOLO_LECTURA",
      grupo: accion.grupo,
      accion: accion.label,
      archivoId,
      filename: text(doc.nombre_archivo ?? doc.nombreArchivo ?? doc.filename, "Documento existente"),
      tipoEsperado: option.tipoEsperado,
      tipoRelacionSugerida: option.tipoRelacionSugerida,
    },
  };

  return {
    ok: true,
    documentoId: doc.documento_id ?? doc.documentoId,
    archivoId,
    tipoDocumental: text(doc.tipo_documental ?? doc.tipoDocumental, option.tipoEsperado),
    estado: text(doc.estado, "confirmado"),
    claveDocumental: text(doc.clave_documental ?? doc.claveDocumental, ""),
    tipoRelacionSugerida: option.tipoRelacionSugerida,
    metadata,
    contextoCarga: metadata.contextoCarga as Record<string, unknown>,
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

function getTipoRelacionResultado(resultado: Record<string, unknown> | null, accion: AccionCargaGuiada | null) {
  return text(
    accion?.tipoRelacionSugerida ??
      resultado?.tipoRelacionSugerida ??
      getRecordValue(resultado, ["contextoCarga", "tipoRelacionSugerida"]) ??
      getRecordValue(resultado, ["metadata", "contextoCarga", "tipoRelacionSugerida"]),
    "adjunto_otro",
  );
}

function isRelacionPrincipal(tipoRelacion: string) {
  return isTipoRelacionPrincipal(tipoRelacion);
}

function normalizeTipoDocumentalParaBackend(tipoDocumental: string) {
  const tipo = String(tipoDocumental || "").trim().toUpperCase();

  if (tipo === "GUIA" || tipo === "GUÍA") return "GUIA_REMISION";

  return tipo;
}

function getTipoRelacionPorTipoDocumental(
  tipoDocumental: string,
  grupo: AccionCargaGuiada["grupo"] | undefined,
  fallback: string,
) {
  const tipo = normalizeTipoDocumentalParaBackend(tipoDocumental);
  const isPrincipal = grupo === "principal" || isRelacionPrincipal(fallback);

  if (isPrincipal) {
    if (tipo === "OC") return "principal_oc";
    if (tipo === "OS") return "principal_os";
    if (tipo === "FACTURA") return "principal_factura";
    return fallback || "principal_factura";
  }

  if (tipo === "FACTURA") return "adjunto_factura";
  if (tipo === "GUIA_REMISION") return "adjunto_guia";
  if (tipo === "NOTA_INGRESO") return "adjunto_nota_ingreso";
  if (tipo === "RECIBO_HONORARIO") return "adjunto_recibo_honorario";
  if (tipo === "TRANSFERENCIA") return "adjunto_transferencia";
  if (tipo === "DETRACCION") return "adjunto_detraccion";

  return fallback || "adjunto_otro";
}

function tienePrincipalActivo(documentos?: DocumentoVinculado[]) {
  return Boolean(documentos?.some(isDocumentoPrincipalActivo));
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
    documentoBaseId?: number | null;
  },
) {
  const tipo = normalizeTipoDocumentalParaBackend(String(form.tipoDocumental || ""));
  const codigoExpediente = emptyToUndefined(form.codigoExpediente) ?? emptyToUndefined(context.codigoExpediente);
  const rucComprador = emptyToUndefined(form.rucComprador) ?? emptyToUndefined(context.rucComprador);
  const rucEmisor = emptyToUndefined(form.rucEmisor);
  const rucProveedor = emptyToUndefined(form.rucProveedor) ?? rucEmisor;
  const razonSocial = emptyToUndefined(form.razonSocial);
  const proveedor = emptyToUndefined(form.proveedor) ?? razonSocial;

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
    claveDocumental: emptyToUndefined(form.claveDocumental),
    documentoRelacionado: emptyToUndefined(form.documentoRelacionado),
    contextoValidacion: {
      origen: "COMPRAS_EDITAR_MODAL",
      expedienteId: context.expedienteId,
      codigoExpediente,
      tipoRelacionSugerida: context.tipoRelacion,
      documentoBaseId: context.documentoBaseId ?? null,
      confirmadoDesde: "compras_editar",
    },
  };
}

function buildResultadoConContexto(
  resultado: ProcesarOcrResultado,
  accion: AccionCargaGuiada,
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
    tipoRelacionSugerida: accion.tipoRelacionSugerida,
    contextoCarga: {
      origen: "COMPRAS_EDITAR_UPLOAD",
      grupo: accion.grupo,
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
        origen: "COMPRAS_EDITAR_UPLOAD",
        grupo: accion.grupo,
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

import { principalHref, selectPrincipal } from "@/lib/compras-principal";

export function CompraExpedienteEditor({
  id,
  modoSoloLectura = false,
}: {
  id: string | number;
  modoSoloLectura?: boolean;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedReturnTo = searchParams.get("returnTo");
  const returnTo = requestedReturnTo && /^\/compras(?:[/?]|$)/.test(requestedReturnTo) ? requestedReturnTo : "/compras";
  const { data: expediente, isLoading, error } = useExpediente(id);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const regularizacionRef = useRef<{documentoBaseId:number;recepcion:RecepcionFacturaCompras}|null>(null);
  const [regularizacionContexto, setRegularizacionContexto] = useState<number|null>(null);
  const [modalAbierto, setModalAbierto] = useState(false);
  const versionPendienteEnCursoRef = useRef(false);
  const [versionPendienteEnCurso, setVersionPendienteEnCurso] = useState(false);
  const [pendienteOcrAbierto, setPendienteOcrAbierto] = useState<{
    fila: FacturaPendienteValidacion;
    expedienteId: string | number;
    principalId: number;
  } | null>(null);
  const [pendienteManualAbierto, setPendienteManualAbierto] = useState<{
    fila: FacturaPendienteValidacion;
    expedienteId: string | number;
    principalId: number;
  } | null>(null);
  const [abriendoPendiente, setAbriendoPendiente] = useState(false);
  const aperturaPendienteRef = useRef(0);
  const aperturaEnCursoRef = useRef(false);

  const [modalSoloLectura, setModalSoloLectura] = useState(false);
  const [resultadoModal, setResultadoModal] = useState<ProcesarOcrResultado | null>(null);
  const [accionActual, setAccionActual] = useState<AccionCargaGuiada | null>(null);
  const [mensajeValidacion, setMensajeValidacion] = useState<string | null>(null);
  const [prevalidacionExistente, setPrevalidacionExistente] = useState<PrevalidacionExistenteUI | null>(null);
  const [processingStep, setProcessingStep] = useState<OcrProcessingStep>("idle");
  const [processingFileName, setProcessingFileName] = useState<string | null>(null);
  const [processingError, setProcessingError] = useState<string | null>(null);
  const [ocrUploadRecovery, setOcrUploadRecovery] = useState<OcrUploadRecovery | null>(null);
  const ocrUploadRecoveryRef = useRef<OcrUploadRecovery | null>(null);
  const [versionesModal, setVersionesModal] = useState<VersionesDocumentoModalState | null>(null);
  const [versionesLoading, setVersionesLoading] = useState(false);
  const [previewDuplicadoArchivoId, setPreviewDuplicadoArchivoId] = useState<number | string | null>(null);
  const [versionesError, setVersionesError] = useState<string | null>(null);
  const [edicionOcos, setEdicionOcos] = useState<{
    doc: DocumentoVinculado;
    option: DocumentoCargaOption;
    documentoId: string;
    archivoId: string;
    ocrResultadoId: string | null;
    numero: string;
    fechaEmision: string;
    proveedor: string;
    rucEmisor: string;
    montoTotal: string;
    moneda: string;
    cotizacion: string;
    saving: boolean;
    error: string | null;
  } | null>(null);
  const [edicionFactura, setEdicionFactura] = useState<{
    doc: DocumentoVinculado;
    option: DocumentoCargaOption;
    documentoId: string;
    archivoId: string;
    ocrResultadoId: string;
    numero: string;
    serie: string;
    fechaEmision: string;
    proveedor: string;
    rucEmisor: string;
    montoTotal: string;
    moneda: string;
    saving: boolean;
    error: string | null;
  } | null>(null);

  const documentosQuery = useQuery({
    queryKey: ["expediente-documentos", String(id)],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data } = await api.get(`/expedientes/${id}/documentos`);
      return unwrapDocumentos(data);
    },
  });

  const comprasWorkspaceQuery = useQuery({
    queryKey: ["compras-workspace-v2", String(id)],
    enabled: Boolean(id),
    queryFn: () => getWorkspaceDocumentalV2(id),
  });
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: ["compras-workspace-v2", String(id)] });
  }, [documentosQuery.dataUpdatedAt, id, queryClient]);

  const documentosPrincipales = useMemo(
    () =>
      (documentosQuery.data ?? [])
        .filter(isDocumentoPrincipalActivo)
        .filter((doc) => {
          const tipo = text(
            doc.tipo_documental ?? doc.tipoDocumental,
            "",
          ).toUpperCase();
          return tipo === "OC" || tipo === "OS";
        }),
    [documentosQuery.data],
  );

  const principalIdParam = searchParams.get("principalId");
  const principalIdSeleccionado = principalIdParam
    ? Number(principalIdParam)
    : null;

  const principalSelection = useMemo(
    () => selectPrincipal(documentosPrincipales, principalIdParam, getDocumentoId),
    [documentosPrincipales, principalIdParam],
  );
  const principalSeleccionado = principalSelection.selected;

  const principalPendientesId = getDocumentoId(principalSeleccionado);
  const authTemp = getContexto();
  const tempScopeKey = [authTemp?.sub, authTemp?.workspaceId, authTemp?.empresa, authTemp?.clienteDestinoId].join(':');
  const tempScopeRef = useRef(tempScopeKey);
  tempScopeRef.current = tempScopeKey;
  const contextoPendienteRef = useRef({ expedienteId: String(id), principalId: principalPendientesId, readOnly: modoSoloLectura });
  contextoPendienteRef.current = { expedienteId: String(id), principalId: principalPendientesId, readOnly: modoSoloLectura };
  useEffect(() => {
    return () => { aperturaPendienteRef.current += 1; aperturaEnCursoRef.current = false; };
  }, [id, principalPendientesId, modoSoloLectura]);
  useEffect(() => {
    setAbriendoPendiente(false);
    if (pendienteOcrAbierto && (String(pendienteOcrAbierto.expedienteId) !== String(id) ||
        pendienteOcrAbierto.principalId !== principalPendientesId || modoSoloLectura)) {
      setModalAbierto(false);
      setPendienteOcrAbierto(null);
    }
    if (pendienteManualAbierto && (String(pendienteManualAbierto.expedienteId) !== String(id) ||
        pendienteManualAbierto.principalId !== principalPendientesId || modoSoloLectura)) {
      setModalAbierto(false);
      setPendienteManualAbierto(null);
    }
  }, [id, principalPendientesId, modoSoloLectura, pendienteOcrAbierto, pendienteManualAbierto]);

  const abrirFacturaTemp = async (tempId?: number) => {
    if (modoSoloLectura || !principalPendientesId || aperturaEnCursoRef.current) return;
    const request = ++aperturaPendienteRef.current;
    const principal = principalPendientesId;
    const scope = tempScopeKey;
    aperturaEnCursoRef.current = true;
    setAbriendoPendiente(true);
    try {
      const temp = await recuperarTemporalCompras({ tipoDocumental: 'FACTURA', expedienteId: Number(id), documentoBaseId: Number(principal) }, tempId);
      if (request !== aperturaPendienteRef.current || tempScopeRef.current !== scope || contextoPendienteRef.current.principalId !== principal || contextoPendienteRef.current.readOnly) return;
      if (!temp) { setMensajeValidacion('No hay una referencia local histórica recuperable.'); return; }
      if (temp.documentalResult) { setMensajeValidacion('Esta factura ya fue confirmada. Actualiza los documentos.'); return; }
      const option = DOCUMENTO_ADJUNTO_OPTIONS.find(o => o.tipoEsperado === 'FACTURA');
      if (!option) return;
      setAccionActual({ ...option, grupo: 'adjunto' });
      setPendienteManualAbierto(null); setPendienteOcrAbierto(null); setModalSoloLectura(false);
      setResultadoModal(temp); setModalAbierto(true);
    } catch (error) {
      if (request === aperturaPendienteRef.current) setMensajeValidacion(error instanceof Error ? error.message : 'No se pudo recuperar la factura');
    } finally {
      if (request === aperturaPendienteRef.current) { aperturaEnCursoRef.current = false; setAbriendoPendiente(false); }
    }
  };
  useEffect(() => {
    const context = (resultadoModal as any)?.comprasFactura;
    if (modalAbierto && context && (context.expedienteId !== Number(id) || context.documentoBaseId !== Number(principalPendientesId) || modoSoloLectura)) {
      setModalAbierto(false); setResultadoModal(null); setAccionActual(null);
    }
  }, [id, principalPendientesId, modoSoloLectura, modalAbierto, resultadoModal]);
  const temporalesFacturaQuery = useQuery({
    queryKey: ['compras-facturas-temp', tempScopeKey, String(id), principalPendientesId],
    enabled: Boolean(principalPendientesId) && !modoSoloLectura && Boolean(principalSeleccionado && isDocumentoConfirmado(principalSeleccionado)),
    placeholderData: undefined,
    queryFn: () => listarFacturasTempCompras({ tipoDocumental: 'FACTURA', expedienteId: Number(id), documentoBaseId: Number(principalPendientesId) }),
    refetchOnMount: 'always',
  });
  useEffect(() => {
    if (!modalAbierto) void queryClient.invalidateQueries({ queryKey: ['compras-facturas-temp', tempScopeKey, String(id), principalPendientesId] });
  }, [modalAbierto, documentosQuery.dataUpdatedAt, tempScopeKey, id, principalPendientesId, queryClient]);

  const facturasPendientesQuery = useQuery({
    queryKey: ["compras-facturas-pendientes", String(id), principalPendientesId],
    enabled: Boolean(principalPendientesId),
    queryFn: () => getFacturasPendientes(id, principalPendientesId!),
    placeholderData: undefined,
    refetchOnMount: "always",
  });
  useEffect(() => {
    if (principalPendientesId) {
      void queryClient.invalidateQueries({
        queryKey: ["compras-facturas-pendientes", String(id), principalPendientesId],
      });
    }
  }, [documentosQuery.dataUpdatedAt, id, principalPendientesId, queryClient]);
  const pendientesContexto = facturasPendientesQuery.data;
  const facturasPendientes = !facturasPendientesQuery.isError && principalPendientesId &&
    String(pendientesContexto?.contexto?.expedienteId) === String(id) &&
    pendientesContexto?.contexto?.principalId === principalPendientesId
      ? pendientesContexto.data : [];

  const documentosAdjuntos = useMemo(
    () =>
      (documentosQuery.data ?? []).filter(
        (doc) => !isDocumentoPrincipalActivo(doc),
      ),
    [documentosQuery.data],
  );

  const documentosDelPrincipalSeleccionado = useMemo(() => {
    const principalId = getDocumentoId(principalSeleccionado);
    if (!principalId) return [];

    return documentosAdjuntos.filter(
      (doc) => getDocumentoBaseId(doc) === principalId,
    );
  }, [documentosAdjuntos, principalSeleccionado]);

  const documentosSinPrincipal = useMemo(
    () =>
      documentosAdjuntos.filter(
        (doc) => getDocumentoBaseId(doc) === null,
      ),
    [documentosAdjuntos],
  );

  const documentosPorRelacion = useMemo(
    () => getDocumentosPorRelacion(documentosDelPrincipalSeleccionado),
    [documentosDelPrincipalSeleccionado],
  );

  const documentosSinPrincipalPorRelacion = useMemo(
    () => getDocumentosPorRelacion(documentosSinPrincipal),
    [documentosSinPrincipal],
  );


  const seleccionPrincipalRequerida =
    documentosPrincipales.length > 1 && !principalSeleccionado;

  const accionesDuplicado = accionesDuplicadoCompras(prevalidacionExistente, principalPendientesId);

  const principalActual = useMemo(() => {
    if (!principalSeleccionado) return null;

    const relacion = getRelacion(principalSeleccionado);
    const option =
      DOCUMENTO_PRINCIPAL_OPTIONS.find(
        (item) => item.tipoRelacionSugerida === relacion,
      ) ??
      DOCUMENTO_PRINCIPAL_OPTIONS.find(
        (item) =>
          item.tipoEsperado ===
          text(
            principalSeleccionado.tipo_documental ??
              principalSeleccionado.tipoDocumental,
            "",
          ),
      ) ??
      DOCUMENTO_PRINCIPAL_OPTIONS[0];

    return { option, doc: principalSeleccionado, relacion };
  }, [principalSeleccionado]);

  const principalActualRelacion =
    principalActual?.relacion ??
    principalActual?.option.tipoRelacionSugerida ??
    "";
  
  const principalProveedorRuc =
    principalSeleccionado?.rucProveedor ??
    principalSeleccionado?.ruc_proveedor ??
    principalSeleccionado?.rucEmisor ??
    principalSeleccionado?.ruc_emisor ??
    undefined;

  const principalProveedorNombre =
    principalSeleccionado?.razonSocialProveedor ??
    principalSeleccionado?.razon_social_proveedor ??
    principalSeleccionado?.razonSocialEmisor ??
    principalSeleccionado?.razon_social_emisor ??
    undefined;

  async function recuperarOcrTardioDesdeUpload(
    recovery: OcrUploadRecovery,
  ): Promise<ProcesarOcrResultado | null> {
    if (!recovery.documentoId) {
      return null;
    }

    const ocrResultadoId = await resolverOcrHistoricoDocumento(
      recovery.documentoId,
      recovery.archivoId,
      true,
    );

    if (!ocrResultadoId) {
      return null;
    }

    const numericOcrResultadoId = Number(ocrResultadoId);
    if (!Number.isInteger(numericOcrResultadoId) || numericOcrResultadoId <= 0) {
      throw new Error(
        `OCR_RESULTADO_ID_INVALIDO: ${ocrResultadoId}`,
      );
    }

    const detalle = await getOcrResultado(numericOcrResultadoId);
    const estadoOcr = text(
      (detalle as unknown as Record<string, unknown>).estado,
      "",
    ).toLowerCase();

    if (estadoOcr !== "pendiente_validacion") {
      throw new Error(
        `OCR_RESULTADO_ESTADO_NO_RECUPERABLE: ${estadoOcr || "sin_estado"}`,
      );
    }

    return buildResultadoConContexto(
      {
        ...(detalle as unknown as ProcesarOcrResultado),
        ocrResultadoId,
        archivoId: recovery.archivoId,
        documentoId: recovery.documentoId,
      },
      recovery.accion,
      {
        archivoId: recovery.archivoId,
        filename: recovery.filename,
        uploadResponse: recovery.uploadResponse,
      },
    );
  }

  const cargaRealMutation = useMutation<
    ProcesarOcrResultado,
    Error,
    UploadYProcesarArgs
  >({
    mutationFn: async ({ accion, file }) => {
      if (accion.tipoEsperado === 'FACTURA' && regularizacionRef.current &&
          regularizacionRef.current.documentoBaseId !== Number(getDocumentoId(principalSeleccionado)))
        throw new Error('La OC/OS cambió durante la selección de regularización. Abra nuevamente la recepción.');
      setProcessingFileName(file.name);
      setProcessingError(null);
      setPrevalidacionExistente(null);
      setProcessingStep("prevalidating");
      const clienteAbreviatura = text(
        (expediente as any)?.empresa_codigo ??
          (expediente as any)?.empresaCodigo ??
          (expediente as any)?.cliente_abreviatura ??
          (expediente as any)?.clienteAbreviatura,
        "",
      );

      if (!clienteAbreviatura) {
        throw new Error("No se pudo resolver clienteAbreviatura del expediente.");
      }

      const uploadPayload: CargaGuiadaPayloadPreview = {
        areaOrigen: "COMPRAS",
        clienteAbreviatura,
        tipoEsperado: accion.tipoEsperado as CargaGuiadaPayloadPreview["tipoEsperado"],
        expedienteId: id,
        documentoBaseId:
          accion.grupo === "adjunto"
            ? getDocumentoId(principalSeleccionado)
            : null,
        tipoRelacionSugerida: accion.tipoRelacionSugerida as CargaGuiadaPayloadPreview["tipoRelacionSugerida"],
        canalIngreso: "COMPRAS_EDITAR_UPLOAD",
        observacion: `Carga desde Compras Editar: ${accion.grupo} - ${accion.label}`,
        esPrincipal: accion.grupo === "principal",
      };

      setProcessingStep("prevalidating");
      const prevalidacion = await prevalidarDocumentoGuiado(uploadPayload, file);

      if (prevalidacion.accionSugerida !== "cargar_nuevo") {
        const existente = getPrevalidacionExistente(prevalidacion);

        if (existente?.archivoId && existente.tipoDocumental !== "FACTURA" &&
            existente.estadoDocumento !== "confirmado" && String(existente.expedienteId) === String(id)) {
          const recovery: OcrUploadRecovery = {
            archivoId: String(existente.archivoId),
            documentoId:
              existente.documentoId !== null &&
              existente.documentoId !== undefined
                ? String(existente.documentoId)
                : null,
            filename: file.name,
            accion,
            ocrPayload: {
              tipoEsperado: accion.tipoEsperado,
              areaOrigen: "COMPRAS",
              clienteAbreviatura,
              expedienteId: id,
              documentoBaseId: uploadPayload.documentoBaseId ?? null,
              tipoRelacionSugerida: accion.tipoRelacionSugerida,
              canalIngreso: "COMPRAS_EDITAR_UPLOAD",
              reprocesar: false,
            },
            uploadResponse: {
              archivoId: existente.archivoId,
              documentoId: existente.documentoId ?? null,
              expedienteId: existente.expedienteId ?? id,
            },
          };

          ocrUploadRecoveryRef.current = recovery;
          setOcrUploadRecovery(recovery);
        }

        throw new PrevalidacionDetuvoCarga(
          prevalidacionCargaMessage(prevalidacion),
          existente,
        );
      }

      setProcessingStep("uploading");
      if (['OC','OS','FACTURA'].includes(String(accion.tipoEsperado))) {
        return cargarTemporalCompras(file, { canalIngreso: "COMPRAS_EDITAR_UPLOAD", expedienteId: Number(id),
          tipoDocumental: accion.tipoEsperado as 'OC' | 'OS' | 'FACTURA',
          ...(accion.grupo === 'adjunto' ? { documentoBaseId: Number(getDocumentoId(principalSeleccionado)) } : {}),
          ...(accion.tipoEsperado === 'FACTURA' && regularizacionRef.current?.documentoBaseId === Number(getDocumentoId(principalSeleccionado))
            ? {recepcion:regularizacionRef.current.recepcion} : {}) });
      }
      const uploadResponse = await subirDocumentoCargaSegura(uploadPayload, file, {
        idempotencyKey: crearCargaSeguraIdempotencyKey("editar", id),
      });
      const archivoId = getArchivoId(uploadResponse as Record<string, unknown>);

      if (!archivoId) {
        throw new Error("El upload no devolvió archivoId.");
      }

      setProcessingStep("processing_ocr");

      const ocrPayload = {
        tipoEsperado: accion.tipoEsperado,
        areaOrigen: "COMPRAS",
        clienteAbreviatura,
        expedienteId: id,
        documentoBaseId:
          accion.grupo === "adjunto"
            ? getDocumentoId(principalSeleccionado)
            : null,
        tipoRelacionSugerida: accion.tipoRelacionSugerida,
        canalIngreso: "COMPRAS_EDITAR_UPLOAD",
        reprocesar: true,
      };

      const documentoId =
        getDocumentoId(uploadResponse as Record<string, unknown>) ?? null;

      const recovery: OcrUploadRecovery = {
        archivoId: String(archivoId),
        documentoId: documentoId !== null ? String(documentoId) : null,
        filename: file.name,
        accion,
        ocrPayload,
        uploadResponse: uploadResponse as Record<string, unknown>,
      };

      ocrUploadRecoveryRef.current = recovery;
      setOcrUploadRecovery(recovery);

      const resultado = await procesarArchivoOcr(archivoId, ocrPayload);
      setProcessingStep("preparing_preview");

      return buildResultadoConContexto(resultado, accion, {
        archivoId,
        filename: file.name,
        uploadResponse: uploadResponse as Record<string, unknown>,
      });
    },
    onSuccess: (resultado, { accion }) => {
      setAccionActual(accion);
      setResultadoModal(resultado);
      setModalSoloLectura(false);
      setMensajeValidacion(null);
      setProcessingStep("ready");
      queryClient.invalidateQueries({ queryKey: ["expediente-documentos", String(id)] });

      window.setTimeout(() => {
        setProcessingStep("idle");
        setModalAbierto(true);
      }, 450);
    },
    onError: async (err, { accion }) => {
      setAccionActual(accion);

      if (err instanceof PrevalidacionDetuvoCarga) {
        setProcessingStep("idle");
        setProcessingError(null);
        setMensajeValidacion(err.message);
        setPrevalidacionExistente(err.existente);
        return;
      }

      const recovery = ocrUploadRecoveryRef.current;

      if (recovery) {
        await queryClient.invalidateQueries({
          queryKey: ["expediente-documentos", String(id)],
        });

        setProcessingStep("processing_ocr");
        setProcessingError(null);
        setMensajeValidacion(
          `El archivo ${recovery.filename} ya fue cargado. No vuelvas a subirlo mientras verificamos si el OCR terminó en segundo plano.`,
        );

        for (let attempt = 1; attempt <= 3; attempt += 1) {
          try {
            const resultadoRecuperado =
              await recuperarOcrTardioDesdeUpload(recovery);

            if (resultadoRecuperado) {
              setResultadoModal(resultadoRecuperado);
              setAccionActual(recovery.accion);
              setModalSoloLectura(false);
              setMensajeValidacion(null);
              setProcessingError(null);
              setProcessingStep("ready");

              window.setTimeout(() => {
                setProcessingStep("idle");
                setModalAbierto(true);
              }, 450);

              return;
            }
          } catch (recoveryError) {
            const recoveryMessage =
              recoveryError instanceof Error
                ? recoveryError.message
                : String(recoveryError);

            setProcessingStep("error");
            setProcessingError(recoveryMessage);
            setMensajeValidacion(
              `El archivo ya fue cargado, pero no se pudo recuperar su OCR. No vuelvas a subirlo. ${recoveryMessage}`,
            );
            return;
          }

          if (attempt < 3) {
            await new Promise<void>((resolve) => {
              window.setTimeout(resolve, 1500);
            });
          }
        }

        const message =
          `El archivo ${recovery.filename} ya fue cargado, pero el OCR todavía no aparece. ` +
          "No vuelvas a subir el PDF; se conservará esta carga para recuperación.";

        setProcessingStep("error");
        setProcessingError(message);
        setMensajeValidacion(message);
        return;
      }

      const message = `No se pudo cargar/procesar OCR para ${accion.label}. Revisa Gateway, ms-documentos, R2 o NATS. ${err.message}`;
      setProcessingStep("error");
      setProcessingError(message);
      setMensajeValidacion(message);
    },
  });

  async function reanudarOcrUploadPendiente() {
    const recovery = ocrUploadRecoveryRef.current;
    if (!recovery) return;

    setProcessingFileName(recovery.filename);
    setProcessingStep("processing_ocr");
    setProcessingError(null);
    setMensajeValidacion(
      `Reanudando OCR de ${recovery.filename} sobre el archivo ya cargado. No vuelvas a subir el PDF.`,
    );

    try {
      const resultadoTardio = await recuperarOcrTardioDesdeUpload(recovery);

      const resultado =
        resultadoTardio ??
        buildResultadoConContexto(
          await procesarArchivoOcr(recovery.archivoId, {
            ...recovery.ocrPayload,
            reprocesar: false,
          }),
          recovery.accion,
          {
            archivoId: recovery.archivoId,
            filename: recovery.filename,
            uploadResponse: recovery.uploadResponse,
          },
        );

      setResultadoModal(resultado);
      setAccionActual(recovery.accion);
      setModalSoloLectura(false);
      setMensajeValidacion(null);
      setProcessingError(null);
      setProcessingStep("ready");

      await queryClient.invalidateQueries({
        queryKey: ["expediente-documentos", String(id)],
      });

      window.setTimeout(() => {
        setProcessingStep("idle");
        setModalAbierto(true);
      }, 450);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error);

      setProcessingStep("error");
      setProcessingError(message);
      setMensajeValidacion(
        `El archivo ${recovery.filename} sigue cargado y pendiente de recuperación OCR. No vuelvas a subirlo. ${message}`,
      );
    }
  }

  function iniciarSeleccionArchivo(option: DocumentoCargaOption, grupo: AccionCargaGuiada["grupo"]) {
    const recovery = ocrUploadRecoveryRef.current;

    if (recovery) {
      setMensajeValidacion(
        `El archivo ${recovery.filename} ya fue cargado y tiene una recuperación OCR pendiente. Reanuda esa carga antes de seleccionar otro archivo.`,
      );
      return;
    }

    if (grupo === "adjunto" && !principalSeleccionado) {
      setMensajeValidacion(
        "Selecciona la orden de compra o servicio a la que corresponde este documento.",
      );
      return;
    }
    setAccionActual({
      ...option,
      grupo,
    });
    setMensajeValidacion(null);
    setPrevalidacionExistente(null);
    fileInputRef.current?.click();
  }

  function onArchivoSeleccionado(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";

    if (!file || !accionActual) return;

    cargaRealMutation.mutate({
      accion: accionActual,
      file,
    });
  }


  function abrirDocumentoSoloLectura(
    doc: DocumentoVinculado,
    option: DocumentoCargaOption,
  ) {
    const archivoId = getArchivoId({
      archivoId: doc.archivoId ?? doc.archivo_id,
    });

    if (!archivoId) {
      setMensajeValidacion(
        "El documento seleccionado no tiene archivo asociado para visualizar.",
      );
      return;
    }

    const accion: AccionCargaGuiada = {
      ...option,
      grupo: option.tipoRelacionSugerida.startsWith("principal_")
        ? "principal"
        : "adjunto",
    };

    setAccionActual(accion);
    setMensajeValidacion(null);
    setResultadoModal(
      buildResultadoLecturaDesdeDocumento(doc, option, accion, archivoId),
    );
    setModalSoloLectura(true);
    setProcessingStep("idle");
    setProcessingError(null);
    setModalAbierto(true);
  }

  async function abrirDocumentoExistente(doc: DocumentoVinculado, option: DocumentoCargaOption) {
    const archivoId = getArchivoId({
      archivoId: doc.archivoId ?? doc.archivo_id,
    });

    if (!archivoId) {
      setMensajeValidacion("El documento seleccionado no tiene archivo asociado para validar.");
      return;
    }

    const accion: AccionCargaGuiada = {
      ...option,
      grupo: option.tipoRelacionSugerida.startsWith("principal_") ? "principal" : "adjunto",
    };

    const clienteAbreviatura = text(
      (expediente as any)?.empresa_codigo ??
        (expediente as any)?.empresaCodigo ??
        (expediente as any)?.cliente_abreviatura ??
        (expediente as any)?.clienteAbreviatura,
      "",
    );

    if (!clienteAbreviatura) {
      setMensajeValidacion("No se pudo resolver clienteAbreviatura del expediente.");
      return;
    }

    setAccionActual(accion);
    setMensajeValidacion(null);

    if (isDocumentoConfirmado(doc)) {
      setResultadoModal(buildResultadoLecturaDesdeDocumento(doc, option, accion, archivoId));
      setModalSoloLectura(true);
      setProcessingStep("idle");
      setProcessingError(null);
      setModalAbierto(true);
      return;
    }

    setModalSoloLectura(false);
    setProcessingFileName(text(doc.nombre_archivo ?? doc.nombreArchivo ?? doc.filename, "Documento existente"));
    setProcessingError(null);
    setProcessingStep("processing_ocr");

    try {
      const ocrPayload = {
        tipoEsperado: option.tipoEsperado,
        areaOrigen: "COMPRAS",
        clienteAbreviatura,
        expedienteId: id,
        tipoRelacionSugerida: option.tipoRelacionSugerida,
        canalIngreso: "COMPRAS_EDITAR_VER_VALIDAR",
        reprocesar: false,
      };

      const resultado = await procesarArchivoOcr(archivoId, ocrPayload);
      setProcessingStep("preparing_preview");

      const metadataOriginal = resultado.metadata;
      const metadata =
        metadataOriginal && typeof metadataOriginal === "object" && !Array.isArray(metadataOriginal)
          ? metadataOriginal
          : {};

      setModalSoloLectura(false);
      setResultadoModal({
        ...resultado,
        archivoId: resultado.archivoId ?? archivoId,
        documentoId: resultado.documentoId ?? doc.documento_id ?? doc.documentoId,
        tipoDocumental: resultado.tipoDocumental ?? String(doc.tipo_documental ?? doc.tipoDocumental ?? option.tipoEsperado),
        tipoRelacionSugerida: option.tipoRelacionSugerida,
        metadata: {
          ...metadata,
          contextoCarga: {
            origen: "COMPRAS_EDITAR_VER_VALIDAR",
            grupo: accion.grupo,
            accion: accion.label,
            archivoId,
            filename: text(doc.nombre_archivo ?? doc.nombreArchivo ?? doc.filename, "Documento existente"),
            tipoEsperado: option.tipoEsperado,
            tipoRelacionSugerida: option.tipoRelacionSugerida,
          },
        },
        contextoCarga: {
          ...(typeof resultado.contextoCarga === "object" && resultado.contextoCarga !== null
            ? (resultado.contextoCarga as Record<string, unknown>)
            : {}),
          origen: "COMPRAS_EDITAR_VER_VALIDAR",
          grupo: accion.grupo,
          accion: accion.label,
          archivoId,
          filename: text(doc.nombre_archivo ?? doc.nombreArchivo ?? doc.filename, "Documento existente"),
          tipoEsperado: option.tipoEsperado,
          tipoRelacionSugerida: option.tipoRelacionSugerida,
        },
      } as ProcesarOcrResultado);

      setProcessingStep("ready");
      queryClient.invalidateQueries({ queryKey: ["expediente-documentos", String(id)] });

      window.setTimeout(() => {
        setProcessingStep("idle");
        setModalAbierto(true);
      }, 350);
    } catch (err) {
      const message = err instanceof Error
        ? err.message
        : "No se pudo abrir la validación OCR del documento existente.";
      setProcessingStep("error");
      setProcessingError(message);
      setMensajeValidacion(message);
    }
  }

  async function resolverOcrHistoricoDocumento(
    documentoId: string,
    archivoId: string,
    permitirSinOcr = false,
  ): Promise<string | null> {
    const { data } = await api.get("/documentos/ocr-resultados", { params: { documentoId, archivoId } });
    const payload = data?.data ?? data;
    const rows = Array.isArray(payload) ? payload : [];

    const matches = rows.filter((row: Record<string, unknown>) => {
      const rowDocumentoId = String(
        row.documentoId ?? row.documento_id ?? "",
      );
      const rowArchivoId = String(row.archivoId ?? row.archivo_id ?? "");
      return rowDocumentoId === documentoId && rowArchivoId === archivoId;
    });

    if (matches.length === 0 && permitirSinOcr) {
      return null;
    }

    if (matches.length !== 1) {
      throw new Error(
        `OCR_CONFIRMADO_NO_UNIVOCO: esperado 1 OCR para documento ${documentoId} / archivo ${archivoId}, encontrados ${matches.length}.`,
      );
    }

    const ocrResultadoId = getOcrResultadoId(matches[0]);
    if (!ocrResultadoId) {
      throw new Error(
        "OCR_RESULTADO_REQUERIDO: el documento confirmado no tiene identidad OCR histórica válida.",
      );
    }

    return ocrResultadoId;
  }

  async function abrirEdicionOcosConfirmada(
    doc: DocumentoVinculado,
    option: DocumentoCargaOption,
  ) {
    if (!isOcosPrincipalOption(option) || !isDocumentoConfirmado(doc)) {
      setMensajeValidacion(
        "La edición directa está disponible únicamente para OC/OS confirmada.",
      );
      return;
    }

    const documentoId = getDocumentoId(doc);
    const archivoId = getArchivoId({
      archivoId: doc.archivoId ?? doc.archivo_id,
    });

    if (!documentoId || !archivoId) {
      setMensajeValidacion(
        "No se pudo resolver documentoId/archivoId para editar la OC/OS confirmada.",
      );
      return;
    }

    try {
      const ocrResultadoId = await resolverOcrHistoricoDocumento(
        String(documentoId),
        String(archivoId),
        true,
      );
      const metadataDoc = parseRecordLocal(doc.metadata) ?? {};
      const ocrDoc = parseRecordLocal(metadataDoc.ocr) ?? {};
      const ocrMetadata = parseRecordLocal(ocrDoc.metadata) ?? {};

      setEdicionOcos({
        doc,
        option,
        documentoId: String(documentoId),
        archivoId: String(archivoId),
        ocrResultadoId,
        numero: text(doc.numero, ""),
        fechaEmision: text(doc.fecha_emision ?? doc.fechaEmision, ""),
        proveedor: text(
          doc.razon_social_emisor ?? doc.razonSocialEmisor,
          "",
        ),
        rucEmisor: text(doc.ruc_emisor ?? doc.rucEmisor, ""),
        montoTotal: text(doc.monto_total ?? doc.montoTotal, ""),
        moneda: text(doc.moneda, ""),
        cotizacion: text(ocrMetadata.cotizacion, ""),
        saving: false,
        error: null,
      });
      setMensajeValidacion(null);
    } catch (err) {
      setMensajeValidacion(
        err instanceof Error
          ? err.message
          : "No se pudo resolver el OCR histórico del documento confirmado.",
      );
    }
  }

  async function resolverProveedorCatalogoPorRuc(
    ruc: string,
  ): Promise<string | null> {
    const normalizado = ruc.replace(/\D/g, "").trim();
    if (!/^\d{11}$/.test(normalizado)) {
      throw new Error("Ingresa un RUC proveedor válido de 11 dígitos.");
    }

    const proveedores = await buscarProveedoresCatalogo(normalizado, 20);
    const exacto = proveedores.find((item) => item.ruc === normalizado);
    return exacto?.razonSocial ?? null;
  }

  async function resolverProveedorOcosAlSalirDelRuc() {
    if (!edicionOcos || edicionOcos.saving) return;

    const ruc = edicionOcos.rucEmisor.replace(/\D/g, "").trim();

    if (!/^\d{11}$/.test(ruc)) {
      setEdicionOcos((current) =>
        current
          ? {
              ...current,
              rucEmisor: ruc,
              proveedor: "",
              error: "Ingresa un RUC proveedor válido de 11 dígitos.",
            }
          : current,
      );
      return;
    }

    try {
      const proveedor = await resolverProveedorCatalogoPorRuc(ruc);
      setEdicionOcos((current) =>
        current
          ? {
              ...current,
              rucEmisor: ruc,
              proveedor: proveedor ?? "",
              error: proveedor
                ? null
                : "Proveedor no encontrado para el RUC ingresado.",
            }
          : current,
      );
    } catch (error: unknown) {
      setEdicionOcos((current) =>
        current
          ? {
              ...current,
              rucEmisor: ruc,
              proveedor: "",
              error:
                error instanceof Error
                  ? error.message
                  : "No se pudo consultar el proveedor por RUC.",
            }
          : current,
      );
    }
  }

  async function guardarEdicionOcosConfirmada() {
    if (!edicionOcos) return;

    const { documentoId, archivoId, ocrResultadoId, option } = edicionOcos;

    setEdicionOcos((current) =>
      current ? { ...current, saving: true, error: null } : current,
    );

    try {
      const razonSocialCatalogo = await resolverProveedorCatalogoPorRuc(
        edicionOcos.rucEmisor,
      );
      if (!razonSocialCatalogo) {
        throw new Error(
          "Proveedor no encontrado para el RUC ingresado. Verifica el RUC antes de guardar.",
        );
      }
      const razonSocialProveedor = razonSocialCatalogo;
      await actualizarDocumentoManual(documentoId, {
        tipoDocumental: option.tipoEsperado,
        ...(ocrResultadoId
          ? { ocrResultadoId: Number(ocrResultadoId) }
          : {}),
        metadata: {
          numero: edicionOcos.numero.trim() || undefined,
          fechaEmision: edicionOcos.fechaEmision.trim() || undefined,
          proveedor: razonSocialProveedor,
          razonSocial: razonSocialProveedor,
          rucEmisor: edicionOcos.rucEmisor.trim() || undefined,
          rucProveedor: edicionOcos.rucEmisor.trim() || undefined,
          rucComprador: rucComprador || undefined,
          montoTotal: edicionOcos.montoTotal.trim() || undefined,
          moneda: edicionOcos.moneda.trim() || undefined,
          cotizacion: edicionOcos.cotizacion.trim() || undefined,
          clienteAbreviatura: empresa || undefined,
          codigoExpediente: codigo || undefined,
          contextoValidacion: {
            origen: "COMPRAS_EDITAR_DOCUMENTO",
            expedienteId: String(id),
            codigoExpediente: codigo || undefined,
            tipoRelacionSugerida: option.tipoRelacionSugerida,
            confirmadoDesde: "compras_editar_documento",
            documentoId,
            archivoId,
          },
        },
        motivo: "Corrección manual de datos de OC/OS confirmada",
        origen: "COMPRAS_EDITAR_DOCUMENTO",
      });

      setEdicionOcos(null);
      setMensajeValidacion(
        `OC/OS ${documentoId} actualizada sin nueva carga ni reprocesamiento OCR.`,
      );
      await queryClient.invalidateQueries({
        queryKey: ["expediente-documentos", String(id)],
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "No se pudo actualizar la OC/OS confirmada.";
      setEdicionOcos((current) =>
        current ? { ...current, saving: false, error: message } : current,
      );
    }
  }

  async function abrirHistorialVersiones(doc: DocumentoVinculado, option: DocumentoCargaOption) {
    const documentoId = getDocumentoId(doc);

    if (!documentoId) {
      setMensajeValidacion("No se pudo resolver el documento para consultar versiones.");
      return;
    }

    const summary = getDocumentoSummary(doc, option);
    const contextoLabel = option.tipoRelacionSugerida.startsWith("principal_") ? `Documento principal · ${option.label}` : `Adjunto de compras · ${option.label}`;
    setVersionesModal({
      documentoId: String(documentoId),
      titulo: summary.title,
      contextoLabel,
      archivos: [],
    });
    setVersionesLoading(true);
    setVersionesError(null);

    try {
      const response = await getDocumentoArchivos(documentoId);
      setVersionesModal({
        documentoId: String(documentoId),
        titulo: summary.title,
        contextoLabel,
        archivos: response.data ?? [],
      });
    } catch (err) {
      const message = err instanceof Error
        ? err.message
        : "No se pudo cargar el historial de versiones.";
      setVersionesError(message);
    } finally {
      setVersionesLoading(false);
    }
  }

  async function abrirPreviewVersion(archivoId: number | string) {
    try {
      const { data } = await api.get(`/documentos/archivos/${archivoId}/preview-url`);
      const signedUrl = data?.data?.signedUrl ?? data?.signedUrl;

      if (!signedUrl) {
        throw new Error("No se recibió URL temporal para previsualizar el archivo.");
      }

      window.open(String(signedUrl), "_blank", "noopener,noreferrer");
    } catch (err) {
      const message = err instanceof Error
        ? err.message
        : "No se pudo abrir la versión seleccionada.";
      setVersionesError(message);
      setMensajeValidacion(message);
    }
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

  const codigo = text(expediente.codigo_expediente ?? expediente.codigoExpediente, "");
  const empresa = text(expediente.empresa_codigo ?? expediente.empresaCodigo, "");
  const rucComprador = getRucComprador(expediente, empresa);
  const descripcion = descripcionAmigable(expediente);
  const procesando = cargaRealMutation.isPending;
  const archivoIdModal = getArchivoId(resultadoModal as Record<string, unknown> | null) ?? undefined;

  async function persistirEdicionOcr(form: OcrValidationFormState, observacion: string) {
    const resultadoActual = resultadoModal as Record<string, unknown> | null;
    const temp = resultadoModal as ComprasTempResult | null;
    if (temp?.tempId) {
      const tipoRelacion = getTipoRelacionResultado(resultadoActual, accionActual);
      const metadata = buildMetadataDesdeFormulario(form, { codigoExpediente: codigo, rucComprador,
        clienteAbreviatura: empresa, expedienteId: id, tipoRelacion });
      await validarTemporalCompras(temp, { expedienteId: Number(id),
        ...(accionActual?.grupo === 'adjunto' ? { documentoBaseId: Number(getDocumentoId(principalSeleccionado)) } : {}),
        tipoRelacion, esPrincipal: accionActual?.grupo === 'principal', metadata }, true);
      return { ocrResultadoId: null, tipoRelacion, metadata };
    }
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
      documentoBaseId:
        accionActual?.grupo === "adjunto"
          ? getDocumentoId(principalSeleccionado)
          : null,
    });

    await editarOcrResultado(ocrResultadoId, {
      tipoPropuesto: normalizeTipoDocumentalParaBackend(String(form.tipoDocumental || accionActual?.tipoEsperado || "")),
      metadata,
      observacion,
    });

    queryClient.invalidateQueries({ queryKey: ["ocr-resultados"] });
    queryClient.invalidateQueries({ queryKey: ["expediente-documentos", String(id)] });

    return {
      ocrResultadoId,
      tipoRelacion,
      metadata,
    };
  }

  async function abrirEdicionFacturaConfirmada(
    doc: DocumentoVinculado,
    option: DocumentoCargaOption,
  ) {
    if (!isFacturaOption(option) || !isDocumentoConfirmado(doc)) return;
    const documentoIdRaw = getDocumentoId(doc);
    const archivoId = getArchivoId({ archivoId: doc.archivoId ?? doc.archivo_id });
    if (!documentoIdRaw || !archivoId) {
      setMensajeValidacion("La Factura confirmada no tiene documento/archivo identificable para editar.");
      return;
    }
    const documentoId = String(documentoIdRaw);

    try {
      const ocrResultadoId = await resolverOcrHistoricoDocumento(documentoId, archivoId);
      if (!ocrResultadoId) {
        throw new Error(
          "OCR_RESULTADO_REQUERIDO: la Factura confirmada no tiene identidad OCR histórica válida.",
        );
      }
      const metadata =
        doc.metadata && typeof doc.metadata === "object"
          ? (doc.metadata as Record<string, unknown>)
          : {};
      const ocrMetadata =
        metadata.ocr &&
        typeof metadata.ocr === "object" &&
        !Array.isArray(metadata.ocr)
          ? (((metadata.ocr as Record<string, unknown>).metadata ?? {}) as Record<string, unknown>)
          : {};

      setEdicionFactura({
        doc,
        option,
        documentoId,
        archivoId,
        ocrResultadoId,
        numero: text(doc.numero ?? ocrMetadata.numero, ""),
        serie: text(doc.serie ?? ocrMetadata.serie, ""),
        fechaEmision: text(doc.fecha_emision ?? doc.fechaEmision ?? ocrMetadata.fechaEmision, ""),
        proveedor: text(
          doc.razon_social_emisor ??
            doc.razonSocialEmisor ??
            ocrMetadata.razonSocial ??
            ocrMetadata.proveedor,
          "",
        ),
        rucEmisor: text(
          doc.ruc_emisor ??
            doc.rucEmisor ??
            ocrMetadata.rucEmisor ??
            ocrMetadata.rucProveedor,
          "",
        ),
        montoTotal: text(doc.monto_total ?? doc.montoTotal ?? ocrMetadata.montoTotal, ""),
        moneda: text(doc.moneda ?? ocrMetadata.moneda, ""),
        saving: false,
        error: null,
      });
      setMensajeValidacion(null);
    } catch (err) {
      setMensajeValidacion(
        err instanceof Error
          ? err.message
          : "No se pudo resolver el OCR histórico de la Factura confirmada.",
      );
    }
  }

  async function guardarEdicionFacturaConfirmada() {
    if (!edicionFactura) return;
    const { documentoId, archivoId, ocrResultadoId, option } = edicionFactura;

    setEdicionFactura((current) =>
      current ? { ...current, saving: true, error: null } : current,
    );

    try {
      const razonSocialCatalogo = await resolverProveedorCatalogoPorRuc(
        edicionFactura.rucEmisor,
      );
      const razonSocialProveedor =
        razonSocialCatalogo ?? (edicionFactura.proveedor.trim() || undefined);

      await actualizarDocumentoManual(documentoId, {
        tipoDocumental: option.tipoEsperado,
        ocrResultadoId: Number(ocrResultadoId),
        metadata: {
          numero: edicionFactura.numero.trim() || undefined,
          serie: edicionFactura.serie.trim() || undefined,
          fechaEmision: edicionFactura.fechaEmision.trim() || undefined,
          proveedor: razonSocialProveedor,
          razonSocial: razonSocialProveedor,
          rucEmisor: edicionFactura.rucEmisor.trim() || undefined,
          rucProveedor: edicionFactura.rucEmisor.trim() || undefined,
          montoTotal: edicionFactura.montoTotal.trim() || undefined,
          moneda: edicionFactura.moneda.trim() || undefined,
          clienteAbreviatura: text(
            (expediente as any)?.empresa_codigo ??
              (expediente as any)?.empresaCodigo ??
              (expediente as any)?.cliente_abreviatura ??
              (expediente as any)?.clienteAbreviatura,
            "",
          ),
          codigoExpediente: text(
            (expediente as any)?.codigo ??
              (expediente as any)?.codigoExpediente ??
              (expediente as any)?.codigo_expediente,
            "",
          ),
          contextoValidacion: {
            origen: "COMPRAS_EDITAR_DOCUMENTO",
            expedienteId: String(id),
            codigoExpediente: text(
              (expediente as any)?.codigo ??
                (expediente as any)?.codigoExpediente ??
                (expediente as any)?.codigo_expediente,
              "",
            ),
            tipoRelacionSugerida: option.tipoRelacionSugerida,
            confirmadoDesde: "compras_editar_documento",
            documentoId,
            archivoId,
          },
        },
        motivo: "Corrección manual de datos de Factura confirmada",
        origen: "COMPRAS_EDITAR_DOCUMENTO",
      });

      setEdicionFactura(null);
      setMensajeValidacion("Factura actualizada sobre el documento existente.");
      await queryClient.invalidateQueries({
        queryKey: ["expediente-documentos", String(id)],
      });
    } catch (err) {
      setEdicionFactura((current) =>
        current
          ? {
              ...current,
              saving: false,
              error:
                err instanceof Error
                  ? err.message
                  : "No se pudo actualizar la Factura confirmada.",
            }
          : current,
      );
    }
  }

  async function refrescarPendientesCompras(expedienteId: string | number, principalId: number) {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["compras-facturas-pendientes", String(expedienteId), principalId] }),
      queryClient.invalidateQueries({ queryKey: ["expediente-documentos", String(expedienteId)] }),
      queryClient.invalidateQueries({ queryKey: ["ocr-resultados"] }),
      queryClient.invalidateQueries({ queryKey: ["almacen-editor-workspace-v2", String(expedienteId)] }),
      queryClient.invalidateQueries({ queryKey: ["almacen-documento-versiones-contador"] }),
    ]);
  }

  async function agregarVersionPendiente(fila: FacturaPendienteValidacion) {
    if (modoSoloLectura || modalAbierto || versionPendienteEnCursoRef.current || !principalPendientesId ||
        fila.accionSugerida !== "AGREGAR_VERSION" || !fila.documentoIdDestino) return;
    const expedienteId = id;
    const principalId = principalPendientesId;
    versionPendienteEnCursoRef.current = true;
    setVersionPendienteEnCurso(true);
    try {
      await agregarArchivoComoVersion(fila.documentoIdDestino, fila.archivoId, {
        tipoVersion: "evidencia", marcarComoActual: true,
        observacion: "Copia pendiente recuperada desde Compras",
        recuperacionCompras: { expedienteId: Number(expedienteId), principalId, documentoIdCandidato: fila.documentoId },
      });
      setMensajeValidacion("Archivo agregado como versión de la factura existente.");
      await refrescarPendientesCompras(expedienteId, principalId);
    } catch (error) {
      setMensajeValidacion(error instanceof Error ? error.message : "No se pudo agregar la versión. Actualiza los pendientes.");
    } finally {
      versionPendienteEnCursoRef.current = false;
      setVersionPendienteEnCurso(false);
    }
  }

  async function abrirOcrPendiente(fila: FacturaPendienteValidacion, soloVer = false) {
    if ((!soloVer && modoSoloLectura) || !principalPendientesId || aperturaEnCursoRef.current || modalAbierto ||
        (!soloVer && fila.accionSugerida !== "VALIDAR_OCR") || !fila.ocrResultadoId) return;
    const contexto = { fila, expedienteId: id, principalId: principalPendientesId };
    const generation = ++aperturaPendienteRef.current;
    aperturaEnCursoRef.current = true;
    setAbriendoPendiente(true);
    setMensajeValidacion(null);
    const sigueVigente = () => generation === aperturaPendienteRef.current &&
      contextoPendienteRef.current.expedienteId === String(contexto.expedienteId) &&
      contextoPendienteRef.current.principalId === contexto.principalId && (soloVer || !contextoPendienteRef.current.readOnly);
    try {
      const detalle = await getOcrResultado(fila.ocrResultadoId);
      if (!sigueVigente()) return;
      if (String(detalle.id) !== String(fila.ocrResultadoId) ||
          String(detalle.documento_id) !== String(fila.documentoId) ||
          String(detalle.archivo_id) !== String(fila.archivoId) ||
          !["pendiente_validacion", "editado"].includes(detalle.estado)) {
        throw new Error("El OCR cambió o no corresponde al documento seleccionado. Se actualizarán los pendientes.");
      }
      const option = DOCUMENTO_ADJUNTO_OPTIONS.find(item => item.tipoRelacionSugerida === "adjunto_factura");
      if (!option) throw new Error("No se encontró la configuración de factura.");
      const persistida = parseRecordLocal(detalle.metadata) ?? {};
      const campos = parseRecordLocal(persistida.metadata) ?? persistida;
      setAccionActual({ ...option, grupo: "adjunto" });
      setResultadoModal(buildResultadoConContexto({
        ...persistida,
        metadata: campos,
        ocrResultadoId: fila.ocrResultadoId,
        documentoId: fila.documentoId,
        archivoId: fila.archivoId,
        tipoDocumental: detalle.tipo_propuesto ?? "FACTURA",
      } as ProcesarOcrResultado, { ...option, grupo: "adjunto" }, {
        archivoId: String(fila.archivoId), filename: fila.filename,
        uploadResponse: { documentoId: fila.documentoId, archivoId: fila.archivoId },
      }));
      setPendienteOcrAbierto(contexto);
      setModalSoloLectura(soloVer);
      setModalAbierto(true);
    } catch (error) {
      if (sigueVigente()) setMensajeValidacion(error instanceof Error ? error.message : "No se pudo abrir el OCR persistido.");
      void queryClient.invalidateQueries({ queryKey: ["compras-facturas-pendientes", String(contexto.expedienteId), contexto.principalId] });
    } finally {
      if (generation === aperturaPendienteRef.current) {
        aperturaEnCursoRef.current = false;
        setAbriendoPendiente(false);
      }
    }
  }

  function abrirFacturaManualPendiente(fila: FacturaPendienteValidacion, soloVer = false) {
    if (
      (!soloVer && modoSoloLectura) ||
      !principalPendientesId ||
      aperturaEnCursoRef.current ||
      modalAbierto ||
      fila.accionSugerida !== "VALIDAR_MANUAL"
    ) {
      return;
    }

    const option = DOCUMENTO_ADJUNTO_OPTIONS.find(
      (item) => item.tipoRelacionSugerida === "adjunto_factura",
    );
    if (!option) {
      setMensajeValidacion("No se encontró la configuración de factura.");
      return;
    }

    const contexto = {
      fila,
      expedienteId: id,
      principalId: principalPendientesId,
    };

    setMensajeValidacion(null);
    setAccionActual({ ...option, grupo: "adjunto" });
    setResultadoModal(
      buildResultadoConContexto(
        {
          documentoId: fila.documentoId,
          archivoId: fila.archivoId,
          tipoDocumental: "FACTURA",
        } as ProcesarOcrResultado,
        { ...option, grupo: "adjunto" },
        {
          archivoId: String(fila.archivoId),
          filename: fila.filename,
          uploadResponse: {
            documentoId: fila.documentoId,
            archivoId: fila.archivoId,
          },
        },
      ),
    );
    setPendienteOcrAbierto(null);
    setPendienteManualAbierto(contexto);
    setModalSoloLectura(soloVer);
    setModalAbierto(true);
  }

  async function confirmarFacturaManualPendiente(
    form: OcrValidationFormState,
  ) {
    const contexto = pendienteManualAbierto;

    if (
      !contexto ||
      contextoPendienteRef.current.readOnly ||
      contextoPendienteRef.current.expedienteId !==
        String(contexto.expedienteId) ||
      contextoPendienteRef.current.principalId !== contexto.principalId
    ) {
      throw new Error(
        "El contexto cambió. Vuelve a abrir la factura desde sus pendientes.",
      );
    }

    if (
      normalizeTipoDocumentalParaBackend(String(form.tipoDocumental)) !==
      "FACTURA"
    ) {
      throw new Error(
        "La validación manual debe conservar el tipo FACTURA.",
      );
    }

    const metadata: Record<string, unknown> = {
      ...buildMetadataDesdeFormulario(form, {}),
    };

    // En modo manual estos campos son autoridad exclusiva del backend.
    delete metadata.claveDocumental;
    delete metadata.clienteAbreviatura;
    delete metadata.codigoExpediente;
    delete metadata.rucComprador;
    delete metadata.contextoValidacion;

    try {
      await confirmarFacturaManualConExpediente(
        contexto.fila.documentoId,
        contexto.fila.archivoId,
        {
          expedienteId: contexto.expedienteId,
          documentoBaseId: contexto.principalId,
          tipoRelacion: "adjunto_factura",
          esPrincipal: false,
          orden: 10,
          metadata,
          observacion:
            "Confirmación manual de factura persistida sin resultado OCR desde Compras",
        },
      );
    } catch (error) {
      const code = String(
        (error as any)?.code ??
          (error as any)?.details?.code ??
          "",
      );

      if (code === "OCR_DISPONIBLE_PARA_VALIDACION") {
        setModalAbierto(false);
        setPendienteManualAbierto(null);

        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: [
              "compras-facturas-pendientes",
              String(contexto.expedienteId),
              contexto.principalId,
            ],
          }),
          queryClient.invalidateQueries({
            queryKey: ["ocr-resultados"],
          }),
        ]);

        setMensajeValidacion(
          "Ya existe un resultado OCR para esta factura. Actualiza los pendientes y usa Validar OCR.",
        );
        return;
      }

      throw error;
    }

    setModalAbierto(false);
    setPendienteManualAbierto(null);
    setMensajeValidacion("Factura confirmada manualmente.");

    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: [
          "compras-facturas-pendientes",
          String(contexto.expedienteId),
          contexto.principalId,
        ],
      }),
      queryClient.invalidateQueries({
        queryKey: ["expediente-documentos", String(contexto.expedienteId)],
      }),
      queryClient.invalidateQueries({
        queryKey: ["ocr-resultados"],
      }),
    ]);
  }

  async function validarOcrPersistido(form: OcrValidationFormState, accion: "guardar" | "confirmar" | "rechazar") {
    const contexto = pendienteOcrAbierto;
    if (!contexto || contextoPendienteRef.current.readOnly ||
        contextoPendienteRef.current.expedienteId !== String(contexto.expedienteId) ||
        contextoPendienteRef.current.principalId !== contexto.principalId) {
      throw new Error("El contexto cambió. Vuelve a abrir la factura desde sus pendientes.");
    }
    if (normalizeTipoDocumentalParaBackend(String(form.tipoDocumental)) !== "FACTURA") {
      throw new Error("La validación pendiente debe conservar el tipo FACTURA.");
    }
    const metadata = buildMetadataDesdeFormulario(form, {
      codigoExpediente: codigo, rucComprador, clienteAbreviatura: empresa,
      expedienteId: contexto.expedienteId, documentoBaseId: contexto.principalId,
      tipoRelacion: "adjunto_factura",
    });
    // Canonical identity remains the responsibility of the existing backend confirmation.
    delete metadata.claveDocumental;
    if (accion === "guardar") {
      await editarOcrResultado(contexto.fila.ocrResultadoId!, { tipoPropuesto: "FACTURA", metadata,
        observacion: "Edición desde factura pendiente de Compras" });
      const actualizado = await getOcrResultado(contexto.fila.ocrResultadoId!);
      if (contextoPendienteRef.current.expedienteId === String(contexto.expedienteId) &&
          contextoPendienteRef.current.principalId === contexto.principalId) {
        const persistida = parseRecordLocal(actualizado.metadata) ?? {};
        setResultadoModal(current => ({ ...current, metadata: parseRecordLocal(persistida.metadata) ?? persistida } as ProcesarOcrResultado));
      }
      await refrescarPendientesCompras(contexto.expedienteId, contexto.principalId);
      return;
    }
    if (accion === "confirmar") {
      await confirmarOcrConExpediente(contexto.fila.ocrResultadoId!, {
        expedienteId: contexto.expedienteId, documentoBaseId: contexto.principalId,
        tipoRelacion: "adjunto_factura", esPrincipal: false, orden: 10, metadata,
        observacion: "Confirmación desde factura pendiente de Compras",
      });
    } else {
      await rechazarOcrResultado(contexto.fila.ocrResultadoId!, "Rechazado desde factura pendiente de Compras");
    }
    // Errors (including duplicates) propagate to the modal without removing the card.
    setModalAbierto(false);
    setPendienteOcrAbierto(null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["compras-facturas-pendientes", String(contexto.expedienteId), contexto.principalId] }),
      queryClient.invalidateQueries({ queryKey: ["expediente-documentos", String(contexto.expedienteId)] }),
      queryClient.invalidateQueries({ queryKey: ["ocr-resultados"] }),
    ]);
  }

  async function guardarCambiosOcr(form: OcrValidationFormState) {
    await persistirEdicionOcr(form, "Edición manual desde Compras > Editar");
    setMensajeValidacion(`Cambios OCR guardados para ${accionActual?.label ?? "documento"}.`);
  }

  async function confirmarOcrFinal(form: OcrValidationFormState) {
    const resultadoActual = resultadoModal as Record<string, unknown> | null;
    const ocrResultadoId = getOcrResultadoId(resultadoActual);
    const temp = resultadoModal as ComprasTempResult | null;

    if (!ocrResultadoId && !temp?.tempId) {
      throw new Error("No se encontró ocrResultadoId para confirmar la validación.");
    }

    const codigoExpedienteFinal = text(form.codigoExpediente, codigo);

    if (!codigoExpedienteFinal) {
      throw new Error("El expediente es obligatorio antes de confirmar.");
    }

    const tipoFormulario = normalizeTipoDocumentalParaBackend(String(form.tipoDocumental || ""));
    const tipoEsperado = normalizeTipoDocumentalParaBackend(String(accionActual?.tipoEsperado || ""));

    if (tipoFormulario && tipoEsperado && tipoFormulario !== tipoEsperado) {
      throw new Error(
        `El OCR propone ${tipoFormulario}, pero el usuario eligió ${tipoEsperado}. Corrige el tipo documental antes de confirmar.`,
      );
    }

    const tipoRelacionBase = getTipoRelacionResultado(resultadoActual, accionActual);
    const tipoRelacionFinal = getTipoRelacionPorTipoDocumental(
      normalizeTipoDocumentalParaBackend(String(form.tipoDocumental || accionActual?.tipoEsperado || "")),
      accionActual?.grupo,
      tipoRelacionBase,
    );

    const metadata = buildMetadataDesdeFormulario(
      {
        ...form,
        codigoExpediente: codigoExpedienteFinal,
        rucComprador: text(form.rucComprador, rucComprador),
      },
      {
        codigoExpediente: codigoExpedienteFinal,
        rucComprador,
        clienteAbreviatura: empresa,
        expedienteId: id,
        tipoRelacion: tipoRelacionFinal,
        documentoBaseId:
          accionActual?.grupo === "adjunto"
            ? getDocumentoId(principalSeleccionado)
            : null,
      },
    );

    const esPrincipalFinal = accionActual?.grupo === "principal";

    if (temp?.tempId) await validarTemporalCompras(temp, {
      expedienteId: id,
      documentoBaseId:
        esPrincipalFinal ? null : getDocumentoId(principalSeleccionado),
      tipoRelacion: tipoRelacionFinal,
      esPrincipal: esPrincipalFinal,
      orden: esPrincipalFinal ? 1 : 10,
      metadata,
      observacion: esPrincipalFinal
        ? "Guardar y confirmar principal desde Compras > Editar"
        : "Guardar y confirmar adjunto desde Compras > Editar",
    });
    else await confirmarOcrConExpediente(ocrResultadoId!, {
      expedienteId: id,
      documentoBaseId:
        esPrincipalFinal ? null : getDocumentoId(principalSeleccionado),
      tipoRelacion: tipoRelacionFinal,
      esPrincipal: esPrincipalFinal,
      orden: esPrincipalFinal ? 1 : 10,
      metadata,
      observacion: esPrincipalFinal
        ? "Guardar y confirmar principal desde Compras > Editar"
        : "Guardar y confirmar adjunto desde Compras > Editar",
    });

    ocrUploadRecoveryRef.current = null;
    setOcrUploadRecovery(null);

    setModalAbierto(false);
    setMensajeValidacion(`OCR confirmado y vinculado al expediente ${codigoExpedienteFinal}.`);
    queryClient.invalidateQueries({ queryKey: ["ocr-resultados"] });
    queryClient.invalidateQueries({ queryKey: ["expediente-documentos", String(id)] });
  }



  async function rechazarOcrFinal(form: OcrValidationFormState) {
    const resultadoActual = resultadoModal as Record<string, unknown> | null;
    const ocrResultadoId = getOcrResultadoId(resultadoActual);

    if (!ocrResultadoId) {
      throw new Error("No se encontró ocrResultadoId para rechazar el OCR.");
    }

    await rechazarOcrResultado(
      ocrResultadoId,
      `Rechazado desde Compras > Editar. Tipo: ${form.tipoDocumental}. Documento: ${form.serie ? `${form.serie}-` : ""}${form.numero || "sin número"}`,
    );

    ocrUploadRecoveryRef.current = null;
    setOcrUploadRecovery(null);

    setModalAbierto(false);
    setMensajeValidacion(`OCR rechazado para ${accionActual?.label ?? "documento"}.`);
    queryClient.invalidateQueries({ queryKey: ["ocr-resultados"] });
    queryClient.invalidateQueries({ queryKey: ["expediente-documentos", String(id)] });
  }

  const facturaOption =
    DOCUMENTO_ADJUNTO_OPTIONS.find(
      (item) => item.tipoRelacionSugerida === "adjunto_factura",
    ) ?? null;
  const guiaOption =
    DOCUMENTO_ADJUNTO_OPTIONS.find(
      (item) => item.tipoRelacionSugerida === "adjunto_guia",
    ) ?? null;
  const notaIngresoOption = DOCUMENTO_ALMACEN_ADJUNTO_OPTIONS.find(item => item.tipoRelacionSugerida === "adjunto_nota_ingreso") ?? null;
  const facturas = documentosPorRelacion.get("adjunto_factura") ?? [];
  const gruposCompras = comprasWorkspaceQuery.data ? getGruposFactura(comprasWorkspaceQuery.data) : [];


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
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-[0.28em] text-muted-foreground">
              Compras
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">
              {principalActual
                ? `${text(
                    principalActual.doc.tipo_documental ??
                      principalActual.doc.tipoDocumental,
                    "",
                  )} ${text(
                    principalActual.doc.numero,
                    "",
                  )}`.trim()
                : "Compra"}
            </h1>
            <p
              className="mt-1 max-w-4xl truncate text-sm text-muted-foreground"
              title={`Centro ${codigo} · ${descripcionAmigable(expediente)}`}
            >
              Centro {codigo} · {descripcionAmigable(expediente)}
            </p>
          </div>

          <Button asChild variant="outline" size="sm" className="h-8 shrink-0 px-3">
            <Link href={returnTo}>Volver</Link>
          </Button>
        </div>

        {principalSelection.invalid && !documentosQuery.isLoading ? <p role="alert" className="rounded-xl border p-4 text-sm text-red-600">La OC/OS solicitada no pertenece a los documentos disponibles de este expediente. Selecciona una principal válida.</p> : null}


        {mensajeValidacion ? (
          <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
            <p className="whitespace-pre-line">{mensajeValidacion}</p>
            {ocrUploadRecovery ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={
                    cargaRealMutation.isPending ||
                    processingStep === "processing_ocr"
                  }
                  onClick={() => void reanudarOcrUploadPendiente()}
                >
                  Continuar registro
                </Button>
              </div>
            ) : null}
            {prevalidacionExistente ? (
              <div className="flex flex-wrap gap-2">
                {accionesDuplicado.verPdf ? (
                  <Button type="button" size="sm" variant="outline" onClick={() => setPreviewDuplicadoArchivoId(prevalidacionExistente.archivoId ?? null)}>
                    {accionesDuplicado.etiquetaVer}
                  </Button>
                ) : null}
                {accionesDuplicado.verOrden ? (
                  <Button asChild size="sm" variant="outline">
                    <Link href={principalHref(prevalidacionExistente.expedienteId, prevalidacionExistente.principalDocumentoId, "ver", searchParams.toString(), returnTo)!}>
                      {prevalidacionExistente.tipoDocumental === "FACTURA" ? "Ir a la orden vinculada" : "Ver en Compras"}
                    </Link>
                  </Button>
                ) : null}
                {accionesDuplicado.continuar ? (
                  <Button asChild size="sm" variant="outline">
                    <Link href={principalHref(prevalidacionExistente.expedienteId, prevalidacionExistente.principalDocumentoId, "editar", "", returnTo)!}>Continuar registro</Link>
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        <Card>
          <CardContent className="p-0">
            <div className="grid lg:grid-cols-[minmax(0,0.64fr)_minmax(0,0.36fr)]">
              <section className="p-5 lg:border-r">
                <div className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Órdenes de compra y servicio</div>
                <div className="mt-3 flex flex-wrap items-start gap-2" aria-label="Seleccionar OC/OS principal">
                  {documentosPrincipales.map((doc) => (
                    <Button key={String(getDocumentoId(doc))} asChild variant={getDocumentoId(doc) === principalIdSeleccionado ? "default" : "outline"} size="sm">
                      <Link href={principalHref(id, getDocumentoId(doc), modoSoloLectura ? "ver" : "editar", searchParams.toString()) ?? "/compras"}>
                        {text(doc.tipo_documental ?? doc.tipoDocumental, "OC/OS")} {text(doc.numero)}
                      </Link>
                    </Button>
                  ))}
                </div>
              </section>

              <section className="border-t p-5 lg:border-t-0">
                <div className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                  Documento principal
                </div>
                <div className="mt-3">
                  {principalActual ? (
                    <DocumentoHumanoCard
                      doc={principalActual.doc}
                      option={principalActual.option}
                      onVer={(doc) =>
                        abrirDocumentoSoloLectura(doc, principalActual.option)
                      }
                      onValidar={
                        modoSoloLectura
                          ? undefined
                          : (doc) => abrirDocumentoExistente(doc, principalActual.option)
                      }
                      onEditar={
                        modoSoloLectura
                          ? undefined
                          : (doc) => {
                              void abrirEdicionOcosConfirmada(
                                doc,
                                principalActual.option,
                              );
                            }
                      }
                      readOnly={modoSoloLectura}
                    />
                  ) : (
                    <div className="rounded-xl border border-dashed px-4 py-6 text-sm text-muted-foreground">
                      {documentosPrincipales.length > 0
                        ? "Selecciona una OC/OS principal para ver su detalle."
                        : "No hay una OC/OS principal activa para este centro de costo."}
                    </div>
                  )}
                </div>
              </section>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-col items-center gap-3 text-center">
              <CardTitle className="text-base uppercase tracking-wide">
                Documentos de compra
              </CardTitle>

              <div className="flex flex-wrap items-center justify-center gap-2 py-2">
                  {!modoSoloLectura && facturaOption ? (
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      disabled={
                        procesando ||
                        !principalSeleccionado ||
                        !isDocumentoConfirmado(principalSeleccionado)
                      }
                      onClick={() => { regularizacionRef.current = null; iniciarSeleccionArchivo(facturaOption, "adjunto"); }}
                    >
                      <FilePlus2 className="h-4 w-4" />
                      Adjuntar factura
                    </Button>
                  ) : null}

                  {!modoSoloLectura && facturaOption && principalSeleccionado && isDocumentoConfirmado(principalSeleccionado) &&
                    <Button type="button" variant="outline" disabled={procesando}
                      onClick={()=>setRegularizacionContexto(Number(getDocumentoId(principalSeleccionado)))}>Regularizar Factura</Button>
                  }

                  {
                    !modoSoloLectura && principalSeleccionado && !isDocumentoConfirmado(principalSeleccionado) ? (
                      <p className="text-xs text-muted-foreground">
                        Valida primero la OC/OS para poder adjuntar facturas.
                      </p>
                    ) : null
                  }
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {!modoSoloLectura && principalPendientesId && principalSeleccionado && isDocumentoConfirmado(principalSeleccionado) ? (
              <section className="mb-4 space-y-2 rounded-xl border p-4" aria-label="Facturas pendientes de confirmar">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Facturas pendientes de confirmar</h3>
                  <Button type="button" variant="ghost" disabled={temporalesFacturaQuery.isFetching} onClick={() => void temporalesFacturaQuery.refetch()}>Actualizar pendientes</Button>
                </div>
                {temporalesFacturaQuery.isPending ? <p className="text-sm text-muted-foreground">Consultando pendientes…</p> : null}
                {temporalesFacturaQuery.isError ? <p role="alert" className="text-sm text-destructive">No se pudieron consultar las facturas pendientes.</p> : null}
                {!temporalesFacturaQuery.isError && temporalesFacturaQuery.data?.length === 0 ? <p className="text-sm text-muted-foreground">No hay facturas pendientes de confirmar en esta OC/OS.</p> : null}
                {!temporalesFacturaQuery.isError && temporalesFacturaQuery.data?.map(fila => (
                  <div key={fila.tempId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                    <div className="text-sm">
                      <p className="font-medium">{fila.nombreOriginal}</p>
                      <p className="text-xs text-muted-foreground">Fecha de carga: {fila.creadoEn ? new Date(fila.creadoEn).toLocaleString() : 'No disponible'}</p>
                      <p className="text-xs text-muted-foreground">{fila.tieneBorrador ? 'Borrador guardado' : 'Pendiente de confirmar'} {fila.reservada ? '· Confirmación iniciada' : ''}</p>
                    </div>
                    <Button type="button" variant="outline" disabled={procesando || abriendoPendiente} onClick={() => void abrirFacturaTemp(fila.tempId)}>Continuar registro</Button>
                  </div>
                ))}
                <Button type="button" variant="ghost" disabled={procesando || abriendoPendiente} onClick={() => void abrirFacturaTemp()}>Recuperar referencia histórica de esta sesión</Button>
              </section>
            ) : null}
            {!facturas.length ? (
              <div className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                Aún no se han adjuntado facturas.
              </div>
            ) : (
              <div className="space-y-4">
                {facturaOption
                  ? facturas.map((doc, index) => {
                    const proyeccion = proyectarGuiasNiCompras(gruposCompras, principalPendientesId, getDocumentoId(doc), documentosQuery.data ?? []);
                    return (
                      <section
                        key={String(
                          getDocumentoId(doc) ??
                            doc.archivo_id ??
                            doc.archivoId ??
                            index,
                        )}
                        className="rounded-xl border bg-background p-4"
                      >
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                              Contexto documental
                            </div>
                            <div className="mt-1 text-sm font-semibold">
                              Factura {index + 1}
                            </div>
                          </div>
                          <span className="text-xs text-muted-foreground">
                            Factura con Guías y Notas de ingreso
                          </span>
                        </div>

                        <div className="grid gap-4 lg:grid-cols-3">
                          <div className="min-w-0">
                            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Factura
                            </div>
                            <DocumentoHumanoCard
                              doc={doc}
                              option={facturaOption}
                              onVer={(documento) =>
                                abrirDocumentoSoloLectura(documento, facturaOption)
                              }
                              onEditar={
                                modoSoloLectura
                                  ? undefined
                                  : (documento) => {
                                      void abrirEdicionFacturaConfirmada(
                                        documento,
                                        facturaOption,
                                      );
                                    }
                              }
                              readOnly={modoSoloLectura}
                            />
                          </div>

                          <div className="min-w-0 space-y-3 lg:col-span-2">
                            <div className="grid grid-cols-2 gap-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              <div>Guía</div><div>Nota de ingreso</div>
                            </div>
                            {comprasWorkspaceQuery.isPending ? <p className="text-sm text-muted-foreground">Consultando relaciones documentales…</p>
                              : comprasWorkspaceQuery.isError ? <p role="alert" className="text-sm text-destructive">No se pudieron consultar las relaciones de esta Factura.</p>
                              : proyeccion.estado === 'NO_ACREDITADO' ? <p className="text-sm text-muted-foreground">No se pudo acreditar el grupo de esta Factura.</p>
                              : !proyeccion.parejas.length ? <p className="text-sm text-muted-foreground">Sin Guías vinculadas a esta Factura.</p>
                              : proyeccion.parejas.map(({guia, relacion}) => (
                                <div key={getDocumentoId(guia)} data-guia-id={getDocumentoId(guia)} data-grupo-factura-id={proyeccion.grupoFacturaId} className="grid grid-cols-2 items-start gap-4">
                                  <div className="min-w-0">
                                    {guiaOption ? <DocumentoHumanoCard doc={guia} option={guiaOption}
                                      onVer={documento => abrirDocumentoSoloLectura(documento, guiaOption)} readOnly /> : null}
                                  </div>
                                  <div className="min-w-0" data-ni-de-guia={getDocumentoId(guia)}>
                                    {relacion.estado === 'EXPLICITA' && relacion.documento && notaIngresoOption
                                      ? <DocumentoHumanoCard doc={relacion.documento} option={notaIngresoOption}
                                          onVer={documento => abrirDocumentoSoloLectura(documento, notaIngresoOption)} readOnly />
                                      : <div className="rounded-xl border border-dashed px-3 py-5 text-sm text-muted-foreground">
                                          {relacion.estado === 'NO_ACREDITADA' ? 'Sin nota de ingreso.'
                                            : relacion.estado === 'NO_CONSULTADA' ? 'Vinculación pendiente de consulta.'
                                            : 'No se pudo verificar la vinculación.'}
                                        </div>}
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>
                      </section>
                    );
                    })
                  : null}

              </div>
            )}
          </CardContent>
        </Card>

        {principalPendientesId && facturasPendientesQuery.isError ? (
          <p role="alert" className="text-sm text-red-600">
            No se pudieron consultar las facturas pendientes de validación.
          </p>
        ) : null}
        {(["PENDIENTE_OCR", "IDENTIFICADO"] as const).map((clasificacion) => {
          const filas = facturasPendientes.filter(p => p.clasificacion === clasificacion);
          if (!principalPendientesId || !facturasPendientes.length) return null;
          return (
            <Card key={clasificacion}>
              <CardHeader>
                <CardTitle>{clasificacion === "PENDIENTE_OCR" ? "PENDIENTES DE OCR" : "DOCUMENTOS IDENTIFICADOS"}</CardTitle>
                <p className="text-sm text-muted-foreground">Archivos persistidos de esta OC/OS pendientes de completar su flujo.</p>
              </CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-3">
                {!filas.length ? <p className="text-sm text-muted-foreground">No hay documentos en esta sección.</p> : null}
                {filas.map(pendiente => (
                  <FacturaPendienteCard key={`${pendiente.documentoId}:${pendiente.archivoId}`}
                    pendiente={pendiente} readOnly={modoSoloLectura}
                    loading={abriendoPendiente || modalAbierto || versionPendienteEnCurso}
                    onVer={() => pendiente.ocrResultadoId ? void abrirOcrPendiente(pendiente, true) : abrirFacturaManualPendiente(pendiente, true)}
                    onValidar={() => pendiente.ocrResultadoId ? void abrirOcrPendiente(pendiente) : abrirFacturaManualPendiente(pendiente)}
                    onVersion={() => void agregarVersionPendiente(pendiente)} />
                ))}
              </CardContent>
            </Card>
          );
        })}

        {documentosSinPrincipal.length ? (
          <Card>
            <CardHeader>
              <CardTitle>Adjuntos sin principal explícito</CardTitle>
              <p className="text-sm text-muted-foreground">
                Estos documentos pertenecen al expediente, pero todavía no tienen
                una asociación explícita con ningún documento principal.
              </p>
            </CardHeader>

            <CardContent className="grid gap-3 md:grid-cols-3">
              {DOCUMENTO_ADJUNTO_OPTIONS.map((item) => {
                const documentos =
                  documentosSinPrincipalPorRelacion.get(
                    item.tipoRelacionSugerida,
                  ) ?? [];

                if (!documentos.length) return null;

                return (
                  <div
                    key={`sin-principal-${item.tipoRelacionSugerida}`}
                    className="rounded-xl border p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-medium">{item.label}</div>
                      <span className="rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground">
                        {item.tipoEsperado}
                      </span>
                    </div>

                    <DocumentoAdjuntoRelacionResumen
                      option={item}
                      documentos={documentos}
                      onVerValidar={(doc) => abrirDocumentoExistente(doc, item)}
                      onVerVersiones={(doc) =>
                        abrirHistorialVersiones(doc, item)
                      }
                    />
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ) : null}
      </main>


      <OcrProcessingDialog
        open={processingStep !== "idle"}
        step={processingStep}
        filename={processingFileName}
        documentLabel={accionActual?.label}
        errorMessage={processingError}
        onClose={() => {
          setProcessingStep("idle");
          setProcessingError(null);
        }}
      />

      <Modal
        isOpen={Boolean(edicionOcos)}
        onClose={() => {
          if (!edicionOcos?.saving) setEdicionOcos(null);
        }}
        className="mx-4 max-w-3xl p-5 md:p-6"
      >
        {edicionOcos ? (
          <div className="space-y-5">
            <div className="pr-10">
              <div className="text-lg font-semibold">
                Editar {edicionOcos.option.tipoEsperado}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Se actualizarán únicamente los datos del documento existente.
                El archivo y el OCR histórico se conservan.
              </p>
            </div>

            {edicionOcos.error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                {edicionOcos.error}
              </div>
            ) : null}

            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span className="font-medium">Número</span>
                <Input
                  value={edicionOcos.numero}
                  onChange={(event) =>
                    setEdicionOcos((current) =>
                      current ? { ...current, numero: event.target.value } : current,
                    )
                  }
                />
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium">Fecha de emisión</span>
                <Input
                  type="date"
                  value={edicionOcos.fechaEmision}
                  onChange={(event) =>
                    setEdicionOcos((current) =>
                      current
                        ? { ...current, fechaEmision: event.target.value }
                        : current,
                    )
                  }
                />
              </label>

              <div className="space-y-1 text-sm">
                <span className="font-medium">RUC proveedor</span>
                <Input
                  value={edicionOcos.rucEmisor}
                  inputMode="numeric"
                  maxLength={11}
                  disabled={edicionOcos.saving}
                  onChange={(event) => {
                    const ruc = event.target.value.replace(/\D/g, "").slice(0, 11);
                    setEdicionOcos((current) =>
                      current
                        ? {
                            ...current,
                            rucEmisor: ruc,
                            proveedor:
                              ruc === current.rucEmisor ? current.proveedor : "",
                            error: null,
                          }
                        : current,
                    );
                  }}
                  onBlur={() => {
                    void resolverProveedorOcosAlSalirDelRuc();
                  }}
                />
                <span className="block text-xs text-muted-foreground">
                  La razón social se consulta automáticamente al salir del campo.
                </span>
              </div>

              <label className="space-y-1 text-sm md:col-span-2">
                <span className="font-medium">Razón social</span>
                <Input value={edicionOcos.proveedor} readOnly />
                <span className="block text-xs text-muted-foreground">
                  Derivada del catálogo de proveedores según el RUC.
                </span>
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium">Monto total</span>
                <Input
                  value={edicionOcos.montoTotal}
                  onChange={(event) =>
                    setEdicionOcos((current) =>
                      current ? { ...current, montoTotal: event.target.value } : current,
                    )
                  }
                />
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium">Moneda</span>
                <Input
                  value={edicionOcos.moneda}
                  onChange={(event) =>
                    setEdicionOcos((current) =>
                      current ? { ...current, moneda: event.target.value } : current,
                    )
                  }
                />
              </label>

              <label className="space-y-1 text-sm md:col-span-2">
                <span className="font-medium">Cotización</span>
                <Input
                  value={edicionOcos.cotizacion}
                  onChange={(event) =>
                    setEdicionOcos((current) =>
                      current ? { ...current, cotizacion: event.target.value } : current,
                    )
                  }
                />
              </label>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={edicionOcos.saving}
                onClick={() => setEdicionOcos(null)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={edicionOcos.saving}
                onClick={() => {
                  void guardarEdicionOcosConfirmada();
                }}
              >
                {edicionOcos.saving ? "Guardando..." : "Guardar"}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        isOpen={Boolean(edicionFactura)}
        onClose={() => {
          if (!edicionFactura?.saving) setEdicionFactura(null);
        }}
        className="mx-4 max-w-3xl p-5 md:p-6"
      >
        {edicionFactura ? (
          <div className="space-y-5">
            <div className="pr-10">
              <div className="text-lg font-semibold">Editar Factura</div>
              <p className="mt-1 text-sm text-muted-foreground">
                Se actualizarán únicamente los datos del documento existente.
                El archivo, OCR histórico y grupo documental se conservan.
              </p>
            </div>

            {edicionFactura.error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                {edicionFactura.error}
              </div>
            ) : null}

            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span className="font-medium">Número</span>
                <Input
                  value={edicionFactura.numero}
                  onChange={(event) =>
                    setEdicionFactura((current) =>
                      current ? { ...current, numero: event.target.value } : current,
                    )
                  }
                />
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium">Serie</span>
                <Input
                  value={edicionFactura.serie}
                  onChange={(event) =>
                    setEdicionFactura((current) =>
                      current ? { ...current, serie: event.target.value } : current,
                    )
                  }
                />
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium">Fecha de emisión</span>
                <Input
                  type="date"
                  value={edicionFactura.fechaEmision}
                  onChange={(event) =>
                    setEdicionFactura((current) =>
                      current
                        ? { ...current, fechaEmision: event.target.value }
                        : current,
                    )
                  }
                />
              </label>

              <div className="space-y-1 text-sm">
                <span className="font-medium">RUC proveedor</span>
                <div className="flex gap-2">
                  <Input
                    value={edicionFactura.rucEmisor}
                    onChange={(event) =>
                      setEdicionFactura((current) =>
                        current
                          ? { ...current, rucEmisor: event.target.value, error: null }
                          : current,
                      )
                    }
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={edicionFactura.saving}
                    onClick={() => {
                      void resolverProveedorCatalogoPorRuc(edicionFactura.rucEmisor)
                        .then((proveedor) =>
                          setEdicionFactura((current) =>
                            current
                              ? {
                                  ...current,
                                  proveedor: proveedor ?? current.proveedor,
                                  error: proveedor
                                    ? null
                                    : "Proveedor no encontrado en catálogo; se conservará la razón social actual.",
                                }
                              : current,
                          ),
                        )
                        .catch((error: unknown) =>
                          setEdicionFactura((current) =>
                            current
                              ? {
                                  ...current,
                                  error:
                                    error instanceof Error
                                      ? error.message
                                      : "No se pudo resolver el proveedor.",
                                }
                              : current,
                          ),
                        );
                    }}
                  >
                    Buscar
                  </Button>
                </div>
              </div>

              <label className="space-y-1 text-sm md:col-span-2">
                <span className="font-medium">Razón social</span>
                <Input value={edicionFactura.proveedor} readOnly />
                <span className="block text-xs text-muted-foreground">
                  Derivada del catálogo de proveedores según el RUC.
                </span>
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium">Monto total</span>
                <Input
                  value={edicionFactura.montoTotal}
                  onChange={(event) =>
                    setEdicionFactura((current) =>
                      current
                        ? { ...current, montoTotal: event.target.value }
                        : current,
                    )
                  }
                />
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium">Moneda</span>
                <Input
                  value={edicionFactura.moneda}
                  onChange={(event) =>
                    setEdicionFactura((current) =>
                      current ? { ...current, moneda: event.target.value } : current,
                    )
                  }
                />
              </label>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={edicionFactura.saving}
                onClick={() => setEdicionFactura(null)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={edicionFactura.saving}
                onClick={() => {
                  void guardarEdicionFacturaConfirmada();
                }}
              >
                {edicionFactura.saving ? "Guardando..." : "Guardar"}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {previewDuplicadoArchivoId !== null ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa del documento"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setPreviewDuplicadoArchivoId(null);
            }
          }}
        >
          <div className="relative w-full max-w-6xl rounded-2xl bg-background p-4 pt-12 shadow-2xl">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute right-3 top-2 z-20"
              aria-label="Cerrar vista previa"
              onClick={() => setPreviewDuplicadoArchivoId(null)}
            >
              <X className="h-5 w-5" />
            </Button>

            <PreviewDocumento
              key={String(previewDuplicadoArchivoId)}
              archivoId={previewDuplicadoArchivoId}
              title="Vista previa del documento"
              className="max-h-[80vh]"
            />
          </div>
        </div>
      ) : null}

      <VersionesDocumentoModal
        state={versionesModal}
        loading={versionesLoading}
        error={versionesError}
        onClose={() => {
          setVersionesModal(null);
          setVersionesError(null);
        }}
        onPreview={abrirPreviewVersion}
      />

      <div className="flex flex-wrap gap-2">
        {[...DOCUMENTO_PRINCIPAL_OPTIONS, ...DOCUMENTO_ADJUNTO_OPTIONS]
          .filter(option => ['OC','OS'].includes(String(option.tipoEsperado)))
          .map(option => {
            const grupo = option.tipoEsperado === 'FACTURA' ? 'adjunto' as const : 'principal' as const;
            return <Button key={option.tipoEsperado} type="button" variant="outline"
              disabled={modoSoloLectura || (grupo === 'adjunto' && !principalSeleccionado)}
              onClick={async () => {
                try {
                  const temp = await recuperarTemporalCompras({ canalIngreso: "COMPRAS_EDITAR_UPLOAD", expedienteId: Number(id),
                    tipoDocumental: option.tipoEsperado as 'OC' | 'OS' | 'FACTURA',
                    ...(grupo === 'adjunto' ? { documentoBaseId: Number(getDocumentoId(principalSeleccionado)) } : {}) });
                  if (!temp) { setMensajeValidacion('No hay una carga temporal pendiente.'); return; }
                  setAccionActual({ ...option, grupo }); setPendienteManualAbierto(null); setPendienteOcrAbierto(null);
                  setModalSoloLectura(false); setResultadoModal(temp); setModalAbierto(true);
                } catch (error) { setMensajeValidacion(error instanceof Error ? error.message : 'No se pudo recuperar TEMP'); }
              }}>Recuperar {option.label} pendiente</Button>;
          })}
      </div>
      {regularizacionContexto && <RegularizarFacturaRecepcionModal key={`${id}:${regularizacionContexto}`}
        expedienteId={Number(id)} documentoBaseId={regularizacionContexto}
        onClose={()=>setRegularizacionContexto(null)}
        onExistingLinked={async()=>{await Promise.all([
          queryClient.invalidateQueries({queryKey:['expediente-documentos',String(id)]}),
          queryClient.invalidateQueries({queryKey:['compras-c06-recepciones',Number(id)]}),
        ]);}} onSelected={recepcion=>{
          if (regularizacionContexto!==Number(getDocumentoId(principalSeleccionado)) || !facturaOption) {
            setMensajeValidacion('La OC/OS seleccionada cambió. Abra nuevamente la regularización.'); return;
          }
          regularizacionRef.current={documentoBaseId:regularizacionContexto,recepcion};
          setRegularizacionContexto(null); iniciarSeleccionArchivo(facturaOption,'adjunto');
        }}/>}

      <OcrValidationModal
        open={modalAbierto}
        resultado={resultadoModal}
        fallbackArchivoId={archivoIdModal}
        expedienteContexto={{
          id,
          codigo,
          descripcion,
          empresa,
          rucComprador,
          rucProveedor: (resultadoModal as any)?.temporal && (resultadoModal as any)?.tipoDocumental === "FACTURA" ? undefined : principalProveedorRuc,
          razonSocialProveedor: (resultadoModal as any)?.temporal && (resultadoModal as any)?.tipoDocumental === "FACTURA" ? undefined : principalProveedorNombre,
        }}
        onClose={() => {
          setModalAbierto(false);
          if (pendienteOcrAbierto) {
            setPendienteOcrAbierto(null);
            return;
          }
          if (pendienteManualAbierto) {
            setPendienteManualAbierto(null);
            return;
          }

          const recovery = ocrUploadRecoveryRef.current;
          if (recovery) {
            setMensajeValidacion(
              `El archivo ${recovery.filename} ya fue cargado y tiene una validación OCR pendiente. Reanuda esa carga; no vuelvas a subir el PDF.`,
            );
          }
        }}
        onSave={
          pendienteManualAbierto
            ? undefined
            : pendienteOcrAbierto
              ? (form) => validarOcrPersistido(form, "guardar")
              : guardarCambiosOcr
        }
        onConfirm={
          pendienteManualAbierto
            ? confirmarFacturaManualPendiente
            : pendienteOcrAbierto
              ? (form) => validarOcrPersistido(form, "confirmar")
              : confirmarOcrFinal
        }
        onReject={
          (resultadoModal as any)?.tempId ? () => { setModalAbierto(false); setMensajeValidacion("Carga temporal conservada para revisión posterior."); } : pendienteManualAbierto
            ? undefined
            : pendienteOcrAbierto
              ? (form) => validarOcrPersistido(form, "rechazar")
              : rechazarOcrFinal
        }
        formularioContexto="COMPRAS"
        modo={pendienteManualAbierto ? "pendiente_manual" : "ocr"}
        tipoDocumentalBloqueado={Boolean(pendienteManualAbierto)}
        readOnly={modalSoloLectura}
      />
    </>
  );
}
