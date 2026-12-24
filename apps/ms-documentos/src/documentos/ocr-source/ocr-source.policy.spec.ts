import {
  assertOcrEligible,
  effectiveCustody,
  sameIdentity,
  safeOcrFilename,
} from './ocr-source.policy';
import type { OcrIdentity } from './ocr-source.policy';
const identity: OcrIdentity = {
  target: { kind: 'FILE', id: 10001 },
  documentoId: 10002,
  version: 2,
  empresa: 'TEST',
  clienteId: 1,
  workspaceId: 8,
  expedienteId: 3,
  sha256: 'a'.repeat(64),
  bytes: 42,
  key: 'persisted-key',
  bucket: 'test',
  provider: 'r2',
  filename: 'original.pdf',
};
const archive = () => ({
  archivo_id: 10001,
  documento_id: 10002,
  version: 2,
  empresa_codigo: 'TEST',
  cliente_destino_id: 1,
  expediente_id: 3,
  sha256: identity.sha256,
  tamano_bytes: '42',
  r2_key: identity.key,
  r2_bucket: 'test',
  confirmado_en: '2026-01-01',
  nas_estado: 'VERIFICADO',
  r2_estado: 'PRESENTE',
  nas_sha256: identity.sha256,
  nas_tamano_bytes: 42,
  nas_verificado_en: '2026-01-01',
});
describe('OCR custody and persisted eligibility (T01–T10)', () => {
  it('T01 permits exact R2-only source without creating custody', () =>
    expect(effectiveCustody(identity, []).provider).toBe('r2'));
  it.each(['PRESENTE', 'ELIMINADO_ACREDITADO'])(
    'T02/T03 verified NAS wins with R2=%s',
    (r2_estado) => {
      expect(
        effectiveCustody(identity, [{ ...archive(), r2_estado }]).provider,
      ).toBe('nas');
    },
  );
  it('T04 re-resolves a grant intent after transition to NAS', () => {
    expect(effectiveCustody(identity, []).provider).toBe('r2');
    expect(effectiveCustody(identity, [archive()]).provider).toBe('nas');
  });
  it.each([
    { origen_archivo: 'OP_INICIAL' },
    { metadata: { rol: 'ARCHIVO_INICIAL_OP' } },
    { metadata: { tipoPrincipal: 'ORDEN_PAGO' } },
    { metadata: { integration: { consumer: 'OP_INITIAL_FILE' } } },
    { metadata: { integration: { consumer: 'OP_INITIAL_FILE_REPLACEMENT' } } },
  ])('T05 blocks persisted OP roles %p', (file) => {
    expect(() => assertOcrEligible(file)).toThrow('OCR_OP_REFERENCE_FORBIDDEN');
  });
  it.each(['OP', 'ORDEN_PAGO'])(
    'T05 blocks OP principal %s independent of MIME/caller',
    (tipo_documental) => {
      expect(() => assertOcrEligible({}, { tipo_documental })).toThrow(
        'OCR_OP_REFERENCE_FORBIDDEN',
      );
    },
  );
  it.each(['FACTURA', 'RECIBO_HONORARIO', 'TRANSFERENCIA', 'PAGO_DETRACCION'])(
    'T06 preserves legitimate %s',
    (tipo_documental) => {
      expect(() =>
        assertOcrEligible(
          { metadata: { ocrRequerido: false } },
          { tipo_documental },
        ),
      ).not.toThrow();
    },
  );
  it.each([
    'sha256',
    'tamano_bytes',
    'version',
    'archivo_id',
    'documento_id',
    'empresa_codigo',
    'cliente_destino_id',
    'r2_key',
    'r2_bucket',
    'expediente_id',
    'confirmado_en',
  ])('T07/T08 rejects incompatible %s', (key) => {
    expect(() =>
      effectiveCustody(identity, [{ ...archive(), [key]: null }]),
    ).toThrow('OCR_CUSTODY_INCOMPATIBLE');
  });
  it('T08 never falls back after deletion without verified NAS', () => {
    expect(() =>
      effectiveCustody(identity, [
        {
          ...archive(),
          nas_estado: 'PENDIENTE',
          r2_estado: 'ELIMINADO_ACREDITADO',
        },
      ]),
    ).toThrow('OCR_CUSTODY_UNAVAILABLE');
  });
  it('T08 rejects ambiguous custody rather than choosing the first row', () =>
    expect(() => effectiveCustody(identity, [archive(), archive()])).toThrow(
      'OCR_CUSTODY_AMBIGUOUS',
    ));
  it('T10 contextual changes invalidate the exact intent', () =>
    expect(() =>
      sameIdentity(identity, { ...identity, workspaceId: 9 }),
    ).toThrow('OCR_SOURCE_IDENTITY_CHANGED'));
  it('T01 TEMP keeps null document/version and its own identity', () =>
    expect(
      effectiveCustody(
        {
          ...identity,
          target: { kind: 'TEMP', id: 1, attemptId: 'attempt' },
          documentoId: null,
          version: null,
        },
        [],
      ).provider,
    ).toBe('r2'));
  it('preserves sanitized original filename without enabling formats', () => {
    expect(safeOcrFilename('/private/original invoice.pdf')).toBe(
      'original invoice.pdf',
    );
    expect(() => safeOcrFilename('invoice.png')).toThrow(
      'OCR_FORMAT_UNSUPPORTED',
    );
  });
  it.each(['pdf', 'txt'])(
    'REV04 truncates a long name without losing .%s',
    (ext) => {
      const name = safeOcrFilename('A'.repeat(300) + '.' + ext);
      expect(name).toHaveLength(160);
      expect(name.endsWith('.' + ext)).toBe(true);
    },
  );
  it('REV04 sanitizes traversal but rejects forbidden extensions and dot-only basenames', () => {
    expect(safeOcrFilename('../../safe.pdf')).toBe('safe.pdf');
    for (const name of ['..', '...pdf', 'file.png', 'file.jpg'])
      expect(() => safeOcrFilename(name)).toThrow('OCR_FORMAT_UNSUPPORTED');
  });
});
