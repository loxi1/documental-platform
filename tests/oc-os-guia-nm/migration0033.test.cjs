'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),{createHash}=require('node:crypto');
const path='infra/postgres/migrations/',sha=x=>createHash('sha256').update(x).digest('hex');
const original=readFileSync(path+'0030_oc_os_guia_nm.sql','utf8'),migration=readFileSync(path+'0033_nm_validar_documento_alias_ni.sql','utf8');
const tail=original.slice(original.indexOf('CREATE FUNCTION bbti_nm.nm_validar_documento(p_id integer)'));
const before=tail.slice(tail.indexOf('AS $$')+5,tail.indexOf('$$;',tail.indexOf('AS $$')+5)).trim();
const after=migration.split('AS $body$\n')[1].split('\n$body$;')[0].trim();
test('only the ambiguous SQL alias changes in the frozen body',()=>{
 const old="SELECT 1 FROM documentos.documento_relaciones r\n          WHERE r.tipo_relacion='guia_ni_oc_os' AND r.nm_activa\n            AND r.documento_origen_id=d.nm_guia_id\n            AND r.documento_destino_id=d.id";
 const replacement=old.replace('documento_relaciones r','documento_relaciones relacion_ni').replace(/ r\./g,' relacion_ni.');
 assert.equal(after,before.replace(old,replacement));assert.equal(sha(before),'a86459cb0f4e36c4d807d650b6c1049226cf21e3e341071d0497246fa80e92f9');
 assert.ok(after.includes('r record'));assert.ok(!after.includes('FROM documentos.documento_relaciones r\n'));
});
test('catalog guard preserves signature, attributes, owner, ACL and OID',()=>{
 for(const text of ['CREATE OR REPLACE FUNCTION bbti_nm.nm_validar_documento(p_id integer)','SECURITY INVOKER','CALLED ON NULL INPUT PARALLEL UNSAFE COST 100','SET search_path=pg_catalog,bbti_nm,pg_temp',"to_jsonb(after_row)-'prosrc'","to_jsonb(before_row)-'prosrc'",'WHERE oid=before_row.oid'])assert.ok(migration.includes(text),text);
 assert.ok(!/ALTER\s+FUNCTION|GRANT\s|REVOKE\s|variable_conflict|DISABLE\s+TRIGGER/.test(migration));
});
test('registered migrations remain frozen and manifest names the candidate exact bytes',()=>{
 const expected={'0030_oc_os_guia_nm.sql':'f2a9b4973077616b3db45c1910c3a92909700b6dda91c1bd39c2da3793b0f903','0031_nm_justificaciones_invoker.sql':'0ade996a655928658abde439f6a44f35c6781d2233216db4980b8b883fb831e5','0032_nm_admision_jsonb.sql':'e58e3553ee24e9f52b149099f790b05168d9d64a19636ac04a2976cf86e9ff95'};
 const manifest=readFileSync(path+'manifest.sha256','utf8');for(const [name,hash]of Object.entries(expected)){assert.equal(sha(readFileSync(path+name)),hash);assert.ok(manifest.includes(hash+'  '+name+'\n'));}
 assert.ok(manifest.includes(sha(Buffer.from(migration))+'  0033_nm_validar_documento_alias_ni.sql\n'));
});
