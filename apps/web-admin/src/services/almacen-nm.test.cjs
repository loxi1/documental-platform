const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

const source = fs.readFileSync(
  __dirname + '/almacen-nm.ts',
  'utf8'
);

const compiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2021,
    module: ts.ModuleKind.CommonJS
  }
}).outputText;

function harness(response, error = null) {
  const calls = [];
  const mod = { exports: {} };

  const api = Object.fromEntries(
    ['get', 'post', 'patch'].map(method => [
      method,
      async (...args) => {
        calls.push({ method, args });
        if (error) throw error;
        return { data: response };
      }
    ])
  );

  vm.runInNewContext(compiled, {
    module: mod,
    exports: mod.exports,
    FormData,
    require: name => {
      assert.equal(name, './api');
      return { api };
    }
  });

  return { service: mod.exports, calls };
}

function contexto() {
  return {
    expedienteId: 7,
    documentoBaseId: 701,
    grupoFacturaId: 210,
    guiaDocumentoId: null,
    tipoDocumental: 'GUIA_REMISION',
    recepcionIntencion: 'RECUPERAR_O_CREAR',
    aperturaClave: null
  };
}

function resultado() {
  return {
    kind: 'NM_ALMACEN',
    accion: 'RECUPERAR',
    operacionId: 1001,
    documentoId: 801,
    archivoId: 1801,
    grupoFacturaId: 210,
    guiaDocumentoId: null,
    actorOriginalId: 15,
    revision: 0,
    estadoTransporte: 'completada',
    requiereReconciliacion: false,
    nuevoDocumento: false
  };
}

function archivo() {
  return new Blob(['fixture-offline'], {
    type: 'application/pdf'
  });
}

const key = 'nm-almacen-intento-estable-001';

test('Guía utiliza transporte institucional e identidad estable', async () => {
  const h = harness({ success: true, data: resultado() });

  const r = await h.service.cargarDocumentoAlmacenNm(
    contexto(), archivo(), key
  );

  assert.equal(r.operacionId, 1001);
  assert.equal(h.calls.length, 1);

  const [url, form, config] = h.calls[0].args;

  assert.equal(url, '/documentos/carga-segura');
  assert.equal(form.get('expedienteId'), '7');
  assert.equal(form.get('documentoBaseId'), '701');
  assert.equal(form.get('grupoFacturaId'), '210');
  assert.equal(form.get('tipoDocumental'), 'GUIA_REMISION');
  assert.equal(form.get('tipoRelacion'), 'adjunto_guia');
  assert.equal(form.has('guiaDocumentoId'), false);
  assert.equal(form.has('facturaDocumentoId'), false);
  assert.equal(config.headers['idempotency-key'], key);
});

test('NI transmite identidad de su Guía', async () => {
  const h = harness({
    ...resultado(),
    guiaDocumentoId: 801,
    documentoId: 901,
    archivoId: 1901
  });

  await h.service.cargarDocumentoAlmacenNm(
    {
      ...contexto(),
      tipoDocumental: 'NOTA_INGRESO',
      guiaDocumentoId: 801
    },
    archivo(),
    key
  );

  const form = h.calls[0].args[1];

  assert.equal(form.get('guiaDocumentoId'), '801');
  assert.equal(form.get('grupoFacturaId'), '210');
  assert.equal(form.get('tipoDocumental'), 'NOTA_INGRESO');
});

test('NI sin Guía no emite solicitud', async () => {
  const h = harness(resultado());

  await assert.rejects(
    h.service.cargarDocumentoAlmacenNm(
      { ...contexto(), tipoDocumental: 'NOTA_INGRESO' },
      archivo(),
      key
    )
  );

  assert.equal(h.calls.length, 0);
});

test('Recepción inicial no exige factura ni grupo previo', async () => {
  const h = harness(resultado());

  await h.service.cargarDocumentoAlmacenNm(
    { ...contexto(), grupoFacturaId: null },
    archivo(),
    key
  );

  const form = h.calls[0].args[1];

  assert.equal(form.has('grupoFacturaId'), false);
  assert.equal(form.has('facturaDocumentoId'), false);
});

test('Otra recepción conserva clave de apertura', async () => {
  const h = harness(resultado());

  await h.service.cargarDocumentoAlmacenNm(
    {
      ...contexto(),
      grupoFacturaId: null,
      recepcionIntencion: 'OTRA_RECEPCION',
      aperturaClave: 'apertura-estable-001'
    },
    archivo(),
    key
  );

  const form = h.calls[0].args[1];

  assert.equal(
    form.get('recepcionIntencion'),
    'OTRA_RECEPCION'
  );

  assert.equal(
    form.get('aperturaClave'),
    'apertura-estable-001'
  );
});

