const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const file=__dirname+'/CompraExpedienteEditor.tsx',source=fs.readFileSync(file,'utf8'),ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function load(path){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021}}).outputText,{module,exports:module.exports});return module.exports;}
const utils=load(__dirname+'/../documental-v2/workspace-v2-utils.ts'),ni=load(__dirname+'/../../lib/almacen-guia-ni.ts');
const functions=ast.statements.filter(ts.isFunctionDeclaration).filter(f=>['proyectarGuiasNiCompras','getDocumentoId'].includes(f.name?.text)).map(f=>f.getText(ast)).join('\n');
let render;function visit(n){if(ts.isCallExpression(n)&&n.expression.getText(ast)==='facturas.map')render=n.arguments[0].getText(ast);ts.forEachChild(n,visit);}visit(ast);assert.ok(render);
const guia=(id,numero)=>({documentoId:id,tipoDocumental:'GUIA_REMISION',serie:'T004',numero,archivoId:id+1000,estado:'confirmado'});
const nota=(id,numero)=>({documentoId:id,tipoDocumental:'NOTA_INGRESO',numero,archivoId:id+1000,estado:'confirmado'});
function group(id,invoice,pairs){return{persistido:{id,estado:'pendiente_revision'},vista:{facturaDocumentoId:invoice,documentoOperativoPrincipalDocumentoId:839},consultaGuiaNi:'COMPLETA',
 documentos:pairs.map(([g],i)=>({persistido:{id:id*100+i,grupoFacturaId:id,estado:'activo'},vista:{documentoId:g.documentoId,tipoRelacion:'adjunto_guia',estado:'activo',metadata:{compatibilidad:{documentoV1:g}}}})),
 relacionesGuiaNi:pairs.map(([g,n],i)=>({grupoFacturaId:id,guiaDocumentoId:g.documentoId,guiaGrupoFacturaDocumentoId:id*100+i,relacionGuiaNiId:n?g.documentoId+100:null,estado:n?'EXPLICITA':'NO_ACREDITADA',documento:n}))};}
const g840=guia(840,'00000764'),g842=guia(842,'00000765'),g844=guia(844,'00000766'),g848=guia(848,'00000767');
function fixtures(){return[group(312,850,[[g840,nota(841,'000009926')],[g842,nota(843,'000009927')]]),group(313,851,[[g844,nota(845,'OTRA')]]),group(314,852,[[g842,nota(843,'000009927')],[g848,nota(849,'00009929')]])];}
function harness(groups=fixtures(),readOnly=false){const opened=[];const context={...utils,...ni,console,Set,Number,
 React:{createElement:(type,props,...children)=>({type,props:props||{},children})},DocumentoHumanoCard:'DocumentoHumanoCard',
 gruposCompras:groups,principalPendientesId:839,documentosQuery:{data:[g840,g842,g844,g848]},
 comprasWorkspaceQuery:{isPending:false,isError:false},modoSoloLectura:readOnly,
 facturaOption:{tipoEsperado:'FACTURA',tipoRelacionSugerida:'adjunto_factura'},guiaOption:{tipoEsperado:'GUIA',tipoRelacionSugerida:'adjunto_guia'},notaIngresoOption:{tipoEsperado:'NOTA_INGRESO',tipoRelacionSugerida:'adjunto_nota_ingreso'},
 abrirDocumentoSoloLectura:(d,o)=>opened.push({id:d.documentoId,tipo:o.tipoEsperado}),abrirEdicionFacturaConfirmada(){}};
 vm.runInNewContext(ts.transpileModule(functions+'\nrenderInvoice='+render,{compilerOptions:{target:ts.ScriptTarget.ES2021,jsx:ts.JsxEmit.React}}).outputText,context);
 return{context,opened,project:(f)=>context.proyectarGuiasNiCompras(groups,839,f,context.documentosQuery.data),render:(f)=>context.renderInvoice({documentoId:f,tipoDocumental:'FACTURA'},0)};}
