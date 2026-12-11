jest.mock('@documental/database', () => ({ sql: { begin: jest.fn() } }));
import { DocumentosRepository } from './documentos.repository';
import { buildClaveDocumental } from './identidad-documental';

/** Transaction double only: no connection, existing document or storage is touched. */
function fixture(numero: string, manual = false) {
  const original = `BBTEC|FACTURA|20565747356|F001|${numero}`;
  const canonical = `BBTEC|FACTURA|20519022461|F001|${numero}`;
  const historico = { accion: 'OCR_EXTRAIDO', claveDocumental: original };
  const metadataOriginal = { claveDocumental: original, ruc: '20565747356', serie: 'F001', numero };
  const ocr = { id: 100, documento_id: 200, archivo_id: 300, tipo_propuesto: 'FACTURA',
    metadata: { temporalOriginal: { claveDocumental: original, metadata: metadataOriginal },
      audit: [historico], metadata: metadataOriginal } };
  const previo = { id: 200, estado: 'pendiente_validacion', metadata: { claveDocumental: original, testigo: 'CONSERVAR' } };
  const before = JSON.stringify({ ocr, previo });
  const writes: string[] = [];
  const tx = jest.fn(async (strings: TemplateStringsArray, ...values: any[]) => {
    const q = strings.join('?').replace(/\s+/g, ' ').trim();
    if (q.includes('FROM documentos.expedientes e')) return [{ id: 5, codigo_expediente: '030101', empresa_codigo: 'BBTEC', cliente_abreviatura: 'BBTEC', cliente_destino_id: 1 }];
    if (q.includes('ed.es_principal = true')) return [{ documento_id: 839, tipo_documental: 'OC', estado: 'confirmado', es_principal: true }];
    if (q.startsWith('UPDATE documentos.documentos d')) {
      writes.push(q);
      // Capture the actual value bound to the canonical JSON key in the writer.
      // Without the fix this assertion fails, even though the OCR envelope is correct.
      const index = strings.findIndex(s => /'claveDocumental',\s*$/.test(s));
      expect(index).toBeGreaterThanOrEqual(0);
      expect(values[index]).toBe(canonical);
      expect(q).toContain("metadata = COALESCE(d.metadata, '{}'::jsonb) || jsonb_build_object(");
      const envelope = values.filter(v => typeof v === 'string').map(v => {
        try { return JSON.parse(v); } catch { return null; }
      }).find(v => v?.estado === 'confirmado' && v?.audit);
      expect(envelope).toBeDefined();
      return [{ ...previo, clave_documental: canonical, metadata: { ...previo.metadata,
        [manual ? 'validacionManual' : 'ocr']: envelope, claveDocumental: values[index] } }];
    }
    if (q.startsWith('UPDATE documentos.ocr_resultados')) {
      const metadata = values.filter(v => typeof v === 'string').map(v => {
        try { return JSON.parse(v); } catch { return null; }
      }).find(v => v?.vinculoExpediente);
      return [{ ...ocr, estado: 'confirmado', clave_documental: canonical, metadata }];
    }
    if (q.startsWith('INSERT INTO documentos.expediente_documentos')) return [{ documento_id: 200, expediente_id: 5 }];
    if (q.startsWith('SELECT') || q.startsWith('UPDATE documentos.expediente_documentos') || q.startsWith('INSERT INTO documentos.documentos_factura')) return [];
    throw new Error(`Consulta no prevista: ${q}`);
  });
  const confirmar = () => (new DocumentosRepository() as any).confirmarDocumentoContextoConExecutor(tx, manual ? null : 100,
    { expedienteId: 5, documentoBaseId: 839, esPrincipal: false, tipoRelacion: 'adjunto_factura',
      metadata: { ruc: '20519022461', rucProveedor: '20519022461', rucEmisor: '20519022461', serie: 'F001', numero,
        proveedor: 'Proveedor validado', fechaEmision: '2026-12-01', montoTotal: '100', claveDocumental: 'CLAVE_CLIENTE_NO_AUTORITATIVA' } },
    4, ocr, { id: 300 }, previo, false);
  return { confirmar, canonical, ocr, previo, before, writes, manual };
}

describe('O05 — identidad canónica en metadata operativa confirmada', () => {
  it.each(['86970', '86971'])('RUC manual prevalece en columna, raíz, OCR y respuesta (%s)', async numero => {
    const f = fixture(numero);
    const result = await f.confirmar();
    expect(result.claveDocumental).toBe(f.canonical);
    expect(result.documento.clave_documental).toBe(f.canonical);
    expect(result.documento.metadata.claveDocumental).toBe(f.canonical);
    expect(result.documento.metadata.ocr.claveDocumental).toBe(f.canonical);
    expect(result.documento.metadata.ocr.metadata.claveDocumental).toBe(f.canonical);
    expect(result.ocrResultado.metadata.claveDocumental).toBe(f.canonical);
    expect(result.ocrResultado.metadata.metadata.claveDocumental).toBe(f.canonical);
    expect(result.documento.metadata.testigo).toBe('CONSERVAR');
    expect(f.writes).toHaveLength(1);
    expect(JSON.stringify({ ocr: f.ocr, previo: f.previo })).toBe(f.before);
    expect(result.ocrResultado.metadata.temporalOriginal).toEqual(f.ocr.metadata.temporalOriginal);
    expect(result.ocrResultado.metadata.audit[0]).toEqual(f.ocr.metadata.audit[0]);
    expect(result.ocrResultado.metadata.audit.at(-1).cambios.metadata.claveDocumental).toBe(f.canonical);
  });

  it('misma precedencia en validación manual sin crear OCR ficticio', async () => {
    const f = fixture('86971', true), result = await f.confirmar();
    expect(result.documento.metadata.claveDocumental).toBe(f.canonical);
    expect(result.documento.metadata.validacionManual.metadata.claveDocumental).toBe(f.canonical);
    expect(result.ocrResultado).toBeUndefined();
    expect(JSON.stringify({ ocr: f.ocr, previo: f.previo })).toBe(f.before);
  });

  it('no altera banco en sustentos ni inventa identidad para claves legítimamente nulas', () => {
    expect(buildClaveDocumental('BBTEC', 'PAGO_TRANSFERENCIA', { banco: 'BBVA', numeroOperacion: '123' })).toBe('BBTEC|PAGO_TRANSFERENCIA|BBVA|123');
    expect(buildClaveDocumental('BBTEC', 'PAGO_DETRACCION', { banco: 'BN', numeroOperacion: '123' })).toBe('BBTEC|PAGO_DETRACCION|BN|123');
    expect(buildClaveDocumental('BBTEC', 'PAGO_TRANSFERENCIA', { numeroOperacion: '123' })).toBe('BBTEC|PAGO_TRANSFERENCIA|123');
    expect(buildClaveDocumental('BBTEC', 'OTRO', { claveDocumental: 'CLIENTE', numero: '123' })).toBeNull();
    expect(buildClaveDocumental('BBTEC', 'FACTURA', { ruc: '20519022461', serie: 'F001' })).toBeNull();
  });
});
