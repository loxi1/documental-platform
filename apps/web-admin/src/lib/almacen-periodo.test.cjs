const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const ts=require('typescript');const {createRequire}=require('node:module');
function moduleFrom(file,req=()=>{throw Error('unexpected import');}){const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021}}).outputText,{module:m,exports:m.exports,require:req});return m.exports;}
const {almacenPeriodQueryOptions}=moduleFrom(__dirname+'/almacen-periodo.ts');
const scope={empresa:'BBTEC',workspaceId:8,clienteDestinoId:1,sub:2,sessionContextId:'synthetic'};const params={anio:2026,mes:8,q:'F001',limit:51,offset:0};const response={items:[],anio:2026,mes:8};
test('Almacen retains server q and invoice period in its real query callback',async()=>{const calls=[];const options=almacenPeriodQueryOptions(params,scope,async(p,signal)=>{calls.push({p,signal});return response;},()=>scope);assert.equal(options.enabled,true);const signal=new AbortController().signal;await options.queryFn({signal});assert.equal(calls[0].p,params);assert.equal(calls[0].p.q,'F001');assert.equal(calls[0].p.anio,2026);assert.equal(calls[0].p.mes,8);assert.equal(calls[0].signal,signal);});
test('missing period cannot issue the legacy unbounded query',async()=>{let calls=0;const q=almacenPeriodQueryOptions({},scope,async()=>{calls++;return response;},()=>scope);assert.equal(q.enabled,false);await assert.rejects(q.queryFn({signal:new AbortController().signal}),/OBSOLETO/);assert.equal(calls,0);});
test('old-context response cannot update new company/workspace',async()=>{let active=scope,resolve;const q=almacenPeriodQueryOptions(params,scope,()=>new Promise(r=>resolve=r),()=>active);const task=q.queryFn({signal:new AbortController().signal});active={...scope,empresa:'BBTI',workspaceId:9};resolve(response);await assert.rejects(task,/OBSOLETO/);});
const webRoot=path.resolve(__dirname,'../..');const req=createRequire(fs.realpathSync(path.join(webRoot,'node_modules/@tanstack/react-query/package.json')));const {QueryClient,QueryObserver}=req('@tanstack/query-core');const tick=()=>new Promise(setImmediate);
test('actual observer loads selected period and rejects obsolete response on month change',async()=>{const pending=[];const fetch=(p,signal)=>new Promise(resolve=>pending.push({p,signal,resolve}));const c=new QueryClient({defaultOptions:{queries:{gcTime:0}}});const observer=new QueryObserver(c,almacenPeriodQueryOptions(params,scope,fetch,()=>scope));const unsub=observer.subscribe(()=>{});try{await tick();assert.equal(pending[0].p.mes,8);observer.setOptions(almacenPeriodQueryOptions({...params,anio:2027,mes:1},scope,fetch,()=>scope));await tick();assert.equal(pending[0].signal.aborted,true);assert.equal(observer.getCurrentResult().data,undefined);pending[1].resolve({items:[{id:'new'}],anio:2027,mes:1});await tick();await tick();pending[0].resolve({items:[{id:'old'}],anio:2026,mes:8});await tick();assert.equal(observer.getCurrentResult().data.items[0].id,'new');}finally{unsub();observer.destroy();c.clear();}});
test('existing revision-contable service forwards AbortSignal and does not fallback after cancellation',async()=>{const controller=new AbortController();const calls=[];const api={get:async(url,config)=>{calls.push({url,config});controller.abort();throw Error('cancelled');}};const m=moduleFrom(path.join(webRoot,'src/services/revision-contable.ts'),name=>name==='./api'?{api}:{});await assert.rejects(m.getRevisionContable(params,{signal:controller.signal}),/cancelled/);assert.equal(calls.length,1);assert.equal(calls[0].url,'/expedientes/bandeja-contable');assert.equal(calls[0].config.signal,controller.signal);});
test('other existing service callers retain the same contract without signal',async()=>{const calls=[];const api={get:async(url,config)=>{calls.push({url,config});return {data:[]};}};const m=moduleFrom(path.join(webRoot,'src/services/revision-contable.ts'),name=>name==='./api'?{api}:{});await m.getRevisionContable(params);assert.equal(calls.length,1);assert.deepEqual(Object.keys(calls[0].config),['params']);});

// FE07-D: contrato operativo N:M
const nmParams = {
  ...params,
  criterioPeriodo: 'CREACION_RECEPCION',
  tipoPrincipal: 'OC,OS',
  nmFase: 'SIN_FACTURA',
};

const primaryRoute = '/expedientes/bandeja-contable';
const legacyRoute = '/expedientes/revision-contable';

