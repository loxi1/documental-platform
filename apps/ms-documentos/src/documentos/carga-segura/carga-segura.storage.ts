import { performanceSpan, performanceEvent, withinPerformance, performanceEnabled } from '../../common/performance/documental-performance';
import { sdkHeadDiagnostics } from '../../common/performance/sdk-head-diagnostics';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { TmpConnection } from '../tmp/tmp.repository';
import { conExclusionFisica, poseeExclusionFisica, protegerReservaConfirmadaFisica } from '../archivado/archivado-exclusion';
import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  GetObjectCommand
} from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import { CargaSeguraError } from './carga-segura.errors';
import type {
  CargaSeguraStorageCopyInput,
  CargaSeguraStorageCopyResult,
  CargaSeguraStorageDeleteInput,
  CargaSeguraStorageKeyInput,
  CargaSeguraStorageObject,
  CargaSeguraStoragePutInput,
  CargaSeguraStoragePutResult,
  CargaSeguraStorageStatResult,
} from './carga-segura.types';

export interface CargaSeguraStorage {
  conSesionFisica?<T>(connection:TmpConnection,bucket:string,keys:string[],work:()=>Promise<T>):Promise<T>;
  verificarUploadNm?(input:CargaSeguraStorageObject & {operationIdentity:string;hashSha256:string;tamanoBytes:number}):Promise<void>;

  exists(input: CargaSeguraStorageObject): Promise<boolean>;

  putObject(
    input: CargaSeguraStoragePutInput,
  ): Promise<CargaSeguraStoragePutResult>;

  deleteObject(input: CargaSeguraStorageDeleteInput): Promise<void>;

  statObject(
    input: CargaSeguraStorageObject,
    diagnostic?: { purpose: 'SEMANTIC_DESTINATION'; callsite: 'materialization.execute' | 'materialization.master' },
  ): Promise<CargaSeguraStorageStatResult>;

  copyObject(
    input: CargaSeguraStorageCopyInput,
  ): Promise<CargaSeguraStorageCopyResult>;

  verifyExistingObject(
    input: CargaSeguraStorageCopyInput,
  ): Promise<void>;
}

export function buildCargaSeguraStorageKey(
  input: CargaSeguraStorageKeyInput,
): string {
  if (!Number.isSafeInteger(input.operacionId) || input.operacionId <= 0) {
    throw new TypeError('operacionId debe ser un entero positivo');
  }

  const fecha = input.fecha ?? new Date();

  if (Number.isNaN(fecha.getTime())) {
    throw new TypeError('fecha inválida');
  }

  const year = String(fecha.getUTCFullYear());
  const month = String(fecha.getUTCMonth() + 1).padStart(2, '0');

  const empresa = sanitizePathSegment(
    input.empresaCodigo,
    'EMPRESA',
  ).toUpperCase();

  const filename = sanitizeFilename(input.nombreArchivo);

  return [
    'documentos',
    year,
    month,
    empresa,
    `${input.operacionId}__${filename}`,
  ].join('/');
}

@Injectable()
export class R2CargaSeguraStorage implements CargaSeguraStorage {
  private client: S3Client | null = null;
  private readonly sesionFisica=new AsyncLocalStorage<TmpConnection>();

  constructor(private readonly config: ConfigService) {}

  async conSesionFisica<T>(connection:TmpConnection,bucket:string,keys:string[],work:()=>Promise<T>):Promise<T>{
    const cuenta=this.config.get<string>('R2_ACCOUNT_ID')||this.config.get<string>('CLOUDFLARE_ACCOUNT_ID');
    if(!cuenta)throw new Error('ARCHIVADO_CUENTA_R2_REQUERIDA');
    const ordered=[...new Set(keys)].sort();
    const run=(i:number):Promise<T>=>i===ordered.length?work():conExclusionFisica(connection,cuenta,bucket,ordered[i],()=>run(i+1));
    return this.sesionFisica.run(connection,()=>run(0));
  }

