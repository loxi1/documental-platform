const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module');
const ts=require('../../apps/ms-documentos/node_modules/typescript');
const filename=require('node:path').resolve(__dirname,'../../apps/web-admin/src/lib/contabilidad-factura-seleccion.ts');
const m=new Module(filename);m._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,filename);
const {seleccionarFacturaContable:select}=m.exports;
const docs=[{id:1,tipo:'FACTURA',estado:'confirmado',fecha:'2026-11-01'},{id:2,tipo:'FACTURA',estado:'confirmado',fecha:'2026-12-01'},{id:3,tipo:'OC'}];const id=d=>d.id,tipo=d=>d.tipo,estado=d=>d.estado;
test('selects invoice B and its exact emission date rather than first invoice A',()=>assert.equal(select(docs,'2',id,tipo,estado).fecha,'2026-12-01'));
test('no selection, missing ID, principal or unsafe ID never fall back',()=>{for(const key of [undefined,null,0,-1,3,99,Number.MAX_SAFE_INTEGER+1])assert.equal(select(docs,key,id,tipo,estado),undefined);});
test('ambiguous duplicates do not select an arbitrary record',()=>assert.equal(select([...docs,docs[1]],2,id,tipo,estado),undefined));

test('an unconfirmed requested invoice never falls back to a different confirmed invoice',()=>assert.equal(select([...docs,{id:4,tipo:'FACTURA',estado:'pendiente_ocr'}],4,id,tipo,estado),undefined));
