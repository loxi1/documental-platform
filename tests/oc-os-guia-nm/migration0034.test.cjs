const {test}=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),{createHash}=require('node:crypto');
const dir='infra/postgres/migrations/',sql=readFileSync(dir+'0034_nm_validar_reclamacion_alias_candidato.sql','utf8'),old=readFileSync(dir+'0030_oc_os_guia_nm.sql','utf8');
const tail=old.slice(old.indexOf('CREATE FUNCTION bbti_nm.nm_validar_reclamacion_final(p_id uuid)'));
const before=tail.slice(tail.indexOf('AS $$')+5,tail.indexOf('$$;',tail.indexOf('AS $$')+5)).trim();const after=sql.split('AS $body$\n')[1].split('\n$body$;')[0].trim();
test('only SQL candidate alias changes; consumed documentary record stays unchanged',()=>{
 const a=before.indexOf('EXISTS(SELECT 1 FROM documentos.documentos d'),b=before.indexOf("'NM_EXCLUSION_ANTECEDENTE_PROPIO_NO_ACREDITADA'",a);
 const corrected=before.slice(a,b).replace('FROM documentos.documentos d','FROM documentos.documentos candidato').replace(/d\./g,'candidato.');
 assert.equal(after,before.slice(0,a)+corrected+before.slice(b));assert.ok(after.includes('SELECT * INTO d FROM documentos.documentos'));assert.ok(after.includes("d.nm_reclamacion_id=q.id"));
});
test('catalog protection and manifest freeze 0033 and exact new checksum',()=>{
 for(const x of ['SECURITY INVOKER',"to_jsonb(after_row)-'prosrc'",'WHERE oid=before_row.oid'])assert.ok(sql.includes(x));
 const hash=x=>createHash('sha256').update(x).digest('hex');assert.equal(hash(readFileSync(dir+'0033_nm_validar_documento_alias_ni.sql')),'1cdefd2610e7ef3e81af824b14664838f2caf846a27091558e0d54f0bb387be8');
 assert.ok(readFileSync(dir+'manifest.sha256','utf8').includes(hash(Buffer.from(sql))+'  0034_nm_validar_reclamacion_alias_candidato.sql\n'));
});
