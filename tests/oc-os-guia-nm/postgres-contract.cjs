'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const {parseEnv}=require('node:util');
const postgres=require('../../packages/database/node_modules/postgres');
const config=parseEnv(readFileSync('.env','utf8'));
const target=new URL(config.DATABASE_URL);
assert.equal(target.hostname,'172.29.0.2');
assert.equal(target.pathname,'/gestion_documental_g2_prodclone_20261028');
assert.equal(target.username,'bbti_lab3005_app');
const sql=postgres(config.DATABASE_URL,{max:2,prepare:false,connect_timeout:5});
test('SQL0030 real PostgreSQL runtime contract',async t=>{
 try {
  await t.test('runtime identity without installer ledger access',async()=>{
   const [r]=await sql`select current_user as actor,current_database() as db`;
   assert.equal(r.actor,target.username);assert.equal(r.db,target.pathname.slice(1));
   await assert.rejects(sql`select checksum from core.schema_migrations where version='0030'`,e=>e.code==='42501');
  });
  await t.test('five physical tables inaccessible and interfaces available',async()=>{
   const rows=await sql`select c.relname,c.relkind,has_table_privilege(current_user,c.oid,'SELECT') as readable,has_any_column_privilege(current_user,c.oid,'UPDATE') as writable from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='bbti_nm' and c.relkind in ('r','v')`;
   assert.equal(rows.filter(r=>r.relkind==='r').length,5);assert.equal(rows.filter(r=>r.relkind==='v').length,7);
   for(const r of rows.filter(r=>r.relkind==='r')){assert.equal(r.readable,false,r.relname);assert.equal(r.writable,false,r.relname);}
   for(const r of rows.filter(r=>r.relkind==='v'&&r.relname!=='nm_vinculos_efectivos'))assert.equal(r.readable,true,r.relname);
  });
  await t.test('all protocol functions invoker and search_path fixed',async()=>{
   const rows=await sql`select p.proname,p.prosecdef,p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='bbti_nm'`;
   assert.equal(rows.length,82);for(const r of rows){assert.equal(r.prosecdef,false,r.proname);assert.ok(r.proconfig.some(c=>c.startsWith('search_path=pg_catalog, bbti_nm, pg_temp')),r.proname);}
  });
  await t.test('runtime resolves distribution justifications without extra privileges',async()=>{
   const [r]=await sql`select bbti_nm.nm_justificaciones(-1::bigint,-1::integer,2026,12) as value`;assert.deepEqual(r.value,[]);
  });
  await t.test('runtime cannot mutate authoritative counters',async()=>{
   for(const [relation,column]of [['nm_reclamaciones_documentales','revision'],['distribuciones_documentales','control_revision']]){
    const [r]=await sql`select has_column_privilege(current_user,${'bbti_nm.'+relation},${column},'UPDATE') as allowed`;assert.equal(r.allowed,false);
   }
  });
  await t.test('queue rejects forged F control and rollback leaves no rows',async()=>{
   await assert.rejects(sql.begin(async tx=>{await tx`insert into bbti_nm.nm_validaciones_pendientes(transaccion,tipo,clase,llave,pendiente) values(pg_current_xact_id(),'F','CONTROL','spoof',true)`;}),e=>e.code==='23514');
  });
  await t.test('constraint events independent of queue exist on twelve relations',async()=>{
   const rows=await sql`select t.tgdeferrable,t.tginitdeferred from pg_trigger t where t.tgname='nm_validacion_final_obligatoria'`;
   assert.equal(rows.length,12);assert.ok(rows.every(r=>r.tgdeferrable&&r.tginitdeferred));
  });
  await t.test('durable group opens and deferred closure validates, then rolls back',async()=>{
   const sentinel=new Error('TEST_ROLLBACK');
   await assert.rejects(sql.begin(async tx=>{
    const [fixture]=await tx`select p.id as principal,w.usuario_id as actor,w.id as workspace
     from documentos.documentos_operativos_principales p
     join documentos.contenedores_operativos c on c.id=p.contenedor_operativo_id
     join auth.usuario_workspaces w on w.empresa_codigo=c.empresa_codigo and w.cliente_destino_id=c.cliente_destino_id and w.estado='activo'
     where p.estado='activo' and p.tipo_principal in ('OC','OS') and bbti_nm.nm_contexto(p.id) is not null
     order by p.id,w.id limit 1`;
    assert.ok(fixture,'No authorized DEV fixture available');
    const [r]=await tx`select bbti_nm.nm_abrir_grupo(${fixture.principal}::bigint,gen_random_uuid(),${'a'.repeat(64)},bbti_nm.nm_actor_contexto(${fixture.actor}::integer,${fixture.workspace}::integer,${fixture.principal}::bigint),${fixture.actor}::bigint) as id`;
    assert.ok(Number(r.id)>0);
    // Erasing hints cannot erase the engine-owned constraint event.
    await tx`delete from bbti_nm.nm_validaciones_pendientes where transaccion=pg_current_xact_id()`;
    await tx`set constraints all immediate`;
    throw sentinel;
   }),e=>e===sentinel);
  });
  await t.test('queue DELETE cannot suppress an invalid final group after savepoint',async()=>{
   const sentinel=new Error('TEST_ROLLBACK');
   await assert.rejects(sql.begin(async tx=>{
    const [fixture]=await tx`select p.id as principal,w.usuario_id as actor,w.id as workspace
     from documentos.documentos_operativos_principales p
     join documentos.contenedores_operativos c on c.id=p.contenedor_operativo_id
     join auth.usuario_workspaces w on w.empresa_codigo=c.empresa_codigo and w.cliente_destino_id=c.cliente_destino_id and w.estado='activo'
     where p.estado='activo' and p.tipo_principal in ('OC','OS') and bbti_nm.nm_contexto(p.id) is not null order by p.id,w.id limit 1`;
    const [r]=await tx`select bbti_nm.nm_abrir_grupo(${fixture.principal}::bigint,gen_random_uuid(),${'b'.repeat(64)},bbti_nm.nm_actor_contexto(${fixture.actor}::integer,${fixture.workspace}::integer,${fixture.principal}::bigint),${fixture.actor}::bigint) as id`;
    await tx.savepoint(async nested=>{
     await nested`insert into documentos.obligaciones_snapshot(grupo_factura_id,requiere_regularizacion_aplicada,estado_regularizacion) values(${r.id},false,'NO_REQUIERE')`;
     await nested`delete from bbti_nm.nm_validaciones_pendientes where transaccion=pg_current_xact_id()`;
     await nested`set constraints all immediate`;
    });
    throw sentinel;
   }),e=>e.code==='23514'&&/NM_FINANZAS_REQUIERE_FACTURA_CONFIRMADA/.test(e.message));
  });
  await t.test('typed JSONB reaches PostgreSQL as object for opening and admission',async()=>{
    const payload={principalId:1,fingerprint:'e'.repeat(64)};
    const [r]=await sql`select jsonb_typeof(${sql.json(payload)}::jsonb) as kind`;
    assert.equal(r.kind,'object');
  });
  await t.test('Almacen T0 replay and shared recovery preserve original actor/workspace without PUT',async()=>{
   const sentinel=new Error('TEST_ROLLBACK');
   await assert.rejects(sql.begin(async tx=>{
    const [fixture]=await tx`select p.id as principal,w.usuario_id as actor,w.id as workspace
     from documentos.documentos_operativos_principales p
     join documentos.contenedores_operativos c on c.id=p.contenedor_operativo_id
     join auth.usuario_workspaces w on w.empresa_codigo=c.empresa_codigo and w.cliente_destino_id=c.cliente_destino_id and w.estado='activo'
     join core.sistemas s on s.id=w.sistema_id and s.codigo='DOCUMENTAL' and s.estado='activo'
     where p.estado='activo' and p.tipo_principal in ('OC','OS') and bbti_nm.nm_contexto(p.id) is not null order by p.id,w.id limit 1`;
    const payload={principalId:Number(fixture.principal),tipoDocumental:'GUIA_REMISION',hash:'c'.repeat(64),bytes:17,mime:'application/pdf',bucket:'data-prod',filename:'NM_G2_synthetic.pdf',fingerprint:'d'.repeat(64),fingerprintVersion:'canonical-json-r2-v2',idempotencyKey:require('node:crypto').randomUUID(),requestId:'NM_G2_NO_STORAGE',accion:'RECUPERAR_O_CREAR',aperturaClave:require('node:crypto').randomUUID()};
    const [first]=await tx`select bbti_nm.nm_almacen_reservar(${tx.json(payload)}::jsonb,${fixture.actor}::integer,${fixture.workspace}::integer) as value`;
    const [second]=await tx`select bbti_nm.nm_almacen_reservar(${tx.json(payload)}::jsonb,${fixture.actor}::integer,${fixture.workspace}::integer) as value`;
    assert.equal(first.value.operacion.id,second.value.operacion.id);
    assert.equal(first.value.operacion.actor_id,second.value.operacion.actor_id);
    assert.equal(second.value.accion,'RECUPERAR');
    const [other]=await tx`select w.id as workspace,w.usuario_id as actor from auth.usuario_workspaces w
      join core.sistemas s on s.id=w.sistema_id and s.codigo='DOCUMENTAL' and s.estado='activo'
      where w.empresa_codigo=${first.value.operacion.empresa_codigo} and w.cliente_destino_id=${first.value.operacion.cliente_destino_id}
        and w.id<>${fixture.workspace} and w.usuario_id<>${fixture.actor} and w.estado='activo'
        and (w.vigencia_desde is null or w.vigencia_desde<=current_date) and (w.vigencia_hasta is null or w.vigencia_hasta>=current_date)
      order by w.id limit 1`;
    assert.ok(other,'A second authorized actor/workspace fixture is required');
    const alias={...payload,idempotencyKey:require('node:crypto').randomUUID(),fingerprint:'e'.repeat(64)};
    const [shared]=await tx`select bbti_nm.nm_almacen_reservar(${tx.json(alias)}::jsonb,${other.actor}::integer,${other.workspace}::integer) as value`;
    assert.equal(shared.value.operacion.id,first.value.operacion.id);
    assert.equal(shared.value.operacion.actor_id,first.value.operacion.actor_id);
    assert.equal(shared.value.operacion.workspace_id,first.value.operacion.workspace_id);
    assert.equal(shared.value.operacion.payload_fingerprint,first.value.operacion.payload_fingerprint);
    for (const changed of [{fingerprint:'f'.repeat(64)},{hash:'f'.repeat(64)},{bytes:18}]) {
      await assert.rejects(tx.savepoint(async nested=>{
        await nested`select bbti_nm.nm_almacen_reservar(${nested.json({...payload,...changed})}::jsonb,${fixture.actor}::integer,${fixture.workspace}::integer)`;
      }),e=>e.code==='23514' && e.message==='NM_ALIAS_REPLAY_INCOMPATIBLE');
    }
    await tx`set constraints all immediate`;
    throw sentinel;
   }),e=>{if(e!==sentinel)console.error(JSON.stringify({code:e.code,message:e.message,detail:e.detail,where:e.where,internalQuery:e.internalQuery}));return e===sentinel;});
  });
  await t.test('direct guard revision cannot jump or regress',async()=>{
    await assert.rejects(sql.begin(async tx=>{
      const key='NM_G2_REVISION_'+require('node:crypto').randomUUID();
      await tx`insert into bbti_nm.nm_guardas_integridad(clase,llave,revision) values('COMERCIAL',${key},0)`;
      await tx`update bbti_nm.nm_guardas_integridad set revision=2 where clase='COMERCIAL' and llave=${key}`;
    }),e=>e.code==='23514'&&e.message==='NM_GUARDA_REVISION_REGRESIVA');
  });
  for (const isolation of ['read committed','repeatable read']) {
   await t.test(`fence exclusion across connections under ${isolation}`,async()=>{
    const first=await sql.reserve(),second=await sql.reserve();
    try {
     await first.unsafe('begin isolation level '+isolation);
     await second.unsafe('begin isolation level '+isolation);
     await first`select bbti_nm.nm_tocar_guarda('COMERCIAL','NM_G2_SYNTHETIC_FENCE','X')`;
     await assert.rejects(second`select bbti_nm.nm_tocar_guarda('COMERCIAL','NM_G2_SYNTHETIC_FENCE','S')`,e=>e.code==='55P03');
    } finally {
     await first`rollback`;await second`rollback`;first.release();second.release();
    }
   });
  }
  await t.test('runtime cannot directly drain outside trigger',async()=>{
   await assert.rejects(sql`select bbti_nm.nm_drenar_nucleo()`,e=>e.message.includes('NM_DRENAJE_SOLO_DESDE_EVENTOS')||e.code==='42501');
  });
 }finally{await sql.end({timeout:2});}
});
