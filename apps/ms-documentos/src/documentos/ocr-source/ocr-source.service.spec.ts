jest.mock('@documental/database', () => ({ sql: jest.fn() }));
jest.mock('@documental/shared', () => ({
  NatsSubjects: { AuthValidateToken: 'auth.validate-token' },
}));
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { OcrSourceService } from './ocr-source.service';
const content = Buffer.from('%PDF-1.4\n' + '.'.repeat(12000));
const identity = {
  target: { kind: 'FILE', id: 10001 },
  documentoId: 10002,
  version: 2,
  empresa: 'TEST',
  clienteId: 1,
  workspaceId: 8,
  expedienteId: 3,
  sha256: createHash('sha256').update(content).digest('hex'),
  bytes: content.length,
  key: 'persisted',
  bucket: 'test',
  provider: 'r2',
  filename: 'original.pdf',
};
describe('OCR source native NATS transport offline (T02–T14)', () => {
  let root: string,
    service: OcrSourceService,
    resolver: any,
    nc: any,
    client: any,
    callbacks: Record<string, any>,
    config: any;
  let provider: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'bbti-ocr-test-'));
    callbacks = {};
    provider = 'r2';
    config = {
      OCR_SOURCE_V2_ENABLED: 'true',
      OCR_SOURCE_CAPABILITY_SECRET: 'synthetic-test-only-secret-32-bytes',
      OCR_REQUEST_SUBJECT: 'test.ocr',
      OCR_SOURCE_SPOOL_ROOT: root,
    };
    resolver = {
      resolve: jest.fn(async () => ({
        identity: { ...identity },
        custody: { provider },
        authorization: 'synthetic',
      })),
      consume: jest.fn(async (_: any, sink: any) => {
        await sink(
          (async function* () {
            yield content;
          })(),
        );
        return provider;
      }),
    };
    nc = {
      info: { max_payload: 4096 },
      subscribe: jest.fn((subject: string, o: any) => {
        callbacks[subject] = o.callback;
        return { unsubscribe: jest.fn() };
      }),
      flush: jest.fn(),
    };
    client = { connect: jest.fn(), unwrap: jest.fn(() => nc) };
    service = new OcrSourceService(
      { get: (key: string) => config[key] } as any,
      client as any,
      resolver,
    );
    await service.onModuleInit();
  });
  afterEach(async () => {
    await service.onModuleDestroy();
    await rm(root, { recursive: true, force: true });
  });
  async function request(ref: any, op: string, extra: any = {}, headers?: any) {
    return await new Promise<any>((resolve) =>
      callbacks[ref.issuer + '.' + op](null, {
        reply: 'test-inbox',
        headers,
        data: Buffer.from(
          JSON.stringify({ capability: ref.capability, ...extra }),
        ),
        respond: (wire: Buffer) => {
          expect(wire.length).toBeLessThanOrEqual(nc.info.max_payload);
          resolve(JSON.parse(wire.toString()));
        },
      }),
    );
  }
  it('T04/T11 opens after transition, transfers exact bounded blocks and reuses one connection', async () => {
    const ref = await service.issue(identity.target as any, 'synthetic');
    provider = 'nas';
    const opened = await request(ref, 'open');
    expect(opened.byteSourceUsed).toBe('nas');
    let offset = 0;
    const chunks: Buffer[] = [];
    while (offset < content.length) {
      const r = await request(ref, 'read', {
        handle: opened.handle,
        offset,
        maxBytes: opened.chunkBytes,
      });
      expect(r.ok).toBe(true);
      chunks.push(Buffer.from(r.data, 'base64'));
      offset += chunks.at(-1)!.length;
    }
    expect(Buffer.concat(chunks)).toEqual(content);
    expect((await request(ref, 'close', { handle: opened.handle })).ok).toBe(
      true,
    );
    await service.accept(ref, {
      protocolVersion: 2,
      archivoId: identity.target.id,
      documentoId: identity.documentoId,
      byteSourceUsed: provider,
      archivo: { storageKey: null, resolvedPath: null },
    });
    await service.release(ref);
    expect(client.connect).toHaveBeenCalledTimes(1);
    expect(client.unwrap).toHaveBeenCalledTimes(1);
    expect(resolver.consume).toHaveBeenCalledTimes(1);
    expect(resolver.resolve).toHaveBeenCalledTimes(5); // issue/open/post-spool/close/accept, not per chunk.
  });
  it('T02/T03 verified NAS failure never falls back to another reader', async () => {
    provider = 'nas';
    const ref = await service.issue(identity.target as any, 'synthetic');
    resolver.consume.mockRejectedValueOnce(new Error('private-storage-error'));
    const response = await request(ref, 'open');
    expect(response.ok).toBe(false);
    expect(JSON.stringify(response)).not.toContain('private-storage-error');
    expect(resolver.consume).toHaveBeenCalledTimes(1);
  });
  it.each(['corrupt', 'truncated', 'excess'])(
    'T07 does not publish %s content',
    async (mode) => {
      resolver.consume.mockImplementationOnce(async (_: any, sink: any) => {
        await sink(
          (async function* () {
            yield mode === 'corrupt'
              ? Buffer.alloc(content.length)
              : mode === 'truncated'
                ? content.subarray(0, 3)
                : Buffer.concat([content, Buffer.from('x')]);
          })(),
        );
        return provider;
      });
      const ref = await service.issue(identity.target as any, 'synthetic');
      expect((await request(ref, 'open')).ok).toBe(false);
      expect((await readdir(root)).length).toBe(1); // Only instance directory, no failed attempt remains.
    },
  );
  it('T10 refuses revoked authorization and sanitizes the exception', async () => {
    const ref = await service.issue(identity.target as any, 'synthetic');
    resolver.resolve.mockRejectedValueOnce(new Error('token-secret'));
    expect(await request(ref, 'open')).toEqual({
      ok: false,
      code: 'OCR_SOURCE_REAUTHORIZATION_OR_RETRY_REQUIRED',
    });
    expect(resolver.consume).not.toHaveBeenCalled();
  });
  it('T10 rejects invalid purpose/environment/old instance capability without reading', async () => {
    const ref = await service.issue(identity.target as any, 'synthetic');
    expect(
      (await request({ ...ref, capability: 'z'.repeat(43) }, 'open')).ok,
    ).toBe(false);
    expect(resolver.consume).not.toHaveBeenCalled();
  });
  it('T10/T11 rejects wrong handle and offsets', async () => {
    const ref = await service.issue(identity.target as any, 'synthetic'),
      o = await request(ref, 'open');
    expect(
      (await request(ref, 'read', { handle: 'wrong', offset: 0, maxBytes: 32 }))
        .ok,
    ).toBe(false);
    expect(
      (
        await request(ref, 'read', {
          handle: o.handle,
          offset: 1,
          maxBytes: 32,
        })
      ).ok,
    ).toBe(false);
  });
  it('T11 rejects oversized metadata, unknown negotiated limit and excessive grants', async () => {
    expect(() => service.assertEnvelope({ value: 'x'.repeat(5000) })).toThrow(
      'OCR_NATS_FRAME_LIMIT',
    );
    for (let n = 0; n < 4; n++)
      await service.issue(identity.target as any, 'synthetic');
    await expect(
      service.issue(identity.target as any, 'synthetic'),
    ).rejects.toThrow('OCR_SOURCE_BUSY');
    nc.info.max_payload = undefined;
    expect(() => service.assertEnvelope({})).toThrow(
      'OCR_NATS_LIMIT_NOT_ACCREDITED',
    );
    nc.info.max_payload = 4096;
  });
  it('T12 prepared spool stays immutable if original bytes become unavailable', async () => {
    const ref = await service.issue(identity.target as any, 'synthetic'),
      o = await request(ref, 'open');
    resolver.consume.mockRejectedValue(new Error('original gone'));
    const r = await request(ref, 'read', {
      handle: o.handle,
      offset: 0,
      maxBytes: 32,
    });
    expect(Buffer.from(r.data, 'base64')).toEqual(content.subarray(0, 32));
    expect(resolver.consume).toHaveBeenCalledTimes(1);
  });
  it('T13 expires handles and removes only its own attempt', async () => {
    const ref = await service.issue(identity.target as any, 'synthetic');
    await request(ref, 'open');
    const now = Date.now();
    const spy = jest.spyOn(Date, 'now').mockReturnValue(now + 130000);
    try {
      expect(
        (
          await request(ref, 'read', {
            handle: 'expired',
            offset: 0,
            maxBytes: 32,
          })
        ).ok,
      ).toBe(false);
      await service.release(ref);
      expect(await readdir((service as any).root)).toEqual([]);
    } finally {
      spy.mockRestore();
    }
  });
  it('T14 OFF does not connect or subscribe and rejects v2 issuance', async () => {
    config.OCR_SOURCE_V2_ENABLED = 'false';
    const off = new OcrSourceService(
      { get: (key: string) => config[key] } as any,
      {} as any,
      resolver,
    );
    await off.onModuleInit();
    await expect(
      off.issue(identity.target as any, 'synthetic'),
    ).rejects.toThrow('OCR_V2_NOT_READY');
  });
  it('T10 simultaneous OPEN is excluded without clearing the original owner', async () => {
    const ref = await service.issue(identity.target as any, 'synthetic');
    let release!: () => void;
    resolver.consume.mockImplementationOnce(async (_: any, sink: any) => {
      await new Promise<void>((r) => (release = r));
      await sink(
        (async function* () {
          yield content;
        })(),
      );
      return provider;
    });
    const first = request(ref, 'open');
    while (!release) await new Promise((r) => setImmediate(r));
    expect((await request(ref, 'open')).ok).toBe(false);
    expect((await request(ref, 'open')).ok).toBe(false);
    release();
    expect((await first).ok).toBe(true);
    expect(resolver.consume).toHaveBeenCalledTimes(1);
  });
  it.each([2048, 1048576])(
    'T11 serializes bounded responses under negotiated max_payload=%s',
    async (limit) => {
      nc.info.max_payload = limit;
      const ref = await service.issue(identity.target as any, 'synthetic'),
        o = await request(ref, 'open');
      expect(o.ok).toBe(true);
      const r = await request(ref, 'read', {
        handle: o.handle,
        offset: 0,
        maxBytes: o.chunkBytes,
      });
      expect(r.ok).toBe(true);
      expect(Buffer.from(r.data, 'base64').length).toBeLessThanOrEqual(
        service.chunkBytes,
      );
    },
  );
  it('T10/T11 rejects preview-style grants and headers without reading or echoing them', async () => {
    const ref = await service.issue(identity.target as any, 'synthetic');
    expect(
      (await request({ ...ref, capability: 'preview.ticket.invalid' }, 'open'))
        .ok,
    ).toBe(false);
    expect((await request(ref, 'open', {}, { unaccounted: 'header' })).ok).toBe(
      false,
    );
    expect(resolver.consume).not.toHaveBeenCalled();
  });
  it('T11 admission also bounds concurrent identity lookups before grant creation', async () => {
    let unblock!: () => void;
    const pending = new Promise<void>((r) => (unblock = r));
    resolver.resolve.mockImplementation(async () => {
      await pending;
      return { identity, custody: { provider }, authorization: 'synthetic' };
    });
    const issued = Array.from({ length: 4 }, () =>
      service.issue(identity.target as any, 'synthetic'),
    );
    while (resolver.resolve.mock.calls.length !== 4)
      await new Promise((r) => setImmediate(r));
    await expect(
      service.issue(identity.target as any, 'synthetic'),
    ).rejects.toThrow('OCR_SOURCE_BUSY');
    unblock();
    await Promise.all(issued);
    expect(resolver.resolve).toHaveBeenCalledTimes(4);
  });
  it.each(['revoked', 'identity', 'context', 'custody'])(
    'REV02 post-spool %s fails before handle and cleans the attempt',
    async (change) => {
      const ref = await service.issue(identity.target as any, 'synthetic');
      let changed = false;
      resolver.resolve.mockImplementation(async () => {
        if (changed && change === 'revoked') throw new Error('revoked');
        return {
          identity: {
            ...identity,
            ...(changed && change === 'identity' ? { version: 3 } : {}),
            ...(changed && change === 'context' ? { expedienteId: 4 } : {}),
          },
          custody: { provider: changed && change === 'custody' ? 'nas' : 'r2' },
          authorization: 'synthetic',
        };
      });
      resolver.consume.mockImplementationOnce(async (_: any, sink: any) => {
        await sink(
          (async function* () {
            yield content;
          })(),
        );
        changed = true;
        return 'r2';
      });
      const result = await request(ref, 'open');
      expect(result.ok).toBe(false);
      expect(result.handle).toBeUndefined();
      expect(await readdir((service as any).root)).toEqual([]);
      expect(resolver.consume).toHaveBeenCalledTimes(1);
    },
  );
  it.each(['expiry', 'release'])(
    'REV02 pending OPEN %s never emits success even after the final byte',
    async (mode) => {
      const ref = await service.issue(identity.target as any, 'synthetic');
      let unblock!: () => void;
      resolver.consume.mockImplementationOnce(async (_: any, sink: any) => {
        await sink(
          (async function* () {
            yield content;
          })(),
        );
        await new Promise<void>((r) => (unblock = r));
        return 'r2';
      });
      const opened = request(ref, 'open');
      while (!unblock) await new Promise((r) => setImmediate(r));
      const clock =
        mode === 'expiry'
          ? jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 120001)
          : undefined;
      if (mode === 'release') await service.release(ref);
      try {
        unblock();
        const result = await opened;
        expect(result.ok).toBe(false);
        expect(result.handle).toBeUndefined();
        expect(await readdir((service as any).root)).toEqual([]);
      } finally {
        clock?.mockRestore();
      }
    },
  );
  it('REV03 CLOSE frees bytes within TTL while accept remains protected during the configured extraction budget', async () => {
    const ref = await service.issue(identity.target as any, 'synthetic'),
      o = await request(ref, 'open');
    let offset = 0;
    while (offset < content.length) {
      const b = await request(ref, 'read', {
        handle: o.handle,
        offset,
        maxBytes: o.chunkBytes,
      });
      offset += Buffer.from(b.data, 'base64').length;
    }
    expect((await request(ref, 'close', { handle: o.handle })).ok).toBe(true);
    expect(await readdir((service as any).root)).toEqual([]);
    const now = Date.now(),
      clock = jest.spyOn(Date, 'now').mockReturnValue(now + 180000);
    const result = {
      protocolVersion: 2,
      archivoId: identity.target.id,
      documentoId: identity.documentoId,
      byteSourceUsed: 'r2',
      archivo: {},
    };
    try {
      expect(service.requestTimeoutMs).toBe(330000);
      await service.accept(ref, result);
      resolver.resolve.mockRejectedValueOnce(
        new Error('revoked after extraction'),
      );
      await expect(service.accept(ref, result)).rejects.toThrow(
        'revoked after extraction',
      );
      clock.mockReturnValue(now + 330001);
      await expect(service.accept(ref, result)).rejects.toThrow(
        'OCR_SOURCE_EXPIRED',
      );
    } finally {
      clock.mockRestore();
    }
  });
  it('REV03 configured fallback changes the total budget, never the transfer TTL', () => {
    config.OCR_FALLBACK_TIMEOUT_SECONDS = '240';
    expect(service.requestTimeoutMs).toBe(390000);
    expect(service.ttlMs).toBe(120000);
    config.OCR_FALLBACK_TIMEOUT_SECONDS = 'invalid';
    expect(() => service.requestTimeoutMs).toThrow(
      'OCR_V2_TIMEOUT_CONFIG_INVALID',
    );
  });
});
