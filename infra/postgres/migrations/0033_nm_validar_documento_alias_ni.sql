-- Focal correction of SQLSTATE 42702, preserving all NI relationship predicates.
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
  AND checksum='e58e3553ee24e9f52b149099f790b05168d9d64a19636ac04a2976cf86e9ff95') THEN
  RAISE EXCEPTION 'NM_ANTECEDENTES_NO_CORRESPONDEN'; END IF;
 SELECT * INTO STRICT before_row FROM pg_catalog.pg_proc
 WHERE oid='bbti_nm.nm_validar_documento(integer)'::regprocedure;
 IF encode(sha256(convert_to(btrim(before_row.prosrc,E' \t\n\r'),'UTF8')),'hex')<>
   'a86459cb0f4e36c4d807d650b6c1049226cf21e3e341071d0497246fa80e92f9' THEN
  RAISE EXCEPTION 'NM_FUNCION_ANTERIOR_NO_CORRESPONDE'; END IF;
 EXECUTE $definition$
CREATE OR REPLACE FUNCTION bbti_nm.nm_validar_documento(p_id integer)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
CALLED ON NULL INPUT PARALLEL UNSAFE COST 100
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $body$
DECLARE d documentos.documentos%ROWTYPE; r record;
BEGIN
  SELECT * INTO d FROM documentos.documentos WHERE id=p_id;
  IF NOT FOUND THEN RETURN; END IF;

  IF EXISTS (
    SELECT 1
    FROM documentos.grupo_factura_documentos m
    WHERE m.documento_id=p_id AND m.estado='activo'
    GROUP BY m.documento_id HAVING count(*)>1
  ) THEN
    PERFORM bbti_nm.nm_exigir(
      d.tipo_documental='GUIA_REMISION' AND d.estado='confirmado'
      AND NOT EXISTS (
        SELECT 1
        FROM documentos.grupo_factura_documentos m
        JOIN documentos.grupos_factura g ON g.id=m.grupo_factura_id
        JOIN documentos.documentos_operativos_principales p
          ON p.id=g.documento_operativo_principal_id
        WHERE m.documento_id=p_id AND m.estado='activo'
          AND (
            m.tipo_relacion<>'adjunto_guia'
            OR g.origen_obligacion<>'FACTURA' OR g.estado='anulado'
            OR p.tipo_principal NOT IN ('OC','OS')
            OR NOT bbti_nm.nm_documento_en_principal(p_id,p.id)
          )
      )
      AND (
        SELECT count(DISTINCT g.documento_operativo_principal_id)
        FROM documentos.grupo_factura_documentos m
        JOIN documentos.grupos_factura g ON g.id=m.grupo_factura_id
        WHERE m.documento_id=p_id AND m.estado='activo'
      )=1,
      'NM_DOCUMENTO_NO_COMPARTIBLE_O_CONTEXTO_INCOMPATIBLE'
    );
  END IF;

  IF d.tipo_documental<>'GUIA_REMISION' THEN
    PERFORM bbti_nm.nm_exigir(
      (
        SELECT count(DISTINCT x.grupo_id)
        FROM (
          SELECT m.grupo_factura_id grupo_id
          FROM documentos.grupo_factura_documentos m
          WHERE m.documento_id=p_id AND m.estado='activo'
          UNION
          SELECT g.id
          FROM documentos.grupos_factura g
          WHERE g.factura_documento_id=p_id AND g.estado<>'anulado'
        ) x
      )<=1,
      'NM_DOCUMENTO_NO_COMPARTIBLE_ENTRE_GRUPOS'
    );
  END IF;

  PERFORM bbti_nm.nm_exigir(
    NOT EXISTS (
      SELECT 1
      FROM documentos.grupo_factura_documentos m
      JOIN documentos.grupos_factura g ON g.id=m.grupo_factura_id
      WHERE m.documento_id=p_id AND m.estado='activo'
        AND g.nm_apertura_clave IS NOT NULL AND g.estado<>'anulado'
        AND NOT bbti_nm.nm_documento_en_principal(
          p_id,g.documento_operativo_principal_id
        )
    ),
    'NM_MIEMBRO_FUERA_DE_CONTEXTO'
  );

  FOR r IN
    SELECT *
    FROM documentos.documento_relaciones
    WHERE tipo_relacion='guia_ni_oc_os' AND nm_activa
      AND (documento_origen_id=p_id OR documento_destino_id=p_id)
  LOOP
    PERFORM bbti_nm.nm_exigir(
      EXISTS (
        SELECT 1
        FROM documentos.documentos g,documentos.documentos n
        WHERE g.id=r.documento_origen_id
          AND n.id=r.documento_destino_id
          AND g.tipo_documental='GUIA_REMISION'
          AND n.tipo_documental='NOTA_INGRESO'
          AND bbti_nm.nm_documento_en_principal(g.id,r.nm_principal_id)
          AND bbti_nm.nm_documento_en_principal(n.id,r.nm_principal_id)
          AND (NOT n.nm_contrato OR n.nm_guia_id=g.id)
      )
      AND NOT EXISTS (
        SELECT 1
        FROM documentos.grupo_factura_documentos m
        JOIN documentos.grupos_factura gf ON gf.id=m.grupo_factura_id
        WHERE m.documento_id IN (
          r.documento_origen_id,r.documento_destino_id
        )
          AND m.estado='activo'
          AND gf.documento_operativo_principal_id<>r.nm_principal_id
      ),
      'NM_RELACION_GUIA_NI_INCOMPATIBLE'
    );
  END LOOP;

  IF d.nm_contrato AND d.tipo_documental IN ('GUIA_REMISION','NOTA_INGRESO')
     AND d.estado='confirmado' THEN
    PERFORM bbti_nm.nm_exigir(
      EXISTS (
        SELECT 1 FROM documentos.grupos_factura g
        WHERE g.id=d.nm_grupo_origen
          AND bbti_nm.nm_documento_en_principal(
            d.id,g.documento_operativo_principal_id
          )
      ),
      'NM_RECEPCION_ORIGEN_INCOMPATIBLE'
    );
  END IF;

  IF d.nm_contrato AND d.tipo_documental='NOTA_INGRESO' THEN
    PERFORM bbti_nm.nm_exigir(
      EXISTS (
        SELECT 1 FROM documentos.documentos g
        WHERE g.id=d.nm_guia_id
          AND g.tipo_documental='GUIA_REMISION'
          AND g.estado='confirmado'
          AND g.cliente_abreviatura=d.cliente_abreviatura
      ),
      'NM_NI_GUIA_INVALIDA'
    );

    IF d.estado='confirmado' THEN
      PERFORM bbti_nm.nm_exigir(
        EXISTS (
          SELECT 1 FROM documentos.documento_relaciones relacion_ni
          WHERE relacion_ni.tipo_relacion='guia_ni_oc_os' AND relacion_ni.nm_activa
            AND relacion_ni.documento_origen_id=d.nm_guia_id
            AND relacion_ni.documento_destino_id=d.id
        ),
        'NM_NI_CONFIRMADA_SIN_RELACION_EXPLICITA'
      );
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
