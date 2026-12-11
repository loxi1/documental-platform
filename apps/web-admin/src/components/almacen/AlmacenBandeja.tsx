"use client";
import { useRouter } from 'next/navigation';
import { RecepcionAnticipadaModal } from './RecepcionAnticipadaModal';

import flatpickr from "flatpickr";
import monthSelectPlugin from "flatpickr/dist/plugins/monthSelect";
import { Spanish } from "flatpickr/dist/l10n/es";
import "flatpickr/dist/flatpickr.min.css";
import "flatpickr/dist/plugins/monthSelect/style.css";
import Link from "next/link";
import { CalendarDays, Eye, FilePlus2, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { getRevisionContable } from "@/services/revision-contable";
import { almacenPeriodQueryOptions } from "@/lib/almacen-periodo";
import { getContexto } from "@/lib/auth-storage";
import type { RevisionContableItem } from "@/types/revision-contable";

type UnknownRecord = Record<string, unknown>;

const PAGE_SIZE_OPTIONS = ["25", "50", "100"];

// Contrato BE01-B y carga/recuperación N:M integrados; aceptación visual PO pendiente.
const RECEPCION_OPERATIVA_HABILITADA: boolean = true;

function asRecord(value: unknown): UnknownRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as UnknownRecord;
}

function pick<T>(...values: T[]) {
  return values.find(
    (value) => value !== null && value !== undefined && value !== "",
  );
}

function nestedRecord(
  parent: UnknownRecord | null,
  ...keys: string[]
): UnknownRecord | null {
  if (!parent) return null;

  for (const key of keys) {
    const value = asRecord(parent[key]);
    if (value) return value;
  }

  return null;
}

function nestedValue(parent: UnknownRecord | null, ...keys: string[]) {
  if (!parent) return undefined;

  for (const key of keys) {
    const value = parent[key];
    if (value !== null && value !== undefined && value !== "") return value;
  }

  return undefined;
}

function text(value: unknown, fallback = "—") {
  if (value === null || value === undefined || value === "") return fallback;
  return String(value);
}

function normalizeEmpresa(value: string | null | undefined) {
  return (value ?? "").trim().toUpperCase();
}

function itemRecord(item: RevisionContableItem) {
  return item as unknown as UnknownRecord;
}

function filaFactura(item: RevisionContableItem) {
  return asRecord(itemRecord(item).filaFactura);
}

function facturaRecord(item: RevisionContableItem) {
  return nestedRecord(filaFactura(item), "factura");
}

function principalRecord(item: RevisionContableItem) {
  return (
    nestedRecord(filaFactura(item), "principal") ??
    asRecord(
      pick(
        itemRecord(item).documento_principal,
        itemRecord(item).documentoprincipal,
        null,
      ),
    )
  );
}

function guiaRecord(item: RevisionContableItem) {
  return nestedRecord(filaFactura(item), "guia");
}

function notaIngresoRecord(item: RevisionContableItem) {
  return nestedRecord(filaFactura(item), "notaIngreso", "nota_ingreso");
}

function esProyeccionOperativa(item: RevisionContableItem) {
  const fila = filaFactura(item);
  const grupoId = grupoFacturaId(item);

  return (
    (item.criterioPeriodo === "CREACION_RECEPCION" ||
      item.criterioPeriodo === "EMISION_FACTURA") &&
    (item.nmFase === "CON_FACTURA" ||
      item.nmFase === "SIN_FACTURA") &&
    fila !== null &&
    grupoId != null &&
    String(fila.grupoFacturaId) === String(grupoId) &&
    fila.nmFase === item.nmFase &&
    Array.isArray(fila.documentos) &&
    Array.isArray(fila.relacionesGuiaNi)
  );
}

