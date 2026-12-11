import { exigirAdmisionEconomica, requiereAdmisionEconomica } from './finanzas/admision-economica';
import { Injectable } from '@nestjs/common';
import { sql } from '@documental/database';
import type { SqlExecutor } from './sql-executor';
import type { PagoGrupoReadRow } from './finanzas/grupo-financiero.dto';

import type {
  ActualizarGrupoFacturaDocumentoInput,
  CrearGrupoFacturaDocumentoInput,
  GrupoFacturaDocumentoRow,
} from './documental-v2.types';

export type RelacionGuiaNiProyectada = {
  grupoFacturaId: number; guiaDocumentoId: number; guiaGrupoFacturaDocumentoId: number;
  relacionGuiaNiId: number | null; estado: 'NO_ACREDITADA' | 'EXPLICITA' | 'INCONSISTENTE';
  documento: Record<string, any> | null;
};

@Injectable()
export class GrupoFacturaDocumentoRepository {
  /** One batch for explicit Guide–NI edges; never infer pairing from co-membership. */
  async listarRelacionesGuiaNi(input: {
    grupoIds: number[]; expedienteId: number; empresa: string; clienteDestinoId: number;
  }, executor: SqlExecutor = sql): Promise<RelacionGuiaNiProyectada[]> {
    if (!input.grupoIds.length) return [];
    const rows = await executor`
      SELECT g.id AS "grupoFacturaId", guia.id AS "guiaDocumentoId", m.id AS "guiaGrupoFacturaDocumentoId",
        CASE WHEN r.nm_principal_id=p.id AND ni.tipo_documental='NOTA_INGRESO'
          AND ni.estado='confirmado' AND ni.cliente_abreviatura=co.empresa_codigo
          AND bbti_nm.nm_documento_en_principal(ni.id,p.id) THEN r.id ELSE NULL END AS "relacionGuiaNiId",
        CASE WHEN r.id IS NULL THEN 'NO_ACREDITADA'
          WHEN r.nm_principal_id=p.id AND ni.tipo_documental='NOTA_INGRESO'
            AND ni.estado='confirmado' AND ni.cliente_abreviatura=co.empresa_codigo
            AND bbti_nm.nm_documento_en_principal(ni.id,p.id) THEN 'EXPLICITA'
          ELSE 'INCONSISTENTE' END AS estado,
        CASE WHEN r.nm_principal_id=p.id AND ni.tipo_documental='NOTA_INGRESO'
          AND ni.estado='confirmado' AND ni.cliente_abreviatura=co.empresa_codigo
          AND bbti_nm.nm_documento_en_principal(ni.id,p.id) THEN jsonb_build_object(
            'documentoId',ni.id,'tipoDocumental',ni.tipo_documental,'estado',ni.estado,
            'serie',ni.serie,'numero',ni.numero,'fechaEmision',ni.fecha_emision,
            'rucEmisor',ni.ruc_emisor,'razonSocialEmisor',ni.razon_social_emisor,
            'metadata',ni.metadata,'archivoId',f.id,'nombreArchivo',f.nombre_archivo,
            'version',f.version) ELSE NULL END AS documento
      FROM documentos.grupos_factura g
      JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
        AND p.estado<>'anulado' AND p.es_principal_activo AND p.tipo_principal IN ('OC','OS')
      JOIN documentos.contenedores_operativos co ON co.id=p.contenedor_operativo_id AND co.estado<>'anulado'
      JOIN documentos.expedientes e ON e.id=co.expediente_v1_id AND e.empresa_codigo=co.empresa_codigo
        AND e.cliente_destino_id=co.cliente_destino_id
      JOIN documentos.grupo_factura_documentos m ON m.grupo_factura_id=g.id AND m.estado='activo' AND m.tipo_relacion='adjunto_guia'
      JOIN documentos.documentos guia ON guia.id=m.documento_id AND guia.tipo_documental='GUIA_REMISION'
        AND guia.estado='confirmado' AND guia.cliente_abreviatura=co.empresa_codigo
      LEFT JOIN documentos.documento_relaciones r ON r.documento_origen_id=guia.id
        AND r.tipo_relacion='guia_ni_oc_os' AND r.nm_activa
      LEFT JOIN documentos.documentos ni ON ni.id=r.documento_destino_id
      LEFT JOIN LATERAL(SELECT f.id,f.nombre_archivo,f.version FROM documentos.documentos_archivos f
        WHERE f.documento_id=ni.id AND f.es_version_actual ORDER BY f.version DESC,f.id DESC LIMIT 1) f ON true
      WHERE g.id=ANY(${input.grupoIds}::bigint[]) AND g.estado<>'anulado'
        AND bbti_nm.nm_fase_efectiva(g.origen_obligacion,g.nm_fase,g.factura_documento_id) IN ('CON_FACTURA','SIN_FACTURA')
        AND e.id=${input.expedienteId}::integer AND co.empresa_codigo=${input.empresa}
        AND co.cliente_destino_id=${input.clienteDestinoId}::integer
      ORDER BY g.id,guia.id,r.id
    `;
    return rows as unknown as RelacionGuiaNiProyectada[];
  }

