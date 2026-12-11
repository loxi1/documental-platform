jest.mock('@documental/database', () => ({ sql: Object.assign(jest.fn(), { begin: jest.fn() }) }));
import { sql } from '@documental/database';
import { DocumentosRepository, CorreccionComercialScope } from './documentos.repository';
import { DocumentoOperativoPrincipalRepository } from '../documental-v2/documento-operativo-principal.repository';

const A = '20100000001', B = '20100000002', C = '20100000003';
const scope: CorreccionComercialScope = { actorId: 1, workspaceId: 7, empresa: 'BBTI', clienteDestinoId: 2 };
function setup(v1 = A, v2 = A, tipo = 'OC', incompatible = false) {
  const calls: { q: string; values: any[] }[] = [];
  const current = { id: 10, tipo_documental: tipo, estado: 'confirmado', cliente_abreviatura: 'BBTI',
    ruc_emisor: v1, razon_social_emisor: v1, numero: '000100', metadata: { ocr: { metadata: {} } } };
  const principal = { id: 30, proveedor_id: [A,B,C].indexOf(v2) + 1, ruc_proveedor: v2, razon_social_proveedor: v2,
    tipo_principal: tipo, es_principal_activo: true, estado: 'activo', contenedor_estado: 'activo', contenedor_tipo: 'expediente_v1',
    empresa_codigo: 'BBTI', cliente_destino_id: 2, expediente_v1_id: 5 };
  const tx = jest.fn(async (strings: TemplateStringsArray, ...values: any[]) => {
    const q = strings.join('?').replace(/\s+/g, ' ').trim(); calls.push({ q, values });
    if (q.startsWith('SELECT * FROM documentos.documentos')) return [current];
    if (q.startsWith('SELECT p.*')) return [principal];
    if (q.startsWith('SELECT e.id')) return [{ id: 5 }];
    if (q.startsWith('SELECT id, ruc, razon_social')) return [{ id: [A,B,C].indexOf(values[0]) + 1, ruc: values[0], razon_social: values[0] }];
    if (q.startsWith('SELECT f.id')) return incompatible ? [{ id: 99 }] : [];
    if (q.startsWith('UPDATE documentos.documentos SET')) return [{ ...current, ruc_emisor: values[7] }];
    return [];
  });
  (sql.begin as unknown as jest.Mock).mockImplementation(callback => callback(tx));
  return { calls, tx, principal };
}
const input = (ruc: string, tipo = 'OC') => ({ tipoDocumental: tipo, motivo: 'Corrección PO', metadata: { rucEmisor: ruc } });
const mutate = (q: string) => /^(UPDATE|INSERT|DELETE)/.test(q);

