-- Candidate ONLY. D8 permanent identity, exact Guide/group admission and contradictory TMP context.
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
 OR NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0034' AND checksum='5ce387d5363bc315277b30b431215fa39fba0c0764050e2fa2b8e5d2b77845d7')
 OR NOT EXISTS(SELECT FROM core.schema_migrations WHERE version='0035' AND checksum='f58569e9e78a9df83e0aa97426b1dc4b2b20d8d242354164f40fa6707badfd77') THEN
  RAISE EXCEPTION 'NM_ANTECEDENTES_NO_CORRESPONDEN'; END IF;

 -- nm_comprobar_antecedente: compare exact effective body before replacement; never expand privileges.
 SELECT * INTO STRICT before_row FROM pg_catalog.pg_proc WHERE oid='bbti_nm.nm_comprobar_antecedente(text,integer,uuid)'::regprocedure;
 IF before_row.prosecdef OR encode(sha256(convert_to(btrim(before_row.prosrc,E' \t\n\r'),'UTF8')),'hex')<>'30179ab5db19eee418802919063e956d23ff382ff7ba7218a3cc7f421987686c' THEN
  RAISE EXCEPTION 'NM_FUNCION_ANTERIOR_NO_CORRESPONDE: nm_comprobar_antecedente'; END IF;
 EXECUTE $definition$
CREATE OR REPLACE FUNCTION bbti_nm.nm_comprobar_antecedente(
  p_clave text,p_documento integer,p_reclamacion uuid DEFAULT NULL
) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE r bbti_nm.nm_reclamaciones_documentales%ROWTYPE;
BEGIN
  IF p_clave IS NULL THEN RETURN; END IF;
  PERFORM bbti_nm.nm_comercial_tocar(p_clave);
  IF p_reclamacion IS NOT NULL THEN
    SELECT * INTO r FROM bbti_nm.nm_reclamaciones_documentales WHERE id=p_reclamacion;
    PERFORM bbti_nm.nm_exigir(FOUND AND r.estado IN ('ACTIVA','CONSUMIDA')
      AND r.cancelacion_intento IS NULL AND (r.identidad IS NULL OR r.identidad=p_clave),
      'NM_RECLAMACION_COMERCIAL_NO_VIGENTE');
  END IF;
  PERFORM bbti_nm.nm_exigir(NOT EXISTS(
    SELECT 1 FROM bbti_nm.nm_reclamaciones_documentales q
    WHERE q.identidad=p_clave AND q.estado IN ('ACTIVA','CONSUMIDA')
      AND (p_reclamacion IS NULL OR q.id<>p_reclamacion)
      AND (p_documento IS NULL OR q.documento_id IS DISTINCT FROM p_documento)
  ),'NM_IDENTIDAD_RECLAMADA_POR_OTRA_INTENCION');
  PERFORM bbti_nm.nm_exigir(NOT EXISTS(
    SELECT 1 FROM documentos.documentos d
    WHERE upper(btrim(d.cliente_abreviatura))=upper(btrim(split_part(p_clave,'|',1)))
      AND (d.tipo_documental IN ('OC','OS') OR COALESCE(d.estado,'') NOT IN ('anulado','duplicado_versionado'))
      AND (p_documento IS NULL OR d.id<>p_documento)
      AND (d.clave_documental=p_clave OR bbti_nm.nm_clave_fila(to_jsonb(d))=p_clave
        OR EXISTS(SELECT 1 FROM documentos.ocr_resultados o WHERE o.documento_id=d.id
          AND o.clave_documental=p_clave
          AND o.estado IN ('pendiente_validacion','editado','confirmado','confirmado_como_version')))
  ),'NM_ANTECEDENTE_COMERCIAL_REQUIERE_RESOLUCION');
END
$$;
$definition$;
 SELECT * INTO STRICT after_row FROM pg_catalog.pg_proc WHERE oid=before_row.oid;
 IF (to_jsonb(before_row)-'prosrc') IS DISTINCT FROM (to_jsonb(after_row)-'prosrc') THEN
  RAISE EXCEPTION 'NM_ATRIBUTOS_FUNCION_ALTERADOS: nm_comprobar_antecedente'; END IF;

 -- nm_almacen_reservar: compare exact effective body before replacement; never expand privileges.
 SELECT * INTO STRICT before_row FROM pg_catalog.pg_proc WHERE oid='bbti_nm.nm_almacen_reservar(jsonb,integer,integer)'::regprocedure;
 IF before_row.prosecdef OR encode(sha256(convert_to(btrim(before_row.prosrc,E' \t\n\r'),'UTF8')),'hex')<>'2470f5f3e9fec93ebbcbe26c1dc1ed5300f4c27f11215444714efb4afd6f02f7' THEN
  RAISE EXCEPTION 'NM_FUNCION_ANTERIOR_NO_CORRESPONDE: nm_almacen_reservar'; END IF;
 EXECUTE $definition$