function nodes(t){if(!t||typeof t!=='object')return[];if(Array.isArray(t))return t.flatMap(nodes);return[t,...nodes(t.children)];}
function text(t){return typeof t==='string'?t:Array.isArray(t)?t.map(text).join(''):t&&typeof t==='object'?text(t.children):'';}
for(const readOnly of [false,true])test(`${readOnly?'Ver':'Adjuntar'}: grupos312/314 exactos, Guía842 yNI843 compartidas, factura no duplicada`,()=>{
 const h=harness(fixtures(),readOnly);
 for(const [factura,ids]of [[850,[[840,841],[842,843]]],[852,[[842,843],[848,849]]]]){
  const p=h.project(factura);assert.deepEqual(Array.from(p.parejas,x=>[x.guia.documentoId,x.relacion.documentoId]),ids);
  const all=nodes(h.render(factura)),cards=all.filter(n=>n.type==='DocumentoHumanoCard');
  assert.equal(cards.filter(n=>n.props.option.tipoEsperado==='FACTURA').length,1);
  assert.ok(!cards.some(n=>[844,845].includes(n.props.doc.documentoId)));
  const rows=all.filter(n=>n.props['data-guia-id']);assert.equal(rows.length,2);
  for(let i=0;i<rows.length;i++)assert.deepEqual(nodes(rows[i]).filter(n=>n.type==='DocumentoHumanoCard').map(n=>n.props.doc.documentoId),ids[i]);
  for(const c of cards.filter(n=>n.props.option.tipoEsperado!=='FACTURA')){assert.equal(c.props.readOnly,true);assert.equal(c.props.onEditar,undefined);assert.equal(c.props.onValidar,undefined);assert.equal(c.props.onVersiones,undefined);c.props.onVer(c.props.doc);}
  assert.match(text(h.render(factura)),/Nota de ingreso/);assert.doesNotMatch(text(h.render(factura)),/Otros sustentos|Adjuntar guía|Adjuntar sustento/);
 }
 assert.ok(h.opened.some(v=>v.id===843));
});
test('Guía sin NI conserva fila; no desplaza NI de la Guía siguiente ni deduce por posición',()=>{
 const gs=fixtures();gs[0]=group(312,850,[[g840,null],[g842,nota(843,'000009927')]]);gs[0].relacionesGuiaNi.reverse();
 const h=harness(gs);const rows=nodes(h.render(850)).filter(n=>n.props['data-guia-id']);assert.match(text(rows[0]),/Sin nota de ingreso/);
 assert.equal(nodes(rows[1]).filter(n=>n.type==='DocumentoHumanoCard')[1].props.doc.documentoId,843);
});
test('principal ajeno, grupo ambiguo o pertenencia duplicada no autoriza una proyección arbitraria',()=>{
 let gs=fixtures();gs[0].vista.documentoOperativoPrincipalDocumentoId=999;assert.equal(harness(gs).project(850).estado,'NO_ACREDITADO');
 gs=fixtures();gs.push({...gs[0],persistido:{id:999,estado:'pendiente_revision'}});assert.equal(harness(gs).project(850).estado,'NO_ACREDITADO');
 gs=fixtures();gs[0].documentos.push(gs[0].documentos[0]);assert.equal(harness(gs).project(850).estado,'NO_ACREDITADO');
});
test('membresía inactiva y relación de otro grupo no se presentan como NI propia',()=>{
 const gs=fixtures();gs[0].documentos[0].persistido.estado='anulado';gs[0].relacionesGuiaNi[1].grupoFacturaId=999;
 const p=harness(gs).project(850);assert.equal(p.parejas.length,1);assert.equal(p.parejas[0].relacion.estado,'INCONSISTENTE');
});
test('sin consulta completa no se afirma ausencia ni se inventa NI',()=>{
 const gs=fixtures();gs[0].consultaGuiaNi='INCOMPLETA';const p=harness(gs).project(850);assert.equal(p.estado,'NO_CONSULTADA');assert.equal(p.parejas[0].relacion.estado,'NO_CONSULTADA');
});
test('Adjuntar yVer usan el mismo editor; bloque proyectado sólo contiene lectura',()=>{
 for(const route of ['editar','ver'])assert.match(fs.readFileSync(__dirname+`/../../app/compras/[id]/${route}/page.tsx`,'utf8'),/CompraExpedienteEditor/);
 const code=render;assert.doesNotMatch(code,/iniciarSeleccionArchivo|procesarArchivoOcr|confirmar|cargarDocumento|asociarDocumento/);
 assert.match(source,/queryFn: \(\) => getWorkspaceDocumentalV2\(id\)/);
});
test('tarjeta institucional readOnly sólo permite Ver, sin edición, validación ni versiones',()=>{
 const wanted=['DocumentoHumanoCard','text','pickDocValue','formatMontoHumano','formatFechaHumana'];
 const decl=ast.statements.filter(ts.isFunctionDeclaration).filter(f=>wanted.includes(f.name?.text)).map(f=>f.getText(ast)).join('\n');
 const ctx={React:{createElement:(type,props,...children)=>({type,props:props||{},children})},Button:'Button',
 getDocumentoVisualState:()=>({badgeClassName:'',label:'Confirmado'}),getDocumentoSummary:()=>({title:'Nota de ingreso 000009927'}),
 isOcosPrincipalOption:()=>false,isFacturaOption:()=>false,isDocumentoConfirmado:()=>true};
 vm.runInNewContext(ts.transpileModule(decl,{compilerOptions:{target:ts.ScriptTarget.ES2021,jsx:ts.JsxEmit.React}}).outputText,ctx);
 const buttons=nodes(ctx.DocumentoHumanoCard({doc:nota(843,'000009927'),option:{tipoEsperado:'NOTA_INGRESO'},readOnly:true,onVer(){}})).filter(n=>n.type==='Button');
 assert.equal(buttons.length,1);assert.equal(text(buttons[0]),'Ver');
});
