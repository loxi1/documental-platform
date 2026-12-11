import { exigirAdmisionEconomica } from '../../documental-v2/finanzas/admision-economica';
import { ConfigService } from '@nestjs/config';
import { Injectable, Optional } from '@nestjs/common';
import { sql } from '@documental/database';
import { TmpRepository, type TmpConnection } from '../tmp/tmp.repository';

import { CargaSeguraError } from './carga-segura.errors';
import type {
  CargaSeguraPersistenciaInput,
  CargaSeguraPersistenciaResult,
} from './carga-segura.types';

type QueryRow = Record<string, unknown>;

@Injectable()
export class CargaSeguraPersistence {
  constructor(private readonly tmpRepository: TmpRepository, @Optional() private readonly config?: ConfigService) {}

  /** P3 only: documentary writes and completion share one fenced transaction. */
  async persistirProtegidaR2(
    connection: TmpConnection,
    input: CargaSeguraPersistenciaInput,
    fence: { fencingToken: string; attempt: number; storageBucket: string; storageKey: string },
    verificacionNm?: { operationIdentity: string; hashSha256: string; tamanoBytes: number },
  ): Promise<CargaSeguraPersistenciaResult> {
    if (!fence.fencingToken || !Number.isSafeInteger(fence.attempt) || fence.attempt <= 0 || !fence.storageBucket || !fence.storageKey || !['ALMACEN_LEGACY_UPLOAD_GUIA', 'ALMACEN_LEGACY_UPLOAD_NOTA_INGRESO'].includes(input.command.canalIngreso)) {
      throw this.persistenceError('P3_FENCING_INPUT_INVALID');
    }
    const origen = input.identidadOriginal ?? input.command;
    if(verificacionNm && (!input.identidadOriginal || !input.operacion.nmContextoAlmacen ||
      verificacionNm.operationIdentity!==`nm:${input.operacion.id}:${fence.attempt}:${fence.fencingToken}` ||
      verificacionNm.hashSha256!==input.operacion.hashSha256 || verificacionNm.tamanoBytes!==input.operacion.tamanoBytes))
      throw this.persistenceError('NM_PRUEBA_FISICA_INCOMPATIBLE');
    // One transaction, one reserved connection: state CAS and all documentary effects.
    return this.tmpRepository.transaction(connection, async tx => {
      if(input.identidadOriginal){
        const principal=Number(input.operacion.nmContextoAlmacen?.principalId);
        if(!Number.isSafeInteger(principal)||principal<=0)throw this.persistenceError('NM_PRINCIPAL_NO_ACREDITADO');
        // Authorization can change while R2 I/O is in flight; recheck under this commit's locks.
        await tx`SELECT bbti_nm.nm_actor_contexto(${input.command.actorId}::integer,
          ${input.command.workspaceId}::integer,${principal}::bigint)`;
      }
      const updated = await tx`
        UPDATE documentos.carga_operaciones
        SET estado = 'almacenada', almacenada_en = COALESCE(almacenada_en, now()), actualizado_en = now(),
          requiere_reconciliacion = false,
          metadata = CASE WHEN ${Boolean(verificacionNm)}::boolean THEN metadata || jsonb_build_object(
            'nmVerificacionFisica', jsonb_build_object('operationIdentity',${verificacionNm?.operationIdentity??null}::text,
              'sha256',${verificacionNm?.hashSha256??null}::text,'bytes',${verificacionNm?.tamanoBytes??null}::bigint,
              'actorId',${input.command.actorId}::integer,'workspaceId',${input.command.workspaceId}::integer,
              'requestId',${input.command.requestId??null}::text,'verificadoEn',clock_timestamp())) ELSE metadata END
        WHERE id = ${input.operacion.id}::bigint
          AND operacion_tipo = 'carga_segura'
          AND (estado = 'iniciada' AND requiere_reconciliacion = false OR
            ${Boolean(verificacionNm)}::boolean AND nm_equivalencia_almacen IS NOT NULL
            AND estado='requiere_reconciliacion' AND requiere_reconciliacion)
          AND NOT(metadata ? 'nmCancelacionPreparada') AND NOT(metadata ? 'nmConfirmacion')
          AND documento_id IS NULL AND archivo_id IS NULL
          AND workspace_id = ${origen.workspaceId}::integer
          AND empresa_codigo = ${input.command.empresaCodigo}::text
          AND cliente_destino_id IS NOT DISTINCT FROM ${input.command.clienteDestinoId}::integer
          AND expediente_id IS NOT DISTINCT FROM ${input.command.expedienteId}::bigint
          AND actor_id = ${origen.actorId}::integer
          AND canal_ingreso = ${input.command.canalIngreso}::text
          AND storage_provider = 'r2'
          AND storage_bucket IS NOT NULL AND storage_key IS NOT NULL
          AND metadata->'r2RecoveryV1'->>'version' = '1'
          AND metadata->'r2RecoveryV1'->>'phase' = 'PUT_STARTED'
          AND metadata->'r2RecoveryV1'->>'fencingToken' = ${fence.fencingToken}::text
          AND metadata->'r2RecoveryV1'->>'attempt' = ${String(fence.attempt)}::text
          AND storage_bucket = ${fence.storageBucket}::text
          AND metadata->'r2RecoveryV1'->>'storageBucket' = ${fence.storageBucket}::text
          AND storage_key = ${fence.storageKey}::text
          AND metadata->'r2RecoveryV1'->>'storageKey' = ${fence.storageKey}::text
        RETURNING id
      `;
      if (updated.length !== 1) {
        throw this.persistenceError('P3_FENCING_STALE_OR_UNCERTAIN', {
          operacionId: input.operacion.id,
        });
      }
      // persistirEnTx preserves its pre-existing 'almacenada' precondition.
      // Any failure rolls back the state CAS together with document/file writes.
      return this.persistirEnTx(tx, input, fence);
    },Boolean(input.identidadOriginal));
  }
  async persistir(
    input: CargaSeguraPersistenciaInput,
  ): Promise<CargaSeguraPersistenciaResult> {
    return sql.begin(tx => this.persistirEnTx(tx, input));
  }

