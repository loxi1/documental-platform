import { resolverMaestroNm } from './archivado/archivado-nomenclatura';
import { BadRequestException, Injectable } from '@nestjs/common';
import { sql } from '@documental/database';

import {
  resolverPeriodoDesdeRelacionesR2,
  resolverPeriodoSustentoDesdeRelacionesR2,
  type PeriodoR2SustentoSolicitud,
  type PeriodoR2SustentoRelacion,
  type PeriodoR2SustentoResultado,
  type PeriodoR2Contexto,
  type PeriodoR2Relacion,
  type PeriodoR2Resultado,
  type PeriodoR2Solicitud,
} from './periodo-documental-r2.resolver';

type SqlRow = {
  facturaDocumentoId: string | number | null;
  fechaEmision: string | null;
  empresaCodigo: string | null;
  clienteDestinoId: string | number | null;
  expedienteId: string | number | null;
};

function normalizarId(valor: string | number | null): number | null {
  if (valor === null) return null;

  if (
    typeof valor === 'string' &&
    !/^[0-9]+$/.test(valor)
  ) {
    throw new BadRequestException('PERIODO_R2_ID_INVALIDO');
  }

  const numero = Number(valor);

  if (!Number.isSafeInteger(numero) || numero <= 0) {
    throw new BadRequestException('PERIODO_R2_ID_INVALIDO');
  }

  return numero;
}

function normalizarRelacion(row: SqlRow): PeriodoR2Relacion {
  const facturaDocumentoId = normalizarId(row.facturaDocumentoId);

  if (facturaDocumentoId === null) {
    throw new BadRequestException('PERIODO_R2_FACTURA_NO_ENCONTRADA');
  }

  return {
    facturaDocumentoId,
    fechaEmision: row.fechaEmision,
    empresaCodigo: row.empresaCodigo ?? '',
    clienteDestinoId: normalizarId(row.clienteDestinoId),
    expedienteId: normalizarId(row.expedienteId),
  };
}