  /** Shared guides must already be confirmed in this exact canonical principal. */
  async guiaCompartible(documentoId: number, principalId: number, executor: SqlExecutor = sql): Promise<boolean> {
    const [row] = await executor`
      SELECT EXISTS(SELECT 1 FROM documentos.documentos d
        WHERE d.id=${documentoId}::integer AND d.tipo_documental='GUIA_REMISION'
          AND d.estado='confirmado' AND bbti_nm.nm_documento_en_principal(d.id,${principalId}::bigint)
          AND NOT EXISTS(SELECT 1 FROM documentos.grupo_factura_documentos m
            JOIN documentos.grupos_factura g ON g.id=m.grupo_factura_id
            WHERE m.documento_id=d.id AND m.estado='activo' AND g.estado<>'anulado'
              AND (m.tipo_relacion<>'adjunto_guia' OR g.origen_obligacion<>'FACTURA'
                OR g.documento_operativo_principal_id<>${principalId}::bigint))) AS permitido
    `;
    return row?.permitido === true;
  }

  async listarSustentosFinancieros(grupoFacturaId: number, executor: SqlExecutor): Promise<PagoGrupoReadRow[]> {
    const rows = await executor`
      SELECT v.id AS "vinculoId", d.id AS "documentoId", a.id AS "archivoId", ocr."ocrResultadoId",
        v.estado AS "estadoVinculo", d.estado AS "estadoDocumento", d.metadata,
        d.monto_total::text AS monto, d.moneda, d.numero, d.fecha_emision::text AS fecha,
        v.motivo_anulacion AS motivo, v.anulado_en::text AS "fechaAnulacion"
      FROM documentos.grupo_factura_documentos v
      JOIN documentos.documentos d ON d.id=v.documento_id
      LEFT JOIN LATERAL (
        SELECT id FROM documentos.documentos_archivos WHERE documento_id=d.id AND es_version_actual=true
        ORDER BY id DESC LIMIT 1
      ) a ON true
      LEFT JOIN LATERAL (
        SELECT CASE WHEN count(*)=1 THEN min(id) ELSE NULL END AS "ocrResultadoId"
        FROM documentos.ocr_resultados WHERE documento_id=d.id AND archivo_id=a.id
      ) ocr ON true
      WHERE v.grupo_factura_id=${grupoFacturaId}::bigint AND v.tipo_relacion='adjunto_transferencia'
      ORDER BY v.id DESC
    `;
    return rows as unknown as PagoGrupoReadRow[];
  }

