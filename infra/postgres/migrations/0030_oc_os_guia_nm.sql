-- BBTI OC/OS GUIA NM - R4 FINAL AUTHORIZED G1 DESIGN / NOT EXECUTED
-- Transaction and ledger belong exclusively to the institutional runner.

-- ================= S01 =================
-- CANDIDATO TEXTUAL. NO EJECUTADO.
-- Sin BEGIN/COMMIT: transacción administrada por el runner institucional.

-- B02 ratificada por PO. Preflight externo obligatorio de servidor/base/usuario/TLS.
-- Seleccion por instalador NO acredita destino. Candidato no autorizado para ejecucion.
-- The existing runner must receive these target guards through its protected connection
-- environment. They are per invocation, not a permanent DEV database name in SQL0030.
DO $$
DECLARE runtime name; installer name; expected_db text; expected_addr text;
BEGIN
 CASE current_user
  WHEN 'platform_app' THEN runtime:='bbti_lab3005_app';installer:='platform_app';
  WHEN 'postgres' THEN runtime:='document_platform';installer:='postgres';
  ELSE RAISE EXCEPTION 'NM_INSTALADOR_NO_AUTORIZADO';
 END CASE;
 IF session_user<>installer OR current_user<>installer THEN
  RAISE EXCEPTION 'NM_IDENTIDAD_INSTALADORA_NO_CORRESPONDE'; END IF;
 expected_db:=pg_catalog.current_setting('bbti.nm.expected_database',true);
 expected_addr:=pg_catalog.current_setting('bbti.nm.expected_server_addr',true);
 IF expected_db IS NULL OR expected_addr IS NULL OR expected_db='' OR expected_addr=''
   OR current_database()<>expected_db
   OR pg_catalog.inet_server_addr() IS DISTINCT FROM expected_addr::pg_catalog.inet
   OR pg_catalog.inet_server_port()<>5432 THEN
  RAISE EXCEPTION 'NM_DESTINO_NO_ACREDITADO'; END IF;
 IF installer='postgres' AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_stat_ssl
   WHERE pid=pg_catalog.pg_backend_pid() AND ssl) THEN
  RAISE EXCEPTION 'NM_TLS_PROD_REQUERIDO'; END IF;
 IF pg_catalog.to_regrole(runtime::text) IS NULL OR EXISTS(SELECT 1 FROM pg_catalog.pg_roles
   WHERE rolname=runtime AND (rolsuper OR rolbypassrls))
   OR pg_catalog.pg_has_role(runtime,installer,'MEMBER') THEN
  RAISE EXCEPTION 'NM_RUNTIME_PRIVILEGIADO_O_HEREDA_INSTALADOR'; END IF;
 IF NOT pg_catalog.has_database_privilege(current_user,current_database(),'CREATE')
  OR NOT pg_catalog.has_schema_privilege(current_user,'documentos','CREATE')
  OR NOT pg_catalog.has_schema_privilege(runtime,'documentos','USAGE')
  OR NOT pg_catalog.has_table_privilege(current_user,'core.schema_migrations','INSERT')
  OR NOT pg_catalog.has_table_privilege(current_user,'core.schema_migrations','SELECT') THEN
  RAISE EXCEPTION 'NM_INSTALADOR_PRIVILEGIOS_INSUFICIENTES'; END IF;
 IF pg_catalog.to_regnamespace('bbti_nm') IS NOT NULL THEN
  RAISE EXCEPTION 'NM_NAMESPACE_PREEXISTENTE_REQUIERE_CONCILIACION'; END IF;
 -- A superuser/installer must not run the runtime protocol and thereby invoke legacy callbacks.
 -- Installation performs only trusted DDL and metadata registration, never business DML.
END
$$;
CREATE SCHEMA bbti_nm AUTHORIZATION CURRENT_USER;
REVOKE ALL ON SCHEMA bbti_nm FROM PUBLIC;

CREATE FUNCTION bbti_nm.nm_exigir_runtime() RETURNS void
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
BEGIN
 IF current_user NOT IN ('bbti_lab3005_app','document_platform') OR session_user<>current_user THEN
  RAISE EXCEPTION 'NM_PROTOCOLO_REQUIERE_SESION_RUNTIME_NO_INSTALADOR'; END IF;
END
$$;



CREATE FUNCTION bbti_nm.nm_exigir(p boolean, codigo text)
RETURNS void
LANGUAGE plpgsql IMMUTABLE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
BEGIN
  IF p IS NOT TRUE THEN
    RAISE EXCEPTION '%', codigo USING ERRCODE = '23514';
  END IF;
END
$$;

CREATE FUNCTION bbti_nm.nm_texto(p text)
RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
  SELECT NULLIF(btrim(p), '')
$$;

CREATE FUNCTION bbti_nm.nm_clave_comercial(
  empresa text, tipo text, ruc text, serie text, numero text
) RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
  SELECT CASE
    WHEN bbti_nm.nm_texto(empresa) IS NULL
      OR bbti_nm.nm_texto(tipo) IS NULL
      OR bbti_nm.nm_texto(numero) IS NULL
    THEN NULL

    WHEN upper(btrim(tipo)) IN ('OC','OS','NOTA_INGRESO')
    THEN upper(btrim(empresa)) || '|' ||
         upper(btrim(tipo)) || '|' ||
         btrim(numero)

    WHEN upper(btrim(tipo)) IN (
      'FACTURA','GUIA_REMISION','NOTA_CREDITO','RECIBO_HONORARIO'
    )
      AND bbti_nm.nm_texto(ruc) IS NOT NULL
      AND bbti_nm.nm_texto(serie) IS NOT NULL
    THEN upper(btrim(empresa)) || '|' ||
         upper(btrim(tipo)) || '|' ||
         btrim(ruc) || '|' || btrim(serie) || '|' || btrim(numero)

    ELSE NULL
  END
$$;

CREATE FUNCTION bbti_nm.nm_auditoria_aditiva(
  anterior jsonb, nueva jsonb
) RETURNS boolean
LANGUAGE sql IMMUTABLE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
  SELECT CASE
    WHEN anterior IS NULL OR nueva IS NULL
      OR jsonb_typeof(anterior) <> 'array'
      OR jsonb_typeof(nueva) <> 'array'
    THEN false
    ELSE
      jsonb_array_length(nueva) > jsonb_array_length(anterior)
      AND COALESCE((
        SELECT jsonb_agg(x.v ORDER BY x.n)
        FROM jsonb_array_elements(nueva)
             WITH ORDINALITY x(v,n)
        WHERE x.n <= jsonb_array_length(anterior)
      ), '[]'::jsonb) = anterior
  END
$$;

CREATE FUNCTION bbti_nm.nm_normalizar_ruta(p text)
RETURNS text
LANGUAGE plpgsql IMMUTABLE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
BEGIN
  PERFORM bbti_nm.nm_exigir(
    p IS NOT NULL
    AND length(p) BETWEEN 12 AND 220
    AND p ~ '^documentos/[A-Za-z0-9_./,-]+$'
    AND p NOT LIKE '%//%'
    AND p !~ '(^|/)\.\.?(/|$)'
    AND p !~ '(^|/)[^/]*[. ](/|$)'
    AND right(p,1) <> '/'
    AND position(chr(92) in p) = 0,
    'NM_RUTA_FISICA_INVALIDA'
  );

  RETURN lower(p COLLATE "C");
END
$$;

CREATE FUNCTION bbti_nm.nm_impedir_destructivo()
RETURNS trigger
LANGUAGE plpgsql
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'NM_IDENTIDAD_PERMANENTE_NO_DESTRUCTIVA';
END
$$;


-- Propuesta textual B01. Insertar antes del primer consumidor S04.
-- No ejecutada; SECURITY INVOKER depende de la resolución B02.
CREATE FUNCTION bbti_nm.nm_tamano_archivo_acreditado(
 p_archivo integer,p_documento integer,p_sha256 text
) RETURNS bigint
LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE
 f documentos.documentos_archivos%ROWTYPE;
 o documentos.carga_operaciones%ROWTYPE;
 a documentos.archivados_documentales%ROWTYPE;
 v numeric; resultado bigint;
 tiene_metadata boolean; tiene_carga boolean; tiene_archivado boolean;
BEGIN
 PERFORM bbti_nm.nm_exigir(p_archivo>0 AND p_documento>0
   AND p_sha256 ~ '^[0-9a-f]{64}$','NM_TAMANO_IDENTIDAD_INPUT_INVALIDA');
 SELECT * INTO f FROM documentos.documentos_archivos WHERE id=p_archivo;
 PERFORM bbti_nm.nm_exigir(FOUND AND f.documento_id=p_documento
   AND f.hash_sha256=p_sha256 AND f.version>0,'NM_TAMANO_ARCHIVO_IDENTIDAD_INVALIDA');

 tiene_metadata:=COALESCE(f.metadata ? 'tamanoBytes',false);
 IF tiene_metadata THEN
   -- No casting de texto arbitrario, null, booleano o cadena numérica.
   PERFORM bbti_nm.nm_exigir(jsonb_typeof(f.metadata->'tamanoBytes')='number',
     'NM_TAMANO_METADATA_TIPO_INVALIDO');
   v:=(f.metadata->>'tamanoBytes')::numeric;
   -- Number.isSafeInteger de los escritores; validar antes del cast bigint.
   PERFORM bbti_nm.nm_exigir(v>0 AND v<=9007199254740991 AND trunc(v)=v,
     'NM_TAMANO_METADATA_RANGO_INVALIDO');
   resultado:=v::bigint;
 END IF;

 tiene_carga:=f.carga_operacion_id IS NOT NULL;
 IF tiene_carga THEN
   SELECT * INTO o FROM documentos.carga_operaciones WHERE id=f.carga_operacion_id;
   PERFORM bbti_nm.nm_exigir(FOUND AND o.id=f.carga_operacion_id
     AND o.archivo_id=f.id AND o.documento_id=f.documento_id
     AND o.hash_sha256=f.hash_sha256 AND o.tamano_bytes>0
     AND o.tamano_bytes<=9007199254740991
     AND o.empresa_codigo IS NOT DISTINCT FROM f.empresa_codigo
     AND o.cliente_destino_id IS NOT DISTINCT FROM f.cliente_destino_id
     AND o.expediente_id IS NOT DISTINCT FROM f.expediente_id
     AND o.workspace_id IS NOT DISTINCT FROM f.workspace_id,
     'NM_TAMANO_CARGA_IDENTIDAD_NO_CORRESPONDE');
   IF resultado IS NOT NULL THEN
     PERFORM bbti_nm.nm_exigir(resultado=o.tamano_bytes,'NM_TAMANO_METADATA_CARGA_DISCREPAN');
   ELSE
     resultado:=o.tamano_bytes;
   END IF;
 END IF;

 SELECT * INTO a FROM documentos.archivados_documentales WHERE archivo_id=f.id;
 tiene_archivado:=FOUND;
 IF tiene_archivado THEN
   PERFORM bbti_nm.nm_exigir((a.documento_id IS NULL OR a.documento_id=f.documento_id)
     AND (a.version IS NULL OR a.version=f.version)
     AND a.sha256=f.hash_sha256 AND a.tamano_bytes>0
     AND a.tamano_bytes<=9007199254740991
     AND a.empresa_codigo IS NOT DISTINCT FROM f.empresa_codigo
     AND a.cliente_destino_id IS NOT DISTINCT FROM f.cliente_destino_id
     AND (a.expediente_id IS NULL OR a.expediente_id IS NOT DISTINCT FROM f.expediente_id),
     'NM_TAMANO_ARCHIVADO_IDENTIDAD_NO_CORRESPONDE');
   IF resultado IS NOT NULL THEN
     PERFORM bbti_nm.nm_exigir(resultado=a.tamano_bytes,'NM_TAMANO_ARCHIVADO_DISCREPA');
   ELSE
     -- Una reserva no confirmada no basta por sí sola para acreditar un archivo.
     PERFORM bbti_nm.nm_exigir(a.confirmado_en IS NOT NULL
       AND a.documento_id=f.documento_id AND a.version=f.version
       AND a.expediente_id IS NOT DISTINCT FROM f.expediente_id,
       'NM_TAMANO_SOLO_RESERVA_NO_CONFIRMADA');
     resultado:=a.tamano_bytes;
   END IF;
 END IF;

 -- Sin evidencia, no inventar tamaño; todas las fuentes presentes deben coincidir.
 PERFORM bbti_nm.nm_exigir(resultado IS NOT NULL,'NM_TAMANO_SIN_EVIDENCIA_ACREDITADA');
 RETURN resultado;
END
$$;

-- ================= S02 =================
ALTER TABLE documentos.grupos_factura
  ADD COLUMN nm_fase text,
  ADD COLUMN nm_apertura_clave uuid,
  ADD COLUMN nm_apertura_contexto jsonb,
  ADD COLUMN nm_apertura_fingerprint varchar(64),
  ADD COLUMN nm_evidencia jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE UNIQUE INDEX nm_apertura_uq
ON documentos.grupos_factura(nm_apertura_clave)
WHERE nm_apertura_clave IS NOT NULL;

ALTER TABLE documentos.grupos_factura
  DROP CONSTRAINT ck_grupo_origen_fundador;

ALTER TABLE documentos.grupos_factura
ADD CONSTRAINT ck_grupo_origen_fundador CHECK ((
  (
    origen_obligacion = 'ORDEN_PAGO'
    AND factura_documento_id IS NULL
    AND nm_fase IS NULL
    AND nm_apertura_clave IS NULL
    AND nm_apertura_contexto IS NULL
    AND nm_apertura_fingerprint IS NULL
    AND nm_evidencia = '[]'::jsonb
  )
  OR
  (
    origen_obligacion = 'FACTURA'
    AND (
      (
        nm_fase IS NULL
        AND factura_documento_id IS NOT NULL
        AND nm_apertura_clave IS NULL
        AND nm_apertura_contexto IS NULL
        AND nm_apertura_fingerprint IS NULL
        AND nm_evidencia = '[]'::jsonb
      )
      OR
      (
        nm_fase IN ('RESERVADA','SIN_FACTURA','CON_FACTURA')
        AND nm_apertura_clave IS NOT NULL
        AND jsonb_typeof(nm_apertura_contexto) = 'object'
        AND nm_apertura_fingerprint ~ '^[0-9a-f]{64}$'
        AND jsonb_typeof(nm_evidencia) = 'array'
        AND jsonb_array_length(nm_evidencia) > 0
        AND (
          (
            nm_fase IN ('RESERVADA','SIN_FACTURA')
            AND factura_documento_id IS NULL
          )
          OR
          (
            nm_fase = 'CON_FACTURA'
            AND factura_documento_id IS NOT NULL
          )
        )
      )
    )
  )
) IS TRUE);

CREATE FUNCTION bbti_nm.nm_fase_efectiva(
  origen text, fase text, factura bigint
) RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
  SELECT CASE
    WHEN origen <> 'FACTURA' THEN NULL
    WHEN fase IS NOT NULL THEN fase
    WHEN factura IS NOT NULL THEN 'CON_FACTURA'
    ELSE NULL
  END
$$;

CREATE FUNCTION bbti_nm.nm_contexto(p_principal bigint)
RETURNS jsonb
LANGUAGE sql VOLATILE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
  SELECT jsonb_build_object(
    'empresa',c.empresa_codigo,
    'clienteId',c.cliente_destino_id,
    'expedienteId',e.id,
    'principalId',p.id,
    'documentoBaseId',pd.id
  )
  FROM documentos.documentos_operativos_principales p
  JOIN documentos.contenedores_operativos c
    ON c.id=p.contenedor_operativo_id
  JOIN documentos.expedientes e ON e.id=c.expediente_v1_id
  JOIN documentos.documentos pd ON pd.id=p.documento_id
  WHERE p.id=p_principal
    AND p.tipo_principal IN ('OC','OS')
    AND p.estado='activo' AND p.es_principal_activo
    AND c.estado='activo' AND c.tipo_contexto='expediente_v1'
    AND pd.estado='confirmado' AND pd.tipo_documental=p.tipo_principal
    AND pd.cliente_abreviatura=c.empresa_codigo
    AND e.empresa_codigo=c.empresa_codigo
    AND e.cliente_destino_id IS NOT DISTINCT FROM c.cliente_destino_id
$$;

CREATE FUNCTION bbti_nm.nm_documento_en_principal(
  p_documento integer, p_principal bigint
) RETURNS boolean
LANGUAGE sql VOLATILE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM documentos.documentos d
    CROSS JOIN LATERAL (
      SELECT bbti_nm.nm_contexto(p_principal) j
    ) c
    WHERE d.id=p_documento AND d.estado='confirmado'
      AND c.j IS NOT NULL
      AND d.cliente_abreviatura=c.j->>'empresa'
      AND EXISTS (
        SELECT 1 FROM documentos.expediente_documentos e
        WHERE e.documento_id=d.id
          AND e.expediente_id=(c.j->>'expedienteId')::bigint
      )
      AND NOT EXISTS (
        SELECT 1 FROM documentos.expediente_documentos e
        WHERE e.documento_id=d.id
          AND e.expediente_id<>(c.j->>'expedienteId')::bigint
      )
  )
$$;

CREATE FUNCTION bbti_nm.nm_proteger_grupo()
RETURNS trigger
LANGUAGE plpgsql
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF OLD.nm_apertura_clave IS NOT NULL THEN
      RAISE EXCEPTION 'NM_GRUPO_DURABLE_NO_BORRABLE';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP='INSERT' THEN
    IF NEW.nm_apertura_clave IS NOT NULL THEN
      PERFORM bbti_nm.nm_exigir(
        NEW.nm_fase='RESERVADA'
        AND NEW.factura_documento_id IS NULL,
        'NM_APERTURA_DEBE_INICIAR_RESERVADA'
      );
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.nm_apertura_clave IS NULL THEN
    PERFORM bbti_nm.nm_exigir(
      ROW(
        NEW.nm_fase,NEW.nm_apertura_clave,NEW.nm_apertura_contexto,
        NEW.nm_apertura_fingerprint,NEW.nm_evidencia
      ) IS NOT DISTINCT FROM ROW(
        OLD.nm_fase,OLD.nm_apertura_clave,OLD.nm_apertura_contexto,
        OLD.nm_apertura_fingerprint,OLD.nm_evidencia
      ),
      'NM_NO_REINTERPRETAR_GRUPO_LEGACY_OP'
    );
    RETURN NEW;
  END IF;

  PERFORM bbti_nm.nm_exigir(
    ROW(
      NEW.id,NEW.documento_operativo_principal_id,NEW.origen_obligacion,
      NEW.nm_apertura_clave,NEW.nm_apertura_contexto,
      NEW.nm_apertura_fingerprint,NEW.creado_en
    ) IS NOT DISTINCT FROM ROW(
      OLD.id,OLD.documento_operativo_principal_id,OLD.origen_obligacion,
      OLD.nm_apertura_clave,OLD.nm_apertura_contexto,
      OLD.nm_apertura_fingerprint,OLD.creado_en
    ),
    'NM_APERTURA_INMUTABLE'
  );

  IF OLD.factura_documento_id IS NOT NULL THEN
    PERFORM bbti_nm.nm_exigir(
      NEW.factura_documento_id IS NOT DISTINCT FROM OLD.factura_documento_id,
      'NM_FUNDADORA_INMUTABLE'
    );
  END IF;

  PERFORM bbti_nm.nm_exigir(
    NEW.nm_fase=OLD.nm_fase
    OR (OLD.nm_fase='RESERVADA'
        AND NEW.nm_fase IN ('SIN_FACTURA','CON_FACTURA'))
    OR (OLD.nm_fase='SIN_FACTURA' AND NEW.nm_fase='CON_FACTURA'),
    'NM_TRANSICION_FASE_INVALIDA'
  );

  PERFORM bbti_nm.nm_exigir(
    OLD.estado<>'anulado' OR NEW.estado='anulado',
    'NM_GRUPO_ANULADO_NO_REABRIBLE'
  );

  PERFORM bbti_nm.nm_exigir(
    bbti_nm.nm_auditoria_aditiva(OLD.nm_evidencia,NEW.nm_evidencia),
    'NM_AUDITORIA_GRUPO_REQUERIDA'
  );

  RETURN NEW;
END
$$;

CREATE TRIGGER nm_proteger_grupo
BEFORE INSERT OR UPDATE OR DELETE ON documentos.grupos_factura
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_proteger_grupo();

CREATE TABLE bbti_nm.t_nm_reclamaciones_documentales (
  revision_esperada bigint,
  id uuid PRIMARY KEY,
  tipo text NOT NULL CHECK (tipo IN ('FACTURA','NOTA_INGRESO')),
  grupo_factura_id bigint REFERENCES documentos.grupos_factura(id) ON DELETE RESTRICT,
  guia_documento_id integer REFERENCES documentos.documentos(id) ON DELETE RESTRICT,
  principal_id bigint NOT NULL REFERENCES documentos.documentos_operativos_principales(id) ON DELETE RESTRICT,
  contexto jsonb NOT NULL CHECK (jsonb_typeof(contexto)='object'),
  fingerprint varchar(64) NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  identidad text COLLATE "C",
  carga_operacion_id bigint REFERENCES documentos.carga_operaciones(id) ON DELETE RESTRICT,
  documento_id integer REFERENCES documentos.documentos(id) ON DELETE RESTRICT,
  estado text NOT NULL DEFAULT 'ACTIVA' CHECK (estado IN ('ACTIVA','CONSUMIDA','CANCELADA')),
  actor_original_id bigint NOT NULL CHECK (actor_original_id>0),
  revision bigint NOT NULL DEFAULT 0 CHECK(revision>=0),
  cancelacion_intento uuid,
  cancelacion_solicitada_en timestamptz,
  cancelacion_prueba jsonb,
  creado_en timestamptz NOT NULL DEFAULT clock_timestamp(),
  evidencia jsonb NOT NULL CHECK (jsonb_typeof(evidencia)='array' AND jsonb_array_length(evidencia)>0),
  CHECK (( (tipo='FACTURA' AND grupo_factura_id IS NOT NULL AND guia_documento_id IS NULL AND identidad IS NOT NULL)
        OR (tipo='NOTA_INGRESO' AND guia_documento_id IS NOT NULL AND grupo_factura_id IS NULL)) IS TRUE),
  CHECK (estado<>'CONSUMIDA' OR (documento_id IS NOT NULL AND identidad IS NOT NULL)),
  CHECK (identidad IS NULL OR btrim(identidad)<>''),
  CHECK (isfinite(creado_en))
);

-- Owner-rights permission delegation; never changes current_user. No functions in projection.
CREATE VIEW bbti_nm.nm_reclamaciones_documentales WITH (security_barrier=true,security_invoker=false)
AS SELECT * FROM bbti_nm.t_nm_reclamaciones_documentales;
CREATE UNIQUE INDEX nm_reclamacion_grupo_vigente_uq ON bbti_nm.t_nm_reclamaciones_documentales(grupo_factura_id) WHERE tipo='FACTURA' AND estado IN ('ACTIVA','CONSUMIDA');
CREATE UNIQUE INDEX nm_reclamacion_guia_vigente_uq ON bbti_nm.t_nm_reclamaciones_documentales(guia_documento_id) WHERE tipo='NOTA_INGRESO' AND estado IN ('ACTIVA','CONSUMIDA');
CREATE UNIQUE INDEX nm_reclamacion_comercial_vigente_uq ON bbti_nm.t_nm_reclamaciones_documentales(identidad) WHERE identidad IS NOT NULL AND estado IN ('ACTIVA','CONSUMIDA');
CREATE UNIQUE INDEX nm_reclamacion_carga_vigente_uq ON bbti_nm.t_nm_reclamaciones_documentales(carga_operacion_id) WHERE carga_operacion_id IS NOT NULL AND estado IN ('ACTIVA','CONSUMIDA');
CREATE UNIQUE INDEX nm_reclamacion_documento_vigente_uq ON bbti_nm.t_nm_reclamaciones_documentales(documento_id) WHERE documento_id IS NOT NULL AND estado IN ('ACTIVA','CONSUMIDA');
CREATE FUNCTION bbti_nm.nm_proteger_reclamacion()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'NM_RECLAMACION_NO_BORRABLE'; END IF;
  IF TG_OP='INSERT' THEN
    PERFORM bbti_nm.nm_exigir(NEW.estado='ACTIVA' AND NEW.revision=0 AND (NEW.tipo<>'NOTA_INGRESO' OR NEW.documento_id IS NULL)
      AND NEW.cancelacion_intento IS NULL AND NEW.cancelacion_prueba IS NULL AND NEW.cancelacion_solicitada_en IS NULL,
      'NM_RECLAMACION_INICIAL_INVALIDA');
    RETURN NEW;
  END IF;
  PERFORM bbti_nm.nm_exigir(OLD.estado='ACTIVA','NM_RECLAMACION_TERMINAL_INMUTABLE');
  PERFORM bbti_nm.nm_exigir(ROW(NEW.id,NEW.tipo,NEW.grupo_factura_id,NEW.guia_documento_id,
    NEW.principal_id,NEW.contexto,NEW.fingerprint,NEW.actor_original_id,NEW.creado_en)
    IS NOT DISTINCT FROM ROW(OLD.id,OLD.tipo,OLD.grupo_factura_id,OLD.guia_documento_id,
    OLD.principal_id,OLD.contexto,OLD.fingerprint,OLD.actor_original_id,OLD.creado_en),
    'NM_RECLAMACION_IDENTIDAD_INMUTABLE');
  PERFORM bbti_nm.nm_exigir((OLD.identidad IS NULL OR NEW.identidad IS NOT DISTINCT FROM OLD.identidad)
    AND (OLD.carga_operacion_id IS NULL OR NEW.carga_operacion_id IS NOT DISTINCT FROM OLD.carga_operacion_id)
    AND (OLD.documento_id IS NULL OR NEW.documento_id IS NOT DISTINCT FROM OLD.documento_id)
    AND bbti_nm.nm_auditoria_aditiva(OLD.evidencia,NEW.evidencia),
    'NM_RECLAMACION_VINCULO_O_EVIDENCIA_INVALIDA');
  IF OLD.cancelacion_intento IS NOT NULL THEN
    PERFORM bbti_nm.nm_exigir(NEW.cancelacion_intento=OLD.cancelacion_intento
      AND NEW.cancelacion_solicitada_en=OLD.cancelacion_solicitada_en
      AND NEW.estado<>'CONSUMIDA','NM_CANCELACION_PREPARADA_NO_REVOCABLE_POR_CONSUMO');
  END IF;
  IF OLD.cancelacion_intento IS NULL AND NEW.cancelacion_intento IS NOT NULL THEN
    PERFORM bbti_nm.nm_exigir(NEW.estado='ACTIVA' AND NEW.cancelacion_solicitada_en IS NOT NULL
      AND isfinite(NEW.cancelacion_solicitada_en)
      AND NEW.cancelacion_solicitada_en BETWEEN OLD.creado_en AND clock_timestamp(),
      'NM_CANCELACION_REQUIERE_PREPARACION_SEPARADA');
  END IF;
  IF NEW.estado='CANCELADA' THEN
    PERFORM bbti_nm.nm_exigir(OLD.cancelacion_intento IS NOT NULL
      AND NEW.cancelacion_intento=OLD.cancelacion_intento,'NM_CANCELACION_SIN_PREPARACION_PREVIA');
  END IF;
  IF NEW.estado='CONSUMIDA' THEN
    PERFORM bbti_nm.nm_exigir(OLD.identidad IS NOT NULL AND NEW.identidad IS NOT NULL AND NEW.documento_id IS NOT NULL
      AND NEW.cancelacion_intento IS NULL,'NM_CONSUMO_INCOMPLETO');
  END IF;
  NEW.revision:=OLD.revision+1;
  RETURN NEW;
END
$$;
CREATE TRIGGER nm_proteger_reclamacion BEFORE INSERT OR UPDATE OR DELETE ON bbti_nm.t_nm_reclamaciones_documentales FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_proteger_reclamacion();
CREATE TRIGGER nm_reclamacion_no_truncate BEFORE TRUNCATE ON bbti_nm.t_nm_reclamaciones_documentales FOR EACH STATEMENT EXECUTE FUNCTION bbti_nm.nm_impedir_destructivo();
REVOKE ALL ON bbti_nm.t_nm_reclamaciones_documentales FROM PUBLIC;

-- ================= S03 =================
ALTER TABLE documentos.documentos
  ADD COLUMN nm_contrato boolean NOT NULL DEFAULT false,
  ADD COLUMN nm_guia_id integer
    REFERENCES documentos.documentos(id) ON DELETE RESTRICT,
  ADD COLUMN nm_reclamacion_id uuid UNIQUE REFERENCES bbti_nm.t_nm_reclamaciones_documentales(id) ON DELETE RESTRICT,
  ADD COLUMN nm_grupo_origen bigint
    REFERENCES documentos.grupos_factura(id) ON DELETE RESTRICT;

ALTER TABLE documentos.documentos
ADD CONSTRAINT nm_documento_logistico_ck CHECK ((
  (
    NOT nm_contrato
    AND nm_guia_id IS NULL AND nm_grupo_origen IS NULL
  )
  OR
  (
    nm_contrato
    AND (
      (tipo_documental IN ('OC','OS')
       AND nm_guia_id IS NULL AND nm_grupo_origen IS NULL)
      OR
      (tipo_documental='GUIA_REMISION'
       AND nm_guia_id IS NULL AND nm_grupo_origen IS NOT NULL)
      OR
      (tipo_documental='NOTA_INGRESO'
       AND nm_guia_id IS NOT NULL AND nm_grupo_origen IS NOT NULL)
    )
  )
) IS TRUE);

CREATE UNIQUE INDEX nm_ni_pendiente_activa_por_guia_uq
ON documentos.documentos(nm_guia_id)
WHERE nm_contrato
  AND tipo_documental='NOTA_INGRESO'
  AND estado IS DISTINCT FROM 'anulado';

CREATE UNIQUE INDEX nm_oc_os_identidad_comercial_uq
ON documentos.documentos(
  upper(btrim(cliente_abreviatura)),
  tipo_documental,
  btrim(numero)
)
WHERE tipo_documental IN ('OC','OS')
  AND NULLIF(btrim(numero),'') IS NOT NULL;

