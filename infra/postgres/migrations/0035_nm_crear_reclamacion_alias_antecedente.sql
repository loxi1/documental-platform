-- Focal correction of SQLSTATE 42702 when creating a Factura claim; antecedent predicates preserved.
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
 OR NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0033' AND checksum='1cdefd2610e7ef3e81af824b14664838f2caf846a27091558e0d54f0bb387be8')
 OR NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0034' AND checksum='5ce387d5363bc315277b30b431215fa39fba0c0764050e2fa2b8e5d2b77845d7') THEN
  RAISE EXCEPTION 'NM_ANTECEDENTES_NO_CORRESPONDEN'; END IF;
 SELECT * INTO STRICT before_row FROM pg_catalog.pg_proc
 WHERE oid='bbti_nm.nm_r4_crear_reclamacion(uuid,text,bigint,integer,bigint,jsonb,text,text,integer,bigint,integer,text)'::regprocedure;
 IF encode(sha256(convert_to(btrim(before_row.prosrc,E' \t\n\r'),'UTF8')),'hex')<>
   '53e4cc2ecc12c574985b862beec1f91586811b72e8036933985249a5aec5410c' THEN
  RAISE EXCEPTION 'NM_FUNCION_ANTERIOR_NO_CORRESPONDE'; END IF;
 EXECUTE $definition$
