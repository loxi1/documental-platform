import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import { sql } from '@documental/database';
import { NatsSubjects } from '@documental/shared';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { constants } from 'node:fs';
import { open, realpath } from 'node:fs/promises';
import { relative, isAbsolute, sep, parse } from 'node:path';
import { NATS_CLIENT } from '../../nats/nats-client.provider';
import { R2CargaSeguraStorage } from '../carga-segura/carga-segura.storage';
import { ArchivadoRuntimeService } from '../archivado/archivado-runtime.service';
import { conExclusionFisica } from '../archivado/archivado-exclusion';
import {
  assertIdentity,
  assertOcrEligible,
  effectiveCustody,
  ocrFailure,
  safeOcrFilename,
  sameIdentity,
} from './ocr-source.policy';
import type { OcrIdentity, OcrTarget } from './ocr-source.policy';

@Injectable()
export class OcrSourceResolver {
  private readonly uncertain = new Set<unknown>();
  constructor(
    private readonly config: ConfigService,
    @Inject(NATS_CLIENT) private readonly nats: ClientProxy,
    private readonly storage: R2CargaSeguraStorage,
    private readonly archive: ArchivadoRuntimeService,
  ) {}

  async authorize(authorization: string, requireOcrPermission = true) {
    if (!authorization?.startsWith('Bearer ')) ocrFailure('OCR_AUTH_REQUIRED');
    let auth: any;
    try {
      auth = await firstValueFrom(
        this.nats
          .send(NatsSubjects.AuthValidateToken, {
            token: authorization.slice(7).trim(),
          })
          .pipe(timeout(10000)),
      );
    } catch {
      ocrFailure('OCR_AUTH_UNAVAILABLE');
    }
    const p = auth?.payload;
    const empresa = String(p?.empresa ?? p?.empresaCodigo ?? '')
      .trim()
      .toUpperCase();
    const actor = Number(p?.sub),
      workspace = Number(p?.workspaceId),
      cliente = Number(p?.clienteDestinoId);
    if (
      !auth?.valid ||
      p?.sistema !== 'DOCUMENTAL' ||
      ![actor, workspace, cliente].every(
        (n) => Number.isSafeInteger(n) && n > 0,
      ) ||
      (requireOcrPermission &&
        (!Array.isArray(p?.permisos?.actions) ||
          !p.permisos.actions.some((v: string) =>
            ['documentos.validar', 'ocr.procesar'].includes(v),
          )))
    )
      ocrFailure('OCR_AUTH_DENIED');
    const assignments =
      await sql`SELECT acceso.id FROM auth.usuario_workspaces acceso JOIN core.sistemas s ON s.id=acceso.sistema_id
      WHERE acceso.id=${workspace} AND acceso.usuario_id=${actor} AND acceso.empresa_codigo=${empresa}
      AND acceso.cliente_destino_id=${cliente} AND acceso.estado='activo' AND s.codigo='DOCUMENTAL' AND s.estado='activo'
      AND (acceso.vigencia_desde IS NULL OR acceso.vigencia_desde<=CURRENT_DATE)
      AND (acceso.vigencia_hasta IS NULL OR acceso.vigencia_hasta>=CURRENT_DATE)`;
    if (assignments.length !== 1) ocrFailure('OCR_AUTH_DENIED');
    return { empresa, actor, workspace, cliente };
  }
  async resolve(target: OcrTarget, authorization: string) {
    const { empresa, actor, workspace, cliente } = await this.authorize(
      authorization,
      target.kind === 'FILE',
    );
    let identity: OcrIdentity,
      archives: any[] = [];
    if (target.kind === 'FILE') {
      const rows =
        await sql`SELECT to_jsonb(f) AS f,to_jsonb(d) AS d,to_jsonb(co) AS co
        FROM documentos.documentos_archivos f LEFT JOIN documentos.documentos d ON d.id=f.documento_id
        LEFT JOIN documentos.carga_operaciones co ON co.id=f.carga_operacion_id WHERE f.id=${target.id}`;
      if (rows.length !== 1) ocrFailure('OCR_SOURCE_NOT_AVAILABLE');
      const { f, d, co } = rows[0];
      assertOcrEligible(f, d);
      if (
        (f.documento_id != null && Number(d?.id) !== Number(f.documento_id)) ||
        (d?.cliente_abreviatura &&
          String(d.cliente_abreviatura).trim().toUpperCase() !==
            f.empresa_codigo) ||
        (co?.empresa_codigo && co.empresa_codigo !== f.empresa_codigo) ||
        (co?.cliente_destino_id != null &&
          Number(co.cliente_destino_id) !== Number(f.cliente_destino_id))
      )
        ocrFailure('OCR_CONTEXT_DENIED');
      if (
        [f.estado, d?.estado].some((v) =>
          ['anulado', 'eliminado', 'rechazado'].includes(v),
        )
      )
        ocrFailure('OCR_SOURCE_NOT_AVAILABLE');
      identity = {
        target,
        documentoId: f.documento_id == null ? null : Number(f.documento_id),
        version: f.version == null ? null : Number(f.version),
        empresa: f.empresa_codigo,
        clienteId: Number(f.cliente_destino_id),
        workspaceId: f.workspace_id == null ? null : Number(f.workspace_id),
        expedienteId: f.expediente_id == null ? null : Number(f.expediente_id),
        sha256: f.hash_sha256,
        bytes: Number(f.metadata?.tamanoBytes ?? co?.tamano_bytes),
        key: f.storage_key ?? f.ruta_archivo,
        bucket: f.storage_bucket ?? null,
        provider: f.storage_provider ?? 'local',
        filename: safeOcrFilename(f.nombre_archivo ?? ''),
        contextProof: JSON.stringify([
          d?.nm_contrato ?? null,
          d?.nm_grupo_origen ?? null,
          d?.nm_guia_id ?? null,
          d?.nm_reclamacion_id ?? null,
          f.metadata?.contextoCarga ?? null,
          f.metadata?.contextoValidacion ?? null,
          f.metadata?.documentoBaseId ?? null,
          co?.metadata?.comprasFactura ?? null,
          co?.metadata?.regularizacionOp ?? null,
        ]),
      };
      archives = Array.from(
        await sql`SELECT * FROM documentos.archivados_documentales WHERE archivo_id=${target.id}`,
      );
    } else {
      const rows =
        await sql`SELECT * FROM documentos.carga_operaciones WHERE id=${target.id} AND operacion_tipo='tmp'
        AND actor_id=${actor} AND workspace_id=${workspace} AND empresa_codigo=${empresa} AND cliente_destino_id=${cliente}`;
      if (rows.length !== 1) ocrFailure('OCR_SOURCE_NOT_AVAILABLE');
      const row = rows[0],
        claim = row.metadata?.ocrCandidate;
      assertOcrEligible(row);
      const op = row.metadata?.regularizacionOp;
      const pendingOp =
        op?.consumer === 'REGULARIZACION_OP' &&
        op?.tipoRegularizador === claim?.tipoEsperado &&
        ['FACTURA', 'RECIBO_HONORARIO'].includes(op.tipoRegularizador) &&
        Number.isSafeInteger(Number(op.ordenPagoId)) &&
        Number(op.ordenPagoId) > 0;
      if (
        row.estado !== 'almacenada' ||
        row.promovida_en ||
        row.canal_ingreso === 'VERSION_CANDIDATA' ||
        claim?.attemptId !== target.attemptId ||
        claim?.status !== 'PROCESSING' ||
        claim?.storageKey !== row.storage_key ||
        !['OC', 'OS', 'FACTURA', 'RECIBO_HONORARIO'].includes(
          claim?.tipoEsperado,
        ) ||
        ((!row.expira_en ||
          !Number.isFinite(new Date(row.expira_en).getTime()) ||
          new Date(row.expira_en).getTime() <= Date.now()) &&
          !pendingOp)
      )
        ocrFailure('OCR_TEMP_CLAIM_CHANGED');
      identity = {
        target,
        documentoId: null,
        version: null,
        empresa,
        clienteId: cliente,
        workspaceId: workspace,
        actorId: actor,
        expedienteId: row.metadata?.comprasFactura?.expedienteId ?? null,
        sha256: row.hash_sha256,
        bytes: Number(row.tamano_bytes),
        key: row.storage_key,
        bucket: row.storage_bucket,
        provider: row.storage_provider,
        filename: safeOcrFilename(row.nombre_archivo_original),
        contextProof: JSON.stringify([
          claim.tipoEsperado,
          claim.contextoCarga ?? null,
          row.metadata?.comprasFactura ?? null,
          row.metadata?.regularizacionOp ?? null,
          row.metadata?.integration ?? null,
          row.metadata?.destinoReservado ?? null,
        ]),
      };
    }
    assertIdentity(identity);
    if (identity.empresa !== empresa || identity.clienteId !== cliente)
      ocrFailure('OCR_CONTEXT_DENIED');
    if (identity.expedienteId != null) {
      const exp =
        await sql`SELECT id FROM documentos.expedientes WHERE id=${identity.expedienteId}
        AND empresa_codigo=${empresa} AND cliente_destino_id=${cliente}`;
      if (exp.length !== 1) ocrFailure('OCR_CONTEXT_DENIED');
    }
    return {
      identity,
      custody: effectiveCustody(identity, archives),
      authorization,
    };
  }