  async verificarUploadNm(input:CargaSeguraStorageObject & {operationIdentity:string;hashSha256:string;tamanoBytes:number}):Promise<void>{
    const response=await this.getClient().send(new GetObjectCommand({Bucket:input.bucket,Key:input.key}));
    const body=response.Body as Readable;
    try{
      if(!body || response.ContentLength!==input.tamanoBytes || response.Metadata?.sha256!==input.hashSha256
        || response.Metadata?.['operation-id']!==input.operationIdentity)throw new Error('NM_OBJETO_IDENTIDAD_NO_ACREDITADA');
      const h=createHash('sha256');let bytes=0;
      for await(const chunk of body){bytes+=chunk.length;if(bytes>input.tamanoBytes)throw new Error('NM_OBJETO_TAMANO_INVALIDO');h.update(chunk);}
      if(bytes!==input.tamanoBytes || h.digest('hex')!==input.hashSha256)throw new Error('NM_OBJETO_INTEGRIDAD_INVALIDA');
    }finally{body?.destroy();}
  }

  async exists(input: CargaSeguraStorageObject): Promise<boolean> {
    try {
      await this.getClient().send(
        new HeadObjectCommand({
          Bucket: input.bucket,
          Key: input.key,
        }),
      );

      return true;
    } catch (error) {
      if (isObjectNotFound(error)) {
        return false;
      }

      throw this.storageError(
        'No se pudo comprobar la existencia del objeto R2',
        error,
      );
    }
  }

  async statObject(
    input: CargaSeguraStorageObject,
    diagnostic?: { purpose: 'SEMANTIC_DESTINATION'; callsite: 'materialization.execute' | 'materialization.master' },
  ): Promise<CargaSeguraStorageStatResult> {
    const observed=performanceSpan('io.r2.head',{purpose:diagnostic?.purpose??'OBJECT_METADATA',callsite:diagnostic?.callsite??'storage.statObject'});
    try {
      const result = await this.getClient().send(
        new HeadObjectCommand({
          Bucket: input.bucket,
          Key: input.key,
        }),
      );

      observed('OK',undefined,performanceEnabled()?sdkHeadDiagnostics(result,false):undefined);
      return {
        provider: input.provider,
        bucket: input.bucket,
        key: input.key,
        exists: true,
        tamanoBytes:
          typeof result.ContentLength === 'number'
            ? result.ContentLength
            : null,
        hashSha256:
          typeof result.Metadata?.sha256 === 'string'
            ? result.Metadata.sha256.toLowerCase()
            : null,
      };
    } catch (error) {
      observed('ABSENT_OR_ERROR',undefined,performanceEnabled()?sdkHeadDiagnostics(error,true):undefined);
      if (isObjectNotFound(error)) {
        return {
          provider: input.provider,
          bucket: input.bucket,
          key: input.key,
          exists: false,
          tamanoBytes: null,
          hashSha256: null,
        };
      }

      throw this.storageError(
        'No se pudo consultar metadata del objeto R2',
        error,
      );
    }
  }