CREATE OR REPLACE FUNCTION bbti_nm.nm_r4_crear_reclamacion(p_id uuid, p_tipo text, p_grupo bigint, p_guia integer, p_principal bigint, p_contexto jsonb, p_fingerprint text, p_identidad text, p_documento integer, p_actor bigint, p_workspace integer, p_request_id text)
RETURNS bbti_nm.nm_reclamaciones_documentales LANGUAGE plpgsql VOLATILE SECURITY INVOKER
CALLED ON NULL INPUT PARALLEL UNSAFE COST 100
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $body$
DECLARE
  r bbti_nm.nm_reclamaciones_documentales%ROWTYPE;
  d documentos.documentos%ROWTYPE;
  c jsonb;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
  IF p_identidad IS NOT NULL THEN PERFORM bbti_nm.nm_comercial_tocar(p_identidad); END IF;
  c:=bbti_nm.nm_actor_contexto(p_actor::integer,p_workspace,p_principal);
  PERFORM bbti_nm.nm_exigir(
    p_id IS NOT NULL AND p_actor>0
    AND NULLIF(btrim(p_request_id),'') IS NOT NULL
    AND p_contexto @> c
    AND p_fingerprint ~ '^[0-9a-f]{64}$'
    AND (
      (p_tipo='FACTURA' AND p_grupo IS NOT NULL
       AND p_guia IS NULL AND p_identidad IS NOT NULL)
      OR
      (p_tipo='NOTA_INGRESO' AND p_grupo IS NULL
       AND p_guia IS NOT NULL AND p_documento IS NULL)
    ),
    'NM_RECLAMACION_INPUT_INVALIDO'
  );

  IF p_tipo='FACTURA' THEN
    PERFORM 1 FROM documentos.grupos_factura
    WHERE id=p_grupo FOR UPDATE;
    PERFORM bbti_nm.nm_exigir(
      EXISTS (
        SELECT 1 FROM documentos.grupos_factura g
        WHERE g.id=p_grupo
          AND g.documento_operativo_principal_id=p_principal
          AND g.origen_obligacion='FACTURA'
          AND g.nm_apertura_clave IS NOT NULL
          AND g.estado<>'anulado'
      ),
      'NM_RECLAMACION_GRUPO_INCOMPATIBLE'
    );
  ELSE
    PERFORM 1 FROM documentos.documentos
    WHERE id=p_guia FOR UPDATE;
    PERFORM bbti_nm.nm_exigir(
      EXISTS (
        SELECT 1 FROM documentos.documentos g
        WHERE g.id=p_guia AND g.tipo_documental='GUIA_REMISION'
          AND bbti_nm.nm_documento_en_principal(g.id,p_principal)
      ),
      'NM_RECLAMACION_GUIA_INCOMPATIBLE'
    );
  END IF;

  SELECT * INTO r FROM bbti_nm.nm_reclamaciones_documentales
  WHERE id=p_id FOR UPDATE;

  IF FOUND THEN
    PERFORM bbti_nm.nm_exigir(
      ROW(
        r.tipo,r.grupo_factura_id,r.guia_documento_id,
        r.principal_id,r.contexto,r.fingerprint
      ) IS NOT DISTINCT FROM ROW(
        p_tipo,p_grupo,p_guia,p_principal,p_contexto,p_fingerprint
      )
      AND (p_identidad IS NULL OR r.identidad=p_identidad)
      AND (p_documento IS NULL OR r.documento_id=p_documento),
      'NM_RECLAMACION_REPLAY_INCOMPATIBLE'
    );
    RETURN r;
  END IF;

  IF p_tipo='FACTURA' THEN
    PERFORM bbti_nm.nm_exigir(
      EXISTS (
        SELECT 1 FROM documentos.grupos_factura g
        WHERE g.id=p_grupo AND g.factura_documento_id IS NULL
          AND g.nm_fase IN ('RESERVADA','SIN_FACTURA')
      ),
      'NM_NUEVA_RECLAMACION_REQUIERE_GRUPO_SIN_FACTURA'
    );
  END IF;

  IF p_tipo='NOTA_INGRESO' THEN
    PERFORM bbti_nm.nm_exigir(
      NOT EXISTS (
        SELECT 1 FROM documentos.documento_relaciones x
        WHERE x.tipo_relacion='guia_ni_oc_os' AND x.nm_activa
          AND x.documento_origen_id=p_guia
      ),
      'NM_GUIA_YA_TIENE_NI_ACTIVA'
    );
  END IF;

  IF p_tipo='FACTURA' THEN
    PERFORM bbti_nm.nm_exigir(EXISTS(
      SELECT 1 FROM documentos.grupos_factura g WHERE g.id=p_grupo
      AND g.factura_documento_id IS NULL AND g.nm_fase IN ('RESERVADA','SIN_FACTURA')
    ),'NM_NUEVA_RECLAMACION_REQUIERE_GRUPO_SIN_FACTURA');
  END IF;
  IF p_tipo='NOTA_INGRESO' THEN
    PERFORM bbti_nm.nm_exigir(NOT EXISTS(
      SELECT 1 FROM documentos.documentos n
      WHERE n.nm_guia_id=p_guia AND n.tipo_documental='NOTA_INGRESO'
      AND n.estado IS DISTINCT FROM 'anulado'
    ),'NM_GUIA_TIENE_NI_DOCUMENTAL');
  END IF;
  IF p_identidad IS NOT NULL THEN
    PERFORM bbti_nm.nm_exigir(
      split_part(p_identidad,'|',1)=c->>'empresa'
      AND split_part(p_identidad,'|',2)=p_tipo
      AND (
        (
          p_tipo='FACTURA'
          AND cardinality(string_to_array(p_identidad,'|'))=5
          AND p_identidad=bbti_nm.nm_clave_comercial(
            c->>'empresa',p_tipo,
            split_part(p_identidad,'|',3),
            split_part(p_identidad,'|',4),
            split_part(p_identidad,'|',5)
          )
        )
        OR
        (
          p_tipo='NOTA_INGRESO'
          AND cardinality(string_to_array(p_identidad,'|'))=3
          AND p_identidad=bbti_nm.nm_clave_comercial(
            c->>'empresa',p_tipo,NULL,NULL,
            split_part(p_identidad,'|',3)
          )
        )
      ),
      'NM_RECLAMACION_CLAVE_NO_CANONICA'
    );

    PERFORM bbti_nm.nm_comercial_tocar(p_identidad);
  END IF;

  IF p_documento IS NOT NULL THEN
    SELECT * INTO d FROM documentos.documentos
    WHERE id=p_documento FOR UPDATE;
    PERFORM bbti_nm.nm_exigir(
      FOUND AND p_tipo='FACTURA'
      AND d.tipo_documental='FACTURA'
      AND bbti_nm.nm_documento_en_principal(d.id,p_principal)
      AND bbti_nm.nm_clave_comercial(
        d.cliente_abreviatura,d.tipo_documental,
        d.ruc_emisor,d.serie,d.numero
      )=p_identidad
      AND NOT EXISTS (
        SELECT 1 FROM documentos.grupos_factura g
        WHERE g.factura_documento_id=d.id AND g.estado<>'anulado'
      ),
      'NM_DOCUMENTO_RECLAMADO_NO_ES_ORIGINAL_LIBRE_COMPATIBLE'
    );
  END IF;

  IF p_identidad IS NOT NULL THEN
    PERFORM bbti_nm.nm_exigir(
      NOT EXISTS (
        SELECT 1
        FROM documentos.documentos antecedente
        WHERE antecedente.cliente_abreviatura=c->>'empresa'
          AND COALESCE(antecedente.estado,'') NOT IN ('anulado','duplicado_versionado')
          AND (p_documento IS NULL OR antecedente.id<>p_documento)
          AND (
            antecedente.clave_documental=p_identidad
            OR EXISTS (
              SELECT 1 FROM documentos.ocr_resultados o
              WHERE o.documento_id=antecedente.id
                AND o.clave_documental=p_identidad
                AND o.estado IN (
                  'pendiente_validacion','editado',
                  'confirmado','confirmado_como_version'
                )
            )
          )
      ),
      'NM_ANTECEDENTE_COMERCIAL_REQUIERE_RESOLUCION'
    );
  END IF;

  INSERT INTO bbti_nm.nm_reclamaciones_documentales(
    id,tipo,grupo_factura_id,guia_documento_id,principal_id,
    contexto,fingerprint,identidad,documento_id,actor_original_id,evidencia
  )
  VALUES(
    p_id,p_tipo,p_grupo,p_guia,p_principal,
    p_contexto,p_fingerprint,p_identidad,p_documento,p_actor,
    jsonb_build_array(jsonb_build_object(
      'evento','RECLAMACION_CREADA','actorEfectivoId',p_actor,
      'requestId',p_request_id,'fecha',clock_timestamp()
    ))
  )
  RETURNING * INTO r;
  RETURN r;
END
$body$;
$definition$;
 SELECT * INTO STRICT after_row FROM pg_catalog.pg_proc WHERE oid=before_row.oid;
 IF (to_jsonb(after_row)-'prosrc') IS DISTINCT FROM (to_jsonb(before_row)-'prosrc') THEN
  RAISE EXCEPTION 'NM_ATRIBUTOS_PROPIETARIO_ACL_NO_PRESERVADOS'; END IF;
END
$migration$;
