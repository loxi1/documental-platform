-- G2 22P02: group JSONB extraction before subtraction. No fence/identity weakening.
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
CREATE OR REPLACE FUNCTION bbti_nm.nm_proteger_admision_p3()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE r bbti_nm.nm_reclamaciones_documentales%ROWTYPE; c jsonb;
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.operacion_tipo='carga_segura' AND NEW.canal_ingreso IN
   ('ALMACEN_LEGACY_UPLOAD_GUIA','ALMACEN_LEGACY_UPLOAD_NOTA_INGRESO') THEN
   PERFORM bbti_nm.nm_exigir(NEW.nm_equivalencia_vigente
     AND NEW.nm_contexto_almacen IS NOT NULL,'NM_NUEVA_CARGA_ALMACEN_REQUIERE_RESERVA_COMPARTIDA');
  END IF;
  RETURN NEW;
 END IF;
 IF OLD.nm_equivalencia_almacen IS NOT NULL THEN
  IF NEW.metadata->'nmBorrador' IS DISTINCT FROM OLD.metadata->'nmBorrador' THEN
    PERFORM bbti_nm.nm_exigir(NEW.nm_revision_recuperacion=OLD.nm_revision_recuperacion+1
      AND NOT(OLD.metadata ? 'nmConfirmacion'), 'NM_BORRADOR_REQUIERE_CAS');
  ELSE PERFORM bbti_nm.nm_exigir(NEW.nm_revision_recuperacion=OLD.nm_revision_recuperacion,
     'NM_REVISION_SIN_CAMBIO_DE_BORRADOR'); END IF;
  IF OLD.metadata ? 'nmConfirmacion' THEN
    PERFORM bbti_nm.nm_exigir(((NEW.metadata->'nmConfirmacion')-'resultado')
      =((OLD.metadata->'nmConfirmacion')-'resultado') AND
      (OLD.metadata#>'{nmConfirmacion,resultado}' IS NULL OR
       NEW.metadata#>'{nmConfirmacion,resultado}'=OLD.metadata#>'{nmConfirmacion,resultado}'),
       'NM_CONFIRMACION_RESERVADA_INMUTABLE');
  END IF;
  PERFORM bbti_nm.nm_exigir(NOT EXISTS(SELECT 1 FROM jsonb_each(COALESCE(OLD.metadata->'nmAlmacenAliases','{}'::jsonb)) e
    WHERE NEW.metadata->'nmAlmacenAliases'->e.key IS DISTINCT FROM e.value), 'NM_ALIASES_ORIGINALES_NO_BORRABLES');
 END IF;
 IF OLD.nm_equivalencia_almacen IS NOT NULL THEN
   PERFORM bbti_nm.nm_exigir(NEW.metadata->'r2IdentityV2'=OLD.metadata->'r2IdentityV2'
    AND ((NEW.metadata->'r2RecoveryV1')-ARRAY['phase','storageBucket','storageKey'])
       =((OLD.metadata->'r2RecoveryV1')-ARRAY['phase','storageBucket','storageKey'])
    AND (OLD.metadata#>>'{r2RecoveryV1,phase}'<>'PUT_STARTED'
       OR NEW.metadata#>>'{r2RecoveryV1,phase}'='PUT_STARTED'), 'NM_FENCE_P3_ORIGINAL_INMUTABLE');
   PERFORM bbti_nm.nm_exigir(ROW(NEW.actor_id,NEW.workspace_id,NEW.empresa_codigo,NEW.cliente_destino_id,NEW.expediente_id,NEW.canal_ingreso,NEW.operacion_tipo,NEW.expira_en,NEW.storage_bucket,NEW.idempotency_key,
    NEW.payload_fingerprint,NEW.fingerprint_version,NEW.nombre_archivo_original,
    NEW.hash_sha256,NEW.content_type,NEW.tamano_bytes,NEW.nm_equivalencia_almacen,NEW.nm_contexto_almacen)
    IS NOT DISTINCT FROM ROW(OLD.actor_id,OLD.workspace_id,OLD.empresa_codigo,OLD.cliente_destino_id,OLD.expediente_id,OLD.canal_ingreso,OLD.operacion_tipo,OLD.expira_en,OLD.storage_bucket,OLD.idempotency_key,
    OLD.payload_fingerprint,OLD.fingerprint_version,OLD.nombre_archivo_original,
    OLD.hash_sha256,OLD.content_type,OLD.tamano_bytes,OLD.nm_equivalencia_almacen,OLD.nm_contexto_almacen),
    'NM_IDENTIDAD_ORIGINAL_TRANSPORTE_INMUTABLE');
 END IF;
 IF NEW.canal_ingreso='ALMACEN_LEGACY_UPLOAD_NOTA_INGRESO'
  AND NEW.metadata#>>'{r2RecoveryV1,phase}'='PUT_STARTED'
  AND OLD.metadata#>>'{r2RecoveryV1,phase}' IS DISTINCT FROM 'PUT_STARTED' THEN
  SELECT * INTO r FROM bbti_nm.nm_reclamaciones_documentales q WHERE q.carga_operacion_id=NEW.id
   AND q.tipo='NOTA_INGRESO' AND q.estado='ACTIVA';
  PERFORM bbti_nm.nm_exigir(FOUND AND r.cancelacion_intento IS NULL
    AND r.guia_documento_id::text=NEW.nm_contexto_almacen->>'guiaDocumentoId'
    AND r.principal_id::text=NEW.nm_contexto_almacen->>'principalId',
    'NM_NI_PUT_SIN_RECLAMACION_PROVISIONAL_VIGENTE');
 END IF;
 -- Existing cancellation preparation fences the row itself; no claim/group locks here.
 IF OLD.nm_equivalencia_vigente AND NOT NEW.nm_equivalencia_vigente THEN
  PERFORM bbti_nm.nm_exigir(NEW.metadata ? 'nmCancelacionFinal' AND EXISTS(
   SELECT 1 FROM bbti_nm.nm_reclamaciones_documentales q WHERE q.carga_operacion_id=OLD.id
   AND q.cancelacion_intento IS NOT NULL AND q.estado='ACTIVA') OR (
    NEW.metadata#>>'{nmCancelacionFinal,tipo}'='PREPUT_GUIA'
    AND OLD.nm_contexto_almacen->>'tipoDocumental'='GUIA_REMISION'
    AND OLD.metadata#>>'{r2RecoveryV1,phase}'='PRE_PUT' AND OLD.storage_key IS NULL
    AND OLD.storage_provider IS NULL AND OLD.documento_id IS NULL AND OLD.archivo_id IS NULL
    AND NEW.estado='fallida'), 'NM_EQUIVALENCIA_NO_LIBERABLE_POR_TTL');
 END IF;
 IF OLD.metadata ? 'nmCancelacionPreparada' THEN
  PERFORM bbti_nm.nm_exigir(NEW.metadata#>>'{r2RecoveryV1,phase}'
    IS NOT DISTINCT FROM OLD.metadata#>>'{r2RecoveryV1,phase}'
    AND NEW.documento_id IS NOT DISTINCT FROM OLD.documento_id
    AND NEW.archivo_id IS NOT DISTINCT FROM OLD.archivo_id,
    'NM_TRANSPORTE_EN_CONCILIACION_DE_CANCELACION');
 END IF;
 RETURN NEW;
END
$$;