  private async copiar(
    input: CargaSeguraStorageCopyInput,
  ): Promise<CargaSeguraStorageCopyResult> {
    // Keep the existing adapter contract, but never issue S3 CopyObject here.
    const { operationIdentity, hashSha256, tamanoBytes } = input;
    // Single PUT only. Multipart completion exclusion is deliberately not assumed.
    if (!operationIdentity || !/^[a-f0-9]{64}$/.test(hashSha256) ||
        !Number.isSafeInteger(tamanoBytes) || tamanoBytes < 1 || tamanoBytes > 5_000_000_000 ||
        input.sourceKey === input.destinationKey) {
      throw new TypeError('SAFE_TRANSFER_INVALID_OR_EXCEEDS_SINGLE_PUT_LIMIT');
    }
    const prep=performanceSpan('io.spool.prepare');
    const directory = await mkdtemp(path.join(tmpdir(), 'documental-safe-put-'));prep();
    const filename = path.join(directory, 'body');
    let source: Readable | undefined;
    let upload: Readable | undefined;
    try {
      const headers=performanceSpan('io.r2.source_headers');
      const result = await this.getClient().send(new GetObjectCommand({
        Bucket: input.bucket, Key: input.sourceKey,
      }));headers();
      source = result.Body as Readable;
      if (!source || result.ContentLength !== tamanoBytes) throw new Error('TEMP_SIZE_MISMATCH');
      const digest = createHash('sha256');
      let bytes = 0;
      const validate = new Transform({ transform(chunk, _encoding, callback) {
        bytes += chunk.length;
        if (bytes > tamanoBytes) return callback(new Error('TEMP_SIZE_MISMATCH'));
        digest.update(chunk); callback(null, chunk);
      }});
      const bodySpan=performanceSpan('io.r2.source_body_hash',{quality:'COMPOSITE_INTERVAL'});
      await pipeline(source, validate, createWriteStream(filename, { flags: 'wx', mode: 0o600 }));bodySpan('OK',bytes);
      if (bytes !== tamanoBytes || digest.digest('hex') !== hashSha256) throw new Error('TEMP_HASH_MISMATCH');
      upload = createReadStream(filename);
      const put=performanceSpan('io.r2.semantic_put');
      try {
        await this.getClient().send(new PutObjectCommand({
          Bucket: input.bucket, Key: input.destinationKey, Body: upload,
          ContentLength: tamanoBytes, ContentType: input.contentType,
          IfNoneMatch: '*', ChecksumSHA256: Buffer.from(hashSha256, 'hex').toString('base64'),
          Metadata: { sha256: hashSha256, 'operation-id': operationIdentity },
        }));
      } catch (error) {
        if (!isPreconditionFailed(error)) throw error;
        // 412 is a collision until both durable identity and actual bytes match.
      } finally { put('COMPLETED_OR_ERROR',(upload as {bytesRead?:number}).bytesRead);upload.destroy(); }
      await this.verifyOperationObject(input);
      return { provider: input.provider, bucket: input.bucket,
        sourceKey: input.sourceKey, destinationKey: input.destinationKey };
    } catch (error) {
      throw this.storageError('No se pudo promover el objeto mediante PUT seguro', error);
    } finally {
      source?.destroy(); upload?.destroy();
      const cleanup=performanceSpan('io.spool.cleanup');
      await rm(directory, { recursive: true, force: true });cleanup();
    }
  }

  async verifyExistingObject(input: CargaSeguraStorageCopyInput): Promise<void> {
    await withinPerformance('io.r2.independent_verify',()=>this.verifyOperationObject(input));
  }

  private async verifyOperationObject(input: CargaSeguraStorageCopyInput) {
    const verify=performanceSpan('io.r2.verify_headers');
    const object = await this.getClient().send(new GetObjectCommand({
      Bucket: input.bucket, Key: input.destinationKey,
    }));
    verify();
    const bodySpan=performanceSpan('io.r2.verify_body_hash',{quality:'COMPOSITE_INTERVAL'});
    const body = object.Body as Readable;
    let observedBytes=0;
    try {
      if (!body || object.ContentLength !== input.tamanoBytes ||
          object.Metadata?.['operation-id'] !== input.operationIdentity ||
          object.Metadata?.sha256 !== input.hashSha256) throw new Error('DESTINATION_IDENTITY_CONFLICT');
      const digest = createHash('sha256'); let bytes = 0;
      for await (const chunk of body) {
        bytes += chunk.length;observedBytes=bytes;
        if (bytes > input.tamanoBytes) throw new Error('DESTINATION_SIZE_MISMATCH');
        digest.update(chunk);
      }
      if (bytes !== input.tamanoBytes || digest.digest('hex') !== input.hashSha256) {
        throw new Error('DESTINATION_HASH_MISMATCH');
      }
    } finally { bodySpan('COMPLETED_OR_ERROR',observedBytes);body?.destroy(); }
  }

