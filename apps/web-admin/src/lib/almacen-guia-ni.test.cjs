const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

const source = fs.readFileSync(
  __dirname + '/almacen-guia-ni.ts',
  'utf8'
);

const compiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2021,
    module: ts.ModuleKind.CommonJS
  }
}).outputText;

const mod = { exports: {} };

vm.runInNewContext(compiled, {
  module: mod,
  exports: mod.exports
});

const { resolverGuiaNiDelGrupo } = mod.exports;

function miembro(documentoId, pertenenciaId) {
  return {
    persistido: { id: pertenenciaId },
    vista: {
      documentoId,
      tipoRelacion: 'adjunto_guia',
      estado: 'activo'
    }
  };
}

function ni(documentoId = 901) {
  return {
    documentoId,
    tipoDocumental: 'NOTA_INGRESO',
    estado: 'confirmado',
    archivoId: 1901,
    numero: '0000003183'
  };
}

function relacion(
  guia = 801,
  pertenencia = 1801,
  documento = ni()
) {
  return {
    grupoFacturaId: 210,
    guiaDocumentoId: guia,
    guiaGrupoFacturaDocumentoId: pertenencia,
    relacionGuiaNiId: 3001,
    estado: 'EXPLICITA',
    documento
  };
}

function grupo() {
  return {
    persistido: { id: 210 },
    consultaGuiaNi: 'COMPLETA',
    documentos: [
      miembro(801, 1801),
      miembro(802, 1802),
      {
        persistido: null,
        estadoPersistencia: 'no_persistido',
        vista: {
          documentoId: 901,
          tipoRelacion: 'adjunto_nota_ingreso',
          metadata: {
            procedencia: 'DERIVADA_GUIA_NI',
            guiaDocumentoId: 801
          }
        }
      }
    ],
    relacionesGuiaNi: [
      {
        grupoFacturaId: 210,
        guiaDocumentoId: 802,
        guiaGrupoFacturaDocumentoId: 1802,
        relacionGuiaNiId: null,
        estado: 'NO_ACREDITADA',
        documento: null
      },
      relacion()
    ]
  };
}

function resolver(g, guia = 801, id = 210) {
  return resolverGuiaNiDelGrupo(g, id, guia);
}

test('NI explícita conserva identidad documental', () => {
  const r = resolver(grupo());

  assert.equal(r.estado, 'EXPLICITA');
  assert.equal(r.documentoId, 901);
  assert.equal(r.documento.archivoId, 1901);
});

test('NI derivada no requiere pertenencia ficticia', () => {
  const g = grupo();

  assert.equal(g.documentos[2].persistido, null);
  assert.equal(resolver(g).estado, 'EXPLICITA');
  assert.equal(g.documentos[2].persistido, null);
});

test('Guía sin NI acreditada conserva ausencia explícita', () => {
  const r = resolver(grupo(), 802);

  assert.equal(r.estado, 'NO_ACREDITADA');
  assert.equal(r.documentoId, null);
});

test('Workspace legacy no equivale a ausencia acreditada', () => {
  const g = grupo();

  delete g.consultaGuiaNi;
  delete g.relacionesGuiaNi;

  assert.equal(resolver(g).estado, 'NO_CONSULTADA');
});

test('Consulta incompleta no autoriza otra NI', () => {
  const g = grupo();

  g.consultaGuiaNi = 'INCOMPLETA';

  assert.equal(resolver(g).estado, 'NO_CONSULTADA');
});

test('Grupo ajeno es rechazado', () => {
  assert.equal(
    resolver(grupo(), 801, 999).estado,
    'INCONSISTENTE'
  );
});

test('Relación de otro grupo es rechazada', () => {
  const g = grupo();

  g.relacionesGuiaNi[1].grupoFacturaId = 999;

  assert.equal(resolver(g).estado, 'INCONSISTENTE');
});