@Injectable()
export class PeriodoDocumentalR2Repository {
  /** Native reception identity, independent of linked invoices and their periods.
   * Reuse the persisted founder/principal and immutable confirmed master custody.
   * Personal workspace equality with the original uploader is not required.
   */
  async verificarMaestroGuiaNm(
    actor: {workspaceId:number;empresaCodigo:string;clienteDestinoId:number;actorId:number},
    documentoId:number,
  ):Promise<{expedienteId:number;documentoBaseId:number;grupoOrigenId:number}> {
    if (![documentoId,actor.workspaceId,actor.actorId,actor.clienteDestinoId].every(v=>Number.isSafeInteger(v)&&v>0))
      throw new BadRequestException('NM_VERSION_CONTEXTO_INVALIDO');
    const rows=await sql<any[]>`
      SELECT d.numero,d.serie,d.ruc_emisor,g.id AS grupo_id,p.documento_id AS base_id,
        pd.tipo_documental AS principal_tipo,pd.numero AS principal_numero,
        c.expediente_v1_id AS expediente_id,a.version,a.ruta_relativa
      FROM documentos.documentos d
      JOIN documentos.grupos_factura g ON g.id=d.nm_grupo_origen AND g.estado<>'anulado'
      JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
        AND p.estado='activo' AND p.es_principal_activo AND p.tipo_principal IN ('OC','OS')
      JOIN documentos.contenedores_operativos c ON c.id=p.contenedor_operativo_id AND c.estado='activo'
      JOIN documentos.expedientes e ON e.id=c.expediente_v1_id
        AND e.empresa_codigo=c.empresa_codigo AND e.cliente_destino_id=c.cliente_destino_id
      JOIN documentos.documentos pd ON pd.id=p.documento_id AND pd.tipo_documental=p.tipo_principal
        AND pd.estado='confirmado' AND pd.cliente_abreviatura=c.empresa_codigo
      JOIN auth.usuario_workspaces w ON w.id=${actor.workspaceId}::integer AND w.usuario_id=${actor.actorId}::integer
        AND w.empresa_codigo=c.empresa_codigo AND w.cliente_destino_id=c.cliente_destino_id AND w.estado='activo'
        AND (w.vigencia_desde IS NULL OR w.vigencia_desde<=current_date)
        AND (w.vigencia_hasta IS NULL OR w.vigencia_hasta>=current_date)
      JOIN core.sistemas sistema ON sistema.id=w.sistema_id AND sistema.codigo='DOCUMENTAL' AND sistema.estado='activo'
      JOIN documentos.archivados_documentales a ON a.documento_id=d.id AND a.nm_contrato
        AND a.nm_clase='MAESTRO_RECEPCION' AND a.confirmado_en IS NOT NULL
        AND a.empresa_codigo=c.empresa_codigo AND a.cliente_destino_id=c.cliente_destino_id
        AND a.expediente_id=c.expediente_v1_id AND a.periodo_anio IS NULL AND a.periodo_mes IS NULL
      JOIN documentos.documentos_archivos f ON f.id=a.archivo_id AND f.documento_id=d.id
        AND f.version=a.version AND f.hash_sha256=a.sha256
        AND f.empresa_codigo=c.empresa_codigo AND f.cliente_destino_id=c.cliente_destino_id
        AND f.expediente_id=c.expediente_v1_id AND f.storage_bucket=a.r2_bucket AND f.storage_key=a.r2_key
      WHERE d.id=${documentoId}::integer AND d.nm_contrato AND d.tipo_documental='GUIA_REMISION'
        AND d.estado='confirmado' AND d.cliente_abreviatura=c.empresa_codigo
        AND c.empresa_codigo=${actor.empresaCodigo}::text AND c.cliente_destino_id=${actor.clienteDestinoId}::integer
    `;
    if(!rows.length)throw new BadRequestException('NM_VERSION_MAESTRO_NO_ACREDITADO');
    let context:{expedienteId:number;documentoBaseId:number;grupoOrigenId:number}|undefined;
    for(const row of rows){
      const next={expedienteId:Number(row.expediente_id),documentoBaseId:Number(row.base_id),grupoOrigenId:Number(row.grupo_id)};
      if(!Object.values(next).every(v=>Number.isSafeInteger(v)&&v>0)||context&&JSON.stringify(context)!==JSON.stringify(next))
        throw new BadRequestException('NM_VERSION_CONTEXTO_INCOMPATIBLE');
      const extension=String(row.ruta_relativa).split('.').pop()!;
      let expected:string;
      try{expected=resolverMaestroNm({empresa:actor.empresaCodigo,tipo:'GUIA_REMISION',numero:row.numero,serie:row.serie,
        ruc:row.ruc_emisor,version:Number(row.version),extension,grupoOrigenId:next.grupoOrigenId,
        principal:{tipo:row.principal_tipo,numero:row.principal_numero}});}
      catch{throw new BadRequestException('NM_VERSION_IDENTIDAD_MAESTRA_INCOMPLETA');}
      if(expected!==row.ruta_relativa)throw new BadRequestException('NM_VERSION_IDENTIDAD_MAESTRA_INCOMPLETA');
      context=next;
    }
    return context!;
  }

