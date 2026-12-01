/** Opt-in institutional DEV integration. Real postgres@3.4.9, no SQL result mocks.
 * Only synthetic witnesses owned by this run; no files, OCR or archive operations. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
let mockWriter: any;
let mockInstrument: (tx: any) => any = tx => tx;
jest.mock('@documental/database', () => ({ sql: { begin: (fn: any) => mockWriter.begin((tx: any) => fn(mockInstrument(tx))) } }));
import { DocumentosRepository } from './documentos.repository';
import { AsociarGrupoFacturaV2UseCase } from '../documental-v2/use-cases/asociar-grupo-factura-v2.usecase';
import { DocumentoOperativoPrincipalRepository } from '../documental-v2/documento-operativo-principal.repository';
import { ContenedorOperativoRepository } from '../documental-v2/contenedor-operativo.repository';
import { GrupoFacturaRepository } from '../documental-v2/grupo-factura.repository';
import { DocumentoExistenteReadonlyRepository } from '../documental-v2/documento-existente-readonly.repository';
import { AuditoriaOperativaV2Repository } from '../documental-v2/auditoria-operativa-v2.repository';
import { ObligacionesSnapshotRepository } from '../documental-v2/obligaciones-snapshot.repository';

const run = process.env.BBTI_PROVIDER_DEV_INTEGRATION === 'YES' ? describe : describe.skip;
run('OC/OS PostgreSQL DEV real: coherent writer and invoice association', () => {
  let reader: any, confirmer: any, actor: any, requestId: string, marker: string;
  let providers: any[] = [];
  const witnesses: any[] = [];
  const repo = new DocumentosRepository();
  const association = new AsociarGrupoFacturaV2UseCase(new ContenedorOperativoRepository(),
    new DocumentoOperativoPrincipalRepository(),new GrupoFacturaRepository(),new DocumentoExistenteReadonlyRepository(),
    new AuditoriaOperativaV2Repository(),new ObligacionesSnapshotRepository());
  const identity = async (client: any) => (await client`SELECT current_database() AS db,current_user AS role,
    host(inet_server_addr()) AS host,inet_server_port() AS port,system_identifier::text AS system
    FROM pg_control_system()`)[0];
  beforeAll(async () => {
    const root = resolve(__dirname,'../../../..');
    const env = parseEnv(readFileSync(resolve(root,'.env'),'utf8'));
    const url = new URL(env.DATABASE_URL!);
    expect(url.hostname).toBe('172.29.0.2'); expect(url.port || '5432').toBe('5432');
    expect(url.pathname).toBe('/gestion_documental_g2_prodclone_20261028');
    expect(decodeURIComponent(url.username)).toBe('bbti_lab3005_app');
    const container = JSON.parse(execFileSync('docker',['inspect','--format',
      '{{json .NetworkSettings.Networks}}','bbti-mvp3005-postgres'],{encoding:'utf8'}));
    expect(Object.values(container).some((n: any) => n.IPAddress === url.hostname)).toBe(true);
    const pg = createRequire(resolve(root,'packages/database/package.json'))('postgres');
    const options = { max: 1, connect_timeout: 5, idle_timeout: 5,
      connection: { application_name: 'BBTI_OC_OS_G2_PROVIDER_TEST', lock_timeout: '5s', statement_timeout: '10s' } };
    mockWriter = pg(env.DATABASE_URL,options); reader = pg(env.DATABASE_URL,options); confirmer = pg(env.DATABASE_URL,options);
    const expected = { db:'gestion_documental_g2_prodclone_20261028', role:'bbti_lab3005_app', host:'172.29.0.2', port:5432, system:'7702168220065140785' };
    for (const client of [mockWriter,reader,confirmer]) expect(await identity(client)).toEqual(expected);
    console.log('DEV_IDENTITY',JSON.stringify(expected));
    const [workspace] = await reader`SELECT id,usuario_id FROM auth.usuario_workspaces
      WHERE empresa_codigo='BBTI' AND cliente_destino_id=2 ORDER BY id LIMIT 1`;
    expect(workspace).toBeDefined();
    actor = { actorId: Number(workspace.usuario_id), workspaceId: Number(workspace.id), empresa:'BBTI', clienteDestinoId:2 };
    requestId = randomUUID(); marker = 'BBTI_OC_OS_G2_' + randomUUID();
    console.log('SYNTHETIC_RUN',marker);
    // New catalog witnesses only; never modify pre-existing providers.
    for (let n=0;n<3;n++) {
      const ruc='29'+String(Math.floor(Math.random()*1e9)).padStart(9,'0');
      const [p] = await reader`INSERT INTO core.proveedores (ruc,razon_social,tipo_persona)
        VALUES (${ruc},${marker+'_'+n},'JURIDICA') RETURNING id,ruc,razon_social`;
      providers.push(p);
    }
  },20000);
  afterEach(() => { mockInstrument = tx => tx; });
  afterAll(async () => {
    try {
      if (reader) await reader.begin(async (tx: any) => {
        for (const f of witnesses) {
          await tx`DELETE FROM documentos.obligaciones_snapshot s USING documentos.grupos_factura g
            WHERE s.grupo_factura_id=g.id AND g.documento_operativo_principal_id=${f.pid}`;
          await tx`DELETE FROM documentos.grupos_factura WHERE documento_operativo_principal_id=${f.pid}`;
          await tx`DELETE FROM documentos.documentos_operativos_principales WHERE id=${f.pid} AND documento_id=${f.did}`;
          await tx`DELETE FROM documentos.contenedores_operativos WHERE id=${f.cid} AND codigo=${f.code}`;
          await tx`DELETE FROM documentos.expediente_documentos WHERE expediente_id=${f.eid} AND documento_id=${f.did}`;
          await tx`DELETE FROM documentos.documentos WHERE id=${f.fid} AND metadata->>'testRun'=${marker}`;
          await tx`DELETE FROM documentos.documentos WHERE id=${f.did} AND metadata->>'testRun'=${marker}`;
          await tx`DELETE FROM documentos.expedientes WHERE id=${f.eid} AND metadata->>'testRun'=${marker}`;
        }
        await tx`DELETE FROM core.auditoria_eventos WHERE request_id=${requestId}::uuid AND modulo='documental-v2'`;
        for (const p of providers) await tx`DELETE FROM core.proveedores WHERE id=${p.id} AND razon_social=${p.razon_social}`;
      });
    } finally {
      await Promise.all([mockWriter,reader,confirmer].filter(Boolean).map(c=>c.end({timeout:3})));
    }
  },20000);
  async function fixture(a=0,b=0,tipo='OC') {
    return reader.begin(async (tx: any) => {
      const code='G2'+String(Math.floor(Math.random()*1e8)).padStart(8,'0');
      const metadata={ testRun:marker,archivadoNuevo:false,ocr:{metadata:{ numero:code, rucEmisor:providers[a].ruc }} };
      const [e]=await tx`INSERT INTO documentos.expedientes (empresa_codigo,cliente_destino_id,codigo_expediente,metadata)
        VALUES ('BBTI',2,${code},${tx.json({testRun:marker})}::jsonb) RETURNING id`;
      const [d]=await tx`INSERT INTO documentos.documentos (cliente_abreviatura,tipo_documental,estado,numero,ruc_emisor,razon_social_emisor,metadata)
        VALUES ('BBTI',${tipo},'confirmado',${code},${providers[a].ruc},${providers[a].razon_social},${tx.json(metadata)}::jsonb) RETURNING id`;
      const [c]=await tx`INSERT INTO documentos.contenedores_operativos (empresa_codigo,cliente_destino_id,tipo_contexto,codigo,expediente_v1_id,metadata)
        VALUES ('BBTI',2,'expediente_v1',${code},${e.id},${tx.json({testRun:marker})}::jsonb) RETURNING id`;
      const [p]=await tx`INSERT INTO documentos.documentos_operativos_principales
        (contenedor_operativo_id,documento_id,tipo_principal,es_principal_activo,proveedor_id,ruc_proveedor,razon_social_proveedor)
        VALUES (${c.id},${d.id},${tipo},true,${providers[b].id},${providers[b].ruc},${providers[b].razon_social}) RETURNING id`;
      await tx`INSERT INTO documentos.expediente_documentos (expediente_id,documento_id,es_principal,tipo_relacion)
        VALUES (${e.id},${d.id},true,'principal')`;
      const [invoice]=await tx`INSERT INTO documentos.documentos (cliente_abreviatura,tipo_documental,estado,numero,serie,ruc_emisor,metadata)
        VALUES ('BBTI','FACTURA','confirmado',${code},'G2',${providers[0].ruc},${tx.json({testRun:marker,archivadoNuevo:false})}::jsonb) RETURNING id`;
      const f={eid:Number(e.id),did:Number(d.id),cid:Number(c.id),pid:Number(p.id),fid:Number(invoice.id),code,tipo};
      witnesses.push(f); return f;
    });
  }
  const edit=(f: any,n: number)=>repo.actualizarDocumentoManual(f.did,
    {tipoDocumental:f.tipo,motivo:'Testigo sintético G2',metadata:{rucEmisor:providers[n].ruc}},actor.actorId,{...actor,requestId});
  const state=async(f: any)=>(await reader`SELECT d.ruc_emisor AS v1,p.ruc_proveedor AS v2,d.id AS documento_id,p.id AS principal_id
    FROM documentos.documentos d JOIN documentos.documentos_operativos_principales p ON p.documento_id=d.id WHERE d.id=${f.did}`)[0];
  const associate=(f: any,tx: any)=>association.execute({documentoOperativoPrincipalId:f.pid,facturaDocumentoId:f.fid,
    usuario:{id:actor.actorId,workspaceId:actor.workspaceId,empresaCodigo:'BBTI',clienteDestinoId:2,requestId}},tx);
  function instrument(tx: any,after: (q: string)=>Promise<void>) {
    return new Proxy(tx,{apply:async(target,_this,args)=>{
      const result=await Reflect.apply(target,tx,args); await after(args[0].join('?').replace(/\s+/g,' ').trim()); return result;
    }});
  }
  function barrier() {
    let release!:()=>void, arrived!:()=>void;
    let arrivalTimer: ReturnType<typeof setTimeout>;
    const reached=new Promise<void>((resolve,reject)=>{
      arrivalTimer=setTimeout(()=>reject(new Error('BARRIER_ARRIVAL_TIMEOUT')),4000);
      arrived=()=>{clearTimeout(arrivalTimer);resolve();};
    });
    let holdTimer: ReturnType<typeof setTimeout>;
    const held=new Promise<void>((resolve,reject)=>{
      holdTimer=setTimeout(()=>reject(new Error('BARRIER_HOLD_TIMEOUT')),4500);
      release=()=>{clearTimeout(arrivalTimer);clearTimeout(holdTimer);resolve();};
    });
    return {release,reached,hold:async()=>{arrived();await held;}};
  }
  async function blocked(waiter: number,owner: number) {
    const end=Date.now()+3500;
    while(Date.now()<end) {
      const [r]=await reader`SELECT ${owner}::integer=ANY(pg_blocking_pids(${waiter}::integer)) AS blocked`;
      if(r.blocked)return;
      await new Promise(r=>setTimeout(r,25));
    }
    throw new Error('EXPECTED_ROW_LOCK_NOT_OBSERVED');
  }
  it.each([[0,0,1,'OC'],[0,0,1,'OS'],[0,1,0,'OC'],[0,1,1,'OC'],[0,1,2,'OC'],[0,0,0,'OC']])(
    'real matrix V1=%s V2=%s requested=%s %s',async(a,b,c,tipo)=>{
      const f=await fixture(Number(a),Number(b),String(tipo));
      expect(await state(f)).toMatchObject({v1:providers[Number(a)].ruc,v2:providers[Number(b)].ruc});
      await edit(f,Number(c));
      expect(await state(f)).toEqual({v1:providers[Number(c)].ruc,v2:providers[Number(c)].ruc,documento_id:f.did,principal_id:String(f.pid)});
      const [files]=await reader`SELECT count(*)::integer AS n FROM documentos.documentos_archivos WHERE documento_id=${f.did}`;
      expect(files.n).toBe(0);
      const [audit]=await reader`SELECT metadata->'correccionDocumento' AS item FROM documentos.documentos WHERE id=${f.did}`;
      expect(audit.item.coherenciaComercial.after.ruc).toBe(providers[Number(c)].ruc);
      const events=await reader`SELECT antes,despues FROM core.auditoria_eventos
        WHERE request_id=${requestId}::uuid AND entidad_id=${String(f.pid)} AND accion='CORREGIR_PROVEEDOR_OC_OS'`;
      expect(events).toHaveLength(Number(b)===Number(c)?0:1);
      if(events.length)expect(events[0].despues.ruc).toBe(providers[Number(c)].ruc);
    },15000);
  it('real rollback after the V1 UPDATE, with independent reread',async()=>{
    const f=await fixture(); const before=await state(f);
    mockInstrument=tx=>instrument(tx,async q=>{if(q.startsWith('UPDATE documentos.documentos SET'))throw new Error('TEST_AFTER_FIRST_REAL_WRITE');});
    await expect(edit(f,1)).rejects.toThrow('TEST_AFTER_FIRST_REAL_WRITE');
    expect(await state(f)).toEqual(before);
    const [d]=await reader`SELECT metadata->'correccionDocumento' AS audit FROM documentos.documentos WHERE id=${f.did}`;
    expect(d.audit).toBeNull();
  });
  it('real compatible invoice and immutable snapshot; rejects incompatible correction without partial writes',async()=>{
    const f=await fixture();
    await confirmer.begin((tx: any)=>associate(f,tx));
    const [before]=await reader`SELECT to_jsonb(s) AS snapshot FROM documentos.obligaciones_snapshot s JOIN documentos.grupos_factura g ON g.id=s.grupo_factura_id WHERE g.documento_operativo_principal_id=${f.pid}`;
    await expect(edit(f,1)).rejects.toMatchObject({code:'CORRECCION_COMERCIAL_FACTURAS_INCOMPATIBLES'});
    expect(await state(f)).toMatchObject({v1:providers[0].ruc,v2:providers[0].ruc});
    const [after]=await reader`SELECT to_jsonb(s) AS snapshot FROM documentos.obligaciones_snapshot s JOIN documentos.grupos_factura g ON g.id=s.grupo_factura_id WHERE g.documento_operativo_principal_id=${f.pid}`;
    expect(after).toEqual(before);
  });
  it('concurrency A: writer locks first; incompatible invoice waits then rejects',async()=>{
    const f=await fixture(), gate=barrier();
    const [{pid:wp}]=await mockWriter`SELECT pg_backend_pid() AS pid`;
    const [{pid:cp}]=await confirmer`SELECT pg_backend_pid() AS pid`;
    mockInstrument=tx=>instrument(tx,async q=>{if(q.startsWith('UPDATE documentos.documentos SET'))await gate.hold();});
    const editing=edit(f,1).then(v=>({value:v}),e=>({error:e})); let confirming: Promise<any>|undefined;
    try {await gate.reached; confirming=confirmer.begin((tx: any)=>associate(f,tx)).then((v: any)=>({value:v}),(e: any)=>({error:e}));
      await blocked(cp,wp);gate.release();expect(await editing).toHaveProperty('value');
      expect((await confirming).error.getResponse().code).toBe('FACTURA_PROVEEDOR_NO_COINCIDE_CON_PRINCIPAL');
      expect(await state(f)).toMatchObject({v1:providers[1].ruc,v2:providers[1].ruc});
    }finally{gate.release();await editing;if(confirming)await confirming;}
  },20000);
  it('concurrency B: invoice locks first; correction waits then rejects incompatible provider',async()=>{
    const f=await fixture(),gate=barrier();
    const [{pid:wp}]=await mockWriter`SELECT pg_backend_pid() AS pid`;
    const [{pid:cp}]=await confirmer`SELECT pg_backend_pid() AS pid`;
    const confirming=confirmer.begin((tx: any)=>associate(f,instrument(tx,async q=>{
      if(q.startsWith('SELECT id FROM documentos.documentos_operativos_principales')&&q.includes('FOR UPDATE'))await gate.hold();
    }))).then((v: any)=>({value:v}),(e: any)=>({error:e})); let editing: Promise<any>|undefined;
    try{await gate.reached;editing=edit(f,1).then(v=>({value:v}),e=>({error:e}));
      await blocked(wp,cp);gate.release();expect(await confirming).toHaveProperty('value');
      expect((await editing).error.code).toBe('CORRECCION_COMERCIAL_FACTURAS_INCOMPATIBLES');
      expect(await state(f)).toMatchObject({v1:providers[0].ruc,v2:providers[0].ruc});
    }finally{gate.release();await confirming;if(editing)await editing;}
  },20000);
});
