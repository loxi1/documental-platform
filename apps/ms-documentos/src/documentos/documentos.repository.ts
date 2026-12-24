import { causalAEligible, causalFunctionalOwner, accreditCausalTransaction } from '../common/performance/documental-performance';
import { performanceEvent, performanceSpan, observeTransaction, performanceScenario } from '../common/performance/documental-performance';
import { exigirAdmisionDocumentoFinanciero } from '../documental-v2/finanzas/admision-economica';
import { exigirIdentidadVersionNm, exigirIdentidadPermanenteOcos } from './nm-identidad-version';
import { ejecutarConfirmacion } from './archivado/archivado-postcommit';
import { VersionCandidateRepository } from './version-candidate.repository';
import { ArchivadoDocumentalService } from './archivado/archivado-documental.service';
import { AlmacenRecuperacionRepository, AlmacenContexto, AlmacenScope } from './almacen-recuperacion.repository';
import { buildClaveDocumental } from './identidad-documental';
import { ExpedientesRepository } from '../expedientes/expedientes.repository';
import { ConflictException, Injectable, Optional } from '@nestjs/common';
import { sql } from '@documental/database';
import type { SqlExecutor } from '../documental-v2/sql-executor';
import { AuditoriaOperativaV2Repository } from '../documental-v2/auditoria-operativa-v2.repository';

export type CorreccionComercialScope = {
  actorId: number; workspaceId: number; empresa: string; clienteDestinoId: number;
  requestId?: string | null;
};

export type DocumentosFilters = {
  cliente?: string;
  tipo?: string;
  anio?: number;
  mes?: number;
  limit?: number;
  offset?: number;
};

type SaveOcrResultadoParams = {
    archivoId: number;
    documentoId: number | null;
    tipoPropuesto: string | null;
    estado: string;
    confidence: number | null;
    claveDocumental: string | null;
    metadata: unknown;
    forceReprocess?: boolean;
};

@Injectable()
export class DocumentosRepository {
  constructor(@Optional() private readonly archivado?: ArchivadoDocumentalService) {}
  async validarTemporalAntesDeReserva(tx: SqlExecutor, row: any, input: any) {
    const [e] = await tx`SELECT codigo_expediente FROM documentos.expedientes
      WHERE id=${input.expedienteId} AND empresa_codigo=${row.empresa_codigo}
      AND cliente_destino_id=${row.cliente_destino_id}`;
    if (!e) throw new ConflictException('TMP_EXPEDIENTE_SCOPE_CONFLICT');
    const metadata = this.limpiarCamposLegacyOcr({ ...input.metadata,
      tipoDocumental: input.tipoDocumental, codigoExpediente: e.codigo_expediente,
      clienteAbreviatura: row.empresa_codigo });
    this.normalizarIdentidadEmisorConfirmacion(input.tipoDocumental, metadata);
    this.validarMetadataConfirmacion(input.tipoDocumental, metadata);
    await exigirIdentidadPermanenteOcos(tx,row.empresa_codigo,input.tipoDocumental,String(metadata.numero??'').trim());
  }

  // Called only from TmpIntegration.persist, using its existing transaction.
  async materializarTemporalConExecutor(tx: SqlExecutor, row: any, destination: string, input: any, actor: any) {
    // A free TEMP learns its definitive context here, before file/custody planning in this same transaction.
    // This is controlled completion for a new upload, never a repair/reassignment of an existing operation.
    const contexto=await tx`UPDATE documentos.carga_operaciones SET expediente_id=COALESCE(expediente_id,${input.expedienteId}::bigint)
      WHERE id=${row.id} AND operacion_tipo='tmp' AND empresa_codigo=${row.empresa_codigo}
        AND cliente_destino_id=${row.cliente_destino_id} AND workspace_id=${row.workspace_id}
        AND hash_sha256=${row.hash_sha256} AND tamano_bytes=${row.tamano_bytes}::bigint
        AND documento_id IS NULL AND archivo_id IS NULL AND promovida_en IS NULL
        AND (expediente_id IS NULL OR expediente_id=${input.expedienteId}::bigint) RETURNING id`;
    if(contexto.length!==1)throw new ConflictException('NM_CARGA_CONTEXTO_FINAL_NO_ACREDITADO');
    const facturaPreparada=row.metadata?.recepcionNm??row.metadata?.facturaNm;
    const candidate = row.metadata?.ocrCandidate;
    const real = candidate?.status === 'DONE' && candidate?.resultado?.ok === true;
    const metadata = { ...input.metadata, tipoDocumental: input.tipoDocumental,
      clienteAbreviatura: row.empresa_codigo,
      origenValidacion: real ? 'OCR_TEMP_VALIDADO' : 'MANUAL_SIN_OCR',
      validadoPor: actor.actorId, tempId: Number(row.id),
      ...(facturaPreparada?{actorCargaOriginalId:Number(row.actor_id),workspaceCargaOriginalId:Number(row.workspace_id),
        actorValidadorId:actor.actorId,workspaceValidadorId:actor.workspaceId}:{}),
      ...(this.archivado?.habilitado()?{archivadoNuevo:true}: {}),
      ...(row.metadata?.archivadoReserva?{archivadoReserva:row.metadata.archivadoReserva}:{}) };
    const fecha = String(metadata.fechaEmision);
    const [documento] = await tx`INSERT INTO documentos.documentos
      (cliente_abreviatura,anio,mes,periodo_anio,periodo_mes,tipo_documental,estado,metadata,nm_contrato,nm_reclamacion_id)
      VALUES (${row.empresa_codigo},${Number(fecha.slice(0,4))},${Number(fecha.slice(5,7))},
        ${Number(fecha.slice(0,4))},${Number(fecha.slice(5,7))},${input.tipoDocumental},'pendiente_validacion',
        ${JSON.stringify(metadata)}::jsonb,${Boolean(['OC','OS'].includes(input.tipoDocumental)&&row.metadata?.archivadoReserva?.nmContrato===true&&row.metadata?.archivadoReserva?.nmClase==='MAESTRO_OC_OS')},${facturaPreparada?.reclamacionId??null}::uuid) RETURNING *`;
    const [archivo] = await tx`INSERT INTO documentos.documentos_archivos
      (documento_id,carga_operacion_id,nombre_archivo,ruta_archivo,hash_sha256,tipo_version,version,
       es_version_actual,estado,area_origen,origen_archivo,metadata,storage_provider,storage_bucket,storage_key,
       workspace_id,empresa_codigo,cliente_destino_id,expediente_id,creado_por)
      VALUES (${documento.id},${row.id},${row.nombre_archivo_original},${destination},${row.hash_sha256},
        'original',1,true,'subido','COMPRAS','TEMP_DOCUMENTAL',${JSON.stringify({ ...metadata,
          documentoBaseId: input.documentoBaseId ?? null, tipoRelacion: input.tipoRelacion,
          contentType: row.content_type, tamanoBytes: Number(row.tamano_bytes) })}::jsonb,
        ${row.storage_provider},${row.storage_bucket},${destination},${row.workspace_id},${row.empresa_codigo},
        ${row.cliente_destino_id},${input.expedienteId},${facturaPreparada?Number(row.actor_id):actor.actorId}) RETURNING *`;
    if(facturaPreparada?.reclamacionId){
      // Commercial claim owns the exact candidate BEFORE its state/identity becomes confirmed.
      const bound=await tx`UPDATE documentos.carga_operaciones SET documento_id=${documento.id},archivo_id=${archivo.id},
        expediente_id=COALESCE(expediente_id,${input.expedienteId}::bigint)
        WHERE id=${row.id} AND (expediente_id IS NULL OR expediente_id=${input.expedienteId}::bigint) RETURNING id`;
      if(bound.length!==1)throw new ConflictException('NM_CARGA_EXPEDIENTE_DIFERENTE');
      const [claim]=await tx`SELECT id,fingerprint FROM bbti_nm.nm_reclamaciones_documentales
        WHERE id=${facturaPreparada.reclamacionId}::uuid AND carga_operacion_id=${row.id}::bigint FOR UPDATE`;
      if(!claim)throw new ConflictException('NM_CANDIDATO_PROPIO_NO_ACREDITADO');
      await tx`SELECT bbti_nm.nm_r4_fijar_identidad(${claim.id}::uuid,${claim.fingerprint},${JSON.stringify(input.metadata)}::jsonb,
        ${documento.id}::integer,${archivo.id}::integer,${actor.actorId}::integer,${actor.workspaceId}::integer,${actor.requestId})`;
    }
    let ocr: any = { documento_id: documento.id, archivo_id: archivo.id,
      tipo_propuesto: input.tipoDocumental, estado: 'editado',
      metadata: { metadata, origenValidacion: 'manual_sin_ocr' } };
    let ocrId: number | null = null;
    if (real) {
      let identidadOcr: string | null = null;
      if (facturaPreparada?.reclamacionId) {
        const [identidad] = await tx`SELECT identidad
          FROM bbti_nm.nm_reclamaciones_documentales
          WHERE id=${facturaPreparada.reclamacionId}::uuid
            AND carga_operacion_id=${row.id}::bigint
            AND documento_id=${documento.id}
            AND estado IN ('ACTIVA','CONSUMIDA')`;
        if (!identidad?.identidad)
          throw new ConflictException('NM_OCR_IDENTIDAD_NO_ACREDITADA');
        identidadOcr = identidad.identidad;
      }
      const [saved] = await tx`INSERT INTO documentos.ocr_resultados
        (documento_id,archivo_id,tipo_propuesto,estado,confidence,clave_documental,metadata)
        VALUES (${documento.id},${archivo.id},${input.tipoDocumental},'editado',
          ${candidate.resultado.confidence ?? null},${identidadOcr},${JSON.stringify({
            temporalOriginal: candidate.resultado, metadata, origenValidacion: 'ocr_temp_validado' })}::jsonb) RETURNING *`;
      ocr = saved; ocrId = Number(saved.id);
    }
    const confirmed = await this.confirmarDocumentoContextoConExecutor(tx, ocrId,
      { ...input, metadata }, actor.actorId, ocr, archivo, documento, false);
    return { confirmed, archivoId: Number(archivo.id), documentoId: Number(confirmed.documento.id), ocrId };
  }
  async findAll(filters: DocumentosFilters) {
    const limit = filters.limit ?? 20;
    const offset = filters.offset ?? 0;

    const data = await sql`
      SELECT
        d.id,
        d.tipo_documental,
        d.cliente_abreviatura,
        d.anio,
        d.mes,
        d.ruc_emisor,
        d.razon_social_emisor,
        d.serie,
        d.numero,
        d.clave_documental,
        d.estado,
        d.creado_en
      FROM documentos.documentos d
      WHERE
        (${filters.cliente ?? null}::text IS NULL OR d.cliente_abreviatura = ${filters.cliente ?? null})
        AND (${filters.tipo ?? null}::text IS NULL OR d.tipo_documental = ${filters.tipo ?? null})
        AND (${filters.anio ?? null}::int IS NULL OR d.anio = ${filters.anio ?? null})
        AND (${filters.mes ?? null}::int IS NULL OR d.mes = ${filters.mes ?? null})
      ORDER BY d.id DESC
      LIMIT ${limit}
      OFFSET ${offset}
    `;

    const [countRow] = await sql`
      SELECT COUNT(*)::int AS total
      FROM documentos.documentos d
      WHERE
        (${filters.cliente ?? null}::text IS NULL OR d.cliente_abreviatura = ${filters.cliente ?? null})
        AND (${filters.tipo ?? null}::text IS NULL OR d.tipo_documental = ${filters.tipo ?? null})
        AND (${filters.anio ?? null}::int IS NULL OR d.anio = ${filters.anio ?? null})
        AND (${filters.mes ?? null}::int IS NULL OR d.mes = ${filters.mes ?? null})
    `;

    return {
      total: countRow.total,
      limit,
      offset,
      data,
    };
  }

  async findById(id: number) {
    const rows = await sql`
      SELECT
        d.*,
        COALESCE(
          json_agg(
            json_build_object(
              'id', da.id,
              'nombre_archivo', da.nombre_archivo,
              'ruta_archivo', da.ruta_archivo,
              'storage_provider', da.storage_provider,
              'storage_key', da.storage_key,
              'area_origen', da.area_origen,
              'origen_archivo', da.origen_archivo
            )
          ) FILTER (WHERE da.id IS NOT NULL),
          '[]'
        ) AS archivos
      FROM documentos.documentos d
      LEFT JOIN documentos.documentos_archivos da
        ON da.documento_id = d.id
      WHERE d.id = ${id}
      GROUP BY d.id
      LIMIT 1
    `;

    return rows[0] ?? null;
  }


  async findArchivosByDocumentoId(documentoId: number) {
    return sql`
      SELECT
        da.id,
        da.documento_id,
        da.nombre_archivo,
        da.tipo_version,
        da.version,
        da.es_version_actual,
        da.estado,
        da.creado_en,
        da.area_origen,
        da.origen_archivo,
        da.observacion,
        da.storage_provider,
        da.storage_bucket,
        da.storage_key,
        da.hash_sha256,
        da.metadata->'versionado' AS versionado,
        ocr.id AS ocr_resultado_id,
        ocr.estado AS ocr_estado,
        ocr.validado_en AS ocr_validado_en,
        ocr.metadata->'versionado' AS ocr_versionado
      FROM documentos.documentos_archivos da
      LEFT JOIN LATERAL (
        SELECT
          o.id,
          o.estado,
          o.validado_en,
          o.metadata
        FROM documentos.ocr_resultados o
        WHERE o.archivo_id = da.id
        ORDER BY o.id DESC
        LIMIT 1
      ) ocr ON true
      WHERE da.documento_id = ${documentoId}::int
        AND da.estado <> 'duplicado_absorbido'
      ORDER BY COALESCE(da.version, 0) DESC, da.creado_en DESC, da.id DESC
    `;
  }

  async getTipos() {
    return sql`
      SELECT tipo_documental, COUNT(*)::int AS total
      FROM documentos.documentos
      GROUP BY tipo_documental
      ORDER BY tipo_documental
    `;
  }

    async getClientesDestino() {
    return sql`
      SELECT
        id,
        nombre_oficial,
        abreviatura,
        ruc,
        estado
      FROM core.clientes_destino
      ORDER BY abreviatura
    `;
  }

  async getProveedores(search?: string, limit = 20, offset = 0) {
    const searchValue = String(search ?? '').trim();
    const term = searchValue ? `%${searchValue}%` : null;

    const data = await sql`
      SELECT
        id,
        ruc,
        razon_social,
        direccion,
        tipo_persona
      FROM core.proveedores
      WHERE
        (${term}::text IS NULL
          OR razon_social ILIKE ${term}
          OR ruc ILIKE ${term})
      ORDER BY razon_social
      LIMIT ${limit}
      OFFSET ${offset}
    `;

    const resultado = [...data];

    if (
      resultado.length === 0 &&
      /^\d{11}$/.test(searchValue)
    ) {
      const proveedorExterno = await this.fetchProveedorRucExterno(searchValue);

      if (proveedorExterno?.razon_social) {
        resultado.push({
          id: null,
          ruc: proveedorExterno.ruc,
          razon_social: proveedorExterno.razon_social,
          direccion: proveedorExterno.direccion,
          tipo_persona: proveedorExterno.tipo_persona,
        });
      }
    }

    const [countRow] = await sql`
      SELECT COUNT(*)::int AS total
      FROM core.proveedores
      WHERE
        (${term}::text IS NULL
          OR razon_social ILIKE ${term}
          OR ruc ILIKE ${term})
    `;

    return {
      total:
        resultado.length === 1 && /^\d{11}$/.test(searchValue)
          ? 1
          : countRow.total,
      limit,
      offset,
      data: resultado,
    };
  }

  async findProveedoresMantenimiento(filters: {
    q?: string;
    limit?: number;
    offset?: number;
    page?: number;
    pageSize?: number;
  }) {
    const pageRaw = Number(filters.page ?? 1);
    const pageSizeRaw = Number(filters.pageSize ?? filters.limit ?? 50);
    const offsetRaw =
      filters.offset !== undefined ? Number(filters.offset) : undefined;

    const requestedPage =
      Number.isFinite(pageRaw) && pageRaw >= 1
        ? Math.floor(pageRaw)
        : 1;

    const requestedPageSize =
      Number.isFinite(pageSizeRaw) && pageSizeRaw >= 1
        ? Math.min(Math.floor(pageSizeRaw), 200)
        : 50;

    const limit = requestedPageSize;
    const offset =
      offsetRaw !== undefined && Number.isFinite(offsetRaw) && offsetRaw >= 0
        ? Math.floor(offsetRaw)
        : (requestedPage - 1) * requestedPageSize;
    const page = Math.floor(offset / limit) + 1;
    const q = String(filters.q ?? '').trim() || null;
    const like = q ? `%${q}%` : null;

    const data = await sql`
      SELECT
        id,
        ruc,
        razon_social AS "razonSocial",
        direccion,
        tipo_persona AS "tipoPersona",
        creado_en AS "creadoEn",
        actualizado_en AS "actualizadoEn"
      FROM core.proveedores
      WHERE (
        ${like}::text IS NULL
        OR ruc ILIKE ${like}
        OR razon_social ILIKE ${like}
        OR direccion ILIKE ${like}
      )
      ORDER BY actualizado_en DESC NULLS LAST, razon_social, id DESC
      LIMIT ${limit}
      OFFSET ${offset}
    `;

    const [countRow] = await sql`
      SELECT COUNT(*)::int AS total
      FROM core.proveedores
      WHERE (
        ${like}::text IS NULL
        OR ruc ILIKE ${like}
        OR razon_social ILIKE ${like}
        OR direccion ILIKE ${like}
      )
    `;

    const total = Number(countRow?.total ?? 0);
    const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;

    return {
      items: data,
      total,
      limit,
      offset,
      page,
      pageSize: limit,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
      filters: { q },
    };
  }

