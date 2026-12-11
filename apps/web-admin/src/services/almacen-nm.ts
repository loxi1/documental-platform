import { api } from "./api";

type Registro = Record<string, unknown>;

export type TipoAlmacenNm =
  | "GUIA_REMISION"
  | "NOTA_INGRESO";

export type AccionAlmacenNm =
  | "RECUPERAR"
  | "CANCELADA"
  | "CONSULTAR_VINCULAR"
  | "RECUPERAR_DOCUMENTO"
  | "CONCILIAR_SIN_PUT"
  | "CONTINUAR_MISMA_OPERACION";

export type ContextoCargaAlmacenNm = {
  expedienteId: number;
  documentoBaseId: number;
  grupoFacturaId: number | null;
  guiaDocumentoId: number | null;
  tipoDocumental: TipoAlmacenNm;
  recepcionIntencion:
    | "RECUPERAR_O_CREAR"
    | "OTRA_RECEPCION";
  aperturaClave: string | null;
};

export type ResultadoCargaAlmacenNm = {
  kind: "NM_ALMACEN";
  accion: AccionAlmacenNm;
  operacionId: number;
  documentoId: number | null;
  archivoId: number | null;
  grupoFacturaId: number;
  guiaDocumentoId: number | null;
  actorOriginalId: number;
  revision: number;
  estadoTransporte: string;
  requiereReconciliacion: boolean;
  nuevoDocumento: boolean;
};

export type RecuperacionCargaAlmacenNm = {
  operacionId: number;
  documentoId: number | null;
  archivoId: number | null;
  contexto: Registro;
  revision: number;
  borrador: Registro | null;
  ocr: Array<{
    id: number;
    estado: string;
    metadata: unknown;
  }>;
  confirmacion: Registro | null;
  requiereReconciliacion: boolean;
  recuperacion?: { estado: string; puedeConfirmar: boolean };
};

export type ConfirmacionCargaAlmacenNm = {
  revision: number;
  confirmacionId: string;
  ocrResultadoId: number | null;
  metadata: Registro;
};

const acciones = new Set<AccionAlmacenNm>([
  "RECUPERAR",
  "CANCELADA",
  "CONSULTAR_VINCULAR",
  "RECUPERAR_DOCUMENTO",
  "CONCILIAR_SIN_PUT",
  "CONTINUAR_MISMA_OPERACION",
]);

function registro(value: unknown): Registro {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Respuesta documental N:M inválida.");
  }
  return value as Registro;
}

function unwrap(value: unknown): Registro {
  let result = registro(value);

  for (let i = 0; i < 2 && result.success === true; i++) {
    result = registro(result.data);
  }

  if (result.success === false) {
    throw new Error("Operación documental N:M no disponible.");
  }

  return result;
}

function entero(value: unknown, minimo = 1): number {
  if (
    typeof value !== "number" &&
    !(typeof value === "string" && /^[0-9]+$/.test(value))
  ) {
    throw new Error("Identidad documental N:M inválida.");
  }

  const n = Number(value);

  if (!Number.isSafeInteger(n) || n < minimo) {
    throw new Error("Identidad documental N:M inválida.");
  }

  return n;
}

function idNullable(value: unknown): number | null {
  return value === null ? null : entero(value);
}

function booleano(value: unknown): boolean {
  if (typeof value !== "boolean") {
    throw new Error("Estado documental N:M inválido.");
  }
  return value;
}

function texto(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("Identidad textual N:M inválida.");
  }
  return value;
}

export function normalizarCargaAlmacenNm(
  value: unknown,
): ResultadoCargaAlmacenNm {
  const r = unwrap(value);

  if (
    r.kind !== "NM_ALMACEN" ||
    !acciones.has(r.accion as AccionAlmacenNm)
  ) {
    throw new Error("Respuesta de carga N:M no reconocida.");
  }

  return {
    kind: "NM_ALMACEN",
    accion: r.accion as AccionAlmacenNm,
    operacionId: entero(r.operacionId),
    documentoId: idNullable(r.documentoId),
    archivoId: idNullable(r.archivoId),
    grupoFacturaId: entero(r.grupoFacturaId),
    guiaDocumentoId: idNullable(r.guiaDocumentoId),
    actorOriginalId: entero(r.actorOriginalId),
    revision: entero(r.revision, 0),
    estadoTransporte: texto(r.estadoTransporte),
    requiereReconciliacion: booleano(r.requiereReconciliacion),
    nuevoDocumento: booleano(r.nuevoDocumento),
  };
}

