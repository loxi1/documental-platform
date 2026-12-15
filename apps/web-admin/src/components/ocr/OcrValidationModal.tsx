"use client";

import Link from "next/link";
import { BANCO_OPTIONS, MONEDA_OPTIONS, hasCatalogValue } from "@/constants/catalogos";
import { api } from "@/services/api";
import {
  buscarProveedoresCatalogo,
  getDocumentoDuplicadoDetailsFromError,
  type DocumentoDuplicadoEnExpedienteDetails,
} from "@/services/ocr-procesamiento";
import { useEffect, useMemo, useRef, useState } from "react";

const TIPOS_DOCUMENTALES = [
  "OC",
  "OS",
  "FACTURA",
  "GUIA",
  "NOTA_INGRESO",
  "RECIBO_HONORARIO",
  "TRANSFERENCIA",
  "DETRACCION",
] as const;

type TipoDocumental = (typeof TIPOS_DOCUMENTALES)[number] | string;

type FormState = {
  tipoDocumental: TipoDocumental;
  numero: string;
  serie: string;
  fechaEmision: string;
  proveedor: string;
  rucProveedor: string;
  rucComprador: string;
  rucEmisor: string;
  razonSocial: string;
  montoTotal: string;
  moneda: string;
  cotizacion: string;
  codigoExpediente: string;
  claveDocumental: string;
  documentoRelacionado: string;
  numeroOperacion: string;
  fechaPago: string;
  banco: string;
  comprobante: string;
  observacion: string;
};

export type OcrValidationExpedienteContexto = {
  id?: string | number | null;
  codigo?: string | null;
  descripcion?: string | null;
  empresa?: string | null;
  rucComprador?: string | null;
  rucProveedor?: string | null;
  razonSocialProveedor?: string | null;
};

type ContextoVisualGuiaNi = {
  guiaDocumentoId: number;
  identidadDisponible: boolean;
  numero?: string;
  proveedor?: string;
  ruc?: string;
};

type OcrValidationModalProps = {
  contextoGuiaNi?: ContextoVisualGuiaNi;
  open: boolean;
  resultado: unknown;
  fallbackArchivoId?: string | number;
  onClose: () => void;
  expedienteContexto?: OcrValidationExpedienteContexto;
  onSave?: (form: FormState) => void | Promise<void>;
  onConfirm?: (form: FormState) => void | Promise<void>;
  onReject?: (form: FormState) => void | Promise<void>;
  onAgregarComoVersion?: (details: DocumentoDuplicadoEnExpedienteDetails) => void | Promise<void>;
  modoVersionDocumentoExistente?: {
    documentoId: string | number;
    archivoId: string | number;
    metadataVigente: Partial<FormState>;
  };
  onConfirmarVersion?: () => void | Promise<void>;
  tiposDocumentalesPermitidos?: readonly string[];
  tipoDocumentalInicial?: string;
  tipoDocumentalBloqueado?: boolean;
  /**
   * Contexto visual/operativo del formulario.
   * En Almacén se ocultan campos que el backend ya deriva desde el expediente
   * o desde catálogos, para mantener el modal compacto.
   */
  formularioContexto?: "ALMACEN" | "COMPRAS" | "FINANZAS";
  modo?: "ocr" | "pendiente_manual" | "pendiente_manual_almacen";
  preserveEditedFieldsOnResult?: boolean;
  actionsDisabled?: boolean;
  statusMessage?: string | null;
  readOnlyDescription?: string;
  readOnly?: boolean;
};

function mergeOcrFields(current: FormState, incoming: FormState, edited: Set<keyof FormState>): FormState {
  const merged = { ...incoming };
  for (const key of edited) Object.assign(merged, { [key]: current[key] });
  return merged;
}

function camposObligatoriosAlmacen(form: FormState): string[] {
  const tipo = normalizeTipoParaUi(form.tipoDocumental);
  const requeridos: Array<keyof FormState> = tipo === 'GUIA'
    ? ['serie', 'numero', 'fechaEmision', 'rucEmisor']
    : tipo === 'NOTA_INGRESO' ? ['numero', 'fechaEmision'] : [];
  return requeridos.filter(campo => !String(form[campo] ?? '').trim());
}

function getProviderRuc(form: FormState): string {
  return ['OC', 'OS'].includes(String(form.tipoDocumental).toUpperCase())
    ? form.rucProveedor.trim() || form.rucEmisor.trim()
    : form.rucEmisor.trim() || form.rucProveedor.trim();
}

function applyProviderFieldEdit(current: FormState, name: keyof FormState, value: string): FormState {
  if (name === 'rucProveedor' || name === 'rucEmisor') {
    const ruc = value.replace(/\D/g, '').slice(0, 11);
    return { ...current, rucProveedor: ruc, rucEmisor: ruc };
  }
  if (name === 'proveedor' || name === 'razonSocial') {
    return { ...current, proveedor: value, razonSocial: value };
  }
  return { ...current, [name]: value };
}

function providerLookupIsCurrent(current: FormState, ticket: { ruc: string; tipo: string; revision: number }, revision: number): boolean {
  return revision === ticket.revision && current.tipoDocumental === ticket.tipo && getProviderRuc(current) === ticket.ruc;
}

function texto(value: unknown, fallback = "—") {
  if (value === null || value === undefined || value === "") return fallback;
  return String(value);
}

function normalizeTipoParaUi(value: unknown, fallback: TipoDocumental = "OC"): TipoDocumental {
  const tipo = String(value ?? "").trim().toUpperCase();

  if (tipo === "GUIA_REMISION" || tipo === "GUÍA") return "GUIA";
  if (tipo === "NI" || tipo === "NOTA INGRESO") return "NOTA_INGRESO";

  return (tipo || fallback) as TipoDocumental;
}