  async listarDecisionesObservadas(grupoFacturaId: number, empresa: string, executor: SqlExecutor): Promise<PagoGrupoReadRow[]> {
    const rows = await executor`
      SELECT NULL::bigint AS "vinculoId", d.id AS "documentoId", a.id AS "archivoId", o.id AS "ocrResultadoId",
        NULL::text AS "estadoVinculo", d.estado AS "estadoDocumento",
        CASE WHEN o.estado IN ('pendiente_validacion','editado') AND d.estado='observado'
          THEN COALESCE(d.metadata,'{}'::jsonb) || jsonb_build_object('ocr',o.metadata)
          ELSE d.metadata END AS metadata,
        d.monto_total::text AS monto, d.moneda, d.numero, d.fecha_emision::text AS fecha,
        o.metadata->'validacionPendientePago' AS decision, a.metadata->>'grupoFacturaId' AS "grupoArchivo"
      FROM documentos.ocr_resultados o
      JOIN documentos.documentos_archivos a ON a.id=o.archivo_id
      JOIN documentos.documentos d ON d.id=o.documento_id AND a.documento_id=d.id
      WHERE (o.estado='confirmado' OR (
          o.estado IN ('pendiente_validacion','editado') AND d.estado='observado'
          AND EXISTS (
            SELECT 1 FROM documentos.grupos_factura g
            WHERE g.id=${grupoFacturaId}::bigint AND g.origen_obligacion='ORDEN_PAGO' AND g.estado<>'anulado'
              AND g.id::text=(o.metadata #>> '{validacionPendientePago,identidad,grupoFacturaId}')
          )
        )) AND d.tipo_documental='TRANSFERENCIA'
        AND d.cliente_abreviatura=${empresa}
        AND o.metadata #>> '{validacionPendientePago,estado}'='CONSUMIDO'
        AND o.metadata #>> '{validacionPendientePago,accion}'='OBSERVAR'
        AND (a.metadata->>'grupoFacturaId'=${String(grupoFacturaId)}
          OR COALESCE(o.metadata #>> '{validacionPendientePago,identidad,grupoFacturaId}',
            o.metadata #>> '{validacionPendientePago,grupoFacturaId}')=${String(grupoFacturaId)})
      ORDER BY o.id DESC
    `;
    return rows as unknown as PagoGrupoReadRow[];
  }

  async crear(input: CrearGrupoFacturaDocumentoInput, executor: SqlExecutor = sql): Promise<GrupoFacturaDocumentoRow> {
    const recepcion = ['adjunto_guia','adjunto_nota_ingreso'].includes(input.tipoRelacion);
    if ((recepcion||requiereAdmisionEconomica(null,input.tipoRelacion)) && executor === sql) {
      return sql.begin(tx => this.crear(input, tx));
    }
    await exigirAdmisionEconomica(executor,{grupoFacturaId:input.grupoFacturaId,tipoRelacion:input.tipoRelacion});
    if (recepcion) {
      // Phase and relationship share the caller's transaction and deferred validators.
      await executor`UPDATE documentos.grupos_factura SET nm_fase='SIN_FACTURA',
        nm_evidencia=nm_evidencia || jsonb_build_array(jsonb_build_object(
          'evento','RECEPCION_VINCULADA','documentoId',${input.documentoId}::integer,
          'actorEfectivoId',${input.creadoPor ?? null}::bigint,'fecha',clock_timestamp()))
        WHERE id=${input.grupoFacturaId}::bigint AND nm_apertura_clave IS NOT NULL
          AND nm_fase='RESERVADA' AND origen_obligacion='FACTURA' AND estado<>'anulado'`;
    }
    const rows = await executor`
      INSERT INTO documentos.grupo_factura_documentos (
        grupo_factura_id,
        documento_id,
        tipo_relacion,
        estado,
        metadata,
        creado_por
      )
      VALUES (
        ${input.grupoFacturaId}::bigint,
        ${input.documentoId}::bigint,
        ${input.tipoRelacion}::text,
        ${input.estado ?? 'activo'}::text,
        ${JSON.stringify(input.metadata ?? {})}::jsonb,
        ${input.creadoPor ?? null}::bigint
      )
      RETURNING
        id,
        grupo_factura_id AS "grupoFacturaId",
        documento_id AS "documentoId",
        tipo_relacion AS "tipoRelacion",
        estado,
        metadata,
        creado_por AS "creadoPor",
        creado_en AS "creadoEn",
        actualizado_por AS "actualizadoPor",
        actualizado_en AS "actualizadoEn",
        anulado_por AS "anuladoPor",
        anulado_en AS "anuladoEn",
        NULL::text AS serie,
        NULL::text AS numero,
        motivo_anulacion AS "motivoAnulacion"
    `;

    return rows[0] as unknown as GrupoFacturaDocumentoRow;
  }

