const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function harness(items = [], operativa = true) {
  const states = [], navigations = []; let index = 0, query, picker;
  const react = { useState(v) { const i = index++; if (!(i in states)) states[i] = typeof v === 'function' ? v() : v; return [states[i], v => { states[i] = typeof v === 'function' ? v(states[i]) : v; }]; }, useMemo: f => f(), useRef: () => ({ current: {} }), useEffect(f) { if (String(f).includes('flatpickr')) f(); } };
  const generic = new Proxy({ __esModule: true, default: 'Component' }, { get: (o, k) => k in o ? o[k] : String(k) });
  const mod = { exports: {} };
  function req(name) {
    if (name === '@/lib/almacen-periodo') {
      const m={exports:{}}; const file=__dirname+'/../../lib/almacen-periodo.ts';
      vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021}}).outputText,{module:m,exports:m.exports});
      return m.exports;
    }
    if (name === 'react') return react;
    if (name === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
    if (name === 'flatpickr') return { __esModule: true, default: (_, options) => { picker = options; return { destroy() {} }; } };
    if (name.includes('plugins/monthSelect') && !name.endsWith('.css')) return { __esModule: true, default: () => ({}) };
    if (name === 'next/navigation') return { useRouter: () => ({ push(path) { navigations.push(path); } }) };
    if (name.includes('auth-storage')) return { getContexto: () => ({ workspaceId: 13, empresa: 'BBTI', permisos: { menus: ['almacen'], actions: ['documentos.subir'] } }) };
    if (name === '@/hooks/useRevisionContable') return { useRevisionContable: (params, enabled) => { query = {enabled, queryKey: ['revision-contable',params]}; return { data:{items:[]}, refetch(){}, isLoading:false, isFetching:false }; } };
    if (name === '@tanstack/react-query') return { useQuery: q => { query = q; return { data: { items }, refetch() {}, isLoading: false, isFetching: false }; } };
    return generic;
  }
  let source = fs.readFileSync(
    __dirname + '/AlmacenBandeja.tsx', 'utf8'
  );
  const flag = 'const RECEPCION_OPERATIVA_HABILITADA: boolean = true;';
  assert.equal(source.split(flag).length, 2);

  if (!operativa) {
    source = source.replace(flag, flag.replace('true', 'false'));
  }

  source += `
    export {
      esProyeccionOperativa,
      posicionesGuiaNi,
      documentosAdjuntosPorTipo,
      fechaEmision,
      FacturaCell
    };
  `;

  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2021 } }).outputText;
  vm.runInNewContext(code, { require: req, module: mod, exports: mod.exports, console, setTimeout, clearTimeout });
  const render = () => { index = 0; const tree = mod.exports.AlmacenBandeja(); return { tree, query, picker }; };
  return { render, helpers: mod.exports, navigations };
}
function nodes(tree) { if (!tree || typeof tree !== 'object') return []; if (Array.isArray(tree)) return tree.flatMap(nodes); return [tree, ...nodes(tree.props?.children)]; }
function text(n) { if (typeof n === 'string') return n; if (Array.isArray(n)) return n.map(text).join(''); return n && typeof n === 'object' ? text(n.props?.children) : ''; }


function guia(id, pertenencia) {
  return {
    documentoId: id,
    grupoFacturaDocumentoId: pertenencia,
    tipoDocumental: 'GUIA_REMISION',
    serie: 'EG07',
    numero: String(id)
  };
}

function ni(id) {
  return {
    documentoId: id,
    tipoDocumental: 'NOTA_INGRESO',
    numero: String(id)
  };
}

function relacion(g, pertenencia, n, id) {
  return {
    guiaDocumentoId: g,
    guiaGrupoFacturaDocumentoId: pertenencia,
    niDocumentoId: n,
    relacionGuiaNiId: id,
    estado: 'EXPLICITA'
  };
}

