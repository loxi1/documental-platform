import type {
  WorkspaceDocumentalV2,
  WorkspaceV2Alerta,
  WorkspaceV2ContextoOperativo,
  WorkspaceV2Documento,
  WorkspaceV2GrupoFactura,
} from "@/types/documental-v2-workspace";

type AnyRecord = Record<string, unknown>;

export function textValue(value: unknown, fallback = "—") {
  if (value === null || value === undefined || value === "") return fallback;
  return String(value);
}

export function asRecord(value: unknown): AnyRecord {
  return value && typeof value === "object" ? (value as AnyRecord) : {};
}

const WORKSPACE_WARNING_LABELS: Record<string, string> = {
  EXPEDIENTE_V1_SIN_FACTURA: "No existen facturas asociadas.",
  EXPEDIENTE_V1_SIN_DOCUMENTO_PRINCIPAL: "Falta asociar un documento operativo principal.",
  EXPEDIENTE_V1_CON_MULTIPLES_FACTURAS_REQUIERE_ASIGNACION_EXPLICITA:
    "Existen varias facturas pendientes de asignación explícita.",
  EXPEDIENTE_V1_CON_MULTIPLES_DOCUMENTOS_PRINCIPALES:
    "Este contexto proviene de V1 y contiene varios documentos principales. Use la asociación persistida V2 como referencia operativa.",
};

function humanizeWorkspaceWarning(value: unknown) {
  const code = textValue(value, "");
  if (!code) return "Sin descripción adicional";
  return WORKSPACE_WARNING_LABELS[code] ?? code;
}

/**
 * El contrato oficial V2 entrega entidades con forma:
 * { estadoPersistencia, vista, persistido }.
 * El frontend solo representa campos normalizados de vista.
 */
export function entityVista<T = AnyRecord>(value: unknown): T {
  const record = asRecord(value);
  const vista = record.vista;
  return (vista && typeof vista === "object" ? vista : record) as T;
}

export function entityPersistencia(value: unknown) {
  const record = asRecord(value);
  const vista = asRecord(record.vista);

  return typeof record.estadoPersistencia === "string"
    ? record.estadoPersistencia
    : typeof vista.estadoPersistencia === "string"
      ? vista.estadoPersistencia
      : null;
}

export function isEntityPersistida(value: unknown) {
  return entityPersistencia(value) === "persistido";
}

export function firstArray<T>(...values: unknown[]) {
  for (const value of values) {
    if (Array.isArray(value)) return value as T[];
  }
  return [] as T[];
}

export function formatDate(value: unknown) {
  if (!value) return "—";

  const rawValue = String(value).trim();

  // Las fechas documentales del contrato V2 llegan como YYYY-MM-DD.
  // No deben parsearse con Date porque el timezone local puede retroceder un día.
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rawValue);
  if (dateOnlyMatch) {
    const [, year, month, day] = dateOnlyMatch;
    return `${day}/${month}/${year}`;
  }

  const parsed = new Date(rawValue.replace(" ", "T"));
  if (Number.isNaN(parsed.getTime())) return rawValue.slice(0, 10);

  return parsed.toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatMoney(value: unknown, currency?: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  const numericValue = Number(value);
  if (Number.isNaN(numericValue)) return String(value);
  const normalizedCurrency = String(currency ?? "").trim().toUpperCase();

  if (!normalizedCurrency) {
    return new Intl.NumberFormat("es-PE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(numericValue);
  }

  const currencyCode = normalizedCurrency.includes("USD") || normalizedCurrency.includes("DOLAR") ? "USD" : "PEN";

  return new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: currencyCode,
  }).format(numericValue);
}

export function isPrincipal(documento?: WorkspaceV2Documento | null) {
  const vista = entityVista<AnyRecord>(documento);

  // Contrato V2 oficial: esPrincipalActivo viene calculado por backend.
  // No se infiere desde tipoRelacion.
  return vista.esPrincipal === true || vista.es_principal === true || vista.esPrincipalActivo === true || vista.es_principal_activo === true;
}

export function getContexto(workspace: WorkspaceDocumentalV2): WorkspaceV2ContextoOperativo {
  const record = workspace as AnyRecord;
  const compatibilidad = asRecord(record.compatibilidad);

  const candidate =
    record.contenedorOperativo ??
    record.contenedor_operativo ??
    workspace.contextoOperativo ??
    workspace.contexto_operativo ??
    workspace.contexto ??
    compatibilidad.contenedorOperativo ??
    compatibilidad.contenedor_operativo;

  const contexto = asRecord(candidate);

  return Object.keys(contexto).length
    ? (contexto as WorkspaceV2ContextoOperativo)
    : ({
        id: workspace.expedienteId ?? workspace.expediente_id ?? workspace.id,
      } as WorkspaceV2ContextoOperativo);
}