ALTER TABLE documentos.documento_relaciones
  ADD COLUMN nm_principal_id bigint
    REFERENCES documentos.documentos_operativos_principales(id)
    ON DELETE RESTRICT,
  ADD COLUMN nm_activa boolean,
  ADD COLUMN nm_evidencia jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE documentos.documento_relaciones
ADD CONSTRAINT nm_relacion_logistica_ck CHECK ((
  (
    tipo_relacion<>'guia_ni_oc_os'
    AND nm_principal_id IS NULL AND nm_activa IS NULL
    AND nm_evidencia='[]'::jsonb
  )
  OR
  (
    tipo_relacion='guia_ni_oc_os'
    AND documento_origen_id<>documento_destino_id
    AND nm_principal_id IS NOT NULL AND nm_activa IS NOT NULL
    AND jsonb_typeof(nm_evidencia)='array'
    AND jsonb_array_length(nm_evidencia)>0
  )
) IS TRUE);

CREATE UNIQUE INDEX nm_guia_ni_activa_guia_uq
ON documentos.documento_relaciones(documento_origen_id)
WHERE tipo_relacion='guia_ni_oc_os' AND nm_activa;

CREATE UNIQUE INDEX nm_guia_ni_activa_ni_uq
ON documentos.documento_relaciones(documento_destino_id)
WHERE tipo_relacion='guia_ni_oc_os' AND nm_activa;

CREATE UNIQUE INDEX nm_miembro_activo_contextual_uq
ON documentos.grupo_factura_documentos(
  grupo_factura_id,documento_id,tipo_relacion
)
WHERE estado='activo';

CREATE FUNCTION bbti_nm.nm_proteger_documento()
RETURNS trigger
LANGUAGE plpgsql
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF OLD.nm_contrato THEN
      RAISE EXCEPTION 'NM_DOCUMENTO_DURABLE_NO_BORRABLE';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP='INSERT' AND NEW.tipo_documental='NOTA_INGRESO' AND NEW.nm_reclamacion_id IS NOT NULL THEN
    PERFORM bbti_nm.nm_r4_bloquear_reclamacion(NEW.nm_reclamacion_id);
  END IF;
  IF NEW.tipo_documental='NOTA_INGRESO' AND (TG_OP='INSERT' OR
    (TG_OP='UPDATE' AND OLD.tipo_documental<>'NOTA_INGRESO')) THEN
    PERFORM bbti_nm.nm_exigir(
      NEW.nm_contrato AND NEW.nm_guia_id IS NOT NULL
      AND NEW.nm_reclamacion_id IS NOT NULL
      AND EXISTS(SELECT 1 FROM bbti_nm.nm_reclamaciones_documentales r
        WHERE r.id=NEW.nm_reclamacion_id AND r.tipo='NOTA_INGRESO'
          AND r.estado='ACTIVA' AND r.cancelacion_intento IS NULL
          AND r.guia_documento_id=NEW.nm_guia_id AND r.carga_operacion_id IS NOT NULL),
      'NM_NUEVA_NI_REQUIERE_GUIA'
    );
  END IF;

  IF TG_OP='UPDATE' THEN
    IF OLD.tipo_documental<>NEW.tipo_documental AND NEW.tipo_documental='NOTA_INGRESO' THEN
      RAISE EXCEPTION 'NM_NI_REQUIERE_CREACION_EXPLICITA_RECLAMADA';
    END IF;
    PERFORM bbti_nm.nm_exigir(
      ROW(NEW.nm_contrato,NEW.nm_guia_id,NEW.nm_grupo_origen,NEW.nm_reclamacion_id)
      IS NOT DISTINCT FROM
      ROW(OLD.nm_contrato,OLD.nm_guia_id,OLD.nm_grupo_origen,OLD.nm_reclamacion_id),
      'NM_PROVENIENCIA_DOCUMENTAL_INMUTABLE'
    );

    IF OLD.nm_contrato THEN
      PERFORM bbti_nm.nm_exigir(
        NEW.tipo_documental=OLD.tipo_documental,
        'NM_TIPO_DOCUMENTAL_INMUTABLE'
      );
    END IF;
  END IF;

  IF NEW.tipo_documental IN ('OC','OS') AND NEW.estado='confirmado' THEN
    PERFORM bbti_nm.nm_exigir(
      NULLIF(btrim(NEW.numero),'') IS NOT NULL,
      'NM_PRINCIPAL_CONFIRMADO_SIN_NUMERO'
    );
  END IF;

  RETURN NEW;
END
$$;

CREATE TRIGGER nm_proteger_documento
BEFORE INSERT OR UPDATE OR DELETE ON documentos.documentos
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_proteger_documento();

CREATE FUNCTION bbti_nm.nm_proteger_relacion()
RETURNS trigger
LANGUAGE plpgsql
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF OLD.tipo_relacion='guia_ni_oc_os' THEN
      RAISE EXCEPTION 'NM_RELACION_LOGISTICA_NO_BORRABLE';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP='UPDATE' THEN
    IF OLD.tipo_relacion='guia_ni_oc_os' THEN
      PERFORM bbti_nm.nm_exigir(
        ROW(
          NEW.id,NEW.tipo_relacion,NEW.documento_origen_id,
          NEW.documento_destino_id,NEW.nm_principal_id
        ) IS NOT DISTINCT FROM ROW(
          OLD.id,OLD.tipo_relacion,OLD.documento_origen_id,
          OLD.documento_destino_id,OLD.nm_principal_id
        ),
        'NM_RELACION_IDENTIDAD_INMUTABLE'
      );
      PERFORM bbti_nm.nm_exigir(
        bbti_nm.nm_auditoria_aditiva(OLD.nm_evidencia,NEW.nm_evidencia),
        'NM_RELACION_AUDITORIA_REQUERIDA'
      );
    ELSE
      PERFORM bbti_nm.nm_exigir(
        NEW.tipo_relacion<>'guia_ni_oc_os',
        'NM_NO_REINTERPRETAR_RELACION_HISTORICA'
      );
    END IF;
  END IF;

  RETURN NEW;
END
$$;

CREATE TRIGGER nm_proteger_relacion
BEFORE INSERT OR UPDATE OR DELETE ON documentos.documento_relaciones
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_proteger_relacion();