for (const scenario of [
  {
    name: 'NM 404 never falls back',
    request: nmParams,
    status: 404,
    expected: [primaryRoute],
  },
  {
    name: 'NM network failure never falls back',
    request: nmParams,
    status: undefined,
    expected: [primaryRoute],
  },
  {
    name: 'NM 400 never falls back',
    request: nmParams,
    status: 400,
    expected: [primaryRoute],
  },
  {
    name: 'Legacy 404 retains fallback',
    request: params,
    status: 404,
    expected: [primaryRoute, legacyRoute],
  },
  {
    name: 'Legacy 403 never falls back',
    request: params,
    status: 403,
    expected: [primaryRoute],
  },
]) {
  test(scenario.name, async () => {
    const calls = [];
    const error = new Error('HTTP_TEST');

    if (scenario.status !== undefined) {
      error.response = { status: scenario.status };
    }

    const api = {
      get: async (url) => {
        calls.push(url);
        throw error;
      },
    };

    const service = moduleFrom(
      path.join(webRoot, 'src/services/revision-contable.ts'),
      name => name === './api' ? { api } : {}
    );

    await assert.rejects(
      service.getRevisionContable(scenario.request),
      received => received === error
    );

    assert.deepEqual(calls, scenario.expected);
  });
}

test('NM service forwards operational filters and pagination', async () => {
  const calls = [];
  const signal = new AbortController().signal;

  const api = {
    get: async (url, config) => {
      calls.push({ url, config });
      return { data: [] };
    },
  };

  const service = moduleFrom(
    path.join(webRoot, 'src/services/revision-contable.ts'),
    name => name === './api' ? { api } : {}
  );

  await service.getRevisionContable(nmParams, { signal });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, primaryRoute);
  assert.equal(calls[0].config.params, nmParams);
  assert.equal(calls[0].config.signal, signal);
  assert.equal(calls[0].config.params.criterioPeriodo, 'CREACION_RECEPCION');
  assert.equal(calls[0].config.params.tipoPrincipal, 'OC,OS');
  assert.equal(calls[0].config.params.nmFase, 'SIN_FACTURA');
  assert.equal(calls[0].config.params.limit, 51);
  assert.equal(calls[0].config.params.offset, 0);
});

test('NM phase change cancels obsolete query and preserves period', async () => {
  const pending = [];

  const fetch = (p, signal) =>
    new Promise(resolve => pending.push({ p, signal, resolve }));

  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: 0 } },
  });

  const withInvoice = {
    ...nmParams,
    criterioPeriodo: 'EMISION_FACTURA',
    nmFase: 'CON_FACTURA',
  };

  const observer = new QueryObserver(
    client,
    almacenPeriodQueryOptions(
      withInvoice, scope, fetch, () => scope
    )
  );

  const unsubscribe = observer.subscribe(() => {});

  try {
    await tick();

    assert.equal(pending.length, 1);
    assert.equal(pending[0].p.nmFase, 'CON_FACTURA');

    observer.setOptions(
      almacenPeriodQueryOptions(
        nmParams, scope, fetch, () => scope
      )
    );

    await tick();

    assert.equal(pending.length, 2);
    assert.equal(pending[0].signal.aborted, true);
    assert.equal(observer.getCurrentResult().data, undefined);

    assert.equal(pending[1].p.nmFase, 'SIN_FACTURA');
    assert.equal(pending[1].p.anio, params.anio);
    assert.equal(pending[1].p.mes, params.mes);
    assert.equal(pending[1].p.offset, 0);

    pending[1].resolve({
      items: [{ id: 'sin-factura' }],
      anio: params.anio,
      mes: params.mes,
    });

    await tick();
    await tick();

    pending[0].resolve({
      items: [{ id: 'con-factura-obsoleto' }],
      anio: params.anio,
      mes: params.mes,
    });

    await tick();

    assert.equal(
      observer.getCurrentResult().data.items[0].id,
      'sin-factura'
    );
  } finally {
    unsubscribe();
    observer.destroy();
    client.clear();
  }
});
test('only explicit SIN_FACTURA may query without an accounting period and remains scoped',async()=>{
 const q=almacenPeriodQueryOptions({criterioPeriodo:'CREACION_RECEPCION',tipoPrincipal:'OC,OS',nmFase:'SIN_FACTURA',limit:51,offset:0},scope,async()=>response,()=>scope);
 assert.equal(q.enabled,true);await q.queryFn({signal:new AbortController().signal});
 assert.equal(almacenPeriodQueryOptions({criterioPeriodo:'EMISION_FACTURA',tipoPrincipal:'OC,OS',nmFase:'CON_FACTURA'},scope,async()=>response,()=>scope).enabled,false);
 assert.equal(almacenPeriodQueryOptions({criterioPeriodo:'CREACION_RECEPCION',tipoPrincipal:'OC,OS',nmFase:'SIN_FACTURA',mes:1},scope,async()=>response,()=>scope).enabled,false);
});