function recepcion(id = 210) {
  return {
    expedienteId: 7,
    grupoFacturaId: id,
    criterioPeriodo: 'CREACION_RECEPCION',
    nmFase: 'SIN_FACTURA',
    fechaOperativa: '2026-02-26',
    filaFactura: {
      expedienteId: 7,
      grupoFacturaId: id,
      nmFase: 'SIN_FACTURA',
      factura: null,
      principal: {
        documentoId: 701,
        tipoDocumental: 'OC',
        numero: '003068'
      },
      documentos: [
        ni(904),
        guia(801, 1801),
        guia(802, 1802),
        ni(901),
        guia(803, 1803),
        ni(903)
      ],
      relacionesGuiaNi: [
        relacion(803, 1803, 903, 3003),
        relacion(801, 1801, 901, 3001)
      ]
    }
  };
}

function posiciones(h, row) {
  return JSON.parse(JSON.stringify(
    h.helpers.posicionesGuiaNi(row).map(p => ({
      guia: p.guia?.documentoId ?? null,
      ni: p.ni?.documentoId ?? null,
      estado: p.estado
    }))
  ));
}

test('NM admite documentos dentro del grupo autorizado', () => {
  const h = harness();
  const row = recepcion();

  assert.equal(h.helpers.esProyeccionOperativa(row), true);

  assert.equal(
    h.helpers.documentosAdjuntosPorTipo(
      row, 'GUIA_REMISION'
    ).length, 3
  );
});

test('NM relaciona por identidad, no por posición', () => {
  const h = harness();

  assert.deepEqual(posiciones(h, recepcion()), [
    { guia: 801, ni: 901, estado: 'EXPLICITA' },
    { guia: 802, ni: null, estado: 'NO_ACREDITADA' },
    { guia: 803, ni: 903, estado: 'EXPLICITA' },
    { guia: null, ni: 904, estado: 'NO_ACREDITADA' }
  ]);
});

test('NM rechaza pertenencia de Guía incorrecta', () => {
  const h = harness();
  const row = recepcion();

  row.filaFactura.relacionesGuiaNi[1]
    .guiaGrupoFacturaDocumentoId = 9999;

  const p = posiciones(h, row);

  assert.equal(p[0].ni, null);
  assert.equal(p[0].estado, 'INCONSISTENTE');
  assert.ok(p.some(x => x.guia === null && x.ni === 901));
});

test('NM no acredita relaciones ambiguas', () => {
  const h = harness();
  const row = recepcion();

  row.filaFactura.relacionesGuiaNi.push(
    relacion(801, 1801, 904, 3999)
  );

  const p = posiciones(h, row);

  assert.equal(p[0].ni, null);
  assert.equal(p[0].estado, 'INCONSISTENTE');
});

test('NM no asigna una misma NI a dos Guías', () => {
  const h = harness();
  const row = recepcion();

  row.filaFactura.relacionesGuiaNi.push(
    relacion(802, 1802, 901, 3002)
  );

  const p = posiciones(h, row);

  assert.equal(p[0].ni, null);
  assert.equal(p[1].ni, null);
  assert.equal(p.filter(x => x.ni === 901).length, 1);
});

test('NM preserva documentos ante relación inconsistente', () => {
  const h = harness();
  const row = recepcion();

  row.filaFactura.relacionesGuiaNi[1].estado =
    'INCONSISTENTE';

  const p = posiciones(h, row);

  assert.equal(p[0].ni, null);
  assert.equal(p[0].estado, 'INCONSISTENTE');
  assert.ok(p.some(x => x.guia === null && x.ni === 901));
});

test('NM excluye documento con grupo explícito diferente', () => {
  const h = harness();
  const row = recepcion();

  row.filaFactura.documentos.push({
    ...guia(899, 1899),
    grupoFacturaId: 999
  });

  assert.equal(
    h.helpers.documentosAdjuntosPorTipo(
      row, 'GUIA_REMISION'
    ).length, 3
  );
});

test('NM conserva compatibilidad con documento singular legacy', () => {
  const h = harness([], false);
  const row = {
    filaFactura: {
      grupoFacturaId: 210,
      guia: guia(801, 1801)
    }
  };

  assert.equal(h.helpers.esProyeccionOperativa(row), false);
  assert.equal(
    h.helpers.documentosAdjuntosPorTipo(
      row, 'GUIA_REMISION'
    )[0].documentoId, 801
  );
});