export function getDocumentoPrincipal(workspace: WorkspaceDocumentalV2) {
  const record = workspace as AnyRecord;
  const compatibilidad = asRecord(record.compatibilidad);

  const direct =
    workspace.documentoOperativoPrincipal ??
    workspace.documento_operativo_principal ??
    workspace.documentoPrincipal ??
    workspace.documento_principal ??
    null;

  const documentosV2 = firstArray<WorkspaceV2Documento>(
    record.documentosOperativosPrincipales,
    record.documentos_operativos_principales,
  );
  const documentosCompatibilidad = firstArray<WorkspaceV2Documento>(
    compatibilidad.documentosOperativosPrincipales,
    compatibilidad.documentos_operativos_principales,
  );
  const documentos = [...documentosV2, ...documentosCompatibilidad, ...(direct ? [direct as WorkspaceV2Documento] : [])];

  const gruposV2 = firstArray<WorkspaceV2GrupoFactura>(
    workspace.gruposFactura,
    workspace.grupos_factura,
    workspace.gruposDeFactura,
    workspace.grupos_de_factura,
  );
  const gruposCompatibilidad = firstArray<WorkspaceV2GrupoFactura>(
    compatibilidad.gruposFactura,
    compatibilidad.grupos_factura,
  );
  const grupos = [...gruposV2, ...gruposCompatibilidad];

  const grupoPersistido = grupos.find((grupo) => isEntityPersistida(grupo) || Boolean(getGrupoFacturaPersistidoId(grupo)));
  const principalDocumentoId = getGrupoDocumentoPrincipalDocumentoId(grupoPersistido);

  if (principalDocumentoId !== null) {
    const principalPorGrupo = documentos.find((documento) => String(getDocumentoId(documento)) === String(principalDocumentoId));
    if (principalPorGrupo) return principalPorGrupo;
  }

  const principalPersistido = documentos.find(
    (documento) => isEntityPersistida(documento) || Boolean(getDocumentoOperativoPrincipalPersistidoId(documento)),
  );

  if (principalPersistido) return principalPersistido;

  const principal = documentosV2.find((documento) => isPrincipal(documento)) ?? documentosCompatibilidad.find((documento) => isPrincipal(documento)) ?? direct ?? documentosV2[0] ?? documentosCompatibilidad[0] ?? null;
  return principal as WorkspaceV2Documento | null;
}

export function getGruposFactura(workspace: WorkspaceDocumentalV2) {
  return firstArray<WorkspaceV2GrupoFactura>(
    workspace.gruposFactura,
    workspace.grupos_factura,
    workspace.gruposDeFactura,
    workspace.grupos_de_factura,
    asRecord((workspace as AnyRecord).compatibilidad).gruposFactura,
    asRecord((workspace as AnyRecord).compatibilidad).grupos_factura,
  );
}

export function getAdjuntosNoClasificados(workspace: WorkspaceDocumentalV2) {
  return firstArray<WorkspaceV2Documento>(
    workspace.adjuntosSinClasificar,
    workspace.adjuntos_sin_clasificar,
    workspace.adjuntosNoClasificados,
    workspace.adjuntos_no_clasificados,
    workspace.documentosPendientesClasificacion,
    workspace.documentos_pendientes_clasificacion,
    workspace.documentosNoClasificados,
    workspace.documentos_no_clasificados,
    asRecord((workspace as AnyRecord).compatibilidad).adjuntosNoClasificados,
    asRecord((workspace as AnyRecord).compatibilidad).adjuntos_no_clasificados,
  );
}

export function getAlertas(workspace: WorkspaceDocumentalV2) {
  const items = firstArray<unknown>(workspace.alertas, workspace.advertencias, asRecord((workspace as AnyRecord).compatibilidad).advertencias);

  return items.map((item, index) => {
    if (typeof item === "string") {
      return {
        id: `advertencia-${index}`,
        tipo: "Advertencia",
        titulo: "Advertencia del Workspace",
        mensaje: humanizeWorkspaceWarning(item),
        codigoTecnico: item,
        estado: "informativo",
      } as WorkspaceV2Alerta;
    }

    const alerta = item as WorkspaceV2Alerta;
    const mensaje = alerta.mensaje ?? alerta.descripcion;

    return {
      ...alerta,
      mensaje: humanizeWorkspaceWarning(mensaje),
      codigoTecnico: mensaje,
    } as WorkspaceV2Alerta;
  });
}