  /** Identity proof only: never recomputes a historical period during replay. */
  async verificarIdentidadGrupo(
    contexto: PeriodoR2Contexto,
    solicitud: { grupoFacturaId: number; documentoBaseId: number; documentoId?: number },
  ): Promise<boolean> {
    if (![contexto.workspaceId, contexto.clienteDestinoId, contexto.expedienteId,
      solicitud.grupoFacturaId, solicitud.documentoBaseId].every(id => Number.isSafeInteger(id) && Number(id) > 0)) return false;
    const rows = await sql<Array<{ grupoId: string | number; baseId: string | number }>>`
      SELECT g.id AS "grupoId", p.documento_id AS "baseId"
      FROM documentos.grupos_factura g
      JOIN documentos.documentos_operativos_principales p ON p.id = g.documento_operativo_principal_id
      JOIN documentos.contenedores_operativos c ON c.id = p.contenedor_operativo_id
      JOIN documentos.documentos pd ON pd.id = p.documento_id
      JOIN documentos.documentos f ON f.id = g.factura_documento_id
      WHERE g.id = ${solicitud.grupoFacturaId}::bigint AND g.estado <> 'anulado'
        AND g.origen_obligacion = 'FACTURA' AND p.tipo_principal IN ('OC','OS')
        AND pd.tipo_documental = p.tipo_principal AND pd.cliente_abreviatura = c.empresa_codigo
        AND pd.estado NOT IN ('anulado','duplicado_versionado')
        AND f.tipo_documental = 'FACTURA' AND f.cliente_abreviatura = c.empresa_codigo
        AND f.estado NOT IN ('anulado','duplicado_versionado')
        AND p.estado = 'activo' AND p.es_principal_activo = true AND c.estado = 'activo'
        AND p.documento_id = ${solicitud.documentoBaseId}::bigint
        AND c.empresa_codigo = ${contexto.empresaCodigo}::text
        AND c.cliente_destino_id = ${contexto.clienteDestinoId}::integer
        AND c.expediente_v1_id = ${contexto.expedienteId}::bigint
        AND (${solicitud.documentoId ?? null}::bigint IS NULL OR EXISTS (
          SELECT 1 FROM documentos.grupo_factura_documentos v
          JOIN documentos.documentos d ON d.id = v.documento_id
          WHERE d.cliente_abreviatura = c.empresa_codigo AND d.estado NOT IN ('anulado','duplicado_versionado')
            AND v.grupo_factura_id = g.id AND v.documento_id = ${solicitud.documentoId ?? null}::bigint
            AND v.estado = 'activo'))
    `;
    return rows.length === 1 && Number(rows[0].grupoId) === solicitud.grupoFacturaId &&
      Number(rows[0].baseId) === solicitud.documentoBaseId;
  }

  async resolverParaVersion(
    actor: { workspaceId: number; empresaCodigo: string; clienteDestinoId: number; actorId: number },
    documentoId: number,
    tipoPersistido: string,
  ): Promise<PeriodoR2Resultado> {
    if (![actor.workspaceId, actor.clienteDestinoId, actor.actorId, documentoId]
      .every(id => Number.isSafeInteger(id) && id > 0) || !actor.empresaCodigo?.trim()) {
      throw new BadRequestException('PERIODO_R2_CONTEXTO_INVALIDO');
    }
    if (tipoPersistido !== 'FACTURA' && tipoPersistido !== 'GUIA_REMISION') {
      throw new BadRequestException('PERIODO_R2_SOLICITUD_INVALIDA');
    }
    const relaciones = tipoPersistido === 'FACTURA'
      ? await this.obtenerVersionFactura(documentoId) : await this.obtenerVersionGuia(documentoId);
    const expedientes = new Set(relaciones.map(r => r.expedienteId));
    if (expedientes.size !== 1 || !Number.isSafeInteger([...expedientes][0]) || Number([...expedientes][0]) <= 0) {
      throw new BadRequestException('PERIODO_R2_EXPEDIENTE_AMBIGUO');
    }
    return resolverPeriodoDesdeRelacionesR2({ ...actor, expedienteId: [...expedientes][0] as number },
      { operacion: tipoPersistido === 'FACTURA' ? 'VERSION_FACTURA' : 'VERSION_GUIA', documentoId }, relaciones);
  }