  private async poner(
    input: CargaSeguraStoragePutInput,
  ): Promise<CargaSeguraStoragePutResult> {
    try {
      await this.getClient().send(
        new PutObjectCommand({
          Bucket: input.bucket,
          Key: input.key,
          Body: input.body,
          ContentType: input.contentType,
          Metadata: {
            sha256: input.hashSha256,
            ...(input.operationIdentity ? {'operation-id':input.operationIdentity} : {}),
          },
          IfNoneMatch: '*',
        }),
      );
    } catch (error) {
      if (isPreconditionFailed(error)) {
        return {
          kind: 'PREEXISTING',
          provider: 'r2',
          bucket: input.bucket,
          key: input.key,
          preexisting: true,
        };
      }

      throw this.storageError('No se pudo almacenar el objeto R2', error);
    }

    return {
      kind: 'CREATED',
      provider: 'r2',
      bucket: input.bucket,
      key: input.key,
      preexisting: false,
    };
  }

  private async borrar(input: CargaSeguraStorageDeleteInput): Promise<void> {
    try {
      await this.getClient().send(
        new DeleteObjectCommand({
          Bucket: input.bucket,
          Key: input.key,
        }),
      );
    } catch (error) {
      throw this.storageError('No se pudo eliminar el objeto R2', error);
    }
  }

  async copyObject(input:CargaSeguraStorageCopyInput):Promise<CargaSeguraStorageCopyResult>{
    return withinPerformance('io.r2.logical_copy',()=>this.conExclusion(input.bucket,[input.sourceKey,input.destinationKey],async()=>{
      await this.protegerReservaConfirmada(input.bucket,input.destinationKey);return this.copiar(input);
    }));
  }
  async putObject(input:CargaSeguraStoragePutInput):Promise<CargaSeguraStoragePutResult>{
    return this.conExclusion(input.bucket,[input.key],async()=>{
      await this.protegerReservaConfirmada(input.bucket,input.key);return this.poner(input);
    });
  }
  async deleteObject(input:CargaSeguraStorageDeleteInput):Promise<void>{
    return this.conExclusion(input.bucket,[input.key],async()=>{
      await this.protegerReservaConfirmada(input.bucket,input.key);return this.borrar(input);
    });
  }
  private async protegerReservaConfirmada(bucket:string,key:string):Promise<void>{
    if(this.config.get<string>('R2_NAS_ARCHIVE_ENABLED')!=='true'||key.startsWith('documentos/tmp/'))return;
    const account=this.config.get<string>('R2_ACCOUNT_ID')||this.config.get<string>('CLOUDFLARE_ACCOUNT_ID');
    if(!account||!poseeExclusionFisica(account,bucket,key))throw new Error('ARCHIVADO_DELETE_SIN_EXCLUSION');
    const {sql}=await import('@documental/database');
    const fence=performanceSpan('physical.fence.query',{resource:this.sesionFisica.getStore()?'SHARED':'C_COMPOSITE',pool:'database.sql',quality:'COMPOSITE_INTERVAL'});
    await protegerReservaConfirmadaFisica(this.sesionFisica.getStore()??sql,account,bucket,key);fence();
  }
  private async conExclusion<T>(bucket:string,keys:string[],work:()=>Promise<T>):Promise<T>{
    if(this.config.get<string>('R2_NAS_ARCHIVE_ENABLED')!=='true')return work();
    const account=this.config.get<string>('R2_ACCOUNT_ID')||this.config.get<string>('CLOUDFLARE_ACCOUNT_ID');
    if(!account)throw new Error('ARCHIVADO_CUENTA_R2_REQUERIDA');
    const ordered=[...new Set(keys)].sort();
    if(ordered.every(key=>poseeExclusionFisica(account,bucket,key)))return work();
    const {sql}=await import('@documental/database');
    const c=await sql.reserve();try{
      const run=async(i:number):Promise<T>=>i===ordered.length?work():conExclusionFisica(c,account,bucket,ordered[i],()=>run(i+1));
      return await run(0);
    }finally{c.release();}
  }

  /** Internal archive adapter reuses this exact configured SDK client. */
  getArchivadoClient(): S3Client { return this.getClient(); }

