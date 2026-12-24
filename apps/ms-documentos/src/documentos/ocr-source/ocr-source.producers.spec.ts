jest.mock('@documental/database', () => ({ sql: jest.fn() }));
jest.mock('@documental/shared', () => ({
  NatsSubjects: { OcrProcesarArchivo: 'ocr.test' },
}));
import { of, NEVER, throwError, timer, map } from 'rxjs';
import { TmpRepository } from '../tmp/tmp.repository';
import { DocumentosService } from '../documentos.service';
import { TmpService } from '../tmp/tmp.service';
const ref = {
  kind: 'FILE',
  issuer: 'test.ocr.source.owner',
  capability: 'synthetic',
};
function source() {
  return {
    enabled: () => true,
    requestTimeoutMs: 330000,
    fallbackTimeoutSeconds: 180,
    authorizeActor: jest.fn(async () => {}),
    issue: jest.fn(async () => ref),
    assertEnvelope: jest.fn(),
    accept: jest.fn(async () => {}),
    release: jest.fn(async () => {}),
  };
}
function fileSetup() {
  const order: string[] = [];
  const file = {
    id: 10001,
    documento_id: 10002,
    cliente_abreviatura: 'TEST',
    storage_provider: 'r2',
    storage_key: 'private-original',
    metadata: {},
    documento_tipo_documental: 'FACTURA',
  };
  const repo = {
    findArchivoById: jest.fn(async () => file),
    saveOcrResultado: jest.fn(async () => {
      order.push('persist');
      return {};
    }),
  };
  const nats: any = {
    send: jest.fn(() =>
      of({
        ok: true,
        protocolVersion: 2,
        archivoId: 10001,
        documentoId: 10002,
        archivo: {},
        tipoDocumental: 'FACTURA',
      }),
    ),
  };
  const src = source();
  src.accept.mockImplementation(async () => {
    order.push('authorize-result');
  });
  const service = new DocumentosService(
    repo as any,
    {} as any,
    {} as any,
    nats as any,
    {} as any,
    {} as any,
    undefined,
    src as any,
  );
  return { order, file, repo, nats, src, service };
}
function tempSetup() {
  const actor: any = {
    actorId: 4,
    workspaceId: 8,
    empresaCodigo: 'TEST',
    clienteDestinoId: 1,
    idempotencyKey: 'synthetic',
  };
  const row: any = {
    id: 10003,
    estado: 'almacenada',
    storage_provider: 'r2',
    storage_bucket: 'test',
    storage_key: 'documentos/tmp/8/10003',
    empresa_codigo: 'TEST',
    nombre_archivo_original: 'original.pdf',
    expira_en: new Date(Date.now() + 60000),
    metadata: {},
    hash_sha256: 'a'.repeat(64),
    tamano_bytes: 42,
  };
  const repo = {
    locked: jest.fn(async (_: any, work: any) => work({})),
    own: jest.fn(async () => row),
    ocrProcessing: jest.fn(async (_: any, __: any, tipo: any, claim: any) => {
      row.metadata.ocrCandidate = {
        ...claim,
        status: 'PROCESSING',
        tipoEsperado: tipo,
      };
    }),
    ocrReleaseUndispatched: jest.fn(
      async (_: any, __: any, ___: any, tipo: string, claim: any) => {
        const current = row.metadata.ocrCandidate;
        if (
          row.promovida_en ||
          row.archivo_id ||
          row.documento_id ||
          row.metadata.integration ||
          !current ||
          current.status !== 'PROCESSING' ||
          current.attemptId !== claim.attemptId ||
          current.storageKey !== claim.storageKey ||
          current.tipoEsperado !== tipo ||
          JSON.stringify(current.contextoCarga) !==
            JSON.stringify(claim.contextoCarga)
        )
          return false;
        delete row.metadata.ocrCandidate;
        return true;
      },
    ),
    ocrDone: jest.fn(async () => true),
  };
  const storage = { statObject: jest.fn(async () => ({ exists: true })) };
  const nats: any = { send: jest.fn(() => of({ ok: true })) };
  const src = source();
  const service = new TmpService(
    repo as any,
    { get: () => undefined } as any,
    storage as any,
    nats as any,
    {} as any,
    undefined,
    undefined,
    undefined,
    undefined,
    src as any,
  );
  return { actor, row, repo, storage, nats, src, service };
}
describe('Both OCR producers keep admission/persistence boundaries (T01/T05/T06/T07/T13)', () => {
  it('FILE delegates a typed reference without original locator and authorizes before persistence', async () => {
    const f = fileSetup();
    await f.service.procesarOcrArchivo(
      10001,
      { reprocesar: true },
      'Bearer synthetic',
    );
    expect(f.src.issue).toHaveBeenCalledWith(
      { kind: 'FILE', id: 10001 },
      'Bearer synthetic',
    );
    const payload = f.nats.send.mock.calls[0][1];
    expect(payload.protocolVersion).toBe(2);
    expect(payload.storageKey).toBeUndefined();
    expect(f.order).toEqual(['authorize-result', 'persist']);
    expect(f.src.release).toHaveBeenCalledTimes(1);
  });
  it('FILE OP persisted semantics block before NATS and capability creation', async () => {
    const f = fileSetup();
    f.file.metadata = { rol: 'ARCHIVO_INICIAL_OP' };
    await expect(
      f.service.procesarOcrArchivo(10001, {
        reprocesar: true,
        tipoEsperado: 'FACTURA',
      }),
    ).rejects.toMatchObject({
      status: 403,
      message: 'OCR_OP_REFERENCE_FORBIDDEN',
    });
    expect(f.nats.send).not.toHaveBeenCalled();
    expect(f.src.issue).not.toHaveBeenCalled();
  });
  it('FILE integrity/authorization failure never persists a worker success', async () => {
    const f = fileSetup();
    f.src.accept.mockRejectedValueOnce(new Error('OCR_SOURCE_NOT_CONSUMED'));
    await expect(
      f.service.procesarOcrArchivo(
        10001,
        { reprocesar: true },
        'Bearer synthetic',
      ),
    ).rejects.toThrow('OCR_SOURCE_NOT_CONSUMED');
    expect(f.repo.saveOcrResultado).not.toHaveBeenCalled();
    expect(f.src.release).toHaveBeenCalledTimes(1);
  });
  it.each(['FACTURA', 'RECIBO_HONORARIO', 'OC', 'OS'])(
    'TEMP %s delegates its persisted attempt without fake file/document IDs',
    async (tipo) => {
      const f = tempSetup();
      await f.service.procesarOcr(
        10003,
        f.actor,
        tipo,
        undefined,
        'Bearer synthetic',
      );
      expect(f.src.authorizeActor).toHaveBeenCalledWith(
        f.actor,
        'Bearer synthetic',
      );
      expect(f.src.issue).toHaveBeenCalledWith(
        {
          kind: 'TEMP',
          id: 10003,
          attemptId: f.row.metadata.ocrCandidate.attemptId,
        },
        'Bearer synthetic',
      );
      expect(f.nats.send.mock.calls[0][1]).toEqual(
        expect.objectContaining({
          protocolVersion: 2,
          archivoId: null,
          documentoId: null,
          sourceRef: ref,
        }),
      );
      expect(f.nats.send.mock.calls[0][1].storageKey).toBeUndefined();
      expect(f.repo.ocrDone).toHaveBeenCalledTimes(1);
    },
  );
  it('TEMP OP integration is rejected before physical HEAD, claim and dispatch', async () => {
    const f = tempSetup();
    f.row.metadata.integration = { consumer: 'OP_INITIAL_FILE' };
    await expect(
      f.service.procesarOcr(
        10003,
        f.actor,
        'FACTURA',
        undefined,
        'Bearer synthetic',
      ),
    ).rejects.toThrow('OCR_OP_REFERENCE_FORBIDDEN');
    expect(f.storage.statObject).not.toHaveBeenCalled();
    expect(f.repo.ocrProcessing).not.toHaveBeenCalled();
    expect(f.nats.send).not.toHaveBeenCalled();
  });
  it('TEMP invalid authorization cannot leave a new PROCESSING claim', async () => {
    const f = tempSetup();
    f.src.authorizeActor.mockRejectedValueOnce(new Error('OCR_AUTH_DENIED'));
    await expect(
      f.service.procesarOcr(
        10003,
        f.actor,
        'FACTURA',
        undefined,
        'Bearer synthetic',
      ),
    ).rejects.toThrow('OCR_AUTH_DENIED');
    expect(f.repo.locked).not.toHaveBeenCalled();
    expect(f.repo.ocrProcessing).not.toHaveBeenCalled();
  });
  it('TEMP changed context after source.close retains the original late-result error and no write', async () => {
    const f = tempSetup();
    f.src.accept.mockRejectedValueOnce(
      new Error('OCR_SOURCE_IDENTITY_CHANGED'),
    );
    await expect(
      f.service.procesarOcr(
        10003,
        f.actor,
        'FACTURA',
        undefined,
        'Bearer synthetic',
      ),
    ).rejects.toThrow('TEMP_OCR_STALE_RESULT_DISCARDED');
    expect(f.repo.ocrDone).not.toHaveBeenCalled();
    expect(f.src.release).toHaveBeenCalledTimes(1);
  });
  it.each(['DONE', 'PROCESSING'])(
    'TEMP %s does not create a capability or redispatch',
    async (status) => {
      const f = tempSetup();
      f.row.metadata.ocrCandidate = {
        status,
        tipoEsperado: 'FACTURA',
        resultado: { ok: true },
      };
      await f.service.procesarOcr(
        10003,
        f.actor,
        'FACTURA',
        undefined,
        'Bearer synthetic',
      );
      expect(f.src.issue).not.toHaveBeenCalled();
      expect(f.nats.send).not.toHaveBeenCalled();
      expect(f.repo.ocrProcessing).not.toHaveBeenCalled();
    },
  );
  it.each(['busy', 'envelope'])(
    'REV01 deterministic pre-send %s compensates only its claim and permits a fresh attempt',
    async (mode) => {
      const f = tempSetup();
      if (mode === 'busy')
        f.src.issue.mockRejectedValueOnce(new Error('OCR_SOURCE_BUSY'));
      else
        f.src.assertEnvelope.mockImplementationOnce(() => {
          throw new Error('OCR_NATS_FRAME_LIMIT');
        });
      await expect(
        f.service.procesarOcr(
          10003,
          f.actor,
          'FACTURA',
          undefined,
          'Bearer synthetic',
        ),
      ).rejects.toThrow();
      expect(f.nats.send).not.toHaveBeenCalled();
      expect(f.row.metadata.ocrCandidate).toBeUndefined();
      expect(f.repo.ocrReleaseUndispatched).toHaveBeenCalledTimes(1);
      await f.service.procesarOcr(
        10003,
        f.actor,
        'FACTURA',
        undefined,
        'Bearer synthetic',
      );
      expect(f.repo.ocrProcessing).toHaveBeenCalledTimes(2);
      expect(f.nats.send).toHaveBeenCalledTimes(1);
    },
  );
  it('REV01 old compensation cannot remove a replaced attempt', async () => {
    const f = tempSetup();
    f.src.issue.mockImplementationOnce(async () => {
      f.row.metadata.ocrCandidate = {
        ...f.row.metadata.ocrCandidate,
        attemptId: 'new-attempt',
      };
      throw new Error('OCR_SOURCE_BUSY');
    });
    await expect(
      f.service.procesarOcr(
        10003,
        f.actor,
        'FACTURA',
        undefined,
        'Bearer synthetic',
      ),
    ).rejects.toThrow('OCR_SOURCE_BUSY');
    expect(f.row.metadata.ocrCandidate.attemptId).toBe('new-attempt');
    expect(f.nats.send).not.toHaveBeenCalled();
  });
  it.each(['sync', 'observable'])(
    'REV01 invoked send %s error keeps PROCESSING',
    async (mode) => {
      const f = tempSetup();
      f.nats.send.mockImplementation(() => {
        if (mode === 'sync') throw new Error('uncertain send');
        return throwError(() => new Error('uncertain send'));
      });
      await expect(
        f.service.procesarOcr(
          10003,
          f.actor,
          'FACTURA',
          undefined,
          'Bearer synthetic',
        ),
      ).rejects.toThrow('uncertain send');
      expect(f.row.metadata.ocrCandidate.status).toBe('PROCESSING');
      expect(f.repo.ocrReleaseUndispatched).not.toHaveBeenCalled();
    },
  );
  it('REV01/REV03 total timeout after send leaves the claim uncertain, with no persistence or compensation', async () => {
    jest.useFakeTimers();
    try {
      const f = tempSetup();
      f.nats.send.mockReturnValue(NEVER);
      const result = f.service.procesarOcr(
        10003,
        f.actor,
        'FACTURA',
        undefined,
        'Bearer synthetic',
      );
      const rejected = expect(result).rejects.toThrow();
      await jest.advanceTimersByTimeAsync(330001);
      await rejected;
      expect(f.row.metadata.ocrCandidate.status).toBe('PROCESSING');
      expect(f.repo.ocrDone).not.toHaveBeenCalled();
      expect(f.repo.ocrReleaseUndispatched).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });
  it('REV01 repository compensation is a single guarded CAS UPDATE on the caller mutex connection', async () => {
    const c: any = jest.fn(async () => [{ id: 10003 }]),
      repo = new TmpRepository();
    const actor: any = {
      actorId: 4,
      workspaceId: 8,
      empresaCodigo: 'TEST',
      clienteDestinoId: 1,
    };
    const claim = {
      attemptId: 'exact-attempt',
      storageKey: 'exact-key',
      contextoCarga: { areaOrigen: 'COMPRAS' },
      hash: 'a'.repeat(64),
      bytes: 42,
    };
    expect(
      await repo.ocrReleaseUndispatched(c, 10003, actor, 'FACTURA', claim),
    ).toBe(true);
    expect(c).toHaveBeenCalledTimes(1);
    const q = c.mock.calls[0][0].join('?');
    for (const guard of [
      "estado='almacenada'",
      'promovida_en IS NULL',
      'archivo_id IS NULL',
      'documento_id IS NULL',
      "'{ocrCandidate,status}'='PROCESSING'",
      "'{ocrCandidate,attemptId}'",
      "'{ocrCandidate,storageKey}'",
      "'{ocrCandidate,contextoCarga}'",
      "COALESCE(metadata->'integration','null'::jsonb)='null'::jsonb",
      'actor_id=',
      'workspace_id=',
      'hash_sha256=',
      'tamano_bytes=',
    ])
      expect(q).toContain(guard);
    expect(q).not.toContain('DELETE FROM');
    expect(c.mock.calls[0]).toContain(claim.attemptId);
    c.mockResolvedValueOnce([]);
    expect(
      await repo.ocrReleaseUndispatched(c, 10003, actor, 'FACTURA', claim),
    ).toBe(false);
  });
  it.each(['promoted', 'confirmed', 'reserved', 'document-linked'])(
    'REV01 compensation preserves %s state established by another writer',
    async (mode) => {
      const f = tempSetup();
      f.src.issue.mockImplementationOnce(async () => {
        if (mode === 'promoted') f.row.promovida_en = new Date();
        if (mode === 'confirmed') f.row.archivo_id = 10004;
        if (mode === 'document-linked') f.row.documento_id = 10005;
        if (mode === 'reserved')
          f.row.metadata.integration = { consumer: 'COMPRAS_TEMP_DOCUMENTAL' };
        throw new Error('OCR_SOURCE_BUSY');
      });
      await expect(
        f.service.procesarOcr(
          10003,
          f.actor,
          'FACTURA',
          undefined,
          'Bearer synthetic',
        ),
      ).rejects.toThrow('OCR_SOURCE_BUSY');
      expect(f.row.metadata.ocrCandidate.status).toBe('PROCESSING');
      expect(f.nats.send).not.toHaveBeenCalled();
    },
  );
  it('REV03 FILE permits a180s result past the byte TTL and still authorizes before persistence', async () => {
    jest.useFakeTimers();
    try {
      const f = fileSetup();
      f.nats.send.mockReturnValue(
        timer(180000).pipe(map(() => ({ ok: true }))),
      );
      const pending = f.service.procesarOcrArchivo(
        10001,
        { reprocesar: true },
        'Bearer synthetic',
      );
      await jest.advanceTimersByTimeAsync(180001);
      await pending;
      expect(f.order).toEqual(['authorize-result', 'persist']);
    } finally {
      jest.useRealTimers();
    }
  });
  it('REV03 FILE total timeout never persists a result', async () => {
    jest.useFakeTimers();
    try {
      const f = fileSetup();
      f.nats.send.mockReturnValue(NEVER);
      const pending = f.service.procesarOcrArchivo(
        10001,
        { reprocesar: true },
        'Bearer synthetic',
      );
      const rejected = expect(pending).rejects.toThrow();
      await jest.advanceTimersByTimeAsync(330001);
      await rejected;
      expect(f.repo.saveOcrResultado).not.toHaveBeenCalled();
      expect(f.src.accept).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });
  it('REV03 legacy FILE retains its historical response path without the new V2 timeout', async () => {
    const f = fileSetup();
    f.src.enabled = () => false;
    const reply = of({ ok: false });
    const piped = jest.spyOn(reply, 'pipe');
    f.nats.send.mockReturnValue(reply);
    await f.service.procesarOcrArchivo(
      10001,
      { reprocesar: true },
      'Bearer synthetic',
    );
    expect(piped).not.toHaveBeenCalled();
    expect(f.src.issue).not.toHaveBeenCalled();
  });
  it('REV01 optional JSON null reservation fields remain unchanged and do not strand a new unsent claim', async () => {
    const f = tempSetup();
    Object.assign(f.row.metadata, {
      integration: null,
      destinoReservado: null,
      documentalResult: null,
    });
    f.src.issue.mockRejectedValueOnce(new Error('OCR_SOURCE_BUSY'));
    await expect(
      f.service.procesarOcr(
        10003,
        f.actor,
        'FACTURA',
        undefined,
        'Bearer synthetic',
      ),
    ).rejects.toThrow('OCR_SOURCE_BUSY');
    expect(f.row.metadata.ocrCandidate).toBeUndefined();
    expect(f.row.metadata).toEqual({
      integration: null,
      destinoReservado: null,
      documentalResult: null,
    });
  });
});
