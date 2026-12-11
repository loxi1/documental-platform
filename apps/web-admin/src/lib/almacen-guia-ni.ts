type Registro = Record<string, unknown>;

export type EstadoGuiaNi =
  | "EXPLICITA"
  | "NO_ACREDITADA"
  | "INCONSISTENTE"
  | "NO_CONSULTADA";

export type ResultadoGuiaNi = {
  estado: EstadoGuiaNi;
  documentoId: number | null;
  documento: Registro | null;
};

function registro(value: unknown): Registro | null {
  return value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
    ? (value as Registro)
    : null;
}

/** Membership state takes precedence over a confirmed document's own state.
 * Legacy entries without a membership remain readable, without inventing links.
 */
export function esMembresiaOperativa(value: unknown): boolean {
  const miembro = registro(value);
  if (!miembro) return false;
  const persistido = registro(miembro.persistido);
  if (persistido?.estado != null) return persistido.estado === 'activo';
  const vista = registro(miembro.vista) ?? miembro;
  return vista.estado !== 'anulado';
}

function idPositivo(value: unknown): number | null {
  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return null;
  }

  if (
    typeof value === "string" &&
    !/^[1-9]\d*$/.test(value)
  ) {
    return null;
  }

  const id = Number(value);

  return Number.isSafeInteger(id) && id > 0
    ? id
    : null;
}

function resultado(
  estado: EstadoGuiaNi,
): ResultadoGuiaNi {
  return {
    estado,
    documentoId: null,
    documento: null,
  };
}

export function resolverGuiaNi(
  grupoRaw: unknown,
  grupoFacturaId: number,
  guiaDocumentoId: number,
  guiaGrupoFacturaDocumentoId: number,
): ResultadoGuiaNi {
  const grupo = registro(grupoRaw);

  if (
    !grupo ||
    grupo.consultaGuiaNi !== "COMPLETA" ||
    !Array.isArray(grupo.relacionesGuiaNi)
  ) {
    return resultado("NO_CONSULTADA");
  }

  if (
    idPositivo(registro(grupo.persistido)?.id) !==
      grupoFacturaId ||
    idPositivo(grupoFacturaId) === null ||
    idPositivo(guiaDocumentoId) === null ||
    idPositivo(guiaGrupoFacturaDocumentoId) === null
  ) {
    return resultado("INCONSISTENTE");
  }

  const relaciones = grupo.relacionesGuiaNi
    .map(registro);

  if (relaciones.some(r => r === null)) {
    return resultado("INCONSISTENTE");
  }

  const candidatas = relaciones.filter(
    r => idPositivo(r?.guiaDocumentoId) === guiaDocumentoId,
  );

  if (candidatas.length !== 1) {
    return resultado("INCONSISTENTE");
  }

  const relacion = candidatas[0]!;

  if (
    idPositivo(relacion.grupoFacturaId) !== grupoFacturaId ||
    idPositivo(relacion.guiaGrupoFacturaDocumentoId) !==
      guiaGrupoFacturaDocumentoId
  ) {
    return resultado("INCONSISTENTE");
  }

  if (relacion.estado === "NO_ACREDITADA") {
    return relacion.documento === null &&
      relacion.relacionGuiaNiId === null
      ? resultado("NO_ACREDITADA")
      : resultado("INCONSISTENTE");
  }

  if (
    relacion.estado !== "EXPLICITA" ||
    idPositivo(relacion.relacionGuiaNiId) === null
  ) {
    return resultado("INCONSISTENTE");
  }

  const documento = registro(relacion.documento);
  const documentoId = idPositivo(documento?.documentoId);

  if (
    !documento ||
    documentoId === null ||
    documento.tipoDocumental !== "NOTA_INGRESO" ||
    documento.estado !== "confirmado"
  ) {
    return resultado("INCONSISTENTE");
  }

  const usos = relaciones.filter(
    r =>
      r?.estado === "EXPLICITA" &&
      idPositivo(registro(r.documento)?.documentoId) ===
        documentoId,
  );

  if (usos.length !== 1) {
    return resultado("INCONSISTENTE");
  }

  return {
    estado: "EXPLICITA",
    documentoId,
    documento,
  };
}


export function resolverGuiaNiDelGrupo(
  grupoRaw: unknown,
  grupoFacturaId: number,
  guiaDocumentoId: number,
): ResultadoGuiaNi {
  const grupo = registro(grupoRaw);

  if (
    !grupo ||
    grupo.consultaGuiaNi !== "COMPLETA" ||
    !Array.isArray(grupo.relacionesGuiaNi)
  ) {
    return resultado("NO_CONSULTADA");
  }

  if (
    idPositivo(registro(grupo.persistido)?.id) !==
      grupoFacturaId ||
    !Array.isArray(grupo.documentos)
  ) {
    return resultado("INCONSISTENTE");
  }

  const miembros = grupo.documentos
    .filter(esMembresiaOperativa)
    .map(registro)
    .filter(m => {
      const vista = registro(m?.vista);

      return (
        idPositivo(vista?.documentoId) === guiaDocumentoId &&
        vista?.tipoRelacion === "adjunto_guia"
      );
    });

  if (miembros.length !== 1) {
    return resultado("INCONSISTENTE");
  }

  const miembro = miembros[0];
  const pertenencia = idPositivo(
    registro(miembro?.persistido)?.id,
  );

  if (pertenencia === null) {
    return resultado("INCONSISTENTE");
  }

  return resolverGuiaNi(
    grupo,
    grupoFacturaId,
    guiaDocumentoId,
    pertenencia,
  );
}
