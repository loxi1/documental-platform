const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),vm=require('node:vm');
const file=__dirname+'/page.tsx',raw=fs.readFileSync(file,'utf8');
function harness(items){
 const states=[];let index=0;
 const react={useState(v){const i=index++;if(!(i in states))states[i]=typeof v==='function'?v():v;return[states[i],v=>{states[i]=v}];},useMemo:f=>f(),useRef:()=>({current:null}),useEffect(){}};
 const generic=new Proxy({__esModule:true,default:'Component'},{get:(o,k)=>k in o?o[k]:String(k)});
 const module={exports:{}};
 function requireMock(name){
  if(name==='react')return react;
  if(name==='react/jsx-runtime')return{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
  if(name==='@/lib/auth-storage')return{getContexto:()=>({empresa:'BBTEC',workspaceId:8})};
  if(name==='@/hooks/useRevisionContable')return{useRevisionContable:()=>({data:{items},isLoading:false,isError:false,refetch(){}})};
  return generic;
 }
 const source=raw+'\nexport {notasIngresoContables, buildSearchText, documentoArchivoId, DocumentoPreviewCell};';
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 vm.runInNewContext(code,{require:requireMock,module,exports:module.exports,console,Date,URLSearchParams,Map});
 return{helpers:module.exports,render(){index=0;return module.exports.default();},states};
}
function nodes(t){if(!t||typeof t!=='object')return[];if(Array.isArray(t))return t.flatMap(nodes);return[t,...nodes(t.props?.children)];}
const ni=(id,numero,archivoId=1000+id)=>({documentoId:id,tipoDocumental:'NOTA_INGRESO',numero,archivoId});
const row=(group,docs,singular=null)=>({tipo_documental:'FACTURA',grupoFacturaId:group,expediente_id:3,factura_id:group+500,
 filaFactura:{grupoFacturaId:group,notaIngreso:singular,notasIngreso:docs,documentos:docs,factura:{serie:'F001',numero:String(group),archivoId:group+100}}});
test('grupo309 NI directa y310 derivada conservan misma identidad/archivo sin duplicar obligación',()=>{
 const n=ni(829,'000829');const rows=[row(309,[{...n,procedencia:'DIRECTA'}],n),row(310,[{...n,procedencia:'DERIVADA_GUIA_NI',guiaDocumentoId:828}],n)];
 const h=harness(rows);
 for(const r of rows){const docs=h.helpers.notasIngresoContables(r);assert.equal(docs.length,1);assert.equal(docs[0].documentoId,829);assert.equal(h.helpers.documentoArchivoId(docs[0]),1829);}
 const tree=h.render();const cells=nodes(tree).filter(n=>n.type===h.helpers.DocumentoPreviewCell&&String(n.props.title).startsWith('Nota de ingreso'));
 assert.equal(cells.length,2);assert.ok(cells.every(c=>c.props.archivoId===1829));assert.equal(rows.length,2);
 const clicked=[];const button=h.helpers.DocumentoPreviewCell({...cells[0].props,onPreview:(...v)=>clicked.push(v)});button.props.onClick();assert.equal(clicked[0][0],1829);
});
test('múltiples NI se muestran todas y deduplican sólo por documentoId, no número/importe',()=>{
 const h=harness([]),r=row(309,[ni(829,'007'),ni(829,'007'),ni(830,'007')]);
 const docs=h.helpers.notasIngresoContables(r);assert.equal(docs.length,2);assert.equal(docs[0].documentoId,829);assert.equal(docs[1].documentoId,830);
 const page=harness([r]);assert.equal(nodes(page.render()).filter(n=>n.type===page.helpers.DocumentoPreviewCell&&String(n.props.title).startsWith('Nota de ingreso')).length,2);
});
test('búsqueda incluye cada NI; array vacío autorizado no revive resumen residual',()=>{
 const h=harness([]);assert.match(h.helpers.buildSearchText(row(309,[ni(829,'DISTINTA_A'),ni(830,'DISTINTA_B')])),/DISTINTA_B/);
 assert.equal(h.helpers.notasIngresoContables(row(309,[],ni(900,'OBSOLETA'))).length,0);
});
test('respuesta histórica singular y origenOP conservan su contrato',()=>{
 const h=harness([]),n=ni(829,'000829');assert.equal(h.helpers.notasIngresoContables({filaFactura:{notaIngreso:n}})[0].documentoId,829);
 const op={tipo_documental:'ORDEN_PAGO',filaFactura:{notaIngreso:n,notasIngreso:[ni(999,'OTRA')]}};assert.equal(h.helpers.notasIngresoContables(op)[0].documentoId,829);
});
test('documento sin archivo conserva identidad sin botón de preview ni descarga inventada',()=>{
 const h=harness([]),n=ni(829,'000829',null),doc=h.helpers.notasIngresoContables(row(309,[n]))[0];assert.equal(h.helpers.documentoArchivoId(doc),null);
 const tree=h.helpers.DocumentoPreviewCell({archivoId:null,line1:'000829',title:'Nota de ingreso',onPreview(){throw Error('no permitido')}});assert.equal(tree.type,'span');
});
