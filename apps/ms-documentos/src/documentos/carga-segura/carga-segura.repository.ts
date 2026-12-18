import { estadoRecuperacionNm } from './nm-recuperacion';
import { Injectable } from '@nestjs/common';
import { sql } from '@documental/database';

import { CARGA_SEGURA_R2_FINGERPRINT_VERSION, CARGA_SEGURA_FINGERPRINT_VERSION } from './carga-segura.constants';
import type {
  CargaSeguraOperacionRow,
  ReservaCargaSeguraResult,
  ReservarCargaSeguraInput,
} from './carga-segura.types';

const MAX_RESERVATION_ATTEMPTS = 2;

@Injectable()
export class CargaSeguraRepository {
  async listarPrincipalesAlmacenNm(c: import('../tmp/tmp.repository').TmpConnection, input: {
    actorId: number; workspaceId: number; empresaCodigo: string; clienteDestinoId: number;
    texto: string; offset: number; limit: number;
  }) {
    const term = input.texto ? `%${input.texto}%` : null;
    return c`
      SELECT p.id AS "principalId", p.documento_id AS "documentoBaseId", co.expediente_v1_id AS "expedienteId",
        co.empresa_codigo AS empresa, e.codigo_expediente AS "codigoExpediente", p.tipo_principal AS tipo,
        d.numero, d.razon_social_emisor AS proveedor, d.ruc_emisor AS ruc,
        f.id AS "archivoId"
      FROM documentos.documentos_operativos_principales p
      JOIN documentos.contenedores_operativos co ON co.id=p.contenedor_operativo_id
      JOIN documentos.expedientes e ON e.id=co.expediente_v1_id
      JOIN documentos.documentos d ON d.id=p.documento_id
      LEFT JOIN documentos.documentos_archivos f ON f.documento_id=d.id AND f.es_version_actual
      WHERE p.estado='activo' AND p.es_principal_activo AND p.tipo_principal IN ('OC','OS')
        AND co.estado='activo' AND d.estado='confirmado'
        AND co.empresa_codigo=${input.empresaCodigo} AND co.cliente_destino_id=${input.clienteDestinoId}::integer
        AND e.empresa_codigo=co.empresa_codigo AND e.cliente_destino_id=co.cliente_destino_id
        AND EXISTS (SELECT 1 FROM auth.usuario_workspaces w JOIN core.sistemas s ON s.id=w.sistema_id
          WHERE w.id=${input.workspaceId}::integer AND w.usuario_id=${input.actorId}::integer
            AND w.empresa_codigo=co.empresa_codigo AND w.cliente_destino_id=co.cliente_destino_id
            AND w.estado='activo' AND s.codigo='DOCUMENTAL' AND s.estado='activo'
            AND (w.vigencia_desde IS NULL OR w.vigencia_desde<=current_date)
            AND (w.vigencia_hasta IS NULL OR w.vigencia_hasta>=current_date))
        AND (${term}::text IS NULL OR d.numero ILIKE ${term} OR d.serie ILIKE ${term}
          OR d.razon_social_emisor ILIKE ${term} OR d.ruc_emisor ILIKE ${term} OR e.codigo_expediente ILIKE ${term})
      ORDER BY p.id DESC LIMIT ${input.limit} OFFSET ${input.offset}
    `;
  }
  /** Call only inside the caller's short transaction on its reserved connection.
   * Effective actor is checked by SQL; the returned original operation is never rewritten.
   * This adapter is not the HTTP/PUT orchestrator and must not map an action to RESERVED.
   */
  async reservarAlmacenNm(
    connection: import('../tmp/tmp.repository').TmpConnection,
    input: import('./carga-segura.types').NmAlmacenReserva,
    efectivo: { actorId: number; workspaceId: number },
  ): Promise<{ accion: import('./carga-segura.types').NmAlmacenAccion; operacion: CargaSeguraOperacionRow }> {
    if (![efectivo.actorId, efectivo.workspaceId, input.principalId].every(v => Number.isSafeInteger(v) && v > 0)) {
      throw new Error('NM_RESERVA_ACTOR_O_PRINCIPAL_INVALIDO');
    }
    // @documental/database + Drizzle uses transparent JSONB serializers: pass JSON text.
    const rows = await connection`
      WITH llamada AS MATERIALIZED (
        SELECT bbti_nm.nm_almacen_reservar(${JSON.stringify(input)}::jsonb,
          ${efectivo.actorId}::integer,${efectivo.workspaceId}::integer) AS resultado
      )
      SELECT resultado->>'accion' AS accion,resultado#>>'{operacion,id}' AS id FROM llamada
    `;
    const action = rows[0]?.accion;
    const acciones: import('./carga-segura.types').NmAlmacenAccion[] = [
      'RECUPERAR','CANCELADA','CONSULTAR_VINCULAR','RECUPERAR_DOCUMENTO',
      'CONCILIAR_SIN_PUT','CONTINUAR_MISMA_OPERACION',
    ];
    if (typeof action !== 'string' || !acciones.includes(action as import('./carga-segura.types').NmAlmacenAccion)) {
      throw new Error('NM_RESERVA_RESULTADO_NO_RECONOCIDO');
    }
    const id = this.requiredSafeInteger(rows[0]?.id, 'operacionId');
    // A separate statement on the SAME transaction sees the SPI writes of the function.
    // selection() constructs a query fragment only; it does not execute the global pool.
    const selected = await connection`SELECT ${this.selection()} FROM documentos.carga_operaciones WHERE id=${id}::bigint`;
    const operacion = this.first(selected);
    if (!operacion || !operacion.nmContextoAlmacen) throw new Error('NM_RESERVA_OPERACION_NO_ACREDITADA');
    return { accion: action as import('./carga-segura.types').NmAlmacenAccion, operacion };
  }