function documentosAdjuntosPorTipo(
  item: RevisionContableItem,
  tipo: "GUIA_REMISION" | "NOTA_INGRESO",
): UnknownRecord[] {
  const row = itemRecord(item);
  const grupoId = grupoFacturaId(item);

  const operativa = esProyeccionOperativa(item);

  const adjuntos = operativa
    ? filaFactura(item)?.documentos
    : [
        row.documentos_adjuntos,
        row.documentosadjuntos,
        row.documentos,
      ].find(Array.isArray);

  // Compatibilidad con la proyeccion singular existente.
  if (!Array.isArray(adjuntos)) {
    const canonico =
      tipo === "GUIA_REMISION"
        ? guiaRecord(item)
        : notaIngresoRecord(item);

    return canonico ? [canonico] : [];
  }

  if (grupoId == null || grupoId === "") return [];

  const encontrados = new Map<string, UnknownRecord>();

  for (const value of adjuntos) {
    const doc = asRecord(value);
    if (!doc) continue;

    const tipoDoc = text(
      nestedValue(doc, "tipoDocumental", "tipo_documental"),
      "",
    ).toUpperCase();

    const grupoDoc = nestedValue(
      doc,
      "grupoFacturaId",
      "grupo_factura_id",
    );

    const documentoId = nestedValue(
      doc,
      "documentoId",
      "documento_id",
    );

    if (
      tipoDoc !== tipo ||
      ((!operativa || grupoDoc != null) &&
        String(grupoDoc) !== String(grupoId)) ||
      documentoId == null ||
      documentoId === ""
    ) {
      continue;
    }

    encontrados.set(String(documentoId), doc);
  }

  return [...encontrados.values()];
}

type PosicionGuiaNi = {
  key: string;
  guia: UnknownRecord | null;
  ni: UnknownRecord | null;
  estado: string;
};

function identidadDocumento(record: UnknownRecord) {
  return String(
    nestedValue(record, "documentoId", "documento_id") ?? ""
  );
}

function posicionesGuiaNi(
  item: RevisionContableItem,
): PosicionGuiaNi[] {
  const guias = documentosAdjuntosPorTipo(item, "GUIA_REMISION");
  const notas = documentosAdjuntosPorTipo(item, "NOTA_INGRESO");

  const relacionesRaw = filaFactura(item)?.relacionesGuiaNi;

  const relaciones = Array.isArray(relacionesRaw)
    ? relacionesRaw
        .map(asRecord)
        .filter((r): r is UnknownRecord => r !== null)
    : [];

  const notasPorId = new Map(
    notas.map((ni) => [identidadDocumento(ni), ni]),
  );

  const utilizadas = new Set<string>();

  const posiciones: PosicionGuiaNi[] = guias.map((guia) => {
    const guiaId = identidadDocumento(guia);

    const candidatas = relaciones.filter(
      (r) => String(r.guiaDocumentoId) === guiaId,
    );

    const relacion =
      candidatas.length === 1 ? candidatas[0] : null;

    const niId = String(relacion?.niDocumentoId ?? "");

    const pertenenciaValida =
      guia.grupoFacturaDocumentoId != null &&
      String(relacion?.guiaGrupoFacturaDocumentoId) ===
        String(guia.grupoFacturaDocumentoId);

    const usosNi = relaciones.filter(
      (r) =>
        r.estado === "EXPLICITA" &&
        String(r.niDocumentoId ?? "") === niId,
    );

    const ni =
      relacion?.estado === "EXPLICITA" &&
      relacion.relacionGuiaNiId != null &&
      pertenenciaValida &&
      niId !== "" &&
      usosNi.length === 1 &&
      !utilizadas.has(niId)
        ? notasPorId.get(niId) ?? null
        : null;

    if (ni) utilizadas.add(niId);

    return {
      key: `guia-${guiaId}`,
      guia,
      ni,
      estado: ni
        ? "EXPLICITA"
        : candidatas.length > 1 ||
            relacion?.estado === "INCONSISTENTE" ||
            relacion?.estado === "EXPLICITA"
          ? "INCONSISTENTE"
          : "NO_ACREDITADA",
    };
  });

  for (const ni of notas) {
    const niId = identidadDocumento(ni);

    if (utilizadas.has(niId)) continue;

    posiciones.push({
      key: `ni-independiente-${niId}`,
      guia: null,
      ni,
      estado: "NO_ACREDITADA",
    });
  }

  return posiciones;
}

function facturaSerie(item: RevisionContableItem) {
  return text(
    pick(
      nestedValue(facturaRecord(item), "serie"),
      itemRecord(item).serie,
      null,
    ),
  );
}

function facturaNumero(item: RevisionContableItem) {
  return text(
    pick(
      nestedValue(facturaRecord(item), "numero"),
      itemRecord(item).numero,
      null,
    ),
  );
}