  private async persistirEnTx(
    tx: any,
    input: CargaSeguraPersistenciaInput,
    fence?: { fencingToken: string; attempt: number; storageBucket: string; storageKey: string },
  ): Promise<CargaSeguraPersistenciaResult> {
      await exigirAdmisionEconomica(tx,{grupoFacturaId:input.command.grupoFacturaId,tipoDocumental:input.command.tipoDocumental,tipoRelacion:input.command.tipoRelacion});
      const origen = input.identidadOriginal ?? input.command;
      const nm=input.operacion.nmContextoAlmacen;
      const grupoOrigen=nm ? Number(nm.grupoOrigenId) : input.command.grupoFacturaId ?? null;
      const baseOrigen=nm ? Number(nm.documentoBaseId) : input.command.documentoBaseId ?? null;
      const operacionRows = await tx`
        SELECT
          id,
          estado,
          workspace_id,
          empresa_codigo,
          cliente_destino_id,
          expediente_id,
          actor_id,
          idempotency_key,
          request_id,
          correlation_id,
          canal_ingreso,
          nombre_archivo_original,
          content_type,
          tamano_bytes,
          hash_sha256,
          storage_provider,
          storage_bucket,
          storage_key,
          metadata
        FROM documentos.carga_operaciones
        WHERE id = ${input.operacion.id}::bigint
        FOR UPDATE
        LIMIT 1
      `;

      const operacion = operacionRows[0] as QueryRow | undefined;

      if (!operacion) {
        throw this.persistenceError('La operación de carga no existe', {
          operacionId: input.operacion.id,
        });
      }

      if (operacion.estado !== 'almacenada') {
        throw this.persistenceError(
          'La operación no está lista para persistencia',
          {
            operacionId: input.operacion.id,
            estado: operacion.estado ?? null,
            estadoEsperado: 'almacenada',
          },
        );
      }

      if (fence === undefined && Object.prototype.hasOwnProperty.call(
        operacion.metadata ?? {}, 'r2RecoveryV1',
      )) {
        throw this.persistenceError('P3_PROTECTED_PERSISTENCE_REQUIRED');
      }

      if (fence !== undefined) {
        const metadata = operacion.metadata as Record<string, unknown> | null;
        const recovery = metadata?.r2RecoveryV1 as Record<string, unknown> | undefined;
        if (recovery?.version !== 1 || recovery.phase !== 'PUT_STARTED' ||
            recovery.fencingToken !== fence.fencingToken ||
            recovery.attempt !== fence.attempt ||
            recovery.storageBucket !== fence.storageBucket ||
            recovery.storageKey !== fence.storageKey ||
            operacion.storage_bucket !== fence.storageBucket ||
            operacion.storage_key !== fence.storageKey ||
            operacion.canal_ingreso !== input.command.canalIngreso ||
            Number(operacion.workspace_id) !== origen.workspaceId ||
            String(operacion.empresa_codigo) !== input.command.empresaCodigo) {
          throw this.persistenceError('P3_FENCING_STALE_OR_UNCERTAIN', { operacionId: input.operacion.id });
        }
      }

      this.validarOperacionContraCommand(operacion, input);

      const storageProvider = this.requiredText(
        operacion.storage_provider,
        'storage_provider',
      );
      const storageBucket = this.requiredText(
        operacion.storage_bucket,
        'storage_bucket',
      );
      const storageKey = this.requiredText(
        operacion.storage_key,
        'storage_key',
      );

      const expedienteId = input.command.expedienteId;

      if (input.command.esPrincipal && expedienteId === null) {
        throw this.persistenceError(
          'Un documento principal requiere expediente',
          {
            operacionId: input.operacion.id,
          },
        );
      }

      if (expedienteId !== null) {
        await tx`
          SELECT pg_advisory_xact_lock(
            hashtextextended(
              'documentos:expediente:' ||
              ${expedienteId}::text,
              0
            )
          )
        `;

        const expedienteRows = await tx`
          SELECT
            id,
            empresa_codigo,
            cliente_destino_id
          FROM documentos.expedientes
          WHERE id = ${expedienteId}::bigint
          FOR UPDATE
          LIMIT 1
        `;

        const expediente = expedienteRows[0] as QueryRow | undefined;

        if (!expediente) {
          throw this.persistenceError('El expediente solicitado no existe', {
            expedienteId,
          });
        }

        if (String(expediente.empresa_codigo) !== input.command.empresaCodigo) {
          throw this.persistenceError(
            'El expediente no pertenece a la empresa indicada',
            {
              expedienteId,
              empresaEsperada: input.command.empresaCodigo,
              empresaActual: expediente.empresa_codigo ?? null,
            },
          );
        }

        if (
          input.command.clienteDestinoId !== null &&
          Number(expediente.cliente_destino_id) !==
            input.command.clienteDestinoId
        ) {
          throw this.persistenceError(
            'El expediente no pertenece al cliente destino indicado',
            {
              expedienteId,
              clienteDestinoIdEsperado: input.command.clienteDestinoId,
              clienteDestinoIdActual: expediente.cliente_destino_id ?? null,
            },
          );
        }

      }

      const fecha = input.fecha ?? new Date();

      if (Number.isNaN(fecha.getTime())) {
        throw this.persistenceError('La fecha de persistencia es inválida');
      }

      const year = fecha.getUTCFullYear();
      const month = fecha.getUTCMonth() + 1;

      const documentoRows = await tx`
        INSERT INTO documentos.documentos (
          cliente_abreviatura,
          anio,
          mes,
          tipo_documental,
          estado,
          metadata,
          periodo_anio,
          periodo_mes,nm_contrato,nm_grupo_origen,nm_guia_id,nm_reclamacion_id
        )
        VALUES (
          ${input.command.empresaCodigo}::text,
          ${year}::integer,
          ${month}::integer,
          ${input.command.tipoDocumental}::text,
          'pendiente_ocr',
          ${JSON.stringify({
            origen: 'DOCUMENTOS_CARGA_SEGURA_2_1C',
            ...(nm ? {nmActorEfectivoId:input.command.actorId,nmWorkspaceEfectivoId:input.command.workspaceId} : {}),
            ...(this.config?.get<string>('R2_NAS_ARCHIVE_ENABLED')==='true'?{archivadoNuevo:true}:{}),
            workspaceId: origen.workspaceId,
            empresaCodigo: input.command.empresaCodigo,
            clienteDestinoId: input.command.clienteDestinoId,
            expedienteId,
            documentoBaseId: baseOrigen,
            grupoFacturaId: grupoOrigen,
            cargaOperacionId: input.operacion.id,
            canalIngreso: input.command.canalIngreso,
            tipoRelacion: input.command.tipoRelacion,
            esPrincipal: input.command.esPrincipal,
            nombreArchivo: origen.nombreArchivo,
            contentType: input.command.contentType,
            tamanoBytes: input.command.tamanoBytes,
            hashSha256: input.operacion.hashSha256,
            ...input.command.metadata,
          })}::jsonb,
          ${year}::integer,
          ${month}::integer,
          ${Boolean(nm)}::boolean,${nm ? grupoOrigen : null}::bigint,
          ${nm?.guiaDocumentoId == null ? null : Number(nm.guiaDocumentoId)}::integer,
          ${input.operacion.metadata?.nmReclamacionId ?? null}::uuid
        )
        RETURNING id
      `;

      const documentoId = Number(documentoRows[0]?.id);

      if (!Number.isSafeInteger(documentoId) || documentoId <= 0) {
        throw this.persistenceError('No se pudo crear el documento', {
          operacionId: input.operacion.id,
        });
      }

      const archivoRows = await tx`
        INSERT INTO documentos.documentos_archivos (
          documento_id,
          nombre_archivo,
          ruta_archivo,
          hash_sha256,
          tipo_version,
          area_origen,
          estado,
          origen_archivo,
          metadata,
          storage_provider,
          storage_bucket,
          storage_key,
          public_url,
          version,
          es_version_actual,
          workspace_id,
          empresa_codigo,
          cliente_destino_id,
          expediente_id,
          carga_operacion_id,
          creado_por
        )
        VALUES (
          ${documentoId}::integer,
          ${origen.nombreArchivo}::text,
          ${storageKey}::text,
          ${input.operacion.hashSha256}::text,
          'original',
          ${input.command.canalIngreso}::text,
          'subido',
          ${input.command.canalIngreso}::text,
          ${JSON.stringify({
            origen: 'DOCUMENTOS_CARGA_SEGURA_2_1C',
            ...(this.config?.get<string>('R2_NAS_ARCHIVE_ENABLED')==='true'?{archivadoNuevo:true}:{}),
            contentType: input.command.contentType,
            tamanoBytes: input.command.tamanoBytes,
            tipoDocumental: input.command.tipoDocumental,
            tipoRelacion: input.command.tipoRelacion,
            esPrincipal: input.command.esPrincipal,
            documentoBaseId: baseOrigen,
            grupoFacturaId: grupoOrigen,
            cargaOperacionId: input.operacion.id,
          })}::jsonb,
          ${storageProvider}::text,
          ${storageBucket}::text,
          ${storageKey}::text,
          NULL,
          1,
          true,
          ${origen.workspaceId}::integer,
          ${input.command.empresaCodigo}::text,
          ${input.command.clienteDestinoId ?? null}::integer,
          ${expedienteId ?? null}::bigint,
          ${input.operacion.id}::bigint,
          ${origen.actorId}::integer
        )
        RETURNING id
      `;

      const archivoId = Number(archivoRows[0]?.id);

      if (!Number.isSafeInteger(archivoId) || archivoId <= 0) {
        throw this.persistenceError('No se pudo crear el archivo documental', {
          operacionId: input.operacion.id,
          documentoId,
        });
      }

      // Conserva expedienteId como contexto técnico de carga/OCR. El vínculo
      // canónico y la promoción principal se resuelven tras la validación humana.

      const eventKey = `carga-segura:${input.operacion.id}:archivo.subido:v1`;

      await tx`
        INSERT INTO documentos.documento_eventos_outbox (
          event_key,
          evento_version,
          carga_operacion_id,
          workspace_id,
          empresa_codigo,
          cliente_destino_id,
          expediente_id,
          documento_id,
          archivo_id,
          actor_id,
          tipo_evento,
          aggregate_type,
          aggregate_id,
          request_id,
          correlation_id,
          idempotency_key,
          payload,
          headers,
          estado
        )
        VALUES (
          ${eventKey}::text,
          1,
          ${input.operacion.id}::bigint,
          ${origen.workspaceId}::integer,
          ${input.command.empresaCodigo}::text,
          ${input.command.clienteDestinoId ?? null}::integer,
          ${expedienteId ?? null}::bigint,
          ${documentoId}::integer,
          ${archivoId}::integer,
          ${origen.actorId}::integer,
          'archivo.subido',
          'documento',
          ${String(documentoId)}::text,
          ${input.command.requestId ?? null}::text,
          ${
            input.command.correlationId ?? input.command.requestId ?? null
          }::text,
          ${origen.idempotencyKey}::text,
          ${JSON.stringify({
            operacionId: input.operacion.id,
            documentoId,
            archivoId,
            expedienteId,
            documentoBaseId: baseOrigen,
            grupoFacturaId: grupoOrigen,
            workspaceId: origen.workspaceId,
            empresaCodigo: input.command.empresaCodigo,
            clienteDestinoId: input.command.clienteDestinoId,
            actorId: origen.actorId,
            canalIngreso: input.command.canalIngreso,
            tipoDocumental: input.command.tipoDocumental,
            tipoRelacion: input.command.tipoRelacion,
            esPrincipal: input.command.esPrincipal,
            nombreArchivo: origen.nombreArchivo,
            contentType: input.command.contentType,
            tamanoBytes: input.command.tamanoBytes,
            hashSha256: input.operacion.hashSha256,
            storageProvider,
            storageBucket,
            storageKey,
          })}::jsonb,
          ${JSON.stringify({
            requestId: input.command.requestId,
            correlationId:
              input.command.correlationId ?? input.command.requestId,
            idempotencyKey: origen.idempotencyKey,
            eventoVersion: 1,
          })}::jsonb,
          'pendiente'
        )
      `;

      const completedRows = await tx`
        UPDATE documentos.carga_operaciones
        SET
          estado = 'completada',
          documento_id =
            ${documentoId}::integer,
          archivo_id = ${archivoId}::integer,
          completada_en = now(),
          actualizado_en = now(),
          requiere_reconciliacion = false,
          error_codigo = NULL,
          error_detalle = NULL,
          metadata = CASE WHEN ${fence?.fencingToken ?? null}::text IS NULL
            OR nm_equivalencia_almacen IS NOT NULL THEN metadata
            ELSE jsonb_set(metadata, '{r2RecoveryV1}',
              (metadata->'r2RecoveryV1') || jsonb_build_object('phase', 'COMPLETED'), false) END
        WHERE id =
          ${input.operacion.id}::bigint
          AND estado = 'almacenada'
          AND (${fence?.fencingToken ?? null}::text IS NULL OR (
            metadata->'r2RecoveryV1'->>'fencingToken' = ${fence?.fencingToken ?? null}::text
            AND metadata->'r2RecoveryV1'->>'phase' = 'PUT_STARTED'
            AND metadata->'r2RecoveryV1'->>'attempt' = ${fence ? String(fence.attempt) : null}::text
            AND storage_bucket = ${fence?.storageBucket ?? null}::text
            AND storage_key = ${fence?.storageKey ?? null}::text
            AND metadata->'r2RecoveryV1'->>'storageBucket' = storage_bucket
            AND metadata->'r2RecoveryV1'->>'storageKey' = storage_key
          ))
        RETURNING id
      `;

      if (!completedRows[0]) {
        throw this.persistenceError(
          'No se pudo completar la operación de carga',
          {
            operacionId: input.operacion.id,
            documentoId,
            archivoId,
          },
        );
      }

      return {
        operacionId: input.operacion.id,
        documentoId,
        archivoId,
        expedienteId,
        outboxEventKey: eventKey,
      };
  }