  async contextoAlmacenNm(c: import('../tmp/tmp.repository').TmpConnection, command: import('./carga-segura.types').CargaSeguraCommand): Promise<Record<string, any>> {
    const rows = await c`SELECT p.id FROM documentos.documentos_operativos_principales p
      JOIN documentos.contenedores_operativos co ON co.id=p.contenedor_operativo_id
      WHERE p.documento_id=${command.documentoBaseId ?? null}::bigint AND p.estado='activo' AND p.es_principal_activo
        AND p.tipo_principal IN ('OC','OS') AND co.estado='activo'
        AND co.empresa_codigo=${command.empresaCodigo} AND co.cliente_destino_id=${command.clienteDestinoId}::integer
        AND co.expediente_v1_id=${command.expedienteId}::bigint
        AND (${command.grupoFacturaId ?? null}::bigint IS NULL OR EXISTS(SELECT FROM documentos.grupos_factura g
          WHERE g.id=${command.grupoFacturaId ?? null}::bigint AND g.documento_operativo_principal_id=p.id AND g.estado<>'anulado'))`;
    if (rows.length!==1) throw new Error('NM_CONTEXTO_SOLICITADO_INCOMPATIBLE');
    const [r]=await c`SELECT bbti_nm.nm_actor_contexto(${command.actorId}::integer,${command.workspaceId}::integer,${rows[0].id}::bigint) AS contexto`;
    if(command.tipoDocumental==='NOTA_INGRESO'){
      if(command.recepcionIntencion==='OTRA_RECEPCION'||!Number.isSafeInteger(command.grupoFacturaId)||Number(command.grupoFacturaId)<=0)
        throw new Error('NM_NI_REQUIERE_GRUPO_EXPLICITO');
      const guias=await c`SELECT m.id FROM documentos.grupo_factura_documentos m
        JOIN documentos.documentos d ON d.id=m.documento_id
        WHERE m.grupo_factura_id=${Number(command.grupoFacturaId)}::bigint AND m.documento_id=${command.guiaDocumentoId??null}::integer
          AND m.estado='activo' AND m.tipo_relacion='adjunto_guia' AND d.tipo_documental='GUIA_REMISION' AND d.estado='confirmado'
          AND bbti_nm.nm_documento_en_principal(d.id,${rows[0].id}::bigint)`;
      if(guias.length!==1)throw new Error('NM_GUIA_NO_PERTENECE_AL_GRUPO_SOLICITADO');
    }
    return r.contexto;
  }