  async buscarPorId(id: number, executor: SqlExecutor = sql): Promise<GrupoFacturaDocumentoRow | null> {
    const rows = await executor`
      SELECT
        id,
        grupo_factura_id AS "grupoFacturaId",
        documento_id AS "documentoId",
        tipo_relacion AS "tipoRelacion",
        estado,
        metadata,
        creado_por AS "creadoPor",
        creado_en AS "creadoEn",
        actualizado_por AS "actualizadoPor",
        actualizado_en AS "actualizadoEn",
        anulado_por AS "anuladoPor",
        anulado_en AS "anuladoEn",
        NULL::text AS serie,
        NULL::text AS numero,
        motivo_anulacion AS "motivoAnulacion"
      FROM documentos.grupo_factura_documentos
      WHERE id = ${id}::bigint
      LIMIT 1
    `;

    return (rows[0] as unknown as GrupoFacturaDocumentoRow | undefined) ?? null;
  }

  async buscarActivoPorDocumentoId(documentoId: number, executor: SqlExecutor = sql): Promise<GrupoFacturaDocumentoRow | null> {
    const rows = await executor`
      SELECT
        id,
        grupo_factura_id AS "grupoFacturaId",
        documento_id AS "documentoId",
        tipo_relacion AS "tipoRelacion",
        estado,
        metadata,
        creado_por AS "creadoPor",
        creado_en AS "creadoEn",
        actualizado_por AS "actualizadoPor",
        actualizado_en AS "actualizadoEn",
        anulado_por AS "anuladoPor",
        anulado_en AS "anuladoEn",
        NULL::text AS serie,
        NULL::text AS numero,
        motivo_anulacion AS "motivoAnulacion"
      FROM documentos.grupo_factura_documentos
      WHERE documento_id = ${documentoId}::bigint
        AND estado = 'activo'
      LIMIT 1
    `;

    return (rows[0] as unknown as GrupoFacturaDocumentoRow | undefined) ?? null;
  }



  async listarHistoricosPorDocumentoId(documentoId: number, executor: SqlExecutor = sql): Promise<number[]> {
    const rows = await executor`
      SELECT id
      FROM documentos.grupo_factura_documentos
      WHERE documento_id = ${documentoId}::bigint
        AND estado = 'anulado'
      ORDER BY creado_en ASC, id ASC
    `;

    return rows.map((row: any) => Number(row.id));
  }