function proveedorNombre(item: RevisionContableItem) {
  return text(
    pick(
      nestedValue(
        facturaRecord(item),
        "proveedorNombre",
        "razonSocialEmisor",
        "razon_social_emisor",
      ),
      itemRecord(item).razonSocialEmisor,
      itemRecord(item).razon_social_emisor,
      null,
    ),
  );
}

function proveedorRuc(item: RevisionContableItem) {
  return text(
    pick(
      nestedValue(
        facturaRecord(item),
        "proveedorRuc",
        "rucEmisor",
        "ruc_emisor",
      ),
      itemRecord(item).rucEmisor,
      itemRecord(item).ruc_emisor,
      null,
    ),
  );
}

function principalTipo(item: RevisionContableItem) {
  return text(
    nestedValue(
      principalRecord(item),
      "tipo",
      "tipoDocumental",
      "tipo_documental",
    ),
  ).toUpperCase();
}

function principalNumero(item: RevisionContableItem) {
  const principal = principalRecord(item);
  const serie = text(nestedValue(principal, "serie"), "");
  const numero = text(nestedValue(principal, "numero"), "");

  if (serie && numero) return `${serie}-${numero}`;
  return numero || serie || "—";
}

function centroCostoCodigo(item: RevisionContableItem) {
  const fila = filaFactura(item);
  const centro = nestedRecord(fila, "centroCosto", "centro_costo");
  const record = itemRecord(item);

  return text(
    pick(
      nestedValue(
        centro,
        "codigo",
        "centroCostoCodigo",
        "centro_costo_codigo",
      ),
      record.codigoCentroCosto,
      record.codigo_centro_costo,
      record.codigoExpediente,
      record.codigo_expediente,
      null,
    ),
    "",
  );
}

function fechaEmisionRaw(item: RevisionContableItem) {
  return pick(
    nestedValue(facturaRecord(item), "fechaEmision", "fecha_emision"),
    itemRecord(item).fechaEmision,
    itemRecord(item).fecha_emision,
    null,
  );
}

function fechaEmisionPeriodo(value: unknown) {
  if (value == null || value === "") return null;

  const raw = String(value).trim();

  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?=$|T|\s)/);

  if (!match) return null;

  const anio = Number(match[1]);
  const mes = Number(match[2]);
  const dia = Number(match[3]);

  const fecha = new Date(Date.UTC(anio, mes - 1, dia));

  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() + 1 !== mes ||
    fecha.getUTCDate() !== dia
  ) {
    return null;
  }

  return { anio, mes };
}