  async listarPendientesAlmacenNm(
    c: import('../tmp/tmp.repository').TmpConnection,
    input: {
      expedienteId: number;
      documentoBaseId: number;
      grupoFacturaId: number | null;
      guiaDocumentoId: number | null;
      empresaCodigo: string;
      clienteDestinoId: number;
      actorId: number;
      workspaceId: number;
    },
  ) {
    const principales = await c`
      SELECT p.id
      FROM documentos.documentos_operativos_principales p
      JOIN documentos.contenedores_operativos co
        ON co.id=p.contenedor_operativo_id
      WHERE p.documento_id=${input.documentoBaseId}::bigint
        AND p.estado='activo'
        AND p.es_principal_activo
        AND p.tipo_principal IN ('OC','OS')
        AND co.estado='activo'
        AND co.empresa_codigo=${input.empresaCodigo}
        AND co.cliente_destino_id=${input.clienteDestinoId}::integer
        AND co.expediente_v1_id=${input.expedienteId}::bigint
    `;

    if (principales.length !== 1)
      throw new Error('NM_CONTEXTO_SOLICITADO_INCOMPATIBLE');

    const principalId = String(principales[0].id);

    const [autorizacion] = await c`
      SELECT bbti_nm.nm_actor_contexto(
        ${input.actorId}::integer,
        ${input.workspaceId}::integer,
        ${principalId}::bigint
      ) AS contexto
    `;

    const contexto = autorizacion?.contexto;

    if (!contexto ||
        String(contexto.principalId) !== principalId ||
        String(contexto.empresa) !== input.empresaCodigo ||
        Number(contexto.clienteId) !== input.clienteDestinoId ||
        Number(contexto.expedienteId) !== input.expedienteId ||
        Number(contexto.documentoBaseId) !== input.documentoBaseId)
      throw new Error('NM_CONTEXTO_SOLICITADO_INCOMPATIBLE');

    if (input.grupoFacturaId !== null) {
      const grupos = await c`
        SELECT g.id
        FROM documentos.grupos_factura g
        WHERE g.id=${input.grupoFacturaId}::bigint
          AND g.documento_operativo_principal_id=${principalId}::bigint
          AND g.estado<>'anulado'
      `;
      if (grupos.length !== 1)
        throw new Error('NM_GRUPO_SOLICITADO_FUERA_DE_CONTEXTO');
    }

    if (input.guiaDocumentoId !== null) {
      const guias = await c`
        SELECT d.id
        FROM documentos.documentos d
        JOIN documentos.grupo_factura_documentos gd
          ON gd.documento_id=d.id
        WHERE d.id=${input.guiaDocumentoId}::integer
          AND d.tipo_documental='GUIA_REMISION'
          AND d.estado='confirmado'
          AND gd.grupo_factura_id=${input.grupoFacturaId}::bigint
          AND gd.estado='activo'
          AND gd.tipo_relacion='adjunto_guia'
          AND bbti_nm.nm_documento_en_principal(
            d.id,${principalId}::bigint
          )
      `;
      if (guias.length !== 1)
        throw new Error('NM_NI_REQUIERE_GUIA_CONFIRMADA');
    }

    const tipo = input.guiaDocumentoId === null
      ? 'GUIA_REMISION' : 'NOTA_INGRESO';

    const rows = await c`
      SELECT
        x.metadata AS "metadataRecuperacion",
        (SELECT d.estado FROM documentos.documentos d WHERE d.id=x.documento_id) AS "documentoEstado",
        (SELECT coalesce(jsonb_agg(jsonb_build_object('id',o.id,'estado',o.estado,'metadata',o.metadata) ORDER BY o.id DESC),'[]'::jsonb)
          FROM documentos.ocr_resultados o WHERE o.documento_id=x.documento_id AND o.archivo_id=x.archivo_id) AS "ocrRecuperacion",
        x.id AS "operacionId",
        x.documento_id AS "documentoId",
        x.archivo_id AS "archivoId",
        x.actor_id AS "actorOriginalId",
        x.nm_revision_recuperacion AS revision,
        x.nombre_archivo_original AS "nombreArchivo",
        x.iniciada_en AS "iniciadaEn",
        x.estado AS "estadoTransporte",
        x.requiere_reconciliacion AS "requiereReconciliacion",
        x.nm_contexto_almacen->>'grupoOrigenId' AS "grupoFacturaId",
        x.nm_contexto_almacen->>'guiaDocumentoId' AS "guiaDocumentoId",
        x.nm_contexto_almacen->>'tipoDocumental' AS "tipoDocumental"
      FROM documentos.carga_operaciones x
      WHERE x.operacion_tipo='carga_segura'
        AND x.nm_equivalencia_vigente
        AND x.nm_contexto_almacen IS NOT NULL
        AND x.empresa_codigo=${input.empresaCodigo}
        AND x.cliente_destino_id=${input.clienteDestinoId}::integer
        AND x.expediente_id=${input.expedienteId}::bigint
        AND x.nm_contexto_almacen->>'principalId'=${principalId}
        AND x.nm_contexto_almacen->>'tipoDocumental'=${tipo}
        AND NULLIF(x.metadata#>'{nmConfirmacion,resultado}','null'::jsonb) IS NULL
        AND (
          (
            ${tipo}='GUIA_REMISION'
            AND (
              ${input.grupoFacturaId}::bigint IS NULL
              OR x.nm_contexto_almacen->>'grupoOrigenId'
                =${input.grupoFacturaId === null ? null : String(input.grupoFacturaId)}
            )
          )
          OR (
            ${tipo}='NOTA_INGRESO'
            AND x.nm_contexto_almacen->>'guiaDocumentoId'
              =${input.guiaDocumentoId === null ? null : String(input.guiaDocumentoId)}
          )
        )
      ORDER BY x.iniciada_en, x.id
    `;

    return rows.map(({metadataRecuperacion,ocrRecuperacion,...row}) => {
      const recuperacion=estadoRecuperacionNm({documentoId:row.documentoId,archivoId:row.archivoId,documentoEstado:row.documentoEstado,
        metadata:metadataRecuperacion,ocr:ocrRecuperacion,requiereReconciliacion:row.requiereReconciliacion});
      return {...row,recuperacion,tieneBorrador:recuperacion.tieneBorrador,
      estadoRecuperacion:recuperacion.requiereConciliacion?'REQUIERE_CONCILIACION':!row.documentoId||!row.archivoId?'SIN_DOCUMENTO_ACREDITADO':Array.isArray(ocrRecuperacion)&&ocrRecuperacion.length?'CON_OCR_REGISTRADO':'SIN_OCR_REGISTRADO',
      operacionId: this.requiredSafeInteger(row.operacionId,'operacionId'),
      documentoId: this.nullableSafeInteger(row.documentoId,'documentoId'),
      archivoId: this.nullableSafeInteger(row.archivoId,'archivoId'),
      actorOriginalId: this.requiredSafeInteger(row.actorOriginalId,'actorOriginalId'),
      grupoFacturaId: this.requiredSafeInteger(row.grupoFacturaId,'grupoFacturaId'),
      guiaDocumentoId: this.nullableSafeInteger(row.guiaDocumentoId,'guiaDocumentoId'),
      revision: this.revisionNm(row.revision),
    };});
  }