export async function cargarDocumentoAlmacenNm(
  contexto: ContextoCargaAlmacenNm,
  archivo: File,
  idempotencyKey: string,
): Promise<ResultadoCargaAlmacenNm> {
  entero(contexto.expedienteId);
  entero(contexto.documentoBaseId);
  texto(idempotencyKey);

  if (
    contexto.tipoDocumental !== "GUIA_REMISION" &&
    contexto.tipoDocumental !== "NOTA_INGRESO"
  ) {
    throw new Error("Tipo documental N:M inválido.");
  }

  if (
    contexto.recepcionIntencion !== "RECUPERAR_O_CREAR" &&
    contexto.recepcionIntencion !== "OTRA_RECEPCION"
  ) {
    throw new Error("Intención de recepción inválida.");
  }

  const esNi = contexto.tipoDocumental === "NOTA_INGRESO";

  if (contexto.grupoFacturaId !== null) {
    entero(contexto.grupoFacturaId);
  }

  if (esNi) {
    entero(contexto.grupoFacturaId);
    entero(contexto.guiaDocumentoId);

    if (contexto.recepcionIntencion !== "RECUPERAR_O_CREAR") {
      throw new Error("La NI requiere su Guía existente.");
    }
  } else if (contexto.guiaDocumentoId !== null) {
    throw new Error("La carga de Guía no admite otra Guía destino.");
  }

  if (contexto.recepcionIntencion === "OTRA_RECEPCION") {
    texto(contexto.aperturaClave);

    if (contexto.grupoFacturaId !== null) {
      throw new Error("Otra recepción requiere un nuevo grupo.");
    }
  }

  const form = new FormData();

  form.append("archivo", archivo);
  form.append("expedienteId", String(contexto.expedienteId));
  form.append("documentoBaseId", String(contexto.documentoBaseId));
  form.append("tipoDocumental", contexto.tipoDocumental);
  form.append("esPrincipal", "false");

  form.append(
    "canalIngreso",
    esNi
      ? "ALMACEN_LEGACY_UPLOAD_NOTA_INGRESO"
      : "ALMACEN_LEGACY_UPLOAD_GUIA",
  );

  form.append(
    "tipoRelacion",
    esNi ? "adjunto_nota_ingreso" : "adjunto_guia",
  );

  form.append("recepcionIntencion", contexto.recepcionIntencion);

  if (contexto.grupoFacturaId !== null) {
    form.append("grupoFacturaId", String(contexto.grupoFacturaId));
  }

  if (contexto.guiaDocumentoId !== null) {
    form.append("guiaDocumentoId", String(contexto.guiaDocumentoId));
  }

  if (contexto.aperturaClave !== null) {
    form.append("aperturaClave", texto(contexto.aperturaClave));
  }

  const { data } = await api.post(
    "/documentos/carga-segura",
    form,
    {
      headers: {
        "Content-Type": "multipart/form-data",
        "idempotency-key": idempotencyKey,
      },
    },
  );

  return normalizarCargaAlmacenNm(data);
}

export async function recuperarCargaAlmacenNm(
  operacionId: number,
  signal?: AbortSignal,
): Promise<RecuperacionCargaAlmacenNm> {
  entero(operacionId);

  const { data } = await api.get(
    `/documental-v2/almacen/cargas/${operacionId}`,
    { signal },
  );

  const r = unwrap(data);

  if (entero(r.operacionId) !== operacionId || !Array.isArray(r.ocr)) {
    throw new Error("Recuperación documental N:M inconsistente.");
  }

  return {
    operacionId,
    documentoId: idNullable(r.documentoId),
    archivoId: idNullable(r.archivoId),
    contexto: registro(r.contexto),
    revision: entero(r.revision, 0),
    borrador: r.borrador === null ? null : registro(r.borrador),
    ocr: r.ocr.map((value: unknown) => {
      const o = registro(value);
      return {
        id: entero(o.id),
        estado: texto(o.estado),
        metadata: o.metadata,
      };
    }),
    confirmacion:
      r.confirmacion === null ? null : registro(r.confirmacion),
    requiereReconciliacion: booleano(r.requiereReconciliacion),
    ...(r.recuperacion ? { recuperacion: {
      estado: texto(registro(r.recuperacion).estado),
      puedeConfirmar: booleano(registro(r.recuperacion).puedeConfirmar),
    } } : {}),
  };
}

export type PendienteCargaAlmacenNm = {
  operacionId: number; grupoFacturaId: number; guiaDocumentoId: number | null;
  tipoDocumental: TipoAlmacenNm; filename: string;
};

export type PrincipalAlmacenNm = {principalId:number;documentoBaseId:number;expedienteId:number;
  empresa:string;codigoExpediente:string;tipo:'OC'|'OS';numero:string;proveedor:string|null;ruc:string|null;archivoId:number|null};