test('NM presenta Sin Factura y fecha operativa', () => {
  const h = harness();
  const row = recepcion();

  assert.equal(
    text(h.helpers.FacturaCell({ item: row })).trim(),
    'Sin Factura'
  );

  assert.equal(h.helpers.fechaEmision(row), '26/02/26');
});

test('NM SIN_FACTURA no filtra por periodo contable y reinicia offset', () => {
  const h = harness();
  let v = h.render();

  v.picker.onChange([new Date(2026, 1, 1)]);
  v = h.render();

  const checkbox = nodes(v.tree).find(
    n => n.props?.type === 'checkbox'
  );

  assert.equal(checkbox.props.disabled, false);

  checkbox.props.onChange({ target: { checked: true } });
  v = h.render();

  const params = v.query.queryKey.at(-1);

  assert.equal(params.criterioPeriodo, 'CREACION_RECEPCION');
  assert.equal(params.tipoPrincipal, 'OC,OS');
  assert.equal(params.nmFase, 'SIN_FACTURA');
  assert.equal(params.anio, undefined);
  assert.equal(params.mes, undefined);
  assert.equal(params.offset, 0);
  assert.equal(params.limit, 51);
});

test('NM consume página backend sin descartar recepciones', () => {
  const items = Array.from(
    { length: 51 },
    (_, i) => recepcion(210 + i)
  );

  const h = harness(items);
  let v = h.render();

  v.picker.onChange([new Date(2026, 1, 1)]);
  v = h.render();

  nodes(v.tree).find(
    n => n.props?.type === 'checkbox'
  ).props.onChange({ target: { checked: true } });

  v = h.render();

  assert.equal(
    nodes(v.tree).filter(n => n.type === 'tbody')
      .flatMap(n => nodes(n))
      .filter(n => n.type === 'tr').length,
    50
  );

  const siguiente = nodes(v.tree).find(
    n => n.type === 'Button' && text(n) === 'Siguiente'
  );

  assert.equal(siguiente.props.disabled, false);
  siguiente.props.onClick();

  v = h.render();
  assert.equal(v.query.queryKey.at(-1).offset, 50);

  nodes(v.tree).find(n => n.type === 'Input')
    .props.onChange({ target: { value: 'EG07' } });

  v = h.render();
  assert.equal(v.query.queryKey.at(-1).offset, 0);
  assert.equal(v.query.queryKey.at(-1).q, 'EG07');
});

test('NM CON_FACTURA queries the selected invoice emission month', () => {
  const h = harness();
  let v = h.render();
  v.picker.onChange([new Date(2026, 3, 1)]);
  v = h.render();
  const params = v.query.queryKey.at(-1);
  assert.equal(params.criterioPeriodo, 'EMISION_FACTURA');
  assert.equal(params.nmFase, 'CON_FACTURA');
  assert.equal(params.anio, 2026);
  assert.equal(params.mes, 4);
});

test('NM recognizes the invoice emission projection', () => {
  const h = harness();
  const row = recepcion(308);
  row.criterioPeriodo = 'EMISION_FACTURA';
  row.nmFase = 'CON_FACTURA';
  row.fechaOperativa = '2026-04-07';
  row.filaFactura.nmFase = 'CON_FACTURA';
  row.filaFactura.factura = {
    documentoId: 824, archivoId: 771,
    serie: 'F001', numero: '0028271',
    fechaEmision: '2026-04-07'
  };
  assert.equal(h.helpers.esProyeccionOperativa(row), true);
  assert.equal(h.helpers.fechaEmision(row), '07/04/26');
});


test('FE09 entra desde bandeja y navega sólo al grupo devuelto por la confirmación', () => {
  const h=harness();let tree=h.render().tree;
  const open=nodes(tree).find(n=>typeof n.props?.onClick==='function'&&text(n).trim()==='Adjuntar guía sin factura');
  assert.ok(open);open.props.onClick();tree=h.render().tree;
  const modal=nodes(tree).find(n=>n.type==='RecepcionAnticipadaModal');assert.ok(modal);
  assert.equal(h.navigations.length,0);modal.props.onConfirmed(7,210);
  assert.deepEqual(h.navigations,['/almacen/7/editar?grupoFacturaId=210']);
  assert.ok(!nodes(h.render().tree).some(n=>n.type==='RecepcionAnticipadaModal'));
});