  async leerAlmacenNm(c: import('../tmp/tmp.repository').TmpConnection,id:number,efectivo:{actorId:number;workspaceId:number}):Promise<CargaSeguraOperacionRow> {
    const rows=await c`SELECT ${this.selection()} FROM documentos.carga_operaciones WHERE id=${id}::bigint AND nm_contexto_almacen IS NOT NULL`;
    const row=this.first(rows);
    if(!row || !row.nmContextoAlmacen)throw new Error('NM_OPERACION_NO_COMPARTIDA');
    await c`SELECT bbti_nm.nm_actor_contexto(${efectivo.actorId}::integer,${efectivo.workspaceId}::integer,${String(row.nmContextoAlmacen.principalId)}::bigint)`;
    return row;
  }

  async reclamarNiNm(c: import('../tmp/tmp.repository').TmpConnection, input:{guiaId:number;principalId:number;contexto:Record<string,any>;fingerprint:string;actorId:number;workspaceId:number;requestId:string}):Promise<string> {
    const existing=await c`SELECT id,cancelacion_intento FROM bbti_nm.nm_reclamaciones_documentales
      WHERE tipo='NOTA_INGRESO' AND guia_documento_id=${input.guiaId}::integer AND principal_id=${input.principalId}::bigint
        AND estado IN ('ACTIVA','CONSUMIDA')`;
    if(existing.length>1 || existing[0]?.cancelacion_intento)throw new Error('NM_RECLAMACION_NO_DISPONIBLE');
    if(existing.length){
      // The SQL helper owns context -> guide -> claim ordering; never lock the claim first.
      const [locked]=await c`SELECT id,estado,cancelacion_intento FROM bbti_nm.nm_r4_bloquear_reclamacion(${String(existing[0].id)}::uuid)`;
      if(!locked || !['ACTIVA','CONSUMIDA'].includes(String(locked.estado)) || locked.cancelacion_intento)
        throw new Error('NM_RECLAMACION_NO_DISPONIBLE');
      return String(locked.id);
    }
    const [r]=await c`SELECT id FROM bbti_nm.nm_r4_crear_reclamacion(gen_random_uuid(),'NOTA_INGRESO',NULL,
      ${input.guiaId}::integer,${input.principalId}::bigint,${JSON.stringify(input.contexto)}::jsonb,
      ${input.fingerprint},NULL,NULL,${input.actorId}::bigint,${input.workspaceId}::integer,${input.requestId})`;
    return String(r.id);
  }

  async vincularNiNm(c:import('../tmp/tmp.repository').TmpConnection,id:string,cargaId:number,actor:{actorId:number;workspaceId:number;requestId:string|null}):Promise<void>{
    await c`SELECT bbti_nm.nm_r4_vincular_carga(${id}::uuid,${cargaId}::bigint,${actor.actorId}::bigint,${actor.workspaceId}::integer,${actor.requestId})`;
    const rows=await c`UPDATE documentos.carga_operaciones SET metadata=metadata||jsonb_build_object('nmReclamacionId',${id}::text)
      WHERE id=${cargaId}::bigint AND nm_contexto_almacen IS NOT NULL
        AND (metadata->>'nmReclamacionId' IS NULL OR metadata->>'nmReclamacionId'=${id}) RETURNING id`;
    if(rows.length!==1)throw new Error('NM_RECLAMACION_CARGA_CONFLICTO');
  }

  async reservar(
    input: ReservarCargaSeguraInput,
  ): Promise<ReservaCargaSeguraResult> {
    for (let attempt = 1; attempt <= MAX_RESERVATION_ATTEMPTS; attempt += 1) {
      const inserted = await this.insertarReserva(input);

      if (inserted) {
        return {
          kind: 'RESERVED',
          operacion: inserted,
        };
      }

      const byIdempotency = await this.buscarPorIdempotencia(input);

      if (byIdempotency) {
        return {
          kind:
            this.fingerprintMatches(byIdempotency, input)
              ? 'REPLAYED'
              : 'IDEMPOTENCY_CONFLICT',
          operacion: byIdempotency,
        };
      }

      const byHash = await this.buscarPorHashBloqueante(
        input.workspaceId,
        input.empresaCodigo,
        input.hashSha256,
      );

      if (byHash) {
        return {
          kind: 'DUPLICATE',
          operacion: byHash,
        };
      }
    }

    throw new Error(
      'No fue posible clasificar la reserva concurrente de carga segura',
    );
  }

  private fingerprintMatches(row: CargaSeguraOperacionRow, input: ReservarCargaSeguraInput): boolean {
    if (row.fingerprintVersion === CARGA_SEGURA_FINGERPRINT_VERSION) {
      return row.payloadFingerprint === (input.legacyPayloadFingerprint ?? input.payloadFingerprint);
    }
    return row.fingerprintVersion === CARGA_SEGURA_R2_FINGERPRINT_VERSION &&
      input.fingerprintVersion === CARGA_SEGURA_R2_FINGERPRINT_VERSION &&
      row.payloadFingerprint === input.payloadFingerprint;
  }