-- ================= S04 =================
CREATE TABLE bbti_nm.t_nm_guardas_integridad (
  clase text COLLATE "C" NOT NULL CHECK (
    clase IN (
      'EXPEDIENTE','CONTENEDOR','PRINCIPAL',
      'GRUPO','DOCUMENTO','DISTRIBUCION','COMERCIAL'
    )
  ),
  llave text COLLATE "C" NOT NULL CHECK (llave<>''),
  revision bigint NOT NULL DEFAULT 0 CHECK(revision>=0),
  PRIMARY KEY(clase,llave),
  CHECK (
    (clase='DISTRIBUCION'
     AND llave ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    OR
    (clase NOT IN ('DISTRIBUCION','COMERCIAL') AND llave ~ '^[1-9][0-9]*$')
    OR (clase='COMERCIAL' AND length(llave)<=400 AND llave<>'' )
  )
);

-- Owner-rights permission delegation; never changes current_user. No functions in projection.
CREATE VIEW bbti_nm.nm_guardas_integridad WITH (security_barrier=true,security_invoker=false)
AS SELECT * FROM bbti_nm.t_nm_guardas_integridad;

CREATE TABLE bbti_nm.t_nm_validaciones_pendientes (
 transaccion xid8 NOT NULL DEFAULT pg_current_xact_id(),
 tipo char(1) NOT NULL CHECK(tipo IN ('V','R')),
 clase text COLLATE "C" NOT NULL,
 llave text COLLATE "C" NOT NULL,
 pendiente boolean NOT NULL DEFAULT true,
 PRIMARY KEY(transaccion,tipo,clase,llave),
 CHECK((transaccion=pg_current_xact_id() AND tipo IN ('V','R')
  AND clase IN ('EXPEDIENTE','CONTENEDOR','PRINCIPAL','GRUPO','DOCUMENTO','DISTRIBUCION')
  AND llave<>'' AND (tipo<>'R' OR clase='DISTRIBUCION')) IS TRUE)
);
-- Hints are disposable; mandatory final validation comes from independent constraint events.
CREATE VIEW bbti_nm.nm_validaciones_pendientes WITH (security_barrier=true,security_invoker=false)
AS SELECT * FROM bbti_nm.t_nm_validaciones_pendientes WHERE transaccion=pg_catalog.pg_current_xact_id() WITH CASCADED CHECK OPTION;

CREATE INDEX nm_cola_pendiente_idx
ON bbti_nm.t_nm_validaciones_pendientes(transaccion,tipo,clase,llave)
WHERE pendiente;

CREATE TRIGGER nm_guardas_no_destructivas
BEFORE DELETE OR TRUNCATE ON bbti_nm.t_nm_guardas_integridad
FOR EACH STATEMENT EXECUTE FUNCTION bbti_nm.nm_impedir_destructivo();

CREATE TRIGGER nm_cola_no_truncate
BEFORE TRUNCATE ON bbti_nm.t_nm_validaciones_pendientes
FOR EACH STATEMENT EXECUTE FUNCTION bbti_nm.nm_impedir_destructivo();

REVOKE ALL ON bbti_nm.t_nm_guardas_integridad,
              bbti_nm.nm_validaciones_pendientes
FROM PUBLIC;

CREATE FUNCTION bbti_nm.nm_rango_clase(p text)
RETURNS integer
LANGUAGE sql IMMUTABLE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
  SELECT CASE p
    WHEN 'COMERCIAL' THEN 0
    WHEN 'EXPEDIENTE' THEN 10
    WHEN 'CONTENEDOR' THEN 20
    WHEN 'PRINCIPAL' THEN 30
    WHEN 'GRUPO' THEN 40
    WHEN 'DOCUMENTO' THEN 50
    WHEN 'DISTRIBUCION' THEN 60
    ELSE 100
  END
$$;

CREATE FUNCTION bbti_nm.nm_tocar_guarda(
  p_clase text,p_llave text,p_modo text
) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE k bigint; r bigint;
BEGIN
  PERFORM bbti_nm.nm_exigir(
    bbti_nm.nm_rango_clase(p_clase)<100
    AND p_modo IN ('S','X') AND p_llave IS NOT NULL,
    'NM_GUARDA_INVALIDA'
  );

  IF p_clase='DISTRIBUCION' THEN
    PERFORM bbti_nm.nm_exigir(
      p_llave=(p_llave::uuid)::text,'NM_UUID_NO_CANONICO'
    );
  ELSIF p_clase<>'COMERCIAL' THEN
    PERFORM bbti_nm.nm_exigir(
      p_llave ~ '^[1-9][0-9]*$'
      AND p_llave=(p_llave::bigint)::text,
      'NM_ID_NO_CANONICO'
    );
  END IF;

  k:=hashtextextended('nm-integridad:'||p_clase||':'||p_llave,0);

  IF p_modo='X' THEN
    IF NOT pg_try_advisory_xact_lock(k) THEN
      RAISE EXCEPTION 'NM_IDENTIDAD_OCUPADA' USING ERRCODE='55P03';
    END IF;

    INSERT INTO bbti_nm.nm_guardas_integridad(clase,llave,revision)
    VALUES(p_clase,p_llave,1)
    ON CONFLICT(clase,llave)
    DO UPDATE SET revision=nm_guardas_integridad.revision+1
    RETURNING revision INTO r;
  ELSE
    IF NOT pg_try_advisory_xact_lock_shared(k) THEN
      RAISE EXCEPTION 'NM_CONTEXTO_OCUPADO' USING ERRCODE='55P03';
    END IF;

    INSERT INTO bbti_nm.nm_guardas_integridad(clase,llave,revision)
    VALUES(p_clase,p_llave,0)
    ON CONFLICT DO NOTHING;

    SELECT revision INTO r
    FROM bbti_nm.nm_guardas_integridad
    WHERE clase=p_clase AND llave=p_llave
    FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'NM_SNAPSHOT_NO_ACREDITA_GUARDA'
        USING ERRCODE='40001';
    END IF;
  END IF;
END
$$;

CREATE FUNCTION bbti_nm.nm_comercial_tocar(p_clave text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
  IF p_clave IS NULL THEN RETURN; END IF;
  PERFORM bbti_nm.nm_tocar_guarda('COMERCIAL',p_clave,'X');
END
$$;

CREATE FUNCTION bbti_nm.nm_clave_fila(j jsonb)
RETURNS text LANGUAGE sql IMMUTABLE
SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
  SELECT bbti_nm.nm_clave_comercial(j->>'cliente_abreviatura',j->>'tipo_documental',
    j->>'ruc_emisor',j->>'serie',j->>'numero')
$$;

CREATE FUNCTION bbti_nm.nm_comprobar_antecedente(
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
    WHERE d.cliente_abreviatura=split_part(p_clave,'|',1)
      AND COALESCE(d.estado,'') NOT IN ('anulado','duplicado_versionado')
      AND (p_documento IS NULL OR d.id<>p_documento)
      AND (d.clave_documental=p_clave OR bbti_nm.nm_clave_fila(to_jsonb(d))=p_clave
        OR EXISTS(SELECT 1 FROM documentos.ocr_resultados o WHERE o.documento_id=d.id
          AND o.clave_documental=p_clave
          AND o.estado IN ('pendiente_validacion','editado','confirmado','confirmado_como_version')))
  ),'NM_ANTECEDENTE_COMERCIAL_REQUIERE_RESOLUCION');
END
$$;

CREATE FUNCTION bbti_nm.nm_capturar_comercial()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE o jsonb; n jsonb; k text; ks text[]; rid uuid; did integer;
BEGIN
  o:=CASE WHEN TG_OP='INSERT' THEN '{}'::jsonb ELSE to_jsonb(OLD) END;
  n:=CASE WHEN TG_OP='DELETE' THEN '{}'::jsonb ELSE to_jsonb(NEW) END;
  IF TG_TABLE_NAME='documentos' THEN
    ks:=ARRAY[bbti_nm.nm_clave_fila(o),bbti_nm.nm_clave_fila(n),o->>'clave_documental',n->>'clave_documental'];
    did:=COALESCE((n->>'id')::integer,(o->>'id')::integer);
  ELSE
    ks:=ARRAY[o->>'clave_documental',n->>'clave_documental'];
    did:=COALESCE((n->>'documento_id')::integer,(o->>'documento_id')::integer);
  END IF;
  FOR k IN SELECT x FROM unnest(ks) x WHERE x IS NOT NULL
    AND split_part(x,'|',2) IN ('OC','OS','FACTURA','GUIA_REMISION','NOTA_INGRESO')
    GROUP BY x ORDER BY x COLLATE "C"
  LOOP
    PERFORM bbti_nm.nm_comercial_tocar(k);
  END LOOP;
  IF TG_OP<>'DELETE' THEN
    PERFORM bbti_nm.nm_exigir(NOT EXISTS(SELECT 1 FROM bbti_nm.nm_reclamaciones_documentales q
      WHERE q.documento_id=did AND q.estado IN ('ACTIVA','CONSUMIDA') AND q.identidad IS NOT NULL
      AND (CASE WHEN TG_TABLE_NAME='documentos' THEN bbti_nm.nm_clave_fila(n) ELSE n->>'clave_documental' END)
          IS DISTINCT FROM q.identidad), 'NM_IDENTIDAD_RECLAMADA_NO_CORREGIBLE_SILENCIOSAMENTE');
  END IF;
  IF TG_OP<>'DELETE' AND TG_TABLE_NAME='documentos' AND n->>'estado'='confirmado'
     AND n->>'tipo_documental' IN ('OC','OS','FACTURA','GUIA_REMISION','NOTA_INGRESO') THEN
    k:=bbti_nm.nm_clave_fila(n);
    rid:=NULLIF(n#>>'{metadata,nmReclamacionId}','')::uuid;
    IF n->>'tipo_documental'='NOTA_INGRESO' THEN rid:=(n->>'nm_reclamacion_id')::uuid; END IF;
    -- Own-candidate exclusion is deferred until file/operation linkage exists in T1.
    IF rid IS NOT NULL THEN
      PERFORM bbti_nm.nm_exigir(NOT EXISTS(SELECT 1 FROM bbti_nm.nm_reclamaciones_documentales q
        WHERE q.identidad=k AND q.estado IN ('ACTIVA','CONSUMIDA') AND q.id<>rid),
        'NM_IDENTIDAD_RECLAMADA_POR_OTRO');
    ELSE
      PERFORM bbti_nm.nm_exigir(NOT EXISTS(SELECT 1 FROM bbti_nm.nm_reclamaciones_documentales q
        WHERE q.identidad=k AND q.estado IN ('ACTIVA','CONSUMIDA') AND q.documento_id IS DISTINCT FROM did),
        'NM_IDENTIDAD_RESERVADA_ANTES_DE_MATERIALIZAR');
    END IF;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END
$$;

CREATE TRIGGER a_nm_comercial_documento
BEFORE INSERT OR UPDATE OR DELETE ON documentos.documentos
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_capturar_comercial();
CREATE TRIGGER a_nm_comercial_ocr
BEFORE INSERT OR UPDATE OR DELETE ON documentos.ocr_resultados
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_capturar_comercial();

CREATE FUNCTION bbti_nm.nm_comercial_confirmacion_final()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE d documentos.documentos%ROWTYPE; r bbti_nm.nm_reclamaciones_documentales%ROWTYPE; rid uuid;
BEGIN
  IF TG_OP='UPDATE' AND OLD.estado IS NOT DISTINCT FROM NEW.estado
    AND bbti_nm.nm_clave_fila(to_jsonb(OLD)) IS NOT DISTINCT FROM bbti_nm.nm_clave_fila(to_jsonb(NEW))
    AND OLD.metadata->>'nmReclamacionId' IS NOT DISTINCT FROM NEW.metadata->>'nmReclamacionId'
    AND OLD.nm_reclamacion_id IS NOT DISTINCT FROM NEW.nm_reclamacion_id THEN RETURN NULL; END IF;
  SELECT * INTO d FROM documentos.documentos WHERE id=NEW.id;
  IF NOT FOUND OR d.estado<>'confirmado' OR d.tipo_documental NOT IN
    ('OC','OS','FACTURA','GUIA_REMISION','NOTA_INGRESO') THEN RETURN NULL; END IF;
  PERFORM bbti_nm.nm_exigir(NOT EXISTS(SELECT 1 FROM documentos.documentos otro
    WHERE otro.id<>d.id AND otro.estado='confirmado'
      AND otro.cliente_abreviatura=d.cliente_abreviatura
      AND (otro.clave_documental=bbti_nm.nm_clave_fila(to_jsonb(d))
        OR bbti_nm.nm_clave_fila(to_jsonb(otro))=bbti_nm.nm_clave_fila(to_jsonb(d)))),
        'NM_DOS_DOCUMENTOS_CONFIRMADOS_MISMA_IDENTIDAD');
  rid:=COALESCE(d.nm_reclamacion_id,NULLIF(d.metadata->>'nmReclamacionId','')::uuid);
  IF rid IS NOT NULL THEN
    SELECT * INTO r FROM bbti_nm.nm_reclamaciones_documentales WHERE id=rid;
    PERFORM bbti_nm.nm_exigir(FOUND AND r.documento_id=d.id AND r.estado='CONSUMIDA'
      AND r.identidad=bbti_nm.nm_clave_fila(to_jsonb(d))
      AND bbti_nm.nm_documento_en_principal(d.id,r.principal_id),
      'NM_DOCUMENTO_NO_CORRESPONDE_A_RECLAMACION');
    IF r.carga_operacion_id IS NOT NULL THEN
      PERFORM bbti_nm.nm_exigir(EXISTS(SELECT 1 FROM documentos.documentos_archivos f
        JOIN documentos.carga_operaciones c ON c.id=f.carga_operacion_id
        WHERE f.documento_id=d.id AND c.id=r.carga_operacion_id
          AND c.documento_id=d.id AND c.archivo_id=f.id
          AND f.hash_sha256=c.hash_sha256 AND bbti_nm.nm_tamano_archivo_acreditado(f.id,f.documento_id,f.hash_sha256)=c.tamano_bytes),
        'NM_CANDIDATO_PROPIO_SIN_OPERACION_ARCHIVO_EXACTOS');
    END IF;
  END IF;
  RETURN NULL;
END
$$;
CREATE CONSTRAINT TRIGGER nm_comercial_final
AFTER INSERT OR UPDATE ON documentos.documentos
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION bbti_nm.nm_comercial_confirmacion_final();

-- ================= S05 =================
ALTER TABLE documentos.archivados_documentales
  ADD COLUMN nm_clase text NOT NULL DEFAULT 'CUSTODIA_CONTABLE',
  ADD COLUMN nm_contrato boolean NOT NULL DEFAULT false,
  ADD COLUMN nm_delete_autorizacion_id bigint REFERENCES core.auditoria_eventos(id) ON DELETE RESTRICT;

ALTER TABLE documentos.archivados_documentales
  ALTER COLUMN periodo_anio DROP NOT NULL,
  ALTER COLUMN periodo_mes DROP NOT NULL;

ALTER TABLE documentos.archivados_documentales
ADD CONSTRAINT nm_clase_custodia_ck CHECK (
  nm_clase IN ('CUSTODIA_CONTABLE','MAESTRO_OC_OS','MAESTRO_RECEPCION')
),
ADD CONSTRAINT nm_periodo_custodia_ck CHECK ((
  (
    nm_clase='CUSTODIA_CONTABLE'
    AND periodo_anio IS NOT NULL AND periodo_mes IS NOT NULL
  )
  OR
  (
    nm_contrato
    AND nm_clase IN ('MAESTRO_OC_OS','MAESTRO_RECEPCION')
    AND periodo_anio IS NULL AND periodo_mes IS NULL
  )
) IS TRUE);

CREATE UNIQUE INDEX nm_archivo_identidad_uq
ON documentos.documentos_archivos(id,documento_id,version,hash_sha256);

CREATE UNIQUE INDEX nm_archivado_propietario_uq
ON documentos.archivados_documentales(
  reserva_id,nas_destino,ruta_relativa,sha256,tamano_bytes
);

CREATE TABLE bbti_nm.t_distribuciones_documentales (
  control_revision bigint NOT NULL DEFAULT 0 CHECK(control_revision>=0),
  control_esperada bigint,
  generacion_esperada bigint,
  token_esperado uuid,
  id uuid PRIMARY KEY,
  archivo_id integer NOT NULL,
  documento_id integer NOT NULL,
  version integer NOT NULL CHECK(version>0),
  grupo_factura_id bigint NOT NULL
    REFERENCES documentos.grupos_factura(id) ON DELETE RESTRICT,

  empresa_codigo text NOT NULL,
  cliente_destino_id integer NOT NULL
    REFERENCES core.clientes_destino(id) ON DELETE RESTRICT,
  expediente_id bigint NOT NULL
    REFERENCES documentos.expedientes(id) ON DELETE RESTRICT,

  periodo_anio integer NOT NULL CHECK(periodo_anio BETWEEN 1900 AND 9999),
  periodo_mes integer NOT NULL CHECK(periodo_mes BETWEEN 1 AND 12),

  modalidad text NOT NULL CHECK(modalidad IN ('COPIA','DIRECTA')),
  origen jsonb NOT NULL CHECK(jsonb_typeof(origen)='object'),
  origen_archivado_uuid uuid
    REFERENCES documentos.archivados_documentales(reserva_id)
    ON DELETE RESTRICT,

  destino_id uuid NOT NULL,
  nas_destino text NOT NULL CHECK(btrim(nas_destino)<>''),
  ruta_relativa text NOT NULL,
  sha256 varchar(64) NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'),
  tamano_bytes bigint NOT NULL CHECK(tamano_bytes>0),

  justificaciones jsonb NOT NULL CHECK(jsonb_typeof(justificaciones)='array'),
  deseada boolean NOT NULL,

  nas_estado text NOT NULL DEFAULT 'PENDIENTE'
    CHECK(nas_estado IN ('PENDIENTE','VERIFICADO','AUSENTE','INCIERTO')),
  nas_prueba jsonb,

  trabajo_estado text NOT NULL DEFAULT 'PENDIENTE'
    CHECK(trabajo_estado IN (
      'PENDIENTE','PROCESANDO','REINTENTABLE','BLOQUEADO','COMPLETADO'
    )),
  operacion text CHECK(operacion IN (
    'PUBLICAR','VERIFICAR','RETIRAR','CONCILIAR'
  )),
  lease_token uuid,
  lease_hasta timestamptz,
  generacion bigint NOT NULL DEFAULT 0 CHECK(generacion>=0),

  intento_id uuid,
  intento_operacion text CHECK(intento_operacion IN ('PUBLICAR','RETIRAR')),
  intento_generacion bigint,
  intento_abierto boolean NOT NULL DEFAULT false,
  intento_en timestamptz,
  staging_relativa text,
  respuesta jsonb,
  quiescencia jsonb,
  ausencia_prueba jsonb,
  retirada_acreditada_en timestamptz,
  autorizacion_retiro jsonb,

  ultimo_error_codigo text,
  evidencia jsonb NOT NULL CHECK(
    jsonb_typeof(evidencia)='array' AND jsonb_array_length(evidencia)>0
  ),
  creado_en timestamptz NOT NULL DEFAULT clock_timestamp(),
  actualizado_en timestamptz NOT NULL DEFAULT clock_timestamp(),

  FOREIGN KEY(archivo_id,documento_id,version,sha256)
    REFERENCES documentos.documentos_archivos(id,documento_id,version,hash_sha256)
    ON DELETE RESTRICT,

  UNIQUE(id,nas_destino,ruta_relativa,sha256,tamano_bytes),
  UNIQUE(grupo_factura_id,archivo_id,periodo_anio,periodo_mes,nas_destino),

  CHECK (
    (modalidad='COPIA' AND destino_id=id)
    OR
    (modalidad='DIRECTA'
     AND origen_archivado_uuid IS NOT NULL
     AND destino_id=origen_archivado_uuid)
  ),

  CHECK ((
    (trabajo_estado='PROCESANDO'
     AND operacion IS NOT NULL
     AND lease_token IS NOT NULL
     AND lease_hasta IS NOT NULL AND isfinite(lease_hasta))
    OR
    (trabajo_estado<>'PROCESANDO'
     AND operacion IS NULL AND lease_token IS NULL AND lease_hasta IS NULL)
  ) IS TRUE),

  CHECK ((
    (intento_id IS NULL
     AND intento_operacion IS NULL AND intento_generacion IS NULL
     AND intento_en IS NULL AND staging_relativa IS NULL
     AND NOT intento_abierto)
    OR
    (intento_id IS NOT NULL AND intento_operacion IS NOT NULL
     AND intento_generacion IS NOT NULL
     AND intento_generacion BETWEEN 0 AND generacion
     AND intento_en IS NOT NULL AND isfinite(intento_en)
     AND staging_relativa IS NOT NULL)
  ) IS TRUE),

  CHECK (
    modalidad='COPIA'
    OR (
      intento_id IS NULL AND intento_operacion IS NULL
      AND staging_relativa IS NULL AND NOT intento_abierto
      AND retirada_acreditada_en IS NULL
    )
  ),

  CHECK (
    nas_estado<>'VERIFICADO'
    OR (
      nas_prueba IS NOT NULL
      AND nas_prueba @> jsonb_build_object(
        'destino',nas_destino,'ruta',ruta_relativa,
        'archivoId',archivo_id,'version',version,
        'sha256',sha256,'bytes',tamano_bytes,
        'lecturaIndependiente',true
      )
    )
  ),

  CHECK (
    modalidad='DIRECTA' OR trabajo_estado<>'COMPLETADO'
    OR (
      NOT intento_abierto
      AND (
        (deseada AND nas_estado='VERIFICADO')
        OR
        (NOT deseada AND
          (modalidad='DIRECTA' OR nas_estado='AUSENTE'))
      )
    )
  )
);

-- Owner-rights permission delegation; never changes current_user. No functions in projection.
CREATE VIEW bbti_nm.distribuciones_documentales WITH (security_barrier=true,security_invoker=false)
AS SELECT * FROM bbti_nm.t_distribuciones_documentales;

ALTER TABLE bbti_nm.t_distribuciones_documentales ADD CONSTRAINT nm_directa_logica_ck CHECK(
 modalidad='COPIA' OR (trabajo_estado='COMPLETADO' AND nas_estado='PENDIENTE'
 AND nas_prueba IS NULL AND operacion IS NULL AND lease_token IS NULL AND lease_hasta IS NULL
 AND intento_id IS NULL AND respuesta IS NULL AND quiescencia IS NULL AND ausencia_prueba IS NULL
 AND retirada_acreditada_en IS NULL));

CREATE INDEX nm_distribucion_pendiente_idx
ON bbti_nm.t_distribuciones_documentales(
  empresa_codigo,cliente_destino_id,expediente_id,id
)
WHERE trabajo_estado<>'COMPLETADO';

-- ================= S06 =================
CREATE TABLE bbti_nm.t_destinos_fisicos_documentales (
  id uuid PRIMARY KEY,
  propietario_tipo text NOT NULL
    CHECK(propietario_tipo IN ('ARCHIVADO','DISTRIBUCION')),
  archivado_propietario uuid,
  distribucion_propietario uuid,

  nas_destino text NOT NULL CHECK(btrim(nas_destino)<>''),
  ruta_original text NOT NULL,
  ruta_normalizada text COLLATE "C"
    GENERATED ALWAYS AS (
      bbti_nm.nm_normalizar_ruta(ruta_original)
    ) STORED,
  sha256 varchar(64) NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'),
  tamano_bytes bigint NOT NULL CHECK(tamano_bytes>0),
  creado_en timestamptz NOT NULL DEFAULT clock_timestamp(),

  UNIQUE(nas_destino,ruta_normalizada),

  CHECK ((
    (propietario_tipo='ARCHIVADO'
     AND archivado_propietario=id
     AND distribucion_propietario IS NULL)
    OR
    (propietario_tipo='DISTRIBUCION'
     AND distribucion_propietario=id
     AND archivado_propietario IS NULL)
  ) IS TRUE),

  FOREIGN KEY(
    archivado_propietario,nas_destino,ruta_original,sha256,tamano_bytes
  )
  REFERENCES documentos.archivados_documentales(
    reserva_id,nas_destino,ruta_relativa,sha256,tamano_bytes
  )
  ON DELETE RESTRICT,

  FOREIGN KEY(
    distribucion_propietario,nas_destino,ruta_original,sha256,tamano_bytes
  )
  REFERENCES bbti_nm.t_distribuciones_documentales(
    id,nas_destino,ruta_relativa,sha256,tamano_bytes
  )
  ON DELETE RESTRICT
);

-- Owner-rights permission delegation; never changes current_user. No functions in projection.
CREATE VIEW bbti_nm.destinos_fisicos_documentales WITH (security_barrier=true,security_invoker=false)
AS SELECT * FROM bbti_nm.t_destinos_fisicos_documentales;

CREATE TRIGGER nm_destino_permanente
BEFORE UPDATE OR DELETE OR TRUNCATE
ON bbti_nm.t_destinos_fisicos_documentales
FOR EACH STATEMENT EXECUTE FUNCTION bbti_nm.nm_impedir_destructivo();

CREATE FUNCTION bbti_nm.nm_reservar_destino(
  p_id uuid,p_tipo text,p_destino text,p_ruta text,p_sha text,p_bytes bigint
) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE r bbti_nm.destinos_fisicos_documentales%ROWTYPE;
BEGIN
  PERFORM bbti_nm.nm_normalizar_ruta(p_ruta);

  PERFORM bbti_nm.nm_exigir(
    p_id IS NOT NULL
    AND p_tipo IN ('ARCHIVADO','DISTRIBUCION'),
    'NM_PROPIETARIO_INVALIDO'
  );

  INSERT INTO bbti_nm.destinos_fisicos_documentales(
    id,propietario_tipo,archivado_propietario,distribucion_propietario,
    nas_destino,ruta_original,sha256,tamano_bytes
  )
  VALUES(
    p_id,p_tipo,
    CASE WHEN p_tipo='ARCHIVADO' THEN p_id END,
    CASE WHEN p_tipo='DISTRIBUCION' THEN p_id END,
    p_destino,p_ruta,p_sha,p_bytes
  )
  ON CONFLICT DO NOTHING;

  SELECT * INTO r
  FROM bbti_nm.destinos_fisicos_documentales
  WHERE id=p_id;

  IF NOT FOUND THEN
    IF EXISTS (
      SELECT 1 FROM bbti_nm.destinos_fisicos_documentales
      WHERE nas_destino=p_destino
        AND ruta_normalizada=bbti_nm.nm_normalizar_ruta(p_ruta)
    ) THEN
      RAISE EXCEPTION 'NM_DESTINO_PERTENECE_A_OTRA_IDENTIDAD'
        USING ERRCODE='23505';
    END IF;
    RAISE EXCEPTION 'NM_DESTINO_NO_VISIBLE_EN_SNAPSHOT'
      USING ERRCODE='40001';
  END IF;

  PERFORM bbti_nm.nm_exigir(
    ROW(r.propietario_tipo,r.nas_destino,r.ruta_original,r.sha256,r.tamano_bytes)
    IS NOT DISTINCT FROM
    ROW(p_tipo,p_destino,p_ruta,p_sha,p_bytes),
    'NM_REPLAY_FISICO_INCOMPATIBLE'
  );
END
$$;

CREATE FUNCTION bbti_nm.nm_registrar_propietario()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE a documentos.archivados_documentales%ROWTYPE;
BEGIN
  IF TG_TABLE_NAME='archivados_documentales' THEN
    PERFORM bbti_nm.nm_reservar_destino(
      NEW.reserva_id,'ARCHIVADO',NEW.nas_destino,
      NEW.ruta_relativa,NEW.sha256,NEW.tamano_bytes
    );

  ELSIF NEW.modalidad='COPIA' THEN
    PERFORM bbti_nm.nm_reservar_destino(
      NEW.id,'DISTRIBUCION',NEW.nas_destino,
      NEW.ruta_relativa,NEW.sha256,NEW.tamano_bytes
    );

  ELSE
    SELECT * INTO a FROM documentos.archivados_documentales
    WHERE reserva_id=NEW.origen_archivado_uuid;

    PERFORM bbti_nm.nm_exigir(
      FOUND
      AND ROW(
        a.archivo_id,a.documento_id,a.version,
        a.empresa_codigo,a.cliente_destino_id,a.expediente_id,
        a.periodo_anio,a.periodo_mes,a.nm_clase,
        a.nas_destino,a.ruta_relativa,a.sha256,a.tamano_bytes
      ) IS NOT DISTINCT FROM ROW(
        NEW.archivo_id,NEW.documento_id,NEW.version,
        NEW.empresa_codigo,NEW.cliente_destino_id,NEW.expediente_id,
        NEW.periodo_anio,NEW.periodo_mes,'CUSTODIA_CONTABLE'::text,
        NEW.nas_destino,NEW.ruta_relativa,NEW.sha256,NEW.tamano_bytes
      )
      AND EXISTS (
        SELECT 1 FROM bbti_nm.destinos_fisicos_documentales r
        WHERE r.id=a.reserva_id AND r.propietario_tipo='ARCHIVADO'
      ),
      'NM_DIRECTA_NO_ES_LA_CUSTODIA_ORIGINAL'
    );
  END IF;

  RETURN NULL;
END
$$;

CREATE TRIGGER a_nm_propietario_archivado
AFTER INSERT ON documentos.archivados_documentales
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_registrar_propietario();

CREATE TRIGGER a_nm_propietario_distribucion
AFTER INSERT ON bbti_nm.t_distribuciones_documentales
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_registrar_propietario();

-- Incorporación exclusivamente de metadatos.
-- Una colisión aborta; nunca se adopta por coincidencia de hash.
DO $$
DECLARE a record;
BEGIN
  FOR a IN
    SELECT reserva_id,nas_destino,ruta_relativa,sha256,tamano_bytes
    FROM documentos.archivados_documentales
    ORDER BY reserva_id
  LOOP
    PERFORM bbti_nm.nm_reservar_destino(
      a.reserva_id,'ARCHIVADO',a.nas_destino,
      a.ruta_relativa,a.sha256,a.tamano_bytes
    );
  END LOOP;
END
$$;


-- ================= S07 =================
CREATE FUNCTION bbti_nm.nm_nombre(
  p_documento integer,p_grupo bigint,p_version integer,p_extension text
) RETURNS text
LANGUAGE plpgsql VOLATILE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE
  d documentos.documentos%ROWTYPE;
  p documentos.documentos%ROWTYPE;
  base text;
  datos jsonb;
  banco text;
  operacion text;
BEGIN
  SELECT * INTO d FROM documentos.documentos WHERE id=p_documento;
  PERFORM bbti_nm.nm_exigir(
    FOUND AND p_version>0 AND p_extension IN ('pdf','png','jpg'),
    'NM_NOMBRE_IDENTIDAD_INVALIDA'
  );

  SELECT pd.* INTO p
  FROM documentos.grupos_factura g
  JOIN documentos.documentos_operativos_principales pr
    ON pr.id=g.documento_operativo_principal_id
  JOIN documentos.documentos pd ON pd.id=pr.documento_id
  WHERE g.id=p_grupo AND pr.tipo_principal IN ('OC','OS');

  PERFORM bbti_nm.nm_exigir(
    FOUND AND p.numero ~ '^[0-9]{1,30}$',
    'NM_NOMBRE_PRINCIPAL_INCOMPLETO'
  );

  base:=p.tipo_documental||'_'||p.numero||'_'||p_grupo::text;

  IF d.tipo_documental IN ('OC','OS') THEN
    PERFORM bbti_nm.nm_exigir(
      d.id=p.id,'NM_PRINCIPAL_DISTRIBUCION_INCOMPATIBLE'
    );

  ELSIF d.tipo_documental IN ('FACTURA','GUIA_REMISION') THEN
    PERFORM bbti_nm.nm_exigir(
      d.serie ~ '^[A-Z0-9]+([-_][A-Z0-9]+)*$'
      AND length(d.serie)<=80
      AND d.numero ~ '^[0-9]{1,30}$'
      AND d.ruc_emisor ~ '^[0-9]{11}$',
      'NM_IDENTIDAD_FISCAL_INCOMPLETA'
    );
    base:=base||'__'||
      CASE WHEN d.tipo_documental='FACTURA' THEN 'FACTURA' ELSE 'GUIA' END
      ||'_'||d.serie||'-'||d.numero||'_'||d.ruc_emisor;

  ELSIF d.tipo_documental='NOTA_INGRESO' THEN
    PERFORM bbti_nm.nm_exigir(
      d.numero ~ '^[0-9]{1,30}$' AND p_version=1,
      'NM_NI_IDENTIDAD_O_VERSION_INVALIDA'
    );
    base:=base||'__NOTA_INGRESO_'||d.numero;

  ELSIF d.tipo_documental IN (
    'TRANSFERENCIA','PAGO_TRANSFERENCIA','DETRACCION','PAGO_DETRACCION'
  ) THEN
    datos:=COALESCE(d.metadata,'{}'::jsonb)
      ||COALESCE(d.metadata->'metadata','{}'::jsonb);
    banco:=regexp_replace(
      upper(btrim(datos->>'banco')),'[[:space:]]+','_','g'
    );
    operacion:=btrim(datos->>'numeroOperacion');

    PERFORM bbti_nm.nm_exigir(
      banco ~ '^[A-Z0-9]+([-_][A-Z0-9]+)*$' AND length(banco)<=80
      AND operacion ~ '^[A-Z0-9]+([-_,][A-Z0-9]+)*$'
      AND length(operacion)<=80,
      'NM_IDENTIDAD_BANCARIA_INCOMPLETA'
    );

    base:=base||'__'||
      CASE WHEN d.tipo_documental IN ('TRANSFERENCIA','PAGO_TRANSFERENCIA')
        THEN 'TRANSFERENCIA' ELSE 'DETRACCION' END
      ||'_'||banco||'_'||operacion;
  ELSE
    RAISE EXCEPTION 'NM_VARIANTE_SIN_REGLA_APROBADA';
  END IF;

  RETURN base||
    CASE WHEN p_version>1 THEN '__V'||p_version::text ELSE '' END
    ||'.'||p_extension;
END
$$;

CREATE FUNCTION bbti_nm.nm_ruta_contable(
  p_documento integer,p_grupo bigint,p_version integer,p_extension text
) RETURNS text
LANGUAGE plpgsql VOLATILE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE empresa text; fecha date; r text;
BEGIN
  SELECT c.empresa_codigo,f.fecha_emision INTO empresa,fecha
  FROM documentos.grupos_factura g
  JOIN documentos.documentos_operativos_principales p
    ON p.id=g.documento_operativo_principal_id
  JOIN documentos.contenedores_operativos c ON c.id=p.contenedor_operativo_id
  JOIN documentos.documentos f ON f.id=g.factura_documento_id
  WHERE g.id=p_grupo AND g.origen_obligacion='FACTURA'
    AND p.tipo_principal IN ('OC','OS')
    AND f.tipo_documental='FACTURA' AND f.estado='confirmado';

  PERFORM bbti_nm.nm_exigir(
    empresa IS NOT NULL AND fecha IS NOT NULL,
    'NM_PERIODO_FACTURA_NO_ACREDITADO'
  );

  r:='documentos/'||to_char(fecha,'YYYY/MM')||'/'||empresa||'/'||
     bbti_nm.nm_nombre(p_documento,p_grupo,p_version,p_extension);
  PERFORM bbti_nm.nm_normalizar_ruta(r);
  RETURN r;
END
$$;

CREATE FUNCTION bbti_nm.nm_ruta_maestra(
  p_documento integer,p_version integer,p_extension text
) RETURNS text
LANGUAGE plpgsql VOLATILE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE d documentos.documentos%ROWTYPE; r text;
BEGIN
  SELECT * INTO d FROM documentos.documentos WHERE id=p_documento;
  PERFORM bbti_nm.nm_exigir(
    FOUND AND d.nm_contrato AND p_version>0
    AND p_extension IN ('pdf','png','jpg'),
    'NM_MAESTRO_IDENTIDAD_INVALIDA'
  );

  IF d.tipo_documental IN ('OC','OS') THEN
    PERFORM bbti_nm.nm_exigir(
      d.numero ~ '^[0-9]{1,30}$','NM_NUMERO_MAESTRO_INVALIDO'
    );
    r:='documentos/OC_OS/'||d.cliente_abreviatura||'/'||
       d.tipo_documental||'_'||d.numero||
       CASE WHEN p_version>1 THEN '__V'||p_version::text ELSE '' END
       ||'.'||p_extension;
  ELSE
    PERFORM bbti_nm.nm_exigir(
      d.tipo_documental IN ('GUIA_REMISION','NOTA_INGRESO')
      AND d.nm_grupo_origen IS NOT NULL,
      'NM_RECEPCION_ORIGEN_NO_ACREDITADO'
    );
    r:='documentos/RECEPCIONES/'||d.cliente_abreviatura||'/'||
       bbti_nm.nm_nombre(
         d.id,d.nm_grupo_origen,p_version,p_extension
       );
  END IF;

  PERFORM bbti_nm.nm_normalizar_ruta(r);
  RETURN r;
END
$$;

CREATE VIEW bbti_nm.nm_vinculos_efectivos AS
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
  AND p.tipo_principal IN ('OC','OS');

CREATE FUNCTION bbti_nm.nm_justificaciones(
  p_grupo bigint,p_documento integer,p_anio integer,p_mes integer
) RETURNS jsonb
LANGUAGE sql VOLATILE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
  SELECT COALESCE(jsonb_agg(to_jsonb(v.j) ORDER BY v.j),'[]'::jsonb)
  FROM (
    SELECT DISTINCT x.justificacion j
    FROM bbti_nm.nm_vinculos_efectivos x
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


-- ================= S08 =================
CREATE FUNCTION bbti_nm.nm_validar_grupo(p_id bigint)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE g documentos.grupos_factura%ROWTYPE; f documentos.documentos%ROWTYPE;
  r bbti_nm.nm_reclamaciones_documentales%ROWTYPE; c jsonb;
BEGIN
  SELECT * INTO g FROM documentos.grupos_factura WHERE id=p_id;
  IF NOT FOUND THEN RETURN; END IF;
  IF g.origen_obligacion='ORDEN_PAGO' THEN RETURN; END IF;
  IF g.nm_apertura_clave IS NULL THEN RETURN; END IF;
  c:=bbti_nm.nm_contexto(g.documento_operativo_principal_id);
  PERFORM bbti_nm.nm_exigir(c IS NOT NULL AND g.nm_apertura_contexto @> c,
    'NM_APERTURA_CONTEXTO_INCOMPATIBLE');
  IF g.nm_fase IN ('RESERVADA','SIN_FACTURA') THEN
    PERFORM bbti_nm.nm_exigir(NOT EXISTS(SELECT 1 FROM documentos.obligaciones_snapshot s
      WHERE s.grupo_factura_id=g.id)
      AND NOT EXISTS(SELECT 1 FROM bbti_nm.nm_reclamaciones_documentales q
        WHERE q.grupo_factura_id=g.id AND q.estado='CONSUMIDA')
      AND NOT EXISTS(SELECT 1 FROM documentos.grupo_factura_documentos m
        JOIN documentos.documentos d ON d.id=m.documento_id
        WHERE m.grupo_factura_id=g.id AND m.estado='activo'
        AND (d.tipo_documental IN ('TRANSFERENCIA','PAGO_TRANSFERENCIA','DETRACCION','PAGO_DETRACCION')
          OR m.tipo_relacion IN ('adjunto_transferencia','adjunto_detraccion','adjunto_pago','sustento_pago'))),
      'NM_FINANZAS_REQUIERE_FACTURA_CONFIRMADA');
  END IF;
  IF g.nm_fase='RESERVADA' THEN
    PERFORM bbti_nm.nm_exigir(NOT EXISTS(SELECT 1 FROM documentos.grupo_factura_documentos m
      WHERE m.grupo_factura_id=g.id AND m.estado='activo'),'NM_RECEPCION_REQUIERE_SIN_FACTURA');
  END IF;
  IF g.nm_fase='CON_FACTURA' THEN
    SELECT * INTO f FROM documentos.documentos WHERE id=g.factura_documento_id;
    PERFORM bbti_nm.nm_exigir(FOUND AND f.tipo_documental='FACTURA' AND f.estado='confirmado'
      AND f.fecha_emision IS NOT NULL AND bbti_nm.nm_documento_en_principal(f.id,g.documento_operativo_principal_id),
      'NM_FUNDADORA_INCOMPATIBLE');
    SELECT * INTO r FROM bbti_nm.nm_reclamaciones_documentales q
      WHERE q.tipo='FACTURA' AND q.grupo_factura_id=g.id AND q.estado='CONSUMIDA';
    PERFORM bbti_nm.nm_exigir(FOUND AND r.documento_id=f.id AND r.principal_id=g.documento_operativo_principal_id
      AND r.identidad=bbti_nm.nm_clave_fila(to_jsonb(f)) AND r.contexto @> c
      AND EXISTS(SELECT 1 FROM documentos.obligaciones_snapshot s WHERE s.grupo_factura_id=g.id),
      'NM_FUNDADORA_CONSUMO_SNAPSHOT_NO_ATOMICOS');
    IF r.carga_operacion_id IS NOT NULL THEN
      PERFORM bbti_nm.nm_exigir(EXISTS(SELECT 1 FROM documentos.carga_operaciones o
        JOIN documentos.documentos_archivos a ON a.id=o.archivo_id AND a.carga_operacion_id=o.id
        WHERE o.id=r.carga_operacion_id AND o.documento_id=f.id AND a.documento_id=f.id
          AND a.hash_sha256=o.hash_sha256 AND bbti_nm.nm_tamano_archivo_acreditado(a.id,a.documento_id,a.hash_sha256)=o.tamano_bytes
          AND o.empresa_codigo=c->>'empresa' AND o.cliente_destino_id=(c->>'clienteId')::integer),
        'NM_FUNDADORA_CARGA_ARCHIVO_DIFERENTES');
    END IF;
  END IF;
END
$$;

CREATE FUNCTION bbti_nm.nm_validar_documento(p_id integer)
RETURNS void
LANGUAGE plpgsql VOLATILE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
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
          SELECT 1 FROM documentos.documento_relaciones r
          WHERE r.tipo_relacion='guia_ni_oc_os' AND r.nm_activa
            AND r.documento_origen_id=d.nm_guia_id
            AND r.documento_destino_id=d.id
        ),
        'NM_NI_CONFIRMADA_SIN_RELACION_EXPLICITA'
      );
    END IF;
  END IF;
END
$$;

CREATE FUNCTION bbti_nm.nm_validar_distribucion(p_id uuid)
RETURNS void
LANGUAGE plpgsql VOLATILE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE
  x bbti_nm.distribuciones_documentales%ROWTYPE;
  a documentos.archivados_documentales%ROWTYPE;
  f documentos.documentos_archivos%ROWTYPE;
  d documentos.documentos%ROWTYPE;
  g documentos.grupos_factura%ROWTYPE;
  c jsonb;
  ext text;
BEGIN
  SELECT * INTO x FROM bbti_nm.distribuciones_documentales WHERE id=p_id;
  IF NOT FOUND THEN RETURN; END IF;

  SELECT * INTO g FROM documentos.grupos_factura WHERE id=x.grupo_factura_id;
  SELECT * INTO d FROM documentos.documentos WHERE id=x.documento_id;
  SELECT * INTO f FROM documentos.documentos_archivos WHERE id=x.archivo_id;
  c:=bbti_nm.nm_contexto(g.documento_operativo_principal_id);
  ext:=substring(x.ruta_relativa FROM '\.(pdf|png|jpg)$');

  PERFORM bbti_nm.nm_exigir(
    c IS NOT NULL AND g.origen_obligacion='FACTURA'
    AND x.empresa_codigo=c->>'empresa'
    AND x.cliente_destino_id=(c->>'clienteId')::integer
    AND x.expediente_id=(c->>'expedienteId')::bigint
    AND bbti_nm.nm_documento_en_principal(
      x.documento_id,g.documento_operativo_principal_id
    )
    AND f.documento_id=x.documento_id AND f.version=x.version
    AND f.hash_sha256=x.sha256 AND bbti_nm.nm_tamano_archivo_acreditado(f.id,f.documento_id,f.hash_sha256)=x.tamano_bytes
    AND f.empresa_codigo=x.empresa_codigo
    AND f.cliente_destino_id=x.cliente_destino_id
    AND f.expediente_id=x.expediente_id
    AND EXISTS (
      SELECT 1 FROM documentos.documentos factura
      WHERE factura.id=g.factura_documento_id
        AND factura.estado='confirmado' AND factura.tipo_documental='FACTURA'
        AND extract(year FROM factura.fecha_emision)::integer=x.periodo_anio
        AND extract(month FROM factura.fecha_emision)::integer=x.periodo_mes
    )
    AND x.ruta_relativa=bbti_nm.nm_ruta_contable(
      x.documento_id,x.grupo_factura_id,x.version,ext
    ),
    'NM_DISTRIBUCION_IDENTIDAD_CONTEXTO_PERIODO_RUTA'
  );

  PERFORM bbti_nm.nm_exigir(
    EXISTS (
      SELECT 1 FROM bbti_nm.destinos_fisicos_documentales r
      WHERE r.id=x.destino_id
        AND r.nas_destino=x.nas_destino
        AND r.ruta_original=x.ruta_relativa
        AND r.sha256=x.sha256 AND r.tamano_bytes=x.tamano_bytes
        AND r.propietario_tipo=
          CASE WHEN x.modalidad='COPIA' THEN 'DISTRIBUCION' ELSE 'ARCHIVADO' END
    ),
    'NM_DISTRIBUCION_SIN_PROPIEDAD_FISICA_EXACTA'
  );

  IF x.origen_archivado_uuid IS NOT NULL THEN
    SELECT * INTO a FROM documentos.archivados_documentales
    WHERE reserva_id=x.origen_archivado_uuid;

    PERFORM bbti_nm.nm_exigir(
      FOUND AND a.confirmado_en IS NOT NULL
      AND ROW(
        a.archivo_id,a.documento_id,a.version,a.empresa_codigo,
        a.cliente_destino_id,a.expediente_id,a.sha256,a.tamano_bytes
      ) IS NOT DISTINCT FROM ROW(
        x.archivo_id,x.documento_id,x.version,x.empresa_codigo,
        x.cliente_destino_id,x.expediente_id,x.sha256,x.tamano_bytes
      ),
      'NM_FUENTE_ARCHIVADA_INCOMPATIBLE'
    );
  ELSE
    PERFORM bbti_nm.nm_exigir(
      x.modalidad='COPIA' AND NOT d.nm_contrato
      AND x.origen @> jsonb_build_object(
        'tipo','HISTORICO_VERIFICADO',
        'provider',f.storage_provider,
        'bucket',f.storage_bucket,
        'key',f.storage_key,
        'sha256',x.sha256,'bytes',x.tamano_bytes
      )
      AND NULLIF(x.origen->>'evidenciaId','') IS NOT NULL
      AND isfinite((x.origen->>'verificadoEn')::timestamptz),
      'NM_HISTORICO_SIN_FUENTE_ACREDITADA'
    );
  END IF;

  IF x.modalidad='DIRECTA' THEN
    PERFORM bbti_nm.nm_exigir(
      d.tipo_documental IN (
        'FACTURA','TRANSFERENCIA','PAGO_TRANSFERENCIA',
        'DETRACCION','PAGO_DETRACCION'
      )
      AND a.nm_clase='CUSTODIA_CONTABLE'
      AND ROW(
        a.periodo_anio,a.periodo_mes,a.nas_destino,a.ruta_relativa
      ) IS NOT DISTINCT FROM ROW(
        x.periodo_anio,x.periodo_mes,x.nas_destino,x.ruta_relativa
      )
      AND x.destino_id=a.reserva_id,
      'NM_DIRECTA_CLASE_PERIODO_DESTINO_INCOMPATIBLE'
    );
  ELSE
    PERFORM bbti_nm.nm_exigir(
      d.tipo_documental IN ('OC','OS','GUIA_REMISION','NOTA_INGRESO'),
      'NM_COPIA_TIPO_NO_AUTORIZADO'
    );

    IF d.nm_contrato THEN
      PERFORM bbti_nm.nm_exigir(
        a.reserva_id IS NOT NULL
        AND a.nm_contrato
        AND a.nm_clase=CASE
          WHEN d.tipo_documental IN ('OC','OS') THEN 'MAESTRO_OC_OS'
          ELSE 'MAESTRO_RECEPCION' END,
        'NM_COPIA_NUEVA_SIN_MAESTRO'
      );
    END IF;
  END IF;
END
$$;

-- ================= S09 =================
CREATE FUNCTION bbti_nm.nm_proteger_archivado()
RETURNS trigger
LANGUAGE plpgsql
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE d documentos.documentos%ROWTYPE; ext text;
BEGIN
  IF TG_OP='UPDATE' THEN
    PERFORM bbti_nm.nm_exigir(
      ROW(NEW.nm_clase,NEW.nm_contrato)
      IS NOT DISTINCT FROM ROW(OLD.nm_clase,OLD.nm_contrato),
      'NM_CLASE_CUSTODIA_INMUTABLE'
    );
  END IF;

  IF TG_OP='UPDATE' AND OLD.eliminacion_intento_id IS NOT NULL
     AND NEW.eliminacion_intento_id IS NOT DISTINCT FROM OLD.eliminacion_intento_id THEN
    PERFORM bbti_nm.nm_exigir(NEW.nm_delete_autorizacion_id IS NOT DISTINCT FROM OLD.nm_delete_autorizacion_id,
      'NM_AUTORIZACION_CLASE_POR_INTENTO_INMUTABLE');
  END IF;
  IF NEW.nm_clase IN ('MAESTRO_OC_OS','MAESTRO_RECEPCION') AND NEW.r2_estado IN (
    'ELIMINACION_INICIADA','ELIMINACION_INCIERTA','ELIMINADO_ACREDITADO') THEN
    PERFORM bbti_nm.nm_exigir(EXISTS(SELECT 1 FROM core.auditoria_eventos e
      WHERE e.id=NEW.nm_delete_autorizacion_id AND e.accion='NM_DELETE_CLASE_AUTORIZADO'
        AND e.entidad_id=NEW.reserva_id::text AND e.empresa_codigo=NEW.empresa_codigo
        AND e.despues @> jsonb_build_object('clase',NEW.nm_clase,'reservaId',NEW.reserva_id,
          'archivoId',NEW.archivo_id,'version',NEW.version,'clienteId',NEW.cliente_destino_id,
          'cuenta',NEW.r2_cuenta,'bucket',NEW.r2_bucket,'key',NEW.r2_key,'sha256',NEW.sha256,
          'bytes',NEW.tamano_bytes,'permitido',true)
        AND NULLIF(e.despues->>'decisionId','') IS NOT NULL),
      'NM_DELETE_NUEVA_CLASE_NO_AUTORIZADO');
  END IF;

  IF NEW.nm_contrato AND NEW.confirmado_en IS NOT NULL THEN
    SELECT * INTO d FROM documentos.documentos WHERE id=NEW.documento_id;
    ext:=substring(NEW.ruta_relativa FROM '\.(pdf|png|jpg)$');

    IF NEW.nm_clase IN ('MAESTRO_OC_OS','MAESTRO_RECEPCION') THEN
      PERFORM bbti_nm.nm_exigir(
        FOUND AND d.nm_contrato
        AND NEW.ruta_relativa=bbti_nm.nm_ruta_maestra(
          NEW.documento_id,NEW.version,ext
        )
        AND NEW.r2_key=NEW.ruta_relativa
        AND (
          (NEW.nm_clase='MAESTRO_OC_OS' AND d.tipo_documental IN ('OC','OS'))
          OR
          (NEW.nm_clase='MAESTRO_RECEPCION'
            AND d.tipo_documental IN ('GUIA_REMISION','NOTA_INGRESO'))
        ),
        'NM_MAESTRO_RUTA_O_TIPO_INCOMPATIBLE'
      );
    ELSE
      PERFORM bbti_nm.nm_exigir(
        NEW.contexto->>'grupoFacturaId' IS NOT NULL
        AND NEW.ruta_relativa=bbti_nm.nm_ruta_contable(
          NEW.documento_id,
          (NEW.contexto->>'grupoFacturaId')::bigint,
          NEW.version,ext
        )
        AND NEW.r2_key=NEW.ruta_relativa,
        'NM_CUSTODIA_CONTABLE_RUTA_INCOMPATIBLE'
      );
    END IF;
  END IF;

  RETURN NEW;
END
$$;

CREATE TRIGGER nm_proteger_archivado
BEFORE INSERT OR UPDATE ON documentos.archivados_documentales
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_proteger_archivado();

CREATE FUNCTION bbti_nm.nm_proteger_archivo()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE tipo text;
BEGIN
  IF TG_OP='UPDATE' AND ROW(
    NEW.documento_id,NEW.version,NEW.hash_sha256
  ) IS NOT DISTINCT FROM ROW(
    OLD.documento_id,OLD.version,OLD.hash_sha256
  ) THEN
    RETURN NEW;
  END IF;

  IF NEW.documento_id IS NULL THEN RETURN NEW; END IF;
  PERFORM bbti_nm.nm_tocar_guarda(
    'DOCUMENTO',NEW.documento_id::text,'X'
  );

  SELECT tipo_documental INTO tipo
  FROM documentos.documentos WHERE id=NEW.documento_id;

  IF tipo='NOTA_INGRESO' THEN
    PERFORM bbti_nm.nm_exigir(
      TG_OP='INSERT' AND NEW.version=1
      AND NOT EXISTS (
        SELECT 1 FROM documentos.documentos_archivos a
        WHERE a.documento_id=NEW.documento_id
      ),
      'NM_NOTA_INGRESO_NO_ADMITE_VERSIONES'
    );
  END IF;

  RETURN NEW;
END
$$;

CREATE TRIGGER nm_proteger_archivo
BEFORE INSERT OR UPDATE OF documento_id,version,hash_sha256
ON documentos.documentos_archivos
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_proteger_archivo();

CREATE FUNCTION bbti_nm.nm_archivado_suspender_sin_delete(p_reserva uuid,p_gen bigint,p_token uuid,p_actor integer)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 UPDATE documentos.archivados_documentales a SET trabajo_estado='BLOQUEADO',operacion=NULL,
  lease_token=NULL,lease_hasta=NULL,proximo_intento=NULL,ultimo_error_codigo='ARCHIVADO_DELETE_CLASE_NO_AUTORIZADO',
  actualizado_en=clock_timestamp(),evidencia=evidencia||jsonb_build_array(jsonb_build_object(
    'evento','NAS_DISPONIBLE_DELETE_NO_AUTORIZADO','actorEfectivoId',p_actor,'fecha',clock_timestamp()))
 WHERE a.reserva_id=p_reserva AND a.generacion=p_gen AND a.lease_token=p_token
  AND a.trabajo_estado='PROCESANDO' AND a.lease_hasta>clock_timestamp()
  AND a.nm_contrato AND a.nm_clase IN ('MAESTRO_OC_OS','MAESTRO_RECEPCION')
  AND a.nas_estado='VERIFICADO' AND a.nas_lectura_verificada_en IS NOT NULL
  AND a.nas_sha256=a.sha256 AND a.nas_tamano_bytes=a.tamano_bytes
  AND a.eliminacion_intento_id IS NULL;
 PERFORM bbti_nm.nm_exigir(FOUND,'NM_SUSPENSION_ARCHIVADO_CAS_RECHAZADA');
END
$$;

-- ================= S10 =================
CREATE FUNCTION bbti_nm.nm_distribucion_bloquear(p_id uuid,p_gen bigint,p_token uuid)
RETURNS bbti_nm.distribuciones_documentales LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE d bbti_nm.distribuciones_documentales%ROWTYPE; destino uuid;
BEGIN
 SELECT destino_id INTO destino FROM bbti_nm.distribuciones_documentales WHERE id=p_id;
 PERFORM bbti_nm.nm_exigir(FOUND,'NM_DISTRIBUCION_INEXISTENTE');
 IF NOT pg_try_advisory_xact_lock(hashtextextended('nm-destino:'||destino::text,0)) THEN
  RAISE EXCEPTION 'NM_DESTINO_EN_OPERACION_EXTERNA' USING ERRCODE='55P03';
 END IF;
 SELECT * INTO d FROM bbti_nm.distribuciones_documentales WHERE id=p_id FOR UPDATE;
 PERFORM bbti_nm.nm_exigir(FOUND AND d.generacion=p_gen AND d.lease_token IS NOT DISTINCT FROM p_token,
   'NM_DISTRIBUCION_CAS_RECHAZADO');
 PERFORM bbti_nm.nm_exigir(d.modalidad='COPIA','NM_DIRECTA_NO_TIENE_TRABAJO_FISICO');
 RETURN d;
END
$$;

CREATE FUNCTION bbti_nm.nm_proteger_distribucion()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'NM_DISTRIBUCION_PERMANENTE'; END IF;
 IF TG_OP='INSERT' THEN
  NEW.destino_id:=CASE WHEN NEW.modalidad='COPIA' THEN NEW.id ELSE NEW.origen_archivado_uuid END;
  IF NEW.modalidad='DIRECTA' THEN NEW.trabajo_estado:='COMPLETADO'; END IF;
  PERFORM bbti_nm.nm_exigir(NEW.generacion=0 AND NEW.nas_estado='PENDIENTE' AND NEW.nas_prueba IS NULL
   AND NEW.intento_id IS NULL AND NEW.respuesta IS NULL AND NEW.quiescencia IS NULL AND NEW.autorizacion_retiro IS NULL
   AND NEW.ausencia_prueba IS NULL AND NEW.retirada_acreditada_en IS NULL
   AND NEW.trabajo_estado=CASE WHEN NEW.modalidad='DIRECTA' THEN 'COMPLETADO' ELSE 'PENDIENTE' END,
   'NM_DISTRIBUCION_INICIAL_INVALIDA');
  RETURN NEW;
 END IF;
 PERFORM bbti_nm.nm_exigir(ROW(NEW.id,NEW.archivo_id,NEW.documento_id,NEW.version,
  NEW.grupo_factura_id,NEW.empresa_codigo,NEW.cliente_destino_id,NEW.expediente_id,
  NEW.periodo_anio,NEW.periodo_mes,NEW.modalidad,NEW.origen,NEW.origen_archivado_uuid,
  NEW.destino_id,NEW.nas_destino,NEW.ruta_relativa,NEW.sha256,NEW.tamano_bytes,NEW.creado_en)
 IS NOT DISTINCT FROM ROW(OLD.id,OLD.archivo_id,OLD.documento_id,OLD.version,
  OLD.grupo_factura_id,OLD.empresa_codigo,OLD.cliente_destino_id,OLD.expediente_id,
  OLD.periodo_anio,OLD.periodo_mes,OLD.modalidad,OLD.origen,OLD.origen_archivado_uuid,
  OLD.destino_id,OLD.nas_destino,OLD.ruta_relativa,OLD.sha256,OLD.tamano_bytes,OLD.creado_en),
  'NM_DISTRIBUCION_IDENTIDAD_INMUTABLE');
 PERFORM bbti_nm.nm_exigir(bbti_nm.nm_auditoria_aditiva(OLD.evidencia,NEW.evidencia),
  'NM_DISTRIBUCION_AUDITORIA_ADITIVA');
 IF NOT pg_try_advisory_xact_lock(hashtextextended('nm-destino:'||OLD.destino_id::text,0)) THEN
  RAISE EXCEPTION 'NM_DESTINO_EN_OPERACION_EXTERNA' USING ERRCODE='55P03'; END IF;
 IF OLD.intento_abierto THEN
  PERFORM bbti_nm.nm_exigir(ROW(NEW.intento_id,NEW.intento_operacion,NEW.intento_generacion,
    NEW.intento_en,NEW.staging_relativa,NEW.autorizacion_retiro,NEW.justificaciones,NEW.deseada)
   IS NOT DISTINCT FROM ROW(OLD.intento_id,OLD.intento_operacion,OLD.intento_generacion,
    OLD.intento_en,OLD.staging_relativa,OLD.autorizacion_retiro,OLD.justificaciones,OLD.deseada),
   'NM_INTENTO_ABIERTO_NO_MODIFICABLE');
 END IF;
 IF OLD.intento_id IS NOT NULL AND NEW.intento_id IS NOT DISTINCT FROM OLD.intento_id THEN
  IF NOT OLD.intento_abierto THEN
   PERFORM bbti_nm.nm_exigir(NOT NEW.intento_abierto AND ROW(NEW.intento_operacion,
    NEW.intento_generacion,NEW.intento_en,NEW.staging_relativa,NEW.respuesta,NEW.quiescencia,
    NEW.ausencia_prueba,NEW.retirada_acreditada_en,NEW.autorizacion_retiro)
   IS NOT DISTINCT FROM ROW(OLD.intento_operacion,OLD.intento_generacion,OLD.intento_en,
    OLD.staging_relativa,OLD.respuesta,OLD.quiescencia,OLD.ausencia_prueba,
    OLD.retirada_acreditada_en,OLD.autorizacion_retiro),'NM_INTENTO_CERRADO_INMUTABLE');
  ELSIF OLD.respuesta IS NOT NULL THEN
   PERFORM bbti_nm.nm_exigir(NEW.respuesta IS NOT DISTINCT FROM OLD.respuesta,'NM_RESPUESTA_INMUTABLE');
  END IF;
 END IF;
 PERFORM bbti_nm.nm_exigir(NEW.generacion BETWEEN OLD.generacion AND OLD.generacion+1,'NM_GENERACION_INVALIDA');
 IF NEW.generacion=OLD.generacion+1 THEN
  PERFORM bbti_nm.nm_exigir(NEW.trabajo_estado='PROCESANDO' AND NEW.lease_hasta>clock_timestamp()
   AND (OLD.trabajo_estado<>'PROCESANDO' OR OLD.lease_hasta<=clock_timestamp())
   AND (NOT OLD.intento_abierto OR NEW.operacion='CONCILIAR')
   AND isfinite(NEW.lease_hasta) AND NEW.lease_token IS NOT NULL
   AND ((OLD.intento_abierto AND NEW.operacion='CONCILIAR') OR (NOT OLD.intento_abierto AND (
    (NEW.operacion='PUBLICAR' AND OLD.deseada AND OLD.nas_estado IN ('PENDIENTE','AUSENTE')) OR
    (NEW.operacion='RETIRAR' AND NOT OLD.deseada AND OLD.justificaciones='[]'::jsonb AND OLD.nas_estado='VERIFICADO') OR
    NEW.operacion='VERIFICAR' OR (NEW.operacion='CONCILIAR' AND OLD.nas_estado='INCIERTO')))),
    'NM_RECLAMACION_TRABAJO_INVALIDA');
 ELSIF OLD.trabajo_estado='PROCESANDO' THEN
  PERFORM bbti_nm.nm_exigir(OLD.lease_hasta>clock_timestamp()
    AND (NEW.trabajo_estado<>'PROCESANDO' OR (NEW.lease_token=OLD.lease_token AND NEW.operacion=OLD.operacion)),
    'NM_LEASE_TOKEN_U_OPERACION_INVALIDOS');
  IF NEW.trabajo_estado='PROCESANDO' THEN
   PERFORM bbti_nm.nm_exigir(isfinite(NEW.lease_hasta) AND NEW.lease_hasta>=OLD.lease_hasta,
     'NM_LEASE_RENOVACION_REGRESIVA'); END IF;
 ELSE PERFORM bbti_nm.nm_exigir(NEW.trabajo_estado<>'PROCESANDO','NM_NUEVO_TRABAJO_REQUIERE_GENERACION'); END IF;
 IF NEW.intento_id IS DISTINCT FROM OLD.intento_id THEN
  PERFORM bbti_nm.nm_exigir(NOT OLD.intento_abierto AND NEW.intento_id IS NOT NULL
   AND OLD.trabajo_estado='PROCESANDO' AND OLD.lease_hasta>clock_timestamp()
   AND NEW.intento_abierto AND NEW.intento_generacion=NEW.generacion
   AND NEW.intento_operacion=NEW.operacion
   AND NEW.staging_relativa=regexp_replace(OLD.ruta_relativa,'[^/]+$','')||'staging-'||NEW.intento_id::text||'/payload.bin'
   AND NEW.respuesta IS NULL AND NEW.quiescencia IS NULL
   AND NEW.ausencia_prueba IS NULL AND NEW.retirada_acreditada_en IS NULL
   AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(OLD.evidencia) e
    WHERE e#>>'{intentoAnterior,id}'=NEW.intento_id::text),'NM_NUEVO_INTENTO_INVALIDO');
 END IF;
 IF OLD.intento_abierto AND NOT NEW.intento_abierto THEN
  PERFORM bbti_nm.nm_exigir(NEW.quiescencia @> jsonb_build_object('intentoId',OLD.intento_id,
    'generacionIntento',OLD.intento_generacion,'ejecutorDetenido',true)
    AND NULLIF(NEW.quiescencia->>'auditoriaId','') IS NOT NULL,
    'NM_CIERRE_REQUIERE_EVIDENCIA_EXTERNA_REAL');
 END IF;
 IF NEW.intento_id IS NOT DISTINCT FROM OLD.intento_id AND NEW.respuesta IS DISTINCT FROM OLD.respuesta THEN
  PERFORM bbti_nm.nm_exigir(OLD.intento_abierto AND OLD.respuesta IS NULL
    AND NEW.respuesta @> jsonb_build_object('intentoId',OLD.intento_id,'generacionIntento',OLD.intento_generacion,
      'operacion',OLD.intento_operacion)
    AND jsonb_typeof(NEW.respuesta->'exito')='boolean'
    AND NEW.respuesta->>'codigo' IN ('OK','COLLISION','ABSENT','ERROR')
    AND isfinite((NEW.respuesta->>'recibidaEn')::timestamptz)
    AND (NEW.respuesta->>'recibidaEn')::timestamptz BETWEEN OLD.intento_en AND clock_timestamp(),
    'NM_RESPUESTA_DIRECTA_NO_CORRESPONDE');
 END IF;
 RETURN NEW;
END
$$;
CREATE TRIGGER b_nm_proteger_distribucion BEFORE INSERT OR UPDATE OR DELETE
ON bbti_nm.t_distribuciones_documentales FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_proteger_distribucion();
CREATE TRIGGER nm_distribucion_no_truncate BEFORE TRUNCATE ON bbti_nm.t_distribuciones_documentales
FOR EACH STATEMENT EXECUTE FUNCTION bbti_nm.nm_impedir_destructivo();

CREATE FUNCTION bbti_nm.nm_distribucion_reclamar(
 p_id uuid,p_generacion bigint,p_operacion text,p_token uuid,p_hasta timestamptz,p_actor bigint
) RETURNS bbti_nm.distribuciones_documentales LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE d bbti_nm.distribuciones_documentales%ROWTYPE;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 SELECT * INTO d FROM bbti_nm.distribuciones_documentales WHERE id=p_id;
 PERFORM bbti_nm.nm_exigir(FOUND,'NM_DISTRIBUCION_INEXISTENTE');
 d:=bbti_nm.nm_distribucion_bloquear(p_id,p_generacion,d.lease_token);
 PERFORM bbti_nm.nm_validar_distribucion(p_id);
 PERFORM bbti_nm.nm_exigir(p_token IS NOT NULL AND p_hasta>clock_timestamp() AND isfinite(p_hasta)
  AND p_actor>0 AND (d.trabajo_estado<>'PROCESANDO' OR d.lease_hasta<=clock_timestamp())
  AND ((d.intento_abierto AND p_operacion='CONCILIAR') OR (NOT d.intento_abierto AND (
    (p_operacion='PUBLICAR' AND d.deseada AND d.nas_estado IN ('PENDIENTE','AUSENTE'))
    OR (p_operacion='RETIRAR' AND NOT d.deseada AND d.justificaciones='[]'::jsonb AND d.nas_estado='VERIFICADO')
    OR p_operacion='VERIFICAR' OR (p_operacion='CONCILIAR' AND d.nas_estado='INCIERTO')))),
  'NM_CLAIM_DISTRIBUCION_NO_ADMITIDO');
 -- Typed transition: local CAS block, no generic executable patch function.
DECLARE
 _cas_p_id uuid := p_id;
 _cas_p_generacion bigint := d.generacion;
 _cas_p_token uuid := d.lease_token;
 _cas_p_cambio jsonb := jsonb_build_object(
  'trabajo_estado','PROCESANDO','operacion',p_operacion,'lease_token',p_token,
  'lease_hasta',p_hasta,'generacion',d.generacion+1);
 _cas_p_actor bigint := p_actor;
 _cas_p_evento text := 'CLAIM';
  o bbti_nm.distribuciones_documentales%ROWTYPE;
  n bbti_nm.distribuciones_documentales%ROWTYPE;
BEGIN
  PERFORM bbti_nm.nm_exigir(
    jsonb_typeof(_cas_p_cambio)='object'
    AND _cas_p_actor IS NOT NULL AND NULLIF(btrim(_cas_p_evento),'') IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_object_keys(_cas_p_cambio) k
      WHERE k NOT IN (
        'nas_estado','nas_prueba','trabajo_estado','operacion',
        'lease_token','lease_hasta','generacion',
        'intento_id','intento_operacion','intento_generacion',
        'intento_abierto','intento_en','staging_relativa',
        'respuesta','quiescencia','ausencia_prueba',
        'retirada_acreditada_en','autorizacion_retiro','ultimo_error_codigo'
      )
    ),
    'NM_PATCH_TRABAJO_INVALIDO'
  );

  PERFORM bbti_nm.nm_adquirir_anclas(jsonb_build_array(
    jsonb_build_object('clase','DISTRIBUCION','llave',_cas_p_id::text,'modo','X')
  ));

  SELECT * INTO o FROM bbti_nm.distribuciones_documentales
  WHERE id=_cas_p_id FOR UPDATE;

  PERFORM bbti_nm.nm_exigir(
    FOUND AND o.generacion=_cas_p_generacion
    AND o.lease_token IS NOT DISTINCT FROM _cas_p_token,
    'NM_DISTRIBUCION_CAS_RECHAZADO'
  );

  PERFORM bbti_nm.nm_validar_distribucion(_cas_p_id);
  n:=jsonb_populate_record(o,_cas_p_cambio);

  UPDATE bbti_nm.distribuciones_documentales
  SET control_esperada=o.control_revision,generacion_esperada=o.generacion,token_esperado=o.lease_token,
      nas_estado=n.nas_estado,nas_prueba=n.nas_prueba,
      trabajo_estado=n.trabajo_estado,operacion=n.operacion,
      lease_token=n.lease_token,lease_hasta=n.lease_hasta,
      generacion=n.generacion,
      intento_id=n.intento_id,intento_operacion=n.intento_operacion,
      intento_generacion=n.intento_generacion,
      intento_abierto=n.intento_abierto,intento_en=n.intento_en,
      staging_relativa=n.staging_relativa,respuesta=n.respuesta,
      quiescencia=n.quiescencia,ausencia_prueba=n.ausencia_prueba,
      retirada_acreditada_en=n.retirada_acreditada_en,
      autorizacion_retiro=n.autorizacion_retiro,
      ultimo_error_codigo=n.ultimo_error_codigo,
      actualizado_en=clock_timestamp(),
      evidencia=o.evidencia||jsonb_build_array(jsonb_build_object(
        'evento',_cas_p_evento,'actorId',_cas_p_actor,'fecha',clock_timestamp(),
        'generacionAnterior',o.generacion,
        'intentoAnterior',jsonb_build_object('id',o.intento_id,'operacion',o.intento_operacion,
          'generacion',o.intento_generacion,'fecha',o.intento_en,'staging',o.staging_relativa,
          'autorizacion',o.autorizacion_retiro,'respuesta',o.respuesta,'quiescencia',o.quiescencia,
          'ausencia',o.ausencia_prueba,'retiradaAcreditadaEn',o.retirada_acreditada_en),
        'estadoAnterior',jsonb_build_object(
          'nas',o.nas_estado,'trabajo',o.trabajo_estado,
          'respuesta',o.respuesta,'quiescencia',o.quiescencia,
          'ausencia',o.ausencia_prueba,
          'retiradaAcreditadaEn',o.retirada_acreditada_en
        ),
        'cambio',_cas_p_cambio
      ))
  WHERE id=_cas_p_id;

  NULL;
END;
 SELECT * INTO d FROM bbti_nm.distribuciones_documentales WHERE id=p_id;RETURN d;
END
$$;

CREATE FUNCTION bbti_nm.nm_distribucion_renovar(p_id uuid,p_gen bigint,p_token uuid,p_hasta timestamptz,p_actor bigint)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE d bbti_nm.distribuciones_documentales%ROWTYPE;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 d:=bbti_nm.nm_distribucion_bloquear(p_id,p_gen,p_token);
 PERFORM bbti_nm.nm_exigir(d.trabajo_estado='PROCESANDO' AND d.lease_hasta>clock_timestamp()
  AND p_hasta>d.lease_hasta AND isfinite(p_hasta),'NM_RENOVACION_LEASE_INVALIDA');
 -- Typed transition: local CAS block, no generic executable patch function.
DECLARE
 _cas_p_id uuid := p_id;
 _cas_p_generacion bigint := p_gen;
 _cas_p_token uuid := p_token;
 _cas_p_cambio jsonb := jsonb_build_object('lease_hasta',p_hasta);
 _cas_p_actor bigint := p_actor;
 _cas_p_evento text := 'RENOVACION';
  o bbti_nm.distribuciones_documentales%ROWTYPE;
  n bbti_nm.distribuciones_documentales%ROWTYPE;
BEGIN
  PERFORM bbti_nm.nm_exigir(
    jsonb_typeof(_cas_p_cambio)='object'
    AND _cas_p_actor IS NOT NULL AND NULLIF(btrim(_cas_p_evento),'') IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_object_keys(_cas_p_cambio) k
      WHERE k NOT IN (
        'nas_estado','nas_prueba','trabajo_estado','operacion',
        'lease_token','lease_hasta','generacion',
        'intento_id','intento_operacion','intento_generacion',
        'intento_abierto','intento_en','staging_relativa',
        'respuesta','quiescencia','ausencia_prueba',
        'retirada_acreditada_en','autorizacion_retiro','ultimo_error_codigo'
      )
    ),
    'NM_PATCH_TRABAJO_INVALIDO'
  );

  PERFORM bbti_nm.nm_adquirir_anclas(jsonb_build_array(
    jsonb_build_object('clase','DISTRIBUCION','llave',_cas_p_id::text,'modo','X')
  ));

  SELECT * INTO o FROM bbti_nm.distribuciones_documentales
  WHERE id=_cas_p_id FOR UPDATE;

  PERFORM bbti_nm.nm_exigir(
    FOUND AND o.generacion=_cas_p_generacion
    AND o.lease_token IS NOT DISTINCT FROM _cas_p_token,
    'NM_DISTRIBUCION_CAS_RECHAZADO'
  );

  PERFORM bbti_nm.nm_validar_distribucion(_cas_p_id);
  n:=jsonb_populate_record(o,_cas_p_cambio);

  UPDATE bbti_nm.distribuciones_documentales
  SET control_esperada=o.control_revision,generacion_esperada=o.generacion,token_esperado=o.lease_token,
      nas_estado=n.nas_estado,nas_prueba=n.nas_prueba,
      trabajo_estado=n.trabajo_estado,operacion=n.operacion,
      lease_token=n.lease_token,lease_hasta=n.lease_hasta,
      generacion=n.generacion,
      intento_id=n.intento_id,intento_operacion=n.intento_operacion,
      intento_generacion=n.intento_generacion,
      intento_abierto=n.intento_abierto,intento_en=n.intento_en,
      staging_relativa=n.staging_relativa,respuesta=n.respuesta,
      quiescencia=n.quiescencia,ausencia_prueba=n.ausencia_prueba,
      retirada_acreditada_en=n.retirada_acreditada_en,
      autorizacion_retiro=n.autorizacion_retiro,
      ultimo_error_codigo=n.ultimo_error_codigo,
      actualizado_en=clock_timestamp(),
      evidencia=o.evidencia||jsonb_build_array(jsonb_build_object(
        'evento',_cas_p_evento,'actorId',_cas_p_actor,'fecha',clock_timestamp(),
        'generacionAnterior',o.generacion,
        'intentoAnterior',jsonb_build_object('id',o.intento_id,'operacion',o.intento_operacion,
          'generacion',o.intento_generacion,'fecha',o.intento_en,'staging',o.staging_relativa,
          'autorizacion',o.autorizacion_retiro,'respuesta',o.respuesta,'quiescencia',o.quiescencia,
          'ausencia',o.ausencia_prueba,'retiradaAcreditadaEn',o.retirada_acreditada_en),
        'estadoAnterior',jsonb_build_object(
          'nas',o.nas_estado,'trabajo',o.trabajo_estado,
          'respuesta',o.respuesta,'quiescencia',o.quiescencia,
          'ausencia',o.ausencia_prueba,
          'retiradaAcreditadaEn',o.retirada_acreditada_en
        ),
        'cambio',_cas_p_cambio
      ))
  WHERE id=_cas_p_id;

  NULL;