  async findProveedorMantenimientoById(id: number) {
    const rows = await sql`
      SELECT
        id,
        ruc,
        razon_social AS "razonSocial",
        direccion,
        tipo_persona AS "tipoPersona",
        creado_en AS "creadoEn",
        actualizado_en AS "actualizadoEn"
      FROM core.proveedores
      WHERE id = ${id}
      LIMIT 1
    `;

    return rows[0] ?? null;
  }

  async existsProveedorRuc(ruc: string, excludeId?: number) {
    const rows = await sql`
      SELECT id
      FROM core.proveedores
      WHERE ruc = ${ruc}
        AND (
          ${excludeId ?? null}::bigint IS NULL
          OR id <> ${excludeId ?? null}
        )
      LIMIT 1
    `;

    return rows[0] ?? null;
  }

  async createProveedorMantenimiento(data: {
    ruc: string;
    razonSocial: string;
    direccion: string | null;
    tipoPersona: string;
  }) {
    const rows = await sql`
      INSERT INTO core.proveedores (
        ruc,
        razon_social,
        direccion,
        tipo_persona,
        creado_en,
        actualizado_en
      )
      VALUES (
        ${data.ruc},
        ${data.razonSocial},
        ${data.direccion},
        ${data.tipoPersona},
        now(),
        now()
      )
      RETURNING id
    `;

    return this.findProveedorMantenimientoById(Number(rows[0]?.id));
  }

  async updateProveedorMantenimiento(
    id: number,
    data: {
      ruc: string;
      razonSocial: string;
      direccion: string | null;
      tipoPersona: string;
    },
  ) {
    const rows = await sql`
      UPDATE core.proveedores
      SET
        ruc = ${data.ruc},
        razon_social = ${data.razonSocial},
        direccion = ${data.direccion},
        tipo_persona = ${data.tipoPersona},
        actualizado_en = now()
      WHERE id = ${id}
      RETURNING id
    `;

    if (!rows[0]?.id) {
      return null;
    }

    return this.findProveedorMantenimientoById(Number(rows[0].id));
  }

  private async fetchProveedorRucExterno(ruc: string): Promise<{
    ruc: string;
    razon_social: string;
    direccion: string | null;
    tipo_persona: string;
  } | null> {
    if (!/^\d{11}$/.test(ruc)) {
      return null;
    }

    const token = String(process.env.APISPERU_TOKEN ?? '').trim();
    if (!token) {
      return null;
    }

    const baseUrl = String(
      process.env.APISPERU_RUC_BASE_URL ??
        'https://dniruc.apisperu.com/api/v1/ruc',
    ).replace(/\/+$/, '');

    const timeoutRaw = Number(process.env.APISPERU_TIMEOUT_MS ?? 15000);
    const timeoutMs =
      Number.isFinite(timeoutRaw) && timeoutRaw > 0
        ? timeoutRaw
        : 15000;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const url = new URL(`${baseUrl}/${encodeURIComponent(ruc)}`);
      url.searchParams.set('token', token);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        return null;
      }

      const data: any = await response.json();

      if (!data || data.success === false) {
        return null;
      }

      const razonSocial = this.normalizeProveedorText(
        data.razonSocial ??
          data.razon_social ??
          data.nombre ??
          data.nombre_o_razon_social,
      );

      if (!razonSocial) {
        return null;
      }

      const rucRespuesta = String(
        data.ruc ??
          data.numeroDocumento ??
          data.numero_documento ??
          ruc,
      ).trim();

      if (rucRespuesta !== ruc) {
        return null;
      }

      const direccion = this.normalizeProveedorText(
        data.direccion ??
          data.direccionFiscal ??
          data.direccion_fiscal,
      );