  /** P3: claim CAS durable; caller holds lockedBounded session and uses transaction(). */
  async marcarPutStartedProtegidoR2(
    connection: import('../tmp/tmp.repository').TmpConnection,
    input: {
      operacionId: number; workspaceId: number; empresaCodigo: string;
      clienteDestinoId: number; expedienteId: number; actorId: number;
      grupoFacturaId: number; documentoBaseId: number;
      canalIngreso: 'ALMACEN_LEGACY_UPLOAD_GUIA' | 'ALMACEN_LEGACY_UPLOAD_NOTA_INGRESO';
      fencingToken: string; attempt: number; storageBucket: string; storageKey: string;
    },
  ): Promise<boolean> {
    const ids = [input.operacionId, input.workspaceId, input.clienteDestinoId,
      input.expedienteId, input.actorId, input.grupoFacturaId, input.documentoBaseId,
      input.attempt];
    if (ids.some(v => !Number.isSafeInteger(v) || v <= 0) ||
      !input.empresaCodigo || !input.fencingToken || !input.storageBucket ||
      !input.storageKey || !['ALMACEN_LEGACY_UPLOAD_GUIA',
        'ALMACEN_LEGACY_UPLOAD_NOTA_INGRESO'].includes(input.canalIngreso)) {
      throw new Error('P3_CAS_INPUT_INVALID');
    }
    const rows = await connection`
      UPDATE documentos.carga_operaciones
      SET metadata = jsonb_set(metadata, '{r2RecoveryV1}',
            (metadata->'r2RecoveryV1') || jsonb_build_object(
              'phase', 'PUT_STARTED', 'storageBucket', ${input.storageBucket}::text,
              'storageKey', ${input.storageKey}::text), false),
          storage_provider = 'r2', storage_bucket = ${input.storageBucket}::text,
          storage_key = ${input.storageKey}::text, actualizado_en = now()
      WHERE id = ${input.operacionId}::bigint AND operacion_tipo = 'carga_segura'
        AND workspace_id = ${input.workspaceId}::integer
        AND empresa_codigo = ${input.empresaCodigo}::text
        AND cliente_destino_id = ${input.clienteDestinoId}::bigint
        AND expediente_id = ${input.expedienteId}::bigint
        AND actor_id = ${input.actorId}::bigint
        AND canal_ingreso = ${input.canalIngreso}::text
        AND estado = 'iniciada' AND NOT requiere_reconciliacion
        AND expira_en > now()
        AND documento_id IS NULL AND archivo_id IS NULL
        AND storage_key IS NULL
        AND metadata->'r2IdentityV2'->>'version' = '2'
        AND metadata->'r2IdentityV2'->>'workspaceId' = ${String(input.workspaceId)}::text
        AND metadata->'r2IdentityV2'->>'empresaCodigo' = ${input.empresaCodigo}::text
        AND metadata->'r2IdentityV2'->>'clienteDestinoId' = ${String(input.clienteDestinoId)}::text
        AND metadata->'r2IdentityV2'->>'expedienteId' = ${String(input.expedienteId)}::text
        AND metadata->'r2IdentityV2'->>'actorId' = ${String(input.actorId)}::text
        AND metadata->'r2IdentityV2'->>'grupoFacturaId' = ${String(input.grupoFacturaId)}::text
        AND metadata->'r2IdentityV2'->>'documentoBaseId' = ${String(input.documentoBaseId)}::text
        AND metadata->'r2RecoveryV1'->>'version' = '1'
        AND metadata->'r2RecoveryV1'->>'phase' = 'PRE_PUT'
        AND metadata->'r2RecoveryV1'->>'attempt' = ${String(input.attempt)}::text
        AND metadata->'r2RecoveryV1'->>'fencingToken' = ${input.fencingToken}::text
        AND NOT (metadata->'r2RecoveryV1' ? 'storageBucket')
        AND NOT (metadata->'r2RecoveryV1' ? 'storageKey')
      RETURNING id
    `;
    return rows.length === 1;
  }