test('Otra recepción sin clave no emite solicitud', async () => {
  const h = harness(resultado());

  await assert.rejects(
    h.service.cargarDocumentoAlmacenNm(
      {
        ...contexto(),
        grupoFacturaId: null,
        recepcionIntencion: 'OTRA_RECEPCION'
      },
      archivo(),
      key
    )
  );

  assert.equal(h.calls.length, 0);
});

test('Respuesta legacy no se acepta como carga NM', () => {
  const h = harness(null);

  assert.throws(() =>
    h.service.normalizarCargaAlmacenNm({
      ...resultado(),
      kind: 'CREATED'
    })
  );
});

test('Las seis acciones NM preservan su significado', () => {
  const h = harness(null);

  for (const accion of [
    'RECUPERAR',
    'CANCELADA',
    'CONSULTAR_VINCULAR',
    'RECUPERAR_DOCUMENTO',
    'CONCILIAR_SIN_PUT',
    'CONTINUAR_MISMA_OPERACION'
  ]) {
    const r = h.service.normalizarCargaAlmacenNm({
      ...resultado(),
      accion
    });

    assert.equal(r.accion, accion);
    assert.equal(r.operacionId, 1001);
  }
});

test('Acción desconocida queda bloqueada', () => {
  const h = harness(null);

  assert.throws(() =>
    h.service.normalizarCargaAlmacenNm({
      ...resultado(),
      accion: 'OTRA_ACCION'
    })
  );
});

test('Conciliación no dispara otra carga', async () => {
  const h = harness({
    ...resultado(),
    accion: 'CONCILIAR_SIN_PUT',
    requiereReconciliacion: true
  });

  const r = await h.service.cargarDocumentoAlmacenNm(
    contexto(), archivo(), key
  );

  assert.equal(r.requiereReconciliacion, true);
  assert.equal(h.calls.length, 1);
});

test('Fallo de transporte no genera reintento ni fallback', async () => {
  const h = harness(null, new Error('NETWORK_UNCERTAIN'));

  await assert.rejects(
    h.service.cargarDocumentoAlmacenNm(
      contexto(), archivo(), key
    ),
    /NETWORK_UNCERTAIN/
  );

  assert.equal(h.calls.length, 1);
});

function recuperacion() {
  return {
    operacionId: 1001,
    documentoId: 801,
    archivoId: 1801,
    contexto: {
      principalId: 71,
      documentoBaseId: 701,
      grupoOrigenId: 210,
      tipoDocumental: 'GUIA_REMISION'
    },
    revision: 3,
    borrador: { numero: '000123' },
    ocr: [
      {
        id: 501,
        estado: 'completado',
        metadata: { numero: '000122' }
      }
    ],
    confirmacion: null,
    requiereReconciliacion: false
  };
}

test('Recuperación conserva operación, archivo, OCR y borrador', async () => {
  const h = harness(recuperacion());
  const signal = new AbortController().signal;

  const r = await h.service.recuperarCargaAlmacenNm(
    1001, signal
  );

  assert.equal(r.operacionId, 1001);
  assert.equal(r.archivoId, 1801);
  assert.equal(r.revision, 3);
  assert.equal(r.borrador.numero, '000123');
  assert.equal(r.ocr[0].id, 501);

  assert.equal(h.calls[0].method, 'get');
  assert.equal(
    h.calls[0].args[0],
    '/documental-v2/almacen/cargas/1001'
  );
  assert.equal(h.calls[0].args[1].signal, signal);
});

test('Recuperación de otra operación se rechaza', async () => {
  const h = harness({
    ...recuperacion(),
    operacionId: 9999
  });

  await assert.rejects(
    h.service.recuperarCargaAlmacenNm(1001)
  );
});

test('Borrador transmite revisión original', async () => {
  const h = harness({
    operacionId: 1001,
    revision: 4
  });

  const borrador = { numero: '000123' };

  const r = await h.service.guardarBorradorAlmacenNm(
    1001, 3, borrador
  );

  assert.equal(r.revision, 4);
  assert.equal(h.calls[0].method, 'patch');
  assert.equal(h.calls[0].args[1].revision, 3);
  assert.equal(h.calls[0].args[1].borrador, borrador);
});

test('Revisión no incrementada se rechaza', async () => {
  const h = harness({
    operacionId: 1001,
    revision: 3
  });

  await assert.rejects(
    h.service.guardarBorradorAlmacenNm(1001, 3, {})
  );
});