END;
END
$$;

CREATE FUNCTION bbti_nm.nm_distribucion_iniciar(
 p_id uuid,p_gen bigint,p_token uuid,p_intento uuid,p_autorizacion_auditoria bigint,p_actor bigint
) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE d bbti_nm.distribuciones_documentales%ROWTYPE; autorizacion jsonb;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 d:=bbti_nm.nm_distribucion_bloquear(p_id,p_gen,p_token);
 PERFORM bbti_nm.nm_exigir(d.trabajo_estado='PROCESANDO' AND d.lease_hasta>clock_timestamp()
  AND NOT d.intento_abierto AND p_intento IS NOT NULL AND d.operacion IN ('PUBLICAR','RETIRAR'),
  'NM_INICIO_INTENTO_INVALIDO');
 IF d.operacion='RETIRAR' THEN
  PERFORM bbti_nm.nm_exigir(NOT d.deseada AND d.justificaciones='[]'::jsonb,'NM_COPIA_JUSTIFICADA_NO_RETIRABLE');
  SELECT e.despues INTO autorizacion FROM core.auditoria_eventos e WHERE e.id=p_autorizacion_auditoria
   AND e.accion='NM_RETIRADA_COPIA_AUTORIZADA' AND e.entidad_id=d.id::text
   AND e.usuario_id=p_actor AND e.empresa_codigo=d.empresa_codigo;
  PERFORM bbti_nm.nm_exigir(FOUND AND autorizacion @> jsonb_build_object('distribucionId',d.id,
   'destinoId',d.destino_id,'empresa',d.empresa_codigo,'clienteId',d.cliente_destino_id,'permitido',true)
   AND NULLIF(autorizacion->>'decisionId','') IS NOT NULL,'NM_AUTORIZACION_RETIRADA_NO_ACREDITADA');
 END IF;
 -- Authorization is replaced only together with a genuinely new attempt, never on closed replay.
 -- Typed transition: local CAS block, no generic executable patch function.
DECLARE
 _cas_p_id uuid := p_id;
 _cas_p_generacion bigint := p_gen;
 _cas_p_token uuid := p_token;
 _cas_p_cambio jsonb := jsonb_build_object(
  'intento_id',p_intento,'intento_operacion',d.operacion,'intento_generacion',p_gen,
  'intento_abierto',true,'intento_en',clock_timestamp(),
  'staging_relativa',regexp_replace(d.ruta_relativa,'[^/]+$','')||'staging-'||p_intento::text||'/payload.bin',
  'respuesta',NULL,'quiescencia',NULL,'ausencia_prueba',NULL,'retirada_acreditada_en',NULL,
  'autorizacion_retiro',CASE WHEN autorizacion IS NULL THEN NULL ELSE
    autorizacion||jsonb_build_object('auditoriaId',p_autorizacion_auditoria) END);
 _cas_p_actor bigint := p_actor;
 _cas_p_evento text := 'INTENTO_INICIADO';
  o bbti_nm.distribuciones_documentales%ROWTYPE;
  n bbti_nm.distribuciones_documentales%ROWTYPE;
BEGIN
  PERFORM bbti_nm.nm_exigir(
    jsonb_typeof(_cas_p_cambio)='object'
    AND _cas_p_actor IS NOT NULL AND NULLIF(btrim(_cas_p_evento),'') IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_object_keys(_cas_p_cambio) k
      WHERE k NOT IN (
        'nas_estado','nas_prueba','trabajo_estado','operacion',
        'lease_token','lease_hasta','generacion',
        'intento_id','intento_operacion','intento_generacion',
        'intento_abierto','intento_en','staging_relativa',
        'respuesta','quiescencia','ausencia_prueba',
        'retirada_acreditada_en','autorizacion_retiro','ultimo_error_codigo'
      )
    ),
    'NM_PATCH_TRABAJO_INVALIDO'
  );

  PERFORM bbti_nm.nm_adquirir_anclas(jsonb_build_array(
    jsonb_build_object('clase','DISTRIBUCION','llave',_cas_p_id::text,'modo','X')
  ));

  SELECT * INTO o FROM bbti_nm.distribuciones_documentales
  WHERE id=_cas_p_id FOR UPDATE;

  PERFORM bbti_nm.nm_exigir(
    FOUND AND o.generacion=_cas_p_generacion
    AND o.lease_token IS NOT DISTINCT FROM _cas_p_token,
    'NM_DISTRIBUCION_CAS_RECHAZADO'
  );

  PERFORM bbti_nm.nm_validar_distribucion(_cas_p_id);
  n:=jsonb_populate_record(o,_cas_p_cambio);

  UPDATE bbti_nm.distribuciones_documentales
  SET control_esperada=o.control_revision,generacion_esperada=o.generacion,token_esperado=o.lease_token,
      nas_estado=n.nas_estado,nas_prueba=n.nas_prueba,
      trabajo_estado=n.trabajo_estado,operacion=n.operacion,
      lease_token=n.lease_token,lease_hasta=n.lease_hasta,
      generacion=n.generacion,
      intento_id=n.intento_id,intento_operacion=n.intento_operacion,
      intento_generacion=n.intento_generacion,
      intento_abierto=n.intento_abierto,intento_en=n.intento_en,
      staging_relativa=n.staging_relativa,respuesta=n.respuesta,
      quiescencia=n.quiescencia,ausencia_prueba=n.ausencia_prueba,
      retirada_acreditada_en=n.retirada_acreditada_en,
      autorizacion_retiro=n.autorizacion_retiro,
      ultimo_error_codigo=n.ultimo_error_codigo,
      actualizado_en=clock_timestamp(),
      evidencia=o.evidencia||jsonb_build_array(jsonb_build_object(
        'evento',_cas_p_evento,'actorId',_cas_p_actor,'fecha',clock_timestamp(),
        'generacionAnterior',o.generacion,
        'intentoAnterior',jsonb_build_object('id',o.intento_id,'operacion',o.intento_operacion,
          'generacion',o.intento_generacion,'fecha',o.intento_en,'staging',o.staging_relativa,
          'autorizacion',o.autorizacion_retiro,'respuesta',o.respuesta,'quiescencia',o.quiescencia,
          'ausencia',o.ausencia_prueba,'retiradaAcreditadaEn',o.retirada_acreditada_en),
        'estadoAnterior',jsonb_build_object(
          'nas',o.nas_estado,'trabajo',o.trabajo_estado,
          'respuesta',o.respuesta,'quiescencia',o.quiescencia,
          'ausencia',o.ausencia_prueba,
          'retiradaAcreditadaEn',o.retirada_acreditada_en
        ),
        'cambio',_cas_p_cambio
      ))
  WHERE id=_cas_p_id;

  NULL;
END;
END
$$;

CREATE FUNCTION bbti_nm.nm_distribucion_respuesta(
 p_id uuid,p_gen bigint,p_token uuid,p_intento uuid,p_exito boolean,p_codigo text,p_actor bigint
) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE d bbti_nm.distribuciones_documentales%ROWTYPE;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 d:=bbti_nm.nm_distribucion_bloquear(p_id,p_gen,p_token);
 PERFORM bbti_nm.nm_exigir(d.intento_abierto AND d.intento_id=p_intento AND d.respuesta IS NULL
  AND p_exito IS NOT NULL AND p_codigo IN ('OK','COLLISION','ABSENT','ERROR'),
  'NM_RESPUESTA_INTENTO_INVALIDA');
 -- Typed transition: local CAS block, no generic executable patch function.
