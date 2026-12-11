jest.mock('@documental/database', () => ({ sql: jest.fn() }));
import { sql } from '@documental/database';
import { ExpedientesRepository } from './expedientes.repository';

describe('O03 — contrato SELECT contable NI plural, sin DB real', () => {
  let query: string; let params: unknown[];
  beforeEach(() => {
    query = ''; params = [];
    (sql as unknown as jest.Mock).mockImplementation((s: TemplateStringsArray, ...values: unknown[]) => {
      query = s.join('?'); params = values; return Promise.resolve([]);
    });
  });
  const read = (q?: string) => new ExpedientesRepository().getRevisionContable({empresa:'BBTEC',anio:2026,mes:4,q,limit:2,offset:2});
  it('reutiliza documentos[] deduplicados y devuelve null singular ante múltiples NI', async () => {
    await read();
    expect(query).toContain('SELECT DISTINCT ON (x.documento_id)');
    expect(query).toContain("'DERIVADA_GUIA_NI'");
    expect(query).toContain("jsonb_array_elements(COALESCE(docs.documentos,'[]'::jsonb))");
    expect(query).toContain("WHERE j.doc->>'tipoDocumental'='NOTA_INGRESO'");
    expect(query).toContain("CASE WHEN jsonb_array_length(ni_lectura.notas)=1 THEN ni_lectura.notas->0 ELSE NULL END");
    expect(query).toContain("'notasIngreso', ni_lectura.notas");
  });
  it('exige Guía/relación vigentes, principal y empresa/cliente/expediente de la NI derivada', async () => {
    await read();
    for (const predicate of ["guia_ni.tipo_documental='GUIA_REMISION' AND guia_ni.estado='confirmado'",
      "r.tipo_relacion='guia_ni_oc_os' AND r.nm_activa",'r.nm_principal_id=v2.documento_operativo_principal_id',
      "ni.tipo_documental='NOTA_INGRESO' AND ni.estado='confirmado'",'ni.cliente_abreviatura=e.empresa_codigo',
      'ed_ni.expediente_id=e.id','e_ni.empresa_codigo=v2.empresa_codigo_v2','e_ni.cliente_destino_id=v2.cliente_destino_id_v2',
      'da.empresa_codigo=v2.empresa_codigo_v2 AND da.cliente_destino_id=v2.cliente_destino_id_v2','da.expediente_id=e.id']) expect(query).toContain(predicate);
  });
  it('busca todas las NI antes de paginar, con parámetros y sin mutar ni multiplicar filas económicas', async () => {
    await read('000829');
    const search=query.indexOf('JOIN documentos.documentos ni_busqueda');
    expect(search).toBeGreaterThan(0);
    expect(search).toBeLessThan(query.indexOf('LIMIT ?',search));
    expect(params).toContain('%000829%'); expect(params).toContain(2);
    expect(query).toContain('LEFT JOIN LATERAL');
    expect(query).toContain('GROUP BY');
    expect(query).not.toMatch(/\b(?:INSERT INTO|UPDATE documentos|DELETE FROM)\b/);
    // Summary is derived by a one-row aggregate, not an outer row-expanding NI join.
    expect(query).toContain(') ni_lectura ON true');
    expect(query).toContain('ni_lectura.notas,');
  });
});