  /** No automatic retry eligibility is inferred from a resolution failure. */
  async marcarFalloPrePutProtegidoR2(
    connection: import('../tmp/tmp.repository').TmpConnection,
    input: { operacionId: number; workspaceId: number; empresaCodigo: string;
      fencingToken: string; attempt: number },
  ): Promise<boolean> {
    if ([input.operacionId, input.workspaceId, input.attempt].some(v =>
      !Number.isSafeInteger(v) || v <= 0) || !input.empresaCodigo || !input.fencingToken) {
      throw new Error('P3_FENCING_INPUT_INVALID');
    }
    const rows = await connection`
      UPDATE documentos.carga_operaciones
      SET estado = 'fallida', fallida_en = now(), actualizado_en = now(),
          error_codigo = 'CARGA_SEGURA_R2_RESOLUCION_FALLIDA',
          error_detalle = 'P3_PRE_PUT_RESOLUTION_FAILED',
          metadata = jsonb_set(metadata, '{r2RecoveryV1}',
            (metadata->'r2RecoveryV1') || jsonb_build_object('retryEligible', false), false)
      WHERE id = ${input.operacionId}::bigint
        AND operacion_tipo = 'carga_segura'
        AND workspace_id = ${input.workspaceId}::integer
        AND empresa_codigo = ${input.empresaCodigo}::text
        AND canal_ingreso IN ('ALMACEN_LEGACY_UPLOAD_GUIA', 'ALMACEN_LEGACY_UPLOAD_NOTA_INGRESO')
        AND estado = 'iniciada' AND NOT requiere_reconciliacion
        AND documento_id IS NULL AND archivo_id IS NULL
        AND storage_provider IS NULL AND storage_bucket IS NULL AND storage_key IS NULL
        AND metadata->'r2RecoveryV1'->>'version' = '1'
        AND metadata->'r2RecoveryV1'->>'phase' = 'PRE_PUT'
        AND metadata->'r2RecoveryV1'->>'fencingToken' = ${input.fencingToken}::text
        AND metadata->'r2RecoveryV1'->>'attempt' = ${String(input.attempt)}::text
        AND NOT (metadata->'r2RecoveryV1' ? 'storageBucket')
        AND NOT (metadata->'r2RecoveryV1' ? 'storageKey')
      RETURNING id
    `;
    return rows.length === 1;
  }

  /** Completed economic replay is read-only and must prove the same active association. */
  async buscarReplayEconomico(input:{workspaceId:number;actorId:number;empresaCodigo:string;clienteDestinoId:number|null;
    expedienteId:number|null;grupoFacturaId?:number|null;idempotencyKey:string;fingerprint:string;hash:string;canalIngreso:string}):Promise<CargaSeguraOperacionRow|null>{
    const rows=await sql`SELECT ${this.selection()} FROM documentos.carga_operaciones o
      WHERE workspace_id=${input.workspaceId} AND actor_id=${input.actorId} AND empresa_codigo=${input.empresaCodigo}
        AND cliente_destino_id IS NOT DISTINCT FROM ${input.clienteDestinoId}::integer
        AND expediente_id IS NOT DISTINCT FROM ${input.expedienteId}::bigint
        AND idempotency_key=${input.idempotencyKey} AND payload_fingerprint=${input.fingerprint}
        AND hash_sha256=${input.hash} AND canal_ingreso=${input.canalIngreso}
        AND operacion_tipo='carga_segura' AND estado='completada' AND NOT requiere_reconciliacion
        AND EXISTS(SELECT 1 FROM documentos.grupo_factura_documentos m WHERE m.documento_id=o.documento_id
          AND m.grupo_factura_id=${input.grupoFacturaId??null}::bigint AND m.estado='activo'
          AND m.tipo_relacion IN ('adjunto_transferencia','adjunto_detraccion'))`;
    return rows.length===1?this.first(rows):null;
  }

  async buscarPorId(id: number): Promise<CargaSeguraOperacionRow | null> {
    const rows = await sql`
      SELECT
        ${this.selection()}
      FROM documentos.carga_operaciones
      WHERE id = ${id}::bigint AND canal_ingreso<>'VERSION_CANDIDATA'
      LIMIT 1
    `;

    return this.first(rows);
  }

  private async insertarReserva(
    input: ReservarCargaSeguraInput,
  ): Promise<CargaSeguraOperacionRow | null> {
    const rows = await sql`
      INSERT INTO documentos.carga_operaciones (
        workspace_id,
        empresa_codigo,
        cliente_destino_id,
        expediente_id,
        actor_id,
        idempotency_key,
        payload_fingerprint,
        fingerprint_version,
        request_id,
        correlation_id,
        canal_ingreso,
        estado,
        requiere_reconciliacion,
        nombre_archivo_original,
        content_type,
        tamano_bytes,
        hash_sha256,
        metadata,
        expira_en
      )
      VALUES (
        ${input.workspaceId}::integer,
        ${input.empresaCodigo}::text,
        ${input.clienteDestinoId ?? null}::integer,
        ${input.expedienteId ?? null}::bigint,
        ${input.actorId}::integer,
        ${input.idempotencyKey}::text,
        ${input.payloadFingerprint}::text,
        ${input.fingerprintVersion ?? CARGA_SEGURA_FINGERPRINT_VERSION}::text,
        ${input.requestId ?? null}::text,
        ${input.correlationId ?? null}::text,
        ${input.canalIngreso}::text,
        'iniciada',
        false,
        ${input.nombreArchivo}::text,
        ${input.contentType}::text,
        ${input.tamanoBytes}::bigint,
        ${input.hashSha256}::text,
        ${JSON.stringify(input.metadata ?? {})}::jsonb,
        now() + interval '24 hours'
      )
      ON CONFLICT DO NOTHING
      RETURNING
        ${this.selection()}
    `;

    return this.first(rows);
  }