  async buscarActivoPorGrupoDocumentoRelacion(params: {
    grupoFacturaId: number;
    documentoId: number;
    tipoRelacion: string;
  },
    executor: SqlExecutor = sql,
  ): Promise<GrupoFacturaDocumentoRow | null> {
    const rows = await executor`
      SELECT
        id,
        grupo_factura_id AS "grupoFacturaId",
        documento_id AS "documentoId",
        tipo_relacion AS "tipoRelacion",
        estado,
        metadata,
        creado_por AS "creadoPor",
        creado_en AS "creadoEn",
        actualizado_por AS "actualizadoPor",
        actualizado_en AS "actualizadoEn",
        anulado_por AS "anuladoPor",
        anulado_en AS "anuladoEn",
        NULL::text AS serie,
        NULL::text AS numero,
        motivo_anulacion AS "motivoAnulacion"
      FROM documentos.grupo_factura_documentos
      WHERE grupo_factura_id = ${params.grupoFacturaId}::bigint
        AND documento_id = ${params.documentoId}::bigint
        AND tipo_relacion = ${params.tipoRelacion}::text
        AND estado = 'activo'
      LIMIT 1
    `;

    return (rows[0] as unknown as GrupoFacturaDocumentoRow | undefined) ?? null;
  }

  async sumarMontoTransferenciasActivas(
    grupoFacturaId: number,
    executor: SqlExecutor = sql,
  ): Promise<number> {
    const rows = await executor<Array<{ montoAcumulado: string | number | null }>>`
      SELECT
        COALESCE(
          SUM(
            COALESCE(
              d.monto_total,
              CASE
                WHEN NULLIF(TRIM(d.metadata ->> 'montoTotal'), '') ~ '^[0-9]+([.,][0-9]+)?$'
                  THEN REPLACE(TRIM(d.metadata ->> 'montoTotal'), ',', '.')::numeric
                WHEN NULLIF(TRIM(d.metadata #>> '{ocr,metadata,montoTotal}'), '') ~ '^[0-9]+([.,][0-9]+)?$'
                  THEN REPLACE(TRIM(d.metadata #>> '{ocr,metadata,montoTotal}'), ',', '.')::numeric
                ELSE NULL
              END,
              0
            )
          ),
          0
        )::numeric(14,2) AS "montoAcumulado"
      FROM documentos.grupo_factura_documentos gfd
      JOIN documentos.documentos d
        ON d.id = gfd.documento_id
      WHERE gfd.grupo_factura_id = ${grupoFacturaId}::bigint
        AND gfd.estado = 'activo'
        AND gfd.tipo_relacion = 'adjunto_transferencia'
        AND d.estado NOT IN ('observado', 'anulado')
    `;

    const value = Number(rows[0]?.montoAcumulado ?? 0);
    return Number.isFinite(value) ? value : 0;
  }

  async listarPorGrupoFactura(grupoFacturaId: number, executor: SqlExecutor = sql): Promise<GrupoFacturaDocumentoRow[]> {
    const rows = await executor`
      SELECT
        gfd.id,
        gfd.grupo_factura_id AS "grupoFacturaId",
        gfd.documento_id AS "documentoId",
        gfd.tipo_relacion AS "tipoRelacion",
        gfd.estado,
        d.serie AS serie,
        d.numero AS numero,
        CASE
          WHEN d.id IS NULL THEN gfd.metadata
          ELSE jsonb_set(
            jsonb_set(
              COALESCE(gfd.metadata, '{}'::jsonb),
              '{documentoV1}',
              COALESCE(gfd.metadata -> 'documentoV1', '{}'::jsonb) || jsonb_build_object(
                'banco',
                COALESCE(
                  NULLIF(TRIM(d.metadata ->> 'banco'), ''),
                  NULLIF(TRIM(d.metadata #>> '{ocr,metadata,banco}'), '')
                ),
                'metadata',
                d.metadata
              ),
              true
            ),
            '{compatibilidad,documentoV1}',
            COALESCE(gfd.metadata #> '{compatibilidad,documentoV1}', '{}'::jsonb) || jsonb_build_object(
              'banco',
              COALESCE(
                NULLIF(TRIM(d.metadata ->> 'banco'), ''),
                NULLIF(TRIM(d.metadata #>> '{ocr,metadata,banco}'), '')
              ),
              'metadata',
              d.metadata
            ),
            true
          )
        END AS metadata,
        gfd.creado_por AS "creadoPor",
        gfd.creado_en AS "creadoEn",
        gfd.actualizado_por AS "actualizadoPor",
        gfd.actualizado_en AS "actualizadoEn",
        gfd.anulado_por AS "anuladoPor",
        gfd.anulado_en AS "anuladoEn",
        gfd.motivo_anulacion AS "motivoAnulacion"
      FROM documentos.grupo_factura_documentos gfd
      LEFT JOIN documentos.documentos d
        ON d.id = gfd.documento_id
      WHERE gfd.grupo_factura_id = ${grupoFacturaId}::bigint
      ORDER BY gfd.creado_en DESC, gfd.id DESC
    `;

    return rows as unknown as GrupoFacturaDocumentoRow[];
  }

