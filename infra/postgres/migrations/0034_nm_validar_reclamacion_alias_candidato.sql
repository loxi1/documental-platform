-- Focal correction of SQLSTATE 42702 in final claim validation; all candidate proofs preserved.
-- Apply exclusively with the institutional runner after explicit PO authorization.
-- CREATE OR REPLACE preserves owner/ACL/OID; catalog equality below verifies that.
DO $migration$
DECLARE before_row pg_catalog.pg_proc%ROWTYPE; after_row pg_catalog.pg_proc%ROWTYPE;
BEGIN
 IF current_user<>session_user OR current_user NOT IN ('platform_app','postgres') THEN
  RAISE EXCEPTION 'NM_INSTALADOR_NO_AUTORIZADO'; END IF;
 IF current_database() IS DISTINCT FROM current_setting('bbti.nm.expected_database',true)
 OR inet_server_addr() IS DISTINCT FROM current_setting('bbti.nm.expected_server_addr',true)::inet
 OR inet_server_port()<>5432 THEN RAISE EXCEPTION 'NM_DESTINO_NO_ACREDITADO'; END IF;
 IF current_user='postgres' AND NOT EXISTS(SELECT FROM pg_stat_ssl WHERE pid=pg_backend_pid() AND ssl) THEN
  RAISE EXCEPTION 'NM_TLS_PROD_REQUERIDO'; END IF;
 IF NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0030'
  AND checksum='f2a9b4973077616b3db45c1910c3a92909700b6dda91c1bd39c2da3793b0f903')
 OR NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0031'
  AND checksum='0ade996a655928658abde439f6a44f35c6781d2233216db4980b8b883fb831e5')
 OR NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0032'
  AND checksum='e58e3553ee24e9f52b149099f790b05168d9d64a19636ac04a2976cf86e9ff95')
 OR NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0033' AND checksum='1cdefd2610e7ef3e81af824b14664838f2caf846a27091558e0d54f0bb387be8') THEN
  RAISE EXCEPTION 'NM_ANTECEDENTES_NO_CORRESPONDEN'; END IF;
 SELECT * INTO STRICT before_row FROM pg_catalog.pg_proc
 WHERE oid='bbti_nm.nm_validar_reclamacion_final(uuid)'::regprocedure;
 IF encode(sha256(convert_to(btrim(before_row.prosrc,E' \t\n\r'),'UTF8')),'hex')<>
   '0c38c2b2d56cea173520b5491a6a95529ccb2657c052072e212e76626192e732' THEN
  RAISE EXCEPTION 'NM_FUNCION_ANTERIOR_NO_CORRESPONDE'; END IF;
 EXECUTE $definition$
