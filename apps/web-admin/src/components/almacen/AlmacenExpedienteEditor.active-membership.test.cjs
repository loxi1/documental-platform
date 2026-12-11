const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/AlmacenExpedienteEditor.tsx','utf8');
const ast=ts.createSourceFile('editor.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),nodes=new Map();
function visit(n){if(ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name))nodes.set(n.name.text,n);if(ts.isFunctionDeclaration(n)&&n.name)nodes.set(n.name.text,n);ts.forEachChild(n,visit);}visit(ast);
function execute(code,context){return vm.runInNewContext(ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021}}).outputText,context);}
const mod={exports:{}};execute(fs.readFileSync(__dirname+'/../../lib/almacen-guia-ni.ts','utf8'),{module:mod,exports:mod.exports});
function query(members){const calls=[],ctx={...mod.exports,useMemo:fn=>fn(),useQuery:x=>x,grupoFacturaId:316,facturaDocumentoId:null,
 grupoFacturaSeleccionado:{documentos:members},getAdjuntosGrupo:g=>g.documentos,entityVista:x=>x.vista,getDocumentoId:x=>String(x.documentoId),
 positiveInteger:x=>Number.isSafeInteger(Number(x))&&Number(x)>0?Number(x):null,
 documentosPorRelacion:new Map([['adjunto_guia',[{documentoId:853},{documentoId:855}]],['adjunto_nota_ingreso',[{documentoId:854},{documentoId:856}]]]),
 contextoV2Listo:true,documentoBaseId:839,id:5,requireContextoV2:()=>({documentoBaseId:839,grupoFacturaId:316}),
 listarCargasAlmacenNm:async x=>{calls.push(x);return []},};
 const names=['documentosGrupoSeleccionadoIds','documentosPorRelacionVisibles','guiasActivasPendientesNm','pendientesNmQuery'];
 const result=execute(names.map(n=>'const '+nodes.get(n).getText(ast)+';').join('\n')+'\n({ids:documentosGrupoSeleccionadoIds,query:pendientesNmQuery});',ctx);return {...result,calls};}
const miembro=(id,estado)=>({persistido:{id,estado},vista:{documentoId:id,tipoRelacion:id===854?'adjunto_nota_ingreso':'adjunto_guia',estado:'confirmado'}});
test('O08: 316 consulta sólo Guía activa855;369/370 anuladas no aportan IDs ni pendientes',async()=>{
 const h=query([miembro(853,'anulado'),miembro(854,'anulado'),miembro(855,'activo')]);
 assert.deepEqual([...h.ids],['855']);await h.query.queryFn();
 assert.deepEqual(h.calls.map(x=>x.guiaDocumentoId??null),[null,855]);
 assert.ok(h.calls.every(x=>x.grupoFacturaId===316&&x.documentoBaseId===839&&x.expedienteId===5));
});
test('O08: cambio de membresía cambia cache key; donante vacío no consulta Guías retiradas',async()=>{
 const antes=query([miembro(853,'activo'),miembro(855,'activo')]);const despues=query([miembro(855,'activo')]);
 assert.notEqual(JSON.stringify(antes.query.queryKey),JSON.stringify(despues.query.queryKey));
 const vacio=query([miembro(853,'anulado')]);await vacio.query.queryFn();assert.equal(vacio.calls.length,1);assert.equal(vacio.calls[0].guiaDocumentoId,undefined);
});
test('O08: recuperación invalida workspace, documentos y pendientes del expediente conjuntamente',async()=>{
 const calls=[];const f=execute(nodes.get('refrescarRecuperacionAlmacen').getText(ast)+'\nrefrescarRecuperacionAlmacen;',{
 queryClient:{invalidateQueries:async x=>calls.push(x.queryKey)},versionesModalDoc:null});
 await f(5);for(const key of ['almacen-editor-workspace-v2','expediente-documentos','almacen-nm-pendientes'])
 assert.ok(calls.some(x=>x[0]===key&&x[1]==='5'));
});

test('O08: refresco compartido de documentos invalida workspace y pendientes aunque C06 termine en Compras',()=>{
 let hook;
 function find(n){if(ts.isCallExpression(n)&&n.expression.getText(ast)==='useEffect'&&n.arguments[1]?.getText(ast).includes('documentosQuery.dataUpdatedAt'))hook=n;ts.forEachChild(n,find);}find(ast);
 assert.ok(hook);const calls=[];
 execute(hook.getText(ast),{useEffect:fn=>fn(),queryClient:{invalidateQueries:x=>{calls.push(x.queryKey);return Promise.resolve()}},id:5,documentosQuery:{dataUpdatedAt:1}});
 assert.ok(calls.some(x=>x[0]==='almacen-editor-workspace-v2'&&x[1]==='5'));
 assert.ok(calls.some(x=>x[0]==='almacen-nm-pendientes'&&x[1]==='5'));
});