function parseMaybeJson(value: unknown): Record<string, unknown> | null {
  if (!value) return null;

  if (typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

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

function getRecord(source: Record<string, unknown> | null, key: string) {
  return parseMaybeJson(source?.[key]);
}

function getRaw(resultado: unknown) {
  return parseMaybeJson(resultado) ?? {};
}

function getMetadata(resultado: unknown) {
  const raw = getRaw(resultado);

  return (
    parseMaybeJson(raw.metadata) ??
    parseMaybeJson(raw.metadataOcr) ??
    parseMaybeJson(raw.metadata_ocr) ??
    {}
  );
}

function getArchivoInfo(resultado: unknown) {
  const raw = getRaw(resultado);
  const metadata = getMetadata(resultado);
  const archivo = getRecord(metadata, "archivo") ?? getRecord(raw, "archivo");

  const nombre =
    raw.nombreArchivo ??
    raw.nombre_archivo ??
    archivo?.filename ??
    archivo?.nombreArchivo ??
    archivo?.nombre_archivo ??
    archivo?.filename_original ??
    metadata.nombreArchivo ??
    metadata.nombre_archivo ??
    metadata.filename ??
    "Documento OCR";

  const storageProvider =
    raw.storageProvider ??
    raw.storage_provider ??
    archivo?.storageProvider ??
    archivo?.storage_provider ??
    metadata.storageProvider ??
    metadata.storage_provider ??
    "R2";

  const storageBucket =
    raw.storageBucket ??
    raw.storage_bucket ??
    archivo?.storageBucket ??
    archivo?.storage_bucket ??
    metadata.storageBucket ??
    metadata.storage_bucket ??
    "—";

  const storageKey =
    raw.storageKey ??
    raw.storage_key ??
    archivo?.storageKey ??
    archivo?.storage_key ??
    metadata.storageKey ??
    metadata.storage_key ??
    "—";

  const previewUrl =
    raw.signedUrl ??
    raw.signed_url ??
    raw.publicUrl ??
    raw.public_url ??
    archivo?.signedUrl ??
    archivo?.signed_url ??
    archivo?.publicUrl ??
    archivo?.public_url ??
    metadata.signedUrl ??
    metadata.signed_url ??
    metadata.publicUrl ??
    metadata.public_url ??
    null;

  return {
    nombre: texto(nombre),
    storageProvider: texto(storageProvider),
    storageBucket: texto(storageBucket),
    storageKey: texto(storageKey),
    previewUrl: previewUrl ? String(previewUrl) : null,
  };
}

function getExpedienteVinculado(resultado: unknown) {
  const raw = getRaw(resultado);
  const metadata = getMetadata(resultado);

  return (
    parseMaybeJson(raw.expedienteVinculado) ??
    parseMaybeJson(raw.expediente_vinculado) ??
    parseMaybeJson(raw.vinculoExpediente) ??
    parseMaybeJson(raw.vinculo_expediente) ??
    getRecord(metadata, "expedienteVinculado") ??
    getRecord(metadata, "expediente_vinculado") ??
    getRecord(metadata, "vinculoExpediente") ??
    getRecord(metadata, "vinculo_expediente") ??
    null
  );
}

function getExpedienteInfo(resultado: unknown, expedienteContexto?: OcrValidationExpedienteContexto) {
  const raw = getRaw(resultado);
  const metadata = getMetadata(resultado);
  const vinculado = getExpedienteVinculado(resultado);
  const contextoCarga = parseMaybeJson(raw.contextoCarga) ?? getRecord(metadata, "contextoCarga");

  const id =
    expedienteContexto?.id ??
    raw.expedienteId ??
    raw.expediente_id ??
    vinculado?.id ??
    vinculado?.expedienteId ??
    vinculado?.expediente_id ??
    contextoCarga?.expedienteId ??
    contextoCarga?.expediente_id ??
    metadata.expedienteId ??
    metadata.expediente_id ??
    null;

  return {
    id: id ? String(id) : "",
    codigo: texto(
      expedienteContexto?.codigo ??
        vinculado?.codigoExpediente ??
        vinculado?.codigo_expediente ??
        raw.codigoExpediente ??
        raw.codigo_expediente ??
        contextoCarga?.codigoExpediente ??
        contextoCarga?.codigo_expediente ??
        metadata.codigoExpediente ??
        metadata.codigo_expediente,
      "",
    ),
    descripcion: texto(
      expedienteContexto?.descripcion ?? vinculado?.descripcion ?? vinculado?.nombre ?? vinculado?.detalle,
      "",
    ),
    empresa: texto(
      expedienteContexto?.empresa ??
        vinculado?.empresaCodigo ??
        vinculado?.empresa_codigo ??
        raw.empresaCodigo ??
        raw.empresa_codigo ??
        metadata.empresaCodigo ??
        metadata.empresa_codigo,
      "",
    ),
  };
}

function buildInitialForm(resultado: unknown, expedienteContexto?: OcrValidationExpedienteContexto): FormState {
  const raw = getRaw(resultado);
  const metadata = getMetadata(resultado);
  const contextoCarga = parseMaybeJson(raw.contextoCarga) ?? getRecord(metadata, "contextoCarga");
  const tipoNormalizado = texto(
    raw.tipoDocumental ?? raw.tipo_documental ?? metadata.tipoDocumental ?? metadata.tipoPropuesto,
    "",
  ).toUpperCase();

  const textoOcr = getRecord(raw, "texto") ?? getRecord(metadata, "texto");

  const esFactura = tipoNormalizado === "FACTURA";

  const rucEmisor = esFactura
    ? texto(
        raw.rucEmisor ??
          raw.ruc_emisor ??
          metadata.rucEmisor ??
          metadata.ruc_emisor ??
          raw.proveedorRuc ??
          metadata.proveedorRuc ??
          expedienteContexto?.rucProveedor,
        "",
      )
    : texto(
        raw.rucEmisor ??
          raw.ruc_emisor ??
          metadata.rucEmisor ??
          metadata.ruc_emisor ??
          raw.ruc ??
          metadata.ruc,
        "",
      );
  
  const proveedor = esFactura
    ? texto(
        raw.proveedor ??
          raw.proveedorNombre ??
          raw.razonSocialEmisor ??
          raw.razon_social_emisor ??
          metadata.proveedor ??
          metadata.proveedorNombre ??
          metadata.razonSocialEmisor ??
          metadata.razon_social_emisor ??
          expedienteContexto?.razonSocialProveedor,
        "",
      )
    : texto(
        raw.proveedor ??
          raw.proveedorNombre ??
          raw.razonSocialEmisor ??
          metadata.proveedor ??
          metadata.proveedorNombre ??
          metadata.razonSocialEmisor ??
          metadata.razonSocial ??
          metadata.razon_social,
        "",
      );
  
  const rucProveedor = esFactura
    ? texto(
        raw.rucProveedor ??
          raw.ruc_proveedor ??
          raw.proveedorRuc ??
          metadata.rucProveedor ??
          metadata.ruc_proveedor ??
          metadata.proveedorRuc ??
          expedienteContexto?.rucProveedor,
        "",
      )
    : texto(
        raw.rucProveedor ??
          raw.ruc_proveedor ??
          raw.proveedorRuc ??
          raw.rucEmisor ??
          raw.ruc_emisor ??
          raw.ruc ??
          metadata.rucProveedor ??
          metadata.ruc_proveedor ??
          metadata.proveedorRuc ??
          metadata.rucEmisor ??
          metadata.ruc_emisor ??
          metadata.ruc,
        "",
      );

  return {
    tipoDocumental: normalizeTipoParaUi(
      raw.tipoDocumental ?? raw.tipo_documental ?? metadata.tipoDocumental ?? metadata.tipo_documental,
      "OC",
    ),
    numero: texto(raw.numero ?? metadata.numero, ""),
    serie: texto(raw.serie ?? metadata.serie, ""),
    fechaEmision: texto(raw.fechaEmision ?? raw.fecha_emision ?? metadata.fechaEmision ?? metadata.fecha_emision, ""),    
    proveedor,
    rucProveedor,
    rucComprador: texto(
      raw.rucComprador ??
        raw.ruc_comprador ??
        metadata.rucComprador ??
        metadata.ruc_comprador ??
        expedienteContexto?.rucComprador,
      "",
    ),
    rucEmisor,
    razonSocial: texto(
      raw.razonSocial ??
        raw.razon_social ??
        raw.razonSocialEmisor ??
        raw.razon_social_emisor ??
        raw.proveedor ??
        metadata.razonSocial ??
        metadata.razon_social ??
        metadata.razonSocialEmisor ??
        metadata.razon_social_emisor ??
        metadata.proveedor ??
        (esFactura ? expedienteContexto?.razonSocialProveedor : undefined),
      "",
    ),
    // GET OCR preserves the persisted extraction envelope: metadata.metadata.
    // Edited source data takes precedence over the original extraction fields.
    montoTotal: texto(
      getRecord(metadata, "metadata")?.montoTotal ??
        getRecord(metadata, "metadata")?.monto_total ??
        metadata.montoTotal ?? metadata.monto_total ?? raw.montoTotal ?? raw.monto_total,
      "",
    ),
    moneda: normalizarMonedaOcr(
      raw.moneda ?? metadata.moneda,
      textoOcr?.preview ?? raw.texto ?? metadata.texto,
    ),
    cotizacion: texto(raw.cotizacion ?? metadata.cotizacion, ""),
    codigoExpediente: texto(
      raw.codigoExpediente ??
        raw.codigo_expediente ??
        metadata.codigoExpediente ??
        metadata.codigo_expediente ??
        contextoCarga?.codigoExpediente ??
        contextoCarga?.codigo_expediente ??
        expedienteContexto?.codigo,
      "",
    ),
    claveDocumental: texto(raw.claveDocumental ?? raw.clave_documental ?? metadata.claveDocumental ?? metadata.clave_documental, ""),
    documentoRelacionado: texto(
      raw.documentoRelacionado ??
        raw.documento_relacionado ??
        raw.ordenCompra ??
        raw.orden_compra ??
        metadata.documentoRelacionado ??
        metadata.documento_relacionado ??
        metadata.ordenCompra ??
        metadata.orden_compra,
      "",
    ),
    numeroOperacion: texto(
      raw.numeroOperacion ??
        raw.numero_operacion ??
        raw.numeroConstancia ??
        raw.numero_constancia ??
        metadata.numeroOperacion ??
        metadata.numero_operacion ??
        metadata.numeroConstancia ??
        metadata.numero_constancia ??
        raw.numero ??
        metadata.numero,
      "",
    ),
    fechaPago: texto(
      raw.fechaPago ??
        raw.fecha_pago ??
        metadata.fechaPago ??
        metadata.fecha_pago ??
        raw.fechaEmision ??
        raw.fecha_emision ??
        metadata.fechaEmision ??
        metadata.fecha_emision,
      "",
    ),
    banco: texto(raw.banco ?? metadata.banco, ""),
    comprobante: texto(
      raw.comprobante ??
        raw.documentoRelacionado ??
        raw.documento_relacionado ??
        metadata.comprobante ??
        metadata.documentoRelacionado ??
        metadata.documento_relacionado,
      "",
    ),
    observacion: texto(raw.observacion, ""),
  };
}


function mergeFormConMetadataVigente(
  detectado: FormState,
  metadataVigente?: Partial<FormState>,
): FormState {
  if (!metadataVigente) return detectado;

  const next: FormState = { ...detectado };
  for (const key of Object.keys(metadataVigente) as Array<keyof FormState>) {
    const value = metadataVigente[key];
    if (value !== undefined && value !== null) {
      (next as unknown as Record<string, string>)[key] = String(value);
    }
  }
  return next;
}

function buildInitialFormParaModo(
  resultado: unknown,
  expedienteContexto: OcrValidationExpedienteContexto | undefined,
  metadataVigente?: Partial<FormState>,
  modo: "ocr" | "pendiente_manual" | "pendiente_manual_almacen" = "ocr",
) {
  const form = mergeFormConMetadataVigente(
    buildInitialForm(resultado, expedienteContexto),
    metadataVigente,
  );

  if (modo === "pendiente_manual") {
    return {
      ...form,
      tipoDocumental: "FACTURA",
      claveDocumental: "",
      rucComprador: "",
      codigoExpediente: "",
    };
  }

  return form;
}

function normalizeComparacionVersion(value: unknown) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
}

function camposPorTipo(tipo: string, formularioContexto?: "ALMACEN" | "COMPRAS" | "FINANZAS"): Array<keyof FormState> {
  const normalizado = tipo.toUpperCase();
  const esAlmacen = formularioContexto === "ALMACEN";
  const esFinanzas = formularioContexto === "FINANZAS";

  if (normalizado === "FACTURA") {
    if (esAlmacen) {
      return ["serie", "numero", "fechaEmision", "rucEmisor", "montoTotal", "moneda"];
    }

    return [
      "serie",
      "numero",
      "fechaEmision",
      "rucEmisor",
      "rucComprador",
      "razonSocial",
      "montoTotal",
      "moneda",
    ];
  }

  if (normalizado === "GUIA" || normalizado === "GUIA_REMISION") {
    if (esAlmacen) {
      return ["serie", "numero", "fechaEmision", "rucEmisor"];
    }

    return [
      "serie",
      "numero",
      "fechaEmision",
      "rucEmisor",
      "rucComprador",
      "proveedor",
    ];
  }

  if (normalizado === "NOTA_INGRESO") {
    if (esAlmacen) {
      return ["numero", "fechaEmision"];
    }

    return [
      "numero",
      "fechaEmision",
      "proveedor",
      "rucProveedor",
      "documentoRelacionado",
    ];
  }

  if (
    normalizado === "TRANSFERENCIA" ||
    normalizado === "PAGO_TRANSFERENCIA"
  ) {
    return [
      "numeroOperacion",
      "fechaPago",
      "banco",
      "montoTotal",
      "moneda",
    ];
  }

  if (
    normalizado === "DETRACCION" ||
    normalizado === "PAGO_DETRACCION"
  ) {
    return [
      "numeroOperacion",
      "fechaPago",
      "banco",
      "montoTotal",
      "moneda",
    ];
  }

  if (esFinanzas) {
    return ["numeroOperacion", "fechaPago", "banco", "montoTotal", "moneda"];
  }

  return [
    "numero",
    "fechaEmision",
    "proveedor",
    "rucProveedor",
    "rucComprador",
    "montoTotal",
    "moneda",
    "cotizacion",
  ];
}

const FIELD_LABELS: Record<keyof FormState, string> = {
  tipoDocumental: "Tipo documental",
  numero: "Número",
  serie: "Serie",
  fechaEmision: "Fecha emisión",
  proveedor: "Proveedor",
  rucProveedor: "RUC proveedor",
  rucComprador: "RUC comprador",
  rucEmisor: "RUC proveedor / emisor",
  razonSocial: "Razón social",
  montoTotal: "Monto total",
  moneda: "Moneda",
  cotizacion: "Cotización",
  codigoExpediente: "Código expediente",
  claveDocumental: "Clave documental",
  documentoRelacionado: "Documento relacionado",
  numeroOperacion: "Código operación / constancia",
  fechaPago: "Fecha pago",
  banco: "Banco",
  comprobante: "Factura / documento relacionado",
  observacion: "Observación",
};

function fieldSpanClass(name: keyof FormState) {
  if (["proveedor", "razonSocial", "documentoRelacionado", "comprobante"].includes(name)) {
    return "md:col-span-2";
  }

  return "";
}

function normalizarMonedaOcr(value: unknown, fallbackTexto?: unknown) {
  const raw = texto(value, "");
  const fallback = texto(fallbackTexto, "");
  const normalized = `${raw} ${fallback}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

  if (
    normalized.includes("DOLAR") ||
    normalized.includes("DOLARES") ||
    normalized.includes("USD") ||
    normalized.includes("US$")
  ) {
    return "DOLARES AMERICANOS";
  }

  if (
    normalized.includes("SOL") ||
    normalized.includes("SOLES") ||
    normalized.includes("PEN") ||
    normalized.includes("S/")
  ) {
    return "SOLES";
  }

  return raw;
}

function ReadOnlyInfo({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  if (!value.trim()) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p
        className={`mt-1 break-words text-sm font-semibold text-slate-900 dark:text-slate-100 ${
          mono ? "font-mono text-[13px] leading-5" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function FieldInput({
  name,
  value,
  onChange,
  readOnly = false,
}: {
  name: keyof FormState;
  value: string;
  onChange: (name: keyof FormState, value: string) => void;
  readOnly?: boolean;
}) {
  const baseClass = `mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-950 outline-none transition focus:border-slate-400 dark:border-slate-800 dark:text-slate-100 ${
    readOnly
      ? "bg-slate-50 text-slate-600 dark:bg-slate-900 dark:text-slate-300"
      : "bg-white dark:bg-slate-950"
  }`;

  const inputType = name === "fechaPago" || name === "fechaEmision" ? "date" : "text";

  return (
    <label className={`block ${fieldSpanClass(name)}`}>
      <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
        {FIELD_LABELS[name]}
      </span>

      {name === "moneda" ? (
        <select
          value={value}
          disabled={readOnly}
          onChange={(event) => onChange(name, event.target.value)}
          className={baseClass}
        >
          <option value="">Seleccionar moneda</option>
          {value && !hasCatalogValue(MONEDA_OPTIONS, value) ? (
            <option value={value}>{value}</option>
          ) : null}
          {MONEDA_OPTIONS.map((moneda) => (
            <option key={moneda.codigo} value={moneda.nombre}>
              {moneda.nombre}
            </option>
          ))}
        </select>
      ) : name === "banco" ? (
        <select
          value={value}
          disabled={readOnly}
          onChange={(event) => onChange(name, event.target.value)}
          className={baseClass}
        >
          <option value="">Seleccionar banco</option>
          {value && !hasCatalogValue(BANCO_OPTIONS, value) ? (
            <option value={value}>{value}</option>
          ) : null}
          {BANCO_OPTIONS.map((banco) => (
            <option key={banco.codigo} value={banco.nombre}>
              {banco.nombre}
            </option>
          ))}
        </select>
      ) : (
        <input
          type={inputType}
          value={value}
          readOnly={readOnly}
          onChange={(event) => {
            if (!readOnly) onChange(name, event.target.value);
          }}
          className={baseClass}
        />
      )}
    </label>
  );
}

export type { FormState as OcrValidationFormState };

export function OcrValidationModal({
  open,
  resultado,
  fallbackArchivoId,
  expedienteContexto,
  contextoGuiaNi,
  onClose,
  onSave,
  onConfirm,
  onReject,
  onAgregarComoVersion,
  modoVersionDocumentoExistente,
  onConfirmarVersion,
  tiposDocumentalesPermitidos,
  tipoDocumentalInicial,
  tipoDocumentalBloqueado = false,
  formularioContexto,
  modo = "ocr",
  readOnly = false,
  readOnlyDescription,
  preserveEditedFieldsOnResult = false,
  actionsDisabled = false,
  statusMessage,
}: OcrValidationModalProps) {
  const esModoVersionDocumentoExistente = Boolean(
    modoVersionDocumentoExistente,
  );

  const buildFormInicial = () => {
    const inicial = buildInitialFormParaModo(
      resultado,
      expedienteContexto,
      modoVersionDocumentoExistente?.metadataVigente,
      modo,
    );

    if (!tipoDocumentalInicial) return inicial;

    return {
      ...inicial,
      tipoDocumental: normalizeTipoParaUi(tipoDocumentalInicial),
    };
  };

  const editedFields = useRef(new Set<keyof FormState>());
  const providerRevision = useRef(0);
  const formSession = useRef<string | null>(null);
  const [form, setForm] = useState<FormState>(() => buildFormInicial());
  const [localMessage, setLocalMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [duplicadoDetails, setDuplicadoDetails] = useState<DocumentoDuplicadoEnExpedienteDetails | null>(null);
  const [submittingAction, setSubmittingAction] = useState<null | "save" | "confirm" | "reject" | "version">(null);
  const [previewUrlFromApi, setPreviewUrlFromApi] = useState<string | null>(null);
  const [previewArchivoIdFromApi, setPreviewArchivoIdFromApi] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [proveedorEstado, setProveedorEstado] = useState<"SIN_CONSULTAR" | "BUSCANDO" | "RESUELTO" | "NO_ENCONTRADO" | "ERROR_CONSULTA" | "SUGERENCIA">("SIN_CONSULTAR");
  const [proveedorOrigen, setProveedorOrigen] = useState<string>("");
  const [sugerenciaProveedor, setSugerenciaProveedor] = useState<{ ruc: string; tipo: string; revision: number; razonSocial: string } | null>(null);

  useEffect(() => {
    providerRevision.current += 1;
    if (!open) formSession.current = null;
    if (open) {
      const session = String(fallbackArchivoId ?? "");
      const preserve = preserveEditedFieldsOnResult && formSession.current === session;
      if (!preserve) editedFields.current.clear();
      const incoming = buildFormInicial();
      setForm(current => preserve ? mergeOcrFields(current, incoming, editedFields.current) : incoming);
      formSession.current = session;
      setLocalMessage(null);
      setActionError(null);
      setDuplicadoDetails(null);
      setProveedorEstado("SIN_CONSULTAR");
      setProveedorOrigen("");
      setSugerenciaProveedor(null);
    }
  }, [
    open,
    resultado,
    expedienteContexto,
    modoVersionDocumentoExistente,
    modo,
    tipoDocumentalInicial,
    fallbackArchivoId,
    preserveEditedFieldsOnResult,
  ]);

  useEffect(() => {
    if (!open) return;

    const rawArchivo = getArchivoInfo(resultado);
    if (rawArchivo.previewUrl) {
      setPreviewUrlFromApi(rawArchivo.previewUrl);
      setPreviewArchivoIdFromApi(
        fallbackArchivoId !== undefined && fallbackArchivoId !== null
          ? String(fallbackArchivoId)
          : null,
      );
      setPreviewError(null);
      return;
    }

    if (!fallbackArchivoId) {
      setPreviewUrlFromApi(null);
      setPreviewArchivoIdFromApi(null);
      return;
    }

    let cancelled = false;

    async function loadPreviewUrl() {
      try {
        setPreviewError(null);
        const response = await api.get(`/documentos/archivos/${fallbackArchivoId}/preview-url`);
        const payload = response.data?.data ?? response.data;
        const signedUrl =
          payload?.signedUrl ??
          payload?.signed_url ??
          payload?.publicUrl ??
          payload?.public_url ??
          null;

        if (!cancelled) {
          setPreviewUrlFromApi(signedUrl ? String(signedUrl) : null);
          setPreviewArchivoIdFromApi(String(fallbackArchivoId));
        }
      } catch (error) {
        if (!cancelled) {
          setPreviewUrlFromApi(null);
          setPreviewArchivoIdFromApi(String(fallbackArchivoId));
          setPreviewError(
            error instanceof Error
              ? error.message
              : "No se pudo preparar la vista previa del documento.",
          );
        }
      }
    }

    void loadPreviewUrl();

    return () => {
      cancelled = true;
    };
  }, [open, resultado, fallbackArchivoId]);

  const archivo = useMemo(() => getArchivoInfo(resultado), [resultado]);
  const fallbackArchivoIdActual =
    fallbackArchivoId !== undefined && fallbackArchivoId !== null
      ? String(fallbackArchivoId)
      : null;
  const previewUrl =
    previewArchivoIdFromApi === fallbackArchivoIdActual
      ? previewUrlFromApi ?? archivo.previewUrl
      : archivo.previewUrl;
  const expediente = useMemo(() => getExpedienteInfo(resultado, expedienteContexto), [resultado, expedienteContexto]);
  const tiposDisponibles = useMemo(() => {
    const base = (tiposDocumentalesPermitidos?.length ? tiposDocumentalesPermitidos : TIPOS_DOCUMENTALES)
      .map((tipo) => normalizeTipoParaUi(tipo))
      .filter(Boolean);

    return Array.from(new Set([...base, normalizeTipoParaUi(form.tipoDocumental)])).filter(Boolean);
  }, [form.tipoDocumental, tiposDocumentalesPermitidos]);
  const campos = useMemo(() => {
    const base = camposPorTipo(form.tipoDocumental, formularioContexto);

    if (modo === "pendiente_manual" && formularioContexto === "COMPRAS") {
      return base.filter((campo) => campo !== "rucComprador");
    }

    return base;
  }, [form.tipoDocumental, formularioContexto, modo]);
  const ocultarTipoDocumental =
    (formularioContexto === "ALMACEN" || formularioContexto === "FINANZAS") &&
    tipoDocumentalBloqueado;
  const ocultarExpedienteVinculado = false;
  const tipoDocumentoNormalizado = normalizeTipoParaUi(form.tipoDocumental);
  const permiteVersionadoDuplicado =
    formularioContexto === "ALMACEN" &&
    ["FACTURA", "GUIA", "GUIA_REMISION"].includes(tipoDocumentoNormalizado) &&
    Boolean(onAgregarComoVersion);
  const tipoProveedor = tipoDocumentoNormalizado;
  const resuelveProveedorPorRuc = [
    "OC",
    "OS",
    "FACTURA",
    "GUIA",
    "RECIBO_HONORARIO",
  ].includes(String(tipoProveedor));

  useEffect(() => {
    if (
      !open ||
      readOnly ||
      esModoVersionDocumentoExistente ||
      !resuelveProveedorPorRuc
    ) return;

    const ruc = getProviderRuc(form);
    const ticket = { ruc, tipo: form.tipoDocumental, revision: providerRevision.current };
    setSugerenciaProveedor(null);
    if (!/^\d{11}$/.test(ruc)) {
      setProveedorEstado("SIN_CONSULTAR");
      setProveedorOrigen("");
      setSugerenciaProveedor(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setProveedorEstado("BUSCANDO");
      try {
        const proveedores = await buscarProveedoresCatalogo(ruc, 20);
        const exacto = proveedores.find((item) => item.ruc === ruc);
        if (cancelled || providerRevision.current !== ticket.revision) return;

        if (!exacto) {
          setProveedorEstado("NO_ENCONTRADO");
          setProveedorOrigen("");

          setForm((current) => !providerLookupIsCurrent(current, ticket, providerRevision.current) ? current : ({
            ...current,
            razonSocial: current.razonSocial || current.proveedor,
            proveedor: current.proveedor || current.razonSocial,
            rucProveedor: ruc,
            rucEmisor: ruc,
          }));

          return;
        }

        const nombreActual = form.proveedor.trim() || form.razonSocial.trim();
        if (nombreActual) {
          const normalizarNombre = (value: string) => value.trim().replace(/\s+/g, " ").toUpperCase();
          const coincide = normalizarNombre(nombreActual) === normalizarNombre(exacto.razonSocial);
          setSugerenciaProveedor(coincide ? null : { ...ticket, razonSocial: exacto.razonSocial });
          setProveedorEstado(coincide ? "RESUELTO" : "SUGERENCIA");
          setProveedorOrigen(coincide ? "CATALOGO_PROVEEDORES" : "");
          return;
        }

        setForm((current) => !providerLookupIsCurrent(current, ticket, providerRevision.current) ? current : ({
          ...current,
          rucEmisor: ruc,
          rucProveedor: ruc,
          razonSocial: exacto.razonSocial,
          proveedor: exacto.razonSocial,
        }));
        setProveedorEstado("RESUELTO");
        setProveedorOrigen("CATALOGO_PROVEEDORES");
      } catch {
        if (!cancelled && providerRevision.current === ticket.revision) {
          setProveedorEstado("ERROR_CONSULTA");
          setProveedorOrigen("");
        }
      }
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    open,
    readOnly,
    esModoVersionDocumentoExistente,
    resuelveProveedorPorRuc,
    form.rucEmisor,
    form.rucProveedor,
    form.tipoDocumental,
  ]);
const accionesComprasSimplificadas = formularioContexto === "COMPRAS" &&
    ["OC", "OS", "FACTURA"].includes(String(form.tipoDocumental).toUpperCase());
  const accionesAlmacenSimplificadas = formularioContexto === "ALMACEN" &&
    ["GUIA", "GUIA_REMISION", "NOTA_INGRESO"].includes(String(form.tipoDocumental).toUpperCase());
  const esFactura = tipoProveedor === "FACTURA";
  const metadataDetectada = useMemo(
    () => buildInitialForm(resultado, expedienteContexto),
    [resultado, expedienteContexto],
  );
  const camposComparacionVersion = useMemo(() => {
    const extras: Array<keyof FormState> = esFactura
      ? ["razonSocial", "rucComprador"]
      : [];
    return Array.from(new Set([...campos, ...extras]));
  }, [campos, esFactura]);
  const diferenciasVersion = useMemo(
    () =>
      esModoVersionDocumentoExistente
        ? camposComparacionVersion
            .filter((campo) => campo !== "claveDocumental")
            .map((campo) => ({
              campo,
              vigente: String(form[campo] ?? ""),
              detectado: String(metadataDetectada[campo] ?? ""),
            }))
            .filter(
              ({ vigente, detectado }) =>
                normalizeComparacionVersion(vigente) !==
                normalizeComparacionVersion(detectado),
            )
        : [],
    [
      camposComparacionVersion,
      esModoVersionDocumentoExistente,
      form,
      metadataDetectada,
    ],
  );
  const proveedorEstadoVisible =
    readOnly &&
    proveedorEstado === "SIN_CONSULTAR" &&
    /^\d{11}$/.test(getProviderRuc(form)) &&
    Boolean((form.razonSocial || form.proveedor).trim())
      ? "RESUELTO"
      : proveedorEstado;

  if (!open) return null;

  function updateField(name: keyof FormState, value: string) {
    if (readOnly) return;
    editedFields.current.add(name);
    if (['rucProveedor', 'rucEmisor', 'tipoDocumental', 'proveedor', 'razonSocial'].includes(name)) {
      providerRevision.current += 1;
      setProveedorEstado('SIN_CONSULTAR');
      setProveedorOrigen('');
      setSugerenciaProveedor(null);
    }
    if (name === 'rucProveedor' || name === 'rucEmisor') {
      editedFields.current.add('rucProveedor');
      editedFields.current.add('rucEmisor');
    }
    if (name === 'proveedor' || name === 'razonSocial') {
      editedFields.current.add('proveedor');
      editedFields.current.add('razonSocial');
    }
    setForm((current) => applyProviderFieldEdit(current, name, value));
  }

  function aceptarSugerenciaProveedor() {
    if (!open || readOnly || esModoVersionDocumentoExistente || !sugerenciaProveedor ||
        !providerLookupIsCurrent(form, sugerenciaProveedor, providerRevision.current)) return;
    updateField("proveedor", sugerenciaProveedor.razonSocial);
  }

  async function runAction(action: "save" | "confirm" | "reject", callback?: (form: FormState) => void | Promise<void>) {
    if (readOnly || actionsDisabled || !callback) return;

    setSubmittingAction(action);
    setActionError(null);
    setDuplicadoDetails(null);
    setLocalMessage(null);

    try {
      await callback(form);
      if (action === "save") {
        setLocalMessage("Cambios guardados correctamente.");
      }
    } catch (error) {
      const duplicate = getDocumentoDuplicadoDetailsFromError(error);
      if (action === "confirm" && duplicate) {
        setDuplicadoDetails(duplicate);
      }
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo completar la acción solicitada.",
      );
    } finally {
      setSubmittingAction(null);
    }
  }

  function handleSave() {
    void runAction("save", onSave);
  }

  function handleConfirm() {
    setActionError(null);

    if (formularioContexto === 'ALMACEN') {
      const faltantes = camposObligatoriosAlmacen(form);
      if (faltantes.length) {
        setActionError(`Completa los campos obligatorios: ${faltantes.map(campo => FIELD_LABELS[campo as keyof FormState] ?? campo).join(', ')}.`);
        return;
      }
    }

    if (!expediente.id && !form.codigoExpediente.trim()) {
      setActionError(
        "Selecciona o completa el expediente antes de guardar y confirmar.",
      );
      return;
    }

    if (
      normalizeTipoParaUi(form.tipoDocumental) === "FACTURA" &&
      !form.proveedor.trim() &&
      !form.razonSocial.trim()
    ) {
      setActionError(
        "Ingresa la razón social del proveedor antes de guardar y confirmar.",
      );
      return;
    }

    void runAction("confirm", onConfirm);
  }

  function handleReject() {
    void runAction("reject", onReject);
  }

  async function handleConfirmarVersionDocumentoExistente() {
    if (!modoVersionDocumentoExistente || !onConfirmarVersion) return;

    setSubmittingAction("version");
    setActionError(null);
    setLocalMessage(null);

    try {
      await onConfirmarVersion();
      setLocalMessage("Versión confirmada correctamente.");
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo confirmar la nueva versión.",
      );
    } finally {
      setSubmittingAction(null);
    }
  }

  async function handleAgregarComoVersion() {
    if (!duplicadoDetails || !onAgregarComoVersion) return;

    setSubmittingAction("version");
    setActionError(null);
    setLocalMessage(null);

    try {
      await onAgregarComoVersion(duplicadoDetails);
      setLocalMessage("Archivo agregado como nueva versión correctamente.");
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo agregar el archivo como versión.",
      );
    } finally {
      setSubmittingAction(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950">
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
              Validación visual documental
            </p>
            {formularioContexto === 'COMPRAS' && getRecord(parseMaybeJson(resultado), 'recepcion') &&
              <p className="text-sm font-medium">Regularizar Factura de la recepción seleccionada · conservar Guías y NI vinculadas</p>}
            <h2 className="mt-1 max-w-5xl break-words text-lg font-semibold text-slate-950 dark:text-slate-100">
              {esModoVersionDocumentoExistente
                ? "Validar nueva versión"
                : readOnly
                  ? "Vista documental"
                  : "Validación OCR"} - {archivo.nombre}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {esModoVersionDocumentoExistente
                ? "La metadata lógica vigente es solo lectura. El OCR nuevo es evidencia comparativa y no modifica los datos del documento."
                : readOnly
                  ? "Consulta el documento y su metadata confirmada. Esta vista no modifica el OCR ni genera auditoría."
                  : "Compara el documento con la metadata detectada. El modal no se cierra hasta confirmar, rechazar o cerrar manualmente."}
            </p>
            {formularioContexto === 'ALMACEN' &&
              normalizeTipoParaUi(form.tipoDocumental) === 'NOTA_INGRESO' &&
              contextoGuiaNi && (
                <div
                  aria-label="Guía de Remisión vinculada"
                  className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <p className="font-semibold text-slate-700 dark:text-slate-200">
                    Guía de Remisión vinculada
                  </p>
                  {contextoGuiaNi.identidadDisponible ? (
                    <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-slate-600 dark:text-slate-300">
                      <span><strong>Serie y número:</strong> {contextoGuiaNi.numero || 'No informado'}</span>
                      <span><strong>Proveedor:</strong> {contextoGuiaNi.proveedor || 'No informado'}</span>
                      <span><strong>RUC:</strong> {contextoGuiaNi.ruc || 'No informado'}</span>
                    </div>
                  ) : (
                    <p className="mt-1 text-slate-600 dark:text-slate-300">
                      Guía vinculada #{contextoGuiaNi.guiaDocumentoId}. Identidad documental no disponible.
                    </p>
                  )}
                </div>
              )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-sm font-semibold text-slate-500 transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900"
            aria-label="Cerrar modal"
          >
            ×
          </button>
        </header>

        <section className="grid min-h-0 flex-1 overflow-hidden lg:grid-cols-[minmax(0,2fr)_minmax(360px,1fr)]">
          <div className="min-h-[560px] overflow-auto border-b border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-900/60 lg:border-b-0 lg:border-r">
            {previewUrl ? (
              <iframe
                src={previewUrl}
                title={`Vista previa ${archivo.nombre}`}
                className="h-full min-h-[660px] w-full rounded-xl border border-slate-200 bg-white dark:border-slate-800"
              />
            ) : (
              <div className="flex h-full min-h-[620px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-950">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-2xl dark:bg-slate-900">
                  📄
                </div>
                <h3 className="text-base font-semibold text-slate-950 dark:text-slate-100">
                  Vista previa pendiente
                </h3>
                <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
                  {previewError
                    ? `No se pudo obtener la vista previa: ${previewError}`
                    : "Preparando URL firmada para visualizar el documento. Si demora, puedes cerrar y abrir nuevamente la validación."}
                </p>

                <div className="mt-6 w-full max-w-xl rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-xs dark:border-slate-800 dark:bg-slate-900">
                  <p className="font-semibold text-slate-700 dark:text-slate-200">{archivo.nombre}</p>
                  <p className="mt-2 text-slate-500">Archivo ID: {texto(fallbackArchivoId)}</p>
                  <p className="mt-1 text-slate-500">Storage: {archivo.storageProvider}</p>
                  <p className="mt-1 text-slate-500">Bucket: {archivo.storageBucket}</p>
                  <p className="mt-1 break-all text-slate-500">Key: {archivo.storageKey}</p>
                </div>
              </div>
            )}
          </div>

          <div className="min-h-0 overflow-auto p-5">
            <div className="space-y-5">
              {esModoVersionDocumentoExistente && modoVersionDocumentoExistente ? (
                <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-100">
                  <p className="font-semibold">
                    Nueva versión del documento #{modoVersionDocumentoExistente.documentoId}
                  </p>
                  <p className="mt-1 text-xs text-blue-700 dark:text-blue-300">
                    Archivo candidato #{modoVersionDocumentoExistente.archivoId}. La identidad ya fue elegida por el usuario.
                  </p>

                  <div className="mt-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                      Diferencias: vigente vs detectado
                    </p>
                    {diferenciasVersion.length ? (
                      <div className="mt-2 space-y-2">
                        {diferenciasVersion.map(({ campo, vigente, detectado }) => (
                          <div
                            key={campo}
                            className="grid gap-2 rounded-xl border border-blue-200 bg-white/70 p-3 dark:border-blue-900/70 dark:bg-slate-950/40 md:grid-cols-[minmax(110px,0.7fr)_1fr_1fr]"
                          >
                            <p className="text-xs font-semibold">{FIELD_LABELS[campo]}</p>
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                Vigente
                              </p>
                              <p className="mt-1 break-words text-xs font-medium">
                                {vigente || "—"}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                Detectado
                              </p>
                              <p className="mt-1 break-words text-xs font-medium">
                                {detectado || "—"}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-blue-700 dark:text-blue-300">
                        No se detectaron diferencias en los campos comparables.
                      </p>
                    )}
                  </div>

                  <p className="mt-3 text-xs text-blue-700 dark:text-blue-300">
                    Esta operación no edita metadata. Confirma únicamente si el archivo debe incorporarse como nueva versión física.
                  </p>
                </div>
              ) : null}

              {ocultarTipoDocumental ? null : (
                <label className="block">
                  <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                    Tipo documental
                  </span>
                  <select
                    value={form.tipoDocumental}
                    disabled={readOnly || esModoVersionDocumentoExistente || tipoDocumentalBloqueado}
                    onChange={(event) => updateField("tipoDocumental", event.target.value)}
                    className={`mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-950 outline-none transition focus:border-slate-400 disabled:cursor-not-allowed dark:border-slate-800 dark:text-slate-100 ${
                      readOnly || tipoDocumentalBloqueado
                        ? "bg-slate-50 text-slate-600 dark:bg-slate-900 dark:text-slate-300"
                        : "bg-white dark:bg-slate-950"
                    }`}
                  >
                    {tiposDisponibles.map((tipo) => (
                      <option key={tipo} value={tipo}>
                        {tipo}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {esFactura ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Proveedor / Emisor</p>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <FieldInput
                        name="rucEmisor"
                        value={form.rucEmisor || form.rucProveedor}
                        onChange={(name, value) => {
                          updateField(name, value.replace(/\D/g, "").slice(0, 11));
                          updateField("rucProveedor", value.replace(/\D/g, "").slice(0, 11));
                        }}
                        readOnly={readOnly || esModoVersionDocumentoExistente}
                      />
                      {proveedorEstado === "NO_ENCONTRADO" ||
                        proveedorEstado === "ERROR_CONSULTA" ? (
                          <label className="block">
                            <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                              Razón social del proveedor
                            </span>

                            <input
                              value={form.razonSocial || form.proveedor}
                              onChange={(event) => {
                                const value = event.target.value;

                                updateField("razonSocial", value);
                              }}
                              placeholder="Ingrese la razón social"
                              disabled={readOnly || esModoVersionDocumentoExistente}
                              className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-950 outline-none transition focus:border-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </label>
                        ) : (
                          <ReadOnlyInfo
                            label="Razón social resuelta"
                            value={form.razonSocial || form.proveedor}
                          />
                        )}
                    </div>
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                      Estado: {proveedorEstadoVisible === "RESUELTO" ? "Resuelto" : proveedorEstadoVisible === "BUSCANDO" ? "Buscando…" : proveedorEstadoVisible === "SUGERENCIA" ? "Revisar sugerencia" : proveedorEstadoVisible === "NO_ENCONTRADO" ? "No encontrado en catálogo" : proveedorEstadoVisible === "ERROR_CONSULTA" ? "Error de consulta" : "Pendiente"}
                      {proveedorOrigen ? ` · Origen: ${proveedorOrigen}` : ""}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Empresa compradora</p>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <ReadOnlyInfo label="Empresa" value={expediente.empresa} />
                      <ReadOnlyInfo label="RUC comprador" value={form.rucComprador || expedienteContexto?.rucComprador || ""} mono />
                    </div>
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Origen: Workspace · Solo lectura</p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Datos del comprobante</p>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      {(["serie", "numero", "fechaEmision", "moneda", "montoTotal"] as Array<keyof FormState>).map((campo) => (
                        <FieldInput key={campo} name={campo} value={String(form[campo] ?? "")} onChange={updateField} readOnly={readOnly || esModoVersionDocumentoExistente} />
                      ))}
                    </div>
                  </div>

                  {form.documentoRelacionado ? (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Referencias detectadas</p>
                      <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">{form.documentoRelacionado}</p>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {campos.map((campo) => (
                    <FieldInput key={campo} name={campo} value={String(form[campo] ?? "")} onChange={updateField} readOnly={readOnly || esModoVersionDocumentoExistente} />
                  ))}
                </div>
              )}

              {!esFactura && ["OC", "OS"].includes(String(tipoProveedor)) && !readOnly ? (
                <p role="status" className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {proveedorEstado === "BUSCANDO" ? "Buscando proveedor por RUC…" :
                    proveedorEstado === "SUGERENCIA" ? "La consulta devuelve otro nombre. Revisa la sugerencia." :
                    proveedorEstado === "RESUELTO" ? "Proveedor encontrado por RUC." :
                    proveedorEstado === "NO_ENCONTRADO" ? "No se encontró el proveedor. Completa la razón social manualmente." :
                    proveedorEstado === "ERROR_CONSULTA" ? "No se pudo consultar el proveedor. Puedes completar la razón social manualmente." :
                    "Completa el RUC del proveedor para consultar su razón social."}
                </p>
              ) : null}

              {sugerenciaProveedor && !readOnly && !esModoVersionDocumentoExistente &&
                providerLookupIsCurrent(form, sugerenciaProveedor, providerRevision.current) ? (
                <div role="status" className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
                  <p>La consulta del RUC {sugerenciaProveedor.ruc} devuelve: <strong>{sugerenciaProveedor.razonSocial}</strong>.</p>
                  <p className="mt-1">Se conserva el nombre del documento hasta que aceptes la sugerencia.</p>
                  <button type="button" onClick={aceptarSugerenciaProveedor} disabled={submittingAction !== null}
                    className="mt-2 rounded-md border border-current px-3 py-1.5 font-medium disabled:opacity-50">
                    Usar nombre sugerido
                  </button>
                </div>
              ) : null}

              {/* Código de contexto y clave documental se conservan
                  internamente, pero no forman parte de la validación humana. */}

              {!ocultarExpedienteVinculado ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                  Expediente vinculado
                </p>
                {expediente.id ? (
                  <div className="mt-2 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                        {expediente.codigo || "Contexto seleccionado"}
                      </p>
                      {expediente.descripcion ? (
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                          {expediente.descripcion}
                        </p>
                      ) : null}
                      {expediente.empresa ? (
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {expediente.empresa}
                        </p>
                      ) : null}
                    </div>
                    <Link
                      href={`/compras/${expediente.id}/ver`}
                      className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-900"
                    >
                      Ver expediente
                    </Link>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                    Sin expediente vinculado. Completa el código de expediente antes de guardar y confirmar.
                  </p>
                )}
              </div>
              ) : null}

              {statusMessage ? <p role="status" className="mb-3 text-sm text-muted-foreground">{statusMessage}</p> : null}
              {readOnly ? (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-300">
                  {readOnlyDescription ?? "Modo consulta: este documento ya está confirmado. Para modificarlo, usa un flujo de edición o carga una nueva versión."}
                </div>
              ) : null}

              {!esModoVersionDocumentoExistente && duplicadoDetails ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                  <p className="font-semibold">Este documento ya está registrado.</p>
                  <p className="mt-2 text-xs">
                    {permiteVersionadoDuplicado
                      ? "En Almacén puedes incorporar el archivo validado como una nueva versión del documento existente."
                      : "La nueva carga no fue confirmada ni vinculada. Cierra esta ventana y abre el documento existente."}
                  </p>
                  {permiteVersionadoDuplicado ? (
                    <button
                      type="button"
                      onClick={handleAgregarComoVersion}
                      disabled={submittingAction !== null || !duplicadoDetails.archivoIdActual || !duplicadoDetails.documentoIdExistente}
                      className="mt-3 inline-flex h-9 items-center justify-center rounded-lg bg-amber-600 px-3 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submittingAction === "version" ? "Agregando versión..." : "Agregar como nueva versión"}
                    </button>
                  ) : null}
                </div>
              ) : null}

              {localMessage ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                  {localMessage}
                </div>
              ) : null}

              {actionError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                  {actionError}
                </div>
              ) : null}
            </div>
          </div>
        </section>

        <footer className="flex flex-col gap-3 border-t border-slate-200 px-5 py-4 dark:border-slate-800 md:flex-row md:items-center md:justify-between">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {esModoVersionDocumentoExistente
              ? "Modo versión: metadata vigente y OCR comparativo en solo lectura. Confirmar versión no modifica metadata."
              : readOnly
                ? "Modo consulta: no se reprocesa ni reconfirma el documento."
                : "El OCR propone datos. El usuario puede corregirlos manualmente antes de guardar o confirmar."}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            {esModoVersionDocumentoExistente ? (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submittingAction !== null}
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-900"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmarVersionDocumentoExistente}
                  disabled={
                    submittingAction !== null ||
                    !onConfirmarVersion ||
                    !modoVersionDocumentoExistente?.documentoId ||
                    !modoVersionDocumentoExistente?.archivoId
                  }
                  className="inline-flex h-9 items-center justify-center rounded-lg bg-slate-950 px-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
                >
                  {submittingAction === "version"
                    ? "Confirmando versión..."
                    : "Confirmar versión"}
                </button>
              </>
            ) : readOnly ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-900"
              >
                Cerrar
              </button>
            ) : (
              <>
                {!accionesComprasSimplificadas && !accionesAlmacenSimplificadas && formularioContexto !== "FINANZAS" &&
                modo !== "pendiente_manual" && modo !== "pendiente_manual_almacen" ? (
                  <button
                    type="button"
                    onClick={handleReject}
                    disabled={submittingAction !== null}
                    className="inline-flex h-9 items-center justify-center rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-900/60 dark:bg-slate-950 dark:hover:bg-red-950/30"
                  >
                    {submittingAction === "reject" ? "Rechazando..." : "Rechazar OCR"}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-900"
                >
                  {accionesAlmacenSimplificadas
                    ? tipoDocumentoNormalizado === "NOTA_INGRESO"
                      ? "Cancelar"
                      : "Cerrar"
                    : accionesComprasSimplificadas || formularioContexto === "FINANZAS"
                      ? "Cancelar"
                      : "Cancelar / Cerrar"}
                </button>
                {!duplicadoDetails ? (
                  <>
                    {!accionesComprasSimplificadas && !accionesAlmacenSimplificadas && formularioContexto !== "FINANZAS" &&
                    modo !== "pendiente_manual" && modo !== "pendiente_manual_almacen" ? (
                      <button
                        type="button"
                        onClick={handleSave}
                        disabled={actionsDisabled || submittingAction !== null}
                        className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-900"
                      >
                        {submittingAction === "save" ? "Guardando..." : "Guardar cambios"}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={handleConfirm}
                      disabled={actionsDisabled || submittingAction !== null}
                      className="inline-flex h-9 items-center justify-center rounded-lg bg-slate-950 px-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
                    >
                      {submittingAction === "confirm" ? "Confirmando..." : formularioContexto === "ALMACEN" && String(form.tipoDocumental).toUpperCase() === "NOTA_INGRESO" ? "Guardar" : "Guardar y confirmar"}
                    </button>
                  </>
                ) : null}
              </>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
