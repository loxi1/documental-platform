const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const root=require('node:path').resolve(__dirname,'../../infra/postgres/migrations');
const name='0036_nm_admision_contextual_identidad_permanente.sql',sql=fs.readFileSync(root+'/'+name,'utf8');
test('forward candidate replaces only five guarded INVOKER functions',()=>{
 assert.equal((sql.match(/CREATE OR REPLACE FUNCTION/g)||[]).length,5);
 for(const n of ['nm_comprobar_antecedente','nm_almacen_reservar','nm_r4_vincular_carga','nm_validar_facada_reclamacion'])assert.ok(sql.includes(n));
 assert.equal((sql.match(/to_jsonb\(before_row\)-'prosrc'/g)||[]).length,5);
 assert.ok(!/SECURITY DEFINER|DROP INDEX|DISABLE TRIGGER|GRANT /i.test(sql));
});
test('permanent OCOS identity and contextual NI admission precede alias return',()=>{
 assert.ok(sql.includes("d.tipo_documental IN ('OC','OS') OR COALESCE(d.estado"));
 const reserve=sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION bbti_nm.nm_almacen_reservar'));
 assert.ok(reserve.indexOf('NM_GUIA_NO_PERTENECE_AL_GRUPO_SOLICITADO')<reserve.indexOf("'NM_ALIAS_REPLAY_INCOMPATIBLE'"));
 assert.ok(reserve.includes('NM_OTRA_RECEPCION_SOLO_GUIA'));
});
test('both claim entry points reject contradictory context independently from expediente equality',()=>{
 assert.equal((sql.match(/o\.metadata#>>'\{comprasFactura,documentoBaseId\}' IS NULL OR/g)||[]).length,2);
 assert.equal((sql.match(/o\.expediente_id IS NULL OR/g)||[]).length,2);
});
test('candidate hash matches additive manifest',()=>{
 assert.ok(fs.readFileSync(root+'/manifest.sha256','utf8').includes(crypto.createHash('sha256').update(sql).digest('hex')+'  '+name));
});