DECLARE
 _cas_p_id uuid := p_id;
 _cas_p_generacion bigint := p_gen;
 _cas_p_token uuid := p_token;
 _cas_p_cambio jsonb := jsonb_build_object('respuesta',
  jsonb_build_object('intentoId',p_intento,'generacionIntento',d.intento_generacion,
   'operacion',d.intento_operacion,'exito',p_exito,'codigo',p_codigo,'recibidaEn',clock_timestamp()));
 _cas_p_actor bigint := p_actor;
 _cas_p_evento text := 'RESPUESTA_EXTERNA';
  o bbti_nm.distribuciones_documentales%ROWTYPE;
  n bbti_nm.distribuciones_documentales%ROWTYPE;
BEGIN
  PERFORM bbti_nm.nm_exigir(
    jsonb_typeof(_cas_p_cambio)='object'
    AND _cas_p_actor IS NOT NULL AND NULLIF(btrim(_cas_p_evento),'') IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_object_keys(_cas_p_cambio) k
      WHERE k NOT IN (
        'nas_estado','nas_prueba','trabajo_estado','operacion',
        'lease_token','lease_hasta','generacion',
        'intento_id','intento_operacion','intento_generacion',
        'intento_abierto','intento_en','staging_relativa',
        'respuesta','quiescencia','ausencia_prueba',
        'retirada_acreditada_en','autorizacion_retiro','ultimo_error_codigo'
      )
    ),
    'NM_PATCH_TRABAJO_INVALIDO'
  );

  PERFORM bbti_nm.nm_adquirir_anclas(jsonb_build_array(
    jsonb_build_object('clase','DISTRIBUCION','llave',_cas_p_id::text,'modo','X')
  ));

  SELECT * INTO o FROM bbti_nm.distribuciones_documentales
  WHERE id=_cas_p_id FOR UPDATE;

  PERFORM bbti_nm.nm_exigir(
    FOUND AND o.generacion=_cas_p_generacion
    AND o.lease_token IS NOT DISTINCT FROM _cas_p_token,
    'NM_DISTRIBUCION_CAS_RECHAZADO'
  );

  PERFORM bbti_nm.nm_validar_distribucion(_cas_p_id);
  n:=jsonb_populate_record(o,_cas_p_cambio);

  UPDATE bbti_nm.distribuciones_documentales
  SET control_esperada=o.control_revision,generacion_esperada=o.generacion,token_esperado=o.lease_token,
      nas_estado=n.nas_estado,nas_prueba=n.nas_prueba,
      trabajo_estado=n.trabajo_estado,operacion=n.operacion,
      lease_token=n.lease_token,lease_hasta=n.lease_hasta,
      generacion=n.generacion,
      intento_id=n.intento_id,intento_operacion=n.intento_operacion,
      intento_generacion=n.intento_generacion,
      intento_abierto=n.intento_abierto,intento_en=n.intento_en,
      staging_relativa=n.staging_relativa,respuesta=n.respuesta,
      quiescencia=n.quiescencia,ausencia_prueba=n.ausencia_prueba,
      retirada_acreditada_en=n.retirada_acreditada_en,
      autorizacion_retiro=n.autorizacion_retiro,
      ultimo_error_codigo=n.ultimo_error_codigo,
      actualizado_en=clock_timestamp(),
      evidencia=o.evidencia||jsonb_build_array(jsonb_build_object(
        'evento',_cas_p_evento,'actorId',_cas_p_actor,'fecha',clock_timestamp(),
        'generacionAnterior',o.generacion,
        'intentoAnterior',jsonb_build_object('id',o.intento_id,'operacion',o.intento_operacion,
          'generacion',o.intento_generacion,'fecha',o.intento_en,'staging',o.staging_relativa,
          'autorizacion',o.autorizacion_retiro,'respuesta',o.respuesta,'quiescencia',o.quiescencia,
          'ausencia',o.ausencia_prueba,'retiradaAcreditadaEn',o.retirada_acreditada_en),
        'estadoAnterior',jsonb_build_object(
          'nas',o.nas_estado,'trabajo',o.trabajo_estado,
          'respuesta',o.respuesta,'quiescencia',o.quiescencia,
          'ausencia',o.ausencia_prueba,
          'retiradaAcreditadaEn',o.retirada_acreditada_en
        ),
        'cambio',_cas_p_cambio
      ))
  WHERE id=_cas_p_id;

  NULL;
END;
END
$$;

CREATE FUNCTION bbti_nm.nm_distribucion_incierta(
 p_id uuid,p_gen bigint,p_token uuid,p_codigo text,p_actor bigint
) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE d bbti_nm.distribuciones_documentales%ROWTYPE;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 d:=bbti_nm.nm_distribucion_bloquear(p_id,p_gen,p_token);
 PERFORM bbti_nm.nm_exigir(p_codigo ~ '^[A-Z0-9_]{1,100}$','NM_ERROR_NO_SANITIZADO');
 -- Typed transition: local CAS block, no generic executable patch function.
DECLARE
 _cas_p_id uuid := p_id;
 _cas_p_generacion bigint := p_gen;
 _cas_p_token uuid := p_token;
 _cas_p_cambio jsonb := jsonb_build_object(
  'trabajo_estado','REINTENTABLE','operacion',NULL,'lease_token',NULL,'lease_hasta',NULL,
  'nas_estado','INCIERTO','ultimo_error_codigo',p_codigo);
 _cas_p_actor bigint := p_actor;
 _cas_p_evento text := 'RESULTADO_INCIERTO';
  o bbti_nm.distribuciones_documentales%ROWTYPE;
  n bbti_nm.distribuciones_documentales%ROWTYPE;
BEGIN
  PERFORM bbti_nm.nm_exigir(
    jsonb_typeof(_cas_p_cambio)='object'
    AND _cas_p_actor IS NOT NULL AND NULLIF(btrim(_cas_p_evento),'') IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_object_keys(_cas_p_cambio) k
      WHERE k NOT IN (
        'nas_estado','nas_prueba','trabajo_estado','operacion',
        'lease_token','lease_hasta','generacion',
        'intento_id','intento_operacion','intento_generacion',
        'intento_abierto','intento_en','staging_relativa',
        'respuesta','quiescencia','ausencia_prueba',
        'retirada_acreditada_en','autorizacion_retiro','ultimo_error_codigo'
      )
    ),
    'NM_PATCH_TRABAJO_INVALIDO'
  );

  PERFORM bbti_nm.nm_adquirir_anclas(jsonb_build_array(
    jsonb_build_object('clase','DISTRIBUCION','llave',_cas_p_id::text,'modo','X')
  ));

  SELECT * INTO o FROM bbti_nm.distribuciones_documentales
  WHERE id=_cas_p_id FOR UPDATE;

  PERFORM bbti_nm.nm_exigir(
    FOUND AND o.generacion=_cas_p_generacion
    AND o.lease_token IS NOT DISTINCT FROM _cas_p_token,
    'NM_DISTRIBUCION_CAS_RECHAZADO'
  );

  PERFORM bbti_nm.nm_validar_distribucion(_cas_p_id);
  n:=jsonb_populate_record(o,_cas_p_cambio);

  UPDATE bbti_nm.distribuciones_documentales
  SET control_esperada=o.control_revision,generacion_esperada=o.generacion,token_esperado=o.lease_token,
      nas_estado=n.nas_estado,nas_prueba=n.nas_prueba,
      trabajo_estado=n.trabajo_estado,operacion=n.operacion,
      lease_token=n.lease_token,lease_hasta=n.lease_hasta,
      generacion=n.generacion,
      intento_id=n.intento_id,intento_operacion=n.intento_operacion,
      intento_generacion=n.intento_generacion,
      intento_abierto=n.intento_abierto,intento_en=n.intento_en,
      staging_relativa=n.staging_relativa,respuesta=n.respuesta,
      quiescencia=n.quiescencia,ausencia_prueba=n.ausencia_prueba,
      retirada_acreditada_en=n.retirada_acreditada_en,
      autorizacion_retiro=n.autorizacion_retiro,
      ultimo_error_codigo=n.ultimo_error_codigo,
      actualizado_en=clock_timestamp(),
      evidencia=o.evidencia||jsonb_build_array(jsonb_build_object(
        'evento',_cas_p_evento,'actorId',_cas_p_actor,'fecha',clock_timestamp(),
        'generacionAnterior',o.generacion,
        'intentoAnterior',jsonb_build_object('id',o.intento_id,'operacion',o.intento_operacion,
          'generacion',o.intento_generacion,'fecha',o.intento_en,'staging',o.staging_relativa,
          'autorizacion',o.autorizacion_retiro,'respuesta',o.respuesta,'quiescencia',o.quiescencia,
          'ausencia',o.ausencia_prueba,'retiradaAcreditadaEn',o.retirada_acreditada_en),
        'estadoAnterior',jsonb_build_object(
          'nas',o.nas_estado,'trabajo',o.trabajo_estado,
          'respuesta',o.respuesta,'quiescencia',o.quiescencia,
          'ausencia',o.ausencia_prueba,
          'retiradaAcreditadaEn',o.retirada_acreditada_en
        ),
        'cambio',_cas_p_cambio
      ))
  WHERE id=_cas_p_id;

  NULL;
END;
END
$$;

CREATE FUNCTION bbti_nm.nm_distribucion_finalizar(
 p_id uuid,p_gen bigint,p_token uuid,p_auditoria bigint,p_actor bigint
) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE d bbti_nm.distribuciones_documentales%ROWTYPE; e jsonb; nas text; retirar boolean; q jsonb;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 d:=bbti_nm.nm_distribucion_bloquear(p_id,p_gen,p_token);
 SELECT a.despues INTO e FROM core.auditoria_eventos a WHERE a.id=p_auditoria
  AND a.accion='NM_DISTRIBUCION_VERIFICADA' AND a.entidad_id=d.id::text
  AND a.usuario_id=p_actor AND a.empresa_codigo=d.empresa_codigo;
 PERFORM bbti_nm.nm_exigir(FOUND AND e @> jsonb_build_object('distribucionId',d.id,
  'destinoId',d.destino_id,'destino',d.nas_destino,'ruta',d.ruta_relativa,
  'archivoId',d.archivo_id,'version',d.version,'sha256',d.sha256,'bytes',d.tamano_bytes)
  AND e->>'evidenciaSha256' ~ '^[0-9a-f]{64}$'
  AND (e->>'comprobadoEn')::timestamptz>=CASE WHEN d.intento_abierto THEN d.intento_en ELSE d.actualizado_en END
  AND (e->>'comprobadoEn')::timestamptz<=clock_timestamp()
  AND e->>'resultado' IN ('PRESENTE_VERIFICADO','AUSENTE_OBSERVADO','RETIRADA_ACREDITADA'),
  'NM_RESULTADO_FISICO_NO_ACREDITADO');
 IF d.intento_abierto THEN
  PERFORM bbti_nm.nm_exigir(e @> jsonb_build_object('intentoId',d.intento_id,
    'generacionIntento',d.intento_generacion,'ejecutorDetenido',true),
    'NM_EJECUTOR_ANTERIOR_NO_ACREDITADO_COMO_DETENIDO');
 ELSE
  PERFORM bbti_nm.nm_exigir(d.operacion='VERIFICAR','NM_RESULTADO_SIN_INTENTO_SOLO_LECTURA');
 END IF;
 nas:=CASE WHEN e->>'resultado'='PRESENTE_VERIFICADO' THEN 'VERIFICADO' ELSE 'AUSENTE' END;
 IF nas='VERIFICADO' THEN
  PERFORM bbti_nm.nm_exigir(e @> '{"lecturaIndependiente":true}'::jsonb,'NM_LECTURA_INDEPENDIENTE_REQUERIDA');
 ELSE
  PERFORM bbti_nm.nm_exigir(e @> '{"ausente":true}'::jsonb,'NM_AUSENCIA_NO_VERIFICADA');
 END IF;
 retirar:=e->>'resultado'='RETIRADA_ACREDITADA';
 IF retirar THEN
  PERFORM bbti_nm.nm_exigir(d.intento_abierto AND d.intento_operacion='RETIRAR'
    AND d.respuesta @> '{"exito":true}'::jsonb
    AND (e->>'comprobadoEn')::timestamptz>=(d.respuesta->>'recibidaEn')::timestamptz,
    'NM_AUSENCIA_NO_ACREDITA_AUTORIA_RETIRADA');
 END IF;
 q:=jsonb_build_object('intentoId',d.intento_id,'generacionIntento',d.intento_generacion,
   'ejecutorDetenido',true,'auditoriaId',p_auditoria,'comprobadoEn',e->>'comprobadoEn');
 -- Typed transition: local CAS block, no generic executable patch function.
DECLARE
 _cas_p_id uuid := p_id;
 _cas_p_generacion bigint := p_gen;
 _cas_p_token uuid := p_token;
 _cas_p_cambio jsonb := jsonb_build_object(
   'nas_estado',nas,'nas_prueba',CASE WHEN nas='VERIFICADO' THEN e||jsonb_build_object('auditoriaId',p_auditoria,'verificadoEn',e->>'comprobadoEn') WHEN NOT d.intento_abierto THEN e||jsonb_build_object('auditoriaId',p_auditoria) ELSE d.nas_prueba END,
   'ausencia_prueba',CASE WHEN nas='AUSENTE' AND d.intento_abierto THEN e||jsonb_build_object('comprobadaEn',e->>'comprobadoEn') ELSE d.ausencia_prueba END,
   'quiescencia',CASE WHEN d.intento_abierto THEN q ELSE d.quiescencia END,'intento_abierto',false,
   'retirada_acreditada_en',CASE WHEN retirar THEN to_jsonb(clock_timestamp()) ELSE to_jsonb(d.retirada_acreditada_en) END,
   'trabajo_estado',CASE WHEN (d.deseada AND nas='VERIFICADO') OR (NOT d.deseada AND nas='AUSENTE')
       THEN 'COMPLETADO' ELSE 'PENDIENTE' END,
   'operacion',NULL,'lease_token',NULL,'lease_hasta',NULL,'ultimo_error_codigo',NULL);
 _cas_p_actor bigint := p_actor;
 _cas_p_evento text := CASE WHEN retirar THEN 'RETIRADA_ACREDITADA' ELSE 'RESULTADO_CONCILIADO' END;
  o bbti_nm.distribuciones_documentales%ROWTYPE;
  n bbti_nm.distribuciones_documentales%ROWTYPE;
BEGIN
  PERFORM bbti_nm.nm_exigir(
    jsonb_typeof(_cas_p_cambio)='object'
    AND _cas_p_actor IS NOT NULL AND NULLIF(btrim(_cas_p_evento),'') IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_object_keys(_cas_p_cambio) k
      WHERE k NOT IN (
        'nas_estado','nas_prueba','trabajo_estado','operacion',
        'lease_token','lease_hasta','generacion',
        'intento_id','intento_operacion','intento_generacion',
        'intento_abierto','intento_en','staging_relativa',
        'respuesta','quiescencia','ausencia_prueba',
        'retirada_acreditada_en','autorizacion_retiro','ultimo_error_codigo'
      )
    ),
    'NM_PATCH_TRABAJO_INVALIDO'
  );

  PERFORM bbti_nm.nm_adquirir_anclas(jsonb_build_array(
    jsonb_build_object('clase','DISTRIBUCION','llave',_cas_p_id::text,'modo','X')
  ));

  SELECT * INTO o FROM bbti_nm.distribuciones_documentales
  WHERE id=_cas_p_id FOR UPDATE;

  PERFORM bbti_nm.nm_exigir(
    FOUND AND o.generacion=_cas_p_generacion
    AND o.lease_token IS NOT DISTINCT FROM _cas_p_token,
    'NM_DISTRIBUCION_CAS_RECHAZADO'
  );

  PERFORM bbti_nm.nm_validar_distribucion(_cas_p_id);
  n:=jsonb_populate_record(o,_cas_p_cambio);

  UPDATE bbti_nm.distribuciones_documentales
  SET control_esperada=o.control_revision,generacion_esperada=o.generacion,token_esperado=o.lease_token,
      nas_estado=n.nas_estado,nas_prueba=n.nas_prueba,
      trabajo_estado=n.trabajo_estado,operacion=n.operacion,
      lease_token=n.lease_token,lease_hasta=n.lease_hasta,
      generacion=n.generacion,
      intento_id=n.intento_id,intento_operacion=n.intento_operacion,
      intento_generacion=n.intento_generacion,
      intento_abierto=n.intento_abierto,intento_en=n.intento_en,
      staging_relativa=n.staging_relativa,respuesta=n.respuesta,
      quiescencia=n.quiescencia,ausencia_prueba=n.ausencia_prueba,
      retirada_acreditada_en=n.retirada_acreditada_en,
      autorizacion_retiro=n.autorizacion_retiro,
      ultimo_error_codigo=n.ultimo_error_codigo,
      actualizado_en=clock_timestamp(),
      evidencia=o.evidencia||jsonb_build_array(jsonb_build_object(
        'evento',_cas_p_evento,'actorId',_cas_p_actor,'fecha',clock_timestamp(),
        'generacionAnterior',o.generacion,
        'intentoAnterior',jsonb_build_object('id',o.intento_id,'operacion',o.intento_operacion,
          'generacion',o.intento_generacion,'fecha',o.intento_en,'staging',o.staging_relativa,
          'autorizacion',o.autorizacion_retiro,'respuesta',o.respuesta,'quiescencia',o.quiescencia,
          'ausencia',o.ausencia_prueba,'retiradaAcreditadaEn',o.retirada_acreditada_en),
        'estadoAnterior',jsonb_build_object(
          'nas',o.nas_estado,'trabajo',o.trabajo_estado,
          'respuesta',o.respuesta,'quiescencia',o.quiescencia,
          'ausencia',o.ausencia_prueba,
          'retiradaAcreditadaEn',o.retirada_acreditada_en
        ),
        'cambio',_cas_p_cambio
      ))
  WHERE id=_cas_p_id;

  NULL;
END;
END
$$;

CREATE VIEW bbti_nm.nm_disponibilidad_distribuciones AS
SELECT d.id,d.grupo_factura_id,d.archivo_id,d.documento_id,d.version,d.modalidad,
 d.nas_destino,d.ruta_relativa,d.sha256,d.tamano_bytes,d.deseada,
 (d.deseada AND CASE WHEN d.modalidad='DIRECTA' THEN
  a.nas_estado='VERIFICADO' AND a.nas_sha256=d.sha256 AND a.nas_tamano_bytes=d.tamano_bytes
  AND a.nas_lectura_verificada_en IS NOT NULL
 ELSE d.nas_estado='VERIFICADO' AND NOT d.intento_abierto END) AS disponible
FROM bbti_nm.distribuciones_documentales d
LEFT JOIN documentos.archivados_documentales a ON a.reserva_id=d.origen_archivado_uuid;

-- ================= S11 =================
CREATE FUNCTION bbti_nm.nm_grupo_es_oc_os(p_id bigint)
RETURNS boolean LANGUAGE sql VOLATILE SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM documentos.grupos_factura g
 JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
 WHERE g.id=p_id AND g.origen_obligacion='FACTURA' AND p.tipo_principal IN ('OC','OS'))
$$;

CREATE FUNCTION bbti_nm.nm_padres(p_clase text,p_llave text)
RETURNS TABLE(clase text,llave text)
LANGUAGE plpgsql VOLATILE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE n bigint;
BEGIN
  IF p_clase='COMERCIAL' THEN RETURN; END IF;
  IF p_clase='DISTRIBUCION' THEN
    RETURN QUERY
      SELECT 'GRUPO'::text,d.grupo_factura_id::text
      FROM bbti_nm.distribuciones_documentales d
      WHERE d.id=p_llave::uuid
      UNION
      SELECT 'DOCUMENTO',d.documento_id::text
      FROM bbti_nm.distribuciones_documentales d
      WHERE d.id=p_llave::uuid;
    RETURN;
  END IF;

  n:=p_llave::bigint;

  IF p_clase='CONTENEDOR' THEN
    RETURN QUERY
      SELECT 'EXPEDIENTE'::text,c.expediente_v1_id::text
      FROM documentos.contenedores_operativos c
      WHERE c.id=n AND c.expediente_v1_id IS NOT NULL;
  ELSIF p_clase='PRINCIPAL' THEN
    RETURN QUERY
      SELECT 'CONTENEDOR'::text,p.contenedor_operativo_id::text
      FROM documentos.documentos_operativos_principales p WHERE p.id=n;
  ELSIF p_clase='GRUPO' THEN
    RETURN QUERY
      SELECT 'PRINCIPAL'::text,g.documento_operativo_principal_id::text
      FROM documentos.grupos_factura g WHERE g.id=n AND bbti_nm.nm_grupo_es_oc_os(g.id);
  ELSIF p_clase='DOCUMENTO' THEN
    RETURN QUERY
      SELECT 'EXPEDIENTE'::text,e.expediente_id::text
      FROM documentos.expediente_documentos e WHERE e.documento_id=n
 AND (EXISTS(SELECT 1 FROM documentos.documentos_operativos_principales p WHERE p.documento_id=n AND p.tipo_principal IN ('OC','OS'))
 OR EXISTS(SELECT 1 FROM documentos.grupo_factura_documentos m WHERE m.documento_id=n AND bbti_nm.nm_grupo_es_oc_os(m.grupo_factura_id)))
      UNION
      SELECT 'PRINCIPAL',p.id::text
      FROM documentos.documentos_operativos_principales p
      WHERE p.documento_id=n AND p.tipo_principal IN ('OC','OS')
      UNION
      SELECT 'GRUPO',g.id::text
      FROM documentos.grupos_factura g WHERE g.factura_documento_id=n AND bbti_nm.nm_grupo_es_oc_os(g.id)
      UNION
      SELECT 'GRUPO',m.grupo_factura_id::text
      FROM documentos.grupo_factura_documentos m
      WHERE m.documento_id=n AND m.estado='activo' AND bbti_nm.nm_grupo_es_oc_os(m.grupo_factura_id);
  END IF;
END
$$;

CREATE FUNCTION bbti_nm.nm_adquirir_anclas(semillas jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE actual jsonb; anterior jsonb; r record;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
  LOOP
    WITH RECURSIVE a(clase,llave,modo) AS (
      SELECT x.clase,x.llave,x.modo
      FROM jsonb_to_recordset(semillas)
        x(clase text,llave text,modo text)
      WHERE x.llave IS NOT NULL
      UNION
      SELECT p.clase,p.llave,'S'::text
      FROM a
      CROSS JOIN LATERAL bbti_nm.nm_padres(a.clase,a.llave) p
    ), u AS (
      SELECT clase,llave,
        CASE WHEN bool_or(modo='X') THEN 'X' ELSE 'S' END modo
      FROM a GROUP BY clase,llave
    )
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object('clase',clase,'llave',llave,'modo',modo)
      ORDER BY bbti_nm.nm_rango_clase(clase),
        CASE WHEN clase NOT IN ('DISTRIBUCION','COMERCIAL') THEN llave::bigint END,
        llave COLLATE "C"
    ),'[]'::jsonb) INTO actual FROM u;

    IF actual IS NOT DISTINCT FROM anterior THEN RETURN; END IF;

    FOR r IN
      SELECT * FROM jsonb_to_recordset(actual)
        x(clase text,llave text,modo text)
      ORDER BY bbti_nm.nm_rango_clase(clase),
        CASE WHEN clase NOT IN ('DISTRIBUCION','COMERCIAL') THEN llave::bigint END,
        llave COLLATE "C"
    LOOP
      PERFORM bbti_nm.nm_tocar_guarda(r.clase,r.llave,r.modo);
    END LOOP;
    anterior:=actual;
  END LOOP;
END
$$;

CREATE FUNCTION bbti_nm.nm_semillas(tabla text,o jsonb,n jsonb)
RETURNS TABLE(clase text,llave text,modo text,validar boolean)
LANGUAGE sql VOLATILE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
WITH f AS (SELECT o j UNION ALL SELECT n),
s(clase,llave,modo,validar) AS (
  SELECT 'EXPEDIENTE'::text,j->>'id','X'::text,true
  FROM f WHERE tabla='expedientes'
  UNION ALL
  SELECT 'CONTENEDOR',j->>'id','X',true
  FROM f WHERE tabla='contenedores_operativos'
  UNION ALL
  SELECT 'EXPEDIENTE',j->>'expediente_v1_id',CASE WHEN o->'expediente_v1_id' IS DISTINCT FROM n->'expediente_v1_id' THEN 'X' ELSE 'S' END,false
  FROM f WHERE tabla='contenedores_operativos'
  UNION ALL
  SELECT 'PRINCIPAL',j->>'id','X',true
  FROM f WHERE tabla='documentos_operativos_principales'
  UNION ALL
  SELECT 'CONTENEDOR',j->>'contenedor_operativo_id',CASE WHEN o->'contenedor_operativo_id' IS DISTINCT FROM n->'contenedor_operativo_id' THEN 'X' ELSE 'S' END,false
  FROM f WHERE tabla='documentos_operativos_principales'
  UNION ALL
  SELECT 'DOCUMENTO',j->>'documento_id','X',true
  FROM f WHERE tabla='documentos_operativos_principales'
  UNION ALL
  SELECT 'GRUPO',j->>'id','X',true
  FROM f WHERE tabla='grupos_factura'
  UNION ALL
  SELECT 'PRINCIPAL',j->>'documento_operativo_principal_id',CASE WHEN o->'documento_operativo_principal_id' IS DISTINCT FROM n->'documento_operativo_principal_id' THEN 'X' ELSE 'S' END,false
  FROM f WHERE tabla='grupos_factura'
  UNION ALL
  SELECT 'DOCUMENTO',j->>'factura_documento_id','X',true
  FROM f WHERE tabla='grupos_factura'
  UNION ALL
  SELECT 'GRUPO',j->>'grupo_factura_id','X',true
  FROM f WHERE tabla IN ('grupo_factura_documentos','obligaciones_snapshot')
  UNION ALL
  SELECT 'DOCUMENTO',j->>'documento_id','X',true
  FROM f WHERE tabla IN (
    'grupo_factura_documentos','documentos_archivos','expediente_documentos'
  )
  UNION ALL
  SELECT 'EXPEDIENTE',j->>'expediente_id','X',false
  FROM f WHERE tabla='expediente_documentos'
  UNION ALL
  SELECT 'DOCUMENTO',j->>'id','X',true
  FROM f WHERE tabla='documentos'
  UNION ALL
  SELECT 'DOCUMENTO',j->>'nm_guia_id','X',true
  FROM f WHERE tabla='documentos'
  UNION ALL
  SELECT 'GRUPO',j->>'nm_grupo_origen','X',true
  FROM f WHERE tabla='documentos'
  UNION ALL
  SELECT 'DOCUMENTO',j->>'documento_origen_id','X',true
  FROM f WHERE tabla='documento_relaciones'
  UNION ALL
  SELECT 'DOCUMENTO',j->>'documento_destino_id','X',true
  FROM f WHERE tabla='documento_relaciones'
  UNION ALL
  SELECT 'PRINCIPAL',j->>'nm_principal_id','X',false
  FROM f WHERE tabla='documento_relaciones'
  UNION ALL
  SELECT 'DISTRIBUCION',j->>'id','X',true
  FROM f WHERE tabla='distribuciones_documentales'
  UNION ALL
  SELECT 'GRUPO',j->>'grupo_factura_id','X',false
  FROM f WHERE tabla='distribuciones_documentales'
  UNION ALL
  SELECT 'DOCUMENTO',j->>'documento_id','X',false
  FROM f WHERE tabla='distribuciones_documentales'
)
SELECT DISTINCT clase,llave,modo,validar
FROM s WHERE llave IS NOT NULL AND llave<>''
$$;

CREATE FUNCTION bbti_nm.nm_dependientes(p_clase text,p_llave text)
RETURNS TABLE(tipo char(1),clase text,llave text)
LANGUAGE plpgsql VOLATILE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE n bigint;
BEGIN
  IF p_clase='DISTRIBUCION' THEN RETURN; END IF;
  n:=p_llave::bigint;
  IF p_clase='GRUPO' AND NOT bbti_nm.nm_grupo_es_oc_os(n) THEN RETURN; END IF;

  IF p_clase='EXPEDIENTE' THEN
    RETURN QUERY
      SELECT 'V'::char(1),'CONTENEDOR'::text,c.id::text
      FROM documentos.contenedores_operativos c WHERE c.expediente_v1_id=n;
  ELSIF p_clase='CONTENEDOR' THEN
    RETURN QUERY
      SELECT 'V'::char(1),'PRINCIPAL'::text,p.id::text
      FROM documentos.documentos_operativos_principales p
      WHERE p.contenedor_operativo_id=n AND p.tipo_principal IN ('OC','OS');
  ELSIF p_clase='PRINCIPAL' THEN
    RETURN QUERY
      SELECT 'V'::char(1),'GRUPO'::text,g.id::text
      FROM documentos.grupos_factura g
      WHERE g.documento_operativo_principal_id=n
      UNION
      SELECT 'V'::char(1),'DOCUMENTO',r.documento_origen_id::text
      FROM documentos.documento_relaciones r
      WHERE r.tipo_relacion='guia_ni_oc_os' AND r.nm_principal_id=n
      UNION
      SELECT 'V'::char(1),'DOCUMENTO',r.documento_destino_id::text
      FROM documentos.documento_relaciones r
      WHERE r.tipo_relacion='guia_ni_oc_os' AND r.nm_principal_id=n;
  ELSIF p_clase='GRUPO' THEN
    RETURN QUERY
      SELECT 'V'::char(1),'DOCUMENTO'::text,m.documento_id::text
      FROM documentos.grupo_factura_documentos m
      WHERE m.grupo_factura_id=n AND m.estado='activo'
      UNION
      SELECT 'V'::char(1),'DOCUMENTO',g.factura_documento_id::text
      FROM documentos.grupos_factura g
      WHERE g.id=n AND g.factura_documento_id IS NOT NULL
      UNION
      SELECT 'R'::char(1),'DISTRIBUCION',d.id::text
      FROM bbti_nm.distribuciones_documentales d WHERE d.grupo_factura_id=n;
  ELSIF p_clase='DOCUMENTO' THEN
    RETURN QUERY
      SELECT 'V'::char(1),'PRINCIPAL'::text,p.id::text
      FROM documentos.documentos_operativos_principales p WHERE p.documento_id=n AND p.tipo_principal IN ('OC','OS')
      UNION
      SELECT 'V'::char(1),'GRUPO',g.id::text
      FROM documentos.grupos_factura g WHERE g.factura_documento_id=n AND bbti_nm.nm_grupo_es_oc_os(g.id)
      UNION
      SELECT 'V'::char(1),'DOCUMENTO',r.documento_destino_id::text
      FROM documentos.documento_relaciones r
      WHERE r.tipo_relacion='guia_ni_oc_os' AND r.documento_origen_id=n
      UNION
      SELECT 'V'::char(1),'DOCUMENTO',d.id::text
      FROM documentos.documentos d WHERE d.nm_guia_id=n
      UNION
      SELECT 'R'::char(1),'DISTRIBUCION',d.id::text
      FROM bbti_nm.distribuciones_documentales d WHERE d.documento_id=n;
  END IF;
