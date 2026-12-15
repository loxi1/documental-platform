const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const ts=require('typescript');
const source=fs.readFileSync(__dirname+'/AlmacenExpedienteEditor.tsx','utf8'),tree=ts.createSourceFile('editor.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function find(name){let r;function walk(n){if(n.name?.getText(tree)===name)r=n;ts.forEachChild(n,walk);}walk(tree);assert.ok(r,name);return r.getText(tree);}
function fixture(assigned,persisted){const r={archivoId:842,documentoId:891,revision:0,contexto:{tipoDocumental:'NOTA_INGRESO',guiaDocumentoId:persisted}};const c={id:6,requireContextoV2:()=>({documentoBaseId:888,grupoFacturaId:326}),recuperarCargaAlmacenNm:async()=>r,ensureRecoveryGeneration:()=>{},prepararRecuperacionAlmacenNm:()=>({revision:0,ocrResultadoId:null,metadata:{numero:'000009937'},sellada:false}),normalizeTipoDocumentalParaBackend:x=>x,guiaDestinoRef:{current:assigned},nmAbiertoRef:{current:null},crypto:{randomUUID:()=> 'fixed-confirmation'}};const fn=vm.runInNewContext(ts.transpileModule('result='+find('cargarModalNm'),{compilerOptions:{target:ts.ScriptTarget.ES2021}}).outputText,c);return{fn,c};}
test('NI opened from a guide row reuses its canonical ID and existing manual modal, without selector or OCR',async()=>{const h=fixture(890,890);const r=await h.fn(669,{tipoEsperado:'NOTA_INGRESO'},1);assert.equal(h.c.guiaDestinoRef.current,890);assert.equal(r.metadata.numero,'000009937');assert.equal(r.ocrResultadoId,null);assert.equal(h.c.nmAbiertoRef.current.operacionId,669);assert.equal(h.c.nmAbiertoRef.current.guiaDocumentoId,890);});
test('NI recovery takes the persisted guide, never the first item of a list',()=>{assert.match(find('recuperarPendienteNm'),/guiaDestinoRef.current = fila.guiaDocumentoId/);assert.doesNotMatch(find('recuperarPendienteNm'),/\[0\]/);});
test('contradictory or missing native guide is rejected before opening confirmation',async()=>{for(const [assigned,persisted] of [[891,890],[null,null],[890,null]]){const h=fixture(assigned,persisted);await assert.rejects(()=>h.fn(669,{tipoEsperado:'NOTA_INGRESO'},1),/no corresponde/);assert.equal(h.c.nmAbiertoRef.current,null);}});
test('same modal retains Cancelar/Guardar and does not reintroduce Continuar',()=>{const modal=fs.readFileSync(__dirname+'/../ocr/OcrValidationModal.tsx','utf8');assert.match(modal,/tipoDocumentoNormalizado === "NOTA_INGRESO"\s*\? "Cancelar"/);assert.match(modal,/"NOTA_INGRESO" \? "Guardar"/);assert.doesNotMatch(modal,/>Continuar</);assert.equal((source.match(/<OcrValidationModal\s/g)||[]).length,1);});


function resolverVisualFixture() {
  const c = {
    positiveInteger: x => Number.isInteger(Number(x)) && Number(x)>0 ? Number(x) : null,
    getDocumentoId: x => String(x.documentoId),
    getTipoDocumentalDoc: x => x.tipoDocumental,
    getAlmacenResumen: x => ({numero:x.numero,proveedor:x.proveedor}),
    getAlmacenEditForm: x => ({rucProveedor:x.ruc}),
  };
  return vm.runInNewContext(
    ts.transpileModule('result='+find('resolverContextoVisualGuiaNi'),{
      compilerOptions:{target:ts.ScriptTarget.ES2021}
    }).outputText,c
  );
}

test('NI visual context resolves only the exact persisted confirmed Guide',()=>{
  const resolve=resolverVisualFixture();
  const guias=[
    {documentoId:893,tipoDocumental:'GUIA_REMISION',estado:'confirmado',
      numero:'E001-0004160',proveedor:'OTRO',ruc:'20100246172'},
    {documentoId:892,tipoDocumental:'GUIA_REMISION',estado:'confirmado',
      numero:'E001-0004159',proveedor:'SOLTRAK',ruc:'20511914125'}
  ];
  const result=resolve(892,guias);
  assert.equal(result.guiaDocumentoId,892);
  assert.equal(result.numero,'E001-0004159');
  assert.equal(result.proveedor,'SOLTRAK');
  assert.equal(result.ruc,'20511914125');
  assert.equal(resolve(893,guias).numero,'E001-0004160');
});

test('NI visual context never substitutes another Guide or document',()=>{
  const resolve=resolverVisualFixture();
  const guia={documentoId:892,tipoDocumental:'GUIA_REMISION',estado:'confirmado'};
  assert.equal(resolve(null,[guia]),undefined);
  assert.equal(resolve(893,[guia]).identidadDisponible,false);
  assert.equal(resolve(892,[{...guia,tipoDocumental:'FACTURA'}]).identidadDisponible,false);
  assert.equal(resolve(892,[{...guia,estado:'pendiente'}]).identidadDisponible,false);
  assert.equal(resolve(892,[guia,guia]).identidadDisponible,false);
});

test('NI Guide context remains visual and separate from confirmation metadata',()=>{
  const modal=fs.readFileSync(__dirname+'/../ocr/OcrValidationModal.tsx','utf8');
  assert.match(modal,/aria-label="Guía de Remisión vinculada"/);
  assert.match(modal,/contextoGuiaNi\.numero/);
  assert.match(modal,/contextoGuiaNi\.proveedor/);
  assert.match(modal,/contextoGuiaNi\.ruc/);
  assert.doesNotMatch(find('metadataModalNm'),/contextoGuiaNi|guiaDocumentoId/);
  assert.match(source,/nmAbiertoRef\.current\.guiaDocumentoId/);
});