  async actualizar(input: ActualizarGrupoFacturaDocumentoInput, executor: SqlExecutor = sql): Promise<GrupoFacturaDocumentoRow | null> {
    if(executor===sql)return sql.begin(tx=>this.actualizar(input,tx));
    const [actual]=await executor`SELECT grupo_factura_id,tipo_relacion,estado FROM documentos.grupo_factura_documentos WHERE id=${input.id}::bigint FOR UPDATE`;
    if(actual && (input.estado??actual.estado)==='activo')await exigirAdmisionEconomica(executor,{grupoFacturaId:Number(actual.grupo_factura_id),tipoRelacion:input.tipoRelacion??actual.tipo_relacion});
    const rows = await executor`
      UPDATE documentos.grupo_factura_documentos
      SET
        tipo_relacion = COALESCE(${input.tipoRelacion ?? null}::text, tipo_relacion),
        estado = COALESCE(${input.estado ?? null}::text, estado),
        metadata = COALESCE(${input.metadata ? JSON.stringify(input.metadata) : null}::jsonb, metadata),
        actualizado_por = ${input.actualizadoPor ?? null}::bigint,
        actualizado_en = now()
      WHERE id = ${input.id}::bigint
      RETURNING
        id,
        grupo_factura_id AS "grupoFacturaId",
        documento_id AS "documentoId",
        tipo_relacion AS "tipoRelacion",
        estado,
        metadata,
        creado_por AS "creadoPor",
        creado_en AS "creadoEn",
        actualizado_por AS "actualizadoPor",
        actualizado_en AS "actualizadoEn",
        anulado_por AS "anuladoPor",
        anulado_en AS "anuladoEn",
        NULL::text AS serie,
        NULL::text AS numero,
        motivo_anulacion AS "motivoAnulacion"
    `;

    return (rows[0] as unknown as GrupoFacturaDocumentoRow | undefined) ?? null;
  }

  async anular(params: { id: number; usuarioId?: number | null; motivo?: string | null }, executor: SqlExecutor = sql): Promise<GrupoFacturaDocumentoRow | null> {
    const rows = await executor`
      UPDATE documentos.grupo_factura_documentos
      SET
        estado = 'anulado',
        anulado_por = ${params.usuarioId ?? null}::bigint,
        anulado_en = now(),
        motivo_anulacion = ${params.motivo ?? null}::text,
        actualizado_por = ${params.usuarioId ?? null}::bigint,
        actualizado_en = now()
      WHERE id = ${params.id}::bigint
      RETURNING
        id,
        grupo_factura_id AS "grupoFacturaId",
        documento_id AS "documentoId",
        tipo_relacion AS "tipoRelacion",
        estado,
        metadata,
        creado_por AS "creadoPor",
        creado_en AS "creadoEn",
        actualizado_por AS "actualizadoPor",
        actualizado_en AS "actualizadoEn",
        anulado_por AS "anuladoPor",
        anulado_en AS "anuladoEn",
        NULL::text AS serie,
        NULL::text AS numero,
        motivo_anulacion AS "motivoAnulacion"
    `;

    return (rows[0] as unknown as GrupoFacturaDocumentoRow | undefined) ?? null;
  }
}