export function getDocumentoId(documento?: WorkspaceV2Documento | null) {
  const vista = entityVista<AnyRecord>(documento);
  return vista.documentoId ?? vista.documento_id ?? vista.id ?? vista.facturaDocumentoId ?? vista.factura_documento_id;
}

export function getDocumentoTipo(documento?: WorkspaceV2Documento | null) {
  const vista = entityVista<AnyRecord>(documento);

  return textValue(
    vista.tipoDocumentalLabel ??
      vista.tipo_documental_label ??
      vista.tipoPrincipal ??
      vista.tipo_principal ??
      vista.tipoDocumental ??
      vista.tipo_documental ??
      vista.tipo,
    "Documento",
  );
}

export function getEstado(value?: { estado?: string | null } | null) {
  const vista = entityVista<AnyRecord>(value);
  return textValue(vista.estadoRevisionLabel ?? vista.estado_revision_label ?? vista.estado ?? entityPersistencia(value), "Sin estado");
}

export function getNumeroDocumento(documento?: WorkspaceV2Documento | null) {
  const vista = entityVista<AnyRecord>(documento);
  return textValue(vista.numeroDocumento ?? vista.numero_documento ?? vista.numero, "No informado");
}

export function getProveedor(documento?: WorkspaceV2Documento | null) {
  const vista = entityVista<AnyRecord>(documento);
  return textValue(vista.proveedorNombre ?? vista.proveedor_nombre ?? vista.proveedor, "No informado");
}

export function getRucProveedor(documento?: WorkspaceV2Documento | null) {
  const vista = entityVista<AnyRecord>(documento);
  return textValue(vista.proveedorRuc ?? vista.proveedor_ruc ?? vista.rucProveedor ?? vista.ruc_proveedor, "No informado");
}

export function getFechaDocumento(documento?: WorkspaceV2Documento | null) {
  const vista = entityVista<AnyRecord>(documento);
  return formatDate(vista.fechaEmision ?? vista.fecha_emision ?? vista.fecha);
}

export function getMontoDocumento(documento?: WorkspaceV2Documento | null) {
  const vista = entityVista<AnyRecord>(documento);
  const moneda = vista.moneda;
  return formatMoney(vista.montoTotal ?? vista.monto_total ?? vista.monto ?? vista.importeTotal ?? vista.importe_total, moneda);
}

export function documentoLabel(documento?: WorkspaceV2Documento | null) {
  const vista = entityVista<AnyRecord>(documento);
  return textValue(vista.titulo ?? vista.documentoLabel ?? vista.documento_label, "Documento no informado");
}

export function getDocumentoArchivo(documento?: WorkspaceV2Documento | null) {
  const vista = entityVista<AnyRecord>(documento);
  return textValue(vista.nombreArchivo ?? vista.nombre_archivo, "No informado");
}

export function getGrupoVista(grupo: WorkspaceV2GrupoFactura) {
  return entityVista<WorkspaceV2GrupoFactura>(grupo);
}

export function getGrupoNmFase(
  grupo?: WorkspaceV2GrupoFactura | null,
): "RESERVADA" | "SIN_FACTURA" | "CON_FACTURA" | null {
  const vista = entityVista<AnyRecord>(grupo);
  const metadata = asRecord(vista.metadata);
  const fase = metadata.nmFase;

  return fase === "RESERVADA" ||
    fase === "SIN_FACTURA" ||
    fase === "CON_FACTURA"
    ? fase
    : null;
}

export function getGrupoFacturaLabel(grupo: WorkspaceV2GrupoFactura) {
  const vista = getGrupoVista(grupo) as AnyRecord;
  const facturaId = getGrupoFacturaDocumentoId(grupo);

  if (facturaId === null && getGrupoNmFase(grupo) === "SIN_FACTURA") {
    return "Sin Factura";
  }

  return textValue(vista.facturaLabel ?? vista.factura_label, "Factura no informada");
}

export function getGrupoFacturaId(grupo: WorkspaceV2GrupoFactura) {
  const vista = getGrupoVista(grupo) as AnyRecord;
  return vista.facturaDocumentoId ?? vista.factura_documento_id;
}

export function getGrupoProveedor(grupo: WorkspaceV2GrupoFactura) {
  const vista = getGrupoVista(grupo) as AnyRecord;
  return textValue(vista.proveedorNombre ?? vista.proveedor_nombre ?? vista.proveedor, "No informado");
}

export function getGrupoRucProveedor(grupo: WorkspaceV2GrupoFactura) {
  const vista = getGrupoVista(grupo) as AnyRecord;
  return textValue(vista.proveedorRuc ?? vista.proveedor_ruc, "No informado");
}