  async resolverSustento(
    contexto: PeriodoR2Contexto,
    solicitud: PeriodoR2SustentoSolicitud,
  ): Promise<PeriodoR2SustentoResultado> {
    // Validate authenticated context and requested identity before querying.
    if (![contexto.workspaceId, contexto.clienteDestinoId, contexto.expedienteId,
      solicitud.grupoFacturaId, solicitud.documentoBaseId]
      .every(id => typeof id === 'number' && Number.isSafeInteger(id) && id > 0) ||
      typeof contexto.empresaCodigo !== 'string' || !contexto.empresaCodigo.trim()) {
      throw new BadRequestException('PERIODO_R2_CONTEXTO_INVALIDO');
    }
    const rows = await sql<Array<{
      grupoFacturaId: string | number; documentoBaseId: string | number | null;
      organizadorDocumentoId: string | number | null; tipoOrganizador: string | null;
      fechaEmision: string | null; empresaCodigo: string | null;
      clienteDestinoId: string | number | null; expedienteId: string | number | null;
      integridadValida: boolean;
    }>>`
      SELECT g.id AS "grupoFacturaId", pd.id AS "documentoBaseId",
        CASE WHEN g.origen_obligacion = 'FACTURA' THEN f.id
             WHEN g.origen_obligacion = 'ORDEN_PAGO' THEN pd.id END AS "organizadorDocumentoId",
        CASE WHEN g.origen_obligacion = 'FACTURA' THEN 'FACTURA'
             WHEN g.origen_obligacion = 'ORDEN_PAGO' THEN 'ORDEN_PAGO' END AS "tipoOrganizador",
        CASE WHEN g.origen_obligacion = 'FACTURA' THEN f.fecha_emision::text
             WHEN g.origen_obligacion = 'ORDEN_PAGO' THEN pd.fecha_emision::text END AS "fechaEmision",
        c.empresa_codigo AS "empresaCodigo", c.cliente_destino_id AS "clienteDestinoId",
        c.expediente_v1_id AS "expedienteId",
        (g.estado <> 'anulado' AND p.estado = 'activo' AND p.es_principal_activo = true
          AND c.estado = 'activo' AND pd.estado NOT IN ('anulado', 'duplicado_versionado')
          AND pd.tipo_documental = p.tipo_principal AND pd.cliente_abreviatura = c.empresa_codigo
          AND ((g.origen_obligacion = 'FACTURA' AND p.tipo_principal IN ('OC','OS')
                AND f.tipo_documental = 'FACTURA' AND f.estado NOT IN ('anulado','duplicado_versionado')
                AND f.cliente_abreviatura = c.empresa_codigo)
            OR (g.origen_obligacion = 'ORDEN_PAGO' AND p.tipo_principal = 'ORDEN_PAGO'
                AND pd.tipo_documental = 'ORDEN_PAGO'))) IS TRUE AS "integridadValida"
      FROM documentos.grupos_factura g
      LEFT JOIN documentos.documentos_operativos_principales p ON p.id = g.documento_operativo_principal_id
      LEFT JOIN documentos.contenedores_operativos c ON c.id = p.contenedor_operativo_id
      LEFT JOIN documentos.documentos pd ON pd.id = p.documento_id
      LEFT JOIN documentos.documentos f ON f.id = g.factura_documento_id
      WHERE g.id = ${solicitud.grupoFacturaId}::bigint
    `;
    const relaciones: PeriodoR2SustentoRelacion[] = rows.map(row => {
      if (row.integridadValida !== true) {
        throw new BadRequestException('PERIODO_R2_RELACION_INCOMPLETA');
      }
      return {
        grupoFacturaId: normalizarId(row.grupoFacturaId)!,
        documentoBaseId: normalizarId(row.documentoBaseId)!,
        organizadorDocumentoId: normalizarId(row.organizadorDocumentoId)!,
        tipoOrganizador: row.tipoOrganizador as 'FACTURA' | 'ORDEN_PAGO',
        fechaEmision: row.fechaEmision, empresaCodigo: row.empresaCodigo ?? '',
        clienteDestinoId: normalizarId(row.clienteDestinoId),
        expedienteId: normalizarId(row.expedienteId), relacionActiva: true,
      };
    });
    return resolverPeriodoSustentoDesdeRelacionesR2(contexto, solicitud, relaciones);
  }

  async resolver(
    contexto: PeriodoR2Contexto,
    solicitud: PeriodoR2Solicitud,
  ): Promise<PeriodoR2Resultado> {
    const relaciones = await this.obtenerRelaciones(contexto, solicitud);

    return resolverPeriodoDesdeRelacionesR2(
      contexto,
      solicitud,
      relaciones,
    );
  }

