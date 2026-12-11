jest.mock('@documental/shared', () => ({
  NatsSubjects: { OcrProcesarArchivo: 'ocr.procesar-archivo' },
}));
jest.mock('@documental/database', () => ({ sql: {} }));
import { TmpService } from './tmp.service';
import { TmpController } from './tmp.controller';
import { NotFoundException } from '@nestjs/common';

describe('TEMP staging/promoción', () => {
  const actor = { actorId: 6, workspaceId: 12, empresaCodigo: 'BBTI', clienteDestinoId: 2, idempotencyKey: 'key', requestId: 'req', correlationId: 'corr' };
  let row: any, repo: any, storage: any, service: TmpService;
  const destination = 'documentos/2026/09/BBTI/50__pago.pdf';
  beforeEach(() => {
    row = { id: 50, actor_id: 6, workspace_id: 12, empresa_codigo: 'BBTI', cliente_destino_id: 2,
      estado: 'almacenada', metadata: {}, hash_sha256: 'a'.repeat(64), tamano_bytes: 9,
      storage_key: 'documentos/tmp/12/50',
    nombre_archivo_original: 'factura.pdf', storage_bucket: 'lab', promovida_en: null };
    repo = { locked: jest.fn(async (_: any, work: any) => work({})),
      reserve: jest.fn(async () => row),
      own: jest.fn(async (_: any, id: any, a: any) => { if (a.actorId !== 6 || a.workspaceId !== 12) throw new NotFoundException(); return { ...row }; }),
      bind: jest.fn(async (_: any, r: any, d: any, key: any) => { row.metadata = { destinoReservado: d, promocionIdentity: key }; }),
      staged: jest.fn(async () => { row.estado = 'almacenada'; }),
      promoted: jest.fn(async (_: any, __: any, ___: any, key: string) => { row.promovida_en = new Date(); row.destino_storage_key = key; row.estado = 'requiere_reconciliacion'; }),
      cleaned: jest.fn(async () => { row.estado = 'completada'; }),
    };
    const physical = new Map<string, { hashSha256: string; tamanoBytes: number; operationIdentity?: string }>();
    physical.set(row.storage_key, { hashSha256: row.hash_sha256, tamanoBytes: 9 });
    storage = {
      putObject: jest.fn(),
      copyObject: jest.fn(async (input: any) => {
        physical.set(input.destinationKey, {
          hashSha256: input.hashSha256,
          tamanoBytes: input.tamanoBytes,
          operationIdentity: input.operationIdentity,
        });
      }),
      verifyExistingObject: jest.fn(async (input: any) => {
        const object = physical.get(input.destinationKey);
        if (!object ||
            object.hashSha256 !== input.hashSha256 ||
            object.tamanoBytes !== input.tamanoBytes ||
            object.operationIdentity !== input.operationIdentity) {
          throw new Error('DESTINATION_IDENTITY_CONFLICT');
        }
      }),
      deleteObject: jest.fn(async (input: any) => { physical.delete(input.key); }),
      statObject: jest.fn(async (input: any) => {
        const object = physical.get(input.key);
        return object ? { exists: true, ...object } : { exists: false };
      }),
    };
    service = new TmpService(
      repo,
      { get: () => 'lab' } as any,
      storage,
      { send: jest.fn() } as any,
      { getTempPreviewUrl: jest.fn() } as any,
    );
  });
  it('reserva y almacena usando buffer existente, sin documento ni OCR', async () => {
    row.estado = 'iniciada';
    await service.reserve(actor, { originalname: 'pago.pdf', mimetype: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n') });
    expect(repo.reserve).toHaveBeenCalled(); expect(storage.putObject).toHaveBeenCalledTimes(1); expect(repo.staged).toHaveBeenCalledTimes(1);
  });
  it('consulta propia', async () => { expect((await service.consult(50, actor)).estado).toBe('STAGED'); });
  it.each([{ ...actor, actorId: 7 }, { ...actor, workspaceId: 99 }])('rechaza consulta ajena', async a => {
    await expect(service.consult(50, a)).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.statObject).not.toHaveBeenCalled();
  });
  it('promueve con copy, verifica, persiste y borra inmediatamente', async () => {
    expect((await service.promote(50, actor, destination)).estado).toBe('PROMOTED');
    expect(storage.copyObject).toHaveBeenCalledTimes(1);
    expect(storage.statObject).toHaveBeenCalledWith(expect.objectContaining({ key: destination }));
    expect(repo.promoted.mock.invocationCallOrder[0]).toBeLessThan(storage.deleteObject.mock.invocationCallOrder[0]);
  });
  it('replay sin copy ni auditoría duplicada', async () => {
    await service.promote(50, actor, destination); await service.promote(50, actor, destination);
    expect(storage.copyObject).toHaveBeenCalledTimes(1); expect(repo.promoted).toHaveBeenCalledTimes(1);
  });
  it('recupera el destino histórico reservado literalmente y conserva su identidad', async () => {
    const historical = 'documentos/carga-segura/2026/08/BBTI/50__pago.pdf';
    row.metadata = { destinoReservado: historical, promocionIdentity: actor.idempotencyKey };
    const result = await service.promote(50, actor, historical);
    expect(result.estado).toBe('PROMOTED');
    expect(storage.copyObject).toHaveBeenCalledWith(expect.objectContaining({ destinationKey: historical }));
    expect(row.destino_storage_key).toBe(historical);
    await service.promote(50, actor, historical);
    expect(storage.copyObject).toHaveBeenCalledTimes(1);
    expect(repo.promoted).toHaveBeenCalledTimes(1);
  });
  it('recupera una promoción histórica ya copiada tras fallo de limpieza', async () => {
    const historical = 'documentos/carga-segura/2026/08/BBTI/50__pago.pdf';
    row.metadata = { destinoReservado: historical, promocionIdentity: actor.idempotencyKey };
    storage.deleteObject.mockRejectedValueOnce(new Error('storage'));
    expect((await service.promote(50, actor, historical)).estado).toBe('CLEANUP_PENDING');
    expect((await service.promote(50, actor, historical)).estado).toBe('PROMOTED');
    expect(storage.copyObject).toHaveBeenCalledTimes(1);
    expect(repo.promoted).toHaveBeenCalledTimes(1);
  });
  it('rechaza un nuevo destino histórico sin reserva', async () => {
    await expect(service.promote(50, actor, 'documentos/carga-segura/2026/09/BBTI/50__pago.pdf')).rejects.toThrow('namespace');
    expect(repo.bind).not.toHaveBeenCalled();
    expect(storage.copyObject).not.toHaveBeenCalled();
  });
  it.each(['identity', 'destination', 'new-layout'])('rechaza alterar una reserva histórica: %s', async change => {
    const historical = 'documentos/carga-segura/2026/08/BBTI/50__pago.pdf';
    row.metadata = { destinoReservado: historical, promocionIdentity: actor.idempotencyKey };
    const key = change === 'destination' ? historical.replace('pago', 'otro') : change === 'new-layout' ? destination : historical;
    await expect(service.promote(50, change === 'identity' ? { ...actor, idempotencyKey: 'otra' } : actor, key)).rejects.toThrow('TMP_DESTINATION_CONFLICT');
    expect(storage.copyObject).not.toHaveBeenCalled();
    expect(repo.bind).not.toHaveBeenCalled();
  });
  it('rechaza una reserva histórica sin identidad persistida', async () => {
    const historical = 'documentos/carga-segura/2026/08/BBTI/50__pago.pdf';
    row.metadata = { destinoReservado: historical };
    await expect(service.promote(50, actor, historical)).rejects.toThrow('TMP_DESTINATION_CONFLICT');
    expect(storage.copyObject).not.toHaveBeenCalled();
  });
  it('destino o identidad incompatible produce conflicto', async () => {
    await service.promote(50, actor, destination);
    await expect(service.promote(50, actor, destination.replace('pago', 'otro'))).rejects.toThrow('TMP_DESTINATION_CONFLICT');
    await expect(service.promote(50, { ...actor, idempotencyKey: 'otra' }, destination)).rejects.toThrow('TMP_DESTINATION_CONFLICT');
  });
  it('fallo delete conserva definitivo y retry recupera limpieza', async () => {
    storage.deleteObject.mockRejectedValueOnce(new Error('storage'));
    expect((await service.promote(50, actor, destination)).estado).toBe('CLEANUP_PENDING');
    expect((await service.promote(50, actor, destination)).estado).toBe('PROMOTED');
    expect(storage.copyObject).toHaveBeenCalledTimes(1); expect(repo.promoted).toHaveBeenCalledTimes(1);
  });
  it('destino no verificado nunca se persiste ni elimina TEMP', async () => {
    storage.statObject.mockImplementation(async (o: any) => ({ exists: o.key === row.storage_key, tamanoBytes: 9, hashSha256: 'a'.repeat(64) }));
    await expect(service.promote(50, actor, destination)).rejects.toThrow('TMP_STORAGE_VERIFICATION_FAILED');
    expect(repo.promoted).not.toHaveBeenCalled(); expect(storage.deleteObject).not.toHaveBeenCalled();
  });
  it.each(['hashSha256', 'tamanoBytes'])('rechaza destino existente con %s distinto sin sobrescribirlo', async field => {
    storage.statObject.mockImplementation(async () => ({ exists: true, tamanoBytes: field === 'tamanoBytes' ? 10 : 9,
      hashSha256: field === 'hashSha256' ? 'b'.repeat(64) : 'a'.repeat(64) }));
    await expect(service.promote(50, actor, destination)).rejects.toThrow('TMP_STORAGE_VERIFICATION_FAILED');
    expect(storage.copyObject).not.toHaveBeenCalled();
    expect(repo.promoted).not.toHaveBeenCalled();
    expect(storage.deleteObject).not.toHaveBeenCalled();
  });
  it('reutiliza destino existente solo tras verificar identidad y contenido', async () => {
    // Simula una primera copia física cuya persistencia DB se interrumpió.
    repo.promoted.mockRejectedValueOnce(new Error('DB'));
    await expect(service.promote(50, actor, destination)).rejects.toThrow('DB');
    expect(storage.copyObject).toHaveBeenCalledTimes(1);

    // El objeto físico permanece; el reintento debe verificarlo sin copiar.
    await service.promote(50, actor, destination);
    expect(storage.copyObject).toHaveBeenCalledTimes(1);
    expect(storage.verifyExistingObject).toHaveBeenCalledWith(expect.objectContaining({
      operationIdentity: 'tmp:50:key', hashSha256: row.hash_sha256, tamanoBytes: 9,
    }));
    expect(repo.promoted).toHaveBeenCalledTimes(2);
  });
  it('rechaza traversal incluso en una reserva histórica coincidente', async () => {
    const historical = 'documentos/carga-segura/2026/08/BBTI/50__..pdf';
    row.metadata = { destinoReservado: historical, promocionIdentity: actor.idempotencyKey };
    await expect(service.promote(50, actor, historical)).rejects.toThrow('namespace');
    expect(storage.copyObject).not.toHaveBeenCalled();
    expect(repo.bind).not.toHaveBeenCalled();
  });
  it('recupera transferencia tras fallo DB con la misma identidad', async () => {
    repo.promoted.mockRejectedValueOnce(new Error('DB'));
    await expect(service.promote(50, actor, destination)).rejects.toThrow('DB');
    expect((await service.promote(50, actor, destination)).estado).toBe('PROMOTED');
    expect(storage.copyObject).toHaveBeenCalledTimes(1);
    expect(storage.verifyExistingObject).toHaveBeenCalledTimes(1);
  });
  it('recupera put con consulta', async () => {
    row.estado = 'iniciada'; expect((await service.consult(50, actor)).estado).toBe('STAGED');
    expect(storage.putObject).not.toHaveBeenCalled();
  });
  it.each(['otro/bucket', 'documentos/2026/09/OTRA/50__pago.pdf', destination.replace('50__','51__'),
    'documentos/2026/13/BBTI/50__pago.pdf', 'documentos/2026/00/BBTI/50__pago.pdf',
    'documentos/2026/09/BBTI/../50__pago.pdf', 'documentos/2026/09/BBTI/50__..pdf',
    'documentos/2026/09/BBTI/50__%2e%2e.pdf', 'documentos/2026/09/BBTI/50__pago\\otro.pdf',
    '/documentos/2026/09/BBTI/50__pago.pdf', 'documentos/2026/09/BBTI/50__' + 'a'.repeat(221),
  ])('rechaza namespace arbitrario %s', async d => {
    await expect(service.promote(50, actor, d)).rejects.toThrow('namespace'); expect(storage.copyObject).not.toHaveBeenCalled();
  });
  it('controller rechaza actor y bucket del body', () => {
    const controller = new TmpController(service);
    expect(() => controller.promote({}, '50', { actorId: 999, destinoStorageKey: destination })).toThrow('Campo TEMP');
    expect(() => controller.reserve({}, { actorId: 999 }, { archivo: [] })).toThrow('únicamente');
  });
});

describe('TEMP OCR candidato sin persistencia documental', () => {
  const actor = {
    actorId: 6,
    workspaceId: 12,
    empresaCodigo: 'BBTI',
    clienteDestinoId: 2,
    idempotencyKey: 'tmp-ocr-test',
    requestId: '11111111-1111-4111-8111-111111111111',
    correlationId: 'corr-tmp-ocr',
  } as any;

  const row = {
    id: 50,
    operacion_tipo: 'tmp',
    actor_id: 6,
    workspace_id: 12,
    empresa_codigo: 'BBTI',
    cliente_destino_id: 2,
    estado: 'almacenada',
    storage_provider: 'r2',
    storage_bucket: 'data-prod',
    storage_key: 'documentos/tmp/12/50',
    nombre_archivo_original: 'factura.pdf',
    tamano_bytes: 1234,
    hash_sha256: 'a'.repeat(64),
    expira_en: new Date(Date.now() + 60 * 60 * 1000),
    metadata: {} as any,
  };

  function fixture(ocrResult: any = {
    ok: true,
    tipoPropuesto: 'FACTURA',
    confidence: 0.98,
    metadata: { ruc: '20123456789' },
  }) {
    const { of } = require('rxjs');

    row.estado = 'almacenada';
    row.storage_provider = 'r2';
    row.storage_bucket = 'data-prod';
    row.storage_key = 'documentos/tmp/12/50';
    row.expira_en = new Date(Date.now() + 60 * 60 * 1000);
    row.metadata = {};

    const repo = {
      locked: jest.fn(async (_key: string, work: any) => work({})),
      own: jest.fn(async () => row),
      ocrProcessing: jest.fn(async (_c: any, _id: number, tipoEsperado: string, identity: any) => {
        row.metadata = {
          ...row.metadata,
          ocrCandidate: {
            status: 'PROCESSING',
            ...identity,
            tipoEsperado,
            startedAt: '2026-09-23T16:00:00.000Z',
          },
        };
      }),
      ocrDone: jest.fn(async (_c: any, _id: number, tipoEsperado: string, resultado: any, identity: any) => {
        row.metadata = {
          ...row.metadata,
          ocrCandidate: {
            status: 'DONE',
            ...identity,
            tipoEsperado,
            completedAt: '2026-09-23T16:00:01.000Z',
            resultado,
          },
        };
      }),
    };

    const storage = {
      statObject: jest.fn().mockResolvedValue({
        exists: true,
        tamanoBytes: 1234,
        hashSha256: 'a'.repeat(64),
      }),
    };

    const nats = {
      send: jest.fn().mockReturnValue(of(ocrResult)),
    };

    const service = new TmpService(
      repo as any,
      { get: jest.fn() } as any,
      storage as any,
      nats as any,
      {
        getTempPreviewUrl: jest.fn().mockResolvedValue({
          tempId: 50,
          filename: 'factura.pdf',
          contentType: 'application/pdf',
          signedUrl: 'http://preview.local/factura.pdf',
          expiresIn: 300,
          expiresAt: '2026-09-23T17:05:00.000Z',
        }),
      } as any,
    );

    const preview = (service as any).preview;

    return { service, repo, storage, nats, preview };
  }

  it('genera preview TEMP propio vigente desde storage persistido', async () => {
    const { service, storage, preview } = fixture();

    const result = await service.previewUrl(50, actor);

    expect(storage.statObject).toHaveBeenCalledTimes(1);
    expect(preview.getTempPreviewUrl).toHaveBeenCalledWith({
      tempId: 50,
      filename: 'factura.pdf',
      storageProvider: 'r2',
      storageBucket: 'data-prod',
      storageKey: 'documentos/tmp/12/50',
    });
    expect(result).toEqual(expect.objectContaining({
      tempId: 50,
      signedUrl: 'http://preview.local/factura.pdf',
    }));
  });

  it('preview TEMP rechaza estado no almacenado antes de firmar', async () => {
    const { service, storage, preview } = fixture();
    row.estado = 'iniciada';

    await expect(service.previewUrl(50, actor))
      .rejects.toThrow('TEMP_PREVIEW_ESTADO_NO_ELEGIBLE');

    expect(storage.statObject).not.toHaveBeenCalled();
    expect(preview.getTempPreviewUrl).not.toHaveBeenCalled();
  });

  // G2_REGULARIZACION_OP_OVER_24H
  it.each(['FACTURA', 'RECIBO_HONORARIO'])(
    'preview TEMP vencido de regularización OP %s sigue disponible',
    async tipo => {
      const { service, storage, preview } = fixture();

      row.expira_en = new Date(Date.now() - 48 * 60 * 60 * 1000);
      row.metadata = {
        regularizacionOp: {
          consumer: 'REGULARIZACION_OP',
          ordenPagoId: 31,
          tipoRegularizador: tipo,
        },
      };

      const result = await service.previewUrl(50, actor);

      expect(result.tempId).toBe(50);
      expect(storage.statObject).toHaveBeenCalledTimes(1);
      expect(preview.getTempPreviewUrl).toHaveBeenCalledTimes(1);
    },
  );

  it('preview TEMP vencido con vínculo OP pero ya promovido no obtiene excepción', async () => {
    const { service, storage, preview } = fixture();

    row.expira_en = new Date(Date.now() - 48 * 60 * 60 * 1000);
    row.metadata = {
      regularizacionOp: {
        consumer: 'REGULARIZACION_OP',
        ordenPagoId: 31,
        tipoRegularizador: 'FACTURA',
      },
    };

    const promoted = { ...row, promovida_en: new Date() };
    const { service: isolatedService, repo } = fixture();
    repo.own.mockResolvedValue(promoted);

    await expect(isolatedService.previewUrl(50, actor))
      .rejects.toThrow('TEMP_EXPIRADO');
  });

  it('preview TEMP expirado no firma ni consulta storage', async () => {
    const { service, storage, preview } = fixture();
    row.expira_en = new Date(Date.now() - 1000);

    await expect(service.previewUrl(50, actor))
      .rejects.toThrow('TEMP_EXPIRADO');

    expect(storage.statObject).not.toHaveBeenCalled();
    expect(preview.getTempPreviewUrl).not.toHaveBeenCalled();
  });

  it('preview TEMP no firma cuando el objeto ya no existe', async () => {
    const { service, storage, preview } = fixture();
    storage.statObject.mockResolvedValueOnce({ exists: false });

    await expect(service.previewUrl(50, actor))
      .rejects.toThrow('TMP_STORAGE_NOT_FOUND');

    expect(preview.getTempPreviewUrl).not.toHaveBeenCalled();
  });

  it('preview TEMP permanece disponible con OCR PROCESSING', async () => {
    const { service, nats, preview } = fixture();

    row.metadata = {
      ocrCandidate: {
        status: 'PROCESSING',
        tipoEsperado: 'FACTURA',
        startedAt: '2026-09-23T16:00:00.000Z',
      },
    };

    const result = await service.previewUrl(50, actor);

    expect(result).toEqual(expect.objectContaining({
      tempId: 50,
      signedUrl: 'http://preview.local/factura.pdf',
    }));
    expect(preview.getTempPreviewUrl).toHaveBeenCalledTimes(1);
    expect(nats.send).not.toHaveBeenCalled();
  });

  it('respeta OCR_REQUEST_SUBJECT configurado para TEMP OCR', async () => {
    const original = process.env.OCR_REQUEST_SUBJECT;
    process.env.OCR_REQUEST_SUBJECT = 'lab.ocr.procesar-archivo';

    try {
      const { service, nats } = fixture();

      await service.procesarOcr(50, actor, 'RECIBO_HONORARIO');

      expect(nats.send).toHaveBeenCalledWith(
        'lab.ocr.procesar-archivo',
        expect.objectContaining({
          storageProvider: 'r2',
          storageKey: 'documentos/tmp/12/50',
          tipoEsperado: 'RECIBO_HONORARIO',
          canalIngreso: 'TEMP_REGULARIZACION_OP',
        }),
      );
    } finally {
      if (original === undefined) {
        delete process.env.OCR_REQUEST_SUBJECT;
      } else {
        process.env.OCR_REQUEST_SUBJECT = original;
      }
    }
  });

  it.each([
    ['FACTURA'],
    ['RECIBO_HONORARIO'],
  ])('procesa %s directamente desde TEMP sin documento ni archivo definitivo', async tipo => {
    const { service, repo, storage, nats } = fixture();

    const result = await service.procesarOcr(50, actor, tipo);

    expect(repo.locked).toHaveBeenCalledWith(
      '50',
      expect.any(Function),
    );

    expect(repo.own).toHaveBeenCalledWith(
      expect.anything(),
      50,
      actor,
    );

    expect(storage.statObject).toHaveBeenCalledWith({
      provider: 'r2',
      bucket: 'data-prod',
      key: 'documentos/tmp/12/50',
    });

    expect(nats.send).toHaveBeenCalledTimes(1);

    expect(nats.send).toHaveBeenCalledWith(
      'ocr.procesar-archivo',
      expect.objectContaining({
        documentoId: null,
        archivoId: null,
        storageProvider: 'r2',
        storageKey: 'documentos/tmp/12/50',
        clienteAbreviatura: 'BBTI',
        areaOrigen: 'FINANZAS',
        tipoEsperado: tipo,
        canalIngreso: 'TEMP_REGULARIZACION_OP',
      }),
    );

    expect(result).toEqual(
      expect.objectContaining({
        tempId: 50,
        documentoId: null,
        archivoId: null,
        temporal: true,
        persistido: false,
        tipoEsperado: tipo,
      }),
    );
  });

  it('rechaza un tipo distinto de FACTURA/RH antes de llamar al worker', async () => {
    const { service, nats } = fixture();

    await expect(
      service.procesarOcr(50, actor, 'PAGO_TRANSFERENCIA'),
    ).rejects.toThrow('TEMP_OCR_TIPO_NO_PERMITIDO');

    expect(nats.send).not.toHaveBeenCalled();
  });

  it('rechaza TEMP que no está almacenado antes de llamar al worker', async () => {
    const { service, repo, nats } = fixture();

    repo.own.mockResolvedValue({
      ...row,
      estado: 'completada',
    });

    await expect(
      service.procesarOcr(50, actor, 'FACTURA'),
    ).rejects.toThrow('TEMP_OCR_ESTADO_NO_ELEGIBLE');

    expect(nats.send).not.toHaveBeenCalled();
  });

  it('usa storageKey del TEMP persistido y no recibe storageKey del cliente', async () => {
    const { service, nats } = fixture();

    await service.procesarOcr(50, actor, 'FACTURA');

    const payload = nats.send.mock.calls[0][1];

    expect(payload.storageKey).toBe('documentos/tmp/12/50');
    expect(payload.nombreOriginal).toBe('factura.pdf');
    expect(payload.documentoId).toBeNull();
    expect(payload.archivoId).toBeNull();
  });

  it('rechaza tempId inválido antes de repositorio y worker', async () => {
    const { service, repo, nats } = fixture();

    await expect(
      service.procesarOcr(0, actor, 'FACTURA'),
    ).rejects.toThrow('tempId inválido');

    expect(repo.locked).not.toHaveBeenCalled();
    expect(nats.send).not.toHaveBeenCalled();
  });

  it('usa el provider contractual r2 persistido por TEMP', async () => {
    const { service, storage, nats } = fixture();

    await service.procesarOcr(50, actor, 'FACTURA');

    expect(storage.statObject).toHaveBeenCalledWith({
      provider: 'r2',
      bucket: 'data-prod',
      key: 'documentos/tmp/12/50',
    });

    expect(nats.send).toHaveBeenCalledWith(
      'ocr.procesar-archivo',
      expect.objectContaining({
        storageProvider: 'r2',
        storageKey: 'documentos/tmp/12/50',
      }),
    );
  });

  it('rechaza storage_provider desconocido antes de OCR', async () => {
    const { service, repo, nats } = fixture();

    repo.own.mockResolvedValue({
      ...row,
      storage_provider: 'otro',
    });

    await expect(
      service.procesarOcr(50, actor, 'FACTURA'),
    ).rejects.toThrow('TEMP_STORAGE_PROVIDER_NO_DISPONIBLE');

    expect(nats.send).not.toHaveBeenCalled();
  });

  it('persiste PROCESSING antes del único dispatch y DONE después de respuesta OCR', async () => {
    const { service, repo, nats } = fixture();

    const result = await service.procesarOcr(50, actor, 'FACTURA');

    expect(repo.ocrProcessing).toHaveBeenCalledTimes(1);
    expect(nats.send).toHaveBeenCalledTimes(1);
    expect(repo.ocrDone).toHaveBeenCalledTimes(1);

    expect(repo.ocrProcessing.mock.invocationCallOrder[0])
      .toBeLessThan(nats.send.mock.invocationCallOrder[0]);
    expect(nats.send.mock.invocationCallOrder[0])
      .toBeLessThan(repo.ocrDone.mock.invocationCallOrder[0]);

    expect(row.metadata.ocrCandidate).toEqual(
      expect.objectContaining({
        status: 'DONE',
        tipoEsperado: 'FACTURA',
      }),
    );

    expect(result).toEqual(
      expect.objectContaining({
        tempId: 50,
        documentoId: null,
        archivoId: null,
        temporal: true,
        persistido: false,
        tipoEsperado: 'FACTURA',
        ocrEstado: 'DONE',
      }),
    );
  });

  it('reutiliza candidato DONE sin segundo dispatch OCR ni acceso storage', async () => {
    const { service, repo, storage, nats } = fixture();

    const first = await service.procesarOcr(50, actor, 'FACTURA');

    expect(first.ocrEstado).toBe('DONE');
    expect(nats.send).toHaveBeenCalledTimes(1);

    storage.statObject.mockClear();
    repo.ocrProcessing.mockClear();
    repo.ocrDone.mockClear();
    nats.send.mockClear();

    const replay = await service.procesarOcr(50, actor, 'FACTURA');

    expect(replay).toEqual(
      expect.objectContaining({
        tempId: 50,
        tipoEsperado: 'FACTURA',
        ocrEstado: 'DONE',
        persistido: false,
      }),
    );
    expect(nats.send).not.toHaveBeenCalled();
    expect(storage.statObject).not.toHaveBeenCalled();
    expect(repo.ocrProcessing).not.toHaveBeenCalled();
    expect(repo.ocrDone).not.toHaveBeenCalled();
  });

  it('PROCESSING no dispara un segundo OCR', async () => {
    const { service, repo, storage, nats } = fixture();

    row.metadata = {
      ocrCandidate: {
        status: 'PROCESSING',
        tipoEsperado: 'FACTURA',
        startedAt: '2026-09-23T16:00:00.000Z',
      },
    };

    const result = await service.procesarOcr(50, actor, 'FACTURA');

    expect(result).toEqual(
      expect.objectContaining({
        tempId: 50,
        tipoEsperado: 'FACTURA',
        ocrEstado: 'PROCESSING',
        persistido: false,
      }),
    );
    expect(nats.send).not.toHaveBeenCalled();
    expect(storage.statObject).not.toHaveBeenCalled();
    expect(repo.ocrProcessing).not.toHaveBeenCalled();
    expect(repo.ocrDone).not.toHaveBeenCalled();
  });

  it.each(['PROCESSING', 'DONE'])(
    '%s con tipo distinto rechaza cambio FACTURA/RH sin dispatch',
    async status => {
      const { service, repo, storage, nats } = fixture();

      row.metadata = {
        ocrCandidate: {
          status,
          tipoEsperado: 'FACTURA',
          ...(status === 'DONE'
            ? { resultado: { ok: true } }
            : { startedAt: '2026-09-23T16:00:00.000Z' }),
        },
      };

      await expect(
        service.procesarOcr(50, actor, 'RECIBO_HONORARIO'),
      ).rejects.toThrow('TEMP_OCR_TIPO_CONFLICT');

      expect(nats.send).not.toHaveBeenCalled();
      expect(storage.statObject).not.toHaveBeenCalled();
      expect(repo.ocrProcessing).not.toHaveBeenCalled();
      expect(repo.ocrDone).not.toHaveBeenCalled();
    },
  );

  it('error o timeout incierto conserva PROCESSING y no marca DONE', async () => {
    const { throwError } = require('rxjs');
    const { service, repo, nats } = fixture();

    nats.send.mockReturnValue(
      throwError(() => new Error('OCR_TIMEOUT_INCIERTO')),
    );

    await expect(
      service.procesarOcr(50, actor, 'FACTURA'),
    ).rejects.toThrow('OCR_TIMEOUT_INCIERTO');

    expect(repo.ocrProcessing).toHaveBeenCalledTimes(1);
    expect(nats.send).toHaveBeenCalledTimes(1);
    expect(repo.ocrDone).not.toHaveBeenCalled();

    expect(row.metadata.ocrCandidate).toEqual(
      expect.objectContaining({
        status: 'PROCESSING',
        tipoEsperado: 'FACTURA',
      }),
    );

    nats.send.mockClear();

    const retry = await service.procesarOcr(50, actor, 'FACTURA');

    expect(retry.ocrEstado).toBe('PROCESSING');
    expect(nats.send).not.toHaveBeenCalled();
    expect(repo.ocrDone).not.toHaveBeenCalled();
  });

  it('deriva clienteAbreviatura exclusivamente del empresa_codigo persistido en TEMP', async () => {
    const { service, nats } = fixture();

    const actorDistinto = {
      ...actor,
      empresaCodigo: 'OTRA_EMPRESA',
    };

    await service.procesarOcr(50, actorDistinto, 'FACTURA');

    expect(nats.send).toHaveBeenCalledWith(
      'ocr.procesar-archivo',
      expect.objectContaining({
        clienteAbreviatura: 'BBTI',
      }),
    );
  });

  it.each(['FACTURA', 'RECIBO_HONORARIO'])(
    'OCR TEMP vencido de regularización OP %s sigue disponible',
    async tipo => {
      const { service, nats, storage } = fixture();

      row.expira_en = new Date(Date.now() - 48 * 60 * 60 * 1000);
      row.metadata = {
        regularizacionOp: {
          consumer: 'REGULARIZACION_OP',
          ordenPagoId: 31,
          tipoRegularizador: tipo,
        },
      };

      const result = await service.procesarOcr(50, actor, tipo);

      expect(result.ocrEstado).toBe('DONE');
      expect(storage.statObject).toHaveBeenCalled();
      expect(nats.send).toHaveBeenCalledTimes(1);
    },
  );

  it('OCR TEMP vencido con tipo distinto del vínculo OP sigue rechazado', async () => {
    const { service, storage, nats } = fixture();

    row.expira_en = new Date(Date.now() - 48 * 60 * 60 * 1000);
    row.metadata = {
      regularizacionOp: {
        consumer: 'REGULARIZACION_OP',
        ordenPagoId: 31,
        tipoRegularizador: 'RECIBO_HONORARIO',
      },
    };

    await expect(service.procesarOcr(50, actor, 'FACTURA'))
      .rejects.toThrow('TEMP_EXPIRADO');

    expect(storage.statObject).not.toHaveBeenCalled();
    expect(nats.send).not.toHaveBeenCalled();
  });

  it('rechaza TEMP expirado antes de storage y OCR', async () => {
    const { service, repo, storage, nats } = fixture();

    repo.own.mockResolvedValue({
      ...row,
      expira_en: new Date(Date.now() - 1000),
    });

    await expect(
      service.procesarOcr(50, actor, 'FACTURA'),
    ).rejects.toThrow('TEMP_EXPIRADO');

    expect(storage.statObject).not.toHaveBeenCalled();
    expect(nats.send).not.toHaveBeenCalled();
  });

  it('Factura Compras derives OCR context from the persisted document scope, not OP defaults',async()=>{
    const {service,nats}=fixture();
    row.metadata.comprasFactura={origen:'COMPRAS',expedienteId:3,documentoBaseId:827,tipoDocumental:'FACTURA',tipoRelacion:'adjunto_factura'};
    await service.procesarOcr(50,actor,'FACTURA');
    expect(nats.send).toHaveBeenCalledWith('ocr.procesar-archivo',expect.objectContaining({areaOrigen:'COMPRAS',canalIngreso:'COMPRAS_EDITAR_UPLOAD',expedienteId:3,documentoBaseId:827,tipoRelacionSugerida:'adjunto_factura'}));
  });
  it('existing DONE candidate keeps provenance and is not reprocessed to correct its historic context',async()=>{
    const {service,nats,storage}=fixture();
    row.metadata.comprasFactura={origen:'COMPRAS',expedienteId:3,documentoBaseId:827,tipoDocumental:'FACTURA',tipoRelacion:'adjunto_factura'};
    row.metadata.ocrCandidate={status:'DONE',tipoEsperado:'FACTURA',contextoCarga:{areaOrigen:'FINANZAS',canalIngreso:'TEMP_REGULARIZACION_OP'},resultado:{ok:true}};
    await service.procesarOcr(50,actor,'FACTURA');expect(nats.send).not.toHaveBeenCalled();expect(storage.statObject).not.toHaveBeenCalled();
    expect(row.metadata.ocrCandidate.contextoCarga.areaOrigen).toBe('FINANZAS');
  });

});
