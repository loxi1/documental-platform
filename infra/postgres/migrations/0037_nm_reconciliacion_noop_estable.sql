-- Incremental C01 correction. Applied migrations 0030-0036 remain immutable.
-- Execute only via institutional runner, after specific DEV authorization.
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
 IF NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0030' AND checksum='f2a9b4973077616b3db45c1910c3a92909700b6dda91c1bd39c2da3793b0f903') THEN RAISE EXCEPTION 'NM_ANTECEDENTES_NO_CORRESPONDEN'; END IF;
 IF NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0031' AND checksum='0ade996a655928658abde439f6a44f35c6781d2233216db4980b8b883fb831e5') THEN RAISE EXCEPTION 'NM_ANTECEDENTES_NO_CORRESPONDEN'; END IF;
 IF NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0032' AND checksum='e58e3553ee24e9f52b149099f790b05168d9d64a19636ac04a2976cf86e9ff95') THEN RAISE EXCEPTION 'NM_ANTECEDENTES_NO_CORRESPONDEN'; END IF;
 IF NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0033' AND checksum='1cdefd2610e7ef3e81af824b14664838f2caf846a27091558e0d54f0bb387be8') THEN RAISE EXCEPTION 'NM_ANTECEDENTES_NO_CORRESPONDEN'; END IF;
 IF NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0034' AND checksum='5ce387d5363bc315277b30b431215fa39fba0c0764050e2fa2b8e5d2b77845d7') THEN RAISE EXCEPTION 'NM_ANTECEDENTES_NO_CORRESPONDEN'; END IF;
 IF NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0035' AND checksum='f58569e9e78a9df83e0aa97426b1dc4b2b20d8d242354164f40fa6707badfd77') THEN RAISE EXCEPTION 'NM_ANTECEDENTES_NO_CORRESPONDEN'; END IF;
 IF NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0036' AND checksum='6d8b2b1dbad5b53951294e9d183a27f71cb95c725eb4e348bc16ecb8e344d190') THEN RAISE EXCEPTION 'NM_ANTECEDENTES_NO_CORRESPONDEN'; END IF;
 SELECT * INTO STRICT before_row FROM pg_catalog.pg_proc WHERE oid='bbti_nm.nm_reconciliar_distribucion_focal(uuid)'::regprocedure;
 IF before_row.prosecdef OR encode(sha256(convert_to(btrim(before_row.prosrc,E' \t\n\r'),'UTF8')),'hex')<>'52bb16ec72fe54c8b69d0c2a41fe6acffd57e44b0eaec71f06657882da1d8b04' THEN RAISE EXCEPTION 'NM_FUNCION_ANTERIOR_NO_CORRESPONDE'; END IF;
 EXECUTE $definition$
CREATE OR REPLACE FUNCTION bbti_nm.nm_reconciliar_distribucion_focal(p_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE d bbti_nm.distribuciones_documentales%ROWTYPE; j jsonb; activa boolean;
BEGIN
  SELECT * INTO d FROM bbti_nm.distribuciones_documentales WHERE id=p_id;
  IF NOT FOUND THEN RETURN; END IF;
  -- Logical parents are stabilized in the institutional order before reading justifications.
  PERFORM bbti_nm.nm_adquirir_anclas(jsonb_build_array(jsonb_build_object(
    'clase','DISTRIBUCION','llave',p_id::text,'modo','S')));
  -- SHARE protects the decision against transport/CAS updates without demanding the physical mutex.
  SELECT * INTO d FROM bbti_nm.distribuciones_documentales WHERE id=p_id FOR SHARE;
  IF NOT FOUND THEN RETURN; END IF;

  j:=bbti_nm.nm_justificaciones(
    d.grupo_factura_id,d.documento_id,d.periodo_anio,d.periodo_mes
  );
  activa:=jsonb_array_length(j)>0;

  IF j=d.justificaciones AND activa=d.deseada THEN
    PERFORM bbti_nm.nm_validar_distribucion(p_id);
    RETURN;
  END IF;

  IF NOT pg_try_advisory_xact_lock(hashtextextended('nm-destino:'||d.destino_id::text,0)) THEN
    RAISE EXCEPTION 'NM_DESTINO_EN_OPERACION_EXTERNA' USING ERRCODE='55P03';
  END IF;
  PERFORM bbti_nm.nm_adquirir_anclas(jsonb_build_array(jsonb_build_object(
    'clase','DISTRIBUCION','llave',p_id::text,'modo','X')));
  SELECT * INTO d FROM bbti_nm.distribuciones_documentales WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  j:=bbti_nm.nm_justificaciones(d.grupo_factura_id,d.documento_id,d.periodo_anio,d.periodo_mes);
  activa:=jsonb_array_length(j)>0;
  IF j=d.justificaciones AND activa=d.deseada THEN
    PERFORM bbti_nm.nm_validar_distribucion(p_id);
    RETURN;
  END IF;

  PERFORM bbti_nm.nm_exigir(
    NOT d.intento_abierto AND d.trabajo_estado<>'PROCESANDO',
    'NM_JUSTIFICACION_BLOQUEADA_POR_INTENTO_NO_CONCILIADO'
  );


  UPDATE bbti_nm.distribuciones_documentales
  SET control_esperada=d.control_revision,generacion_esperada=d.generacion,token_esperado=d.lease_token,
      justificaciones=j,deseada=activa,
      trabajo_estado=CASE
        WHEN trabajo_estado='PROCESANDO' THEN trabajo_estado
        WHEN modalidad='DIRECTA' THEN 'COMPLETADO'
        ELSE 'PENDIENTE' END,
      actualizado_en=clock_timestamp(),
      evidencia=evidencia||jsonb_build_array(jsonb_build_object(
        'evento','JUSTIFICACIONES_RECONCILIADAS',
        'justificaciones',j,'deseada',activa,
        'fecha',clock_timestamp()
      ))
  WHERE id=p_id;

END
$$;
$definition$;
 SELECT * INTO STRICT after_row FROM pg_catalog.pg_proc WHERE oid=before_row.oid;
 IF ROW(after_row.proowner,after_row.proacl,after_row.prosecdef,after_row.proconfig,
   after_row.provolatile,after_row.proparallel,after_row.proisstrict,after_row.prorettype,
   after_row.proargtypes,after_row.procost,after_row.prorows)
 IS DISTINCT FROM ROW(before_row.proowner,before_row.proacl,before_row.prosecdef,before_row.proconfig,
   before_row.provolatile,before_row.proparallel,before_row.proisstrict,before_row.prorettype,
   before_row.proargtypes,before_row.procost,before_row.prorows) THEN
  RAISE EXCEPTION 'NM_ATRIBUTOS_FUNCION_MODIFICADOS'; END IF;
END
$migration$;