  async obtenerRelaciones(
    contexto: PeriodoR2Contexto,
    solicitud: PeriodoR2Solicitud,
  ): Promise<PeriodoR2Relacion[]> {
    if (
      !Number.isSafeInteger(contexto.workspaceId) ||
      contexto.workspaceId <= 0 ||
      !Number.isSafeInteger(contexto.expedienteId) ||
      contexto.expedienteId <= 0 ||
      typeof contexto.empresaCodigo !== 'string' ||
      !contexto.empresaCodigo.trim()
    ) {
      throw new BadRequestException('PERIODO_R2_CONTEXTO_INVALIDO');
    }

    if (
      solicitud.operacion === 'NUEVA_GUIA' ||
      solicitud.operacion === 'NUEVA_NI'
    ) {
      if (
        !Number.isSafeInteger(solicitud.grupoFacturaId) ||
        solicitud.grupoFacturaId <= 0
      ) {
        throw new BadRequestException('PERIODO_R2_SOLICITUD_INVALIDA');
      }

      return this.obtenerPorGrupoFactura(solicitud.grupoFacturaId);
    }

    if (solicitud.operacion === 'VERSION_FACTURA') {
      if (
        !Number.isSafeInteger(solicitud.documentoId) ||
        solicitud.documentoId <= 0
      ) {
        throw new BadRequestException('PERIODO_R2_SOLICITUD_INVALIDA');
      }

      return this.obtenerVersionFactura(solicitud.documentoId);
    }

    if (solicitud.operacion === 'VERSION_GUIA') {
      if (
        !Number.isSafeInteger(solicitud.documentoId) ||
        solicitud.documentoId <= 0
      ) {
        throw new BadRequestException('PERIODO_R2_SOLICITUD_INVALIDA');
      }

      return this.obtenerVersionGuia(solicitud.documentoId);
    }

    throw new BadRequestException('PERIODO_R2_SOLICITUD_INVALIDA');
  }

  private async obtenerPorGrupoFactura(
    grupoFacturaId: number,
  ): Promise<PeriodoR2Relacion[]> {
    const rows = await sql<(SqlRow & { integridadValida: boolean })[]>`
      SELECT
        g.factura_documento_id AS "facturaDocumentoId",
        f.fecha_emision::text AS "fechaEmision",
        c.empresa_codigo AS "empresaCodigo",
        c.cliente_destino_id AS "clienteDestinoId",
        c.expediente_v1_id AS "expedienteId",
        (
          g.estado <> 'anulado'
          AND g.origen_obligacion = 'FACTURA'
          AND p.id IS NOT NULL
          AND p.estado = 'activo'
          AND p.es_principal_activo = true
          AND c.id IS NOT NULL
          AND c.estado = 'activo'
          AND pd.id IS NOT NULL
          AND pd.estado <> 'anulado'
          AND pd.tipo_documental = p.tipo_principal
          AND pd.cliente_abreviatura = c.empresa_codigo
          AND f.id IS NOT NULL
          AND f.estado <> 'anulado'
          AND f.tipo_documental = 'FACTURA'
          AND f.cliente_abreviatura = c.empresa_codigo
        ) IS TRUE AS "integridadValida"
      FROM documentos.grupos_factura g
      LEFT JOIN documentos.documentos_operativos_principales p
        ON p.id = g.documento_operativo_principal_id
      LEFT JOIN documentos.contenedores_operativos c
        ON c.id = p.contenedor_operativo_id
      LEFT JOIN documentos.documentos pd
        ON pd.id = p.documento_id
      LEFT JOIN documentos.documentos f
        ON f.id = g.factura_documento_id
      WHERE g.id = ${grupoFacturaId}::bigint
    `;

    for (const row of rows) {
      if (row.integridadValida !== true) {
        throw new BadRequestException('PERIODO_R2_RELACION_INCOMPLETA');
      }
    }

    return rows.map(normalizarRelacion);
  }