  /** Consume while holding the existing physical exclusion. No transaction spans I/O. */
  async consume(
    source: Awaited<ReturnType<OcrSourceResolver['resolve']>>,
    sink: (bytes: AsyncIterable<Uint8Array>) => Promise<void>,
    selected?: (custody: ReturnType<typeof effectiveCustody>) => void,
  ): Promise<'nas' | 'r2' | 'local'> {
    const { identity: i, custody: c } = source;
    if (c.provider === 'nas') {
      selected?.(c);
      await sink(this.archive.leerContenidoOcr(c.archive, i.bytes));
      return 'nas'; // A NAS error must never be translated into an R2 read.
    }
    if (c.provider === 'local') {
      const root = this.config.get<string>('OCR_SOURCE_LOCAL_ROOT');
      if (!root) ocrFailure('OCR_LOCAL_ROOT_NOT_CONFIGURED');
      const base = await realpath(root),
        actual = await realpath(i.key),
        rel = relative(base, actual);
      if (
        !rel ||
        rel === '..' ||
        rel.startsWith('..' + sep) ||
        isAbsolute(rel) ||
        base === parse(base).root
      )
        ocrFailure('OCR_LOCAL_CONTEXT_DENIED');
      const handle = await open(
        actual,
        constants.O_RDONLY | constants.O_NOFOLLOW,
      );
      try {
        const s = await handle.stat();
        if (!s.isFile() || s.size !== i.bytes)
          ocrFailure('OCR_SOURCE_INTEGRITY');
        selected?.(c);
        await sink(handle.createReadStream({ autoClose: false }));
      } finally {
        await handle.close();
      }
      return 'local';
    }
    const account =
      this.config.get<string>('R2_ACCOUNT_ID') ||
      this.config.get<string>('CLOUDFLARE_ACCOUNT_ID');
    const bucket =
      this.config.get<string>('R2_BUCKET') ||
      this.config.get<string>('R2_BUCKET_NAME') ||
      this.config.get<string>('STORAGE_R2_BUCKET');
    if (
      !account ||
      !bucket ||
      i.bucket !== bucket ||
      (c.archive && c.archive.r2_cuenta !== account)
    )
      ocrFailure('OCR_R2_CONTEXT_DENIED');
    if (this.uncertain.size) ocrFailure('OCR_EXCLUSION_UNCERTAIN');
    const connection = await sql.reserve();
    let uncertain = false;
    // The shared helper cannot prove that a failed acquisition did not reach PostgreSQL.
    // Observe only its concrete mutex calls; never proxy deferred business queries or change the driver.
    const physicalConnection = {
      unsafe: async (query: string, values: any[]) => {
        if (!query.includes('pg_try_advisory_lock'))
          return connection.unsafe(query, values);
        try {
          const rows = await connection.unsafe(query, values);
          if (typeof rows?.[0]?.locked !== 'boolean')
            throw new Error('UNOBSERVED_LOCK_RESULT');
          return rows;
        } catch {
          uncertain = true;
          ocrFailure('OCR_EXCLUSION_ACQUISITION_UNCERTAIN');
        }
      },
    };
    try {
      return await conExclusionFisica(
        physicalConnection,
        account,
        bucket,
        i.key,
        async () => {
          const current = await this.resolve(i.target, source.authorization);
          sameIdentity(i, current.identity);
          if (current.custody.provider === 'nas') {
            selected?.(current.custody);
            await sink(
              this.archive.leerContenidoOcr(current.custody.archive, i.bytes),
            );
            return 'nas' as const;
          }
          if (current.custody.provider !== 'r2')
            ocrFailure('OCR_CUSTODY_CHANGED');
          if (
            current.custody.archive &&
            current.custody.archive.r2_cuenta !== account
          )
            ocrFailure('OCR_R2_CONTEXT_DENIED');
          selected?.(current.custody);
          const client = this.storage.getArchivadoClient();
          const endpoint = await client.config.endpoint?.();
          if (
            !endpoint ||
            endpoint.protocol !== 'https:' ||
            endpoint.hostname !== `${account}.r2.cloudflarestorage.com` ||
            (endpoint.path !== undefined && endpoint.path !== '/')
          )
            ocrFailure('OCR_R2_ENDPOINT_DENIED');
          const result = await client.send(
            new GetObjectCommand({ Bucket: bucket, Key: i.key }),
            { abortSignal: AbortSignal.timeout(30000) },
          );
          if (!result.Body || result.ContentLength !== i.bytes)
            ocrFailure('OCR_SOURCE_INTEGRITY');
          await sink(result.Body as AsyncIterable<Uint8Array>);
          return 'r2' as const;
        },
        true,
      );
    } catch (error) {
      uncertain =
        uncertain ||
        (error instanceof Error &&
          error.message === 'ARCHIVADO_EXCLUSION_LIBERACION_INCIERTA');
      if (uncertain) this.uncertain.add(connection);
      throw error;
    } finally {
      if (!uncertain) connection.release();
    }
  }
}