test('Pertenencia incorrecta es rechazada', () => {
  const g = grupo();

  g.relacionesGuiaNi[1].guiaGrupoFacturaDocumentoId = 999;

  assert.equal(resolver(g).estado, 'INCONSISTENTE');
});

test('Guía sin pertenencia persistida es rechazada', () => {
  const g = grupo();

  g.documentos[0].persistido = null;

  assert.equal(resolver(g).estado, 'INCONSISTENTE');
});

test('Pertenencias ambiguas son rechazadas', () => {
  const g = grupo();

  g.documentos.push(miembro(801, 1999));

  assert.equal(resolver(g).estado, 'INCONSISTENTE');
});

test('Relaciones duplicadas son rechazadas', () => {
  const g = grupo();

  g.relacionesGuiaNi.push(relacion());

  assert.equal(resolver(g).estado, 'INCONSISTENTE');
});

test('NI compartida indebidamente entre Guías es rechazada', () => {
  const g = grupo();

  g.relacionesGuiaNi[0] = {
    ...relacion(802, 1802),
    relacionGuiaNiId: 3002
  };

  assert.equal(resolver(g, 801).estado, 'INCONSISTENTE');
  assert.equal(resolver(g, 802).estado, 'INCONSISTENTE');
});

test('NI no confirmada es rechazada', () => {
  const g = grupo();

  g.relacionesGuiaNi[1].documento.estado = 'pendiente';

  assert.equal(resolver(g).estado, 'INCONSISTENTE');
});

test('Tipo documental diferente de NI es rechazado', () => {
  const g = grupo();

  g.relacionesGuiaNi[1].documento.tipoDocumental = 'FACTURA';

  assert.equal(resolver(g).estado, 'INCONSISTENTE');
});

test('Consulta completa sin fila de Guía es inconsistente', () => {
  const g = grupo();

  g.relacionesGuiaNi = [];

  assert.equal(resolver(g).estado, 'INCONSISTENTE');
});

test('Ausencia contradictoria no autoriza carga', () => {
  const g = grupo();

  g.relacionesGuiaNi[1].estado = 'NO_ACREDITADA';

  assert.equal(resolver(g).estado, 'INCONSISTENTE');
});

test('Relación explícita sin identidad persistida es rechazada', () => {
  const g = grupo();

  g.relacionesGuiaNi[1].relacionGuiaNiId = null;

  assert.equal(resolver(g).estado, 'INCONSISTENTE');
});

test('Relación inconsistente conserva bloqueo', () => {
  const g = grupo();

  g.relacionesGuiaNi[1].estado = 'INCONSISTENTE';

  assert.equal(resolver(g).estado, 'INCONSISTENTE');
});

test('O08: membresía anulada prevalece sobre documento confirmado, legacy sin vínculo permanece legible', () => {
  const {esMembresiaOperativa}=mod.exports;
  assert.equal(esMembresiaOperativa({persistido:{id:369,estado:'anulado'},vista:{estado:'confirmado'}}),false);
  assert.equal(esMembresiaOperativa({persistido:{id:373,estado:'activo'},vista:{estado:'activo'}}),true);
  assert.equal(esMembresiaOperativa({persistido:null,vista:{estado:'activo',tipoRelacion:'adjunto_nota_ingreso'}}),true);
  assert.equal(esMembresiaOperativa({persistido:null,vista:{estado:'anulado'}}),false);
  const historica={persistido:null,vista:{documentoId:854,tipoRelacion:'adjunto_nota_ingreso',estado:'activo'}};
  const g={persistido:{id:316},consultaGuiaNi:'COMPLETA',documentos:[{persistido:{id:369,estado:'anulado'},vista:{documentoId:853,tipoRelacion:'adjunto_guia',estado:'activo'}},historica],relacionesGuiaNi:[]};
  assert.equal(resolverGuiaNiDelGrupo(g,316,853).estado,'INCONSISTENTE');
  assert.equal(resolverGuiaNiDelGrupo({...g,documentos:[historica]},316,853).documentoId,null);
});