  private async obtenerVersionFactura(
    documentoId: number,
  ): Promise<PeriodoR2Relacion[]> {
    const rows = await sql<(SqlRow & { integridadValida: boolean })[]>`
      SELECT
        f.id AS "facturaDocumentoId",
        f.fecha_emision::text AS "fechaEmision",
        c.empresa_codigo AS "empresaCodigo",
        c.cliente_destino_id AS "clienteDestinoId",
        c.expediente_v1_id AS "expedienteId",
        (
          f.tipo_documental = 'FACTURA'
          AND f.estado <> 'anulado'
          AND g.id IS NOT NULL
          AND g.estado <> 'anulado'
          AND g.origen_obligacion = 'FACTURA'
          AND p.id IS NOT NULL
          AND p.estado = 'activo'
          AND p.es_principal_activo = true
          AND c.id IS NOT NULL
          AND c.estado = 'activo'
          AND pd.id IS NOT NULL
          AND pd.estado <> 'anulado'
          AND pd.tipo_documental = p.tipo_principal
          AND pd.cliente_abreviatura = c.empresa_codigo
          AND f.cliente_abreviatura = c.empresa_codigo
        ) IS TRUE AS "integridadValida"
      FROM documentos.documentos f
      LEFT JOIN documentos.grupos_factura g
        ON g.factura_documento_id = f.id
      LEFT JOIN documentos.documentos_operativos_principales p
        ON p.id = g.documento_operativo_principal_id
      LEFT JOIN documentos.contenedores_operativos c
        ON c.id = p.contenedor_operativo_id
      LEFT JOIN documentos.documentos pd
        ON pd.id = p.documento_id
      WHERE f.id = ${documentoId}::bigint
    `;

    for (const row of rows) {
      if (row.integridadValida !== true) {
        throw new BadRequestException('PERIODO_R2_RELACION_INCOMPLETA');
      }
    }

    return rows.map(normalizarRelacion);
  }

  private async obtenerVersionGuia(
    documentoId: number,
  ): Promise<PeriodoR2Relacion[]> {
    const rows = await sql<(SqlRow & { integridadValida: boolean })[]>`
      SELECT
        g.factura_documento_id AS "facturaDocumentoId",
        f.fecha_emision::text AS "fechaEmision",
        c.empresa_codigo AS "empresaCodigo",
        c.cliente_destino_id AS "clienteDestinoId",
        c.expediente_v1_id AS "expedienteId",
        (
          guia.id IS NOT NULL
          AND guia.tipo_documental = 'GUIA_REMISION'
          AND guia.estado <> 'anulado'
          AND g.id IS NOT NULL
          AND g.estado <> 'anulado'
          AND g.origen_obligacion = 'FACTURA'
          AND p.id IS NOT NULL
          AND p.estado = 'activo'
          AND p.es_principal_activo = true
          AND c.id IS NOT NULL
          AND c.estado = 'activo'
          AND pd.id IS NOT NULL
          AND pd.estado <> 'anulado'
          AND pd.tipo_documental = p.tipo_principal
          AND pd.cliente_abreviatura = c.empresa_codigo
          AND guia.cliente_abreviatura = c.empresa_codigo
          AND f.id IS NOT NULL
          AND f.estado <> 'anulado'
          AND f.tipo_documental = 'FACTURA'
          AND f.cliente_abreviatura = c.empresa_codigo
        ) IS TRUE AS "integridadValida"
      FROM documentos.grupo_factura_documentos v
      LEFT JOIN documentos.documentos guia
        ON guia.id = v.documento_id
      LEFT JOIN documentos.grupos_factura g
        ON g.id = v.grupo_factura_id
      LEFT JOIN documentos.documentos_operativos_principales p
        ON p.id = g.documento_operativo_principal_id
      LEFT JOIN documentos.contenedores_operativos c
        ON c.id = p.contenedor_operativo_id
      LEFT JOIN documentos.documentos pd
        ON pd.id = p.documento_id
      LEFT JOIN documentos.documentos f
        ON f.id = g.factura_documento_id
      WHERE v.documento_id = ${documentoId}::bigint
        AND v.estado = 'activo'
    `;

    for (const row of rows) {
      if (row.integridadValida !== true) {
        throw new BadRequestException('PERIODO_R2_RELACION_INCOMPLETA');
      }
    }

    return rows.map(normalizarRelacion);
  }
}