function confirmacion() {
  return {
    revision: 4,
    confirmacionId: '12345678-1234-4234-8234-123456789abc',
    ocrResultadoId: null,
    metadata: { numero: '000123' }
  };
}

test('Confirmación manual conserva identidad y OCR nulo', async () => {
  const h = harness({ documentoId: 801 });
  const input = confirmacion();

  await h.service.confirmarCargaAlmacenNm(1001, input);

  assert.equal(h.calls.length, 1);
  assert.equal(
    h.calls[0].args[0],
    '/documental-v2/almacen/cargas/1001/confirmar'
  );
  assert.equal(h.calls[0].args[1], input);
  assert.equal(h.calls[0].args[1].ocrResultadoId, null);
});

test('Confirmación incierta no genera otra identidad ni POST', async () => {
  const h = harness(null, new Error('COMMIT_UNCERTAIN'));
  const input = confirmacion();

  await assert.rejects(
    h.service.confirmarCargaAlmacenNm(1001, input)
  );

  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].args[1], input);
});

test('Confirmación sin UUID válido queda bloqueada', async () => {
  const h = harness(null);

  await assert.rejects(
    h.service.confirmarCargaAlmacenNm(1001, {
      ...confirmacion(),
      confirmacionId: 'invalido'
    })
  );

  assert.equal(h.calls.length, 0);
});

function recuperable() {
 return {operacionId:1001,documentoId:801,archivoId:1801,contexto:{expedienteId:7,documentoBaseId:701,tipoDocumental:'GUIA_REMISION',grupoOrigenId:210},
 revision:2,borrador:null,ocr:[{id:90,estado:'DONE',metadata:{metadata:{numero:'00001',serie:'EG07'}}}],confirmacion:null,
 requiereReconciliacion:false,recuperacion:{estado:'OCR_REGISTRADO',puedeConfirmar:true}};
}
test('recovery restores draft over partial OCR without issuing any OCR or upload',()=>{
 const h=harness(null),r=recuperable();r.borrador={numero:'corrected'};
 const result=h.service.prepararRecuperacionAlmacenNm(r,{expedienteId:7,documentoBaseId:701});
 assert.equal(result.metadata.numero,'corrected');assert.equal(result.ocrResultadoId,90);assert.equal(h.calls.length,0);
});
test('no OCR opens empty manual data, sealed confirmation recovers its exact payload and identity',()=>{
 const h=harness(null),r=recuperable();r.ocr=[];r.recuperacion={estado:'SIN_OCR_REGISTRADO',puedeConfirmar:true};
 assert.equal(Object.keys(h.service.prepararRecuperacionAlmacenNm(r,{expedienteId:7,documentoBaseId:701}).metadata).length,0);
 r.confirmacion={id:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',payload:{metadata:{numero:'sealed'},ocrResultadoId:null}};
 r.recuperacion={estado:'CONFIRMACION_SELLADA',puedeConfirmar:false};
 const out=h.service.prepararRecuperacionAlmacenNm(r,{expedienteId:7,documentoBaseId:701});
 assert.equal(out.confirmacionId,r.confirmacion.id);assert.equal(out.metadata.numero,'sealed');assert.equal(out.sellada,true);
});
test('recovery rejects foreign context, missing file, cancellation and uncertain transport',()=>{
 const h=harness(null),ctx={expedienteId:7,documentoBaseId:701};
 for(const change of [{contexto:{expedienteId:8,documentoBaseId:701}},{archivoId:null},{requiereReconciliacion:true},
 {recuperacion:{estado:'CANCELADA',puedeConfirmar:false}},{recuperacion:undefined}])
 assert.throws(()=>h.service.prepararRecuperacionAlmacenNm({...recuperable(),...change},ctx),/no disponible/);
});
test('shared listing unwraps gateway envelopes and preserves exact Guide selector',async()=>{
 const h=harness({success:true,data:{success:true,data:[{operacionId:1001,grupoFacturaId:210,guiaDocumentoId:801,tipoDocumental:'NOTA_INGRESO',filename:'NI.pdf'}]}});
 const rows=await h.service.listarCargasAlmacenNm({expedienteId:7,documentoBaseId:701,grupoFacturaId:210,guiaDocumentoId:801});
 assert.equal(rows[0].operacionId,1001);assert.equal(h.calls[0].args[1].params.guiaDocumentoId,801);
 assert.equal(h.calls[0].method,'get');assert.equal(h.calls.length,1);
});
