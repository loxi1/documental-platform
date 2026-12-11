const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/AlmacenExpedienteEditor.tsx','utf8');
const ast=ts.createSourceFile('editor.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let upload;const wanted=new Set(['cargarModalNm','comprobarModalNm','confirmarOcrFinal','guardarCambiosOcr']);const fragments=[];
function visit(node){if(ts.isFunctionDeclaration(node)&&wanted.has(node.name?.text))fragments.push(node.getText(ast));
if(ts.isVariableDeclaration(node)&&node.name.getText(ast)==='cargaRealMutation')upload=node.initializer.arguments[0].properties.find(p=>p.name?.getText(ast)==='mutationFn').initializer.getText(ast);ts.forEachChild(node,visit);}visit(ast);
assert.equal(fragments.length,4);assert.ok(upload);
function harness({nuevo=false,apertura=false,ni=false,falloConfirmacion=false}={}){
 const calls=[],ctx={grupoFacturaId:210,documentoBaseId:701};let saved;
 const recovery={operacionId:1001,documentoId:801,archivoId:1801,contexto:{expedienteId:7,documentoBaseId:701,grupoOrigenId:210,tipoDocumental:ni?'NOTA_INGRESO':'GUIA_REMISION',guiaDocumentoId:ni?800:null},revision:2,borrador:{numero:'0001'},ocr:[],confirmacion:null,requiereReconciliacion:false,recuperacion:{estado:'BORRADOR_PERSISTIDO',puedeConfirmar:true}};
 const global={module:{exports:{}},crypto:{randomUUID:()=> 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'},
   abriendoRecepcion:apertura,principalesRecepcion:[{documentoId:701}],principalRecepcionId:701,aperturaRecepcionRef:{current:'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'},
   recoveryGenerationRef:{current:0},ocrRecoveryRef:{current:null},nmAbiertoRef:{current:null},guiaDestinoRef:{current:ni?800:null},
   id:'7',empresa:'BBTEC',rucComprador:'12345678901',requireContextoV2:()=>ctx,ensureRecoveryGeneration:()=>{},
   normalizeTipoDocumentalParaBackend:v=>v,crearCargaSeguraIdempotencyKey:()=> 'key',
   setProcessingFileName:()=>{},setProcessingError:()=>{},setProcessingStep:()=>{},setAbriendoRecepcion:()=>{},
   setModalAbierto:()=>{},setMensajeValidacion:()=>{},metadataModalNm:f=>f,
   router:{push:url=>calls.push(['navigate',url])},queryClient:{invalidateQueries:async()=>{}},
   cargarDocumentoAlmacenNm:async(c)=>{calls.push(['admit',c]);return{operacionId:1001,archivoId:1801,nuevoDocumento:nuevo,accion:'RECUPERAR',grupoFacturaId:210};},
   procesarArchivoOcr:async()=>calls.push(['ocr']),isRecoverableOcrTimeout:()=>false,
   recuperarCargaAlmacenNm:async()=>{calls.push(['read']);return recovery;},
   guardarBorradorAlmacenNm:async(id,revision,data)=>{calls.push(['draft',id,revision,data]);return{revision:revision+1};},
   confirmarCargaAlmacenNm:async(id,input)=>{calls.push(['confirm',id,input]);saved=input;if(falloConfirmacion){falloConfirmacion=false;throw Error('lost response');}},
 };
 const service=ts.transpileModule(fs.readFileSync(__dirname+'/../../services/almacen-nm.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021}}).outputText;
 const sm={exports:{}};vm.runInNewContext(service,{module:sm,exports:sm.exports,require:()=>({api:{}})});
 global.prepararRecuperacionAlmacenNm=sm.exports.prepararRecuperacionAlmacenNm;
 const code=ts.transpileModule(fragments.join('\n')+'\nconst upload='+upload+';\nmodule.exports={upload,cargarModalNm,guardarCambiosOcr,confirmarOcrFinal};',{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021}}).outputText;
 vm.runInNewContext(code,global);
 const accion={tipoEsperado:ni?'NOTA_INGRESO':'GUIA_REMISION',tipoRelacionSugerida:ni?'adjunto_nota_ingreso':'adjunto_guia'};
 return {f:global.module.exports,calls,global,recovery,ctx,upload:()=>global.module.exports.upload({accion,file:{name:'fixture.pdf'}}),get saved(){return saved;}};
}
test('existing admission recovers its draft without OCR or another legacy upload',async()=>{
 const h=harness();const result=await h.upload();assert.deepEqual(h.calls.map(c=>c[0]),['admit','read']);
 assert.equal(result.metadata.numero,'0001');assert.equal(result.archivoId,1801);
});
test('only a new Guide starts OCR; a new NI uses explicit Guide and manual persisted data',async()=>{
 const a=harness({nuevo:true});await a.upload();assert.deepEqual(a.calls.map(c=>c[0]),['admit','ocr','read']);
 const b=harness({nuevo:true,ni:true});await b.upload();assert.deepEqual(b.calls.map(c=>c[0]),['admit','read']);assert.equal(b.calls[0][1].guiaDocumentoId,800);
});
test('NI may originate in another shared group but must keep the exact Guide',async()=>{
 const h=harness({ni:true});h.recovery.contexto.grupoOrigenId=200;await h.upload();
 h.recovery.contexto.guiaDocumentoId=999;await assert.rejects(h.upload(),/Guía o recepción/);
});
test('existing editor keeps its selected group; new opening belongs to the bandeja modal',async()=>{
 const h=harness();await h.upload();const c=h.calls[0][1];
 assert.equal(c.grupoFacturaId,210);assert.equal(c.recepcionIntencion,'RECUPERAR_O_CREAR');assert.equal(c.aperturaClave,null);
});
test('draft saves CAS revision, lost confirmation retries the same sealed payload and ID',async()=>{
 const h=harness({falloConfirmacion:true});await h.upload();await h.f.guardarCambiosOcr({numero:'corrected'});
 assert.equal(h.global.nmAbiertoRef.current.revision,3);
 await assert.rejects(h.f.confirmarOcrFinal({numero:'one'}),/lost response/);
 await h.f.confirmarOcrFinal({numero:'two'});
 const attempts=h.calls.filter(c=>c[0]==='confirm');assert.equal(attempts.length,2);
 assert.equal(attempts[0][2],attempts[1][2]);assert.equal(attempts[1][2].metadata.numero,'one');assert.equal(attempts[1][2].revision,3);
});
test('changed view context blocks draft and confirmation without side effects',async()=>{
 const h=harness();await h.upload();h.ctx.grupoFacturaId=211;
 await assert.rejects(h.f.guardarCambiosOcr({}),/contexto documental cambió/);
 await assert.rejects(h.f.confirmarOcrFinal({}),/contexto documental cambió/);
 assert.equal(h.calls.filter(c=>['draft','confirm'].includes(c[0])).length,0);
});