  private async buscarPorIdempotencia(
    input: Pick<
      ReservarCargaSeguraInput,
      'workspaceId' | 'empresaCodigo' | 'idempotencyKey'
    >,
  ): Promise<CargaSeguraOperacionRow | null> {
    const rows = await sql`
      SELECT
        ${this.selection()}
      FROM documentos.carga_operaciones
      WHERE operacion_tipo = 'carga_segura' AND workspace_id = ${input.workspaceId}::integer
        AND empresa_codigo = ${input.empresaCodigo}::text
        AND idempotency_key = ${input.idempotencyKey}::text
      LIMIT 1
    `;

    return this.first(rows);
  }

  private async buscarPorHashBloqueante(
    workspaceId: number,
    empresaCodigo: string,
    hashSha256: string,
  ): Promise<CargaSeguraOperacionRow | null> {
    const rows = await sql`
      SELECT
        ${this.selection()}
      FROM documentos.carga_operaciones
      WHERE operacion_tipo = 'carga_segura' AND workspace_id = ${workspaceId}::integer
        AND empresa_codigo = ${empresaCodigo}::text
        AND hash_sha256 = ${hashSha256}::text
        AND estado IN (
          'iniciada',
          'almacenada',
          'completada',
          'requiere_reconciliacion'
        )
      ORDER BY id DESC
      LIMIT 1
    `;

    return this.first(rows);
  }

  async marcarAlmacenada(input: {
    operacionId: number;
    storageProvider: string;
    storageBucket: string;
    storageKey: string;
  }): Promise<CargaSeguraOperacionRow | null> {
    const rows = await sql`
      UPDATE documentos.carga_operaciones
      SET
        estado = 'almacenada',
        requiere_reconciliacion = false,
        storage_provider = ${input.storageProvider}::text,
        storage_bucket = ${input.storageBucket}::text,
        storage_key = ${input.storageKey}::text,
        almacenada_en = now(),
        actualizado_en = now(),
        error_codigo = NULL,
        error_detalle = NULL
      WHERE id = ${input.operacionId}::bigint
        AND estado = 'iniciada'
        AND NOT (COALESCE(metadata, '{}'::jsonb) ? 'r2RecoveryV1')
      RETURNING
        ${this.selection()}
    `;

    return this.first(rows);
  }

  /** P3: reconciliación fail-closed con token y fase, sobre la conexión reservada. */
  async marcarReconciliacionProtegidaR2(
    connection: import('../tmp/tmp.repository').TmpConnection,
    input: {
      operacionId: number;
      workspaceId: number;
      empresaCodigo: string;
      fencingToken: string; attempt: number;
      storageBucket: string;
      storageKey: string;
      errorCodigo: string;
    },
  ): Promise<boolean> {
    if (!Number.isSafeInteger(input.operacionId) || input.operacionId <= 0 ||
        !Number.isSafeInteger(input.workspaceId) || input.workspaceId <= 0 ||
        (!Number.isSafeInteger(input.attempt) || input.attempt <= 0) || !input.empresaCodigo || !input.fencingToken || !input.storageBucket ||
        !input.storageKey || !input.errorCodigo) {
      throw new Error('P3_FENCING_INPUT_INVALID');
    }
    const rows = await connection`
      UPDATE documentos.carga_operaciones
      SET estado = 'requiere_reconciliacion',
          requiere_reconciliacion = true,
          almacenada_en = COALESCE(almacenada_en, now()),
          storage_provider = 'r2',
          storage_bucket = ${input.storageBucket}::text,
          storage_key = ${input.storageKey}::text,
          error_codigo = ${input.errorCodigo}::text,
          error_detalle = 'P3_STORAGE_OUTCOME_UNCERTAIN',
          metadata = CASE WHEN nm_equivalencia_almacen IS NOT NULL THEN metadata
            ELSE jsonb_set(metadata, '{r2RecoveryV1}',
              (metadata->'r2RecoveryV1') || jsonb_build_object('phase', 'RECONCILIATION_REQUIRED'), false) END,
          actualizado_en = now()
      WHERE id = ${input.operacionId}::bigint
        AND operacion_tipo = 'carga_segura'
        AND workspace_id = ${input.workspaceId}::integer
        AND empresa_codigo = ${input.empresaCodigo}::text
        AND canal_ingreso IN ('ALMACEN_LEGACY_UPLOAD_GUIA', 'ALMACEN_LEGACY_UPLOAD_NOTA_INGRESO')
        AND estado = 'iniciada'
        AND metadata->'r2RecoveryV1'->>'version' = '1'
        AND metadata->'r2RecoveryV1'->>'fencingToken' = ${input.fencingToken}::text
        AND metadata->'r2RecoveryV1'->>'attempt' = ${String(input.attempt)}::text
        AND storage_bucket = ${input.storageBucket}::text AND storage_key = ${input.storageKey}::text
        AND metadata->'r2RecoveryV1'->>'phase' = 'PUT_STARTED'
        AND metadata->'r2RecoveryV1'->>'storageBucket' = ${input.storageBucket}::text
        AND metadata->'r2RecoveryV1'->>'storageKey' = ${input.storageKey}::text
        AND documento_id IS NULL AND archivo_id IS NULL
        AND NOT requiere_reconciliacion
      RETURNING id
    `;
    return rows.length === 1;
  }


