jest.mock('@documental/database', () => ({ sql: jest.fn() }));
jest.mock('@documental/shared', () => ({
  NatsSubjects: { AuthValidateToken: 'auth.validate-token' },
}));
import { sql } from '@documental/database';
import { of } from 'rxjs';
import { OcrSourceResolver } from './ocr-source.resolver';
const hash = 'a'.repeat(64),
  target = { kind: 'FILE' as const, id: 10001 };
describe('OCR persisted resolver (T01/T05/T06/T08/T10/T13)', () => {
  let f: any,
    d: any,
    co: any,
    p: any,
    archives: any[],
    nats: any,
    reader: any,
    resolver: OcrSourceResolver;
  beforeEach(() => {
    (sql as unknown as jest.Mock).mockReset();
    f = {
      id: 10001,
      documento_id: 10002,
      version: 3,
      empresa_codigo: 'TEST',
      cliente_destino_id: 1,
      workspace_id: 8,
      expediente_id: 3,
      hash_sha256: hash,
      metadata: { tamanoBytes: 42 },
      storage_key: 'persisted',
      storage_bucket: 'test',
      storage_provider: 'r2',
      nombre_archivo: 'original.pdf',
      estado: 'subido',
    };
    d = { id: 10002, estado: 'confirmado', tipo_documental: 'FACTURA' };
    co = {};
    archives = [];
    p = {
      sub: 4,
      workspaceId: 8,
      empresa: 'TEST',
      clienteDestinoId: 1,
      sistema: 'DOCUMENTAL',
      permisos: { actions: ['ocr.procesar'] },
    };
    nats = { send: jest.fn(() => of({ valid: true, payload: p })) };
    reader = { leerContenidoOcr: jest.fn() };
    (sql as unknown as jest.Mock).mockImplementation(
      (strings: TemplateStringsArray) => {
        const q = strings.join('?');
        if (q.includes('auth.usuario_workspaces'))
          return Promise.resolve([{ id: 8 }]);
        if (q.includes('to_jsonb(f)')) return Promise.resolve([{ f, d, co }]);
        if (q.includes('archivados_documentales'))
          return Promise.resolve(archives);
        if (q.includes('documentos.expedientes'))
          return Promise.resolve([{ id: 3 }]);
        if (q.includes('carga_operaciones WHERE')) return Promise.resolve([co]);
        throw new Error('Unexpected SQL in offline fixture');
      },
    );
    resolver = new OcrSourceResolver(
      { get: () => undefined } as any,
      nats,
      {} as any,
      reader,
    );
  });
  it('T01 selects exact file version, never current-version convenience', async () => {
    const r = await resolver.resolve(target, 'Bearer synthetic');
    expect(r.identity.version).toBe(3);
    expect(r.custody.provider).toBe('r2');
  });
  it('T10 revalidates token and persisted workspace assignment on every resolve', async () => {
    await resolver.resolve(target, 'Bearer synthetic');
    await resolver.resolve(target, 'Bearer synthetic');
    expect(nats.send).toHaveBeenCalledTimes(2);
    nats.send.mockReturnValue(of({ valid: false }));
    await expect(resolver.resolve(target, 'Bearer synthetic')).rejects.toThrow(
      'OCR_AUTH_DENIED',
    );
  });
  it.each([{ empresa_codigo: 'OTHER' }, { cliente_destino_id: 2 }])(
    'T10 rejects tenant mismatch %p',
    (change) => {
      Object.assign(f, change);
      return expect(
        resolver.resolve(target, 'Bearer synthetic'),
      ).rejects.toThrow('OCR_CONTEXT_DENIED');
    },
  );
  it.each(['OP', 'ORDEN_PAGO'])(
    'T05 rejects persisted %s before any read',
    async (tipo) => {
      d.tipo_documental = tipo;
      await expect(
        resolver.resolve(target, 'Bearer synthetic'),
      ).rejects.toThrow('OCR_OP_REFERENCE_FORBIDDEN');
      expect(reader.leerContenidoOcr).not.toHaveBeenCalled();
    },
  );
  it('T08 rejects incomplete identity without inventing a hash or size', async () => {
    f.hash_sha256 = null;
    await expect(resolver.resolve(target, 'Bearer synthetic')).rejects.toThrow(
      'OCR_IDENTITY_NOT_ACCREDITED',
    );
  });
  function temp() {
    co = {
      id: 10003,
      operacion_tipo: 'tmp',
      estado: 'almacenada',
      storage_provider: 'r2',
      storage_bucket: 'test',
      storage_key: 'documentos/tmp/8/10003',
      hash_sha256: hash,
      tamano_bytes: 42,
      nombre_archivo_original: 'factura.pdf',
      expira_en: new Date(Date.now() + 60000),
      metadata: {
        ocrCandidate: {
          attemptId: 'attempt',
          status: 'PROCESSING',
          storageKey: 'documentos/tmp/8/10003',
          tipoEsperado: 'FACTURA',
        },
      },
    };
    return { kind: 'TEMP' as const, id: 10003, attemptId: 'attempt' };
  }
  it('T01 TEMP has no invented file/document and preserves exact attempt', async () => {
    const r = await resolver.resolve(temp(), 'Bearer synthetic');
    expect(r.identity.documentoId).toBeNull();
    expect(r.identity.target.kind).toBe('TEMP');
  });
  it('T06 preserves OP Factura/RH assistance without a global OCR permission or artificial expiry', async () => {
    const t = temp();
    p.permisos.actions = [];
    co.expira_en = new Date(0);
    co.metadata.regularizacionOp = {
      consumer: 'REGULARIZACION_OP',
      tipoRegularizador: 'FACTURA',
      ordenPagoId: 1,
    };
    await expect(
      resolver.resolve(t, 'Bearer synthetic'),
    ).resolves.toHaveProperty('identity');
  });
  it.each(['DONE', 'changed-attempt', 'changed-key', 'promoted'])(
    'T13 stale TEMP %s is rejected without claim repair',
    async (mode) => {
      const t = temp();
      if (mode === 'DONE') co.metadata.ocrCandidate.status = 'DONE';
      if (mode === 'changed-attempt') t.attemptId = 'different';
      if (mode === 'changed-key') co.storage_key = 'new';
      if (mode === 'promoted') co.promovida_en = new Date();
      await expect(resolver.resolve(t, 'Bearer synthetic')).rejects.toThrow(
        'OCR_TEMP_CLAIM_CHANGED',
      );
    },
  );
  it('T05 rejects OP TEMP integration even with caller Factura intent', async () => {
    const t = temp();
    co.metadata.integration = { consumer: 'OP_INITIAL_FILE' };
    await expect(resolver.resolve(t, 'Bearer synthetic')).rejects.toThrow(
      'OCR_OP_REFERENCE_FORBIDDEN',
    );
  });
  it('T12 acquires the institutional exclusion and resolves a transition again before the GET', async () => {
    const connection = {
      unsafe: jest.fn(async (q: string) =>
        q.includes('pg_try')
          ? [{ locked: true }]
          : [{ pg_advisory_unlock: true }],
      ),
      release: jest.fn(),
    };
    (sql as any).reserve = jest.fn(async () => connection);
    const client = { send: jest.fn() };
    resolver = new OcrSourceResolver(
      {
        get: (key: string) =>
          (({ R2_ACCOUNT_ID: 'account', R2_BUCKET: 'test' }) as any)[key],
      } as any,
      nats,
      { getArchivadoClient: () => client } as any,
      reader,
    );
    const source = await resolver.resolve(target, 'Bearer synthetic');
    archives = [
      {
        archivo_id: 10001,
        documento_id: 10002,
        version: 3,
        empresa_codigo: 'TEST',
        cliente_destino_id: 1,
        expediente_id: 3,
        sha256: hash,
        tamano_bytes: 42,
        r2_key: 'persisted',
        r2_bucket: 'test',
        r2_cuenta: 'account',
        confirmado_en: '2026-01-01',
        nas_estado: 'VERIFICADO',
        nas_sha256: hash,
        nas_tamano_bytes: 42,
        nas_verificado_en: '2026-01-01',
        r2_estado: 'PRESENTE',
      },
    ];
    reader.leerContenidoOcr.mockImplementation(() =>
      (async function* () {
        yield Buffer.alloc(42);
      })(),
    );
    const chunks: Uint8Array[] = [];
    expect(
      await resolver.consume(source, async (bytes) => {
        for await (const b of bytes) chunks.push(b);
      }),
    ).toBe('nas');
    expect(client.send).not.toHaveBeenCalled();
    expect(reader.leerContenidoOcr).toHaveBeenCalledTimes(1);
    expect(connection.release).toHaveBeenCalledTimes(1);
    expect(chunks[0].byteLength).toBe(42);
  });
  it('T10/T12 refuses to return a session whose unlock is uncertain', async () => {
    const connection = {
      unsafe: jest.fn(async (q: string) => {
        if (q.includes('pg_try')) return [{ locked: true }];
        throw new Error('unlock failed');
      }),
      release: jest.fn(),
    };
    (sql as any).reserve = jest.fn(async () => connection);
    const client = {
      config: {
        endpoint: async () => ({
          protocol: 'https:',
          hostname: 'account.r2.cloudflarestorage.com',
          path: '/',
        }),
      },
      send: jest.fn(async () => ({
        ContentLength: 42,
        Body: (async function* () {
          yield Buffer.alloc(42);
        })(),
      })),
    };
    resolver = new OcrSourceResolver(
      {
        get: (key: string) =>
          (({ R2_ACCOUNT_ID: 'account', R2_BUCKET: 'test' }) as any)[key],
      } as any,
      nats,
      { getArchivadoClient: () => client } as any,
      reader,
    );
    const source = await resolver.resolve(target, 'Bearer synthetic');
    const sink = async (bytes: AsyncIterable<Uint8Array>) => {
      for await (const _ of bytes) {
      }
    };
    await expect(resolver.consume(source, sink)).rejects.toThrow(
      'ARCHIVADO_EXCLUSION_LIBERACION_INCIERTA',
    );
    expect(connection.release).not.toHaveBeenCalled();
    await expect(resolver.consume(source, sink)).rejects.toThrow(
      'OCR_EXCLUSION_UNCERTAIN',
    );
    expect((sql as any).reserve).toHaveBeenCalledTimes(1);
  });
  it('T10 missing auth never reaches database', async () => {
    await expect(resolver.resolve(target, '')).rejects.toThrow(
      'OCR_AUTH_REQUIRED',
    );
    expect(sql).not.toHaveBeenCalled();
  });
  it.each([
    'OC',
    'OS',
    'GUIA_REMISION',
    'NOTA_INGRESO',
    'FACTURA',
    'RECIBO_HONORARIO',
    'TRANSFERENCIA',
    'PAGO_DETRACCION',
  ])('T03 exact %s uses verified NAS without any R2 read', async (tipo) => {
    d.tipo_documental = tipo;
    archives = [
      {
        archivo_id: 10001,
        documento_id: 10002,
        version: 3,
        empresa_codigo: 'TEST',
        cliente_destino_id: 1,
        expediente_id: 3,
        sha256: hash,
        tamano_bytes: 42,
        r2_key: 'persisted',
        r2_bucket: 'test',
        confirmado_en: '2026-01-01',
        nas_estado: 'VERIFICADO',
        nas_sha256: hash,
        nas_tamano_bytes: 42,
        nas_verificado_en: '2026-01-01',
        r2_estado: 'ELIMINADO_ACREDITADO',
      },
    ];
    reader.leerContenidoOcr.mockImplementation(() =>
      (async function* () {
        yield Buffer.alloc(42);
      })(),
    );
    const source = await resolver.resolve(target, 'Bearer synthetic');
    const data: Uint8Array[] = [];
    await expect(
      resolver.consume(source, async (chunks) => {
        for await (const chunk of chunks) data.push(chunk);
      }),
    ).resolves.toBe('nas');
    expect(reader.leerContenidoOcr).toHaveBeenCalledTimes(1);
    expect(data[0].length).toBe(42);
  });
  it('T10 missing/revoked workspace assignment is denied before source queries', async () => {
    (sql as unknown as jest.Mock).mockResolvedValueOnce([]);
    await expect(resolver.resolve(target, 'Bearer synthetic')).rejects.toThrow(
      'OCR_AUTH_DENIED',
    );
    expect(sql).toHaveBeenCalledTimes(1);
    expect(reader.leerContenidoOcr).not.toHaveBeenCalled();
  });
  it('T10 rejects inconsistent persisted document/company identity', async () => {
    d.cliente_abreviatura = 'OTHER';
    await expect(resolver.resolve(target, 'Bearer synthetic')).rejects.toThrow(
      'OCR_CONTEXT_DENIED',
    );
  });
  it('T12 rejects a newly appeared R2 custody from a different account before GET', async () => {
    const connection = {
      unsafe: jest.fn(async (q: string) =>
        q.includes('pg_try')
          ? [{ locked: true }]
          : [{ pg_advisory_unlock: true }],
      ),
      release: jest.fn(),
    };
    (sql as any).reserve = jest.fn(async () => connection);
    const storage = { getArchivadoClient: jest.fn() };
    resolver = new OcrSourceResolver(
      {
        get: (key: string) =>
          (({ R2_ACCOUNT_ID: 'account', R2_BUCKET: 'test' }) as any)[key],
      } as any,
      nats,
      storage as any,
      reader,
    );
    const source = await resolver.resolve(target, 'Bearer synthetic');
    archives = [
      {
        archivo_id: 10001,
        documento_id: 10002,
        version: 3,
        empresa_codigo: 'TEST',
        cliente_destino_id: 1,
        expediente_id: 3,
        sha256: hash,
        tamano_bytes: 42,
        r2_key: 'persisted',
        r2_bucket: 'test',
        r2_cuenta: 'other-account',
        confirmado_en: '2026-01-01',
        nas_estado: 'PENDIENTE',
        r2_estado: 'PRESENTE',
      },
    ];
    await expect(resolver.consume(source, async () => {})).rejects.toThrow(
      'OCR_R2_CONTEXT_DENIED',
    );
    expect(storage.getArchivadoClient).not.toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalledTimes(1);
  });
  it('T10/T12 uncertain acquisition retains the session and blocks further R2 reads', async () => {
    const connection = {
      unsafe: jest.fn(async () => {
        throw new Error('lost acquisition response');
      }),
      release: jest.fn(),
    };
    (sql as any).reserve = jest.fn(async () => connection);
    const storage = { getArchivadoClient: jest.fn() };
    resolver = new OcrSourceResolver(
      {
        get: (key: string) =>
          (({ R2_ACCOUNT_ID: 'account', R2_BUCKET: 'test' }) as any)[key],
      } as any,
      nats,
      storage as any,
      reader,
    );
    const source = await resolver.resolve(target, 'Bearer synthetic');
    await expect(resolver.consume(source, async () => {})).rejects.toThrow(
      'OCR_EXCLUSION_ACQUISITION_UNCERTAIN',
    );
    expect(connection.release).not.toHaveBeenCalled();
    expect(storage.getArchivadoClient).not.toHaveBeenCalled();
    await expect(resolver.consume(source, async () => {})).rejects.toThrow(
      'OCR_EXCLUSION_UNCERTAIN',
    );
    expect((sql as any).reserve).toHaveBeenCalledTimes(1);
  });
});