function formatDateCompact(value: unknown) {
  if (!value) return "—";

  const raw = String(value).trim();
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (match) {
    return `${match[3]}/${match[2]}/${match[1].slice(-2)}`;
  }

  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw.slice(0, 10);

  return new Intl.DateTimeFormat("es-PE", {
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function fechaEmision(item: RevisionContableItem) {
  if (RECEPCION_OPERATIVA_HABILITADA) {
    return formatDateCompact(item.fechaOperativa);
  }

  return formatDateCompact(fechaEmisionRaw(item));
}

function expedienteId(item: RevisionContableItem) {
  return pick(
    nestedValue(filaFactura(item), "expedienteId", "expediente_id"),
    itemRecord(item).expedienteId,
    itemRecord(item).expediente_id,
    null,
  );
}

function grupoFacturaId(item: RevisionContableItem) {
  return pick(
    nestedValue(filaFactura(item), "grupoFacturaId", "grupo_factura_id"),
    itemRecord(item).grupoFacturaId,
    itemRecord(item).grupo_factura_id,
    null,
  );
}

function isFacturaRow(item: RevisionContableItem) {
  if (facturaRecord(item)) return true;

  const tipo = String(
    pick(
      itemRecord(item).tipoDocumental,
      itemRecord(item).tipo_documental,
      "",
    ),
  ).toUpperCase();

  return tipo === "FACTURA";
}

function documentoIdentidad(record: UnknownRecord | null) {
  if (!record) return "—";

  const serie = text(
    nestedValue(record, "serie", "serieDocumento", "serie_documento"),
    "",
  );
  const numero = text(
    nestedValue(record, "numero", "numeroDocumento", "numero_documento"),
    "",
  );

  if (serie && numero) return `${serie}-${numero}`;
  return numero || serie || "✓";
}

function FacturaCell({ item }: { item: RevisionContableItem }) {
  if (
    item.nmFase === "SIN_FACTURA" &&
    filaFactura(item)?.factura === null
  ) {
    return (
      <span className="font-medium">
        Sin Factura
      </span>
    );
  }

  return (
    <div>
      <div className="font-medium leading-tight">{facturaSerie(item)}</div>
      <div className="text-xs leading-tight text-muted-foreground">
        {facturaNumero(item)}
      </div>
    </div>
  );
}

function PrincipalCell({ item }: { item: RevisionContableItem }) {
  return (
    <div>
      <div className="font-medium leading-tight">{principalTipo(item)}</div>
      <div className="text-xs leading-tight text-muted-foreground">
        {principalNumero(item)}
      </div>
    </div>
  );
}

function ProveedorCell({ item }: { item: RevisionContableItem }) {
  const nombre = proveedorNombre(item);

  return (
    <div className="w-[190px] max-w-[190px]">
      <div className="truncate font-medium" title={nombre}>
        {nombre}
      </div>
      <div className="text-xs text-muted-foreground">{proveedorRuc(item)}</div>
    </div>
  );
}

function DocumentoCanonicoCell({
  record,
  label,
}: {
  record: UnknownRecord | null;
  label: string;
}) {
  const identidad = documentoIdentidad(record);
  const existe = Boolean(record);

  return (
    <span
      className={existe ? "font-medium" : "text-muted-foreground"}
      title={
        existe
          ? `${label} canónico disponible`
          : `${label} no disponible o multiplicidad no resoluble`
      }
    >
      {identidad}
    </span>
  );
}

function DocumentosRelacionadosCell({
  posiciones,
  tipo,
}: {
  posiciones: PosicionGuiaNi[];
  tipo: "GUIA" | "NI";
}) {
  if (!posiciones.length) {
    return <span className="text-muted-foreground">—</span>;
  }

  return (
    <div className="space-y-1">
      {posiciones.map((posicion) => {
        const record =
          tipo === "GUIA" ? posicion.guia : posicion.ni;

        const independiente =
          tipo === "NI" && record && !posicion.guia;

        const titulo = independiente
          ? "NI sin relación acreditada con una Guía"
          : posicion.estado === "INCONSISTENTE"
            ? "Relación Guía–NI inconsistente"
            : posicion.estado === "NO_ACREDITADA"
              ? "Relación Guía–NI no acreditada"
              : "Relación Guía–NI acreditada";

        return (
          <div
            key={posicion.key}
            className="flex h-6 items-center whitespace-nowrap"
            title={titulo}
          >
            <span
              className={
                record
                  ? "font-medium"
                  : "text-muted-foreground"
              }
            >
              {documentoIdentidad(record)}
              {independiente ? "*" : ""}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function DocumentosMultiplesCell({
  records,
  label,
}: {
  records: UnknownRecord[];
  label: string;
}) {
  if (!records.length) {
    return <DocumentoCanonicoCell record={null} label={label} />;
  }

  return (
    <div className="space-y-1">
      {records.map((record, index) => (
        <div
          key={String(
            nestedValue(record, "documentoId", "documento_id") ?? index,
          )}
          className="whitespace-nowrap"
        >
          <DocumentoCanonicoCell record={record} label={label} />
        </div>
      ))}
    </div>
  );
}

function ActionsCell({ item }: { item: RevisionContableItem }) {
  const expId = expedienteId(item);
  const grupoId = grupoFacturaId(item);

  if (
    (typeof expId !== "string" && typeof expId !== "number") ||
    expId === ""
  ) {
    return <span className="text-muted-foreground">—</span>;
  }

  const tieneGrupo =
    (typeof grupoId === "string" || typeof grupoId === "number") &&
    grupoId !== "";

  const suffix = tieneGrupo
    ? `?grupoFacturaId=${encodeURIComponent(String(grupoId))}`
    : "";

  return (
    <div className="flex justify-end gap-2">
      <Button asChild size="sm" variant="outline">
        <Link href={`/almacen/${expId}/ver${suffix}`}>
          <Eye className="h-4 w-4" />
          Ver
        </Link>
      </Button>

      {tieneGrupo ? (
        <Button asChild size="sm">
          <Link
            href={`/almacen/${expId}/editar?grupoFacturaId=${encodeURIComponent(
              String(grupoId),
            )}#adjuntar-guia-ni`}
          >
            <FilePlus2 className="h-4 w-4" />
            Adjuntar
          </Link>
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          disabled
          title="La factura no tiene grupo persistido para adjuntar Guía o Nota de ingreso"
        >
          <FilePlus2 className="h-4 w-4" />
          Adjuntar
        </Button>
      )}
    </div>
  );
}

export function AlmacenBandeja() {
  const router=useRouter();
  const [recepcionAbierta,setRecepcionAbierta]=useState(false);
  const contexto = getContexto();
  const empresa = normalizeEmpresa(contexto?.empresa);
  const [selectedPeriod, setSelectedPeriod] = useState<{ anio: number; mes: number } | null>(() => { const now = new Date(); return { anio: now.getFullYear(), mes: now.getMonth() + 1 }; });
  const consultedPeriod = selectedPeriod;
  const periodoInput = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (!periodoInput.current) return;
    const picker = flatpickr(periodoInput.current, {
      locale: Spanish, dateFormat: "m-Y", static: true,
      defaultDate: selectedPeriod ? new Date(selectedPeriod.anio, selectedPeriod.mes - 1, 1) : undefined,
      plugins: [monthSelectPlugin({ shorthand: false, dateFormat: "m-Y", altFormat: "m-Y" })],
      onChange: ([date]) => { setSelectedPeriod(date ? { anio: date.getFullYear(), mes: date.getMonth() + 1 } : null); setPage(1); },
    });
    return () => picker.destroy();
  }, []);
  const [sinFactura, setSinFactura] = useState(false);
  const [search, setSearch] = useState("");
  const [pageSize, setPageSize] = useState("50");
  const [page, setPage] = useState(1);

  const normalizedSearch = search.trim();
  const hasSearch = normalizedSearch.length >= 3;
  const hasOperationalQuery = (RECEPCION_OPERATIVA_HABILITADA && sinFactura) || consultedPeriod !== null;

  const params = useMemo(
    () => {
      const numericPageSize = Number(pageSize);
      return {
        ...(RECEPCION_OPERATIVA_HABILITADA
          ? {
              criterioPeriodo: sinFactura
                ? ("CREACION_RECEPCION" as const)
                : ("EMISION_FACTURA" as const),
              tipoPrincipal: "OC,OS" as const,
              nmFase: sinFactura
                ? ("SIN_FACTURA" as const)
                : ("CON_FACTURA" as const),
            }
          : {}),
        anio: RECEPCION_OPERATIVA_HABILITADA && sinFactura ? undefined : consultedPeriod?.anio,
        mes: RECEPCION_OPERATIVA_HABILITADA && sinFactura ? undefined : consultedPeriod?.mes,
        q: hasSearch ? normalizedSearch : undefined,
        limit: hasOperationalQuery ? numericPageSize + 1 : undefined,
        offset: hasOperationalQuery ? (page - 1) * numericPageSize : undefined,
      };
    },
    [consultedPeriod, hasOperationalQuery, hasSearch, normalizedSearch, page, pageSize, sinFactura],
  );

  const { data, isLoading, isFetching, error, refetch } =
    useQuery(almacenPeriodQueryOptions(params, contexto,
      (request, signal) => getRevisionContable(request, { signal }), getContexto));

  const rows = useMemo(
   () =>
     isFetching || error || (!selectedPeriod && !(RECEPCION_OPERATIVA_HABILITADA && sinFactura))
       ? []
       : RECEPCION_OPERATIVA_HABILITADA
         ? (data?.items ?? [])
         : (data?.items ?? [])
           .filter(isFacturaRow)
           .filter((item) => {
             const periodo = fechaEmisionPeriodo(fechaEmisionRaw(item));
 
             return (
               periodo !== null &&
               periodo.anio === selectedPeriod?.anio &&
               periodo.mes === selectedPeriod?.mes
             );
           }),
   [data?.items, isFetching, error, selectedPeriod, sinFactura],
 );

  // La búsqueda textual ya fue aplicada por el backend antes de paginar.
  // El contrato operativo resuelve fase y período antes de paginar.
  // El filtro por emisión permanece exclusivamente para el contrato legacy.
  const filteredRows = rows;

  const numericPageSize = Number(pageSize);
  const hasNextPage = filteredRows.length > numericPageSize;
  const safePage = page;
  const start = (safePage - 1) * numericPageSize;
  const totalPages = hasNextPage ? page + 1 : page;
  const pageRows = filteredRows.slice(0, numericPageSize);

  return (
    <main className="space-y-4">
      {recepcionAbierta && <RecepcionAnticipadaModal onClose={()=>setRecepcionAbierta(false)}
        onConfirmed={(expedienteId,grupoId)=>{setRecepcionAbierta(false);router.push(`/almacen/${expedienteId}/editar?grupoFacturaId=${grupoId}`);}}/>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Almacén</h1>

        <Button
          type="button"
          onClick={()=>setRecepcionAbierta(true)}
        >
          <FilePlus2 className="h-4 w-4" />
          Adjuntar guía sin factura
        </Button>
      </div>

      {error ? (
        <Card>
          <CardContent className="py-4 text-sm text-red-600">
            No se pudo cargar la bandeja de Almacén.
          </CardContent>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        <CardHeader className="border-b px-4 py-3" data-msii-grid-first="MSII_GRID_FIRST_ALMACEN_02">
          <CardTitle className="text-base">Bandeja de Almacén</CardTitle>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-end">
            <label className="grid shrink-0 gap-1 text-xs text-muted-foreground">
              <span>Período</span>
              <div className="op-flatpickr-field relative w-full lg:w-[170px]">
                <CalendarDays className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input ref={periodoInput} type="text" readOnly aria-label="Período"
                  placeholder="Seleccione un período"
                  className="h-9 w-full cursor-pointer rounded-md border border-input bg-background pl-9 pr-3 text-sm shadow-sm" />
              </div>
            </label>
            <label className="flex h-9 shrink-0 items-center gap-2 px-2 text-sm">
              <input
                type="checkbox"
                checked={sinFactura}
                disabled={!RECEPCION_OPERATIVA_HABILITADA}
                onChange={(event) => {
                  if (!RECEPCION_OPERATIVA_HABILITADA) return;
                  setSinFactura(event.target.checked);
                  setPage(1);
                }}
                className="h-4 w-4 rounded border-input accent-primary"
              />
              <span className="whitespace-nowrap">Sin Factura</span>
            </label>
            <Input className="h-9 min-w-0 flex-1"
              placeholder="Buscar factura, OC/OS, centro de costo, proveedor, RUC, guía o NI..."
              aria-label="Buscar documentos de Almacén"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }} />
            <Button className="h-9 shrink-0" type="button"
              disabled={(!selectedPeriod && !sinFactura) || !empresa.trim() || isFetching || (normalizedSearch.length > 0 && !hasSearch)}
              onClick={() => {
                if (!selectedPeriod && !sinFactura) return;
                setPage(1);
                if (page === 1) void refetch();
              }}>
              <Search className="mr-1 h-4 w-4" />{isFetching ? "Consultando" : "Consultar"}
            </Button>
          </div>
          {normalizedSearch.length > 0 && !hasSearch ? (
            <p className="text-xs text-muted-foreground">Ingrese al menos 3 caracteres para buscar.</p>
          ) : null}
        </CardHeader>

        <CardContent className="p-0">
          {filteredRows.length === 0 ? (
            <Empty className="py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">📦</EmptyMedia>
                <EmptyTitle>
                  {RECEPCION_OPERATIVA_HABILITADA
                    ? "Sin recepciones para Almacén"
                    : hasSearch
                      ? "Sin facturas para Almacén"
                      : "Buscar facturas para Almacén"}
                </EmptyTitle>
                <EmptyDescription>
                  {RECEPCION_OPERATIVA_HABILITADA
                    ? sinFactura
                      ? "No se encontraron recepciones pendientes sin Factura con los filtros seleccionados. No requieren período contable."
                      : !selectedPeriod
                        ? "Seleccione el período de emisión de Factura."
                        : "No se encontraron Facturas para el período de emisión y los filtros seleccionados."
                    : hasSearch
                      ? "No se encontraron facturas para la búsqueda realizada."
                      : "Seleccione el período de emisión y pulse Consultar. Puede filtrar por factura, OC/OS, centro de costo, proveedor, RUC, guía o NI."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-left align-bottom">
                      <th className="min-w-[105px] px-3 py-2.5">Factura</th>
                      <th className="min-w-[90px] px-3 py-2.5">OC/OS</th>
                      <th className="min-w-[110px] px-3 py-2.5">
                        <span className="block leading-tight">Centro de</span>
                        <span className="block leading-tight">costo</span>
                      </th>
                      <th className="w-[190px] min-w-[165px] max-w-[190px] px-3 py-2.5">
                        Proveedor
                      </th>
                      <th className="min-w-[92px] px-3 py-2.5">
                        <span className="block leading-tight">
                          Fecha de
                        </span>
                        <span className="block leading-tight">
                          {RECEPCION_OPERATIVA_HABILITADA
                            ? sinFactura ? "recepción" : "emisión Factura"
                            : "emisión"}
                        </span>
                      </th>
                      <th className="min-w-[115px] px-3 py-2.5">Guía</th>
                      <th className="min-w-[130px] px-3 py-2.5">
                        <span className="block leading-tight">Nota de</span>
                        <span className="block leading-tight">ingreso</span>
                      </th>
                      <th className="min-w-[170px] px-3 py-2.5 text-right">
                        Acciones
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {pageRows.map((item) => {
                      const expId = expedienteId(item);
                      const grupoId = grupoFacturaId(item);
                      const posiciones = esProyeccionOperativa(item)
                        ? posicionesGuiaNi(item)
                        : null;
                      const key = `${String(expId ?? "sin-exp")}-${String(
                        grupoId ??
                          `${facturaSerie(item)}-${facturaNumero(item)}`,
                      )}`;

                      return (
                        <tr
                          key={key}
                          className="border-b align-middle hover:bg-muted/30"
                        >
                          <td className="px-3 py-2.5">
                            <FacturaCell item={item} />
                          </td>

                          <td className="px-3 py-2.5">
                            <PrincipalCell item={item} />
                          </td>

                          <td className="whitespace-nowrap px-3 py-2.5 font-medium">
                            {centroCostoCodigo(item) || "—"}
                          </td>

                          <td className="w-[190px] max-w-[190px] px-3 py-2.5">
                            <ProveedorCell item={item} />
                          </td>

                          <td className="whitespace-nowrap px-3 py-2.5">
                            {fechaEmision(item)}
                          </td>

                          <td className="px-3 py-2.5">
                            {posiciones !== null ? (
                              <DocumentosRelacionadosCell
                                posiciones={posiciones}
                                tipo="GUIA"
                              />
                            ) : (
                              <DocumentosMultiplesCell
                                records={documentosAdjuntosPorTipo(item, "GUIA_REMISION")}
                                label="Guía"
                              />
                            )}
                          </td>

                          <td className="px-3 py-2.5">
                            {posiciones !== null ? (
                              <DocumentosRelacionadosCell
                                posiciones={posiciones}
                                tipo="NI"
                              />
                            ) : (
                              <DocumentosMultiplesCell
                                records={documentosAdjuntosPorTipo(item, "NOTA_INGRESO")}
                                label="Nota de ingreso"
                              />
                            )}
                          </td>

                          <td className="px-3 py-2.5 text-right">
                            <ActionsCell item={item} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-2 border-t px-4 py-3 text-sm md:flex-row md:items-center md:justify-between">
                <div className="text-xs text-muted-foreground">
                  Mostrando {pageRows.length ? start + 1 : 0}–{start + pageRows.length}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>Tamaño</span>
                    <select
                      className="h-8 rounded-lg border border-input bg-background px-2 text-xs"
                      value={pageSize}
                      onChange={(event) => {
                        setPageSize(event.target.value);
                        setPage(1);
                      }}
                      aria-label="Registros por página"
                    >
                      {PAGE_SIZE_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={safePage <= 1}
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                  >
                    Anterior
                  </Button>

                  <span className="inline-flex h-8 items-center rounded-md border px-3 text-xs font-medium text-foreground">
                    Página {safePage}
                  </span>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