  async contarReferenciasVigentesStorage(input: {
    provider: string;
    bucket: string;
    key: string;
  }): Promise<number> {
    const rows = await sql`
      SELECT COUNT(*)::integer AS total
      FROM documentos.documentos_archivos
      WHERE storage_provider = ${input.provider}::text
        AND storage_bucket = ${input.bucket}::text
        AND storage_key = ${input.key}::text
        AND anulado_en IS NULL
    `;

    return Number(rows[0]?.total ?? 0);
  }

  async marcarFallida(input: {
    operacionId: number;
    errorCodigo: string;
    errorDetalle: string;
  }): Promise<boolean> {
    const rows = await sql`
      UPDATE documentos.carga_operaciones
      SET
        estado = 'fallida',
        requiere_reconciliacion = false,
        error_codigo = ${input.errorCodigo}::text,
        error_detalle = ${input.errorDetalle}::text,
        fallida_en = now(),
        actualizado_en = now()
      WHERE id = ${input.operacionId}::bigint
        AND estado IN ('iniciada', 'almacenada')
        AND NOT (COALESCE(metadata, '{}'::jsonb) ? 'r2RecoveryV1')
      RETURNING id
    `;

    return Boolean(rows[0]?.id);
  }

  async marcarRequiereReconciliacion(input: {
    operacionId: number;
    storageProvider: string;
    storageBucket: string;
    storageKey: string;
    errorCodigo: string;
    errorDetalle: string;
  }): Promise<boolean> {
    const rows = await sql`
      UPDATE documentos.carga_operaciones
      SET
        estado = 'requiere_reconciliacion',
        requiere_reconciliacion = true,
        storage_provider = ${input.storageProvider}::text,
        storage_bucket = ${input.storageBucket}::text,
        storage_key = ${input.storageKey}::text,
        almacenada_en = COALESCE(almacenada_en, now()),
        error_codigo = ${input.errorCodigo}::text,
        error_detalle = ${input.errorDetalle}::text,
        actualizado_en = now()
      WHERE id = ${input.operacionId}::bigint
        AND estado IN ('iniciada', 'almacenada')
        AND NOT (COALESCE(metadata, '{}'::jsonb) ? 'r2RecoveryV1')
      RETURNING id
    `;

    return Boolean(rows[0]?.id);
  }

  private selection() {
    return sql`
      id,
      nm_contexto_almacen AS "nmContextoAlmacen",
      nm_revision_recuperacion AS "nmRevisionRecuperacion",
      workspace_id AS "workspaceId",
      empresa_codigo AS "empresaCodigo",
      cliente_destino_id AS "clienteDestinoId",
      expediente_id AS "expedienteId",
      actor_id AS "actorId",
      idempotency_key AS "idempotencyKey",
      payload_fingerprint AS "payloadFingerprint",
      fingerprint_version AS "fingerprintVersion",
      request_id AS "requestId",
      correlation_id AS "correlationId",
      canal_ingreso AS "canalIngreso",
      estado,
      requiere_reconciliacion AS "requiereReconciliacion",
      nombre_archivo_original AS "nombreArchivo",
      content_type AS "contentType",
      tamano_bytes AS "tamanoBytes",
      hash_sha256 AS "hashSha256",
      storage_provider AS "storageProvider",
      storage_bucket AS "storageBucket",
      storage_key AS "storageKey",
      documento_id AS "documentoId",
      archivo_id AS "archivoId",
      error_codigo AS "errorCodigo",
      error_detalle AS "errorDetalle",
      metadata,
      iniciada_en AS "iniciadaEn",
      almacenada_en AS "almacenadaEn",
      completada_en AS "completadaEn",
      fallida_en AS "fallidaEn",
      expira_en AS "expiraEn",
      actualizado_en AS "actualizadoEn"
    `;
  }

  private first(rows: unknown[]): CargaSeguraOperacionRow | null {
    const row = rows[0] as Record<string, unknown> | undefined;

    if (!row) {
      return null;
    }

    return {
      ...(row as unknown as CargaSeguraOperacionRow),
      id: this.requiredSafeInteger(row.id, 'id'),
      expedienteId: this.nullableSafeInteger(row.expedienteId, 'expedienteId'),
      tamanoBytes: this.requiredSafeInteger(row.tamanoBytes, 'tamanoBytes'),
      documentoId: this.nullableSafeInteger(row.documentoId, 'documentoId'),
      archivoId: this.nullableSafeInteger(row.archivoId, 'archivoId'),
    };
  }

  private revisionNm(value:unknown):number {
    if(value===null||value===undefined||!Number.isSafeInteger(Number(value))||Number(value)<0)throw new Error('NM_REVISION_INVALIDA');
    return Number(value);
  }

  private requiredSafeInteger(value: unknown, field: string): number {
    const normalized = Number(value);

    if (value===null||value===undefined||!Number.isSafeInteger(normalized)||normalized<=0) {
      throw new Error(`Valor numérico inválido para carga segura: ${field}`);
    }

    return normalized;
  }

  private nullableSafeInteger(value: unknown, field: string): number | null {
    if (value === null || value === undefined) {
      return null;
    }

    return this.requiredSafeInteger(value, field);
  }
}