END
$$;

-- ================= S12 =================
CREATE FUNCTION bbti_nm.nm_validar_nodo(clase text,llave text)
RETURNS void
LANGUAGE plpgsql VOLATILE
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
BEGIN
  CASE clase
    WHEN 'PRINCIPAL' THEN
      PERFORM bbti_nm.nm_exigir(NOT EXISTS(SELECT 1 FROM bbti_nm.nm_reclamaciones_documentales q
        WHERE q.principal_id=llave::bigint AND q.estado IN ('ACTIVA','CONSUMIDA')
          AND (bbti_nm.nm_contexto(q.principal_id) IS NULL
            OR NOT(q.contexto @> bbti_nm.nm_contexto(q.principal_id)))),
            'NM_CONTEXTO_RECLAMACION_NO_PUEDE_CAMBIAR');
    WHEN 'GRUPO' THEN
      PERFORM bbti_nm.nm_validar_grupo(llave::bigint);
    WHEN 'DOCUMENTO' THEN
      PERFORM bbti_nm.nm_exigir(NOT EXISTS(SELECT 1 FROM bbti_nm.nm_reclamaciones_documentales q
        WHERE q.guia_documento_id=llave::integer AND q.estado='ACTIVA'
          AND NOT bbti_nm.nm_documento_en_principal(q.guia_documento_id,q.principal_id)),
          'NM_GUIA_CON_RECLAMACION_PROVISIONAL_NO_INVALIDABLE');
      PERFORM bbti_nm.nm_validar_documento(llave::integer);
    WHEN 'DISTRIBUCION' THEN
      PERFORM bbti_nm.nm_validar_distribucion(llave::uuid);
    ELSE
      NULL;
  END CASE;
END
$$;

CREATE FUNCTION bbti_nm.nm_encolar_validacion(
 p_tipo char(1),p_clase text,p_llave text,p_cambio_real boolean DEFAULT false
) RETURNS void LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
BEGIN
 PERFORM bbti_nm.nm_exigir(p_tipo IN ('V','R') AND (p_tipo<>'R' OR p_clase='DISTRIBUCION'),
   'NM_TRABAJO_INVALIDO');
 INSERT INTO bbti_nm.nm_validaciones_pendientes AS q(transaccion,tipo,clase,llave,pendiente)
 VALUES(pg_current_xact_id(),p_tipo,p_clase,p_llave,true)
 ON CONFLICT (transaccion,tipo,clase,llave)
 DO UPDATE SET pendiente=q.pendiente OR p_cambio_real;
END
$$;

CREATE FUNCTION bbti_nm.nm_reconciliar_distribucion_focal(p_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE d bbti_nm.distribuciones_documentales%ROWTYPE; j jsonb; activa boolean;
BEGIN
  SELECT * INTO d FROM bbti_nm.distribuciones_documentales WHERE id=p_id;
  IF NOT FOUND THEN RETURN; END IF;
  IF NOT pg_try_advisory_xact_lock(hashtextextended('nm-destino:'||d.destino_id::text,0)) THEN
    RAISE EXCEPTION 'NM_DESTINO_EN_OPERACION_EXTERNA' USING ERRCODE='55P03';
  END IF;
  SELECT * INTO d FROM bbti_nm.distribuciones_documentales WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  j:=bbti_nm.nm_justificaciones(
    d.grupo_factura_id,d.documento_id,d.periodo_anio,d.periodo_mes
  );
  activa:=jsonb_array_length(j)>0;

  IF j=d.justificaciones AND activa=d.deseada THEN RETURN; END IF;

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

CREATE FUNCTION bbti_nm.nm_capturar_cambio()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE o jsonb; n jsonb; s jsonb; r record; om jsonb; nm jsonb;
BEGIN
  o:=CASE WHEN TG_OP='INSERT' THEN '{}'::jsonb ELSE to_jsonb(OLD) END;
  n:=CASE WHEN TG_OP='DELETE' THEN '{}'::jsonb ELSE to_jsonb(NEW) END;

  IF TG_TABLE_NAME IN ('grupos_factura','obligaciones_snapshot') THEN
    IF TG_TABLE_NAME='grupos_factura' THEN
      IF NOT EXISTS(SELECT 1 FROM documentos.documentos_operativos_principales p
        WHERE p.id IN (NULLIF(o->>'documento_operativo_principal_id','')::bigint,
                       NULLIF(n->>'documento_operativo_principal_id','')::bigint)
        AND p.tipo_principal IN ('OC','OS')) THEN
        IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
      END IF;
    ELSIF NOT (bbti_nm.nm_grupo_es_oc_os(NULLIF(o->>'grupo_factura_id','')::bigint)
      OR bbti_nm.nm_grupo_es_oc_os(NULLIF(n->>'grupo_factura_id','')::bigint)) THEN
      IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
    END IF;
  END IF;
  IF TG_TABLE_NAME='documento_relaciones'
     AND COALESCE(o->>'tipo_relacion','')<>'guia_ni_oc_os'
     AND COALESCE(n->>'tipo_relacion','')<>'guia_ni_oc_os' THEN
    IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  IF TG_TABLE_SCHEMA='bbti_nm' AND TG_TABLE_NAME='t_distribuciones_documentales' THEN
    IF TG_OP='UPDATE'
      AND (o-ARRAY['justificaciones','deseada','trabajo_estado','actualizado_en','evidencia',
       'control_revision','control_esperada','generacion_esperada','token_esperado'])
       =(n-ARRAY['justificaciones','deseada','trabajo_estado','actualizado_en','evidencia',
       'control_revision','control_esperada','generacion_esperada','token_esperado'])
      AND n->'justificaciones'=bbti_nm.nm_justificaciones((n->>'grupo_factura_id')::bigint,
         (n->>'documento_id')::integer,(n->>'periodo_anio')::integer,(n->>'periodo_mes')::integer)
      AND (n->>'deseada')::boolean=(jsonb_array_length(n->'justificaciones')>0)
    THEN RETURN NEW; END IF;

    IF TG_OP='UPDATE' THEN
      om:=o-ARRAY[
        'nas_estado','nas_prueba','trabajo_estado','operacion','lease_token',
        'lease_hasta','generacion','intento_id','intento_operacion',
        'intento_generacion','intento_abierto','intento_en','staging_relativa',
        'respuesta','quiescencia','ausencia_prueba','retirada_acreditada_en',
        'autorizacion_retiro','ultimo_error_codigo','actualizado_en','evidencia',
        'control_revision','control_esperada','generacion_esperada','token_esperado'
      ];
      nm:=n-ARRAY[
        'nas_estado','nas_prueba','trabajo_estado','operacion','lease_token',
        'lease_hasta','generacion','intento_id','intento_operacion',
        'intento_generacion','intento_abierto','intento_en','staging_relativa',
        'respuesta','quiescencia','ausencia_prueba','retirada_acreditada_en',
        'autorizacion_retiro','ultimo_error_codigo','actualizado_en','evidencia',
        'control_revision','control_esperada','generacion_esperada','token_esperado'
      ];
      IF om=nm THEN RETURN NEW; END IF;
    END IF;
  END IF;

  IF TG_OP='UPDATE' AND
     (o-ARRAY[
       'actualizado_en','actualizado_por','validado_en','validado_por'
     ])=(n-ARRAY[
       'actualizado_en','actualizado_por','validado_en','validado_por'
     ]) THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'clase',x.clase,'llave',x.llave,'modo',x.modo
  )),'[]'::jsonb) INTO s
  FROM bbti_nm.nm_semillas(CASE WHEN TG_TABLE_SCHEMA='bbti_nm' THEN pg_catalog.substr(TG_TABLE_NAME,3) ELSE TG_TABLE_NAME END,o,n) x;

  PERFORM bbti_nm.nm_adquirir_anclas(s);

  IF TG_WHEN='AFTER' THEN
    FOR r IN
      SELECT DISTINCT clase,llave
      FROM bbti_nm.nm_semillas(CASE WHEN TG_TABLE_SCHEMA='bbti_nm' THEN pg_catalog.substr(TG_TABLE_NAME,3) ELSE TG_TABLE_NAME END,o,n)
      WHERE validar
    LOOP
      PERFORM bbti_nm.nm_encolar_validacion('V',r.clase,r.llave,true);
      IF r.clase='DISTRIBUCION' THEN
        PERFORM bbti_nm.nm_encolar_validacion('R',r.clase,r.llave,true);
      END IF;
    END LOOP;
  END IF;

  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END
$$;

CREATE FUNCTION bbti_nm.nm_drenar_nucleo()
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE r record; d record;
BEGIN
  PERFORM bbti_nm.nm_exigir(pg_trigger_depth()>0,'NM_DRENAJE_SOLO_DESDE_EVENTOS');

  IF NOT EXISTS (
    SELECT 1 FROM bbti_nm.nm_validaciones_pendientes q
    WHERE q.transaccion=pg_current_xact_id() AND q.tipo IN ('V','R')
      AND q.pendiente
  ) THEN
    DELETE FROM bbti_nm.nm_validaciones_pendientes WHERE transaccion=pg_current_xact_id();
    RETURN;
  END IF;


  LOOP
    SELECT q.tipo,q.clase,q.llave INTO r
    FROM bbti_nm.nm_validaciones_pendientes q
    WHERE q.transaccion=pg_current_xact_id()
      AND q.tipo IN ('V','R') AND q.pendiente
    ORDER BY CASE q.tipo WHEN 'V' THEN 0 ELSE 1 END,
      bbti_nm.nm_rango_clase(q.clase),q.llave COLLATE "C"
    LIMIT 1;
    EXIT WHEN NOT FOUND;

    PERFORM bbti_nm.nm_adquirir_anclas(jsonb_build_array(
      jsonb_build_object(
        'clase',r.clase,'llave',r.llave,
        'modo',CASE WHEN r.tipo='R' THEN 'X' ELSE 'S' END
      )
    ));

    UPDATE bbti_nm.nm_validaciones_pendientes q
    SET pendiente=false
    WHERE q.transaccion=pg_current_xact_id()
      AND q.tipo=r.tipo AND q.clase=r.clase AND q.llave=r.llave;

    IF r.tipo='V' THEN
      FOR d IN SELECT * FROM bbti_nm.nm_dependientes(r.clase,r.llave)
      LOOP
        PERFORM bbti_nm.nm_encolar_validacion(
          d.tipo,d.clase,d.llave,false
        );
      END LOOP;
      PERFORM bbti_nm.nm_validar_nodo(r.clase,r.llave);
    ELSE
      PERFORM bbti_nm.nm_reconciliar_distribucion_focal(r.llave::uuid);
    END IF;
  END LOOP;

  DELETE FROM bbti_nm.nm_validaciones_pendientes
  WHERE transaccion=pg_current_xact_id();

  RETURN;
END
$$;

CREATE FUNCTION bbti_nm.nm_drenar_validaciones() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
BEGIN
 -- Depth is only a recursion optimization, never a validation/authorization exemption.
 IF pg_trigger_depth()<=1 THEN PERFORM bbti_nm.nm_drenar_nucleo(); END IF;
 RETURN NULL;
END
$$;

CREATE CONSTRAINT TRIGGER nm_drenaje_transaccional
AFTER INSERT OR UPDATE ON bbti_nm.t_nm_validaciones_pendientes
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION bbti_nm.nm_drenar_validaciones();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'expedientes','contenedores_operativos',
    'documentos_operativos_principales','grupos_factura',
    'grupo_factura_documentos','documento_relaciones',
    'documentos','documentos_archivos',
    'expediente_documentos','obligaciones_snapshot',
    'distribuciones_documentales'
  ]
  LOOP
    EXECUTE pg_catalog.format(
      'CREATE TRIGGER nm_captura_before BEFORE INSERT OR UPDATE OR DELETE ON %I.%I FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_capturar_cambio()',
      CASE WHEN t='distribuciones_documentales' THEN 'bbti_nm' ELSE 'documentos' END,
      CASE WHEN t='distribuciones_documentales' THEN 't_distribuciones_documentales' ELSE t END);
    EXECUTE pg_catalog.format(
      'CREATE TRIGGER z_nm_captura_after AFTER INSERT OR UPDATE OR DELETE ON %I.%I FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_capturar_cambio()',
      CASE WHEN t='distribuciones_documentales' THEN 'bbti_nm' ELSE 'documentos' END,
      CASE WHEN t='distribuciones_documentales' THEN 't_distribuciones_documentales' ELSE t END);
  END LOOP;
END
$$;

-- ================= S13 =================
-- S13: transport remains carga_operaciones/P3; no business guards on ordinary transport updates.
ALTER TABLE documentos.carga_operaciones
 ADD COLUMN nm_revision_recuperacion bigint NOT NULL DEFAULT 0 CHECK(nm_revision_recuperacion>=0),
 ADD COLUMN nm_equivalencia_almacen varchar(64),
 ADD COLUMN nm_equivalencia_vigente boolean NOT NULL DEFAULT false,
 ADD COLUMN nm_contexto_almacen jsonb;
ALTER TABLE documentos.carga_operaciones ADD CONSTRAINT nm_equivalencia_carga_ck CHECK((
 (nm_equivalencia_almacen IS NULL AND NOT nm_equivalencia_vigente AND nm_contexto_almacen IS NULL)
 OR (operacion_tipo='carga_segura' AND nm_equivalencia_almacen ~ '^[0-9a-f]{64}$'
   AND jsonb_typeof(nm_contexto_almacen)='object'
   AND canal_ingreso IN ('ALMACEN_LEGACY_UPLOAD_GUIA','ALMACEN_LEGACY_UPLOAD_NOTA_INGRESO'))
) IS TRUE);
CREATE UNIQUE INDEX nm_equivalencia_almacen_vigente_uq
 ON documentos.carga_operaciones(nm_equivalencia_almacen) WHERE nm_equivalencia_vigente;
DROP INDEX documentos.uq_carga_operaciones_scope_hash_bloqueante;
CREATE UNIQUE INDEX uq_carga_operaciones_scope_hash_bloqueante
 ON documentos.carga_operaciones(workspace_id,empresa_codigo,hash_sha256)
 WHERE operacion_tipo='carga_segura' AND nm_equivalencia_almacen IS NULL
 AND estado IN ('iniciada','almacenada','completada','requiere_reconciliacion');