export function getGrupoFecha(grupo: WorkspaceV2GrupoFactura) {
  const vista = getGrupoVista(grupo) as AnyRecord;
  return formatDate(vista.fechaEmision ?? vista.fecha_emision ?? vista.fecha);
}

export function getGrupoImporte(grupo: WorkspaceV2GrupoFactura) {
  const vista = getGrupoVista(grupo) as AnyRecord;
  return formatMoney(vista.importeTotal ?? vista.importe_total, vista.moneda);
}

export function getAdjuntosGrupo(grupo: WorkspaceV2GrupoFactura) {
  const grupoRecord = asRecord(grupo);
  const vista = entityVista<AnyRecord>(grupo);
  return firstArray<WorkspaceV2Documento>(grupoRecord.documentos, vista.documentos, grupoRecord.adjuntos, vista.adjuntos);
}

function stringOrNumberOrNull(value: unknown): string | number | null {
  if (typeof value === "string" || typeof value === "number") return value;
  return null;
}

export function getContextoOperativoId(
  contexto?: WorkspaceV2ContextoOperativo | null,
): string | number | null {
  const record = asRecord(contexto);
  const vista = entityVista<AnyRecord>(contexto);
  const persistido = asRecord(record.persistido);

  return stringOrNumberOrNull(
    persistido.id ??
      persistido.contenedorOperativoId ??
      persistido.contenedor_operativo_id ??
      vista.contenedorOperativoId ??
      vista.contenedor_operativo_id ??
      vista.id ??
      record.contenedorOperativoId ??
      record.contenedor_operativo_id ??
      record.id,
  );
}


export function getDocumentoOperativoPrincipalPersistidoId(
  documento?: WorkspaceV2Documento | null,
): string | number | null {
  const record = asRecord(documento);
  const persistido = asRecord(record.persistido);

  return stringOrNumberOrNull(
    persistido.id ??
      persistido.documentoOperativoPrincipalId ??
      persistido.documento_operativo_principal_id ??
      record.documentoOperativoPrincipalId ??
      record.documento_operativo_principal_id,
  );
}

export function getGrupoFacturaPersistidoId(
  grupo?: WorkspaceV2GrupoFactura | null,
): string | number | null {
  const record = asRecord(grupo);
  const vista = entityVista<AnyRecord>(grupo);
  const persistido = asRecord(record.persistido);

  return stringOrNumberOrNull(
    persistido.id ??
      persistido.grupoFacturaId ??
      persistido.grupo_factura_id ??
      record.grupoFacturaId ??
      record.grupo_factura_id ??
      vista.grupoFacturaId ??
      vista.grupo_factura_id ??
      vista.id,
  );
}

export function getGrupoDocumentoPrincipalDocumentoId(grupo?: WorkspaceV2GrupoFactura | null) {
  const record = asRecord(grupo);
  const vista = entityVista<AnyRecord>(grupo);

  return stringOrNumberOrNull(
    vista.documentoOperativoPrincipalDocumentoId ??
      vista.documento_operativo_principal_documento_id ??
      record.documentoOperativoPrincipalDocumentoId ??
      record.documento_operativo_principal_documento_id,
  );
}

export function getGrupoFacturaDocumentoId(grupo?: WorkspaceV2GrupoFactura | null) {
  const record = asRecord(grupo);
  const vista = entityVista<AnyRecord>(grupo);

  return stringOrNumberOrNull(
    vista.facturaDocumentoId ??
      vista.factura_documento_id ??
      record.facturaDocumentoId ??
      record.factura_documento_id,
  );
}

export function getGrupoFacturaDocumentoPersistidoId(
  documento?: WorkspaceV2Documento | null,
  options: { permitirIdGenerico?: boolean } = {},
): string | number | null {
  const record = asRecord(documento);
  const persistido = asRecord(record.persistido);

  return stringOrNumberOrNull(
    persistido.grupoFacturaDocumentoId ??
      persistido.grupo_factura_documento_id ??
      persistido.documentoGrupoFacturaId ??
      persistido.documento_grupo_factura_id ??
      record.grupoFacturaDocumentoId ??
      record.grupo_factura_documento_id ??
      record.documentoGrupoFacturaId ??
      record.documento_grupo_factura_id ??
      (options.permitirIdGenerico ? persistido.id : null),
  );
}

export function getContextoEmpresaCodigo(
  contexto?: WorkspaceV2ContextoOperativo | null,
): string {
  const vista = entityVista<AnyRecord>(contexto);
  const value = vista.empresaCodigo ?? vista.empresa_codigo ?? vista.empresa;
  if (typeof value === "string" || typeof value === "number") return String(value);
  return "";
}