CREATE OR REPLACE FUNCTION bbti_nm.nm_validar_reclamacion_final(p_id uuid)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
CALLED ON NULL INPUT PARALLEL UNSAFE COST 100
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $body$
DECLARE q bbti_nm.nm_reclamaciones_documentales%ROWTYPE; d documentos.documentos%ROWTYPE; c jsonb;
BEGIN
 SELECT * INTO q FROM bbti_nm.nm_reclamaciones_documentales WHERE id=p_id;
 IF NOT FOUND OR q.estado='CANCELADA' THEN RETURN; END IF;
 c:=bbti_nm.nm_contexto(q.principal_id);
 PERFORM bbti_nm.nm_exigir(c IS NOT NULL AND q.contexto @> c,'NM_RECLAMACION_CONTEXTO_FINAL_INVALIDO');
 IF q.identidad IS NOT NULL THEN
  PERFORM bbti_nm.nm_exigir(q.identidad=CASE WHEN q.tipo='NOTA_INGRESO'
    THEN bbti_nm.nm_clave_comercial(c->>'empresa',q.tipo,NULL,NULL,split_part(q.identidad,'|',3))
    ELSE bbti_nm.nm_clave_comercial(c->>'empresa',q.tipo,split_part(q.identidad,'|',3),
      split_part(q.identidad,'|',4),split_part(q.identidad,'|',5)) END
    AND cardinality(string_to_array(q.identidad,'|'))=CASE WHEN q.tipo='NOTA_INGRESO' THEN 3 ELSE 5 END,
    'NM_RECLAMACION_IDENTIDAD_NO_CANONICA');
  IF q.cancelacion_intento IS NULL THEN
   IF q.documento_id IS NOT NULL THEN
    PERFORM bbti_nm.nm_exigir(EXISTS(SELECT 1 FROM documentos.documentos candidato
      WHERE candidato.id=q.documento_id AND candidato.cliente_abreviatura=c->>'empresa'
        AND candidato.tipo_documental=q.tipo
        AND ((q.carga_operacion_id IS NULL AND bbti_nm.nm_documento_en_principal(candidato.id,q.principal_id))
         OR EXISTS(SELECT 1 FROM documentos.documentos_archivos f
           JOIN documentos.carga_operaciones o ON o.id=f.carga_operacion_id
           WHERE o.id=q.carga_operacion_id AND o.archivo_id=f.id AND o.documento_id=candidato.id
             AND f.documento_id=candidato.id AND f.empresa_codigo=c->>'empresa'
             AND f.cliente_destino_id=(c->>'clienteId')::integer
             AND f.expediente_id=(c->>'expedienteId')::bigint AND f.hash_sha256=o.hash_sha256
             AND bbti_nm.nm_tamano_archivo_acreditado(f.id,candidato.id,f.hash_sha256)=o.tamano_bytes))),
      'NM_EXCLUSION_ANTECEDENTE_PROPIO_NO_ACREDITADA');
   END IF;
   PERFORM bbti_nm.nm_comprobar_antecedente(q.identidad,q.documento_id,q.id);
  END IF;
 END IF;
 IF q.tipo='FACTURA' THEN
  PERFORM bbti_nm.nm_validar_grupo(q.grupo_factura_id);
  IF q.estado='ACTIVA' THEN
   PERFORM bbti_nm.nm_exigir(EXISTS(SELECT 1 FROM documentos.grupos_factura g
    WHERE g.id=q.grupo_factura_id AND g.documento_operativo_principal_id=q.principal_id
      AND g.factura_documento_id IS NULL AND g.nm_fase IN ('RESERVADA','SIN_FACTURA')),
    'NM_RECLAMACION_ACTIVA_CON_FUNDADORA');
  END IF;
 END IF;
 IF q.estado='CONSUMIDA' THEN
  SELECT * INTO d FROM documentos.documentos WHERE id=q.documento_id;
  PERFORM bbti_nm.nm_exigir(FOUND AND d.estado='confirmado'
    AND d.tipo_documental=q.tipo AND bbti_nm.nm_clave_fila(to_jsonb(d))=q.identidad
    AND bbti_nm.nm_documento_en_principal(d.id,q.principal_id),
    'NM_RECLAMACION_CONSUMIDA_SIN_DOCUMENTO_EXACTO');
  IF q.tipo='NOTA_INGRESO' THEN
   PERFORM bbti_nm.nm_exigir(q.carga_operacion_id IS NOT NULL AND d.nm_reclamacion_id=q.id,
     'NM_NI_CONSUMIDA_SIN_ADMISION_ORIGINAL');
   PERFORM bbti_nm.nm_exigir(EXISTS(SELECT 1 FROM documentos.documento_relaciones x
     WHERE x.tipo_relacion='guia_ni_oc_os' AND x.nm_activa
       AND x.nm_principal_id=q.principal_id AND x.documento_origen_id=q.guia_documento_id
       AND x.documento_destino_id=q.documento_id),'NM_NI_CONSUMIDA_SIN_GUIA_EXACTA');
  END IF;
 END IF;
END
$body$;
$definition$;
 SELECT * INTO STRICT after_row FROM pg_catalog.pg_proc WHERE oid=before_row.oid;
 IF (to_jsonb(after_row)-'prosrc') IS DISTINCT FROM (to_jsonb(before_row)-'prosrc') THEN
  RAISE EXCEPTION 'NM_ATRIBUTOS_PROPIETARIO_ACL_NO_PRESERVADOS'; END IF;
END
$migration$;