describe('Corrección comercial V1/V2 (mocks; no acredita atomicidad PostgreSQL)', () => {
  it.each([
    [A,A,B,'OC',true], [A,A,B,'OS',true], [A,B,A,'OC',true],
    [A,B,B,'OC',false], [A,B,C,'OC',true], [A,A,A,'OC',false],
  ])('matriz %s/%s -> %s (%s)', async (v1,v2,requested,tipo,changeV2) => {
    const { calls } = setup(v1,v2,tipo);
    const result = await new DocumentosRepository().actualizarDocumentoManual(10, input(requested,tipo), 1, scope);
    expect(result).not.toBeNull();
    expect(result!.ruc_emisor).toBe(requested);
    const updates = calls.filter(c => c.q.startsWith('UPDATE documentos.documentos_operativos_principales'));
    expect(updates).toHaveLength(changeV2 ? 1 : 0);
    if (changeV2) expect(updates[0].values.slice(0,3)).toEqual([[A,B,C].indexOf(requested)+1, requested, requested]);
    expect(calls.filter(c => c.q.startsWith('INSERT INTO core.auditoria_eventos'))).toHaveLength(changeV2 ? 1 : 0);
    expect(calls.some(c => /UPDATE documentos\.(obligaciones|grupos|documentos_archivos|archivados)/.test(c.q))).toBe(false);
    expect(calls.find(c => c.q.startsWith('SELECT p.*'))?.q).toContain('FOR UPDATE OF p, c');
    const audit = calls.find(c => c.q.startsWith('UPDATE documentos.documentos SET'))!;
    expect(JSON.parse(audit.values[10]).correccionDocumento.coherenciaComercial).toMatchObject({ principalId: 30, before: { ruc: v2 }, after: { ruc: requested } });
  });
  it('rechaza proveedor incompatible sin ninguna escritura ni cambio financiero', async () => {
    const { calls } = setup(A,A,'OC',true);
    await expect(new DocumentosRepository().actualizarDocumentoManual(10,input(B),1,scope))
      .rejects.toMatchObject({ code: 'CORRECCION_COMERCIAL_FACTURAS_INCOMPATIBLES' });
    expect(calls.filter(c => mutate(c.q))).toEqual([]);
    expect(calls.find(c => c.q.startsWith('SELECT f.id'))?.q).toContain('documento_relaciones');
  });
  it.each([undefined, { ...scope, empresa: 'BBTEC' }, { ...scope, actorId: 9 }, { ...scope, workspaceId: 0 }])('rechaza contexto no autorizado %s', async s => {
    const { calls } = setup();
    await expect(new DocumentosRepository().actualizarDocumentoManual(10,input(B),1,s))
      .rejects.toMatchObject({ code: 'CORRECCION_COMERCIAL_NO_AUTORIZADA' });
    expect(calls.some(c => mutate(c.q))).toBe(false);
  });
  it('rechaza cliente distinto y preserva el contexto', async () => {
    const { calls } = setup();
    await expect(new DocumentosRepository().actualizarDocumentoManual(10,input(B),1,{ ...scope, clienteDestinoId: 3 }))
      .rejects.toMatchObject({ code: 'CORRECCION_COMERCIAL_CONTEXTO_INVALIDO' });
    expect(calls.some(c => mutate(c.q))).toBe(false);
  });
  it('rechaza aliases contradictorios antes de escribir', async () => {
    const { calls } = setup();
    await expect(new DocumentosRepository().actualizarDocumentoManual(10,{ ...input(B), metadata: { rucEmisor: A, rucProveedor: B } },1,scope))
      .rejects.toMatchObject({ code: 'CORRECCION_COMERCIAL_PROVEEDOR_INVALIDO' });
    expect(calls.some(c => mutate(c.q))).toBe(false);
  });
  it('rechaza principal inactivo antes de toda escritura', async () => {
    const { calls, principal } = setup(); principal.estado = 'anulado';
    await expect(new DocumentosRepository().actualizarDocumentoManual(10,input(B),1,scope))
      .rejects.toMatchObject({ code: 'CORRECCION_COMERCIAL_CONTEXTO_INVALIDO' });
    expect(calls.some(c => mutate(c.q))).toBe(false);
  });
  it('propaga fallo posterior al UPDATE V1 para que begin aborte (rollback real pendiente)', async () => {
    const { calls, tx } = setup();
    const delegate = tx.getMockImplementation()!;
    tx.mockImplementation(async (strings, ...values) => {
      if (strings.join('?').includes('UPDATE documentos.documentos_operativos_principales')) throw new Error('SYNTHETIC_AFTER_V1');
      return delegate(strings,...values);
    });
    await expect(new DocumentosRepository().actualizarDocumentoManual(10,input(B),1,scope)).rejects.toThrow('SYNTHETIC_AFTER_V1');
    expect(calls.some(c => c.q.startsWith('UPDATE documentos.documentos SET'))).toBe(true);
    expect(calls.some(c => c.q.startsWith('INSERT INTO core.auditoria_eventos'))).toBe(false);
  });
  it('preserva identidad binaria y usa solo los writers metadata-only existentes', async () => {
    const { calls } = setup();
    await new DocumentosRepository().actualizarDocumentoManual(10,input(B),1,scope);
    for (const { q } of calls.filter(c => mutate(c.q))) {
      expect(q).toMatch(/^(UPDATE documentos\.(documentos|documentos_operativos_principales|ocr_resultados) |INSERT INTO core\.auditoria_eventos)/);
      expect(q).not.toMatch(/storage_key|ruta_archivo|archivo_id|reserva_id|hash_sha256/);
    }
  });
  it('la asociación de factura bloquea antes de leer el proveedor', async () => {
    const calls: string[] = [];
    const executor: any = jest.fn(async (strings: TemplateStringsArray) => { calls.push(strings.join('?')); return []; });
    await new DocumentoOperativoPrincipalRepository().buscarPorId(30,executor,true);
    expect(calls[0]).toContain('FOR UPDATE');
    expect(calls[1]).toContain('ruc_proveedor');
  });
});
