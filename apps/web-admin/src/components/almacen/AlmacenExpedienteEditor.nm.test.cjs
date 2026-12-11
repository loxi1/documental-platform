const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

const source = fs.readFileSync(
  __dirname + '/AlmacenExpedienteEditor.tsx',
  'utf8'
);

const ast = ts.createSourceFile(
  'AlmacenExpedienteEditor.tsx',
  source,
  ts.ScriptTarget.ES2021,
  true,
  ts.ScriptKind.TSX
);

const matches = [];

function visitar(node) {
  if (
    ts.isFunctionDeclaration(node) &&
    node.name?.text === 'renderNotaIngresoDeGuia'
  ) {
    matches.push(node.getText(ast));
  }

  ts.forEachChild(node, visitar);
}

visitar(ast);

assert.equal(matches.length, 1);

const compiled = ts.transpileModule(
  matches[0] +
    '\nmodule.exports = renderNotaIngresoDeGuia;',
  {
    compilerOptions: {
      target: ts.ScriptTarget.ES2021,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React
    }
  }
).outputText;

function harness(relacion, flags = {}) {
  const llamadas = [];
  const mod = { exports: {} };

  vm.runInNewContext(compiled, {
    module: mod,
    exports: mod.exports,

    React: {
      createElement: (type, props, ...children) => ({
        type,
        props: props || {},
        children
      })
    },

    DocumentoResumen: 'DocumentoResumen',
    Button: 'Button', FilePlus2: 'FilePlus2', contextoV2Listo: flags.contextoV2Listo ?? true, modalAbierto: flags.modalAbierto ?? false,
    iniciarSeleccionArchivo: (...args) => llamadas.push(args),

    relacionesGuiaNiVisibles: new Map(
      relacion ? [['801', relacion]] : []
    ),

    getDocumentoId: doc =>
      String(doc.documentoId ?? ''),

    getTipoDocumentalDoc: doc =>
      doc.tipoDocumental,

    positiveInteger: value => {
      const n = Number(value);

      return Number.isSafeInteger(n) && n > 0
        ? n
        : null;
    },

    DOCUMENTO_ALMACEN_ADJUNTO_OPTIONS: [
      { tipoEsperado: 'NOTA_INGRESO' }
    ],

    normalizeTipoDocumentalParaBackend: value =>
      value,

    abrirAdjuntoModal: (...args) =>
      llamadas.push(args),

    previewLoadingId: null

    // Intencionalmente no existe
    // documentosPorRelacionVisibles.
  });

  return {
    render: () => mod.exports({ documentoId: 801 }),
    llamadas
  };
}

function explicita() {
  return {
    estado: 'EXPLICITA',
    documentoId: 901,
    documento: {
      documentoId: 901,
      tipoDocumental: 'NOTA_INGRESO',
      estado: 'confirmado',
      archivoId: 1901,
      numero: '0000003183',
      fechaEmision: '2026-12-04',
      razonSocialEmisor: 'Proveedor prueba',
      rucEmisor: '20604243719'
    }
  };
}

test('NI se presenta directamente desde Workspace NM', () => {
  const h = harness(explicita());
  const vista = h.render();

  assert.equal(vista.type, 'DocumentoResumen');
  assert.equal(vista.props.doc.documentoId, 901);
  assert.equal(vista.props.doc.numero, '0000003183');
  assert.equal(vista.props.doc.fecha_emision, '2026-12-04');
  assert.equal(vista.props.puedeModificar, false);
});

test('Ver utiliza exclusivamente el archivo acreditado', () => {
  const h = harness(explicita());
  const vista = h.render();

  vista.props.onVer(vista.props.doc);

  assert.equal(h.llamadas.length, 1);
  assert.equal(h.llamadas[0][0].documentoId, 901);
  assert.equal(h.llamadas[0][1], 'ver');
  assert.equal(h.llamadas[0][2], '1901');
});

test('NI sin archivo conserva documento pero bloquea Ver', () => {
  const r = explicita();

  r.documento.archivoId = null;
  r.documento.id = 9999;

  const vista = harness(r).render();

  assert.equal(vista.type, 'DocumentoResumen');
  assert.equal(vista.props.doc.documentoId, 901);
  assert.equal(vista.props.onVer, undefined);
});

test('Identidad documental contradictoria bloquea presentación', () => {
  const r = explicita();

  r.documento.documentoId = 999;

  const vista = harness(r).render();

  assert.equal(vista.type, 'div');
  assert.match(
    vista.children.join(''),
    /No se pudo verificar/
  );
});

test('Ausencia acreditada presenta Sin nota de ingreso', () => {
  const vista = harness({
    estado: 'NO_ACREDITADA',
    documentoId: null,
    documento: null
  }).render();

  assert.equal(vista.children[0].type, 'p');
  assert.equal(vista.children[0].children[0], 'Sin nota de ingreso');
  for (const token of ['border-dashed','flex-1','items-center','justify-center','text-center']) assert.ok(vista.props.className.includes(token));
  const boton = vista.children[1];
  assert.equal(boton.type, 'Button');
  boton.props.onClick();
  // La Guía canónica, no el grupo ni la posición de un arreglo.
  const h = harness({ estado: 'NO_ACREDITADA', documentoId: null, documento: null });
  h.render().children[1].props.onClick();
  assert.equal(h.llamadas[0][1], 801);
});

test('Consulta incompleta no equivale a ausencia', () => {
  const vista = harness({
    estado: 'NO_CONSULTADA'
  }).render();

  assert.match(
    vista.children.join(''),
    /pendiente de consulta/
  );
});

test('Relación inconsistente mantiene bloqueo', () => {
  const vista = harness({
    estado: 'INCONSISTENTE'
  }).render();

  assert.match(
    vista.children.join(''),
    /No se pudo verificar/
  );
});


test('Tarjeta NI vacía preserva condiciones de bloqueo y presenta icono/etiqueta compactos', () => {
 const relacion={estado:'NO_ACREDITADA',documentoId:null,documento:null};
 for(const flags of [{contextoV2Listo:false},{modalAbierto:true}]){
  const card=harness(relacion,flags).render();assert.equal(card.children[1].props.disabled,true);
 }
 const h=harness(relacion),card=h.render(),button=card.children[1];
 assert.equal(button.props.size,'sm');assert.equal(button.props.disabled,false);
 assert.equal(button.children[0].type,'FilePlus2');assert.equal(button.children[1].trim(),'Adjuntar NI');
 button.props.onClick();assert.equal(h.llamadas.length,1);assert.equal(h.llamadas[0][0].tipoEsperado,'NOTA_INGRESO');assert.equal(h.llamadas[0][1],801);
});