CREATE FUNCTION bbti_nm.nm_actor_contexto(p_actor integer,p_workspace integer,p_principal bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE c jsonb;
BEGIN
 c:=bbti_nm.nm_r4_bloquear_contexto(p_principal);
 PERFORM 1 FROM auth.usuario_workspaces w JOIN core.sistemas s ON s.id=w.sistema_id
 WHERE w.id=p_workspace AND w.usuario_id=p_actor AND w.empresa_codigo=c->>'empresa'
 AND w.cliente_destino_id=(c->>'clienteId')::integer AND w.estado='activo'
 AND s.codigo='DOCUMENTAL' AND s.estado='activo'
 AND (w.vigencia_desde IS NULL OR w.vigencia_desde<=CURRENT_DATE)
 AND (w.vigencia_hasta IS NULL OR w.vigencia_hasta>=CURRENT_DATE) FOR SHARE OF w;
 PERFORM bbti_nm.nm_exigir(FOUND,'NM_ACTOR_CONTEXTO_NO_AUTORIZADO');
 RETURN c;
END
$$;

CREATE FUNCTION bbti_nm.nm_equivalencia_almacen(c jsonb,h text,m text,b bigint,bucket text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
 SELECT encode(sha256(convert_to(jsonb_build_array('nm-almacen-v1',
 c->>'empresa',c->'clienteId',c->'expedienteId',c->'principalId',c->'documentoBaseId',
 c->>'tipoDocumental',c->>'tipoRelacion',
 CASE WHEN c->>'tipoDocumental'='NOTA_INGRESO' THEN c->>'guiaDocumentoId' ELSE c->>'grupoOrigenId' END,
 h,lower(m),b,bucket)::text,'UTF8')),'hex')
$$;

CREATE FUNCTION bbti_nm.nm_almacen_reservar(p jsonb,p_actor integer,p_workspace integer)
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

CREATE FUNCTION bbti_nm.nm_proteger_admision_p3()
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
    PERFORM bbti_nm.nm_exigir((NEW.metadata->'nmConfirmacion'-'resultado')
      =(OLD.metadata->'nmConfirmacion'-'resultado') AND
      (OLD.metadata#>'{nmConfirmacion,resultado}' IS NULL OR
       NEW.metadata#>'{nmConfirmacion,resultado}'=OLD.metadata#>'{nmConfirmacion,resultado}'),
       'NM_CONFIRMACION_RESERVADA_INMUTABLE');
  END IF;
  PERFORM bbti_nm.nm_exigir(NOT EXISTS(SELECT 1 FROM jsonb_each(COALESCE(OLD.metadata->'nmAlmacenAliases','{}'::jsonb)) e
    WHERE NEW.metadata->'nmAlmacenAliases'->e.key IS DISTINCT FROM e.value), 'NM_ALIASES_ORIGINALES_NO_BORRABLES');
 END IF;
 IF OLD.nm_equivalencia_almacen IS NOT NULL THEN
   PERFORM bbti_nm.nm_exigir(NEW.metadata->'r2IdentityV2'=OLD.metadata->'r2IdentityV2'
    AND (NEW.metadata->'r2RecoveryV1'-ARRAY['phase','storageBucket','storageKey'])
       =(OLD.metadata->'r2RecoveryV1'-ARRAY['phase','storageBucket','storageKey'])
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
CREATE TRIGGER nm_admision_p3 BEFORE INSERT OR UPDATE ON documentos.carga_operaciones
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_proteger_admision_p3();

CREATE FUNCTION bbti_nm.nm_almacen_guardar_borrador(
 p_operacion bigint,p_revision bigint,p_borrador jsonb,p_actor integer,p_workspace integer,p_request text
) RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE o documentos.carga_operaciones%ROWTYPE;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 SELECT * INTO o FROM documentos.carga_operaciones WHERE id=p_operacion;
 PERFORM bbti_nm.nm_exigir(FOUND AND o.nm_contexto_almacen IS NOT NULL,'NM_OPERACION_NO_COMPARTIDA');
 PERFORM bbti_nm.nm_actor_contexto(p_actor,p_workspace,(o.nm_contexto_almacen->>'principalId')::bigint);
 SELECT * INTO o FROM documentos.carga_operaciones WHERE id=p_operacion FOR UPDATE;
 PERFORM bbti_nm.nm_exigir(o.nm_revision_recuperacion=p_revision AND o.nm_equivalencia_vigente
  AND NOT(o.metadata ? 'nmConfirmacion') AND NOT(o.metadata ? 'nmCancelacionPreparada')
  AND jsonb_typeof(p_borrador)='object','NM_BORRADOR_STALE_O_CONFIRMACION_RESERVADA');
 UPDATE documentos.carga_operaciones SET nm_revision_recuperacion=nm_revision_recuperacion+1,
  metadata=jsonb_set(metadata,'{nmBorrador}',p_borrador,true)
    ||jsonb_build_object('nmBorradorAuditoria',jsonb_build_object('actorEfectivoId',p_actor,
      'workspaceEfectivoId',p_workspace,'requestId',p_request,'fecha',clock_timestamp())),
  actualizado_en=clock_timestamp()
 WHERE id=p_operacion RETURNING nm_revision_recuperacion INTO p_revision;
 RETURN p_revision;
END
$$;

CREATE FUNCTION bbti_nm.nm_almacen_reclamar_confirmacion(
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

CREATE FUNCTION bbti_nm.nm_almacen_registrar_confirmacion(
 p_operacion bigint,p_id uuid,p_documento integer,p_archivo integer,p_actor integer,p_workspace integer,p_request text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE o documentos.carga_operaciones%ROWTYPE; resultado jsonb;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 SELECT * INTO o FROM documentos.carga_operaciones WHERE id=p_operacion;
 PERFORM bbti_nm.nm_exigir(FOUND AND o.nm_contexto_almacen IS NOT NULL,'NM_OPERACION_NO_COMPARTIDA');
 PERFORM bbti_nm.nm_actor_contexto(p_actor,p_workspace,(o.nm_contexto_almacen->>'principalId')::bigint);
 SELECT * INTO o FROM documentos.carga_operaciones WHERE id=p_operacion FOR UPDATE;
 PERFORM bbti_nm.nm_exigir(o.metadata#>>'{nmConfirmacion,id}'=p_id::text
   AND o.documento_id=p_documento AND o.archivo_id=p_archivo
   AND EXISTS(SELECT 1 FROM documentos.documentos d JOIN documentos.documentos_archivos f ON f.documento_id=d.id
     WHERE d.id=p_documento AND f.id=p_archivo AND f.carga_operacion_id=o.id
       AND d.estado='confirmado' AND f.hash_sha256=o.hash_sha256 AND bbti_nm.nm_tamano_archivo_acreditado(f.id,f.documento_id,f.hash_sha256)=o.tamano_bytes),
     'NM_CONFIRMACION_RESULTADO_NO_ACREDITADO');
 resultado:=jsonb_build_object('documentoId',p_documento,'archivoId',p_archivo,'operacionId',o.id);
 IF o.metadata#>'{nmConfirmacion,resultado}' IS NOT NULL THEN
   PERFORM bbti_nm.nm_exigir(o.metadata#>'{nmConfirmacion,resultado}'=resultado,
     'NM_REPLAY_CONFIRMACION_RESULTADO_DIFERENTE');RETURN resultado;
 END IF;
 UPDATE documentos.carga_operaciones SET metadata=jsonb_set(metadata,'{nmConfirmacion,resultado}',resultado,true)
  ||jsonb_build_object('nmConfirmacionAuditoria',jsonb_build_object('actorEfectivoId',p_actor,
    'workspaceEfectivoId',p_workspace,'requestId',p_request,'fecha',clock_timestamp())),actualizado_en=clock_timestamp()
 WHERE id=p_operacion;
 RETURN resultado;
END
$$;

CREATE FUNCTION bbti_nm.nm_almacen_cancelar_preput_guia(
 p_operacion bigint,p_fingerprint text,p_actor integer,p_workspace integer,p_request text
) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE o documentos.carga_operaciones%ROWTYPE;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 SELECT * INTO o FROM documentos.carga_operaciones WHERE id=p_operacion;
 PERFORM bbti_nm.nm_exigir(FOUND AND o.nm_contexto_almacen IS NOT NULL,'NM_OPERACION_NO_COMPARTIDA');
 PERFORM bbti_nm.nm_actor_contexto(p_actor,p_workspace,(o.nm_contexto_almacen->>'principalId')::bigint);
 SELECT * INTO o FROM documentos.carga_operaciones WHERE id=p_operacion FOR UPDATE;
 IF NOT o.nm_equivalencia_vigente AND o.metadata#>>'{nmCancelacionFinal,tipo}'='PREPUT_GUIA' THEN RETURN; END IF;
 PERFORM bbti_nm.nm_exigir(o.nm_equivalencia_vigente AND o.payload_fingerprint=p_fingerprint
  AND o.nm_contexto_almacen->>'tipoDocumental'='GUIA_REMISION'
  AND o.estado='iniciada' AND NOT o.requiere_reconciliacion AND o.documento_id IS NULL AND o.archivo_id IS NULL
  AND o.storage_provider IS NULL AND o.storage_key IS NULL
  AND o.metadata#>>'{r2RecoveryV1,phase}'='PRE_PUT' AND NOT(o.metadata ? 'nmConfirmacion')
  AND NOT EXISTS(SELECT 1 FROM documentos.documentos_archivos f WHERE f.carga_operacion_id=o.id)
  AND NOT EXISTS(SELECT 1 FROM documentos.archivados_documentales a WHERE a.contexto->>'cargaOperacionId'=o.id::text),
  'NM_GUIA_CANCELACION_REQUIERE_CONCILIACION');
 UPDATE documentos.carga_operaciones SET nm_equivalencia_vigente=false,estado='fallida',
  fallida_en=clock_timestamp(),actualizado_en=clock_timestamp(),error_codigo='NM_RECEPCION_CANCELADA',
  metadata=metadata||jsonb_build_object('nmCancelacionFinal',jsonb_build_object('tipo','PREPUT_GUIA',
    'actorEfectivoId',p_actor,'requestId',p_request,'fecha',clock_timestamp())) WHERE id=o.id;
END
$$;

-- ================= S14 =================
CREATE FUNCTION bbti_nm.nm_abrir_grupo(
  p_principal bigint,p_clave uuid,p_fingerprint text,p_contexto jsonb,p_actor bigint
) RETURNS bigint
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE g documentos.grupos_factura%ROWTYPE; c jsonb;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
  c:=bbti_nm.nm_contexto(p_principal);
  PERFORM bbti_nm.nm_exigir(
    c IS NOT NULL AND p_contexto @> c
    AND p_clave IS NOT NULL
    AND p_fingerprint ~ '^[0-9a-f]{64}$'
    AND p_actor IS NOT NULL,
    'NM_APERTURA_INPUT_INVALIDO'
  );

  PERFORM bbti_nm.nm_adquirir_anclas(jsonb_build_array(
    jsonb_build_object('clase','PRINCIPAL','llave',p_principal::text,'modo','X')
  ));

  INSERT INTO documentos.grupos_factura(
    documento_operativo_principal_id,factura_documento_id,
    origen_obligacion,estado,metadata,creado_por,
    nm_fase,nm_apertura_clave,nm_apertura_contexto,
    nm_apertura_fingerprint,nm_evidencia
  )
  VALUES(
    p_principal,NULL,'FACTURA','pendiente_revision','{}'::jsonb,p_actor,
    'RESERVADA',p_clave,p_contexto,p_fingerprint,
    jsonb_build_array(jsonb_build_object(
      'evento','APERTURA','actorId',p_actor,'fecha',clock_timestamp()
    ))
  )
  ON CONFLICT DO NOTHING;

  SELECT * INTO g FROM documentos.grupos_factura
  WHERE nm_apertura_clave=p_clave FOR UPDATE;

  PERFORM bbti_nm.nm_exigir(
    FOUND
    AND g.documento_operativo_principal_id=p_principal
    AND g.nm_apertura_contexto=p_contexto
    AND g.nm_apertura_fingerprint=p_fingerprint,
    'NM_APERTURA_REPLAY_INCOMPATIBLE'
  );

  RETURN g.id;
END
$$;


CREATE FUNCTION bbti_nm.nm_r4_bloquear_contexto(p_principal bigint)
RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE
  contenedor bigint;
  expediente bigint;
  c jsonb;
BEGIN
  SELECT p.contenedor_operativo_id,co.expediente_v1_id
  INTO contenedor,expediente
  FROM documentos.documentos_operativos_principales p
  JOIN documentos.contenedores_operativos co
    ON co.id=p.contenedor_operativo_id
  WHERE p.id=p_principal AND p.tipo_principal IN ('OC','OS');

  PERFORM bbti_nm.nm_exigir(
    contenedor IS NOT NULL AND expediente IS NOT NULL,
    'NM_PRINCIPAL_OC_OS_REQUERIDO'
  );

  PERFORM 1 FROM documentos.expedientes e
  WHERE e.id=expediente FOR SHARE NOWAIT;
  PERFORM 1 FROM documentos.contenedores_operativos co
  WHERE co.id=contenedor FOR SHARE NOWAIT;
  PERFORM 1 FROM documentos.documentos_operativos_principales p
  WHERE p.id=p_principal FOR SHARE NOWAIT;

  IF NOT EXISTS (
    SELECT 1
    FROM documentos.documentos_operativos_principales p
    JOIN documentos.contenedores_operativos co
      ON co.id=p.contenedor_operativo_id
    WHERE p.id=p_principal
      AND p.contenedor_operativo_id=contenedor
      AND co.expediente_v1_id=expediente
  ) THEN
    RAISE EXCEPTION 'NM_CONTEXTO_CAMBIO_DURANTE_LOCK'
      USING ERRCODE='40001';
  END IF;

  c:=bbti_nm.nm_contexto(p_principal);
  PERFORM bbti_nm.nm_exigir(c IS NOT NULL,'NM_CONTEXTO_NO_VIGENTE');
  RETURN c;
END
$$;

CREATE FUNCTION bbti_nm.nm_r4_bloquear_reclamacion(p_id uuid)
RETURNS bbti_nm.nm_reclamaciones_documentales
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE
  r bbti_nm.nm_reclamaciones_documentales%ROWTYPE;
  principal bigint;
  grupo bigint;
  guia integer;
  c jsonb;
BEGIN
  SELECT principal_id,grupo_factura_id,guia_documento_id
  INTO principal,grupo,guia
  FROM bbti_nm.nm_reclamaciones_documentales WHERE id=p_id;

  PERFORM bbti_nm.nm_exigir(
    principal IS NOT NULL,'NM_RECLAMACION_INEXISTENTE'
  );
  c:=bbti_nm.nm_r4_bloquear_contexto(principal);

  IF grupo IS NOT NULL THEN
    PERFORM 1 FROM documentos.grupos_factura
    WHERE id=grupo FOR UPDATE NOWAIT;
  END IF;
  IF guia IS NOT NULL THEN
    PERFORM 1 FROM documentos.documentos
    WHERE id=guia FOR UPDATE NOWAIT;
  END IF;

  SELECT * INTO r
  FROM bbti_nm.nm_reclamaciones_documentales
  WHERE id=p_id FOR UPDATE NOWAIT;

  PERFORM bbti_nm.nm_exigir(
    FOUND AND r.principal_id=principal
    AND r.grupo_factura_id IS NOT DISTINCT FROM grupo
    AND r.guia_documento_id IS NOT DISTINCT FROM guia
    AND r.contexto @> c,
    'NM_RECLAMACION_CONTEXTO_INCOMPATIBLE'
  );
  RETURN r;
END
$$;

CREATE FUNCTION bbti_nm.nm_r4_vincular_carga(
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
    AND (
      o.expediente_id=(c->>'expedienteId')::bigint
      OR (
        o.operacion_tipo='tmp'
        AND o.metadata#>>'{comprasFactura,expedienteId}'
          =c->>'expedienteId'
        AND o.metadata#>>'{comprasFactura,documentoBaseId}'
          =c->>'documentoBaseId'
      )
    )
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

CREATE FUNCTION bbti_nm.nm_r4_consumir_reclamacion(
  p_id uuid,p_documento integer,p_fingerprint text,p_actor bigint,p_workspace integer,p_request_id text
) RETURNS bbti_nm.nm_reclamaciones_documentales
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE
  r bbti_nm.nm_reclamaciones_documentales%ROWTYPE;
  d documentos.documentos%ROWTYPE;
  o documentos.carga_operaciones%ROWTYPE;
  clave text;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
  PERFORM bbti_nm.nm_exigir(
    p_actor>0 AND NULLIF(btrim(p_request_id),'') IS NOT NULL,
    'NM_ACTOR_REQUEST_REQUERIDOS'
  );
  r:=bbti_nm.nm_r4_bloquear_reclamacion(p_id);
  PERFORM bbti_nm.nm_actor_contexto(p_actor::integer,p_workspace,r.principal_id);
  PERFORM bbti_nm.nm_exigir(
    r.fingerprint=p_fingerprint,'NM_CONSUMO_FINGERPRINT_DIFERENTE'
  );

  PERFORM bbti_nm.nm_exigir(r.fingerprint=p_fingerprint,'NM_FINGERPRINT_CONSUMO_DIFERENTE');
  PERFORM bbti_nm.nm_exigir(r.documento_id IS NULL OR r.documento_id=p_documento,'NM_DOCUMENTO_PREVIAMENTE_RECLAMADO_DIFERENTE');
  IF r.estado='CONSUMIDA' THEN
    PERFORM bbti_nm.nm_exigir(
      r.documento_id=p_documento,'NM_REPLAY_CONSUMO_DIFERENTE'
    );
    RETURN r;
  END IF;
  PERFORM bbti_nm.nm_exigir(
    r.estado='ACTIVA' AND r.cancelacion_intento IS NULL
    AND (r.documento_id IS NULL OR r.documento_id=p_documento),
    'NM_RECLAMACION_NO_CONSUMIBLE'
  );

  IF r.carga_operacion_id IS NOT NULL THEN
    SELECT * INTO o FROM documentos.carga_operaciones
    WHERE id=r.carga_operacion_id FOR UPDATE;
    PERFORM bbti_nm.nm_exigir(
      FOUND AND o.documento_id=p_documento,
      'NM_CONSUMO_NO_CORRESPONDE_A_CARGA'
    );
  END IF;

  SELECT * INTO d FROM documentos.documentos
  WHERE id=p_documento FOR UPDATE;
  PERFORM bbti_nm.nm_exigir(
    FOUND AND d.tipo_documental=r.tipo AND d.estado='confirmado'
    AND bbti_nm.nm_documento_en_principal(d.id,r.principal_id),
    'NM_DOCUMENTO_CONSUMO_INCOMPATIBLE'
  );

  clave:=bbti_nm.nm_clave_comercial(
    d.cliente_abreviatura,d.tipo_documental,
    d.ruc_emisor,d.serie,d.numero
  );
  PERFORM bbti_nm.nm_exigir(
    clave IS NOT NULL AND r.identidad=clave,
    'NM_IDENTIDAD_CONSUMO_DIFERENTE'
  );

  IF r.tipo='FACTURA' THEN
    PERFORM bbti_nm.nm_exigir(
      EXISTS (
        SELECT 1 FROM documentos.grupos_factura g
        WHERE g.id=r.grupo_factura_id
          AND g.documento_operativo_principal_id=r.principal_id
          AND g.nm_fase='CON_FACTURA'
          AND g.factura_documento_id=d.id AND g.estado<>'anulado'
      )
      AND EXISTS (
        SELECT 1 FROM documentos.obligaciones_snapshot s
        WHERE s.grupo_factura_id=r.grupo_factura_id
      ),
      'NM_CONSUMO_FACTURA_REQUIERE_FUNDADORA_Y_SNAPSHOT'
    );
  ELSE
    PERFORM bbti_nm.nm_exigir(
      EXISTS (
        SELECT 1 FROM documentos.documento_relaciones x
        WHERE x.tipo_relacion='guia_ni_oc_os' AND x.nm_activa
          AND x.nm_principal_id=r.principal_id
          AND x.documento_origen_id=r.guia_documento_id
          AND x.documento_destino_id=d.id
      ),
      'NM_CONSUMO_NI_REQUIERE_RELACION_EXPLICITA'
    );
  END IF;

  UPDATE bbti_nm.nm_reclamaciones_documentales
  SET revision_esperada=r.revision, identidad=clave,documento_id=d.id,estado='CONSUMIDA',
      evidencia=evidencia||jsonb_build_array(jsonb_build_object(
        'evento','RECLAMACION_CONSUMIDA','actorEfectivoId',p_actor,
        'documentoId',d.id,'requestId',p_request_id,
        'fecha',clock_timestamp()
      ))
  WHERE id=p_id
  RETURNING * INTO r;
  RETURN r;
END
$$;



CREATE FUNCTION bbti_nm.nm_r4_crear_reclamacion(
  p_id uuid,p_tipo text,p_grupo bigint,p_guia integer,
  p_principal bigint,p_contexto jsonb,p_fingerprint text,
  p_identidad text,p_documento integer,p_actor bigint,p_workspace integer,p_request_id text
) RETURNS bbti_nm.nm_reclamaciones_documentales
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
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
        FROM documentos.documentos d
        WHERE d.cliente_abreviatura=c->>'empresa'
          AND COALESCE(d.estado,'') NOT IN ('anulado','duplicado_versionado')
          AND (p_documento IS NULL OR d.id<>p_documento)
          AND (
            d.clave_documental=p_identidad
            OR EXISTS (
              SELECT 1 FROM documentos.ocr_resultados o
              WHERE o.documento_id=d.id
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
$$;





CREATE FUNCTION bbti_nm.nm_r4_validar_enlace_grupo(p_grupo bigint)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
BEGIN
  PERFORM bbti_nm.nm_validar_grupo(p_grupo);
END
$$;

CREATE FUNCTION bbti_nm.nm_r4_verificar_enlace()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE anterior bigint; nuevo bigint;
BEGIN
  IF TG_TABLE_NAME='grupos_factura' THEN
    IF TG_OP<>'INSERT' THEN anterior:=OLD.id; END IF;
    IF TG_OP<>'DELETE' THEN nuevo:=NEW.id; END IF;
  ELSE
    IF TG_OP<>'INSERT' THEN anterior:=OLD.grupo_factura_id; END IF;
    IF TG_OP<>'DELETE' THEN nuevo:=NEW.grupo_factura_id; END IF;
  END IF;
  IF anterior IS NOT NULL THEN PERFORM bbti_nm.nm_r4_validar_enlace_grupo(anterior); END IF;
  IF nuevo IS NOT NULL AND nuevo IS DISTINCT FROM anterior THEN
    PERFORM bbti_nm.nm_r4_validar_enlace_grupo(nuevo);
  END IF;
  RETURN NULL;
END
$$;

CREATE CONSTRAINT TRIGGER nm_r4_grupo_consumo_final
AFTER INSERT OR UPDATE ON documentos.grupos_factura
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_r4_verificar_enlace();

CREATE CONSTRAINT TRIGGER nm_r4_reclamacion_consumo_final
AFTER INSERT OR UPDATE ON bbti_nm.t_nm_reclamaciones_documentales
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_r4_verificar_enlace();

CREATE CONSTRAINT TRIGGER nm_r4_snapshot_consumo_final
AFTER INSERT OR UPDATE OR DELETE ON documentos.obligaciones_snapshot
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_r4_verificar_enlace();


CREATE FUNCTION bbti_nm.nm_clave_formulario(empresa text,tipo text,m jsonb)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
 SELECT bbti_nm.nm_clave_comercial(empresa,tipo,
  COALESCE(m->>'ruc',m->>'rucProveedor',m->>'rucEmisor'),m->>'serie',m->>'numero')
$$;

CREATE FUNCTION bbti_nm.nm_r4_fijar_identidad(
 p_id uuid,p_fingerprint text,p_metadata jsonb,p_documento integer,p_archivo integer,
 p_actor integer,p_workspace integer,p_request text
) RETURNS bbti_nm.nm_reclamaciones_documentales
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE r bbti_nm.nm_reclamaciones_documentales%ROWTYPE; c jsonb; k text;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 SELECT * INTO r FROM bbti_nm.nm_reclamaciones_documentales WHERE id=p_id;
 PERFORM bbti_nm.nm_exigir(FOUND,'NM_RECLAMACION_INEXISTENTE');
 c:=bbti_nm.nm_contexto(r.principal_id);k:=bbti_nm.nm_clave_formulario(c->>'empresa',r.tipo,p_metadata);
 PERFORM bbti_nm.nm_exigir(k IS NOT NULL,'NM_IDENTIDAD_COMERCIAL_INCOMPLETA');
 PERFORM bbti_nm.nm_comercial_tocar(k);
 c:=bbti_nm.nm_actor_contexto(p_actor,p_workspace,r.principal_id);
 r:=bbti_nm.nm_r4_bloquear_reclamacion(p_id);
 PERFORM bbti_nm.nm_exigir(r.estado='ACTIVA' AND r.cancelacion_intento IS NULL
  AND r.fingerprint=p_fingerprint AND (r.identidad IS NULL OR r.identidad=k),
  'NM_FIJACION_IDENTIDAD_NO_ADMITIDA');
 IF p_documento IS NOT NULL OR p_archivo IS NOT NULL THEN
  PERFORM bbti_nm.nm_exigir(p_documento IS NOT NULL AND p_archivo IS NOT NULL
   AND EXISTS(SELECT 1 FROM documentos.documentos_archivos f
    JOIN documentos.carga_operaciones o ON o.id=f.carga_operacion_id
    WHERE f.id=p_archivo AND f.documento_id=p_documento AND o.id=r.carga_operacion_id
     AND o.documento_id=p_documento AND o.archivo_id=f.id
     AND f.hash_sha256=o.hash_sha256 AND bbti_nm.nm_tamano_archivo_acreditado(f.id,f.documento_id,f.hash_sha256)=o.tamano_bytes
     AND f.empresa_codigo=c->>'empresa' AND f.cliente_destino_id=(c->>'clienteId')::integer
     AND f.expediente_id=(c->>'expedienteId')::bigint),
    'NM_CANDIDATO_PROPIO_NO_ACREDITADO');
 END IF;
 -- Ignore only the exact own candidate proven by operation/file, never a free input ID.
 PERFORM bbti_nm.nm_comprobar_antecedente(k,p_documento,r.id);
 UPDATE bbti_nm.nm_reclamaciones_documentales SET revision_esperada=r.revision, identidad=k,
  documento_id=COALESCE(documento_id,p_documento),evidencia=evidencia||jsonb_build_array(jsonb_build_object(
   'evento','IDENTIDAD_FIJADA','identidad',k,'actorEfectivoId',p_actor,'requestId',p_request,
   'fecha',clock_timestamp())) WHERE id=p_id RETURNING * INTO r;
 RETURN r;
END
$$;

CREATE FUNCTION bbti_nm.nm_r4_preparar_cancelacion(
 p_id uuid,p_revision bigint,p_intento uuid,p_actor integer,p_workspace integer,p_request text,p_motivo text
) RETURNS bbti_nm.nm_reclamaciones_documentales
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE r bbti_nm.nm_reclamaciones_documentales%ROWTYPE; c jsonb;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 SELECT * INTO r FROM bbti_nm.nm_reclamaciones_documentales WHERE id=p_id;
 PERFORM bbti_nm.nm_exigir(FOUND,'NM_RECLAMACION_INEXISTENTE');
 c:=bbti_nm.nm_actor_contexto(p_actor,p_workspace,r.principal_id);
 r:=bbti_nm.nm_r4_bloquear_reclamacion(p_id);
 IF r.estado='CANCELADA' THEN RETURN r; END IF;
 IF r.cancelacion_intento=p_intento THEN RETURN r; END IF;
 PERFORM bbti_nm.nm_exigir(r.estado='ACTIVA' AND r.revision=p_revision
  AND r.cancelacion_intento IS NULL AND p_intento IS NOT NULL
  AND NULLIF(p_request,'') IS NOT NULL AND NULLIF(p_motivo,'') IS NOT NULL,
  'NM_PREPARACION_CANCELACION_CAS_RECHAZADA');
 PERFORM bbti_nm.nm_exigir(r.documento_id IS NULL AND NOT EXISTS(
   SELECT 1 FROM documentos.documentos_archivos f WHERE f.carga_operacion_id=r.carga_operacion_id),
   'NM_CANCELACION_CON_EFECTO_DOCUMENTAL_REQUIERE_RESOLUCION');
 IF r.carga_operacion_id IS NOT NULL THEN
  PERFORM 1 FROM documentos.carga_operaciones WHERE id=r.carga_operacion_id FOR UPDATE;
  UPDATE documentos.carga_operaciones SET actualizado_en=clock_timestamp(),
   metadata=metadata||jsonb_build_object('nmCancelacionPreparada',jsonb_build_object(
    'reclamacionId',r.id,'intentoId',p_intento,'actorEfectivoId',p_actor,'requestId',p_request))
   WHERE id=r.carga_operacion_id;
 END IF;
 UPDATE bbti_nm.nm_reclamaciones_documentales SET revision_esperada=r.revision, cancelacion_intento=p_intento,
  cancelacion_solicitada_en=clock_timestamp(),evidencia=evidencia||jsonb_build_array(jsonb_build_object(
   'evento','CANCELACION_PREPARADA','intentoId',p_intento,'motivo',p_motivo,
   'actorEfectivoId',p_actor,'requestId',p_request,'fecha',clock_timestamp()))
 WHERE id=p_id RETURNING * INTO r;
 RETURN r;
END
$$;

CREATE FUNCTION bbti_nm.nm_r4_finalizar_cancelacion(
 p_id uuid,p_revision bigint,p_intento uuid,p_auditoria bigint,p_actor integer,p_workspace integer,p_request text
) RETURNS bbti_nm.nm_reclamaciones_documentales
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE r bbti_nm.nm_reclamaciones_documentales%ROWTYPE; o documentos.carga_operaciones%ROWTYPE;
 c jsonb; prueba jsonb; preput boolean:=false;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 SELECT * INTO r FROM bbti_nm.nm_reclamaciones_documentales WHERE id=p_id;
 PERFORM bbti_nm.nm_exigir(FOUND,'NM_RECLAMACION_INEXISTENTE');
 c:=bbti_nm.nm_actor_contexto(p_actor,p_workspace,r.principal_id);
 r:=bbti_nm.nm_r4_bloquear_reclamacion(p_id);
 IF r.estado='CANCELADA' THEN
  PERFORM bbti_nm.nm_exigir(r.cancelacion_intento=p_intento,'NM_REPLAY_CANCELACION_DIFERENTE');
  RETURN r;
 END IF;
 PERFORM bbti_nm.nm_exigir(r.estado='ACTIVA' AND r.revision=p_revision
  AND r.cancelacion_intento=p_intento AND r.documento_id IS NULL
  AND NOT EXISTS(SELECT 1 FROM documentos.documentos_archivos f WHERE f.carga_operacion_id=r.carga_operacion_id)
  AND NOT EXISTS(SELECT 1 FROM documentos.grupos_factura g WHERE g.id=r.grupo_factura_id
    AND (g.factura_documento_id IS NOT NULL OR EXISTS(SELECT 1 FROM documentos.obligaciones_snapshot s
      WHERE s.grupo_factura_id=g.id))), 'NM_CANCELACION_CON_EFECTOS_O_REVISION_DISTINTA');
 IF r.carga_operacion_id IS NOT NULL THEN
  SELECT * INTO o FROM documentos.carga_operaciones WHERE id=r.carga_operacion_id FOR UPDATE;
  PERFORM bbti_nm.nm_exigir(FOUND AND o.documento_id IS NULL AND o.archivo_id IS NULL,'NM_CANCELACION_CON_MATERIALIZACION');
  preput:=o.operacion_tipo='carga_segura' AND o.estado='iniciada' AND NOT o.requiere_reconciliacion
    AND o.storage_provider IS NULL AND o.storage_key IS NULL
    AND o.metadata#>>'{r2RecoveryV1,phase}'='PRE_PUT';
 ELSE preput:=true; END IF;
 -- Unconfirmed physical reservations also require real reconciliation; their identity is never deleted.
 IF EXISTS(SELECT 1 FROM documentos.archivados_documentales a WHERE
   a.contexto->>'reclamacionId'=r.id::text OR
   (o.id IS NOT NULL AND (a.contexto->>'cargaOperacionId'=o.id::text
     OR (a.r2_bucket=o.storage_bucket AND a.r2_key IN(o.storage_key,o.destino_storage_key,o.metadata->>'destinoReservado')))))
 THEN preput:=false; END IF;
 IF NOT preput THEN
  SELECT e.despues INTO prueba FROM core.auditoria_eventos e
  WHERE e.id=p_auditoria AND e.accion='NM_CANCELACION_FISICA_VERIFICADA'
    AND e.empresa_codigo=c->>'empresa' AND e.entidad_id=r.id::text
    AND e.usuario_id=p_actor ;
  PERFORM bbti_nm.nm_exigir(FOUND AND prueba @> jsonb_build_object(
    'reclamacionId',r.id,'intentoId',p_intento,'cargaOperacionId',r.carga_operacion_id,
    'resultado','SIN_EFECTOS','ejecutorDetenido',true)
    AND (prueba->>'verificadoEn')::timestamptz>=r.cancelacion_solicitada_en
    AND (prueba->>'verificadoEn')::timestamptz<=clock_timestamp()
    AND prueba->>'evidenciaSha256' ~ '^[0-9a-f]{64}$'
    AND jsonb_typeof(prueba->'objetos')='array' AND jsonb_array_length(prueba->'objetos')>0
    AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(prueba->'objetos') x
      WHERE (x->>'ausente') IS DISTINCT FROM 'true' OR x->>'respuestaHttp' IS DISTINCT FROM '404'
        OR NULLIF(x->>'cuenta','') IS NULL OR NULLIF(x->>'bucket','') IS NULL OR NULLIF(x->>'key','') IS NULL),
    'NM_CANCELACION_SIN_EVIDENCIA_FISICA_INSTITUCIONAL');
  PERFORM bbti_nm.nm_exigir(NOT EXISTS(SELECT 1 FROM documentos.archivados_documentales a
    WHERE (a.contexto->>'reclamacionId'=r.id::text OR
      (o.id IS NOT NULL AND a.r2_bucket=o.storage_bucket AND a.r2_key IN(o.storage_key,o.destino_storage_key)))
    AND (a.confirmado_en IS NOT NULL OR a.trabajo_estado='PROCESANDO'
      OR a.eliminacion_intento_id IS NOT NULL OR NOT EXISTS(
       SELECT 1 FROM jsonb_array_elements(prueba->'objetos') x
       WHERE x->>'cuenta'=a.r2_cuenta AND x->>'bucket'=a.r2_bucket AND x->>'key'=a.r2_key))),
    'NM_RESERVA_FISICA_NO_CONCILIADA');
  PERFORM bbti_nm.nm_exigir(o.storage_key IS NULL OR EXISTS(
    SELECT 1 FROM jsonb_array_elements(prueba->'objetos') x WHERE x->>'bucket'=o.storage_bucket AND x->>'key'=o.storage_key),
    'NM_OBJETO_ORIGINAL_NO_INSPECCIONADO');
 END IF;
 IF o.id IS NOT NULL THEN
  UPDATE documentos.carga_operaciones SET estado='fallida',requiere_reconciliacion=false,
    fallida_en=clock_timestamp(),actualizado_en=clock_timestamp(),
    nm_equivalencia_vigente=false,error_codigo='NM_RECLAMACION_CANCELADA',
    metadata=metadata||jsonb_build_object('nmCancelacionFinal',jsonb_build_object(
      'reclamacionId',r.id,'intentoId',p_intento,'auditoriaId',p_auditoria,'requestId',p_request))
    WHERE id=o.id AND documento_id IS NULL AND archivo_id IS NULL AND completada_en IS NULL;
  PERFORM bbti_nm.nm_exigir(FOUND,'NM_CANCELACION_TRANSPORTE_NO_ADMITIDA');
 END IF;
 UPDATE bbti_nm.nm_reclamaciones_documentales SET revision_esperada=r.revision, estado='CANCELADA',
  cancelacion_prueba=CASE WHEN preput THEN jsonb_build_object('tipo','PRE_PUT_SIN_EFECTOS')
    ELSE jsonb_build_object('tipo','CONCILIACION_FISICA','auditoriaId',p_auditoria,'evidenciaSha256',prueba->>'evidenciaSha256') END,
  evidencia=evidencia||jsonb_build_array(jsonb_build_object('evento','CANCELACION_FINALIZADA',
   'actorEfectivoId',p_actor,'intentoId',p_intento,'auditoriaId',p_auditoria,'fecha',clock_timestamp()))
 WHERE id=p_id RETURNING * INTO r;
 RETURN r;
END
$$;

CREATE FUNCTION bbti_nm.nm_r4_confirmar_factura(
 p_id uuid,p_documento integer,p_fingerprint text,p_snapshot jsonb,
 p_actor integer,p_workspace integer,p_request text
) RETURNS bbti_nm.nm_reclamaciones_documentales
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE r bbti_nm.nm_reclamaciones_documentales%ROWTYPE; d documentos.documentos%ROWTYPE; c jsonb; n bigint;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
 SELECT * INTO r FROM bbti_nm.nm_reclamaciones_documentales WHERE id=p_id;
 PERFORM bbti_nm.nm_exigir(FOUND,'NM_RECLAMACION_INEXISTENTE');
 PERFORM bbti_nm.nm_comercial_tocar(r.identidad);
 c:=bbti_nm.nm_actor_contexto(p_actor,p_workspace,r.principal_id);
 r:=bbti_nm.nm_r4_bloquear_reclamacion(p_id);
 PERFORM bbti_nm.nm_exigir(r.tipo='FACTURA' AND r.fingerprint=p_fingerprint
  AND (r.documento_id IS NULL OR r.documento_id=p_documento),'NM_CONFIRMACION_RECLAMACION_DIFERENTE');
 IF r.estado='CONSUMIDA' THEN RETURN r; END IF;
 PERFORM bbti_nm.nm_exigir(r.estado='ACTIVA' AND r.cancelacion_intento IS NULL,
  'NM_RECLAMACION_NO_CONFIRMABLE');
 SELECT * INTO d FROM documentos.documentos WHERE id=p_documento FOR UPDATE;
 PERFORM bbti_nm.nm_exigir(FOUND AND d.tipo_documental='FACTURA' AND d.estado='confirmado'
  AND bbti_nm.nm_documento_en_principal(d.id,r.principal_id)
  AND bbti_nm.nm_clave_fila(to_jsonb(d))=r.identidad,'NM_FACTURA_CONFIRMACION_INCOMPATIBLE');
 PERFORM bbti_nm.nm_comprobar_antecedente(r.identidad,d.id,r.id);
 PERFORM bbti_nm.nm_exigir(jsonb_typeof(p_snapshot)='object'
  AND jsonb_typeof(p_snapshot->'requiereRegularizacionAplicada')='boolean'
  AND p_snapshot->>'estadoRegularizacion' IN ('NO_REQUIERE','PENDIENTE','REGULARIZADO'),
  'NM_SNAPSHOT_EXISTENTE_EVALUADO_REQUERIDO');
 WITH g AS (
  UPDATE documentos.grupos_factura SET nm_fase='CON_FACTURA',factura_documento_id=d.id,
    actualizado_por=p_actor,actualizado_en=clock_timestamp(),nm_evidencia=nm_evidencia||jsonb_build_array(
     jsonb_build_object('evento','FUNDADORA_CONFIRMADA','reclamacionId',r.id,'actorEfectivoId',p_actor,
       'requestId',p_request,'fecha',clock_timestamp()))
  WHERE id=r.grupo_factura_id AND factura_documento_id IS NULL AND nm_fase IN ('RESERVADA','SIN_FACTURA')
  RETURNING id
 ), s AS (
  INSERT INTO documentos.obligaciones_snapshot(grupo_factura_id,concepto_id,
    requiere_regularizacion_aplicada,estado_regularizacion,periodo_anio,periodo_mes,codigo_pago,
    tipo_beneficiario_aplicado,uso_beneficiario_aplicado)
  SELECT id,(p_snapshot->>'conceptoId')::bigint,(p_snapshot->>'requiereRegularizacionAplicada')::boolean,
    p_snapshot->>'estadoRegularizacion',(p_snapshot->>'periodoAnio')::integer,
    (p_snapshot->>'periodoMes')::integer,p_snapshot->>'codigoPago',
    p_snapshot->>'tipoBeneficiarioAplicado',p_snapshot->>'usoBeneficiarioAplicado' FROM g
  RETURNING grupo_factura_id
 ), q AS (
  UPDATE bbti_nm.nm_reclamaciones_documentales SET revision_esperada=r.revision, estado='CONSUMIDA',documento_id=d.id,
    evidencia=evidencia||jsonb_build_array(jsonb_build_object('evento','CONSUMO_T1',
     'actorEfectivoId',p_actor,'requestId',p_request,'documentoId',d.id,'fecha',clock_timestamp()))
  WHERE id=r.id AND EXISTS(SELECT 1 FROM s) RETURNING id
 ) SELECT count(*) INTO n FROM q;
 PERFORM bbti_nm.nm_exigir(n=1,'NM_CONFIRMACION_T1_NO_ATOMICA');
 PERFORM bbti_nm.nm_validar_grupo(r.grupo_factura_id);
 SELECT * INTO r FROM bbti_nm.nm_reclamaciones_documentales WHERE id=p_id;
 RETURN r;
END
$$;

-- ================= S15 =================
CREATE FUNCTION bbti_nm.nm_crear_distribucion(p jsonb,p_actor bigint)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,bbti_nm,pg_temp
AS $$
DECLARE
  x bbti_nm.distribuciones_documentales%ROWTYPE;
  existente bbti_nm.distribuciones_documentales%ROWTYPE;
BEGIN
  PERFORM bbti_nm.nm_exigir_runtime();
  x:=jsonb_populate_record(NULL::bbti_nm.distribuciones_documentales,p);

  PERFORM bbti_nm.nm_exigir(
    x.id IS NOT NULL AND p_actor IS NOT NULL,
    'NM_DISTRIBUCION_INTENCION_DURABLE_REQUERIDA'
  );

  PERFORM bbti_nm.nm_adquirir_anclas(jsonb_build_array(
    jsonb_build_object('clase','GRUPO','llave',x.grupo_factura_id::text,'modo','X'),
    jsonb_build_object('clase','DOCUMENTO','llave',x.documento_id::text,'modo','X'),
    jsonb_build_object('clase','DISTRIBUCION','llave',x.id::text,'modo','X')
  ));

  INSERT INTO bbti_nm.distribuciones_documentales(
    id,archivo_id,documento_id,version,grupo_factura_id,
    empresa_codigo,cliente_destino_id,expediente_id,
    periodo_anio,periodo_mes,modalidad,origen,origen_archivado_uuid,
    destino_id,nas_destino,ruta_relativa,sha256,tamano_bytes,
    justificaciones,deseada,evidencia
  )
  VALUES(
    x.id,x.archivo_id,x.documento_id,x.version,x.grupo_factura_id,
    x.empresa_codigo,x.cliente_destino_id,x.expediente_id,
    x.periodo_anio,x.periodo_mes,x.modalidad,x.origen,x.origen_archivado_uuid,
    CASE WHEN x.modalidad='COPIA' THEN x.id ELSE x.origen_archivado_uuid END,
    x.nas_destino,x.ruta_relativa,x.sha256,x.tamano_bytes,
    bbti_nm.nm_justificaciones(
      x.grupo_factura_id,x.documento_id,x.periodo_anio,x.periodo_mes
    ),
    jsonb_array_length(bbti_nm.nm_justificaciones(
      x.grupo_factura_id,x.documento_id,x.periodo_anio,x.periodo_mes
    ))>0,
    jsonb_build_array(jsonb_build_object(
      'evento','INTENCION_DISTRIBUCION',
      'actorId',p_actor,'fecha',clock_timestamp()
    ))
  )
  ON CONFLICT DO NOTHING;

  SELECT * INTO existente FROM bbti_nm.distribuciones_documentales
  WHERE id=x.id;

  PERFORM bbti_nm.nm_exigir(
    FOUND AND ROW(
      existente.archivo_id,existente.documento_id,existente.version,
      existente.grupo_factura_id,existente.empresa_codigo,
      existente.cliente_destino_id,existente.expediente_id,
      existente.periodo_anio,existente.periodo_mes,
      existente.modalidad,existente.origen,existente.origen_archivado_uuid,
      existente.nas_destino,existente.ruta_relativa,
      existente.sha256,existente.tamano_bytes
    ) IS NOT DISTINCT FROM ROW(
      x.archivo_id,x.documento_id,x.version,
      x.grupo_factura_id,x.empresa_codigo,
      x.cliente_destino_id,x.expediente_id,
      x.periodo_anio,x.periodo_mes,
      x.modalidad,x.origen,x.origen_archivado_uuid,
      x.nas_destino,x.ruta_relativa,x.sha256,x.tamano_bytes
    ),
    'NM_DISTRIBUCION_REPLAY_INCOMPATIBLE'
  );

  PERFORM bbti_nm.nm_validar_distribucion(x.id);
  RETURN x.id;
END
$$;



-- The relational interface is not a generic JSON patch endpoint. Physical-base
-- triggers also validate transitions when the backend writes a facade directly.
CREATE FUNCTION bbti_nm.nm_validar_facada_reclamacion() RETURNS trigger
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
   AND (o.expediente_id=(c->>'expedienteId')::bigint OR
      (o.operacion_tipo='tmp' AND o.metadata#>>'{comprasFactura,expedienteId}'=c->>'expedienteId'
       AND o.metadata#>>'{comprasFactura,documentoBaseId}'=c->>'documentoBaseId'))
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
CREATE TRIGGER c_nm_facada_reclamacion BEFORE INSERT OR UPDATE ON bbti_nm.t_nm_reclamaciones_documentales
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_validar_facada_reclamacion();

CREATE FUNCTION bbti_nm.nm_validar_facada_distribucion() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE e jsonb; auth jsonb; proof jsonb; aid bigint;
BEGIN
 PERFORM bbti_nm.nm_exigir_runtime();
 IF TG_OP='INSERT' THEN RETURN NEW; END IF;
 IF NEW.modalidad='DIRECTA' THEN RETURN NEW; END IF;
 IF NEW.intento_id IS DISTINCT FROM OLD.intento_id AND NEW.intento_operacion='RETIRAR' THEN
  aid:=(NEW.autorizacion_retiro->>'auditoriaId')::bigint;
  SELECT a.despues INTO auth FROM core.auditoria_eventos a WHERE a.id=aid
    AND a.accion='NM_RETIRADA_COPIA_AUTORIZADA' AND a.entidad_id=NEW.id::text
    AND a.empresa_codigo=NEW.empresa_codigo;
  PERFORM bbti_nm.nm_exigir(FOUND AND auth @> jsonb_build_object('distribucionId',NEW.id,
    'destinoId',NEW.destino_id,'empresa',NEW.empresa_codigo,'clienteId',NEW.cliente_destino_id,'permitido',true)
    AND NEW.autorizacion_retiro=auth||jsonb_build_object('auditoriaId',aid)
    AND NOT NEW.deseada AND NEW.justificaciones='[]'::jsonb,
    'NM_FACADA_RETIRADA_SIN_AUTORIZACION');
 END IF;
 IF NEW.nas_estado IS DISTINCT FROM OLD.nas_estado THEN
  PERFORM bbti_nm.nm_exigir(NEW.nas_estado<>'PENDIENTE','NM_NAS_NO_REINICIABLE_POR_UPDATE');
  IF NEW.nas_estado='INCIERTO' THEN
   PERFORM bbti_nm.nm_exigir(OLD.trabajo_estado='PROCESANDO' AND NEW.trabajo_estado='REINTENTABLE'
     AND NEW.ultimo_error_codigo ~ '^[A-Z0-9_]{1,100}$','NM_INCERTIDUMBRE_SIN_TRABAJO_ACTIVO');
  END IF;
 END IF;
 IF NEW.intento_id IS NOT DISTINCT FROM OLD.intento_id THEN
  PERFORM bbti_nm.nm_exigir(NEW.autorizacion_retiro IS NOT DISTINCT FROM OLD.autorizacion_retiro,
    'NM_AUTORIZACION_SOLO_EN_NUEVO_INTENTO');
  IF ROW(NEW.quiescencia,NEW.ausencia_prueba,NEW.retirada_acreditada_en)
       IS DISTINCT FROM ROW(OLD.quiescencia,OLD.ausencia_prueba,OLD.retirada_acreditada_en) THEN
   PERFORM bbti_nm.nm_exigir(OLD.intento_abierto AND NOT NEW.intento_abierto,
     'NM_PRUEBA_FISICA_SOLO_AL_CERRAR_INTENTO');
  END IF;
  IF NOT OLD.intento_abierto THEN
   PERFORM bbti_nm.nm_exigir(ROW(NEW.quiescencia,NEW.ausencia_prueba,NEW.retirada_acreditada_en)
      IS NOT DISTINCT FROM ROW(OLD.quiescencia,OLD.ausencia_prueba,OLD.retirada_acreditada_en),
      'NM_PRUEBA_DE_INTENTO_SIN_INTENTO_ABIERTO');
  END IF;
 END IF;
 IF NEW.nas_prueba IS DISTINCT FROM OLD.nas_prueba OR (OLD.intento_abierto AND NOT NEW.intento_abierto)
    OR (NEW.nas_estado IN ('VERIFICADO','AUSENTE') AND NEW.nas_estado IS DISTINCT FROM OLD.nas_estado)
    OR (NEW.intento_id IS NOT DISTINCT FROM OLD.intento_id AND
       ROW(NEW.quiescencia,NEW.ausencia_prueba,NEW.retirada_acreditada_en)
        IS DISTINCT FROM ROW(OLD.quiescencia,OLD.ausencia_prueba,OLD.retirada_acreditada_en)) THEN
  proof:=CASE WHEN OLD.intento_abierto THEN NEW.quiescencia ELSE NEW.nas_prueba END;
  aid:=(proof->>'auditoriaId')::bigint;
  SELECT a.despues INTO e FROM core.auditoria_eventos a WHERE a.id=aid
    AND a.accion='NM_DISTRIBUCION_VERIFICADA' AND a.entidad_id=NEW.id::text
    AND a.empresa_codigo=NEW.empresa_codigo;
  PERFORM bbti_nm.nm_exigir(FOUND AND e @> jsonb_build_object('distribucionId',NEW.id,
    'destinoId',NEW.destino_id,'destino',NEW.nas_destino,'ruta',NEW.ruta_relativa,
    'archivoId',NEW.archivo_id,'version',NEW.version,'sha256',NEW.sha256,'bytes',NEW.tamano_bytes)
    AND e->>'evidenciaSha256' ~ '^[0-9a-f]{64}$'
    AND isfinite((e->>'comprobadoEn')::timestamptz)
    AND (e->>'comprobadoEn')::timestamptz<=clock_timestamp()
    AND (e->>'comprobadoEn')::timestamptz>=CASE WHEN OLD.intento_abierto THEN OLD.intento_en ELSE OLD.actualizado_en END,
    'NM_FACADA_RESULTADO_NO_ACREDITADO');
  IF OLD.intento_abierto THEN
   PERFORM bbti_nm.nm_exigir(e @> jsonb_build_object('intentoId',OLD.intento_id,
     'generacionIntento',OLD.intento_generacion,'ejecutorDetenido',true)
     AND (e->>'comprobadoEn')::timestamptz>=OLD.intento_en,
     'NM_FACADA_RESULTADO_OTRO_INTENTO');
  END IF;
  IF NEW.nas_estado='VERIFICADO' THEN
   PERFORM bbti_nm.nm_exigir(e->>'resultado'='PRESENTE_VERIFICADO'
     AND e @> '{"lecturaIndependiente":true}'::jsonb
     AND NEW.nas_prueba @> e AND NEW.nas_prueba->>'auditoriaId'=aid::text
     AND NEW.nas_prueba->>'verificadoEn'=e->>'comprobadoEn','NM_FACADA_NAS_NO_VERIFICADO');
  ELSE
   PERFORM bbti_nm.nm_exigir(e @> '{"ausente":true}'::jsonb,'NM_FACADA_AUSENCIA_NO_VERIFICADA');
   IF OLD.intento_abierto THEN
    PERFORM bbti_nm.nm_exigir(NEW.ausencia_prueba @> e
      AND NEW.ausencia_prueba->>'comprobadaEn'=e->>'comprobadoEn',
      'NM_AUSENCIA_PRUEBA_NO_CORRESPONDE');
   ELSE
    PERFORM bbti_nm.nm_exigir(NEW.nas_prueba @> e AND NEW.nas_prueba->>'auditoriaId'=aid::text,
      'NM_OBSERVACION_ACTUAL_NO_CORRESPONDE');
   END IF;
  END IF;
  IF NEW.retirada_acreditada_en IS DISTINCT FROM OLD.retirada_acreditada_en THEN
   PERFORM bbti_nm.nm_exigir(e->>'resultado'='RETIRADA_ACREDITADA'
    AND OLD.intento_operacion='RETIRAR' AND NEW.respuesta @> '{"exito":true}'::jsonb
    AND (e->>'comprobadoEn')::timestamptz>=(NEW.respuesta->>'recibidaEn')::timestamptz,
    'NM_FACADA_AUSENCIA_NO_ACREDITA_RETIRADA');
  END IF;
 END IF;
 RETURN NEW;
END
$$;
CREATE TRIGGER c_nm_facada_distribucion BEFORE INSERT OR UPDATE ON bbti_nm.t_distribuciones_documentales
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_validar_facada_distribucion();

CREATE FUNCTION bbti_nm.nm_proteger_revision_guarda() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE k bigint;
BEGIN
 k:=hashtextextended('nm-integridad:'||NEW.clase||':'||NEW.llave,0);
 IF (TG_OP='INSERT' AND NEW.revision=0) OR (TG_OP='UPDATE' AND NEW.revision=OLD.revision) THEN
  PERFORM bbti_nm.nm_exigir(pg_try_advisory_xact_lock_shared(k),'NM_GUARDA_DIRECTA_OCUPADA');
 ELSE
  PERFORM bbti_nm.nm_exigir(pg_try_advisory_xact_lock(k),'NM_GUARDA_DIRECTA_OCUPADA');
 END IF;
 PERFORM bbti_nm.nm_exigir_runtime();
 IF TG_OP='INSERT' THEN
  PERFORM bbti_nm.nm_exigir(NEW.revision IN (0,1),'NM_GUARDA_REVISION_INICIAL_INVALIDA');
 ELSE
  PERFORM bbti_nm.nm_exigir(NEW.clase=OLD.clase AND NEW.llave=OLD.llave
    AND NEW.revision BETWEEN OLD.revision AND OLD.revision+1,'NM_GUARDA_REVISION_REGRESIVA');
 END IF;
 RETURN NEW;
END
$$;
CREATE TRIGGER nm_guarda_revision BEFORE INSERT OR UPDATE ON bbti_nm.t_nm_guardas_integridad
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_proteger_revision_guarda();

-- PostgreSQL constraint events, not mutable queue rows, are the final authority.
CREATE FUNCTION bbti_nm.nm_validar_reclamacion_final(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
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
    PERFORM bbti_nm.nm_exigir(EXISTS(SELECT 1 FROM documentos.documentos d
      WHERE d.id=q.documento_id AND d.cliente_abreviatura=c->>'empresa'
        AND d.tipo_documental=q.tipo
        AND ((q.carga_operacion_id IS NULL AND bbti_nm.nm_documento_en_principal(d.id,q.principal_id))
         OR EXISTS(SELECT 1 FROM documentos.documentos_archivos f
           JOIN documentos.carga_operaciones o ON o.id=f.carga_operacion_id
           WHERE o.id=q.carga_operacion_id AND o.archivo_id=f.id AND o.documento_id=d.id
             AND f.documento_id=d.id AND f.empresa_codigo=c->>'empresa'
             AND f.cliente_destino_id=(c->>'clienteId')::integer
             AND f.expediente_id=(c->>'expedienteId')::bigint AND f.hash_sha256=o.hash_sha256
             AND bbti_nm.nm_tamano_archivo_acreditado(f.id,d.id,f.hash_sha256)=o.tamano_bytes))),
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
$$;

CREATE FUNCTION bbti_nm.nm_validacion_final_no_suprimible() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
DECLARE o jsonb; n jsonb; tabla text; semillas jsonb; nodo record; identificador uuid;
BEGIN
 o:=CASE WHEN TG_OP='INSERT' THEN '{}'::jsonb ELSE to_jsonb(OLD) END;
 n:=CASE WHEN TG_OP='DELETE' THEN '{}'::jsonb ELSE to_jsonb(NEW) END;
 tabla:=CASE WHEN TG_TABLE_SCHEMA='bbti_nm' THEN substr(TG_TABLE_NAME,3) ELSE TG_TABLE_NAME END;
 -- This is only best-effort hint processing; all mandatory checks below run regardless
 -- of whether hints were deleted, marked false, or whether the drain did any work.
 IF pg_trigger_depth()<=1 THEN PERFORM bbti_nm.nm_drenar_nucleo(); END IF;
 IF tabla='nm_reclamaciones_documentales' THEN
  identificador:=COALESCE((n->>'id')::uuid,(o->>'id')::uuid);
  SELECT COALESCE(jsonb_agg(jsonb_build_object('clase',z.clase,'llave',z.llave,'modo','S')),'[]'::jsonb)
   INTO semillas FROM (
    SELECT 'PRINCIPAL' AS clase,v->>'principal_id' AS llave FROM (VALUES(o),(n)) AS j(v)
    UNION SELECT 'GRUPO',v->>'grupo_factura_id' FROM (VALUES(o),(n)) AS j(v)
    UNION SELECT 'DOCUMENTO',v->>'documento_id' FROM (VALUES(o),(n)) AS j(v)
    UNION SELECT 'DOCUMENTO',v->>'guia_documento_id' FROM (VALUES(o),(n)) AS j(v)
   ) z WHERE z.llave IS NOT NULL;
 ELSE
  SELECT COALESCE(jsonb_agg(jsonb_build_object('clase',x.clase,'llave',x.llave,'modo',x.modo)),'[]'::jsonb)
   INTO semillas FROM bbti_nm.nm_semillas(tabla,o,n) x WHERE x.validar;
 END IF;
 -- The affected graph is recomputed from immutable OLD/NEW event tuples and current
 -- domain relationships. No queue row, fake marker or runtime GUC selects exemptions.
 FOR nodo IN
  WITH RECURSIVE cierre(clase,llave) AS (
   SELECT e->>'clase',e->>'llave' FROM jsonb_array_elements(semillas) e
   UNION
   SELECT d.clase,d.llave FROM cierre c
     CROSS JOIN LATERAL bbti_nm.nm_dependientes(c.clase,c.llave) d
  )
  SELECT c.clase,c.llave FROM cierre c WHERE c.llave IS NOT NULL
  ORDER BY bbti_nm.nm_rango_clase(c.clase),c.llave COLLATE "C"
 LOOP
  PERFORM bbti_nm.nm_adquirir_anclas(jsonb_build_array(jsonb_build_object(
    'clase',nodo.clase,'llave',nodo.llave,'modo','S')));
  IF nodo.clase='DISTRIBUCION' THEN
   PERFORM bbti_nm.nm_reconciliar_distribucion_focal(nodo.llave::uuid);
  END IF;
  PERFORM bbti_nm.nm_validar_nodo(nodo.clase,nodo.llave);
 END LOOP;
 IF identificador IS NOT NULL THEN PERFORM bbti_nm.nm_validar_reclamacion_final(identificador); END IF;
 RETURN NULL;
END
$$;

DO $$
DECLARE t text; esquema text; relacion text;
BEGIN
 FOREACH t IN ARRAY ARRAY['expedientes','contenedores_operativos',
  'documentos_operativos_principales','grupos_factura','grupo_factura_documentos',
  'documento_relaciones','documentos','documentos_archivos','expediente_documentos',
  'obligaciones_snapshot','distribuciones_documentales','nm_reclamaciones_documentales'] LOOP
  esquema:=CASE WHEN t IN ('distribuciones_documentales','nm_reclamaciones_documentales')
    THEN 'bbti_nm' ELSE 'documentos' END;
  relacion:=CASE WHEN esquema='bbti_nm' THEN 't_'||t ELSE t END;
  EXECUTE pg_catalog.format('CREATE CONSTRAINT TRIGGER nm_validacion_final_obligatoria
    AFTER INSERT OR UPDATE OR DELETE ON %I.%I DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_validacion_final_no_suprimible()',esquema,relacion);
 END LOOP;
END
$$;

-- Expectations are data carried by the mutation, never a GUC/session authorization.
CREATE FUNCTION bbti_nm.nm_cas_reclamacion() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
BEGIN
 PERFORM bbti_nm.nm_exigir_runtime();
 IF TG_OP='INSERT' THEN
  PERFORM bbti_nm.nm_exigir(NEW.revision=0 AND NEW.revision_esperada IS NULL,
    'NM_RECLAMACION_CAS_INICIAL_INVALIDO');
 ELSE
  PERFORM bbti_nm.nm_exigir(NEW.revision=OLD.revision
    AND NEW.revision_esperada IS NOT DISTINCT FROM OLD.revision,
    'NM_RECLAMACION_CAS_ESPERADO_OBLIGATORIO');
 END IF;
 RETURN NEW;
END
$$;
CREATE TRIGGER a0_nm_cas_reclamacion BEFORE INSERT OR UPDATE ON bbti_nm.t_nm_reclamaciones_documentales
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_cas_reclamacion();

CREATE FUNCTION bbti_nm.nm_cas_distribucion() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,bbti_nm,pg_temp AS $$
BEGIN
 PERFORM bbti_nm.nm_exigir_runtime();
 IF TG_OP='INSERT' THEN
  PERFORM bbti_nm.nm_exigir(NEW.control_revision=0 AND NEW.control_esperada IS NULL
    AND NEW.generacion_esperada IS NULL AND NEW.token_esperado IS NULL,
    'NM_DISTRIBUCION_CAS_INICIAL_INVALIDO');
 ELSE
  PERFORM bbti_nm.nm_exigir(NEW.control_revision=OLD.control_revision
    AND NEW.control_esperada IS NOT DISTINCT FROM OLD.control_revision
    AND NEW.generacion_esperada IS NOT DISTINCT FROM OLD.generacion
    AND NEW.token_esperado IS NOT DISTINCT FROM OLD.lease_token,
    'NM_DISTRIBUCION_CAS_ESPERADO_OBLIGATORIO');
  NEW.control_revision:=OLD.control_revision+1;
 END IF;
 RETURN NEW;
END
$$;
CREATE TRIGGER a0_nm_cas_distribucion BEFORE INSERT OR UPDATE ON bbti_nm.t_distribuciones_documentales
FOR EACH ROW EXECUTE FUNCTION bbti_nm.nm_cas_distribucion();

-- ================= S16 =================
-- No effective-user elevation anywhere in the runtime protocol.
-- Protected physical bases remain installer-owned. Owner-rights views delegate only
-- relation permissions; current_user remains the runtime through every callback.
DROP INDEX documentos.uq_grupo_factura_documento_activo;
DO $$
DECLARE runtime name; installer name; f record; t text; v record; r record; signature text;
BEGIN
 CASE current_user
  WHEN 'platform_app' THEN runtime:='bbti_lab3005_app';installer:='platform_app';
  WHEN 'postgres' THEN runtime:='document_platform';installer:='postgres';
  ELSE RAISE EXCEPTION 'NM_INSTALADOR_NO_AUTORIZADO';
 END CASE;
 IF current_user<>session_user OR pg_catalog.pg_has_role(runtime,installer,'MEMBER') THEN
  RAISE EXCEPTION 'NM_INSTALADOR_RUNTIME_INCOMPATIBLES'; END IF;
 REVOKE ALL ON SCHEMA bbti_nm FROM PUBLIC;
 EXECUTE pg_catalog.format('REVOKE ALL ON SCHEMA bbti_nm FROM %I',runtime);
 EXECUTE pg_catalog.format('GRANT USAGE ON SCHEMA bbti_nm TO %I',runtime);
 -- Remove direct and default/inherited grants from new objects, not historical objects.
 FOR v IN SELECT c.oid,c.relname,c.relkind,pg_catalog.pg_get_userbyid(c.relowner) owner
  FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='bbti_nm' AND c.relkind IN ('r','v') LOOP
  IF v.owner<>installer THEN RAISE EXCEPTION 'NM_PROPIETARIO_NUEVO_INCORRECTO'; END IF;
  FOR r IN SELECT DISTINCT pg_catalog.pg_get_userbyid(a.grantee) AS grantee
    FROM pg_catalog.pg_class c CROSS JOIN LATERAL pg_catalog.aclexplode(c.relacl) a
    WHERE c.oid=v.oid AND a.grantee<>0 AND a.grantee<>c.relowner LOOP
   EXECUTE pg_catalog.format('REVOKE ALL ON TABLE bbti_nm.%I FROM %I',v.relname,r.grantee);
  END LOOP;
  EXECUTE pg_catalog.format('REVOKE ALL ON TABLE bbti_nm.%I FROM PUBLIC,%I',v.relname,runtime);
 END LOOP;
 FOR f IN SELECT p.oid,p.proname,p.oid::pg_catalog.regprocedure AS signature,p.prorettype,
    p.prosecdef,p.proconfig,pg_catalog.pg_get_userbyid(p.proowner) owner
   FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='bbti_nm' LOOP
  IF f.owner<>installer OR f.prosecdef OR NOT (f.proconfig @> ARRAY['search_path=pg_catalog, bbti_nm, pg_temp']) THEN
   RAISE EXCEPTION 'NM_FUNCION_AUTORIDAD_O_RUTA_INCORRECTA'; END IF;
  FOR r IN SELECT DISTINCT pg_catalog.pg_get_userbyid(a.grantee) AS grantee
   FROM pg_catalog.pg_proc p CROSS JOIN LATERAL pg_catalog.aclexplode(p.proacl) a
   WHERE p.oid=f.oid AND a.grantee<>0 AND a.grantee<>p.proowner LOOP
   EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM %I',f.signature,r.grantee);
  END LOOP;
  EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,%I',f.signature,runtime);
  -- Trigger functions cannot be used as ordinary callable APIs; installed triggers use
  -- INVOKER authority. Other invoker helpers need EXECUTE for their complete call graph.
  IF f.prorettype<>'trigger'::pg_catalog.regtype AND f.proname=ANY(ARRAY['nm_abrir_grupo','nm_actor_contexto','nm_adquirir_anclas','nm_almacen_cancelar_preput_guia','nm_almacen_guardar_borrador','nm_almacen_reclamar_confirmacion','nm_almacen_registrar_confirmacion','nm_almacen_reservar','nm_archivado_suspender_sin_delete','nm_auditoria_aditiva','nm_clave_comercial','nm_clave_fila','nm_clave_formulario','nm_comercial_tocar','nm_comprobar_antecedente','nm_contexto','nm_crear_distribucion','nm_dependientes','nm_distribucion_bloquear','nm_distribucion_finalizar','nm_distribucion_incierta','nm_distribucion_iniciar','nm_distribucion_reclamar','nm_distribucion_renovar','nm_distribucion_respuesta','nm_documento_en_principal','nm_drenar_nucleo','nm_encolar_validacion','nm_equivalencia_almacen','nm_exigir','nm_exigir_runtime','nm_fase_efectiva','nm_grupo_es_oc_os','nm_justificaciones','nm_nombre','nm_normalizar_ruta','nm_padres','nm_r4_bloquear_contexto','nm_r4_bloquear_reclamacion','nm_r4_confirmar_factura','nm_r4_consumir_reclamacion','nm_r4_crear_reclamacion','nm_r4_fijar_identidad','nm_r4_finalizar_cancelacion','nm_r4_preparar_cancelacion','nm_r4_validar_enlace_grupo','nm_r4_vincular_carga','nm_rango_clase','nm_reconciliar_distribucion_focal','nm_reservar_destino','nm_ruta_contable','nm_ruta_maestra','nm_semillas','nm_tamano_archivo_acreditado','nm_texto','nm_tocar_guarda','nm_validar_distribucion','nm_validar_documento','nm_validar_grupo','nm_validar_nodo','nm_validar_reclamacion_final']) THEN
   EXECUTE pg_catalog.format('GRANT EXECUTE ON FUNCTION %s TO %I',f.signature,runtime);
  END IF;
 END LOOP;
 FOREACH t IN ARRAY ARRAY['nm_reclamaciones_documentales','nm_guardas_integridad',
   'nm_validaciones_pendientes','distribuciones_documentales','destinos_fisicos_documentales'] LOOP
  EXECUTE pg_catalog.format('GRANT SELECT ON bbti_nm.%I TO %I',t,runtime);
 END LOOP;
 -- Mutation rights are restricted to the new relational interface, never its bases.
 -- Permanent registry: INSERT only. Transient queue: current transaction only.
 EXECUTE pg_catalog.format('GRANT INSERT ON bbti_nm.destinos_fisicos_documentales TO %I',runtime);
 EXECUTE pg_catalog.format('GRANT INSERT ON bbti_nm.nm_reclamaciones_documentales,bbti_nm.nm_guardas_integridad,bbti_nm.distribuciones_documentales TO %I',runtime);
 EXECUTE pg_catalog.format('GRANT UPDATE (identidad,carga_operacion_id,documento_id,estado,evidencia,cancelacion_intento,cancelacion_solicitada_en,cancelacion_prueba,revision_esperada) ON bbti_nm.nm_reclamaciones_documentales TO %I',runtime);
 EXECUTE pg_catalog.format('GRANT UPDATE (revision) ON bbti_nm.nm_guardas_integridad TO %I',runtime);
 EXECUTE pg_catalog.format('GRANT UPDATE (control_esperada,generacion_esperada,token_esperado,justificaciones,deseada,nas_estado,nas_prueba,trabajo_estado,operacion,lease_token,lease_hasta,generacion,intento_id,intento_operacion,intento_generacion,intento_abierto,intento_en,staging_relativa,respuesta,quiescencia,ausencia_prueba,retirada_acreditada_en,autorizacion_retiro,ultimo_error_codigo,actualizado_en,evidencia) ON bbti_nm.distribuciones_documentales TO %I',runtime);
 EXECUTE pg_catalog.format('GRANT INSERT,DELETE ON bbti_nm.nm_validaciones_pendientes TO %I',runtime);
 EXECUTE pg_catalog.format('GRANT UPDATE (pendiente) ON bbti_nm.nm_validaciones_pendientes TO %I',runtime);
 EXECUTE pg_catalog.format('GRANT SELECT ON bbti_nm.nm_disponibilidad_distribuciones TO %I',runtime);
 FOREACH t IN ARRAY ARRAY['nm_reclamaciones_documentales','nm_guardas_integridad',
   'nm_validaciones_pendientes','distribuciones_documentales','destinos_fisicos_documentales'] LOOP
  IF pg_catalog.has_table_privilege(runtime,'bbti_nm.t_'||t,'SELECT')
    OR pg_catalog.has_table_privilege(runtime,'bbti_nm.t_'||t,'INSERT')
    OR pg_catalog.has_table_privilege(runtime,'bbti_nm.t_'||t,'UPDATE')
    OR pg_catalog.has_table_privilege(runtime,'bbti_nm.t_'||t,'DELETE')
    OR pg_catalog.has_table_privilege(runtime,'bbti_nm.t_'||t,'TRUNCATE')
    OR pg_catalog.has_any_column_privilege(runtime,'bbti_nm.t_'||t,'SELECT')
    OR pg_catalog.has_any_column_privilege(runtime,'bbti_nm.t_'||t,'INSERT')
    OR pg_catalog.has_any_column_privilege(runtime,'bbti_nm.t_'||t,'UPDATE')
    OR pg_catalog.has_table_privilege(runtime,'bbti_nm.t_'||t,'REFERENCES')
    OR pg_catalog.has_table_privilege(runtime,'bbti_nm.t_'||t,'TRIGGER')
    OR pg_catalog.has_table_privilege(runtime,'bbti_nm.t_'||t,'MAINTAIN')
    OR pg_catalog.has_any_column_privilege(runtime,'bbti_nm.t_'||t,'REFERENCES') THEN
   RAISE EXCEPTION 'NM_BASE_TECNICA_EXPUESTA'; END IF;
 END LOOP;

 FOR f IN SELECT p.oid,p.proname,p.prorettype FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='bbti_nm' LOOP
  PERFORM bbti_nm.nm_exigir(pg_catalog.has_function_privilege(runtime,f.oid,'EXECUTE')
    = (f.prorettype<>'trigger'::pg_catalog.regtype AND f.proname=ANY(ARRAY['nm_abrir_grupo','nm_actor_contexto','nm_adquirir_anclas','nm_almacen_cancelar_preput_guia','nm_almacen_guardar_borrador','nm_almacen_reclamar_confirmacion','nm_almacen_registrar_confirmacion','nm_almacen_reservar','nm_archivado_suspender_sin_delete','nm_auditoria_aditiva','nm_clave_comercial','nm_clave_fila','nm_clave_formulario','nm_comercial_tocar','nm_comprobar_antecedente','nm_contexto','nm_crear_distribucion','nm_dependientes','nm_distribucion_bloquear','nm_distribucion_finalizar','nm_distribucion_incierta','nm_distribucion_iniciar','nm_distribucion_reclamar','nm_distribucion_renovar','nm_distribucion_respuesta','nm_documento_en_principal','nm_drenar_nucleo','nm_encolar_validacion','nm_equivalencia_almacen','nm_exigir','nm_exigir_runtime','nm_fase_efectiva','nm_grupo_es_oc_os','nm_justificaciones','nm_nombre','nm_normalizar_ruta','nm_padres','nm_r4_bloquear_contexto','nm_r4_bloquear_reclamacion','nm_r4_confirmar_factura','nm_r4_consumir_reclamacion','nm_r4_crear_reclamacion','nm_r4_fijar_identidad','nm_r4_finalizar_cancelacion','nm_r4_preparar_cancelacion','nm_r4_validar_enlace_grupo','nm_r4_vincular_carga','nm_rango_clase','nm_reconciliar_distribucion_focal','nm_reservar_destino','nm_ruta_contable','nm_ruta_maestra','nm_semillas','nm_tamano_archivo_acreditado','nm_texto','nm_tocar_guarda','nm_validar_distribucion','nm_validar_documento','nm_validar_grupo','nm_validar_nodo','nm_validar_reclamacion_final'])),
    'NM_EXECUTE_EFECTIVO_NO_CORRESPONDE');
 END LOOP;
 IF pg_catalog.has_schema_privilege(runtime,'bbti_nm','CREATE') THEN
  RAISE EXCEPTION 'NM_RUNTIME_PUEDE_REEMPLAZAR_INTERFAZ'; END IF;
END
$$;