CREATE OR REPLACE FUNCTION bbti_nm.nm_almacen_reservar(p jsonb,p_actor integer,p_workspace integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE c jsonb; ctx jsonb; o documentos.carga_operaciones%ROWTYPE; eq text; alias_key text;
 tipo text:=p->>'tipoDocumental'; grupo bigint:=(p->>'grupoFacturaId')::bigint;
 principal bigint:=(p->>'principalId')::bigint; guia integer:=(p->>'guiaDocumentoId')::integer;
 fid uuid; apertura uuid; n integer; raiz text; filas bigint[];
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 PERFORM bbti_nm.nm_exigir(tipo IN ('GUIA_REMISION','NOTA_INGRESO')
 AND p->>'hash' ~ '^[0-9a-f]{64}$' AND (p->>'bytes')::bigint>0
 AND p->>'mime' IN ('application/pdf','image/png','image/jpeg')
 AND NULLIF(p->>'bucket','') IS NOT NULL AND NULLIF(p->>'filename','') IS NOT NULL
 AND p->>'fingerprint' ~ '^[0-9a-f]{64}$'
 AND p->>'fingerprintVersion' IN ('canonical-json-v1','canonical-json-r2-v2')
 AND length(p->>'idempotencyKey') BETWEEN 1 AND 128
 AND p->>'accion' IN ('RECUPERAR_O_CREAR','OTRA_RECEPCION'), 'NM_RESERVA_ALMACEN_INPUT_INVALIDO');
 -- Broad file lock is short-lived and only serializes equivalent admissions, never I/O.
 raiz:=jsonb_build_array(principal,tipo,p->>'hash',p->>'mime',p->>'bytes',p->>'bucket')::text;
 PERFORM bbti_nm.nm_comercial_tocar('ALMACEN_FISICO:'||encode(sha256(convert_to(raiz,'UTF8')),'hex'));
 alias_key:=jsonb_build_array(p_workspace,p_actor,p->>'idempotencyKey')::text;
 PERFORM bbti_nm.nm_comercial_tocar('ALIAS_ALMACEN:'||alias_key);
 c:=bbti_nm.nm_actor_contexto(p_actor,p_workspace,principal);
 IF grupo IS NOT NULL THEN PERFORM bbti_nm.nm_exigir(EXISTS(SELECT 1 FROM documentos.grupos_factura g
  WHERE g.id=grupo AND g.documento_operativo_principal_id=principal AND g.estado<>'anulado'),
  'NM_GRUPO_SOLICITADO_FUERA_DE_CONTEXTO'); END IF;

 PERFORM bbti_nm.nm_exigir(p->>'accion'<>'OTRA_RECEPCION' OR tipo='GUIA_REMISION',
   'NM_OTRA_RECEPCION_SOLO_GUIA');
 IF tipo='NOTA_INGRESO' THEN
   PERFORM bbti_nm.nm_exigir(grupo IS NOT NULL AND guia IS NOT NULL AND EXISTS(
     SELECT 1 FROM documentos.grupo_factura_documentos m
     JOIN documentos.documentos d ON d.id=m.documento_id
     WHERE m.grupo_factura_id=grupo AND m.documento_id=guia
       AND m.estado='activo' AND m.tipo_relacion='adjunto_guia'
       AND d.tipo_documental='GUIA_REMISION' AND d.estado='confirmado'
       AND bbti_nm.nm_documento_en_principal(d.id,principal)),
     'NM_GUIA_NO_PERTENECE_AL_GRUPO_SOLICITADO');
 END IF;

 SELECT array_agg(x.id ORDER BY x.id) INTO filas FROM documentos.carga_operaciones x
 WHERE x.empresa_codigo=c->>'empresa' AND x.operacion_tipo='carga_segura'
 AND ((x.workspace_id=p_workspace AND x.idempotency_key=p->>'idempotencyKey')
   OR x.metadata->'nmAlmacenAliases' ? alias_key);
 IF cardinality(filas)>1 THEN RAISE EXCEPTION 'NM_ALIAS_ALMACEN_AMBIGUO'; END IF;
 IF cardinality(filas)=1 THEN
   SELECT * INTO o FROM documentos.carga_operaciones WHERE id=filas[1] FOR UPDATE;
   PERFORM bbti_nm.nm_exigir(o.nm_contexto_almacen IS NOT NULL
     AND o.nm_contexto_almacen->>'principalId'=principal::text
     AND o.cliente_destino_id=(c->>'clienteId')::integer
     AND o.nm_contexto_almacen->>'tipoDocumental'=tipo
     AND (tipo<>'NOTA_INGRESO' OR o.nm_contexto_almacen->>'guiaDocumentoId'=guia::text)
     AND (tipo='NOTA_INGRESO' OR grupo IS NULL OR o.nm_contexto_almacen->>'grupoOrigenId'=grupo::text)
     AND (p->>'accion'<>'OTRA_RECEPCION' OR o.metadata#>>'{nmAlmacen,aperturaClave}'=p->>'aperturaClave')
     AND o.hash_sha256=p->>'hash' AND o.content_type=p->>'mime' AND o.tamano_bytes=(p->>'bytes')::bigint
     AND (CASE WHEN o.workspace_id=p_workspace AND o.actor_id=p_actor AND o.idempotency_key=p->>'idempotencyKey'
       THEN o.payload_fingerprint=p->>'fingerprint' AND o.fingerprint_version=p->>'fingerprintVersion'
       ELSE o.metadata->'nmAlmacenAliases'->alias_key @> jsonb_build_object(
         'fingerprint',p->>'fingerprint','version',p->>'fingerprintVersion') END),
     'NM_ALIAS_REPLAY_INCOMPATIBLE');
   RETURN jsonb_build_object('accion',CASE WHEN o.nm_equivalencia_vigente THEN 'RECUPERAR' ELSE 'CANCELADA' END,'operacion',to_jsonb(o));
 END IF;

 IF tipo='NOTA_INGRESO' THEN
   PERFORM bbti_nm.nm_exigir(grupo IS NOT NULL,'NM_NI_REQUIERE_GRUPO_EXPLICITO');
   PERFORM bbti_nm.nm_exigir(guia IS NOT NULL AND EXISTS(SELECT 1 FROM documentos.documentos d
    WHERE d.id=guia AND d.tipo_documental='GUIA_REMISION'
     AND bbti_nm.nm_documento_en_principal(d.id,principal)),'NM_NI_REQUIERE_GUIA_CONFIRMADA');
 END IF;
 -- Discover before opening any group. A single existing intent is reused; ambiguity is explicit.
 SELECT array_agg(x.id ORDER BY x.id) INTO filas FROM documentos.carga_operaciones x
 WHERE x.nm_equivalencia_vigente AND x.empresa_codigo=c->>'empresa'
 AND x.cliente_destino_id=(c->>'clienteId')::integer AND x.expediente_id=(c->>'expedienteId')::bigint
 AND x.hash_sha256=p->>'hash' AND x.content_type=p->>'mime'
 AND x.tamano_bytes=(p->>'bytes')::bigint AND x.storage_bucket IS NOT DISTINCT FROM p->>'bucket'
 AND x.nm_contexto_almacen->>'principalId'=principal::text
 AND x.nm_contexto_almacen->>'tipoDocumental'=tipo
 AND (tipo<>'NOTA_INGRESO' OR x.nm_contexto_almacen->>'guiaDocumentoId'=guia::text)
 AND (EXISTS(SELECT 1 FROM documentos.documentos d WHERE d.id=x.documento_id AND d.estado='confirmado')
 OR tipo='NOTA_INGRESO' OR (p->>'accion'='RECUPERAR_O_CREAR' AND
      (grupo IS NULL OR x.nm_contexto_almacen->>'grupoOrigenId'=grupo::text))
      OR x.metadata#>>'{nmAlmacen,aperturaClave}'=p->>'aperturaClave');
 IF cardinality(filas)>1 THEN RAISE EXCEPTION 'NM_EQUIVALENCIA_MULTIPLE_REQUIERE_SELECCION'; END IF;
 IF cardinality(filas)=1 THEN
   SELECT * INTO o FROM documentos.carga_operaciones WHERE id=filas[1] FOR UPDATE;
 ELSE
   -- Legacy rows are not silently adopted or excluded by new opt-in semantics.
   PERFORM bbti_nm.nm_exigir(NOT EXISTS(SELECT 1 FROM documentos.carga_operaciones x
    WHERE x.operacion_tipo='carga_segura' AND x.nm_equivalencia_almacen IS NULL
    AND x.empresa_codigo=c->>'empresa' AND x.hash_sha256=p->>'hash'
    AND x.estado IN ('iniciada','almacenada','completada','requiere_reconciliacion')
    AND (x.workspace_id=p_workspace OR x.expediente_id=(c->>'expedienteId')::bigint)),
    'NM_CANDIDATO_HISTORICO_REQUIERE_RECUPERACION_EXPLICITA');
   IF grupo IS NULL OR p->>'accion'='OTRA_RECEPCION' THEN
     apertura:=(p->>'aperturaClave')::uuid;
     PERFORM bbti_nm.nm_exigir(apertura IS NOT NULL,'NM_APERTURA_DURABLE_REQUERIDA');
     grupo:=bbti_nm.nm_abrir_grupo(principal,apertura,p->>'fingerprint',c,p_actor);
   END IF;
   PERFORM bbti_nm.nm_exigir(EXISTS(SELECT 1 FROM documentos.grupos_factura g
    WHERE g.id=grupo AND g.documento_operativo_principal_id=principal AND g.estado<>'anulado'),
    'NM_GRUPO_ORIGEN_INCOMPATIBLE');
   ctx:=c||jsonb_build_object('tipoDocumental',tipo,'grupoOrigenId',grupo,
     'tipoRelacion',CASE WHEN tipo='GUIA_REMISION' THEN 'adjunto_guia' ELSE 'adjunto_nota_ingreso' END,
     'guiaDocumentoId',guia);
   eq:=bbti_nm.nm_equivalencia_almacen(ctx,p->>'hash',p->>'mime',(p->>'bytes')::bigint,p->>'bucket');
   fid:=gen_random_uuid();
   INSERT INTO documentos.carga_operaciones(workspace_id,empresa_codigo,cliente_destino_id,expediente_id,
    actor_id,idempotency_key,payload_fingerprint,fingerprint_version,request_id,canal_ingreso,
    nombre_archivo_original,content_type,tamano_bytes,hash_sha256,storage_bucket,expira_en,
    metadata,nm_equivalencia_almacen,nm_equivalencia_vigente,nm_contexto_almacen)
   VALUES(p_workspace,c->>'empresa',(c->>'clienteId')::integer,(c->>'expedienteId')::bigint,
    p_actor,p->>'idempotencyKey',p->>'fingerprint',p->>'fingerprintVersion',p->>'requestId',
    CASE WHEN tipo='GUIA_REMISION' THEN 'ALMACEN_LEGACY_UPLOAD_GUIA' ELSE 'ALMACEN_LEGACY_UPLOAD_NOTA_INGRESO' END,
    p->>'filename',p->>'mime',(p->>'bytes')::bigint,p->>'hash',p->>'bucket',now()+interval '24 hours',
    jsonb_build_object('nmAlmacen',ctx||jsonb_build_object('version',1,'aperturaClave',p->>'aperturaClave'),
      'r2RecoveryV1',jsonb_build_object('version',1,'phase','PRE_PUT','attempt',1,'fencingToken',fid),
      'r2IdentityV2',jsonb_build_object('version',2,'workspaceId',p_workspace,'empresaCodigo',c->>'empresa',
        'clienteDestinoId',(c->>'clienteId')::integer,'expedienteId',(c->>'expedienteId')::bigint,
        'actorId',p_actor,'grupoFacturaId',grupo,'documentoBaseId',(c->>'documentoBaseId')::integer)),
    eq,true,ctx) RETURNING * INTO o;
 END IF;
 -- Alias fingerprint is per request. Original fingerprint, identity, filename and expiry never change.
 UPDATE documentos.carga_operaciones SET metadata=jsonb_set(metadata,'{nmAlmacenAliases}',
   COALESCE(metadata->'nmAlmacenAliases','{}'::jsonb)||jsonb_build_object(alias_key,jsonb_build_object(
    'fingerprint',p->>'fingerprint','version',p->>'fingerprintVersion','actorEfectivoId',p_actor,
    'workspaceEfectivoId',p_workspace,'fecha',clock_timestamp())),true),actualizado_en=clock_timestamp()
 WHERE id=o.id RETURNING * INTO o;
 RETURN jsonb_build_object('accion',CASE WHEN o.documento_id IS NOT NULL AND EXISTS(SELECT 1 FROM documentos.documentos d WHERE d.id=o.documento_id AND d.estado='confirmado') THEN 'CONSULTAR_VINCULAR'
   WHEN o.documento_id IS NOT NULL THEN 'RECUPERAR_DOCUMENTO'
   WHEN o.metadata#>>'{r2RecoveryV1,phase}'='PUT_STARTED' THEN 'CONCILIAR_SIN_PUT'
   ELSE 'CONTINUAR_MISMA_OPERACION' END,'operacion',to_jsonb(o));
END
$$;
$definition$;
 SELECT * INTO STRICT after_row FROM pg_catalog.pg_proc WHERE oid=before_row.oid;
 IF (to_jsonb(before_row)-'prosrc') IS DISTINCT FROM (to_jsonb(after_row)-'prosrc') THEN
  RAISE EXCEPTION 'NM_ATRIBUTOS_FUNCION_ALTERADOS: nm_almacen_reservar'; END IF;

 -- nm_r4_vincular_carga: compare exact effective body before replacement; never expand privileges.
 SELECT * INTO STRICT before_row FROM pg_catalog.pg_proc WHERE oid='bbti_nm.nm_r4_vincular_carga(uuid,bigint,bigint,integer,text)'::regprocedure;
 IF before_row.prosecdef OR encode(sha256(convert_to(btrim(before_row.prosrc,E' \t\n\r'),'UTF8')),'hex')<>'2a586011c269f9fc97d1f407f695eaeeed302be46679df5106f46423c8b5c9e7' THEN
  RAISE EXCEPTION 'NM_FUNCION_ANTERIOR_NO_CORRESPONDE: nm_r4_vincular_carga'; END IF;
 EXECUTE $definition$
CREATE OR REPLACE FUNCTION bbti_nm.nm_r4_vincular_carga(
  p_id uuid,p_carga bigint,p_actor bigint,p_workspace integer,p_request_id text
) RETURNS bbti_nm.nm_reclamaciones_documentales
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE
  r bbti_nm.nm_reclamaciones_documentales%ROWTYPE;
  o documentos.carga_operaciones%ROWTYPE;
  c jsonb;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
  PERFORM bbti_nm.nm_exigir(
    p_actor>0 AND NULLIF(btrim(p_request_id),'') IS NOT NULL,
    'NM_ACTOR_REQUEST_REQUERIDOS'
  );
  r:=bbti_nm.nm_r4_bloquear_reclamacion(p_id);
  PERFORM bbti_nm.nm_actor_contexto(p_actor::integer,p_workspace,r.principal_id);


  PERFORM bbti_nm.nm_exigir(
    r.estado IN ('ACTIVA','CONSUMIDA')
    AND (r.carga_operacion_id IS NULL OR r.carga_operacion_id=p_carga),
    'NM_CARGA_NO_REASIGNABLE'
  );

  SELECT * INTO o FROM documentos.carga_operaciones
  WHERE id=p_carga FOR UPDATE;
  PERFORM bbti_nm.nm_exigir(FOUND,'NM_CARGA_INEXISTENTE');
  c:=bbti_nm.nm_contexto(r.principal_id);

  PERFORM bbti_nm.nm_exigir(
    c IS NOT NULL
    AND o.empresa_codigo=c->>'empresa'
    AND o.cliente_destino_id=(c->>'clienteId')::integer
    AND (o.expediente_id IS NULL OR o.expediente_id=(c->>'expedienteId')::bigint)
    AND (o.operacion_tipo<>'tmp' OR (
      (o.metadata#>>'{comprasFactura,expedienteId}' IS NULL OR o.metadata#>>'{comprasFactura,expedienteId}'=c->>'expedienteId')
      AND (o.metadata#>>'{comprasFactura,documentoBaseId}' IS NULL OR o.metadata#>>'{comprasFactura,documentoBaseId}'=c->>'documentoBaseId')
      AND (o.metadata#>>'{borradorDocumental,expedienteId}' IS NULL OR o.metadata#>>'{borradorDocumental,expedienteId}'=c->>'expedienteId')
      AND (o.metadata#>>'{borradorDocumental,documentoBaseId}' IS NULL OR o.metadata#>>'{borradorDocumental,documentoBaseId}'=c->>'documentoBaseId')
      AND (o.metadata#>>'{integration,documental,expedienteId}' IS NULL OR o.metadata#>>'{integration,documental,expedienteId}'=c->>'expedienteId')
      AND (o.metadata#>>'{integration,documental,documentoBaseId}' IS NULL OR o.metadata#>>'{integration,documental,documentoBaseId}'=c->>'documentoBaseId')
    ))
    AND (o.expediente_id=(c->>'expedienteId')::bigint OR (o.operacion_tipo='tmp' AND r.tipo='FACTURA'))
    AND (
      (r.tipo='FACTURA' AND o.operacion_tipo='tmp')
      OR
      (r.tipo='NOTA_INGRESO' AND o.operacion_tipo='carga_segura'
       AND o.canal_ingreso='ALMACEN_LEGACY_UPLOAD_NOTA_INGRESO'
       AND o.metadata#>>'{nmAlmacen,guiaDocumentoId}'=r.guia_documento_id::text
       AND o.metadata#>>'{nmAlmacen,principalId}'=r.principal_id::text)
    ),
    'NM_CARGA_CONTEXTUAL_NO_ACREDITADA'
  );

  IF r.carga_operacion_id=p_carga THEN RETURN r; END IF;
  PERFORM bbti_nm.nm_exigir(r.estado='ACTIVA','NM_RECLAMACION_TERMINAL');
  UPDATE bbti_nm.nm_reclamaciones_documentales
  SET revision_esperada=r.revision, carga_operacion_id=p_carga,
      evidencia=evidencia||jsonb_build_array(jsonb_build_object(
        'evento','CARGA_VINCULADA','actorEfectivoId',p_actor,
        'actorCargaOriginalId',o.actor_id,
        'workspaceCargaOriginalId',o.workspace_id,
        'cargaOperacionId',o.id,'requestId',p_request_id,
        'fecha',clock_timestamp()
      ))
  WHERE id=p_id
  RETURNING * INTO r;
  RETURN r;
END
$$;
$definition$;
 SELECT * INTO STRICT after_row FROM pg_catalog.pg_proc WHERE oid=before_row.oid;
 IF (to_jsonb(before_row)-'prosrc') IS DISTINCT FROM (to_jsonb(after_row)-'prosrc') THEN
  RAISE EXCEPTION 'NM_ATRIBUTOS_FUNCION_ALTERADOS: nm_r4_vincular_carga'; END IF;

 -- nm_validar_facada_reclamacion: compare exact effective body before replacement; never expand privileges.
 SELECT * INTO STRICT before_row FROM pg_catalog.pg_proc WHERE oid='bbti_nm.nm_validar_facada_reclamacion()'::regprocedure;
 IF before_row.prosecdef OR encode(sha256(convert_to(btrim(before_row.prosrc,E' \t\n\r'),'UTF8')),'hex')<>'b5b8455bea37f18bbe38dc1d3a5ec409d9b44dbc4a84aece0cda4ac015dda56e' THEN
  RAISE EXCEPTION 'NM_FUNCION_ANTERIOR_NO_CORRESPONDE: nm_validar_facada_reclamacion'; END IF;
 EXECUTE $definition$
CREATE OR REPLACE FUNCTION bbti_nm.nm_validar_facada_reclamacion() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE c jsonb; o documentos.carga_operaciones%ROWTYPE; e jsonb; k text;
BEGIN
 PERFORM bbti_nm.nm_exigir_runtime();
 c:=bbti_nm.nm_r4_bloquear_contexto(NEW.principal_id);
 PERFORM bbti_nm.nm_exigir(c IS NOT NULL AND NEW.contexto @> c,
   'NM_RECLAMACION_CONTEXTO_INVALIDO');
 IF NEW.tipo='FACTURA' THEN
  PERFORM 1 FROM documentos.grupos_factura WHERE id=NEW.grupo_factura_id FOR UPDATE NOWAIT;
  PERFORM bbti_nm.nm_exigir(EXISTS(SELECT 1 FROM documentos.grupos_factura g
   WHERE g.id=NEW.grupo_factura_id AND g.documento_operativo_principal_id=NEW.principal_id
    AND g.origen_obligacion='FACTURA' AND g.nm_apertura_clave IS NOT NULL
    AND g.estado<>'anulado'),'NM_RECLAMACION_GRUPO_FUERA_DE_CONTEXTO');
 ELSE
  PERFORM 1 FROM documentos.documentos WHERE id=NEW.guia_documento_id FOR UPDATE NOWAIT;
  PERFORM bbti_nm.nm_exigir(EXISTS(SELECT 1 FROM documentos.documentos g
   WHERE g.id=NEW.guia_documento_id AND g.tipo_documental='GUIA_REMISION'
    AND bbti_nm.nm_documento_en_principal(g.id,NEW.principal_id)),
    'NM_RECLAMACION_GUIA_FUERA_DE_CONTEXTO');
 END IF;
 IF TG_OP='INSERT' AND NEW.tipo='NOTA_INGRESO' THEN
  PERFORM bbti_nm.nm_exigir(NOT EXISTS(SELECT 1 FROM documentos.documento_relaciones x
    WHERE x.tipo_relacion='guia_ni_oc_os' AND x.nm_activa AND x.documento_origen_id=NEW.guia_documento_id)
    AND NOT EXISTS(SELECT 1 FROM documentos.documentos d WHERE d.tipo_documental='NOTA_INGRESO'
      AND d.nm_guia_id=NEW.guia_documento_id AND d.estado IS DISTINCT FROM 'anulado'),
    'NM_GUIA_HISTORICA_YA_TIENE_NI');
 END IF;
 IF NEW.carga_operacion_id IS NOT NULL THEN
  SELECT * INTO o FROM documentos.carga_operaciones WHERE id=NEW.carga_operacion_id FOR UPDATE NOWAIT;
  PERFORM bbti_nm.nm_exigir(FOUND AND o.empresa_codigo=c->>'empresa'
   AND o.cliente_destino_id=(c->>'clienteId')::integer
    AND (o.expediente_id IS NULL OR o.expediente_id=(c->>'expedienteId')::bigint)
    AND (o.operacion_tipo<>'tmp' OR (
      (o.metadata#>>'{comprasFactura,expedienteId}' IS NULL OR o.metadata#>>'{comprasFactura,expedienteId}'=c->>'expedienteId')
      AND (o.metadata#>>'{comprasFactura,documentoBaseId}' IS NULL OR o.metadata#>>'{comprasFactura,documentoBaseId}'=c->>'documentoBaseId')
      AND (o.metadata#>>'{borradorDocumental,expedienteId}' IS NULL OR o.metadata#>>'{borradorDocumental,expedienteId}'=c->>'expedienteId')
      AND (o.metadata#>>'{borradorDocumental,documentoBaseId}' IS NULL OR o.metadata#>>'{borradorDocumental,documentoBaseId}'=c->>'documentoBaseId')
      AND (o.metadata#>>'{integration,documental,expedienteId}' IS NULL OR o.metadata#>>'{integration,documental,expedienteId}'=c->>'expedienteId')
      AND (o.metadata#>>'{integration,documental,documentoBaseId}' IS NULL OR o.metadata#>>'{integration,documental,documentoBaseId}'=c->>'documentoBaseId')
    ))
    AND (o.expediente_id=(c->>'expedienteId')::bigint OR (o.operacion_tipo='tmp' AND NEW.tipo='FACTURA'))
   AND ((NEW.tipo='FACTURA' AND o.operacion_tipo='tmp') OR
      (NEW.tipo='NOTA_INGRESO' AND o.operacion_tipo='carga_segura'
       AND o.nm_contexto_almacen->>'guiaDocumentoId'=NEW.guia_documento_id::text
       AND o.nm_contexto_almacen->>'principalId'=NEW.principal_id::text)),
   'NM_RECLAMACION_CARGA_FUERA_DE_CONTEXTO');
 END IF;
 IF NEW.identidad IS NOT NULL THEN
  PERFORM bbti_nm.nm_comercial_tocar(NEW.identidad);
 END IF;
 IF NEW.estado='CANCELADA' THEN
  PERFORM bbti_nm.nm_exigir(NEW.cancelacion_intento IS NOT NULL AND NEW.documento_id IS NULL
    AND (o.id IS NULL OR (o.documento_id IS NULL AND o.archivo_id IS NULL
      AND o.estado='fallida' AND o.metadata ? 'nmCancelacionFinal')),
    'NM_CANCELACION_CON_EFECTOS_DOCUMENTALES');
  IF NEW.cancelacion_prueba->>'tipo'='PRE_PUT_SIN_EFECTOS' THEN
   PERFORM bbti_nm.nm_exigir(o.id IS NULL OR (o.storage_key IS NULL AND o.storage_provider IS NULL
     AND o.metadata#>>'{r2RecoveryV1,phase}'='PRE_PUT'), 'NM_CANCELACION_NO_ES_PREPUT');
  ELSE
   SELECT a.despues INTO e FROM core.auditoria_eventos a
    WHERE a.id=(NEW.cancelacion_prueba->>'auditoriaId')::bigint
      AND a.accion='NM_CANCELACION_FISICA_VERIFICADA' AND a.entidad_id=NEW.id::text
      AND a.empresa_codigo=c->>'empresa';
   PERFORM bbti_nm.nm_exigir(FOUND AND e @> jsonb_build_object('reclamacionId',NEW.id,
     'intentoId',NEW.cancelacion_intento,'ejecutorDetenido',true)
     AND e->>'evidenciaSha256'=NEW.cancelacion_prueba->>'evidenciaSha256'
     AND e->>'evidenciaSha256' ~ '^[0-9a-f]{64}$','NM_CANCELACION_FISICA_NO_ACREDITADA');
  END IF;
 END IF;
 RETURN NEW;
END
$$;
$definition$;
 SELECT * INTO STRICT after_row FROM pg_catalog.pg_proc WHERE oid=before_row.oid;
 IF (to_jsonb(before_row)-'prosrc') IS DISTINCT FROM (to_jsonb(after_row)-'prosrc') THEN
  RAISE EXCEPTION 'NM_ATRIBUTOS_FUNCION_ALTERADOS: nm_validar_facada_reclamacion'; END IF;

 -- Canonical recovery must not reconfirm a document with missing durable result.
 SELECT * INTO STRICT before_row FROM pg_catalog.pg_proc WHERE oid='bbti_nm.nm_almacen_reclamar_confirmacion(bigint,bigint,uuid,jsonb,integer,integer,text)'::regprocedure;
 IF before_row.prosecdef OR encode(sha256(convert_to(btrim(before_row.prosrc,E' \t\n\r'),'UTF8')),'hex')<>'f0eba7e8dc242c0c7fac54bfd851861bb8bd3570b5008c6ce9080c3ec6d65e2d' THEN
  RAISE EXCEPTION 'NM_FUNCION_ANTERIOR_NO_CORRESPONDE: nm_almacen_reclamar_confirmacion'; END IF;
 EXECUTE $definition$
CREATE OR REPLACE FUNCTION bbti_nm.nm_almacen_reclamar_confirmacion(
 p_operacion bigint,p_revision bigint,p_id uuid,p_payload jsonb,p_actor integer,p_workspace integer,p_request text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE o documentos.carga_operaciones%ROWTYPE; h text; c jsonb;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 SELECT * INTO o FROM documentos.carga_operaciones WHERE id=p_operacion;
 PERFORM bbti_nm.nm_exigir(FOUND AND o.nm_contexto_almacen IS NOT NULL,'NM_OPERACION_NO_COMPARTIDA');
 c:=bbti_nm.nm_actor_contexto(p_actor,p_workspace,(o.nm_contexto_almacen->>'principalId')::bigint);
 SELECT * INTO o FROM documentos.carga_operaciones WHERE id=p_operacion FOR UPDATE;
 PERFORM bbti_nm.nm_exigir(p_id IS NOT NULL AND jsonb_typeof(p_payload)='object',
   'NM_CONFIRMACION_INPUT_INVALIDO');
 h:=encode(sha256(convert_to(p_payload::text,'UTF8')),'hex');
 IF EXISTS(SELECT 1 FROM documentos.documentos d WHERE d.id=o.documento_id AND d.estado='confirmado')
   AND NULLIF(o.metadata#>'{nmConfirmacion,resultado}','null'::jsonb) IS NULL THEN
  RAISE EXCEPTION 'NM_CONFIRMADO_SIN_RESULTADO_REQUIERE_CONCILIACION' USING ERRCODE='23514';
 END IF;
 IF o.metadata ? 'nmConfirmacion' THEN
  PERFORM bbti_nm.nm_exigir(o.metadata#>>'{nmConfirmacion,payloadHash}'=h,
    'NM_CONFIRMACION_EXISTENTE_DIFERENTE');
  RETURN o.metadata->'nmConfirmacion';
 END IF;
 PERFORM bbti_nm.nm_exigir(o.nm_equivalencia_vigente AND o.nm_revision_recuperacion=p_revision
  AND NOT(o.metadata ? 'nmCancelacionPreparada') AND NOT o.requiere_reconciliacion,
  'NM_CONFIRMACION_STALE_O_EN_CONCILIACION');
 UPDATE documentos.carga_operaciones SET metadata=metadata||jsonb_build_object('nmConfirmacion',
  jsonb_build_object('id',p_id,'payloadHash',h,'payload',p_payload,'revisionBorrador',p_revision,
    'actorEfectivoId',p_actor,'workspaceEfectivoId',p_workspace,'requestId',p_request,'fecha',clock_timestamp())),
  actualizado_en=clock_timestamp() WHERE id=p_operacion RETURNING metadata->'nmConfirmacion' INTO c;
 RETURN c;
END
$$;
$definition$;
 SELECT * INTO STRICT after_row FROM pg_catalog.pg_proc WHERE oid=before_row.oid;
 IF (to_jsonb(before_row)-'prosrc') IS DISTINCT FROM (to_jsonb(after_row)-'prosrc') THEN
  RAISE EXCEPTION 'NM_ATRIBUTOS_FUNCION_ALTERADOS: nm_almacen_reclamar_confirmacion'; END IF;
END
$migration$;
