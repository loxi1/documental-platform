const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function harness(response){const calls=[],m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(__dirname+'/documental-v2-workspace.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021}}).outputText,{module:m,exports:m.exports,require:()=>({api:{get:async(...args)=>{calls.push(['get',...args]);return{data:response};},post:async(...args)=>{calls.push(['post',...args]);return{data:response};}}})});return{...m.exports,calls};}
test('C07 unwraps both institutional envelopes without treating a business object as envelope',async()=>{
 const h=harness({success:true,data:{success:true,data:[{documentoId:801}]}});
 const rows=await h.getDocumentosCandidatosGrupoFacturaV2({grupoFacturaId:210,tipoDocumental:'GUIA_REMISION'});assert.equal(rows[0].documentoId,801);assert.equal(h.calls[0][2].params.grupoFacturaId,210);
});
test('C06 existing invoice lookup and association preserve exact founder/selection',async()=>{
 const h=harness({success:true,data:{success:true,data:[{documentoId:901}]}});
 await h.listarFacturasRegularizablesNm(22,210,'F001');assert.equal(h.calls[0][2].params.grupoFundadorId,210);
 const r={grupoFundadorId:210,reclamacionId:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',guias:[{grupoFacturaId:211,documentoId:802}]};
 await h.vincularFacturaRegularizacionNm({documentoOperativoPrincipalId:22,facturaDocumentoId:901,recepcion:r});
 assert.equal(h.calls[1][2].recepcion,r);assert.equal(h.calls[1][1],'/documental-v2/grupos-factura/asociar');
});
test('an unsuccessful envelope cannot become a false positive association',async()=>{
 const h=harness({success:false,data:{}});await assert.rejects(h.asociarDocumentoGrupoFacturaV2({grupoFacturaId:210,documentoId:801,tipoRelacion:'adjunto_guia'}),/No se pudo/);
});