      return {
        ruc,
        razon_social: razonSocial,
        direccion,
        tipo_persona: this.tipoPersonaDesdeRuc(ruc),
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  private normalizeProveedorText(value: any): string | null {
    const text = this.cleanText(value);
    if (!text) {
      return null;
    }

    return text
      .normalize('NFKC')
      .replace(/\\s+/g, ' ')
      .trim()
      .toUpperCase();
  }

  private tipoPersonaDesdeRuc(ruc: string): string {
    if (ruc.startsWith('10')) {
      return 'NATURAL';
    }

    if (ruc.startsWith('20')) {
      return 'JURIDICA';
    }

    return 'OTRO';
  }

  async findArchivoById(archivoId: number) {
    const rows = await sql`
      SELECT
        da.id,
        da.documento_id,
        da.storage_provider,
        da.storage_key,
        da.ruta_archivo,
        da.nombre_archivo,
        da.origen_archivo,
        da.metadata,
        d.tipo_documental AS documento_tipo_documental,
        d.cliente_abreviatura
      FROM documentos.documentos_archivos da
      LEFT JOIN documentos.documentos d
        ON d.id = da.documento_id
      WHERE da.id = ${archivoId}
      LIMIT 1
    `;

    return rows[0] ?? null;
  }

  async updateDocumentoOcrResult(params: {
    documentoId: number;
    tipoDocumental: string;
    estado: string;
    metadata: any;
  }, executor?: SqlExecutor) {
    if(!executor)return sql.begin(tx=>this.updateDocumentoOcrResult(params,tx));
    const db=executor;
    const ocrMetadata = params.metadata;
    const extracted = ocrMetadata?.metadata ?? {};
    const [current]=await db`SELECT d.*,EXISTS(SELECT 1 FROM bbti_nm.nm_reclamaciones_documentales r
      WHERE r.documento_id=d.id AND r.estado='CONSUMIDA') AS nm_consumida
      FROM documentos.documentos d WHERE d.id=${params.documentoId??null}::integer FOR UPDATE OF d`;
    if(current?.estado==='confirmado'&&(current.nm_contrato||current.nm_consumida))
      exigirIdentidadVersionNm(current,{...extracted,tipoDocumental:params.tipoDocumental});

    const rows = await db`
      UPDATE documentos.documentos
      SET
        tipo_documental = ${params.tipoDocumental},
        estado = ${params.estado},
        ruc_emisor = COALESCE(${extracted.ruc ?? extracted.rucProveedor ?? null}, ruc_emisor),
        razon_social_emisor = COALESCE(${extracted.razonSocial ?? extracted.proveedor ?? null}, razon_social_emisor),
        serie = COALESCE(${extracted.serie ?? null}, serie),
        numero = COALESCE(${extracted.numero ?? null}, numero),
        fecha_emision = COALESCE(${extracted.fechaEmision ?? null}::date, fecha_emision),
        monto_total = COALESCE(${extracted.montoTotal ?? null}::numeric, monto_total),
        metadata = COALESCE(metadata, '{}'::jsonb) || ${JSON.stringify({
          ocr: ocrMetadata,
        })}::jsonb
      WHERE id = ${params.documentoId}
      RETURNING *
    `;

    if (params.tipoDocumental === 'FACTURA') {
      await db`
        INSERT INTO documentos.documentos_factura (
          documento_id,
          ruc_emisor,
          serie,
          numero,
          fecha_emision,
          total
        )
        VALUES (
          ${params.documentoId},
          ${extracted.ruc ?? null},
          ${extracted.serie ?? null},
          ${extracted.numero ?? null},
          ${extracted.fechaEmision ?? null}::date,
          ${extracted.montoTotal ?? null}::numeric
        )
        ON CONFLICT (documento_id)
        DO UPDATE SET
          ruc_emisor = COALESCE(EXCLUDED.ruc_emisor, documentos.documentos_factura.ruc_emisor),
          serie = COALESCE(EXCLUDED.serie, documentos.documentos_factura.serie),
          numero = COALESCE(EXCLUDED.numero, documentos.documentos_factura.numero),
          fecha_emision = COALESCE(EXCLUDED.fecha_emision, documentos.documentos_factura.fecha_emision),
          total = COALESCE(EXCLUDED.total, documentos.documentos_factura.total)
      `;
    }

    return rows[0] ?? null;
  }

  async findOcrReutilizablesByDocumentoArchivo(documentoId: number, archivoId: number) {
    return sql`
      SELECT o.*
      FROM documentos.ocr_resultados o
      WHERE o.documento_id = ${documentoId}
        AND o.archivo_id = ${archivoId}
        AND o.estado IN ('pendiente_validacion', 'confirmado', 'editado')
    `;
  }

  async saveOcrResultado(params: SaveOcrResultadoParams) {
    // R2 only serializes non-forced persistence. Forced reprocessing retains
    // its legacy semantics and does not promise deduplication.
    if (params.forceReprocess === true) {
      return this.saveOcrResultadoConExecutor(sql, params);
    }
    return sql.begin((tx) => this.saveOcrResultadoConExecutor(tx, params));
  }

  async saveOcrResultadoConExecutor(tx: SqlExecutor, params: SaveOcrResultadoParams) {
    if (params.forceReprocess !== true) {
      // Contractual order: archivo -> documento -> OCR. Never held during extraction.
      const archivos = await tx`
        SELECT id, documento_id, estado FROM documentos.documentos_archivos
        WHERE id = ${params.archivoId} FOR UPDATE
      `;
      const archivo = archivos[0];
      if (!archivo || params.documentoId == null ||
          Number(archivo.documento_id) !== Number(params.documentoId)) {
        this.throwDomainError('OCR_ARCHIVO_DOCUMENTO_INVALIDO',
          'El archivo no existe o ya no pertenece al documento esperado',
          { documentoId: params.documentoId, archivoId: params.archivoId });
      }
      if (['duplicado_absorbido', 'anulado'].includes(String(archivo.estado))) {
        this.throwDomainError('OCR_ARCHIVO_NO_ELEGIBLE', 'El archivo no admite persistencia OCR',
          { archivoId: params.archivoId, estado: archivo.estado });
      }
      const documentos = await tx`
        SELECT id, estado FROM documentos.documentos
        WHERE id = ${params.documentoId} FOR UPDATE
      `;
      const documento = documentos[0];
      if (!documento || ['anulado', 'duplicado_versionado'].includes(String(documento.estado))) {
        this.throwDomainError('OCR_DOCUMENTO_NO_ELEGIBLE', 'El documento no admite persistencia OCR',
          { documentoId: params.documentoId, estado: documento?.estado });
      }
      const existentes = await tx`
        SELECT * FROM documentos.ocr_resultados
        WHERE documento_id = ${params.documentoId} AND archivo_id = ${params.archivoId}
          AND estado IN ('pendiente_validacion', 'confirmado', 'editado')
        FOR UPDATE
      `;
      if (existentes.length > 1) {
        this.throwDomainError('OCR_REUTILIZACION_AMBIGUA',
          'Existen múltiples resultados OCR reutilizables para el documento y archivo',
          { documentoId: params.documentoId, archivoId: params.archivoId });
      }
      if (existentes.length === 1) {
        const row = existentes[0];
        if (documento.estado === 'confirmado' && row.estado !== 'confirmado') {
          this.throwDomainError('OCR_CONFIRMACION_INCONSISTENTE',
            'El documento confirmado no tiene un OCR confirmado coherente',
            { documentoId: params.documentoId, archivoId: params.archivoId });
        }
        return { row, yaExistia: true, motivo: 'MISMO_DOCUMENTO_ARCHIVO', expediente: null };
      }
      if (documento.estado === 'confirmado') {
        this.throwDomainError('OCR_DOCUMENTO_YA_CONFIRMADO',
          'No se puede crear un OCR pendiente para un documento confirmado',
          { documentoId: params.documentoId, archivoId: params.archivoId });
      }
    }

    // Segunda barrera: después del OCR también se consideran identidades
    // pendientes. Esto cubre PDFs reexportados cuyo hash cambió antes de que
    // el primer documento haya sido confirmado y promovido canónicamente.
    const documentoExistente = params.claveDocumental && params.documentoId
      ? await tx`
          SELECT candidato.id
          FROM documentos.documentos candidato
          JOIN documentos.documentos actual
            ON actual.id = ${params.documentoId}::bigint
          WHERE candidato.cliente_abreviatura = actual.cliente_abreviatura
            AND candidato.id <> actual.id
            AND COALESCE(candidato.estado, '') NOT IN ('anulado', 'duplicado_versionado')
            AND (
              candidato.clave_documental = ${params.claveDocumental}::text
              OR EXISTS (
                SELECT 1
                FROM documentos.ocr_resultados ocr_existente
                WHERE ocr_existente.documento_id = candidato.id
                  AND ocr_existente.clave_documental = ${params.claveDocumental}::text
                  AND ocr_existente.estado IN (
                    'pendiente_validacion',
                    'confirmado',
                    'editado',
                    'confirmado_como_version'
                  )
              )
            )
          ORDER BY
            CASE WHEN candidato.clave_documental = ${params.claveDocumental}::text THEN 0 ELSE 1 END,
            candidato.id ASC
          LIMIT 1
        `
      : [];

    const metadataSanitizada = this.limpiarCamposLegacyOcr(
      (params.metadata ?? {}) as Record<string, any>,
    );

    const metadataFinal = {
      ...metadataSanitizada,
      duplicado: documentoExistente[0]
        ? {
            existeDocumento: true,
            documentoId: documentoExistente[0].id,
            claveDocumental: params.claveDocumental,
          }
        : null,
    };

    const rows = await tx`
      INSERT INTO documentos.ocr_resultados (
        archivo_id,
        documento_id,
        tipo_propuesto,
        estado,
        confidence,
        clave_documental,
        metadata
      )
      VALUES (
        ${params.archivoId},
        ${params.documentoId},
        ${params.tipoPropuesto},
        ${params.estado},
        ${params.confidence},
        ${params.claveDocumental},
        ${JSON.stringify(metadataFinal)}::jsonb
      )
      RETURNING *
    `;

    let vinculo: any = null;

    try {
      vinculo = await this.vincularOcrAExpedienteExistente({
        ocrResultadoId: rows[0].id,
        documentoId: params.documentoId,
        clienteAbreviatura: metadataSanitizada.clienteAbreviatura,
        codigoExpediente: metadataSanitizada.metadata?.codigoExpediente,
        tipoPropuesto: params.tipoPropuesto,
      });
    } catch (error) {
      console.error(
        '[OCR] Error posterior al guardado vinculando expediente existente',
        {
          ocrResultadoId: rows[0].id,
          documentoId: params.documentoId,
          clienteAbreviatura: metadataSanitizada.clienteAbreviatura,
          codigoExpediente: metadataSanitizada.metadata?.codigoExpediente,
          error,
        },
      );
    }

    return {
      row: vinculo?.ocr ?? rows[0],
      expediente: vinculo?.expediente ?? null,
      yaExistia: false,
      motivo: documentoExistente[0] ? 'MISMA_CLAVE_DOCUMENTAL' : null,
    };
  }

  async findOcrResultados(filters: {
    documentoId?: number;
    archivoId?: number;
    estado?: string;
    cliente?: string;
    limit?: number;
    offset?: number;
    soloNoVinculados?: boolean;
    grupoFacturaId?: number;
  }) {
    const limit = filters.limit ?? 20;
    const offset = filters.offset ?? 0;

    return sql`
      SELECT
        o.id,
        o.archivo_id,
        o.documento_id,
        o.tipo_propuesto,
        o.estado,
        o.confidence,
        o.clave_documental,
        o.creado_en,
        da.nombre_archivo,
        da.storage_provider,
        da.storage_key,
        CASE
          WHEN COALESCE(da.metadata->>'grupoFacturaId', '') ~ '^[1-9][0-9]*$'
            THEN (da.metadata->>'grupoFacturaId')::bigint
          ELSE NULL
        END AS grupo_factura_id,
        NULLIF(o.metadata #>> '{vinculoExpediente,expedienteId}', '')::int AS expediente_id,
        COALESCE(d.cliente_abreviatura, d_archivo.cliente_abreviatura) AS cliente_abreviatura
      FROM documentos.ocr_resultados o
      LEFT JOIN documentos.documentos_archivos da
        ON da.id = o.archivo_id
      LEFT JOIN documentos.documentos d
        ON d.id = o.documento_id
      LEFT JOIN documentos.documentos d_archivo
        ON d_archivo.id = da.documento_id
      WHERE (${filters.documentoId ?? null}::bigint IS NULL OR o.documento_id = ${filters.documentoId ?? null}::bigint)
        AND (${filters.archivoId ?? null}::bigint IS NULL OR o.archivo_id = ${filters.archivoId ?? null}::bigint)
        AND (${filters.estado ?? null}::text IS NULL OR o.estado = ${filters.estado ?? null})
        AND (${filters.cliente ?? null}::text IS NULL OR COALESCE(d.cliente_abreviatura, d_archivo.cliente_abreviatura) = ${filters.cliente ?? null})
        AND (
          ${filters.grupoFacturaId ?? null}::bigint IS NULL
          OR CASE
            WHEN COALESCE(da.metadata->>'grupoFacturaId', '') ~ '^[1-9][0-9]*$'
              THEN (da.metadata->>'grupoFacturaId')::bigint
            ELSE NULL
          END = ${filters.grupoFacturaId ?? null}::bigint
        )
        AND (
          ${filters.soloNoVinculados ?? false}::boolean = false
          OR o.metadata->'vinculoExpediente' IS NULL
        )
      ORDER BY o.id DESC
      LIMIT ${limit}
      OFFSET ${offset}
    `;
  }

  async findOcrResultadoById(id: number) {
    const rows = await sql`
      SELECT
        o.*,
        da.nombre_archivo,
        da.storage_provider,
        da.storage_key,
        da.ruta_archivo,
        CASE
          WHEN COALESCE(da.metadata->>'grupoFacturaId', '') ~ '^[1-9][0-9]*$'
            THEN (da.metadata->>'grupoFacturaId')::bigint
          ELSE NULL
        END AS grupo_factura_id,
        COALESCE(d.cliente_abreviatura, d_archivo.cliente_abreviatura) AS cliente_abreviatura
      FROM documentos.ocr_resultados o
      LEFT JOIN documentos.documentos_archivos da
        ON da.id = o.archivo_id
      LEFT JOIN documentos.documentos d
        ON d.id = o.documento_id
      LEFT JOIN documentos.documentos d_archivo
        ON d_archivo.id = da.documento_id
      WHERE o.id = ${id}
      LIMIT 1
    `;

    return rows[0] ?? null;
  }

  async confirmarOcrResultado(id: number, usuarioId?: number, executor?: SqlExecutor) {
    const db=executor??sql;
    const usuarioIdFinal: number | null = usuarioId ?? null;

    const rows = await db`
      WITH ocr AS (
        UPDATE documentos.ocr_resultados
        SET
          estado = 'confirmado',
          validado_en = now(),
          validado_por = ${usuarioIdFinal},
          metadata = jsonb_set(
            COALESCE(metadata, '{}'::jsonb),
            '{estado}',
            to_jsonb('confirmado'::text),
            true
          )
        WHERE id = ${id}
        RETURNING *
      ),
      datos AS (
        SELECT
          ocr.*,
          ocr.metadata->'metadata' AS meta,
          COALESCE(
            ocr.metadata->>'tipoDocumental',
            ocr.tipo_propuesto
          ) AS tipo_documental_final,
          COALESCE(
            ocr.metadata->>'claveDocumental',
            ocr.clave_documental
          ) AS clave_documental_final
        FROM ocr
      ),
      doc_update AS (
        UPDATE documentos.documentos d
        SET
          tipo_documental = datos.tipo_documental_final,
          estado = 'confirmado',
          ruc_emisor = COALESCE(datos.meta->>'ruc', datos.meta->>'rucProveedor', d.ruc_emisor),
          razon_social_emisor = COALESCE(datos.meta->>'razonSocial', datos.meta->>'proveedor', d.razon_social_emisor),
          serie = COALESCE(datos.meta->>'serie', d.serie),
          numero = COALESCE(datos.meta->>'numero', d.numero),
          fecha_emision = COALESCE(NULLIF(datos.meta->>'fechaEmision', '')::date, d.fecha_emision),
          monto_total = COALESCE(NULLIF(datos.meta->>'montoTotal', '')::numeric, d.monto_total),
          clave_documental = datos.clave_documental_final,
          metadata = COALESCE(d.metadata, '{}'::jsonb) || jsonb_build_object('ocr', datos.metadata)
        FROM datos
        WHERE d.id = datos.documento_id
        RETURNING d.*
      )
      SELECT
        datos.id,
        datos.estado,
        datos.documento_id,
        datos.tipo_documental_final AS tipo_documental,
        datos.clave_documental_final AS clave_documental,
        datos.meta AS metadata
      FROM datos
    `;

    return rows[0] ?? null;
  }


  async guardarValidacionPendientePago(
    id: number,
    draft: Record<string, any>,
  ) {
    const rows = await sql`
      UPDATE documentos.ocr_resultados
      SET metadata = jsonb_set(
        COALESCE(metadata, '{}'::jsonb),
        '{validacionPendientePago}',
        ${JSON.stringify(draft)}::jsonb,
        true
      )
      WHERE id = ${id}::int
        AND COALESCE(metadata #>> '{validacionPendientePago,estado}', '') <> 'CONSUMIDO'
      RETURNING *
    `;
    return rows[0] ?? null;
  }

  async consumirValidacionPendientePagoConExecutor(
    tx: SqlExecutor,
    id: number,
    accion: 'ACEPTAR' | 'OBSERVAR' | 'AUTORIZAR_EXCEPCION',
    motivo: string | null,
    contextoObservacion?: Record<string, any>,
  ) {
    const rows = await tx`
      UPDATE documentos.ocr_resultados
      SET metadata = jsonb_set(
        COALESCE(metadata, '{}'::jsonb),
        '{validacionPendientePago}',
        COALESCE(metadata->'validacionPendientePago', ${JSON.stringify(contextoObservacion ?? {})}::jsonb)
          || jsonb_build_object(
            'estado', 'CONSUMIDO',
            'consumidoEn', now(),
            'accion', ${accion}::text,
            'motivo', ${motivo}::text
          ),
        true
      )
      WHERE id = ${id}::int
        AND (metadata->'validacionPendientePago'->>'estado' = 'PENDIENTE_DECISION'
          OR (${accion === 'OBSERVAR' && contextoObservacion != null}::boolean
            AND metadata->'validacionPendientePago' IS NULL))
      RETURNING *
    `;
    return rows[0] ?? null;
  }

  async confirmarOcrResultadoConExpediente(
    id: number,
    input: {
      expedienteId: number;
      documentoBaseId?: number;
      grupoFacturaId?: number | null;
      origenObligacion?: 'ORDEN_PAGO';
      tipoRelacion?: string;
      esPrincipal?: boolean;
      orden?: number;
      metadata?: Record<string, any>;
      observacion?: string;
    },
    usuarioId?: number,
  ) {
    return sql.begin((tx) =>
      this.confirmarOcrResultadoConExpedienteConExecutor(
        tx,
        id,
        input,
        usuarioId,
      ),
    );
  }

  async confirmarOcrResultadoConExpedienteConExecutor(
    tx: SqlExecutor,
    id: number,
    input: {
      expedienteId: number;
      documentoBaseId?: number;
      grupoFacturaId?: number | null;
      origenObligacion?: 'ORDEN_PAGO';
      tipoRelacion?: string;
      esPrincipal?: boolean;
      orden?: number;
      metadata?: Record<string, any>;
      observacion?: string;
      recuperacionAlmacen?: { contexto: AlmacenContexto; scope: AlmacenScope };
    },
    usuarioId?: number,
  ) {
      // Discovery only: no business decisions use this unlocked snapshot.
      // The V2 caller owns tx through canonicalization and association.
      const identidadRows = await tx`
        SELECT archivo_id, documento_id FROM documentos.ocr_resultados
        WHERE id = ${id}::int
      `;
      const identidad = identidadRows[0];
      if (!identidad) return null;

      const contextoRecovery = input.metadata?.contextoValidacion;
      const esRecoveryCompras = contextoRecovery?.origen === 'COMPRAS_EDITAR_MODAL'
        && contextoRecovery?.confirmadoDesde === 'compras_editar'
        && input.tipoRelacion === 'adjunto_factura' && input.esPrincipal === false
        && Number.isSafeInteger(input.documentoBaseId) && Number(input.documentoBaseId) > 0;
      if (esRecoveryCompras) {
        // Serialize recovery confirmations for the same persisted context before
        // taking any document/OCR lock. Both provisional copies lock the same files
        // in ascending order; the later caller rechecks the committed destination.
        await tx`
          SELECT a.id FROM documentos.documentos_archivos a
          WHERE a.id = ${identidad.archivo_id}::int OR EXISTS (
            SELECT 1 FROM documentos.documentos_archivos base
            WHERE base.id = ${identidad.archivo_id}::int
              AND a.workspace_id = base.workspace_id AND a.empresa_codigo = base.empresa_codigo
              AND a.cliente_destino_id = base.cliente_destino_id AND a.expediente_id = base.expediente_id
              AND a.metadata->>'documentoBaseId' = base.metadata->>'documentoBaseId'
              AND a.metadata->>'tipoRelacion' = 'adjunto_factura'
          ) ORDER BY a.id FOR UPDATE
        `;
      }
      // Same mutex and order as saveOcrResultado: archivo -> documento -> OCR.
      const archivoRows = await tx`
        SELECT * FROM documentos.documentos_archivos
        WHERE id = ${identidad.archivo_id}::int FOR UPDATE
      `;
      const archivo = archivoRows[0];
      if (!archivo || !identidad.documento_id ||
          Number(archivo.documento_id) !== Number(identidad.documento_id)) {
        this.throwDomainError('OCR_CONTEXTO_MODIFICADO',
          'El archivo ya no pertenece al documento esperado', { ocrResultadoId: id });
      }
      const documentoBloqueadoRows = await tx`
        SELECT * FROM documentos.documentos
        WHERE id = ${archivo.documento_id}::int FOR UPDATE
      `;
      const documentoBloqueado = documentoBloqueadoRows[0];
      const ocrRows = await tx`
        SELECT *
        FROM documentos.ocr_resultados
        WHERE id = ${id}::int
        FOR UPDATE
        LIMIT 1
      `;

      const ocr = ocrRows[0];

      if (!ocr || !documentoBloqueado ||
          Number(ocr.archivo_id) !== Number(archivo.id) ||
          Number(ocr.documento_id) !== Number(documentoBloqueado.id)) {
        this.throwDomainError('OCR_CONTEXTO_MODIFICADO',
          'La asociación OCR-documento-archivo cambió durante la confirmación',
          { ocrResultadoId: id });
      }
      // Use only locked state; do not revive records invalidated while waiting.
      if (['anulado', 'duplicado_absorbido'].includes(String(archivo.estado)) ||
          ['anulado', 'duplicado_versionado'].includes(String(documentoBloqueado.estado))) {
        this.throwDomainError('OCR_CONTEXTO_MODIFICADO',
          'El documento o archivo ya no admite confirmación', { ocrResultadoId: id });
      }

      if (!ocr.documento_id) {
        this.throwDomainError(
          'OCR_VALIDACION_INVALIDA',
          'El resultado OCR no tiene documento asociado',
          { ocrResultadoId: id },
        );
      }

      return this.confirmarDocumentoContextoConExecutor(tx, id, input, usuarioId, ocr, archivo, documentoBloqueado, esRecoveryCompras);
  }

  private async confirmarDocumentoContextoConExecutor(tx: SqlExecutor, id: number | null, input: any,
    usuarioId: number | undefined, ocr: any, archivo: any, documentoBloqueado: any, esRecoveryCompras: boolean) {
      const expedienteRows = await tx`
        SELECT
          e.id,
          e.empresa_codigo,
          e.codigo_expediente,
          e.descripcion,
          e.cliente_destino_id,
          cd.abreviatura AS cliente_abreviatura,
          cd.ruc AS ruc_comprador
        FROM documentos.expedientes e
        JOIN core.clientes_destino cd
          ON cd.id = e.cliente_destino_id
        WHERE e.id = ${input.expedienteId}::bigint
        LIMIT 1
      `;

      const expediente = expedienteRows[0];

      if (!expediente) {
        this.throwDomainError(
          'EXPEDIENTE_NO_ENCONTRADO',
          `Expediente ${input.expedienteId} no encontrado`,
          { expedienteId: input.expedienteId },
        );
      }

      if (input.origenObligacion === 'ORDEN_PAGO' &&
          (input.decisionCorrespondencia?.accion === 'OBSERVAR' ||
           ocr.metadata?.validacionPendientePago?.estado === 'CONSUMIDO')) {
        // archivo -> documento -> OCR are already locked by the caller.
        const m = archivo.metadata ?? {};
        const draft = ocr.metadata?.validacionPendientePago;
        const identidad = draft?.identidad;
        const matches = Number(archivo.expediente_id) === Number(input.expedienteId) &&
          String(archivo.empresa_codigo) === String(expediente.empresa_codigo) &&
          Number(archivo.cliente_destino_id) === Number(expediente.cliente_destino_id) &&
          Number(m.documentoBaseId) === Number(input.documentoBaseId) &&
          Number(m.grupoFacturaId) === Number(input.grupoFacturaId) &&
          m.tipoRelacion === 'adjunto_transferencia' &&
          (!identidad || (Number(identidad.ocrResultadoId) === Number(id) &&
            Number(identidad.documentoId) === Number(ocr.documento_id) &&
            Number(identidad.archivoId) === Number(archivo.id) &&
            Number(identidad.expedienteId) === Number(input.expedienteId) &&
            Number(identidad.documentoBaseId) === Number(input.documentoBaseId) &&
            Number(identidad.grupoFacturaId) === Number(input.grupoFacturaId)));
        if (!matches || !Number.isSafeInteger(usuarioId) || Number(usuarioId) <= 0) {
          throw new ConflictException({ code: 'PAGO_OBSERVACION_CONTEXTO_INVALIDO', message: 'El sustento no corresponde al contexto autorizado' });
        }
        if (draft?.estado === 'CONSUMIDO') {
          throw new ConflictException({ code: 'PAGO_DECISION_YA_CONSUMIDA', message: 'El sustento ya tiene una decisión financiera resuelta' });
        }
        if (!String(input.decisionCorrespondencia?.motivo ?? '').trim()) {
          throw new ConflictException({ code: 'PAGO_OBSERVACION_MOTIVO_REQUERIDO', message: 'Observar requiere motivo' });
        }
      }

      const principalesRows = await tx`
        SELECT
          d.id AS documento_id,
          d.tipo_documental,
          d.estado,
          ed.tipo_relacion,
          ed.es_principal
        FROM documentos.expediente_documentos ed
        JOIN documentos.documentos d
          ON d.id = ed.documento_id
        WHERE ed.expediente_id = ${input.expedienteId}::bigint
          AND ed.es_principal = true
          AND COALESCE(d.estado, '') <> 'anulado'
        ORDER BY ed.orden ASC, ed.creado_en ASC, d.id ASC
      `;

      const documentoBaseIdFinal = await this.resolverDocumentoBaseConfirmacion(
        tx,
        {
          documentoBaseId: input.documentoBaseId,
          grupoFacturaId: input.grupoFacturaId,
          origenObligacion: input.origenObligacion,
          esPrincipal: input.esPrincipal === true,
          tipoRelacion: input.tipoRelacion,
          expedienteId: input.expedienteId,
        },
        principalesRows,
      );

      const metadataActual = ocr.metadata?.metadata ?? {};
      const metadataEntrada = this.limpiarCamposLegacyOcr({
        ...metadataActual,
        ...(input.metadata ?? {}),
      });

      const codigoExpedienteSeleccionado = String(expediente.codigo_expediente ?? '').trim();
      const codigoExpedienteDetectado = String(
        input.metadata?.codigoExpediente ?? metadataActual.codigoExpediente ?? '',
      ).trim();
      const esPrincipal = input.esPrincipal === true;
      const advertenciasConfirmacion: Array<Record<string, any>> = [];

      if (
        codigoExpedienteDetectado &&
        codigoExpedienteSeleccionado &&
        codigoExpedienteDetectado !== codigoExpedienteSeleccionado
      ) {
        advertenciasConfirmacion.push({
          codigo: 'CODIGO_EXPEDIENTE_NO_COINCIDE',
          mensaje:
            'El código detectado por OCR no coincide con el contexto seleccionado. La asociación utilizó el contexto confirmado por el usuario.',
          codigoExpedienteSeleccionado,
          codigoExpedienteDetectado,
        });
      } else if (!esPrincipal && !codigoExpedienteDetectado) {
        advertenciasConfirmacion.push({
          codigo: 'CODIGO_EXPEDIENTE_NO_DETECTADO',
          mensaje:
            'El OCR no detectó un código de expediente. La asociación utilizó el expediente confirmado por el usuario.',
          codigoExpedienteSeleccionado,
        });
      }

      const tipoDocumental = this.normalizarTipoDocumentalConfirmacion(
        metadataEntrada.tipoDocumental ??
          input.metadata?.tipoDocumental ??
          ocr.tipo_propuesto ??
          '',
      );

      if (!tipoDocumental) {
        this.throwDomainError(
          'OCR_VALIDACION_INVALIDA',
          'El tipo documental es obligatorio',
          { campo: 'tipoDocumental' },
        );
      }

      const clienteAbreviatura = String(
        metadataEntrada.clienteAbreviatura ??
          expediente.cliente_abreviatura ??
          expediente.empresa_codigo ??
          '',
      )
        .trim()
        .toUpperCase();

      const metadataFinal = this.limpiarCamposLegacyOcr({
        ...metadataEntrada,
        tipoDocumental,
        clienteAbreviatura,
        rucComprador: String(expediente.ruc_comprador ?? '').trim(),
        codigoExpediente: String(expediente.codigo_expediente ?? '').trim(),
        ...(advertenciasConfirmacion.length
          ? { advertenciasConfirmacion }
          : {}),
      });

      if (documentoBaseIdFinal) {
        metadataFinal.documentoBaseId = documentoBaseIdFinal;
        metadataFinal.contextoValidacion = {
          ...(metadataFinal.contextoValidacion &&
          typeof metadataFinal.contextoValidacion === 'object'
            ? metadataFinal.contextoValidacion
            : {}),
          documentoBaseId: documentoBaseIdFinal,
          resolucionDocumentoBase:
            input.documentoBaseId == null ? 'AUTO_UNICO_PRINCIPAL' : 'EXPLICITO',
        };
      }

      const metadataSourceOverrides: Record<string, string> = {};

      this.normalizarIdentidadEmisorConfirmacion(
        tipoDocumental,
        metadataFinal,
      );

      await this.completarProveedorDesdeCatalogoTx(
        tx,
        tipoDocumental,
        metadataFinal,
        metadataSourceOverrides,
      );

      this.validarMetadataConfirmacion(tipoDocumental, metadataFinal);
      if(documentoBloqueado.estado==='confirmado'){
        const consumed=await tx`SELECT id FROM bbti_nm.nm_reclamaciones_documentales
          WHERE documento_id=${Number(documentoBloqueado.id)}::integer AND estado='CONSUMIDA'`;
        if(documentoBloqueado.nm_contrato||consumed.length)
          exigirIdentidadVersionNm(documentoBloqueado,{...metadataFinal,tipoDocumental});
      }


      const claveDocumental = this.buildClaveDocumental(
        clienteAbreviatura,
        tipoDocumental,
        metadataFinal,
      );

      if (!claveDocumental) {
        this.throwDomainError(
          'OCR_VALIDACION_INVALIDA',
          'No se pudo calcular la clave documental con los campos enviados',
          { tipoDocumental, metadata: metadataFinal },
        );
      }

      metadataFinal.claveDocumental = claveDocumental;

      const tipoRelacion = this.normalizarTipoRelacionConfirmacion(
        tipoDocumental,
        input.tipoRelacion,
      );
      const orden = esPrincipal ? 1 : Number(input.orden ?? 0);

      const vinculoDocumentoRows = await tx`
        SELECT
          expediente_id,
          tipo_relacion,
          es_principal,
          orden
        FROM documentos.expediente_documentos
        WHERE documento_id = ${Number(ocr.documento_id)}::bigint
        FOR UPDATE
        LIMIT 1
      `;

      const vinculoDocumentoActual = vinculoDocumentoRows[0] ?? null;

      if (
        vinculoDocumentoActual &&
        Number(vinculoDocumentoActual.expediente_id) !== Number(expediente.id)
      ) {
        this.throwDomainError(
          'DOCUMENTO_YA_VINCULADO_A_OTRO_EXPEDIENTE',
          'El documento ya está vinculado a otro expediente.',
          {
            documentoId: Number(ocr.documento_id),
            expedienteIdSolicitado: Number(expediente.id),
            expedienteIdActual: Number(vinculoDocumentoActual.expediente_id),
            tipoRelacionActual: vinculoDocumentoActual.tipo_relacion ?? null,
          },
        );
      }
      // Barrera semántica tenant-wide: un PDF reexportado puede cambiar de hash,
      // pero no debe crear otro documento lógico con la misma identidad.
      // El versionado explícito usa agregarArchivoComoVersion() y no pasa por esta rama.
      const duplicadoRows = await tx`
        SELECT
          d.id AS documento_id,
          d.clave_documental,
          d.estado,
          d.tipo_documental,
          ed.expediente_id,
          ed.tipo_relacion,
          ed.es_principal
        FROM documentos.documentos d
        LEFT JOIN LATERAL (
          SELECT
            vinculo.expediente_id,
            vinculo.tipo_relacion,
            vinculo.es_principal
          FROM documentos.expediente_documentos vinculo
          WHERE vinculo.documento_id = d.id
          ORDER BY vinculo.creado_en ASC
          LIMIT 1
        ) ed ON true
        WHERE d.cliente_abreviatura = ${clienteAbreviatura}::text
          AND d.id <> ${Number(ocr.documento_id)}::bigint
          AND COALESCE(d.estado, '') NOT IN ('anulado', 'duplicado_versionado')
          AND (
            d.clave_documental = ${claveDocumental}::text
            OR EXISTS (
              SELECT 1
              FROM documentos.ocr_resultados ocr_existente
              WHERE ocr_existente.documento_id = d.id
                AND ocr_existente.clave_documental = ${claveDocumental}::text
                AND ocr_existente.estado IN (
                  'pendiente_validacion',
                  'confirmado',
                  'editado',
                  'confirmado_como_version'
                )
            )
          )
        ORDER BY
          CASE WHEN d.clave_documental = ${claveDocumental}::text THEN 0 ELSE 1 END,
          d.id ASC
        LIMIT ${esRecoveryCompras || input.recuperacionAlmacen ? null : 1}
      `;

      let permitirOtroProvisional = false;
      if (esRecoveryCompras && tipoDocumental === 'FACTURA' && duplicadoRows.length === 1
        && duplicadoRows[0].tipo_documental === 'FACTURA'
        && ['pendiente_ocr', 'pendiente_validacion'].includes(String(duplicadoRows[0].estado))
        && ['pendiente_ocr', 'pendiente_validacion'].includes(String(documentoBloqueado.estado))
        && ['pendiente_validacion', 'editado'].includes(String(ocr.estado))
        && archivo.metadata?.documentoBaseId != null
        && String(archivo.metadata.documentoBaseId) === String(input.documentoBaseId)
        && Number(archivo.expediente_id) === Number(input.expedienteId)
        && archivo.empresa_codigo === clienteAbreviatura
        && Number(archivo.cliente_destino_id) === Number(expediente.cliente_destino_id)
        && Number.isSafeInteger(Number(archivo.workspace_id)) && Number(archivo.workspace_id) > 0) {
        const pendientes = await new ExpedientesRepository().findFacturasPendientes(
          Number(input.expedienteId), Number(input.documentoBaseId), {
            workspaceId: Number(archivo.workspace_id), clienteDestinoId: Number(archivo.cliente_destino_id),
            empresa: archivo.empresa_codigo,
          }, tx, true);
        const actual = pendientes.data.find((p: any) => Number(p.documentoId) === Number(ocr.documento_id)
          && Number(p.archivoId) === Number(ocr.archivo_id) && Number(p.ocrResultadoId) === Number(ocr.id));
        const otro = pendientes.data.find((p: any) => Number(p.documentoId) === Number(duplicadoRows[0].documento_id));
        permitirOtroProvisional = Boolean(actual && otro && otro.identidadDocumental === claveDocumental);
      }
      if (input.recuperacionAlmacen && duplicadoRows.length === 1
        && duplicadoRows[0].tipo_documental === tipoDocumental
        && ['GUIA_REMISION', 'NOTA_INGRESO'].includes(tipoDocumental)
        && ['pendiente_ocr','pendiente_validacion'].includes(duplicadoRows[0].estado)) {
        const recovery = input.recuperacionAlmacen;
        const lista = await new AlmacenRecuperacionRepository().listar(recovery.contexto, recovery.scope, tx, true);
        const actual = lista.data.find(p => p.documentoId === Number(ocr.documento_id) && p.archivoId === Number(ocr.archivo_id));
        const otro = lista.data.find(p => p.documentoId === Number(duplicadoRows[0].documento_id));
        permitirOtroProvisional = Boolean(actual && otro && otro.identidadDocumental === claveDocumental);
      }
      if (duplicadoRows[0] && !permitirOtroProvisional) {
        this.throwDomainError(
          'DOCUMENTO_DUPLICADO_EN_EXPEDIENTE',
          'Ya existe un documento activo con la misma clave documental en la empresa',
          {
            expedienteId: Number(expediente.id),
            expedienteIdExistente: duplicadoRows[0].expediente_id == null
              ? null
              : Number(duplicadoRows[0].expediente_id),
            documentoIdExistente: Number(duplicadoRows[0].documento_id),
            documentoIdActual: Number(ocr.documento_id),
            archivoIdActual: Number(ocr.archivo_id),
            claveDocumental,
            alcanceDuplicidad: 'TENANT',
            suggestedAction: 'AGREGAR_VERSION',
          },
        );
      }

      const metadataSourceActual = ocr.metadata?.metadataSource ?? {};
      const metadataSourceFinal = {
        ...metadataSourceActual,
        ...Object.fromEntries(Object.keys(metadataFinal).map((key) => [key, 'MANUAL'])),
        ...metadataSourceOverrides,
      };

      const metadataOcrFinal = this.limpiarCamposLegacyOcr({
        ...(ocr.metadata ?? {}),
        estado: 'confirmado',
        tipoPropuesto: tipoDocumental,
        tipoDocumental,
        claveDocumental,
        metadata: metadataFinal,
        metadataSource: metadataSourceFinal,
        audit: [
          ...(ocr.metadata?.audit ?? []),
          {
            accion: 'CONFIRMADO_CON_EXPEDIENTE',
            fecha: new Date().toISOString(),
            usuarioId: usuarioId ?? null,
            observacion: input.observacion ?? null,
            cambios: {
              metadata: metadataFinal,
              tipoPropuesto: tipoDocumental,
              tipoRelacion,
              expedienteId: Number(expediente.id),
            },
          },
        ],
        contextoValidacion: {
          ...(metadataFinal.contextoValidacion ?? {}),
          origen: metadataFinal.contextoValidacion?.origen ?? 'COMPRAS_EDITAR_MODAL',
          confirmadoDesde: metadataFinal.contextoValidacion?.confirmadoDesde ?? 'compras_editar',
          expedienteId: Number(expediente.id),
          codigoExpediente: String(expediente.codigo_expediente ?? ''),
          tipoRelacionSugerida: tipoRelacion,
        },
      });

      const documentoRows = await tx`
        UPDATE documentos.documentos d
        SET
          cliente_abreviatura = ${clienteAbreviatura}::text,
          tipo_documental = ${tipoDocumental}::text,
          estado = 'confirmado',
          ruc_emisor = COALESCE(
            ${metadataFinal.rucProveedor ?? metadataFinal.rucEmisor ?? metadataFinal.ruc ?? null}::text,
            d.ruc_emisor
          ),
          razon_social_emisor = COALESCE(
            ${metadataFinal.proveedor ?? metadataFinal.razonSocial ?? metadataFinal.razonSocialEmisor ?? null}::text,
            d.razon_social_emisor
          ),
          serie = COALESCE(${metadataFinal.serie ?? null}::text, d.serie),
          numero = COALESCE(${metadataFinal.numero ?? null}::text, d.numero),
          fecha_emision = COALESCE(NULLIF(${metadataFinal.fechaEmision ?? null}::text, '')::date, d.fecha_emision),
          moneda = COALESCE(${metadataFinal.moneda ?? null}::text, d.moneda),
          monto_total = COALESCE(NULLIF(${metadataFinal.montoTotal ?? null}::text, '')::numeric, d.monto_total),
          clave_documental = ${claveDocumental}::text,
          metadata = COALESCE(d.metadata, '{}'::jsonb)
            || jsonb_build_object(
              ${id == null ? 'validacionManual' : 'ocr'}::text, ${JSON.stringify(metadataOcrFinal)}::jsonb,
              'rucComprador', ${metadataFinal.rucComprador ?? null}::text,
              'codigoExpediente', ${metadataFinal.codigoExpediente ?? null}::text,
              'tipoRelacion', ${tipoRelacion}::text,
              'claveDocumental', ${claveDocumental}::text
            ),
          actualizado_en = now()
        WHERE d.id = ${Number(ocr.documento_id)}::bigint
        RETURNING *
      `;

      const documento = documentoRows[0];

      if (!documento) {
        this.throwDomainError(
          'OCR_VALIDACION_INVALIDA',
          `Documento ${ocr.documento_id} no encontrado`,
          { documentoId: ocr.documento_id },
        );
      }

      if (tipoDocumental === 'FACTURA') {
        await tx`
          INSERT INTO documentos.documentos_factura (
            documento_id,
            ruc_emisor,
            serie,
            numero,
            fecha_emision,
            total
          )
          VALUES (
            ${Number(ocr.documento_id)}::bigint,
            ${metadataFinal.rucProveedor ?? metadataFinal.rucEmisor ?? metadataFinal.ruc ?? null}::text,
            ${metadataFinal.serie ?? null}::text,
            ${metadataFinal.numero ?? null}::text,
            NULLIF(${metadataFinal.fechaEmision ?? null}::text, '')::date,
            NULLIF(${metadataFinal.montoTotal ?? null}::text, '')::numeric
          )
          ON CONFLICT (documento_id)
          DO UPDATE SET
            ruc_emisor = COALESCE(EXCLUDED.ruc_emisor, documentos.documentos_factura.ruc_emisor),
            serie = COALESCE(EXCLUDED.serie, documentos.documentos_factura.serie),
            numero = COALESCE(EXCLUDED.numero, documentos.documentos_factura.numero),
            fecha_emision = COALESCE(EXCLUDED.fecha_emision, documentos.documentos_factura.fecha_emision),
            total = COALESCE(EXCLUDED.total, documentos.documentos_factura.total)
        `;
      }

      const vinculoRows = await tx`
        UPDATE documentos.expediente_documentos
        SET
          tipo_relacion = ${tipoRelacion}::text,
          es_principal = ${esPrincipal}::boolean,
          orden = ${orden}::int
        WHERE expediente_id = ${Number(expediente.id)}::bigint
          AND documento_id = ${Number(ocr.documento_id)}::bigint
        RETURNING
          expediente_id,
          documento_id,
          tipo_relacion,
          es_principal,
          orden,
          creado_en
      `;

      let vinculo = vinculoRows[0] ?? null;

      if (!vinculo) {
        const insertedRows = await tx`
          INSERT INTO documentos.expediente_documentos (
            expediente_id,
            documento_id,
            tipo_relacion,
            es_principal,
            orden
          )
          VALUES (
            ${Number(expediente.id)}::bigint,
            ${Number(ocr.documento_id)}::bigint,
            ${tipoRelacion}::text,
            ${esPrincipal}::boolean,
            ${orden}::int
          )
          RETURNING
            expediente_id,
            documento_id,
            tipo_relacion,
            es_principal,
            orden,
            creado_en
        `;
        vinculo = insertedRows[0] ?? null;
      }

      const ocrUpdatedRows = id == null ? [] : await tx`
        UPDATE documentos.ocr_resultados
        SET
          estado = 'confirmado',
          tipo_propuesto = ${tipoDocumental}::text,
          clave_documental = ${claveDocumental}::text,
          validado_en = now(),
          validado_por = ${usuarioId ?? null}::int,
          expediente_id = ${Number(expediente.id)}::bigint,
          vinculado_en = now(),
          metadata = ${JSON.stringify({
            ...metadataOcrFinal,
            vinculoExpediente: {
              expedienteId: Number(expediente.id),
              documentoId: Number(ocr.documento_id),
              clienteDestinoId: Number(expediente.cliente_destino_id),
              empresaCodigo: String(expediente.empresa_codigo ?? ''),
              codigoExpediente: String(expediente.codigo_expediente ?? ''),
              tipoRelacion,
              esPrincipal,
              orden,
              vinculadoEn: new Date().toISOString(),
            },
          })}::jsonb
        WHERE id = ${id}::int
        RETURNING *
      `;

      return {
        ok: true,
        ocrResultado: ocrUpdatedRows[0],
        documento,
        expediente: {
          id: Number(expediente.id),
          empresaCodigo: expediente.empresa_codigo,
          codigoExpediente: expediente.codigo_expediente,
          descripcion: expediente.descripcion,
          clienteDestinoId: Number(expediente.cliente_destino_id),
          clienteAbreviatura,
          rucComprador: metadataFinal.rucComprador,
        },
        vinculo,
        tipoDocumental,
        tipoRelacion,
        documentoBaseId: documentoBaseIdFinal,
        claveDocumental,
        estado: 'confirmado',
      };
  }

  async prevalidarFormularioNm(tx:SqlExecutor,o:any,metadata:Record<string,any>){
    const [e]=await tx`SELECT codigo_expediente FROM documentos.expedientes WHERE id=${o.expedienteId}::bigint
      AND empresa_codigo=${o.empresaCodigo} AND cliente_destino_id=${o.clienteDestinoId}::integer`;
    if(!e)throw new ConflictException('NM_CONTEXTO_NO_VIGENTE');
    const result:Record<string,any>={...metadata,codigoExpediente:e.codigo_expediente};
    const tipo=String(o.nmContextoAlmacen.tipoDocumental);
    this.normalizarIdentidadEmisorConfirmacion(tipo,result);
    await this.completarProveedorDesdeCatalogoTx(tx,tipo,result,{});
    this.validarMetadataConfirmacion(tipo,result);
    return result;
  }

  /** Called only after server-side NM authorization and the durable confirmation claim. */
  async confirmarAlmacenNmConExecutor(tx:SqlExecutor,o:any,metadata:Record<string,any>,ocrId:number|null,actorId:number){
    const [archivo]=await tx`SELECT * FROM documentos.documentos_archivos WHERE id=${o.archivoId}::integer AND documento_id=${o.documentoId}::integer FOR UPDATE`;
    const [documento]=await tx`SELECT * FROM documentos.documentos WHERE id=${o.documentoId}::integer AND nm_contrato FOR UPDATE`;
    if(!archivo||!documento||Number(archivo.carga_operacion_id)!==o.id)throw new ConflictException('NM_CANDIDATO_PROPIO_NO_ACREDITADO');
    const rows=await tx`SELECT * FROM documentos.ocr_resultados WHERE archivo_id=${o.archivoId}::integer AND documento_id=${o.documentoId}::integer ORDER BY id`;
    let fuente:any;
    if(ocrId!=null){fuente=rows.find((r:any)=>Number(r.id)===ocrId);if(!fuente)throw new ConflictException('NM_OCR_NO_CORRESPONDE');}
    else {if(rows.length)throw new ConflictException('NM_OCR_EXISTENTE_REABRIR');fuente={documento_id:o.documentoId,archivo_id:o.archivoId,tipo_propuesto:o.nmContextoAlmacen.tipoDocumental,metadata:{metadata},estado:'manual'};}
    const c=o.nmContextoAlmacen;
    return this.confirmarDocumentoContextoConExecutor(tx,ocrId,{expedienteId:o.expedienteId,documentoBaseId:Number(c.documentoBaseId),grupoFacturaId:Number(c.grupoOrigenId),
      tipoRelacion:c.tipoRelacion,esPrincipal:false,metadata:{...metadata,tipoDocumental:c.tipoDocumental,clienteAbreviatura:o.empresaCodigo}},actorId,fuente,archivo,documento,false);
  }

  async confirmarRecuperacionAlmacenConExecutor(tx: SqlExecutor, documentoId: number, archivoId: number,
    input: { contexto: AlmacenContexto; scope: AlmacenScope; metadata: Record<string, any>; ocrResultadoId?: number | null }, usuarioId?: number) {
    const recovery = new AlmacenRecuperacionRepository();
    const locked = await recovery.bloquear(tx, input.contexto, documentoId, archivoId);
    if(locked.documento.nm_contrato===true)throw new ConflictException('NM_RECUPERACION_COORDINADOR_REQUERIDO');
    const lista = await recovery.listar(input.contexto, input.scope, tx, true);
    const fila = lista.data.find(p => p.documentoId === documentoId && p.archivoId === archivoId);
    if (!fila || fila.tipoDocumental === 'FACTURA' || fila.accionSugerida === 'AGREGAR_VERSION') {
      this.throwDomainError('ALMACEN_RECOVERY_CONFLICTO', 'El candidato cambió o corresponde agregar una versión');
    }
    const metadata = { ...input.metadata, tipoDocumental: fila.tipoDocumental, clienteAbreviatura: input.scope.empresa };
    delete metadata['claveDocumental'];
    const relacion = fila.tipoDocumental === 'GUIA_REMISION' ? 'adjunto_guia' : 'adjunto_nota_ingreso';
    const confirmacion = { expedienteId: input.contexto.expedienteId, documentoBaseId: input.contexto.documentoBaseId,
      grupoFacturaId: input.contexto.grupoFacturaId, tipoRelacion: relacion, esPrincipal: false, metadata,
      recuperacionAlmacen: { contexto: input.contexto, scope: input.scope } };
    if (input.ocrResultadoId != null) {
      if (locked.ocr.length !== 1 || Number(locked.ocr[0].id) !== input.ocrResultadoId)
        this.throwDomainError('ALMACEN_RECOVERY_CONFLICTO', 'El OCR candidato cambió');
      return this.confirmarOcrResultadoConExpedienteConExecutor(tx, input.ocrResultadoId, confirmacion, usuarioId);
    }
    if (locked.ocr.length) this.throwDomainError('ALMACEN_RECOVERY_CONFLICTO', 'Apareció un OCR; reabre el documento');
    // Source carrier only: no OCR row/id is created for manual validation.
    const fuente = { documento_id: documentoId, archivo_id: archivoId, tipo_propuesto: fila.tipoDocumental,
      metadata: { metadata }, estado: 'manual' };
    return this.confirmarDocumentoContextoConExecutor(tx, null, confirmacion, usuarioId, fuente,
      locked.archivo, locked.documento, false);
  }


  async obtenerEstadoArchivoVersion(archivoId: number) {
    if (!Number.isSafeInteger(archivoId) || archivoId <= 0) {
      return null;
    }

    const [row] = await sql`
      SELECT
        id,
        documento_id,
        version,
        es_version_actual,
        estado,
        area_origen,
        origen_archivo,
        metadata
      FROM documentos.documentos_archivos
      WHERE id = ${archivoId}::int
    `;

    return row ?? null;
  }

  async agregarArchivoComoVersion(params: {
    documentoId: number;
    archivoId: number;
    tipoVersion?: string | null;
    observacion?: string | null;
    marcarComoActual?: boolean;
    usuarioId?: number | null;
    workspaceId?: number;
    areaOrigen?: string | null;
    origenArchivo?: string | null;
    metadataMerge?: Record<string, unknown> | null;
    recuperacionAlmacen?: { contexto: AlmacenContexto; scope: AlmacenScope; documentoIdCandidato: number };
    recuperacionCompras?: { expedienteId: number; principalId: number; documentoIdCandidato: number;
      scope: { workspaceId: number; clienteDestinoId: number; empresa: string } };
  }) {
    let planMaestro:any;
    const ejecutar = async (tx: SqlExecutor) => {
      const writer = performanceSpan('version.writer');
      performanceEvent('version.branch',{outcome:params.recuperacionAlmacen?'RECOVERY_ALMACEN':params.recuperacionCompras?'RECOVERY_COMPRAS':'ORDINARY',documentId:params.documentoId,fileId:params.archivoId});
      if(!params.recuperacionAlmacen&&!params.recuperacionCompras){
      // Ordinary version entries lock the same ordered file set before document rows.
      // The pre-materialized version is checked again under these final locks.
      await tx`SELECT id FROM documentos.documentos_archivos
        WHERE id=${params.archivoId}::integer OR documento_id=${params.documentoId}::integer ORDER BY id FOR UPDATE`;
      await tx`SELECT id FROM documentos.documentos
        WHERE id=${params.documentoId}::integer OR id IN (SELECT documento_id FROM documentos.documentos_archivos WHERE id=${params.archivoId}::integer)
        ORDER BY id FOR UPDATE`;
      }
      performanceEvent('version.initial_locks.completed');
      if (params.recuperacionAlmacen) {
        const recoveryStage = performanceSpan('version.recovery_context');
        const r = params.recuperacionAlmacen;
        const recovery = new AlmacenRecuperacionRepository();
        await recovery.bloquear(tx, r.contexto, r.documentoIdCandidato, params.archivoId, params.documentoId);
        await tx`SELECT id FROM documentos.documentos WHERE id = ${params.documentoId} FOR UPDATE`;
        await tx`SELECT id FROM documentos.grupo_factura_documentos WHERE documento_id = ${params.documentoId} ORDER BY id FOR UPDATE`;
        await tx`SELECT gf.id FROM documentos.grupos_factura gf
          JOIN documentos.documentos_operativos_principales dop ON dop.id = gf.documento_operativo_principal_id
          JOIN documentos.contenedores_operativos co ON co.id = dop.contenedor_operativo_id
          WHERE gf.id = ${r.contexto.grupoFacturaId} FOR UPDATE OF gf, dop, co`;
        const lista = await recovery.listar(r.contexto, r.scope, tx);
        const candidato = lista.data.find(p => p.documentoId === r.documentoIdCandidato && p.archivoId === params.archivoId);
        if (!candidato || !['GUIA_REMISION','FACTURA'].includes(candidato.tipoDocumental) || candidato.accionSugerida !== 'AGREGAR_VERSION'
          || candidato.documentoIdDestino !== params.documentoId)
          this.throwDomainError('VERSION_CANDIDATO_CAMBIO', 'El candidato o el contexto de destino cambió');
        recoveryStage();
      }
      const recuperacion = params.recuperacionCompras;
      if (recuperacion) {
        // This fallback is serialized with changes to the candidate and target.
        // Lock files first (including existing destination versions), then documents, then OCR.
        const archivos = await tx`
          SELECT * FROM documentos.documentos_archivos
          WHERE id = ${params.archivoId} OR documento_id = ${params.documentoId}
          ORDER BY id FOR UPDATE
        `;
        const candidato = archivos.find((a: any) => Number(a.id) === params.archivoId);
        if (!candidato || Number(candidato.documento_id) !== recuperacion.documentoIdCandidato) {
          this.throwDomainError('VERSION_CANDIDATO_CAMBIO', 'El archivo candidato cambió');
        }
        await tx`SELECT id FROM documentos.documentos
          WHERE id IN (${recuperacion.documentoIdCandidato}, ${params.documentoId}) ORDER BY id FOR UPDATE`;
        await tx`SELECT id FROM documentos.ocr_resultados
          WHERE documento_id = ${recuperacion.documentoIdCandidato} AND archivo_id = ${params.archivoId}
          ORDER BY id FOR UPDATE`;
        await tx`SELECT gf.id FROM documentos.grupos_factura gf
          JOIN documentos.documentos_operativos_principales dop ON dop.id = gf.documento_operativo_principal_id
          JOIN documentos.contenedores_operativos co ON co.id = dop.contenedor_operativo_id
          WHERE gf.factura_documento_id = ${params.documentoId}
          ORDER BY gf.id FOR UPDATE OF gf, dop, co`;
        await tx`SELECT documento_id FROM documentos.expediente_documentos
          WHERE documento_id IN (${recuperacion.documentoIdCandidato}, ${params.documentoId})
          ORDER BY documento_id FOR UPDATE`;
        const pendientes = await new ExpedientesRepository().findFacturasPendientes(
          recuperacion.expedienteId, recuperacion.principalId, recuperacion.scope, tx);
        const fila = pendientes.data.find((p: any) => Number(p.documentoId) === recuperacion.documentoIdCandidato
          && Number(p.archivoId) === params.archivoId);
        if (!fila || fila.accionSugerida !== 'AGREGAR_VERSION' || Number(fila.documentoIdDestino) !== params.documentoId) {
          this.throwDomainError('VERSION_CANDIDATO_CAMBIO', 'La identidad o el contexto ya no permite agregar esta versión');
        }
      }
      const documentoRows = await tx`
        SELECT *
        FROM documentos.documentos
        WHERE id = ${params.documentoId}::int
        LIMIT 1
      `;

      const documento = documentoRows[0];
      if (!documento) {
        this.throwDomainError(
          'DOCUMENTO_NO_ENCONTRADO',
          `Documento ${params.documentoId} no encontrado`,
          { documentoId: params.documentoId },
        );
      }

      const archivoRows = await tx`
        SELECT *
        FROM documentos.documentos_archivos
        WHERE id = ${params.archivoId}::int
        FOR UPDATE
        LIMIT 1
      `;

      const archivo = archivoRows[0];
      if (!archivo) {
        this.throwDomainError(
          'ARCHIVO_NO_ENCONTRADO',
          `Archivo ${params.archivoId} no encontrado`,
          { archivoId: params.archivoId },
        );
      }

      await exigirAdmisionDocumentoFinanciero(tx,params.documentoId,String(documento.tipo_documental));
      if(documento.tipo_documental==='NOTA_INGRESO')throw new ConflictException('NM_NI_SIN_VERSIONES');
      if(archivo.metadata?.versionado?.accion==='AGREGADO_COMO_VERSION' && Number(archivo.documento_id)===params.documentoId){
        await this.archivado?.registrarDocumentoConfirmado(tx,params.documentoId,params.usuarioId??null,'VERSION_REPLAY',params.archivoId,params.workspaceId);
        performanceScenario('E03');performanceEvent('version.replay.satisfied');writer();
        return {ok:true,idempotente:true,documento,archivo,documentoId:params.documentoId,archivoId:params.archivoId,version:archivo.version};
      }
      await new VersionCandidateRepository().vincularContextoConfirmacion(tx,archivo,{
        actorId:Number(params.usuarioId),workspaceId:Number(params.workspaceId),
        empresaCodigo:String(archivo.empresa_codigo),clienteDestinoId:Number(archivo.cliente_destino_id),
      });
      if(documento.nm_contrato){
        if(Number(archivo.documento_id)!==params.documentoId){
          const [candidato]=await tx`SELECT * FROM documentos.documentos WHERE id=${Number(archivo.documento_id)}::integer`;
          if(!candidato)throw new ConflictException('NM_VERSION_CANDIDATO_NO_ACREDITADO');
          exigirIdentidadVersionNm(documento,candidato);
        }
        exigirIdentidadVersionNm(documento,params.metadataMerge??{});
      }
      const documentoAnteriorId = archivo.documento_id
        ? Number(archivo.documento_id)
        : null;
      const marcarComoActual = params.marcarComoActual !== false;
      const tipoVersion = String(params.tipoVersion ?? archivo.tipo_version ?? 'evidencia')
        .trim()
        .toLowerCase();

      await tx`
        WITH stats AS (
          SELECT COALESCE(MAX(version), 0)::int AS max_version
          FROM documentos.documentos_archivos
          WHERE documento_id = ${params.documentoId}::int
            AND id <> ${params.archivoId}::int
            AND version IS NOT NULL
        ), null_versions AS (
          SELECT
            da.id,
            stats.max_version + ROW_NUMBER() OVER (ORDER BY da.creado_en ASC, da.id ASC) AS normalized_version
          FROM documentos.documentos_archivos da
          CROSS JOIN stats
          WHERE da.documento_id = ${params.documentoId}::int
            AND da.id <> ${params.archivoId}::int
            AND da.version IS NULL
        )
        UPDATE documentos.documentos_archivos da
        SET
          version = null_versions.normalized_version::int,
          tipo_version = COALESCE(NULLIF(da.tipo_version, ''), 'original')
        FROM null_versions
        WHERE da.id = null_versions.id
      `;

      const versionRows = await tx`
        SELECT COALESCE(MAX(version), 0)::int + 1 AS siguiente_version
        FROM documentos.documentos_archivos
        WHERE documento_id = ${params.documentoId}::int
          AND id <> ${params.archivoId}::int
      `;

      const siguienteVersion = Number(versionRows[0]?.siguiente_version ?? 1);

      if(planMaestro&&Number(planMaestro.f.version)!==siguienteVersion)throw new ConflictException('NM_VERSION_RESERVADA_CAMBIO');
      if (marcarComoActual) {
        await tx`
          UPDATE documentos.documentos_archivos
          SET es_version_actual = false
          WHERE documento_id = ${params.documentoId}::int
            AND id <> ${params.archivoId}::int
        `;
      }

      const archivoActualizadoRows = await tx`
        UPDATE documentos.documentos_archivos
        SET
          documento_id = ${params.documentoId}::int,
          tipo_version = ${tipoVersion}::text,
          version = ${siguienteVersion}::int,
          es_version_actual = ${marcarComoActual}::boolean,
          estado = 'activo',
          observacion = COALESCE(${params.observacion ?? null}::text, observacion),
          area_origen = COALESCE(${params.areaOrigen ?? null}::text, area_origen),
          origen_archivo = COALESCE(${params.origenArchivo ?? null}::text, origen_archivo),
          metadata = (
            COALESCE(metadata, '{}'::jsonb)
            || ${JSON.stringify(params.metadataMerge ?? {})}::jsonb
          )
            || jsonb_build_object(
              'versionado',
              jsonb_build_object(
                'accion', 'AGREGADO_COMO_VERSION'::text,
                'documentoIdDestino', ${params.documentoId}::int,
                'documentoIdAnterior', ${documentoAnteriorId ?? null}::int,
                'archivoId', ${params.archivoId}::int,
                'tipoVersion', ${tipoVersion}::text,
                'version', ${siguienteVersion}::int,
                'esVersionActual', ${marcarComoActual}::boolean,
                'observacion', ${params.observacion ?? null}::text,
                'usuarioId', ${params.usuarioId ?? null}::int,
                'fecha', now()
              )
            )
        WHERE id = ${params.archivoId}::int
        RETURNING *
      `;

      const archivoActualizado = archivoActualizadoRows[0];

      if (
        documentoAnteriorId &&
        documentoAnteriorId !== Number(params.documentoId)
      ) {
        await tx`
          UPDATE documentos.documentos
          SET
            estado = 'duplicado_versionado',
            metadata = COALESCE(metadata, '{}'::jsonb)
              || jsonb_build_object(
                'duplicadoVersionado',
                jsonb_build_object(
                  'documentoIdDestino', ${params.documentoId}::int,
                  'archivoIdMovido', ${params.archivoId}::int,
                  'fecha', now()
                )
              ),
            actualizado_en = now()
          WHERE id = ${documentoAnteriorId}::int
        `;

        // Si el documento anterior quedó sin archivos al absorber esta carga
        // como versión, ya no debe conservar pertenencia operativa al
        // expediente. El documento histórico permanece trazable con estado
        // duplicado_versionado; solo se retira su vínculo operativo.
        await tx`
          DELETE FROM documentos.expediente_documentos ed
          WHERE ed.documento_id = ${documentoAnteriorId}::int
            AND NOT EXISTS (
              SELECT 1
              FROM documentos.documentos_archivos da
              WHERE da.documento_id = ${documentoAnteriorId}::int
            )
        `;
      }

      const ocrRows = await tx`
        UPDATE documentos.ocr_resultados
        SET
          documento_id = ${params.documentoId}::int,
          estado = 'confirmado_como_version',
          validado_en = COALESCE(validado_en, now()),
          vinculado_en = COALESCE(vinculado_en, now()),
          metadata = COALESCE(metadata, '{}'::jsonb)
            || jsonb_build_object(
              'documentoId', ${params.documentoId}::int,
              'versionado',
              jsonb_build_object(
                'accion', 'ARCHIVO_AGREGADO_COMO_VERSION'::text,
                'documentoIdDestino', ${params.documentoId}::int,
                'documentoIdAnterior', ${documentoAnteriorId ?? null}::int,
                'archivoId', ${params.archivoId}::int,
                'fecha', now()
              )
            )
        WHERE archivo_id = ${params.archivoId}::int
        RETURNING *
      `;

      if(planMaestro)await this.archivado!.aplicarVersionMaestraNm(tx,planMaestro);
      await this.archivado?.registrarDocumentoConfirmado(tx,Number(params.documentoId),params.usuarioId??null,'VERSION_ACEPTADA',Number(params.archivoId),params.workspaceId);
      performanceEvent('version.explicit_sql.near_end',{conceptualPoint:'T07',quality:'PARTIALLY_OBSERVABLE'});writer();
      const archivoFinal=planMaestro?(await tx`SELECT * FROM documentos.documentos_archivos WHERE id=${params.archivoId}::integer`)[0]:archivoActualizado;
      return {
        ok: true,
        documento,
        archivo: archivoFinal,
        ocrResultado: ocrRows[0] ?? null,
        documentoId: Number(params.documentoId),
        archivoId: Number(params.archivoId),
        documentoAnteriorId,
        tipoVersion,
        version: archivoActualizado?.version ?? siguienteVersion,
        esVersionActual: archivoActualizado?.es_version_actual ?? marcarComoActual,
      };
    };
    // Keep legacy Almacén semantics; only this guarded fallback uses serializable isolation.
    return ejecutarConfirmacion(this.archivado,()=>{
      const commit=()=>causalFunctionalOwner(()=>observeTransaction<Awaited<ReturnType<typeof ejecutar>>,SqlExecutor>(fn=>params.recuperacionCompras || params.recuperacionAlmacen
        ? sql.begin('isolation level serializable',fn):sql.begin(fn),causalAEligible()?async tx=>{await accreditCausalTransaction(tx,'A');return ejecutar(tx);}:ejecutar));
      return this.archivado?.conVersionMaestraNm
        ? this.archivado.conVersionMaestraNm(sql,params.documentoId,params.archivoId,p=>{planMaestro=p;return commit();})
        : commit();
    });
  }


  async actualizarDocumentoManual(
    id: number,
    input: {
      tipoDocumental?: string;
      ocrResultadoId?: number;
      metadata?: Record<string, any>;
      observacion?: string;
      motivo?: string;
      origen?: string;
    },
    usuarioId?: number,
    scope?: CorreccionComercialScope,
  ) {
    return sql.begin(async (tx) => {
      const currentRows = await tx`
        SELECT *
        FROM documentos.documentos
        WHERE id = ${id}::integer
        LIMIT 1
        FOR UPDATE
      `;

      const current = currentRows[0];
      if (!current) return null;

      if (String(current.estado ?? '').toLowerCase() === 'anulado') {
        this.throwDomainError(
          'ESTADO_DOCUMENTAL_NO_PERMITE_CORRECCION',
          `El documento ${id} está anulado y no admite corrección`,
          { documentoId: id, estado: current.estado },
        );
      }

      const esCorreccionPostConfirmacion =
        String(current.estado ?? '').toLowerCase() === 'confirmado';

      const motivo = String(input.motivo ?? input.observacion ?? '').trim();
      const origen = String(
        input.origen ?? 'CORRECCION_MANUAL_POST_CONFIRMACION',
      ).trim();

      if (esCorreccionPostConfirmacion && !motivo) {
        this.throwDomainError(
          'MOTIVO_CORRECCION_REQUERIDO',
          'Debe indicar el motivo de la corrección del documento confirmado',
          { documentoId: id },
        );
      }

      let ocrObjetivo: any = null;
      if (esCorreccionPostConfirmacion) {
        const ocrResultadoId = Number(input.ocrResultadoId ?? NaN);
        const tieneOcrResultadoId =
          Number.isFinite(ocrResultadoId) && ocrResultadoId > 0;

        if (tieneOcrResultadoId) {
          const ocrRows = await tx`
            SELECT *
            FROM documentos.ocr_resultados
            WHERE id = ${ocrResultadoId}::integer
              AND documento_id = ${id}::integer
            LIMIT 1
            FOR UPDATE
          `;

          ocrObjetivo = ocrRows[0];
          if (!ocrObjetivo) {
            this.throwDomainError(
              'OCR_RESULTADO_NO_PERTENECE_DOCUMENTO',
              `El resultado OCR ${ocrResultadoId} no pertenece al documento ${id}`,
              { documentoId: id, ocrResultadoId },
            );
          }
        } else {
          const ocrHistoricos = await tx`
            SELECT id
            FROM documentos.ocr_resultados
            WHERE documento_id = ${id}::integer
            LIMIT 1
          `;

          if (ocrHistoricos[0]) {
            this.throwDomainError(
              'OCR_RESULTADO_REQUERIDO',
              'Debe indicar el ocrResultadoId que originó el documento confirmado',
              { documentoId: id },
            );
          }
        }
      }

      const metadataInput = this.limpiarCamposLegacyOcr({
        ...(input.metadata ?? {}),
      });
      const metadataActual = current.metadata ?? {};
      const ocrActual = metadataActual.ocr ?? {};
      const ocrMetadataActual = ocrActual.metadata ?? {};

      const tipoDocumental = String(
        input.tipoDocumental ??
          metadataInput.tipoDocumental ??
          current.tipo_documental ??
          '',
      ).trim().toUpperCase();

      const clienteAbreviatura = String(
        metadataInput.clienteAbreviatura ??
          current.cliente_abreviatura ??
          'BBTI',
      ).trim().toUpperCase();

      const metadataNueva = {
        ...ocrMetadataActual,
        ...metadataInput,
        tipoDocumental,
        clienteAbreviatura,
      };

      // The canonical principal is locked before reading dependencies. Invoice association
      // takes the same lock, so it cannot validate a provider while this correction commits.
      let principalComercial: any = null;
      let proveedorComercial: any = null;
      if (esCorreccionPostConfirmacion && ['OC', 'OS'].includes(String(current.tipo_documental))) {
        if (!scope || ![scope.actorId, scope.workspaceId, scope.clienteDestinoId].every(v => Number.isSafeInteger(v) && v > 0)
          || scope.actorId !== usuarioId || scope.empresa !== current.cliente_abreviatura
          || clienteAbreviatura !== current.cliente_abreviatura || tipoDocumental !== current.tipo_documental) {
          this.throwDomainError('CORRECCION_COMERCIAL_NO_AUTORIZADA', 'La corrección no pertenece al contexto autorizado');
        }
        const principales = await tx`
          SELECT p.*, c.empresa_codigo, c.cliente_destino_id, c.expediente_v1_id,
                 c.estado AS contenedor_estado, c.tipo_contexto AS contenedor_tipo
          FROM documentos.documentos_operativos_principales p
          JOIN documentos.contenedores_operativos c ON c.id = p.contenedor_operativo_id
          WHERE p.documento_id = ${id}::bigint
          FOR UPDATE OF p, c
        `;
        if (principales.length !== 1) {
          this.throwDomainError('CORRECCION_COMERCIAL_CONTEXTO_INVALIDO', 'No se pudo resolver un único principal operativo para la OC/OS');
        }
        principalComercial = principales[0];
        const p = principalComercial;
        const relaciones = await tx`
          SELECT e.id FROM documentos.expedientes e
          JOIN documentos.expediente_documentos ed ON ed.expediente_id = e.id
          WHERE ed.documento_id = ${id}::bigint AND ed.es_principal = true
            AND e.id = ${p.expediente_v1_id}::bigint
            AND e.empresa_codigo = ${scope!.empresa}::text
            AND e.cliente_destino_id = ${scope!.clienteDestinoId}::bigint
          FOR SHARE OF e, ed
        `;
        if (p.estado !== 'activo' || !p.es_principal_activo || p.tipo_principal !== tipoDocumental
          || p.contenedor_estado !== 'activo' || p.contenedor_tipo !== 'expediente_v1' || p.empresa_codigo !== scope!.empresa
          || Number(p.cliente_destino_id) !== scope!.clienteDestinoId || relaciones.length !== 1) {
          this.throwDomainError('CORRECCION_COMERCIAL_CONTEXTO_INVALIDO', 'La OC/OS no tiene un contexto operativo activo y autorizado');
        }
        const rucs = ['rucEmisor', 'rucProveedor', 'ruc'].filter(k => metadataInput[k] != null)
          .map(k => String(metadataInput[k]).trim());
        if (new Set(rucs).size > 1) {
          this.throwDomainError('CORRECCION_COMERCIAL_PROVEEDOR_INVALIDO', 'Los RUC enviados son contradictorios');
        }
        const ruc = rucs[0] ?? String(current.ruc_emisor ?? '').trim();
        const proveedores = await tx`
          SELECT id, ruc, razon_social FROM core.proveedores WHERE ruc = ${ruc}::text FOR SHARE
        `;
        if (!/^\d{11}$/.test(ruc) || proveedores.length !== 1 || !proveedores[0].razon_social) {
          this.throwDomainError('CORRECCION_COMERCIAL_PROVEEDOR_INVALIDO', 'Seleccione un proveedor del catálogo institucional');
        }
        proveedorComercial = proveedores[0];
        Object.assign(metadataNueva, { rucEmisor: ruc, rucProveedor: ruc, ruc,
          proveedor: proveedorComercial.razon_social, proveedorNombre: proveedorComercial.razon_social,
          razonSocial: proveedorComercial.razon_social, razonSocialEmisor: proveedorComercial.razon_social });
        // Preserve invoice/provider compatibility across V2 and canonical legacy relations.
        // No financial snapshot, dependent provider, guide or NI is rewritten.
        const incompatibles = await tx`
          SELECT f.id FROM documentos.documentos f
          WHERE f.tipo_documental = 'FACTURA' AND f.estado <> 'anulado'
            AND (EXISTS (SELECT 1 FROM documentos.grupos_factura g
                 WHERE g.documento_operativo_principal_id = ${p.id}::bigint
                   AND g.factura_documento_id = f.id AND g.estado <> 'anulado')
              OR EXISTS (SELECT 1 FROM documentos.documento_relaciones r
                 WHERE (r.documento_origen_id = ${id}::bigint AND r.documento_destino_id = f.id)
                    OR (r.documento_destino_id = ${id}::bigint AND r.documento_origen_id = f.id)))
            AND NULLIF(btrim(f.ruc_emisor), '') IS DISTINCT FROM ${ruc}::text
          FOR SHARE OF f
        `;
        if (incompatibles.length) {
          this.throwDomainError('CORRECCION_COMERCIAL_FACTURAS_INCOMPATIBLES',
            'El proveedor solicitado no coincide con las facturas vinculadas. Revise sus dependencias antes de corregir la OC/OS');
        }
      }

      if (esCorreccionPostConfirmacion) {
        // Preserve own-property absence and explicit null; correction audit fields remain editable.
        const referencias = ['documentoBaseId', 'documentoPrincipalId', 'grupoFacturaId', 'resolucionDocumentoBase', 'expedienteId'];
        const conservar = (destino: Record<string, any>, original: Record<string, any>, keys: string[]) => {
          for (const key of keys) {
            if (Object.prototype.hasOwnProperty.call(original, key)) destino[key] = original[key];
            else delete destino[key];
          }
        };
        conservar(metadataNueva, ocrMetadataActual, referencias);
        for (const key of ['contextoCarga', 'contextoValidacion']) {
          const original = ocrMetadataActual[key];
          const corregido = metadataInput[key];
          if ((original && typeof original === 'object') || (corregido && typeof corregido === 'object')) {
            metadataNueva[key] = { ...(original ?? {}), ...(corregido ?? {}) };
            conservar(metadataNueva[key], original ?? {}, [...referencias, 'expedienteId']);
          }
        }
      }

      const claveDocumental =
        this.buildClaveDocumental(
          clienteAbreviatura,
          tipoDocumental,
          metadataNueva,
        ) ??
        metadataInput.claveDocumental ??
        current.clave_documental;

      metadataNueva.claveDocumental = claveDocumental;

      if (claveDocumental) {
        const duplicados = await tx`
          SELECT id, estado
          FROM documentos.documentos
          WHERE clave_documental = ${claveDocumental}::text
            AND id <> ${id}::integer
            AND COALESCE(estado, '') <> 'anulado'
          LIMIT 1
        `;

        if (duplicados[0]) {
          this.throwDomainError(
            'DOCUMENTO_DUPLICADO',
            `Ya existe un documento activo con la clave documental ${claveDocumental}`,
            {
              documentoId: id,
              documentoDuplicadoId: Number(duplicados[0].id),
              claveDocumental,
              suggestedAction: 'REVISAR_DUPLICADO_O_AGREGAR_VERSION',
            },
          );
        }
      }

      const numero =
        metadataNueva.numero ??
        metadataNueva.numeroOperacion ??
        metadataNueva.numeroConstancia ??
        current.numero ??
        null;

      const fechaEmision =
        metadataNueva.fechaEmision ??
        metadataNueva.fechaPago ??
        current.fecha_emision ??
        null;

      const razonSocialEmisor =
        metadataNueva.proveedor ??
        metadataNueva.proveedorNombre ??
        metadataNueva.razonSocial ??
        metadataNueva.razonSocialEmisor ??
        metadataNueva.beneficiario ??
        current.razon_social_emisor ??
        null;

      const rucEmisor =
        metadataNueva.rucEmisor ??
        metadataNueva.rucProveedor ??
        metadataNueva.ruc ??
        current.ruc_emisor ??
        null;

      if(esCorreccionPostConfirmacion){
        await exigirAdmisionDocumentoFinanciero(tx,id,String(current.tipo_documental));
        const consumed=await tx`SELECT id FROM bbti_nm.nm_reclamaciones_documentales WHERE documento_id=${id}::integer AND estado='CONSUMIDA'`;
        if(current.nm_contrato||consumed.length)exigirIdentidadVersionNm(current,{tipoDocumental,rucEmisor,serie:metadataNueva.serie??current.serie,numero,fechaEmision});
      }
      const montoTotal = metadataNueva.montoTotal ?? current.monto_total ?? null;
      const moneda = metadataNueva.moneda ?? current.moneda ?? null;

      const before = {
        tipoDocumental: current.tipo_documental ?? null,
        rucEmisor: current.ruc_emisor ?? null,
        razonSocialEmisor: current.razon_social_emisor ?? null,
        serie: current.serie ?? null,
        numero: current.numero ?? null,
        fechaEmision: current.fecha_emision ?? null,
        moneda: current.moneda ?? null,
        montoTotal: current.monto_total ?? null,
        claveDocumental: current.clave_documental ?? null,
      };

      const after = {
        tipoDocumental,
        rucEmisor,
        razonSocialEmisor,
        serie: metadataNueva.serie ?? null,
        numero,
        fechaEmision,
        moneda,
        montoTotal,
        claveDocumental,
      };

      const auditItem = {
        accion: esCorreccionPostConfirmacion
          ? 'DOCUMENTO_CONFIRMADO_CORREGIDO'
          : 'EDITADO_DOCUMENTO_MANUAL',
        origen,
        fecha: new Date().toISOString(),
        usuarioId: usuarioId ?? null,
        motivo: motivo || null,
        observacion: input.observacion ?? null,
        documentoId: id,
        ocrResultadoId: ocrObjetivo ? Number(ocrObjetivo.id) : null,
        claveAnterior: current.clave_documental ?? null,
        claveNueva: claveDocumental ?? null,
        before,
        after,
        ...(scope ? { requestId: scope.requestId ?? null, workspaceId: scope.workspaceId } : {}),
        ...(principalComercial ? { coherenciaComercial: {
          principalId: Number(principalComercial.id),
          before: { proveedorId: principalComercial.proveedor_id, ruc: principalComercial.ruc_proveedor,
            razonSocial: principalComercial.razon_social_proveedor },
          after: { proveedorId: Number(proveedorComercial.id), ruc: proveedorComercial.ruc,
            razonSocial: proveedorComercial.razon_social },
        } } : {}),
      };

      const metadataFinal = {
        ...metadataActual,
        ocr: {
          ...ocrActual,
          estado: 'confirmado',
          tipoDocumental,
          claveDocumental,
          metadata: metadataNueva,
          metadataSource: {
            ...(ocrActual.metadataSource ?? {}),
            ...Object.fromEntries(
              Object.keys(metadataInput).map((key) => [key, 'MANUAL']),
            ),
          },
          audit: [...(ocrActual.audit ?? []), auditItem],
        },
        correccionDocumento: auditItem,
        edicionManual: auditItem,
        tipoDocumental,
        claveDocumental,
      };

      const rows = await tx`
        UPDATE documentos.documentos
        SET
          cliente_abreviatura = ${clienteAbreviatura}::text,
          tipo_documental = ${tipoDocumental}::text,
          razon_social_emisor = NULLIF(${razonSocialEmisor ?? ""}::text, ''),
          serie = NULLIF(${metadataNueva.serie ?? ""}::text, ''),
          numero = NULLIF(${numero ?? ""}::text, ''),
          clave_documental = ${claveDocumental}::text,
          estado = COALESCE(estado, 'confirmado'),
          moneda = NULLIF(${moneda ?? ""}::text, ''),
          ruc_emisor = NULLIF(${rucEmisor ?? ""}::text, ''),
          fecha_emision = NULLIF(${fechaEmision ?? ""}::text, '')::date,
          monto_total = NULLIF(${montoTotal ?? ""}::text, '')::numeric,
          metadata = ${JSON.stringify(metadataFinal)}::text::jsonb,
          actualizado_en = now()
        WHERE id = ${id}::integer
        RETURNING *
      `;

      if (principalComercial && (Number(principalComercial.proveedor_id) !== Number(proveedorComercial.id)
        || principalComercial.ruc_proveedor !== proveedorComercial.ruc
        || principalComercial.razon_social_proveedor !== proveedorComercial.razon_social)) {
        await tx`
          UPDATE documentos.documentos_operativos_principales
          SET proveedor_id = ${proveedorComercial.id}::integer,
              ruc_proveedor = ${proveedorComercial.ruc}::text,
              razon_social_proveedor = ${proveedorComercial.razon_social}::text,
              actualizado_por = ${usuarioId!}::bigint, actualizado_en = now()
          WHERE id = ${principalComercial.id}::bigint
        `;
        await new AuditoriaOperativaV2Repository().registrarEdicion({
          accion: 'CORREGIR_PROVEEDOR_OC_OS', entidad: 'documento_operativo_principal',
          entidadId: principalComercial.id, descripcion: 'Corrección comercial atómica OC/OS V1/V2',
          empresaCodigo: scope!.empresa,
          usuario: { id: usuarioId, workspaceId: scope!.workspaceId, empresaCodigo: scope!.empresa, requestId: scope!.requestId },
          antes: auditItem.coherenciaComercial!.before, despues: auditItem.coherenciaComercial!.after,
        }, tx);
      }

      if (tipoDocumental === 'FACTURA') {
        await tx`
          INSERT INTO documentos.documentos_factura (
            documento_id,
            ruc_emisor,
            serie,
            numero,
            fecha_emision,
            total
          )
          VALUES (
            ${id}::integer,
            NULLIF(${rucEmisor ?? ""}::text, ''),
            NULLIF(${metadataNueva.serie ?? ""}::text, ''),
            NULLIF(${numero ?? ""}::text, ''),
            NULLIF(${fechaEmision ?? ""}::text, '')::date,
            NULLIF(${montoTotal ?? ""}::text, '')::numeric
          )
          ON CONFLICT (documento_id)
          DO UPDATE SET
            ruc_emisor = EXCLUDED.ruc_emisor,
            serie = EXCLUDED.serie,
            numero = EXCLUDED.numero,
            fecha_emision = EXCLUDED.fecha_emision,
            total = EXCLUDED.total
        `;
      }

      if (ocrObjetivo) {
        await tx`
          UPDATE documentos.ocr_resultados
          SET
            tipo_propuesto = ${tipoDocumental}::text,
            clave_documental = ${claveDocumental}::text,
            metadata = COALESCE(metadata, '{}'::jsonb)
              || jsonb_build_object(
                'estado', 'confirmado'::text,
                'tipoDocumental', ${tipoDocumental}::text,
                'tipoPropuesto', ${tipoDocumental}::text,
                'claveDocumental', ${claveDocumental}::text,
                'metadata', ${JSON.stringify(metadataNueva)}::text::jsonb,
                'correccionDocumento', ${JSON.stringify(auditItem)}::text::jsonb
              ),
            validado_por = COALESCE(${usuarioId ?? null}::integer, validado_por),
            validado_en = now()
          WHERE id = ${Number(ocrObjetivo.id)}::integer
            AND documento_id = ${id}::integer
        `;
      } else {
        await tx`
          UPDATE documentos.ocr_resultados
          SET
            tipo_propuesto = ${tipoDocumental}::text,
            clave_documental = ${claveDocumental}::text,
            metadata = COALESCE(metadata, '{}'::jsonb)
              || jsonb_build_object(
                'estado', 'confirmado'::text,
                'tipoDocumental', ${tipoDocumental}::text,
                'tipoPropuesto', ${tipoDocumental}::text,
                'claveDocumental', ${claveDocumental}::text,
                'metadata', ${JSON.stringify(metadataNueva)}::text::jsonb,
                'edicionManual', ${JSON.stringify(auditItem)}::text::jsonb
              )
          WHERE documento_id = ${id}::integer
            AND estado IN (
              'confirmado',
              'editado',
              'pendiente_validacion',
              'confirmado_como_version'
            )
        `;
      }

      return rows[0] ?? null;
    });
  }

  async createDocumentoRelacion(params: {
    documentoOrigenId: number;
    documentoDestinoId: number;
    tipoRelacion: string;
    metadata?: unknown;
  }) {
    const rows = await sql`
      INSERT INTO documentos.documento_relaciones (
        documento_origen_id,
        documento_destino_id,
        tipo_relacion,
        metadata
      )
      VALUES (
        ${params.documentoOrigenId},
        ${params.documentoDestinoId},
        ${params.tipoRelacion},
        ${JSON.stringify(params.metadata ?? {})}::jsonb
      )
      ON CONFLICT (
        documento_origen_id,
        documento_destino_id,
        tipo_relacion
      )
      DO UPDATE SET
        metadata = EXCLUDED.metadata
      RETURNING *
    `;

    return rows[0];
  }

  async findDocumentoRelaciones(documentoId: number) {
    return sql`
      SELECT
        r.id,
        r.documento_origen_id,
        r.documento_destino_id,
        r.tipo_relacion,
        r.metadata,
        r.creado_en,

        origen.tipo_documental AS origen_tipo,
        origen.serie AS origen_serie,
        origen.numero AS origen_numero,

        destino.tipo_documental AS destino_tipo,
        destino.serie AS destino_serie,
        destino.numero AS destino_numero
      FROM documentos.documento_relaciones r
      JOIN documentos.documentos origen
        ON origen.id = r.documento_origen_id
      JOIN documentos.documentos destino
        ON destino.id = r.documento_destino_id
      WHERE r.documento_origen_id = ${documentoId}
         OR r.documento_destino_id = ${documentoId}
      ORDER BY r.id DESC
    `;
  }

  async createExpedienteDesdeOcr(params: {
    ocrResultadoId: number;
    clienteDestinoId: number;
    empresaCodigo: string;
    codigoExpediente: string;
    descripcion?: string | null;
    metadata?: Record<string, any> | null;
    tipoRelacionPrincipal: string;
  }) {
    const ocrRows = await sql`
      SELECT *
      FROM documentos.ocr_resultados
      WHERE id = ${params.ocrResultadoId}
      LIMIT 1
    `;

    const ocr = ocrRows[0];

    if (!ocr) {
      return null;
    }

    const existingExpediente = await sql`
      SELECT *
      FROM documentos.expedientes
      WHERE codigo_expediente = ${params.codigoExpediente}
        AND empresa_codigo = ${params.empresaCodigo}
      LIMIT 1
    `;

    if (existingExpediente[0]) {
      return {
        expediente: existingExpediente[0],
        yaExistia: true,
        motivo: 'MISMO_CODIGO_EXPEDIENTE',
      };
    }

    const expedienteRows = await sql`
      INSERT INTO documentos.expedientes (
        cliente_destino_id,
        empresa_codigo,
        codigo_expediente,
        descripcion,
        metadata
      )
      VALUES (
        ${params.clienteDestinoId},
        ${params.empresaCodigo},
        ${params.codigoExpediente},
        ${params.descripcion ?? null},
        ${JSON.stringify(params.metadata ?? {})}::jsonb
      )
      RETURNING *
    `;

    const expediente = expedienteRows[0];

    if (ocr.documento_id) {
      await this.upsertExpedienteDocumento({
        expedienteId: expediente.id,
        documentoId: ocr.documento_id,
        tipoRelacion: params.tipoRelacionPrincipal,
        esPrincipal: true,
        orden: 1,
      });
    }

    return expediente;
  }

  async sugerirExpedienteParaOcr(id: number) {
    const ocrRows = await sql`
      SELECT *
      FROM documentos.ocr_resultados
      WHERE id = ${id}
      LIMIT 1
    `;

    const ocr = ocrRows[0];

    if (!ocr) {
      return null;
    }

    return {
      ocr,
      sugerencia: {
        accion: 'SELECCIONAR_EXPEDIENTE',
        motivo: 'EXPEDIENTE_ES_ENTIDAD_PRINCIPAL_Y_DEBE_SER_SELECCIONADO_O_RESUELTO_POR_UI',
        confidence: 0,
      },
    };
  }

  async vincularOcrAExpediente(params: {
    ocrResultadoId: number;
    expedienteId: number;
    tipoRelacion: string;
    esPrincipal?: boolean;
    orden?: number;
  }) {
    const ocrRows = await sql`
      SELECT *
      FROM documentos.ocr_resultados
      WHERE id = ${params.ocrResultadoId}
      LIMIT 1
    `;

    const ocr = ocrRows[0];

    if (!ocr) {
      return null;
    }

    if (params.esPrincipal) {
      await sql`
        UPDATE documentos.expediente_documentos
        SET es_principal = false
        WHERE expediente_id = ${params.expedienteId}
      `;
    }

    const vinculoExistente = await sql`
      SELECT expediente_id
      FROM documentos.expediente_documentos
      WHERE documento_id = ${ocr.documento_id}
        AND expediente_id <> ${params.expedienteId}
      LIMIT 1
    `;

    if (vinculoExistente[0]) {
      return {
        ocr,
        vinculo: null,
        yaVinculado: true,
        expedienteId: vinculoExistente[0].expediente_id,
      };
    }

    const vinculo = await this.upsertExpedienteDocumento({
      expedienteId: params.expedienteId,
      documentoId: ocr.documento_id,
      tipoRelacion: params.tipoRelacion,
      esPrincipal: params.esPrincipal ?? false,
      orden: params.orden ?? 0,
    });

    const ocrUpdatedRows = await sql`
      UPDATE documentos.ocr_resultados
      SET
        expediente_id = ${Number(params.expedienteId)}::bigint,
        vinculado_en = now(),
        metadata = COALESCE(metadata, '{}'::jsonb)
          || jsonb_build_object(
            'vinculoExpediente',
            jsonb_build_object(
              'expedienteId', ${Number(params.expedienteId)}::bigint,
              'documentoId', ${Number(ocr.documento_id)}::bigint,
              'tipoRelacion', ${String(params.tipoRelacion)}::text,
              'esPrincipal', ${Boolean(params.esPrincipal ?? false)}::boolean,
              'orden', ${Number(params.orden ?? 0)}::int,
              'vinculadoEn', now()
            )
          )
      WHERE id = ${Number(params.ocrResultadoId)}::bigint
      RETURNING *
    `;

    return {
      ocr: ocrUpdatedRows[0] ?? ocr,
      vinculo,
    };
  }

  async createDocumentoAlerta(params: {
    documentoId: number;
    tipoAlerta: string;
    mensaje?: string | null;
  }) {
    const rows = await sql`
      INSERT INTO documentos.documento_alertas (
        documento_id,
        tipo_alerta,
        mensaje
      )
      VALUES (
        ${params.documentoId},
        ${params.tipoAlerta},
        ${params.mensaje ?? null}
      )
      RETURNING *
    `;

    return rows[0];
  }

  async findDocumentoAlertas(documentoId: number) {
    return sql`
      SELECT *
      FROM documentos.documento_alertas
      WHERE documento_id = ${documentoId}
      ORDER BY creado_en DESC
    `;
  }

  async resolverDocumentoAlerta(params: {
    documentoId: number;
    alertaId: number;
  }) {
    const rows = await sql`
      UPDATE documentos.documento_alertas
      SET
        estado = 'resuelta',
        resuelto_en = now()
      WHERE id = ${params.alertaId}
        AND documento_id = ${params.documentoId}
      RETURNING *
    `;

    return rows[0] ?? null;
  }
  
  async rechazarOcrResultado(
    id: number,
    motivo: string,
    usuarioId?: number,
  ) {
    const motivoFinal: string = motivo?.trim() || 'Rechazado por usuario';
    const usuarioIdFinal: number | null = usuarioId ?? null;

    const rows = await sql`
      UPDATE documentos.ocr_resultados
      SET
        estado = 'rechazado',
        validado_en = now(),
        validado_por = ${usuarioIdFinal},
        metadata =
          jsonb_set(
            COALESCE(metadata, '{}'::jsonb),
            '{estado}',
            to_jsonb('rechazado'::text),
            true
          )
          || jsonb_build_object(
            'rechazo',
            jsonb_build_object(
              'fecha', now(),
              'motivo', ${motivoFinal}::text
            )
          )
      WHERE id = ${id}
      RETURNING *
    `;

    return rows[0] ?? null;
  }

  async editarOcrResultado(
    id: number,
    input: {
      tipoPropuesto?: string;
      metadata?: Record<string, any>;
      observacion?: string;
    },
    usuarioId?: number,
  ) {
    const currentRows = await sql`
      SELECT *
      FROM documentos.ocr_resultados
      WHERE id = ${id}::integer
      LIMIT 1
    `;

    const current = currentRows[0];

    if (!current) return null;

    const metadataActual = current.metadata?.metadata ?? {};

    const metadataNueva = this.limpiarCamposLegacyOcr({
      ...metadataActual,
      ...(input.metadata ?? {}),
    });

    const metadataSourceActual = current.metadata?.metadataSource ?? {};

    const metadataSourceNueva = {
      ...metadataSourceActual,
      ...Object.fromEntries(
        Object.keys(input.metadata ?? {}).map((key) => [key, 'MANUAL']),
      ),
    };

    const tipoPropuestoFinal =
      input.tipoPropuesto ??
      current.tipo_propuesto ??
      current.metadata?.tipoDocumental ??
      null;

    const clienteAbreviatura =
      current.metadata?.clienteAbreviatura ??
      current.metadata?.metadata?.clienteAbreviatura ??
      current.metadata?.cliente ??
      'BBTI';

    const claveDocumental =
      this.buildClaveDocumental(
        clienteAbreviatura,
        tipoPropuestoFinal,
        metadataNueva,
      ) ?? current.clave_documental;

    const metadataFinal = {
      ...current.metadata,
      estado: 'editado',
      tipoPropuesto: tipoPropuestoFinal,
      tipoDocumental: tipoPropuestoFinal,
      metadata: metadataNueva,
      metadataSource: metadataSourceNueva,
      claveDocumental,
      audit: [
        ...(current.metadata?.audit ?? []),
        {
          accion: 'EDITADO_MANUAL',
          fecha: new Date().toISOString(),
          usuarioId: usuarioId ?? null,
          observacion: input.observacion ?? null,
          cambios: input,
        },
      ],
    };

    const rows = await sql`
      UPDATE documentos.ocr_resultados
      SET
        estado = 'editado',
        tipo_propuesto = ${tipoPropuestoFinal},
        clave_documental = ${claveDocumental},
        metadata = ${JSON.stringify(metadataFinal)}::jsonb
      WHERE id = ${id}::integer
      RETURNING *
    `;

    return rows[0] ?? null;
  }

  private limpiarCamposLegacyOcr<T extends Record<string, any>>(metadata: T): T {
    const legacyKeys = new Set([
      'tipoCodigoExpediente',
      'codigoOp',
      'codigoCentroCosto',
    ]);

    const clean = (value: any): any => {
      if (Array.isArray(value)) {
        return value.map((item) => clean(item));
      }

      if (value && typeof value === 'object') {
        return Object.fromEntries(
          Object.entries(value)
            .filter(([key]) => !legacyKeys.has(key))
            .map(([key, item]) => [key, clean(item)]),
        );
      }

      return value;
    };

    return clean(metadata) as T;
  }

  private tipoRelacionParaExpediente(tipo: string | null): string {
    const tipoKey = String(tipo ?? '').trim().toUpperCase();

    if (tipoKey === 'OC') return 'principal_oc';
    if (tipoKey === 'OS') return 'principal_os';
    if (tipoKey === 'FACTURA') return 'principal_factura';
    if (tipoKey === 'GUIA' || tipoKey === 'GUIA_REMISION') return 'adjunto_guia';
    if (tipoKey === 'NOTA_INGRESO') return 'adjunto_nota_ingreso';
    if (tipoKey === 'RECIBO_HONORARIO') return 'adjunto_recibo_honorario';
    if (tipoKey === 'TRANSFERENCIA') return 'adjunto_transferencia';

    return 'adjunto_documento';
  }

  /**
   * El código de expediente detectado por OCR es solo una sugerencia.
   * El vínculo canónico y la promoción de principal se realizan únicamente
   * en confirmarOcrResultadoConExpedienteConExecutor(), después de la
   * confirmación humana.
   */
  private async vincularOcrAExpedienteExistente(params: {
    ocrResultadoId: number;
    documentoId: number | null;
    clienteAbreviatura?: string | null;
    codigoExpediente?: string | null;
    tipoPropuesto?: string | null;
  }) {
    void params;
    return null;
  }

  private async upsertExpedienteDocumento(params: {
    expedienteId: number;
    documentoId: number;
    tipoRelacion: string;
    esPrincipal: boolean;
    orden: number;
  }) {
    const updatedRows = await sql`
      UPDATE documentos.expediente_documentos
      SET
        tipo_relacion = ${params.tipoRelacion},
        es_principal = ${params.esPrincipal},
        orden = ${params.orden}
      WHERE expediente_id = ${params.expedienteId}
        AND documento_id = ${params.documentoId}
      RETURNING
        expediente_id,
        documento_id,
        tipo_relacion,
        es_principal,
        orden
    `;

    if (updatedRows[0]) {
      return updatedRows[0];
    }

    const insertedRows = await sql`
      INSERT INTO documentos.expediente_documentos (
        expediente_id,
        documento_id,
        tipo_relacion,
        es_principal,
        orden
      )
      SELECT
        ${params.expedienteId},
        ${params.documentoId},
        ${params.tipoRelacion},
        ${params.esPrincipal},
        ${params.orden}
      WHERE NOT EXISTS (
        SELECT 1
        FROM documentos.expediente_documentos
        WHERE expediente_id = ${params.expedienteId}
          AND documento_id = ${params.documentoId}
      )
      RETURNING
        expediente_id,
        documento_id,
        tipo_relacion,
        es_principal,
        orden
    `;

    return insertedRows[0] ?? null;
  }


  async crearValidacionManualFacturaConExecutor(
    tx: SqlExecutor,
    params: {
      documentoId: number;
      archivoId: number;
    },
  ) {
    // 2B: mismo mutex contractual que R2/R2.1.
    // La validación manual solo puede nacer sobre un archivo persistido
    // que siga perteneciendo al documento esperado.
    const archivos = await tx`
      SELECT id, documento_id, estado
      FROM documentos.documentos_archivos
      WHERE id = ${params.archivoId}::bigint
      FOR UPDATE
    `;

    const archivo = archivos[0];

    if (
      !archivo ||
      Number(archivo.documento_id) !== Number(params.documentoId)
    ) {
      this.throwDomainError(
        'MANUAL_ARCHIVO_DOCUMENTO_INVALIDO',
        'El archivo ya no pertenece al documento esperado.',
        {
          documentoId: params.documentoId,
          archivoId: params.archivoId,
        },
      );
    }

    if (
      ['duplicado_absorbido', 'anulado'].includes(String(archivo.estado))
    ) {
      this.throwDomainError(
        'MANUAL_ARCHIVO_NO_ELEGIBLE',
        'El archivo no admite validación manual.',
        {
          archivoId: params.archivoId,
          estado: archivo.estado,
        },
      );
    }

    const documentos = await tx`
      SELECT id, estado
      FROM documentos.documentos
      WHERE id = ${params.documentoId}::bigint
      FOR UPDATE
    `;

    const documento = documentos[0];

    if (
      !documento ||
      ['anulado', 'duplicado_versionado'].includes(String(documento.estado))
    ) {
      this.throwDomainError(
        'MANUAL_DOCUMENTO_NO_ELEGIBLE',
        'El documento no admite validación manual.',
        {
          documentoId: params.documentoId,
          estado: documento?.estado,
        },
      );
    }

    if (String(documento.estado) === 'confirmado') {
      this.throwDomainError(
        'MANUAL_DOCUMENTO_YA_CONFIRMADO',
        'El documento ya se encuentra confirmado.',
        {
          documentoId: params.documentoId,
        },
      );
    }

    // El archivo bloqueado actúa como mutex. Cualquier persistencia OCR R2
    // para este archivo debe esperar antes de llegar a esta lectura.
    const ocrExistentes = await tx`
      SELECT id, estado
      FROM documentos.ocr_resultados
      WHERE documento_id = ${params.documentoId}::bigint
        AND archivo_id = ${params.archivoId}::bigint
        AND estado IN ('pendiente_validacion', 'confirmado', 'editado')
      FOR UPDATE
    `;

    if (ocrExistentes.length > 0) {
      this.throwDomainError(
        'OCR_DISPONIBLE_PARA_VALIDACION',
        'Ya existe un resultado OCR disponible para validar.',
        {
          documentoId: params.documentoId,
          archivoId: params.archivoId,
          ocrResultadoIds: ocrExistentes.map((row) => Number(row.id)),
        },
      );
    }

    const rows = await tx`
      INSERT INTO documentos.ocr_resultados (
        archivo_id,
        documento_id,
        tipo_propuesto,
        estado,
        confidence,
        clave_documental,
        metadata
      )
      VALUES (
        ${params.archivoId}::bigint,
        ${params.documentoId}::bigint,
        'FACTURA',
        'pendiente_validacion',
        NULL,
        NULL,
        ${JSON.stringify({
          origenValidacion: 'manual_sin_ocr',
          metadata: {},
        })}::jsonb
      )
      RETURNING *
    `;

    return rows[0];
  }


  private async resolverDocumentoBaseConfirmacion(
    tx: SqlExecutor,
    input: {
      documentoBaseId?: number;
      grupoFacturaId?: number | null;
      origenObligacion?: 'ORDEN_PAGO';
      esPrincipal: boolean;
      tipoRelacion?: string;
      expedienteId: number;
    },
    principales: Array<Record<string, any>>,
  ): Promise<number | null> {
    const relacion = String(input.tipoRelacion ?? '').trim().toLowerCase();
    const esAdjunto = !input.esPrincipal && !relacion.startsWith('principal_');

    if (!esAdjunto) return null;

    if (input.origenObligacion === 'ORDEN_PAGO') {
      const solicitado =
        input.documentoBaseId == null ? null : Number(input.documentoBaseId);
      const grupoFacturaId =
        input.grupoFacturaId == null ? null : Number(input.grupoFacturaId);

      if (
        !Number.isSafeInteger(solicitado) ||
        !solicitado ||
        !Number.isSafeInteger(grupoFacturaId) ||
        !grupoFacturaId
      ) {
        this.throwDomainError(
          'DOCUMENTO_BASE_REQUERIDO',
          'La Orden de Pago requiere documento base y grupo financiero válidos.',
          { expedienteId: input.expedienteId },
        );
      }

      const opRows = await tx`
        SELECT dop.documento_id
        FROM documentos.grupos_factura gf
        JOIN documentos.documentos_operativos_principales dop
          ON dop.id = gf.documento_operativo_principal_id
        JOIN documentos.contenedores_operativos co
          ON co.id = dop.contenedor_operativo_id
        WHERE gf.id = ${grupoFacturaId}::bigint
          AND dop.documento_id = ${solicitado}::bigint
          AND co.expediente_v1_id = ${input.expedienteId}::bigint
          AND dop.estado = 'activo'
          AND UPPER(COALESCE(dop.tipo_principal, '')) = 'ORDEN_PAGO'
      `;

      if (opRows.length !== 1) {
        this.throwDomainError(
          'DOCUMENTO_BASE_INVALIDO',
          'El documento base no corresponde a la Orden de Pago activa del contexto.',
          {
            expedienteId: input.expedienteId,
            documentoBaseId: solicitado,
            grupoFacturaId,
          },
        );
      }

      return solicitado;
    }

    const activos = principales.filter((row) => {
      const id = Number(row.documento_id ?? row.documentoId ?? row.id);
      const tipo = String(
        row.tipo_documental ?? row.tipoDocumental ?? '',
      ).trim().toUpperCase();
      const esPrincipal =
        row.es_principal === true ||
        row.esPrincipal === true ||
        String(row.es_principal ?? row.esPrincipal ?? '').toLowerCase() === 't';

      return (
        Number.isInteger(id) &&
        id > 0 &&
        esPrincipal &&
        (tipo === 'OC' || tipo === 'OS')
      );
    });

    if (activos.length === 0) {
      this.throwDomainError(
        'DOCUMENTO_BASE_REQUERIDO',
        'El expediente no tiene una OC/OS principal activa para asociar el adjunto.',
        { expedienteId: input.expedienteId },
      );
    }

    const solicitado =
      input.documentoBaseId == null ? null : Number(input.documentoBaseId);

    if (activos.length > 1 && !solicitado) {
      this.throwDomainError(
        'DOCUMENTO_BASE_REQUERIDO_MULTIPLES_PRINCIPALES',
        'Selecciona la orden de compra o servicio a la que corresponde este documento.',
        {
          expedienteId: input.expedienteId,
          principalesDisponibles: activos.map((row) =>
            Number(row.documento_id ?? row.documentoId ?? row.id),
          ),
        },
      );
    }

    const resuelto =
      solicitado ??
      Number(
        activos[0].documento_id ??
          activos[0].documentoId ??
          activos[0].id,
      );

    const principal = activos.find(
      (row) =>
        Number(row.documento_id ?? row.documentoId ?? row.id) === resuelto,
    );

    if (!principal) {
      this.throwDomainError(
        'DOCUMENTO_BASE_INVALIDO',
        'El documento base no pertenece al expediente o no es una OC/OS principal activa.',
        {
          expedienteId: input.expedienteId,
          documentoBaseId: resuelto,
        },
      );
    }

    return resuelto;
  }


  private normalizarIdentidadEmisorConfirmacion(
    tipoDocumental: string,
    metadata: Record<string, any>,
  ) {
    const tipoKey = this.normalizarTipoDocumentalConfirmacion(tipoDocumental);

    if (tipoKey !== 'GUIA_REMISION') {
      return;
    }

    const rucEmisorFinal = this.cleanText(
      metadata.rucEmisor ?? metadata.ruc ?? metadata.rucProveedor,
    );

    if (!rucEmisorFinal) {
      return;
    }

    metadata.ruc = rucEmisorFinal;
    metadata.rucEmisor = rucEmisorFinal;
    metadata.rucProveedor = rucEmisorFinal;
  }


  private async completarProveedorDesdeCatalogoTx(
    tx: any,
    tipoDocumental: string,
    metadata: Record<string, any>,
    metadataSourceOverrides: Record<string, string>,
  ) {
    const tipoKey = String(tipoDocumental ?? '').trim().toUpperCase();

    if (!['FACTURA', 'OC', 'OS', 'GUIA_REMISION', 'RECIBO_HONORARIO'].includes(tipoKey)) {
      return;
    }

    const proveedorActual = this.cleanText(
      metadata.proveedor ?? metadata.razonSocial ?? metadata.razonSocialEmisor,
    );

    if (proveedorActual) {
      return;
    }

    const rucProveedor = this.cleanText(
      metadata.rucProveedor ?? metadata.rucEmisor ?? metadata.ruc,
    );

    if (!this.isValidRuc(rucProveedor)) {
      return;
    }

    const proveedor = await this.findProveedorCatalogoByRucTx(tx, rucProveedor);

    if (!proveedor?.razon_social) {
      return;
    }

    const razonSocial = String(proveedor.razon_social).trim();

    metadata.proveedor = razonSocial;
    metadata.razonSocial = razonSocial;
    metadata.razonSocialEmisor = razonSocial;

    if (proveedor.direccion) {
      metadata.direccionProveedor = proveedor.direccion;
    }

    if (proveedor.tipo_persona) {
      metadata.tipoPersonaProveedor = proveedor.tipo_persona;
    }

    metadata.proveedorOrigen = 'CATALOGO_PROVEEDORES';

    metadataSourceOverrides.proveedor = 'CATALOGO_PROVEEDORES';
    metadataSourceOverrides.razonSocial = 'CATALOGO_PROVEEDORES';
    metadataSourceOverrides.razonSocialEmisor = 'CATALOGO_PROVEEDORES';
    metadataSourceOverrides.direccionProveedor = 'CATALOGO_PROVEEDORES';
    metadataSourceOverrides.tipoPersonaProveedor = 'CATALOGO_PROVEEDORES';
    metadataSourceOverrides.proveedorOrigen = 'SISTEMA';
  }

  private async findProveedorCatalogoByRucTx(tx: any, ruc: string) {
    const rows = await tx`
      SELECT
        ruc,
        razon_social,
        direccion,
        tipo_persona
      FROM core.proveedores
      WHERE ruc = ${ruc}::text
      LIMIT 1
    `;

    return rows[0] ?? null;
  }

  private cleanText(value: any): string | null {
    if (value === null || value === undefined) return null;
    const text = String(value).trim();
    return text.length ? text : null;
  }

  private isValidRuc(value: any): value is string {
    const text = this.cleanText(value);
    return !!text && /^\d{11}$/.test(text);
  }


  private normalizarTipoDocumentalConfirmacion(tipo: string | null | undefined): string {
    const tipoKey = String(tipo ?? '').trim().toUpperCase();

    if (tipoKey === 'GUIA' || tipoKey === 'GUÍA') return 'GUIA_REMISION';

    return tipoKey;
  }

  private normalizarTipoRelacionConfirmacion(
    tipo: string,
    tipoRelacion?: string | null,
  ): string {
    const tipoFinal = this.normalizarTipoDocumentalConfirmacion(tipo);
    const tipoRelacionInput = String(tipoRelacion ?? '').trim();
    const tipoRelacionPorTipo = this.tipoRelacionParaExpediente(tipoFinal);

    if (tipoRelacionInput.startsWith('principal_') && tipoRelacionPorTipo.startsWith('principal_')) {
      return tipoRelacionPorTipo;
    }

    if (tipoRelacionInput) {
      return tipoRelacionInput;
    }

    return tipoRelacionPorTipo;
  }

  private validarMetadataConfirmacion(
    tipo: string,
    metadata: Record<string, any>,
  ) {
    const tipoKey = this.normalizarTipoDocumentalConfirmacion(tipo);
    const faltantes: string[] = [];
    const has = (key: string) => {
      const value = metadata[key];
      return value !== null && value !== undefined && String(value).trim() !== '';
    };
    const hasAny = (...keys: string[]) => keys.some((key) => has(key));

    if (!has('codigoExpediente')) faltantes.push('codigoExpediente');
    if (
      !has('fechaEmision') &&
      !(tipoKey === 'TRANSFERENCIA' && has('fechaPago'))
    ) {
      faltantes.push('fechaEmision');
    }

    if (tipoKey === 'OC' || tipoKey === 'OS') {
      if (!has('numero')) faltantes.push('numero');
      if (!hasAny('proveedor', 'razonSocial', 'razonSocialEmisor')) faltantes.push('proveedor');
      if (!hasAny('rucProveedor', 'rucEmisor', 'ruc')) faltantes.push('rucProveedor');
      if (!has('montoTotal')) faltantes.push('montoTotal');
    }

    if (tipoKey === 'FACTURA') {
      if (!has('serie')) faltantes.push('serie');
      if (!has('numero')) faltantes.push('numero');
      if (!hasAny('rucProveedor', 'rucEmisor', 'ruc')) faltantes.push('rucProveedor');
      if (!hasAny('proveedor', 'razonSocial', 'razonSocialEmisor')) faltantes.push('proveedor');
      if (!has('montoTotal')) faltantes.push('montoTotal');
    }

    if (tipoKey === 'GUIA_REMISION') {
      if (!has('serie')) faltantes.push('serie');
      if (!has('numero')) faltantes.push('numero');
      if (!hasAny('rucProveedor', 'rucEmisor', 'ruc')) faltantes.push('rucProveedor');
      if (!hasAny('proveedor', 'razonSocial', 'razonSocialEmisor')) faltantes.push('proveedor');
    }

    if (faltantes.length) {
      this.throwDomainError(
        'OCR_VALIDACION_INVALIDA',
        `Faltan campos obligatorios para confirmar ${tipoKey}: ${faltantes.join(', ')}`,
        { tipoDocumental: tipoKey, faltantes },
      );
    }
  }

  private throwDomainError(code: string, message: string, details?: any): never {
    const error = new Error(message) as Error & { code?: string; details?: any };
    error.code = code;
    error.details = details ?? null;
    throw error;
  }

  private buildClaveDocumental(cliente: string, tipo: string | null, metadata: Record<string, any>) {
    return buildClaveDocumental(cliente, tipo, metadata);
  }

}
