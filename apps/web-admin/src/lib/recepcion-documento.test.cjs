const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),vm=require('node:vm');
const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(__dirname+'/recepcion-documento.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021}}).outputText,{module:m,exports:m.exports});
const f=m.exports.documentoRecepcionVista;
test('native workspace uses document identity and confirmed state, never relation activo',()=>{
 const d=f({vista:{documentoId:7,estado:'activo',metadata:{compatibilidad:{documentoV1:{documentoId:7,tipoDocumental:'GUIA_REMISION',estado:'confirmado',serie:'T001',numero:'0007'}}}}});
 assert.equal(d.estado,'confirmado');assert.equal(d.tipoDocumental,'GUIA_REMISION');assert.equal(d.numero,'0007');
});
test('legacy flat projection remains supported and contradictory identity fails closed',()=>{
 assert.equal(f({documentoId:8,tipoDocumental:'GUIA',estado:'confirmado'}).documentoId,8);
 assert.equal(f({documentoId:8,metadata:{compatibilidad:{documentoV1:{documentoId:9}}}}),null);
 assert.equal(f({id:99,estado:'activo'}),null);
});