  private validarOperacionContraCommand(
    operacion: QueryRow,
    input: CargaSeguraPersistenciaInput,
  ): void {
    const origen=input.identidadOriginal ?? input.command;
    const mismatches: Record<
      string,
      {
        operacion: unknown;
        command: unknown;
      }
    > = {};

    const compare = (
      field: string,
      operationValue: unknown,
      commandValue: unknown,
    ) => {
      const left =
        operationValue === null || operationValue === undefined
          ? null
          : String(operationValue);

      const right =
        commandValue === null || commandValue === undefined
          ? null
          : String(commandValue);

      if (left !== right) {
        mismatches[field] = {
          operacion: operationValue ?? null,
          command: commandValue ?? null,
        };
      }
    };

    compare('workspaceId', operacion.workspace_id, origen.workspaceId);
    compare(
      'empresaCodigo',
      operacion.empresa_codigo,
      input.command.empresaCodigo,
    );
    compare(
      'clienteDestinoId',
      operacion.cliente_destino_id,
      input.command.clienteDestinoId,
    );
    compare(
      'expedienteId',
      operacion.expediente_id,
      input.command.expedienteId,
    );
    compare('actorId', operacion.actor_id, origen.actorId);
    compare(
      'idempotencyKey',
      operacion.idempotency_key,
      origen.idempotencyKey,
    );
    compare(
      'canalIngreso',
      operacion.canal_ingreso,
      input.command.canalIngreso,
    );
    compare(
      'nombreArchivo',
      operacion.nombre_archivo_original,
      origen.nombreArchivo,
    );
    compare('contentType', operacion.content_type, input.command.contentType);
    compare('tamanoBytes', operacion.tamano_bytes, input.command.tamanoBytes);
    compare('hashSha256', operacion.hash_sha256, input.operacion.hashSha256);

    if (Object.keys(mismatches).length > 0) {
      throw this.persistenceError(
        'La operación almacenada no coincide con el comando',
        {
          operacionId: input.operacion.id,
          mismatches,
        },
      );
    }
  }

  private requiredText(value: unknown, field: string): string {
    const normalized = String(value ?? '').trim();

    if (!normalized) {
      throw this.persistenceError(`La operación no tiene ${field}`, { field });
    }

    return normalized;
  }

  private persistenceError(
    message: string,
    details: Readonly<Record<string, unknown>> = {},
  ): CargaSeguraError {
    return new CargaSeguraError(
      'CARGA_SEGURA_PERSISTENCE_FAILED',
      message,
      details,
    );
  }
}
