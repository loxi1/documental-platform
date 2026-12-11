-- G2 runtime PostgreSQL evidence: nm_justificaciones failed 42501 because
-- the derived internal view is deliberately not exposed. Inline the same read
-- projection; do not grant a sixth mutable interface or rewrite registered 0030.
-- Transaction, lock and ledger belong to the institutional runner.
DO $$
BEGIN
 IF current_user<>session_user OR current_user NOT IN ('platform_app','postgres') THEN
  RAISE EXCEPTION 'NM_INSTALADOR_NO_AUTORIZADO'; END IF;
 IF current_database() IS DISTINCT FROM current_setting('bbti.nm.expected_database',true)
 OR inet_server_addr() IS DISTINCT FROM current_setting('bbti.nm.expected_server_addr',true)::inet
 OR inet_server_port()<>5432 THEN RAISE EXCEPTION 'NM_DESTINO_NO_ACREDITADO'; END IF;
 IF current_user='postgres' AND NOT EXISTS(SELECT FROM pg_stat_ssl WHERE pid=pg_backend_pid() AND ssl) THEN
  RAISE EXCEPTION 'NM_TLS_PROD_REQUERIDO'; END IF;
 IF NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0030'
  AND checksum='f2a9b4973077616b3db45c1910c3a92909700b6dda91c1bd39c2da3793b0f903') THEN
  RAISE EXCEPTION 'NM_0030_IDENTIDAD_NO_CORRESPONDE'; END IF;
END $$;
CREATE OR REPLACE FUNCTION bbti_nm.nm_justificaciones(
  p_grupo bigint,p_documento integer,p_anio integer,p_mes integer
) RETURNS jsonb
LANGUAGE sql VOLATILE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
  SELECT COALESCE(jsonb_agg(to_jsonb(v.j) ORDER BY v.j),'[]'::jsonb)
  FROM (
    SELECT DISTINCT x.justificacion j
    FROM (
SELECT g.id grupo_id,p.documento_id::integer documento_id,
       'principal'::text rol,'P:'||g.id::text justificacion
FROM documentos.grupos_factura g
JOIN documentos.documentos_operativos_principales p
  ON p.id=g.documento_operativo_principal_id
WHERE g.origen_obligacion='FACTURA' AND g.estado<>'anulado'
  AND p.tipo_principal IN ('OC','OS')
  AND bbti_nm.nm_fase_efectiva(
    g.origen_obligacion,g.nm_fase,g.factura_documento_id
  )='CON_FACTURA'

UNION ALL

SELECT g.id,g.factura_documento_id::integer,'factura','F:'||g.id::text
FROM documentos.grupos_factura g
JOIN documentos.documentos_operativos_principales p
  ON p.id=g.documento_operativo_principal_id
WHERE g.origen_obligacion='FACTURA' AND g.estado<>'anulado'
  AND p.tipo_principal IN ('OC','OS')
  AND bbti_nm.nm_fase_efectiva(
    g.origen_obligacion,g.nm_fase,g.factura_documento_id
  )='CON_FACTURA'

UNION ALL

SELECT m.grupo_factura_id,m.documento_id::integer,
       m.tipo_relacion,'G:'||m.id::text
FROM documentos.grupo_factura_documentos m
JOIN documentos.grupos_factura g ON g.id=m.grupo_factura_id
JOIN documentos.documentos_operativos_principales p
  ON p.id=g.documento_operativo_principal_id
WHERE m.estado='activo' AND g.estado<>'anulado'
  AND g.origen_obligacion='FACTURA' AND p.tipo_principal IN ('OC','OS')

UNION ALL

SELECT m.grupo_factura_id,r.documento_destino_id,
       'adjunto_nota_ingreso','N:'||m.id::text||':'||r.id::text
FROM documentos.grupo_factura_documentos m
JOIN documentos.grupos_factura g ON g.id=m.grupo_factura_id
JOIN documentos.documentos_operativos_principales p
  ON p.id=g.documento_operativo_principal_id
JOIN documentos.documento_relaciones r
  ON r.documento_origen_id=m.documento_id
 AND r.tipo_relacion='guia_ni_oc_os' AND r.nm_activa
 AND r.nm_principal_id=p.id
WHERE m.estado='activo' AND m.tipo_relacion='adjunto_guia'
  AND g.estado<>'anulado' AND g.origen_obligacion='FACTURA'
  AND p.tipo_principal IN ('OC','OS')
    ) x
    JOIN documentos.grupos_factura g ON g.id=x.grupo_id
    JOIN documentos.documentos f ON f.id=g.factura_documento_id
    WHERE x.grupo_id=p_grupo AND x.documento_id=p_documento
      AND g.estado<>'anulado'
      AND bbti_nm.nm_fase_efectiva(
        g.origen_obligacion,g.nm_fase,g.factura_documento_id
      )='CON_FACTURA'
      AND f.estado='confirmado' AND f.tipo_documental='FACTURA'
      AND extract(year FROM f.fecha_emision)::integer=p_anio
      AND extract(month FROM f.fecha_emision)::integer=p_mes
  ) v
$$;
