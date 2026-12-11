const {webcrypto}=require('node:crypto');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),vm=require('node:vm');
const src=path.resolve(__dirname,'../..');
function transpile(file){return ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021,jsx:ts.JsxEmit.ReactJSX}}).outputText;}
function pure(file){const m={exports:{}};vm.runInNewContext(transpile(file),{module:m,exports:m.exports});return m.exports;}
const utils=pure(src+'/components/documental-v2/workspace-v2-utils.ts'),doc=pure(src+'/lib/recepcion-documento.ts'),ni=pure(src+'/lib/almacen-guia-ni.ts');
const walk=n=>!n||typeof n!=='object'?[]:Array.isArray(n)?n.flatMap(walk):[n,...walk(n.props?.children)];
const text=n=>typeof n==='string'?n:Array.isArray(n)?n.map(text).join(''):n&&typeof n==='object'?text(n.props?.children):'';
function guiaButton(tree,label){
 const matches=walk(tree).filter(n=>typeof n.props?.onClick==='function'&&n.props?.['aria-label']===label);
 assert.equal(matches.length,1,`Expected exactly one Guide button: ${label}`);
 return matches[0];
}
function harness(file,name,props,queries,services={}){
 const states=[],refs=[],effects=[],pendingCrypto=[],idleWaiters=[];let index=0,refIndex=0;const calls=[];
 const react={useState(v){const i=index++;if(!(i in states))states[i]=typeof v==='function'?v():v;return[states[i],x=>{const old=states[i];states[i]=typeof x==='function'?x(states[i]):x;if(old===true&&states[i]===false)idleWaiters.splice(0).forEach(resolve=>resolve());}];},useRef(v){const i=refIndex++;return refs[i]??=( {current:v});},useMemo:f=>f(),useEffect:()=>{}};
 const m={exports:{}};
 function req(p){if(p==='react')return react;if(p==='react/jsx-runtime')return{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
 if(p==='@tanstack/react-query')return{useQuery:q=>({data:queries(q.queryKey),isLoading:false,isFetching:false,isError:false,refetch:async()=>{},...q})};
 if(p.includes('workspace-v2-utils'))return utils;if(p.includes('recepcion-documento'))return doc;if(p.includes('almacen-guia-ni'))return ni;
 if(p.startsWith('@/services/'))return services;
 return new Proxy({}, {get:(_,k)=>String(k)});}
 vm.runInNewContext(transpile(src+'/components/'+file),{module:m,exports:m.exports,require:req,crypto:{randomUUID:()=>webcrypto.randomUUID(),subtle:{digest(...args){const p=webcrypto.subtle.digest(...args);pendingCrypto.push(p);return p;}}},console});
 return{render(){index=0;refIndex=0;return m.exports[name](props);},states,calls,async settle(){if(states[3]===true)await new Promise(resolve=>idleWaiters.push(resolve));await Promise.all(pendingCrypto);await new Promise(setImmediate);}};
}
function grupo(id,documentoId,base=701,fase='SIN_FACTURA'){
 return{persistido:{id,documentoOperativoPrincipalId:base===701?22:999},vista:{documentoOperativoPrincipalDocumentoId:base,metadata:{nmFase:fase}},
 documentos:[{vista:{documentoId,estado:'activo',metadata:{compatibilidad:{documentoV1:{documentoId,tipoDocumental:'GUIA_REMISION',estado:'confirmado',serie:'T001',numero:String(documentoId),razonSocialEmisor:'Proveedor',rucEmisor:'123'}}}}}]};
}
test('C06 selects founder explicitly and only individual Guides in the same principal',()=>{
 let selected;const workspace={gruposFactura:[grupo(210,801),grupo(211,802),grupo(212,803,999),grupo(213,804,701,'CON_FACTURA')]};
 const h=harness('compras/RegularizarFacturaRecepcionModal.tsx','RegularizarFacturaRecepcionModal',{expedienteId:7,documentoBaseId:701,onClose(){},onSelected:r=>selected=r},()=>workspace);
 let tree=h.render();assert.equal(walk(tree).filter(n=>n.props?.type==='radio').length,2);
 walk(tree).find(n=>n.props?.type==='radio').props.onChange();
 tree=h.render();walk(tree).filter(n=>n.props?.type==='checkbox')[1].props.onChange();
 tree=h.render();const confirm=walk(tree).find(n=>typeof n.props?.onClick==='function'&&text(n)==='Adjuntar Factura para regularizar');assert.equal(confirm.props.disabled,false);confirm.props.onClick();
 assert.equal(selected.grupoFundadorId,210);assert.equal(selected.guias.length,2);assert.deepEqual(Array.from(selected.guias,g=>[g.grupoFacturaId,g.documentoId]),[[210,801],[211,802]]);
 const founderCheckbox=walk(tree).find(n=>n.props?.type==='checkbox'&&n.props.checked&&n.props.disabled);assert.ok(founderCheckbox);
});
test('C07 already linked is consultation only; compatible new link needs explicit confirmation',async()=>{
 const workspace={gruposFactura:[grupo(210,801),grupo(211,802)]};const writes=[];
 const h=harness('almacen/VincularGuiaModal.tsx','VincularGuiaModal',{expedienteId:7,documentoBaseId:701,grupoFacturaId:210,onClose(){},async onLinked(){writes.push('refresh');},onRecover(){}},key=>
 key[0]==='nm-vincular-workspace'?workspace:key[0]==='nm-vincular-elegibles'?[{documentoId:801},{documentoId:802}]:[],
 {async asociarDocumentoGrupoFacturaV2(p){writes.push(p);}});
 let tree=h.render();guiaButton(tree,'Consultar Guía T001-801 · Proveedor · 123').props.onClick();tree=h.render();
 assert.match(text(tree),/Ya vinculada/);assert.equal(walk(tree).find(n=>typeof n.props?.onClick==='function'&&text(n)==='Confirmar vinculación').props.disabled,true);
 assert.equal(writes.length,0);
 assert.equal(guiaButton(tree,'Consultar Guía T001-801 · Proveedor · 123').props['aria-pressed'],true);
 guiaButton(tree,'Consultar Guía T001-802 · Proveedor · 123').props.onClick();tree=h.render();
 assert.equal(walk(tree).find(n=>typeof n.props?.onClick==='function'&&text(n)==='Confirmar vinculación').props.disabled,true);
 assert.equal(writes.length,0);
 assert.equal(guiaButton(tree,'Consultar Guía T001-802 · Proveedor · 123').props['aria-pressed'],true);
 walk(tree).find(n=>n.props?.type==='checkbox').props.onChange({target:{checked:true}});tree=h.render();
 const confirm=walk(tree).find(n=>typeof n.props?.onClick==='function'&&text(n)==='Confirmar vinculación');
 assert.equal(confirm.props.disabled,false);
 await confirm.props.onClick();
 await new Promise(setImmediate);assert.equal(writes[0].documentoId,802);assert.equal(writes[0].grupoFacturaId,210);assert.equal(writes[1],'refresh');
});
test('C07 authorized other principal is visible but cannot be linked to target',()=>{
 const other={principalId:22,documentoBaseId:999,expedienteId:8,empresa:'BBTEC',codigoExpediente:'E8',tipo:'OS',numero:'007'};
 const h=harness('almacen/VincularGuiaModal.tsx','VincularGuiaModal',{expedienteId:7,documentoBaseId:701,grupoFacturaId:210,onClose(){},async onLinked(){},onRecover(){}},key=>key[0]==='nm-vincular-principales'?[other]:key[0]==='nm-vincular-workspace'?{gruposFactura:[grupo(220,901,999)]}:[]);
 let tree=h.render();walk(tree).find(n=>typeof n.props?.onClick==='function'&&text(n)==='Consultar Guías y asociaciones').props.onClick();tree=h.render();
 guiaButton(tree,'Consultar Guía T001-901 · Proveedor · 123').props.onClick();tree=h.render();
 assert.match(text(tree),/Incompatible con la OC\/OS destino/);assert.equal(walk(tree).find(n=>typeof n.props?.onClick==='function'&&text(n)==='Confirmar vinculación').props.disabled,true);
 assert.equal(walk(tree).filter(n=>n.props?.type==='checkbox').length,0);
 assert.equal(guiaButton(tree,'Consultar Guía T001-901 · Proveedor · 123').props['aria-pressed'],true);
});
function preparador(){const m={exports:{}};vm.runInNewContext(transpile(src+'/services/almacen-nm.ts'),{module:m,exports:m.exports,require:()=>({api:{}})});return m.exports.prepararRecuperacionAlmacenNm;}
const tick=()=>new Promise(setImmediate);
function receiptHarness({pending=false,lost=false}={}){
 const calls=[],principal={principalId:22,documentoBaseId:701,expedienteId:7,empresa:'BBTEC',tipo:'OC',numero:'007',codigoExpediente:'E7',proveedor:'Proveedor',ruc:'123'};
 const recovered={operacionId:1001,documentoId:801,archivoId:1801,revision:2,contexto:{expedienteId:7,documentoBaseId:701,tipoDocumental:'GUIA_REMISION',grupoOrigenId:210},ocr:[],borrador:{numero:'0008'},confirmacion:null,requiereReconciliacion:false,recuperacion:{estado:'BORRADOR_PERSISTIDO',puedeConfirmar:true}};
 const h=harness('almacen/RecepcionAnticipadaModal.tsx','RecepcionAnticipadaModal',{onClose(){},onConfirmed:(...v)=>calls.push(['navigate',...v])},
 key=>key[0]==='nm-anticipada-principales'?[principal]:pending?[{operacionId:1001,filename:'pending.pdf'}]:[],{
  prepararRecuperacionAlmacenNm:preparador(),
  async cargarDocumentoAlmacenNm(context,file,key){calls.push(['admit',context,key]);return{accion:'RECUPERAR',operacionId:1001,grupoFacturaId:210,archivoId:1801,nuevoDocumento:true};},
  async procesarArchivoOcr(){calls.push(['ocr']);},async recuperarCargaAlmacenNm(){calls.push(['read']);return recovered;},
  async confirmarCargaAlmacenNm(id,input){calls.push(['confirm',id,input]);if(lost){lost=false;throw Error('lost');}},
 });
 return{...h,calls,select(){const t=h.render();walk(t).find(n=>typeof n.props?.onClick==='function'&&text(n).includes('OC 007')).props.onClick();}};
}
test('FE09 opens exactly one durable receipt and confirms before navigating to that same group',async()=>{
 const h=receiptHarness({lost:true});h.select();let tree=h.render();
 const file=new Blob(['synthetic'],{type:'application/pdf'});file.name='guide.pdf';
 walk(tree).find(n=>n.props?.type==='file').props.onChange({target:{files:[file],value:'guide.pdf'}});
 await h.settle();tree=h.render();
 const validation=walk(tree).find(n=>n.type==='OcrValidationModal');assert.ok(validation,JSON.stringify(h.states));
 assert.equal(h.calls.filter(c=>c[0]==='admit').length,1);assert.equal(h.calls.filter(c=>c[0]==='ocr').length,1);
 assert.equal(h.calls[0][1].grupoFacturaId,null);assert.equal(h.calls[0][1].recepcionIntencion,'OTRA_RECEPCION');
 await assert.rejects(validation.props.onConfirm({numero:'8',serie:'T001',fechaEmision:'2026-01-01',rucEmisor:'123'}),/lost/);
 assert.equal(h.calls.filter(c=>c[0]==='navigate').length,0);
 await validation.props.onConfirm({numero:'changed'});
 const attempts=h.calls.filter(c=>c[0]==='confirm');assert.equal(attempts[0][2],attempts[1][2]);
 assert.deepEqual(h.calls.at(-1),['navigate',7,210]);
});
test('FE09 pending recovery restores draft and opens manual validation without upload or OCR',async()=>{
 const h=receiptHarness({pending:true});h.select();let tree=h.render();
 walk(tree).find(n=>typeof n.props?.onClick==='function'&&text(n)==='Recuperar').props.onClick();
 await tick();await tick();tree=h.render();const validation=walk(tree).find(n=>n.type==='OcrValidationModal');
 assert.equal(validation.props.resultado.metadata.numero,'0008');assert.equal(validation.props.modo,'pendiente_manual_almacen');
 assert.deepEqual(h.calls.map(c=>c[0]),['read']);
});
test('C06 eligible existing invoice uses founder and exact selected Guides, without upload or OCR',async()=>{
 const calls=[],workspace={gruposFactura:[grupo(210,801),grupo(211,802)]};let lost=true;
 const h=harness('compras/RegularizarFacturaRecepcionModal.tsx','RegularizarFacturaRecepcionModal',{
 expedienteId:7,documentoBaseId:701,onClose(){},onSelected(){throw Error('must not upload');},async onExistingLinked(){calls.push(['refresh']);}},
 key=>key[0]==='compras-c06-facturas-elegibles'?[{documentoId:901,numeroDocumento:'F001-001',proveedorNombre:'Proveedor',proveedorRuc:'123'}]:workspace,
 {async vincularFacturaRegularizacionNm(input){calls.push(['link',input]);if(lost){lost=false;throw Error('lost response');}}});
 let tree=h.render();walk(tree).find(n=>n.props?.type==='radio').props.onChange();tree=h.render();
 walk(tree).find(n=>n.props?.type==='checkbox').props.onChange();tree=h.render();
 walk(tree).find(n=>typeof n.props?.onClick==='function'&&text(n)==='Consultar Factura existente elegible').props.onClick();tree=h.render();
 walk(tree).find(n=>typeof n.props?.onClick==='function'&&text(n)==='F001-001 · Proveedor · 123').props.onClick();tree=h.render();
 walk(tree).find(n=>typeof n.props?.onClick==='function'&&text(n)==='Confirmar vinculación de Factura seleccionada').props.onClick();await tick();tree=h.render();
 walk(tree).find(n=>typeof n.props?.onClick==='function'&&text(n)==='Confirmar vinculación de Factura seleccionada').props.onClick();await tick();
 assert.equal(calls[0][1].facturaDocumentoId,901);assert.equal(calls[0][1].recepcion.grupoFundadorId,210);
 assert.equal(calls[0][1].recepcion.guias.length,1);assert.equal(calls[0][1],calls[1][1]);assert.equal(calls[2][0],'refresh');
});
