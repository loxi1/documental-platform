const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const compiled=ts.transpileModule(fs.readFileSync(__dirname+'/documentos.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2021,module:ts.ModuleKind.CommonJS}}).outputText;
function harness(store=new Map()){
 const calls=[];let fail=false,originalMissing=false,seq=0;
 const api={post:async(url,form)=>{calls.push({url,values:Object.fromEntries(form.entries())});if(fail)throw Error('response lost');if(originalMissing)throw {response:{data:{error:{message:'VERSION_OPERATION_REQUIRES_ORIGINAL_CONTENT'}}}};return{data:{data:{archivoId:7,operationId:form.get('operationId')}}};},get:async()=>({data:{data:{operacionesVersion:[{operationId:'existing',estado:'iniciada'}]}}})};
 const mod={exports:{}};
 vm.runInNewContext(compiled,{exports:mod.exports,module:mod,FormData,crypto:{randomUUID:()=>`operation-${++seq}`},
  sessionStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
  require:n=>n==='./api'?{api}:n==='axios'?{isAxiosError:()=>false}:{getContexto:()=>({sub:4,workspaceId:8})}});
 return{api:mod.exports,calls,store,set fail(v){fail=v;},set originalMissing(v){originalMissing=v;}};
}
const file={name:'same.pdf',size:4,type:'application/pdf',lastModified:1};
test('same intention survives a lost response, module reload and retry',async()=>{
 const a=harness();a.fail=true;await assert.rejects(a.api.subirArchivoVersion(1000,file));
 const key=a.calls[0].values.operationId,b=harness(a.store);await b.api.subirArchivoVersion(1000,file);
 assert.equal(b.calls[0].values.operationId,key);assert.equal(a.store.size,0);
});
test('new deliberate upload after completion receives a different operation, even for same content',async()=>{
 const a=harness();await a.api.subirArchivoVersion(1000,file);await a.api.subirArchivoVersion(1000,file);
 assert.notEqual(a.calls[0].values.operationId,a.calls[1].values.operationId);
});
test('incompatible retry cannot silently become replacement',async()=>{
 const a=harness();a.fail=true;await assert.rejects(a.api.subirArchivoVersion(1000,file));a.fail=false;
 await assert.rejects(a.api.subirArchivoVersion(1000,{...file,name:'different.pdf'}));assert.equal(a.calls.length,1);
});
test('another tab can select a server operation and recover without file or OCR',async()=>{
 const b=harness();assert.equal((await b.api.getVersionCandidateOperations(1000))[0].operationId,'existing');
 const r=await b.api.recuperarArchivoVersion(1000,'existing');assert.equal(r.archivoId,7);
 assert.equal(b.calls[0].values.recuperar,'true');assert.equal(b.calls[0].values.file,undefined);
});

test('PRE_PUT recovery explains missing original content and retains the selected server identity on re-selection',async()=>{
 const a=harness();a.originalMissing=true;
 await assert.rejects(a.api.recuperarArchivoVersion(1000,'existing'),/contenido original no se almacenó/);
 a.originalMissing=false;await a.api.subirArchivoVersion(1000,file);
 assert.equal(a.calls[1].values.operationId,'existing');
});
