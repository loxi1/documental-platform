import {
  Inject,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import type { Msg, NatsConnection, Subscription } from 'nats';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import { chmod, lstat, mkdtemp, open, readdir, rm } from 'node:fs/promises';
import type { FileHandle } from 'node:fs/promises';
import { join } from 'node:path';
import { NATS_CLIENT } from '../../nats/nats-client.provider';
import { OcrSourceResolver } from './ocr-source.resolver';
import { ocrFailure, sameIdentity, ocrCustodyProof } from './ocr-source.policy';
import type { OcrIdentity, OcrTarget } from './ocr-source.policy';

export function ocrPublicProof(i: OcrIdentity) {
  return {
    id: i.target.id,
    documentoId: i.documentoId,
    version: i.version,
    empresa: i.empresa,
    sha256: i.sha256,
    bytes: i.bytes,
    attemptId: i.target.kind === 'TEMP' ? i.target.attemptId : null,
  };
}
export type OcrSourceRef = {
  kind: 'FILE' | 'TEMP';
  issuer: string;
  capability: string;
  proof: ReturnType<typeof ocrPublicProof>;
};
type Grant = {
  target: OcrTarget;
  authorization: string;
  identity: OcrIdentity;
  expires: number;
  resultExpires: number;
  released: boolean;
  custodyProof?: string;
  busy: boolean;
  closed: boolean;
  allocated?: boolean;
  dir?: string;
  file?: FileHandle;
  offset: number;
  handle?: string;
  provider?: string;
};

/** Ephemeral transport only. No durable job, business mutation, new broker, or extra NATS connection. */
@Injectable()
export class OcrSourceService implements OnModuleInit, OnModuleDestroy {
  private readonly grants = new Map<string, Grant>();
  private readonly subscriptions: Subscription[] = [];
  private nc?: NatsConnection;
  private root?: string;
  private timer?: ReturnType<typeof setInterval>;
  private secret = '';
  private issuer = '';
  private bytes = 0;
  private issuing = 0;
  readonly maxBytes = 20 * 1024 * 1024;
  readonly maxSessions = 4;
  readonly ttlMs = 120000;
  readonly chunkBytes = 32 * 1024;
  /** Transfer120s + configured fallback(default180s) + response/normalization30s. Never extends the byte grant. */
  get fallbackTimeoutSeconds(): number {
    const value = String(
      this.config.get<string>('OCR_FALLBACK_TIMEOUT_SECONDS') ?? '180',
    );
    if (!/^[0-9]+$/.test(value) || Number(value) < 1 || Number(value) > 3600)
      ocrFailure('OCR_V2_TIMEOUT_CONFIG_INVALID');
    return Number(value);
  }
  get requestTimeoutMs(): number {
    return this.ttlMs + this.fallbackTimeoutSeconds * 1000 + 30000;
  }
  constructor(
    private readonly config: ConfigService,
    @Inject(NATS_CLIENT) private readonly nats: ClientProxy,
    private readonly resolver: OcrSourceResolver,
  ) {}
  enabled(): boolean {
    return this.config.get<string>('OCR_SOURCE_V2_ENABLED') === 'true';
  }
  async onModuleInit(): Promise<void> {
    if (!this.enabled()) return;
    void this.requestTimeoutMs;
    this.secret = this.config.get<string>('OCR_SOURCE_CAPABILITY_SECRET') ?? '';
    const subject = this.config.get<string>('OCR_REQUEST_SUBJECT')?.trim();
    const spool = this.config.get<string>('OCR_SOURCE_SPOOL_ROOT');
    if (
      Buffer.byteLength(this.secret) < 32 ||
      this.secret === this.config.get<string>('R2_NAS_PREVIEW_SECRET') ||
      !subject ||
      !/^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)+$/.test(subject) ||
      !spool
    )
      ocrFailure('OCR_SOURCE_CONFIG_REQUIRED');
    try {
      const stat = await lstat(spool);
      if (
        !stat.isDirectory() ||
        stat.isSymbolicLink() ||
        (stat.mode & 0o077) !== 0 ||
        stat.uid !== process.getuid?.()
      )
        ocrFailure('OCR_SOURCE_SPOOL_NOT_PRIVATE');
      if ((await readdir(spool)).some((n) => n.startsWith('ocr-source-')))
        ocrFailure('OCR_STALE_SPOOL_REQUIRES_REVIEW');
      this.root = await mkdtemp(join(spool, 'ocr-source-'));
      await chmod(this.root, 0o700);
    } catch (error) {
      if (
        error instanceof Error &&
        [
          'OCR_SOURCE_SPOOL_NOT_PRIVATE',
          'OCR_STALE_SPOOL_REQUIRES_REVIEW',
        ].includes(error.message)
      )
        throw error;
      ocrFailure('OCR_SOURCE_SPOOL_PREFLIGHT_FAILED');
    }
    this.issuer = `${subject}.source.${randomBytes(16).toString('hex')}`;
    await this.nats.connect();
    this.nc = this.nats.unwrap<NatsConnection>();
    this.payloadLimit();
    for (const op of ['open', 'read', 'close'] as const) {
      this.subscriptions.push(
        this.nc.subscribe(`${this.issuer}.${op}`, {
          callback: (_error, msg) => {
            if (_error || !msg) return;
            void this.handle(op, msg);
          },
        }),
      );
    }
    await this.nc.flush();
    this.timer = setInterval(() => {
      void this.expire().catch(() => {});
    }, 10000);
    this.timer.unref();
  }
  async authorizeActor(
    actor: {
      actorId: number;
      workspaceId: number;
      empresaCodigo: string;
      clienteDestinoId: number;
    },
    authorization?: string,
  ) {
    const a = await this.resolver.authorize(authorization ?? '', false);
    if (
      a.actor !== actor.actorId ||
      a.workspace !== actor.workspaceId ||
      a.empresa !== actor.empresaCodigo ||
      a.cliente !== actor.clienteDestinoId
    )
      ocrFailure('OCR_CONTEXT_DENIED');
  }
  private payloadLimit(): number {
    const n = this.nc?.info?.max_payload;
    if (!Number.isSafeInteger(n) || n! < 2048)
      ocrFailure('OCR_NATS_LIMIT_NOT_ACCREDITED');
    return n!;
  }
  private key(capability: string): string {
    return createHmac('sha256', this.secret)
      .update(this.issuer + ':OCR:' + capability)
      .digest('hex');
  }
  async issue(
    target: OcrTarget,
    authorization?: string,
  ): Promise<OcrSourceRef> {
    if (!this.enabled() || !this.nc || !this.root)
      ocrFailure('OCR_V2_NOT_READY');
    await this.expire();
    if (this.grants.size + this.issuing >= this.maxSessions)
      ocrFailure('OCR_SOURCE_BUSY');
    this.issuing++;
    try {
      const { identity } = await this.resolver.resolve(
        target,
        authorization ?? '',
      );
      if (identity.bytes > this.maxBytes) ocrFailure('OCR_SOURCE_LIMIT');
      const capability = randomBytes(32).toString('base64url');
      this.grants.set(this.key(capability), {
        target,
        authorization: authorization!,
        identity,
        expires: Date.now() + this.ttlMs,
        resultExpires: Date.now() + this.requestTimeoutMs,
        released: false,
        offset: 0,
        busy: false,
        closed: false,
      });
      return {
        kind: target.kind,
        issuer: this.issuer,
        capability,
        proof: ocrPublicProof(identity),
      };
    } finally {
      this.issuing--;
    }
  }

  /** Revalidate after extraction as well; a worker success cannot authorize persistence by itself. */
  async accept(ref: OcrSourceRef, result: any): Promise<void> {
    const grant = this.find(ref.capability);
    if (
      !grant.closed ||
      grant.offset !== grant.identity.bytes ||
      result?.protocolVersion !== 2 ||
      result?.archivoId !==
        (grant.target.kind === 'FILE' ? grant.target.id : null) ||
      result?.documentoId !== grant.identity.documentoId ||
      result?.byteSourceUsed !== grant.provider ||
      result?.archivo?.storageKey != null ||
      result?.archivo?.resolvedPath != null
    )
      ocrFailure('OCR_SOURCE_NOT_CONSUMED');
    const current = await this.resolver.resolve(
      grant.target,
      grant.authorization,
    );
    sameIdentity(grant.identity, current.identity);
    this.assertLive(grant);
  }
  assertEnvelope(payload: unknown): void {
    // Nest adds its request id/envelope; reserve 512 bytes rather than treating metadata as the whole frame.
    if (
      Buffer.byteLength(JSON.stringify({ data: payload })) + 512 >
      this.payloadLimit()
    )
      ocrFailure('OCR_NATS_FRAME_LIMIT');
  }
  private find(capability: unknown): Grant {
    if (
      typeof capability !== 'string' ||
      !/^[A-Za-z0-9_-]{43}$/.test(capability)
    )
      ocrFailure('OCR_SOURCE_DENIED');
    const g = this.grants.get(this.key(capability));
    if (!g) ocrFailure('OCR_SOURCE_EXPIRED');
    this.assertLive(g);
    return g;
  }
  private assertLive(g: Grant): void {
    if (g.released || (g.closed ? g.resultExpires : g.expires) <= Date.now())
      ocrFailure('OCR_SOURCE_EXPIRED');
  }
  private async handle(op: 'open' | 'read' | 'close', msg: Msg): Promise<void> {
    let g: Grant | undefined;
    let acquired = false;
    try {
      if (
        !msg.reply ||
        msg.data.length > Math.min(this.payloadLimit(), 4096) ||
        msg.headers
      )
        ocrFailure('OCR_SOURCE_DENIED');
      const body = JSON.parse(Buffer.from(msg.data).toString('utf8'));
      if (
        !body ||
        Object.keys(body).some(
          (k) =>
            !['capability', 'handle', 'offset', 'maxBytes', 'abort'].includes(
              k,
            ),
        )
      )
        ocrFailure('OCR_SOURCE_DENIED');
      g = this.find(body.capability);
      if (g.busy || g.closed) ocrFailure('OCR_SOURCE_BUSY');
      g.busy = true;
      acquired = true;
      let result: object;
      if (op === 'close' && body.abort === true) {
        await this.cleanup(g);
        g.expires = 0;
        result = { ok: true };
      } else if (op === 'open') result = await this.openGrant(g);
      else {
        if (!g.file || !g.handle || body.handle !== g.handle)
          ocrFailure('OCR_SOURCE_DENIED');
        if (op === 'close') {
          if (g.offset !== g.identity.bytes)
            ocrFailure('OCR_SOURCE_INCOMPLETE');
          const current = await this.resolver.resolve(
            g.target,
            g.authorization,
          );
          sameIdentity(g.identity, current.identity);
          this.assertLive(g);
          await this.cleanup(g);
          this.assertLive(g);
          g.closed = true;
          result = { ok: true };
        } else result = await this.readGrant(g, body);
      }
      if (!(op === 'close' && body.abort === true)) this.assertLive(g);
      this.respond(msg, { ok: true, ...result });
    } catch {
      // SQL/SDK/SMB/Auth errors, paths, tokens and the incoming body never cross the wire or logs.
      this.respond(msg, {
        ok: false,
        code: 'OCR_SOURCE_REAUTHORIZATION_OR_RETRY_REQUIRED',
      });
    } finally {
      if (g && acquired) {
        g.busy = false;
        if (
          g.released ||
          (g.closed ? g.resultExpires : g.expires) <= Date.now()
        )
          await this.expire().catch(() => {});
      }
    }
  }
  private respond(msg: Msg, result: object): void {
    const bytes = Buffer.from(JSON.stringify(result));
    let limit: number;
    try {
      limit = this.payloadLimit();
    } catch {
      return;
    }
    if (bytes.length <= limit) msg.respond(bytes);
    else msg.respond(Buffer.from('{"ok":false,"code":"OCR_NATS_FRAME_LIMIT"}'));
  }
  private async openGrant(g: Grant): Promise<object> {
    try {
      this.assertLive(g);
      const source = await this.resolver.resolve(g.target, g.authorization);
      sameIdentity(g.identity, source.identity);
      this.assertLive(g);
      if (!g.file) {
        if (this.bytes + g.identity.bytes > this.maxBytes * this.maxSessions)
          ocrFailure('OCR_SOURCE_LIMIT');
        this.bytes += g.identity.bytes;
        g.allocated = true;
        try {
          g.dir = await mkdtemp(join(this.root!, 'attempt-'));
          g.file = await open(
            join(g.dir, 'source'),
            constants.O_CREAT |
              constants.O_EXCL |
              constants.O_RDWR |
              constants.O_NOFOLLOW,
            0o600,
          );
          const hash = createHash('sha256');
          let bytes = 0;
          let usedCustody = ocrCustodyProof(source.custody);
          const provider = await this.resolver.consume(
            source,
            async (stream) => {
              for await (const chunk of stream) {
                if (
                  g.released ||
                  g.expires <= Date.now() ||
                  bytes + chunk.byteLength > g.identity.bytes
                )
                  ocrFailure('OCR_SOURCE_INTEGRITY');
                hash.update(chunk);
                let written = 0;
                while (written < chunk.byteLength) {
                  const r = await g.file!.write(
                    chunk,
                    written,
                    chunk.byteLength - written,
                    bytes + written,
                  );
                  if (!r.bytesWritten) ocrFailure('OCR_SOURCE_IO_FAILED');
                  written += r.bytesWritten;
                }
                bytes += chunk.byteLength;
              }
            },
            (custody) => {
              usedCustody = ocrCustodyProof(custody);
            },
          );
          if (
            bytes !== g.identity.bytes ||
            hash.digest('hex') !== g.identity.sha256
          )
            ocrFailure('OCR_SOURCE_INTEGRITY');
          g.custodyProof = usedCustody;
          g.provider = provider;
        } catch (error) {
          await this.cleanup(g);
          throw error;
        }
      }
      const current = await this.resolver.resolve(g.target, g.authorization);
      sameIdentity(g.identity, current.identity);
      if (g.custodyProof !== ocrCustodyProof(current.custody))
        ocrFailure('OCR_CUSTODY_CHANGED');
      this.assertLive(g);
      g.handle ??= randomBytes(24).toString('base64url');
      const chunkBytes = Math.min(
        this.chunkBytes,
        Math.floor((this.payloadLimit() - 1024) / 4) * 3,
      );
      return {
        handle: g.handle,
        bytes: g.identity.bytes,
        sha256: g.identity.sha256,
        filename: g.identity.filename,
        byteSourceUsed: g.provider,
        chunkBytes,
        protocolVersion: 2,
        kind: g.target.kind,
        proof: ocrPublicProof(g.identity),
      };
    } catch (error) {
      g.expires = 0;
      await this.cleanup(g);
      throw error;
    }
  }
  private async readGrant(g: Grant, body: any): Promise<object> {
    if (
      !Number.isSafeInteger(body.offset) ||
      body.offset !== g.offset ||
      g.offset >= g.identity.bytes ||
      !Number.isSafeInteger(body.maxBytes) ||
      body.maxBytes <= 0 ||
      body.maxBytes > this.chunkBytes
    )
      ocrFailure('OCR_SOURCE_OFFSET');
    const size = Math.min(
      body.maxBytes,
      g.identity.bytes - g.offset,
      Math.floor((this.payloadLimit() - 1024) / 4) * 3,
    );
    const buffer = Buffer.alloc(size),
      offset = g.offset;
    const { bytesRead } = await g.file!.read(buffer, 0, size, offset);
    if (bytesRead !== size) ocrFailure('OCR_SOURCE_INTEGRITY');
    g.offset += size;
    return {
      offset,
      data: buffer.toString('base64'),
      eof: g.offset === g.identity.bytes,
    };
  }
  async release(ref: OcrSourceRef): Promise<void> {
    const key = this.key(ref.capability),
      g = this.grants.get(key);
    if (g) {
      g.released = true;
      g.expires = 0;
      g.resultExpires = 0;
    }
    if (g?.busy) {
      g.expires = 0;
      return;
    }
    if (g) {
      await this.cleanup(g);
      this.grants.delete(key);
    }
  }
  private async cleanup(g: Grant): Promise<void> {
    try {
      if (g.file) {
        await g.file.close();
        g.file = undefined;
      }
      if (g.dir) {
        await rm(g.dir, { recursive: true, force: true });
        g.dir = undefined;
      }
      if (g.allocated) {
        this.bytes -= g.identity.bytes;
        g.allocated = false;
      }
    } catch {
      ocrFailure('OCR_SPOOL_CLEANUP_FAILED');
    }
  }
  private async expire(): Promise<void> {
    for (const [key, g] of this.grants)
      if (
        (g.released ||
          (g.closed ? g.resultExpires : g.expires) <= Date.now()) &&
        !g.busy
      ) {
        await this.cleanup(g);
        this.grants.delete(key);
      }
  }
  async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    for (const s of this.subscriptions) s.unsubscribe();
    for (const g of this.grants.values()) {
      g.released = true;
      g.expires = 0;
      g.resultExpires = 0;
      if (!g.busy) await this.cleanup(g);
    }
    // Never adopt/remove another instance's directory. A crash requires private spool housekeeping.
    if (this.root && ![...this.grants.values()].some((g) => g.busy))
      await rm(this.root, { recursive: true, force: true });
  }
}