export async function listarPrincipalesAlmacenNm(texto:string,offset=0):Promise<PrincipalAlmacenNm[]> {
  const {data}=await api.get('/documental-v2/almacen/principales',{params:{texto,offset,limit:21}});
  let r:unknown=data;
  for(let i=0;i<2&&!Array.isArray(r);i++) {const e=registro(r);if(e.success!==true)break;r=e.data;}
  if(!Array.isArray(r))throw new Error('Consulta de OC/OS inválida.');
  return r.map(value=>{const x=registro(value);
    if(!['OC','OS'].includes(String(x.tipo)))throw new Error('Principal incompatible.');
    return {principalId:entero(x.principalId),documentoBaseId:entero(x.documentoBaseId),expedienteId:entero(x.expedienteId),
      empresa:textoNoVacio(x.empresa),codigoExpediente:String(x.codigoExpediente??''),tipo:x.tipo as 'OC'|'OS',numero:String(x.numero??''),
      proveedor:x.proveedor==null?null:String(x.proveedor),ruc:x.ruc==null?null:String(x.ruc),archivoId:idNullable(x.archivoId)};
  });
}
function textoNoVacio(value:unknown){return texto(value);}

export async function listarCargasAlmacenNm(contexto: {
  expedienteId: number; documentoBaseId: number; grupoFacturaId?: number;
  guiaDocumentoId?: number;
}): Promise<PendienteCargaAlmacenNm[]> {
  Object.values(contexto).forEach(value => entero(value));
  const { data } = await api.get('/documental-v2/almacen/cargas', { params: contexto });
  let value: unknown = data;
  for (let i = 0; i < 2 && !Array.isArray(value); i++) {
    const envelope = registro(value);
    if (envelope.success !== true) break;
    value = envelope.data;
  }
  if (!Array.isArray(value)) throw new Error('Listado documental N:M inválido.');
  return value.map(item => {
    const r = registro(item);
    if (!['GUIA_REMISION', 'NOTA_INGRESO'].includes(String(r.tipoDocumental)))
      throw new Error('Tipo documental N:M inválido.');
    return { operacionId: entero(r.operacionId), grupoFacturaId: entero(r.grupoFacturaId),
      guiaDocumentoId: idNullable(r.guiaDocumentoId), tipoDocumental: r.tipoDocumental as TipoAlmacenNm,
      filename: typeof r.filename === 'string' ? r.filename : `Carga ${entero(r.operacionId)}` };
  });
}

/** The server owns context and sealed confirmation. Recovery never starts OCR. */
export function prepararRecuperacionAlmacenNm(r: RecuperacionCargaAlmacenNm, contexto: {
  expedienteId: number; documentoBaseId: number;
}) {
  if (Number(r.contexto.expedienteId) !== contexto.expedienteId ||
      Number(r.contexto.documentoBaseId) !== contexto.documentoBaseId ||
      !r.archivoId || !r.documentoId || r.requiereReconciliacion ||
      !r.recuperacion || (!r.recuperacion.puedeConfirmar && r.recuperacion.estado !== 'CONFIRMACION_SELLADA'))
    throw new Error('Carga no disponible para validación en este contexto.');
  const sello = r.confirmacion;
  const payload = sello?.payload ? registro(sello.payload) : null;
  const ocr = r.ocr[0];
  const extra = ocr?.metadata && typeof ocr.metadata === 'object' ? registro(ocr.metadata) : {};
  const datos = payload?.metadata ?? r.borrador ?? extra.metadata ?? extra;
  return { metadata: registro(datos), ocrResultadoId: payload ?
    idNullable(payload.ocrResultadoId ?? null) : ocr?.id ?? null,
    confirmacionId: sello ? texto(sello.id) : null,
    sellada: !!sello };
}

export async function guardarBorradorAlmacenNm(
  operacionId: number,
  revision: number,
  borrador: Registro,
): Promise<{ operacionId: number; revision: number }> {
  entero(operacionId);
  entero(revision, 0);
  registro(borrador);

  const { data } = await api.patch(
    `/documental-v2/almacen/cargas/${operacionId}/borrador`,
    { revision, borrador },
  );

  const r = unwrap(data);
  const nuevaRevision = entero(r.revision, 0);

  if (
    entero(r.operacionId) !== operacionId ||
    nuevaRevision <= revision
  ) {
    throw new Error("Revisión documental N:M inconsistente.");
  }

  return { operacionId, revision: nuevaRevision };
}

export async function confirmarCargaAlmacenNm(
  operacionId: number,
  input: ConfirmacionCargaAlmacenNm,
): Promise<Registro> {
  entero(operacionId);
  entero(input.revision, 0);
  registro(input.metadata);

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(input.confirmacionId)
  ) {
    throw new Error("Identidad de confirmación inválida.");
  }

  if (input.ocrResultadoId !== null) {
    entero(input.ocrResultadoId);
  }

  const { data } = await api.post(
    `/documental-v2/almacen/cargas/${operacionId}/confirmar`,
    input,
  );

  return unwrap(data);
}