  private getClient(): S3Client {
    if (this.client) {
      return this.client;
    }

    const accountId = firstNonEmpty(
      this.config.get<string>('R2_ACCOUNT_ID'),
      process.env.R2_ACCOUNT_ID,
      this.config.get<string>('CLOUDFLARE_ACCOUNT_ID'),
      process.env.CLOUDFLARE_ACCOUNT_ID,
    );

    const endpoint = firstNonEmpty(
      this.config.get<string>('R2_ENDPOINT'),
      process.env.R2_ENDPOINT,
      this.config.get<string>('R2_ENDPOINT_URL'),
      process.env.R2_ENDPOINT_URL,
      this.config.get<string>('CLOUDFLARE_R2_ENDPOINT'),
      process.env.CLOUDFLARE_R2_ENDPOINT,
      accountId ? `https://${accountId}.r2.cloudflarestorage.com` : null,
    );

    const accessKeyId = firstNonEmpty(
      this.config.get<string>('R2_ACCESS_KEY_ID'),
      process.env.R2_ACCESS_KEY_ID,
      this.config.get<string>('AWS_ACCESS_KEY_ID'),
      process.env.AWS_ACCESS_KEY_ID,
    );

    const secretAccessKey = firstNonEmpty(
      this.config.get<string>('R2_SECRET_ACCESS_KEY'),
      process.env.R2_SECRET_ACCESS_KEY,
      this.config.get<string>('AWS_SECRET_ACCESS_KEY'),
      process.env.AWS_SECRET_ACCESS_KEY,
    );

    if (!endpoint || !accessKeyId || !secretAccessKey) {
      throw new CargaSeguraError(
        'CARGA_SEGURA_STORAGE_FAILED',
        'Configuración R2 incompleta',
      );
    }

    const forcePathStyleConfig = firstNonEmpty(
      this.config.get<string>('R2_FORCE_PATH_STYLE'),
      process.env.R2_FORCE_PATH_STYLE,
    );

    const forcePathStyle =
      forcePathStyleConfig?.toLowerCase() === 'true' ||
      endpoint.includes('minio-lab') ||
      endpoint.includes('localhost') ||
      endpoint.includes('127.0.0.1');

    this.client = new S3Client({
      region:
        firstNonEmpty(
          this.config.get<string>('R2_REGION'),
          process.env.R2_REGION,
        ) ?? 'auto',
      endpoint,
      forcePathStyle,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });

    return this.client;
  }

  private storageError(message: string, error: unknown): CargaSeguraError {
    return new CargaSeguraError('CARGA_SEGURA_STORAGE_FAILED', message, {
      cause: error instanceof Error ? error.name : 'UNKNOWN',
    });
  }
}

function firstNonEmpty(
  ...values: Array<string | null | undefined>
): string | undefined {
  return values
    .find((value) => typeof value === 'string' && value.trim().length > 0)
    ?.trim();
}

function sanitizeFilename(filename: string): string {
  const base = path.basename(filename || 'documento.bin');

  return (
    base
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 180) || 'documento.bin'
  );
}

function sanitizePathSegment(value: string, fallback: string): string {
  return (
    value
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || fallback
  );
}

function isObjectNotFound(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const candidate = error as {
    name?: string;
    Code?: string;
    $metadata?: {
      httpStatusCode?: number;
    };
  };

  return (
    candidate.$metadata?.httpStatusCode === 404 ||
    candidate.name === 'NotFound' ||
    candidate.name === 'NoSuchKey' ||
    candidate.Code === 'NotFound' ||
    candidate.Code === 'NoSuchKey'
  );
}

function isPreconditionFailed(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const candidate = error as {
    name?: string;
    Code?: string;
    code?: string;
    $metadata?: {
      httpStatusCode?: number;
    };
  };

  return (
    candidate.$metadata?.httpStatusCode === 412 ||
    candidate.name === 'PreconditionFailed' ||
    candidate.Code === 'PreconditionFailed' ||
    candidate.code === 'PreconditionFailed'
  );
}
