const{test}=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),{createHash}=require('node:crypto');
const dir='infra/postgres/migrations/',candidate=readFileSync(dir+'0035_nm_crear_reclamacion_alias_antecedente.sql','utf8'),original=readFileSync(dir+'0030_oc_os_guia_nm.sql','utf8');
const section=original.slice(original.indexOf('CREATE FUNCTION bbti_nm.nm_r4_crear_reclamacion('));
const before=section.slice(section.indexOf('AS $$')+5,section.indexOf('$$;',section.indexOf('AS $$')+5)).trim();
const after=candidate.split('AS $body$\n')[1].split('\n$body$;')[0].trim();
test('only the antecedent SQL alias changes, leaving document record and every predicate intact',()=>{
 const start=before.indexOf('        FROM documentos.documentos d\n'),end=before.indexOf("      'NM_ANTECEDENTE_COMERCIAL_REQUIERE_RESOLUCION'",start);
 const corrected=before.slice(start,end).replace('documentos.documentos d\n','documentos.documentos antecedente\n').replace(/d\./g,'antecedente.');
 assert.equal(after,before.slice(0,start)+corrected+before.slice(end));assert.ok(after.includes('SELECT * INTO d FROM documentos.documentos'));assert.ok(after.includes("d.tipo_documental='FACTURA'"));
});
test('guards exact predecessor, installer/target, registered history and catalog attributes',()=>{
 for(const guard of ['53e4cc2ecc12c574985b862beec1f91586811b72e8036933985249a5aec5410c',"version='0034'",'NM_TLS_PROD_REQUERIDO','NM_INSTALADOR_NO_AUTORIZADO',"to_jsonb(after_row)-'prosrc'",'NM_ATRIBUTOS_PROPIETARIO_ACL_NO_PRESERVADOS','bbti.nm.expected_database','bbti.nm.expected_server_addr'])assert.ok(candidate.includes(guard),guard);
 assert.equal(createHash('sha256').update(candidate).digest('hex'),'f58569e9e78a9df83e0aa97426b1dc4b2b20d8d242354164f40fa6707badfd77');
 assert.ok(readFileSync(dir+'manifest.sha256','utf8').includes('f58569e9e78a9df83e0aa97426b1dc4b2b20d8d242354164f40fa6707badfd77  0035_nm_crear_reclamacion_alias_antecedente.sql\n'));
});
