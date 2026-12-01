-- BBTI_POST_MVP_SCHEMA_CLEANUP_R1 / G2 corrections H01-H07.
-- Runner institucional: una transaccion y ledger; no ejecutar directamente.
-- Destino/autorizacion se acreditan en el procedimiento, no por nombres de DB.
-- PG16/18. Sin conexiones ni pruebas DB durante preparacion.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
SET LOCAL search_path = pg_catalog, public;
SET LOCAL row_security = off;

DO $retirement$
DECLARE
    candidates constant text[] := ARRAY['cierres_contables', 'documentos_guia_remision', 'documentos_nota_ingreso', 'documentos_oc', 'documentos_origenes', 'documentos_os', 'documentos_otro', 'documentos_pago_detraccion', 'documentos_pago_transferencia'];
    protected constant text[] := ARRAY['archivados_documentales', 'asientos_documentales', 'asientos_documentos', 'carga_operaciones', 'catalogo_conceptos_obligacion', 'config_beneficiarios_rendicion_op', 'config_proveedores_concepto_op', 'config_regularizadores_concepto_obligacion', 'contenedores_operativos', 'documento_alertas', 'documento_eventos', 'documento_eventos_outbox', 'documento_relaciones', 'documentos', 'documentos_archivos', 'documentos_factura', 'documentos_operativos_principales', 'documentos_recibo_honorario', 'expediente_auditoria', 'expediente_documentos', 'expedientes', 'expedientes_importaciones', 'grupo_documentos', 'grupo_factura_documentos', 'grupos_documentales', 'grupos_factura', 'obligacion_regularizadores_snapshot', 'obligaciones_snapshot', 'ocr_resultados'];
    candidate_oids oid[];
    protected_oids oid[];
    fk_oids oid[];
    ri_oids oid[];
    allowed_objects jsonb;
    closure_objects jsonb;
    protected_before jsonb;
    protected_after jsonb;
    fingerprint jsonb;
    difference_count bigint;
    relation_oid oid;
    table_name text;
    has_rows boolean;
    phase integer;
BEGIN
    -- Antes de leer catalogo/ledger: rechazar snapshots anteriores.
    IF current_setting('transaction_isolation') <> 'read committed'
       OR current_setting('transaction_read_only') <> 'off' THEN
        RAISE EXCEPTION '0029: READ COMMITTED y transaccion de escritura requeridos';
    END IF;
    -- La ausencia de event triggers activos es condicion; nunca se deshabilitan.
    IF EXISTS (SELECT 1 FROM pg_event_trigger WHERE evtenabled <> 'D') THEN
        RAISE EXCEPTION '0029: event trigger activo; requiere revision institucional';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM core.schema_migrations WHERE version='0028'
       AND checksum='54e2b61b5615a9bc5890631f363b0e7a51cf1a15260c91bee6e96a77a22d648b')
       OR EXISTS (SELECT 1 FROM core.schema_migrations WHERE version='0029') THEN
        RAISE EXCEPTION '0029: ledger precedente divergente';
    END IF;

    -- Un orden lexicografico para las38 relaciones. ONLY evita descendientes.
    -- SHARE ROW EXCLUSIVE protege las29; bloquea DML durante esta ventana.
    FOR table_name IN
        SELECT unnest(candidates || protected) ORDER BY 1
    LOOP
        relation_oid := to_regclass(format('documentos.%I',table_name));
        IF relation_oid IS NULL OR NOT EXISTS (
            SELECT 1 FROM pg_class WHERE oid=relation_oid AND relkind='r'
              AND relpersistence='p' AND NOT relispartition
        ) THEN
            RAISE EXCEPTION '0029: relacion ausente o no ordinaria: %',table_name;
        END IF;
        IF table_name=ANY(candidates) THEN
            EXECUTE format('LOCK TABLE ONLY documentos.%I IN ACCESS EXCLUSIVE MODE',table_name);
        ELSE
            EXECUTE format('LOCK TABLE ONLY documentos.%I IN SHARE ROW EXCLUSIVE MODE',table_name);
        END IF;
        IF to_regclass(format('documentos.%I',table_name))::oid IS DISTINCT FROM relation_oid
           OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid=relation_oid AND relkind='r'
               AND relpersistence='p' AND NOT relispartition) THEN
            RAISE EXCEPTION '0029: identidad cambio al adquirir lock: %',table_name;
        END IF;
        IF EXISTS (SELECT 1 FROM pg_inherits WHERE inhrelid=relation_oid OR inhparent=relation_oid) THEN
            RAISE EXCEPTION '0029: herencia/particion inesperada: %',table_name;
        END IF;
    END LOOP;
    SELECT array_agg(to_regclass(format('documentos.%I',x))::oid ORDER BY x)
      INTO candidate_oids FROM unnest(candidates) x;
    SELECT array_agg(to_regclass(format('documentos.%I',x))::oid ORDER BY x)
      INTO protected_oids FROM unnest(protected) x;

    FOREACH relation_oid IN ARRAY candidate_oids LOOP
        IF EXISTS (SELECT 1 FROM pg_class WHERE oid=relation_oid AND (relrowsecurity OR relforcerowsecurity))
           OR EXISTS (SELECT 1 FROM pg_policy WHERE polrelid=relation_oid)
           OR EXISTS (SELECT 1 FROM pg_constraint WHERE confrelid=relation_oid AND contype='f')
           OR EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid=relation_oid AND NOT tgisinternal)
           OR EXISTS (SELECT 1 FROM pg_rewrite WHERE ev_class=relation_oid) THEN
            RAISE EXCEPTION '0029: seguridad/dependencia entrante/trigger/regla inesperada: %',relation_oid::regclass;
        END IF;
        EXECUTE format('SELECT EXISTS (SELECT 1 FROM %s)',relation_oid::regclass) INTO has_rows;
        IF has_rows THEN RAISE EXCEPTION '0029: tabla no vacia: %',relation_oid::regclass; END IF;
    END LOOP;
    IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=ANY(candidate_oids)
        AND attnum>0 AND NOT attisdropped AND
        (attidentity<>'' OR attgenerated<>'' OR NOT attislocal OR attinhcount<>0)) THEN
        RAISE EXCEPTION '0029: identidad/generacion/herencia de columna inesperada';
    END IF;
    -- Contrato de columnas derivado del baseline inmutable.
    -- Default deparse estricto deliberado: now(), literal y nextval esperado.
    -- Complementado por propiedad/dependencias/parametros semanticos de secuencias.
    WITH expected(
        tabla, ordinal, columna, tipo, requerido, defecto
    ) AS (
        VALUES
        ('cierres_contables', 1, 'id', 'bigint', true, 'nextval(''documentos.cierres_contables_id_seq''::regclass)'),
        ('cierres_contables', 2, 'empresa_codigo', 'character varying(20)', true, NULL),
        ('cierres_contables', 3, 'anio', 'integer', true, NULL),
        ('cierres_contables', 4, 'mes', 'integer', true, NULL),
        ('cierres_contables', 5, 'estado', 'character varying(30)', false, '''abierto''::character varying'),
        ('cierres_contables', 6, 'cerrado_por', 'integer', false, NULL),
        ('cierres_contables', 7, 'cerrado_en', 'timestamp without time zone', false, NULL),
        ('cierres_contables', 8, 'observacion', 'text', false, NULL),
        ('cierres_contables', 9, 'creado_en', 'timestamp without time zone', false, 'now()'),
        ('documentos_guia_remision', 1, 'documento_id', 'integer', true, NULL),
        ('documentos_guia_remision', 2, 'ruc_emisor', 'character varying(20)', false, NULL),
        ('documentos_guia_remision', 3, 'razon_social_emisor', 'text', false, NULL),
        ('documentos_guia_remision', 4, 'serie', 'character varying(30)', false, NULL),
        ('documentos_guia_remision', 5, 'numero', 'character varying(50)', false, NULL),
        ('documentos_guia_remision', 6, 'creado_en', 'timestamp without time zone', false, 'now()'),
        ('documentos_nota_ingreso', 1, 'documento_id', 'integer', true, NULL),
        ('documentos_nota_ingreso', 2, 'numero', 'character varying(50)', false, NULL),
        ('documentos_nota_ingreso', 3, 'creado_en', 'timestamp without time zone', false, 'now()'),
        ('documentos_oc', 1, 'documento_id', 'integer', true, NULL),
        ('documentos_oc', 2, 'numero', 'character varying(50)', false, NULL),
        ('documentos_oc', 3, 'creado_en', 'timestamp without time zone', false, 'now()'),
        ('documentos_origenes', 1, 'id', 'integer', true, 'nextval(''documentos.documentos_origenes_id_seq''::regclass)'),
        ('documentos_origenes', 2, 'documento_id', 'integer', false, NULL),
        ('documentos_origenes', 3, 'tabla_origen', 'character varying(50)', true, NULL),
        ('documentos_origenes', 4, 'registro_origen_id', 'integer', true, NULL),
        ('documentos_origenes', 5, 'creado_en', 'timestamp without time zone', false, 'now()'),
        ('documentos_os', 1, 'documento_id', 'integer', true, NULL),
        ('documentos_os', 2, 'numero', 'character varying(50)', false, NULL),
        ('documentos_os', 3, 'creado_en', 'timestamp without time zone', false, 'now()'),
        ('documentos_otro', 1, 'documento_id', 'integer', true, NULL),
        ('documentos_otro', 2, 'descripcion', 'text', false, NULL),
        ('documentos_otro', 3, 'creado_en', 'timestamp without time zone', false, 'now()'),
        ('documentos_pago_detraccion', 1, 'documento_id', 'integer', true, NULL),
        ('documentos_pago_detraccion', 2, 'ruc_emisor', 'character varying(20)', false, NULL),
        ('documentos_pago_detraccion', 3, 'serie', 'character varying(30)', false, NULL),
        ('documentos_pago_detraccion', 4, 'numero', 'character varying(50)', false, NULL),
        ('documentos_pago_detraccion', 5, 'creado_en', 'timestamp without time zone', false, 'now()'),
        ('documentos_pago_detraccion', 6, 'banco_abreviatura', 'character varying(30)', false, NULL),
        ('documentos_pago_detraccion', 7, 'codigo_operacion', 'character varying(100)', false, NULL),
        ('documentos_pago_transferencia', 1, 'documento_id', 'integer', true, NULL),
        ('documentos_pago_transferencia', 2, 'banco_abreviatura', 'character varying(30)', false, NULL),
        ('documentos_pago_transferencia', 3, 'codigo_operacion', 'character varying(100)', false, NULL),
        ('documentos_pago_transferencia', 4, 'creado_en', 'timestamp without time zone', false, 'now()'),
        ('documentos_pago_transferencia', 5, 'monto', 'numeric(14,2)', false, NULL),
        ('documentos_pago_transferencia', 6, 'fecha_operacion', 'date', false, NULL)
    ),
    actual AS (
        SELECT
            c.relname::text,
            a.attnum::integer,
            a.attname::text,
            format_type(a.atttypid, a.atttypmod),
            a.attnotnull,
            pg_get_expr(d.adbin, d.adrelid)
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = c.oid
        LEFT JOIN pg_attrdef d
            ON d.adrelid = c.oid
           AND d.adnum = a.attnum
        WHERE n.nspname = 'documentos'
          AND c.relname = ANY(candidates)
          AND a.attnum > 0
          AND NOT a.attisdropped
    ),
    differences AS (
        (SELECT * FROM expected EXCEPT SELECT * FROM actual)
        UNION ALL
        (SELECT * FROM actual EXCEPT SELECT * FROM expected)
    )
    SELECT count(*) INTO difference_count
    FROM differences;

    IF difference_count <> 0 THEN
        RAISE EXCEPTION
            '0029: divergencia de columnas: %',
            difference_count;
    END IF;


    -- Restricciones semanticas: atributos/claves/acciones, sin pg_get_constraintdef.
    WITH expected(tabla,nombre,tipo,claves,eliminar) AS (VALUES
        ('cierres_contables','cierres_contables_empresa_codigo_anio_mes_key','u','empresa_codigo, anio, mes','a'),
        ('cierres_contables','cierres_contables_pkey','p','id','a'),
        ('documentos_guia_remision','documentos_guia_remision_pkey','p','documento_id','a'),
        ('documentos_guia_remision','documentos_guia_remision_documento_id_fkey','f','documento_id','c'),
        ('documentos_nota_ingreso','documentos_nota_ingreso_pkey','p','documento_id','a'),
        ('documentos_nota_ingreso','documentos_nota_ingreso_documento_id_fkey','f','documento_id','c'),
        ('documentos_oc','documentos_oc_pkey','p','documento_id','a'),
        ('documentos_oc','documentos_oc_documento_id_fkey','f','documento_id','c'),
        ('documentos_origenes','documentos_origenes_pkey','p','id','a'),
        ('documentos_origenes','documentos_origenes_tabla_origen_registro_origen_id_key','u','tabla_origen, registro_origen_id','a'),
        ('documentos_origenes','documentos_origenes_documento_id_fkey','f','documento_id','a'),
        ('documentos_os','documentos_os_pkey','p','documento_id','a'),
        ('documentos_os','documentos_os_documento_id_fkey','f','documento_id','c'),
        ('documentos_otro','documentos_otro_pkey','p','documento_id','a'),
        ('documentos_otro','documentos_otro_documento_id_fkey','f','documento_id','c'),
        ('documentos_pago_detraccion','documentos_pago_detraccion_pkey','p','documento_id','a'),
        ('documentos_pago_detraccion','documentos_pago_detraccion_documento_id_fkey','f','documento_id','c'),
        ('documentos_pago_transferencia','documentos_pago_transferencia_pkey','p','documento_id','a'),
        ('documentos_pago_transferencia','documentos_pago_transferencia_documento_id_fkey','f','documento_id','c')
    ), actual AS (
        SELECT c.relname::text,k.conname::text,k.contype::text,
          array_to_string(ARRAY(SELECT a.attname::text FROM unnest(k.conkey) WITH ORDINALITY z(num,pos)
              JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=z.num ORDER BY z.pos),', '),
          CASE WHEN k.contype='f' THEN k.confdeltype::text ELSE 'a' END
        FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid
        WHERE k.conrelid=ANY(candidate_oids) AND k.contype <> 'n'
    ), differences AS (
        (SELECT * FROM expected EXCEPT SELECT * FROM actual) UNION ALL
        (SELECT * FROM actual EXCEPT SELECT * FROM expected)
    ) SELECT count(*) INTO difference_count FROM differences;
    IF difference_count<>0 THEN RAISE EXCEPTION '0029: restricciones divergentes'; END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid=ANY(candidate_oids) AND (
        NOT k.convalidated OR k.condeferrable OR k.condeferred OR NOT k.conislocal OR k.coninhcount<>0
        OR (k.contype='f' AND (k.confrelid <> 'documentos.documentos'::regclass
            OR k.confkey <> ARRAY[(SELECT attnum FROM pg_attribute
                WHERE attrelid='documentos.documentos'::regclass AND attname='id')]::smallint[]
            OR k.confupdtype<>'a' OR k.confmatchtype<>'s'))
        OR (k.contype='n' AND (cardinality(k.conkey)<>1 OR NOT EXISTS (
            SELECT 1 FROM pg_attribute a WHERE a.attrelid=k.conrelid
              AND a.attnum=k.conkey[1] AND a.attnotnull AND NOT a.attisdropped)))
    )) THEN RAISE EXCEPTION '0029: atributos de restricciones divergentes'; END IF;
    SELECT array_agg(oid ORDER BY oid) INTO fk_oids FROM pg_constraint
        WHERE conrelid=ANY(candidate_oids) AND contype='f';
    IF cardinality(fk_oids)<>8 THEN RAISE EXCEPTION '0029: se requieren ocho FK'; END IF;
    WITH expected(tabla, nombre, columnas) AS (
        VALUES
        ('cierres_contables', 'cierres_contables_empresa_codigo_anio_mes_key', 'empresa_codigo, anio, mes'),
        ('cierres_contables', 'cierres_contables_pkey', 'id'),
        ('documentos_guia_remision', 'documentos_guia_remision_pkey', 'documento_id'),
        ('documentos_nota_ingreso', 'documentos_nota_ingreso_pkey', 'documento_id'),
        ('documentos_oc', 'documentos_oc_pkey', 'documento_id'),
        ('documentos_origenes', 'documentos_origenes_pkey', 'id'),
        ('documentos_origenes', 'documentos_origenes_tabla_origen_registro_origen_id_key', 'tabla_origen, registro_origen_id'),
        ('documentos_origenes', 'uq_documentos_origenes_tabla_registro', 'tabla_origen, registro_origen_id'),
        ('documentos_os', 'documentos_os_pkey', 'documento_id'),
        ('documentos_otro', 'documentos_otro_pkey', 'documento_id'),
        ('documentos_pago_detraccion', 'documentos_pago_detraccion_pkey', 'documento_id'),
        ('documentos_pago_transferencia', 'documentos_pago_transferencia_pkey', 'documento_id')
    ),
    actual AS (
        SELECT c.relname::text,ic.relname::text,
          array_to_string(ARRAY(SELECT a.attname::text FROM unnest(i.indkey) WITH ORDINALITY z(num,pos)
              JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=z.num ORDER BY z.pos),', ')
        FROM pg_index i JOIN pg_class c ON c.oid=i.indrelid
        JOIN pg_class ic ON ic.oid=i.indexrelid
        JOIN pg_am am ON am.oid=ic.relam
        WHERE i.indrelid=ANY(candidate_oids) AND i.indisunique AND i.indisvalid
          AND i.indisready AND i.indislive AND NOT i.indnullsnotdistinct
          AND i.indpred IS NULL AND i.indexprs IS NULL AND i.indnatts=i.indnkeyatts
          AND am.amname='btree' AND ic.reloptions IS NULL
          AND NOT EXISTS (SELECT 1 FROM unnest(i.indoption) o WHERE o<>0)
          AND NOT EXISTS (SELECT 1 FROM unnest(i.indclass) op
              JOIN pg_opclass oc ON oc.oid=op JOIN pg_namespace ns ON ns.oid=oc.opcnamespace
              WHERE NOT oc.opcdefault OR ns.nspname<>'pg_catalog')
          AND ARRAY(SELECT unnest(i.indcollation)) = ARRAY(
              SELECT a.attcollation FROM unnest(i.indkey) WITH ORDINALITY z(num,pos)
              JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=z.num ORDER BY z.pos)
          AND i.indisprimary = EXISTS (SELECT 1 FROM pg_constraint k
              WHERE k.conindid=i.indexrelid AND k.contype='p')
    ),
    differences AS (
        (SELECT * FROM expected EXCEPT SELECT * FROM actual)
        UNION ALL
        (SELECT * FROM actual EXCEPT SELECT * FROM expected)
    )
    SELECT count(*) INTO difference_count
    FROM differences;

    IF difference_count <> 0 THEN
        RAISE EXCEPTION
            '0029: divergencia de indices: %',
            difference_count;
    END IF;

    SELECT count(*) INTO difference_count
    FROM pg_index i
    JOIN pg_class c ON c.oid = i.indrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'documentos'
      AND c.relname = ANY(candidates);

    IF difference_count <> 12 THEN
        RAISE EXCEPTION
            '0029: cantidad inesperada de indices: %',
            difference_count;
    END IF;


    -- Dos secuencias exactas, tipo/parametros/OWNED BY; sin imponer last_value.
    WITH expected(tabla,seq,typ,maxval) AS (VALUES
        ('cierres_contables','cierres_contables_id_seq','int8',9223372036854775807::bigint),
        ('documentos_origenes','documentos_origenes_id_seq','int4',2147483647::bigint)
    ) SELECT count(*) INTO difference_count FROM expected e
      JOIN pg_class c ON c.oid=to_regclass(format('documentos.%I',e.tabla))
      JOIN pg_attribute a ON a.attrelid=c.oid AND a.attname='id' AND NOT a.attisdropped
      JOIN pg_class sq ON sq.oid=to_regclass(format('documentos.%I',e.seq)) AND sq.relkind='S'
      JOIN pg_sequence s ON s.seqrelid=sq.oid
      JOIN pg_depend d ON d.classid='pg_class'::regclass AND d.objid=sq.oid AND d.objsubid=0
        AND d.refclassid='pg_class'::regclass AND d.refobjid=c.oid AND d.refobjsubid=a.attnum AND d.deptype='a'
      WHERE s.seqtypid=to_regtype(e.typ) AND s.seqstart=1 AND s.seqincrement=1
        AND s.seqmin=1 AND s.seqmax=e.maxval AND s.seqcache=1 AND NOT s.seqcycle
        AND pg_get_serial_sequence(format('documentos.%I',e.tabla),'id')=format('documentos.%I',e.seq);
    IF difference_count<>2 THEN RAISE EXCEPTION '0029: secuencias divergentes'; END IF;

    -- Cuatro triggers RI internos por FK; funciones built-in y relaciones exactas.
    IF EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_constraint k ON k.oid=t.tgconstraint
      WHERE k.oid=ANY(fk_oids) AND NOT (
        t.tgisinternal AND t.tgenabled='O' AND NOT t.tgdeferrable AND NOT t.tginitdeferred
        AND t.tgqual IS NULL AND t.tgnargs=0 AND octet_length(t.tgargs)=0
        AND t.tgconstrindid=k.conindid
        AND ((t.tgrelid=k.conrelid AND t.tgconstrrelid=k.confrelid AND (
            (t.tgtype=5 AND t.tgfoid='pg_catalog."RI_FKey_check_ins"()'::regprocedure)
            OR (t.tgtype=17 AND t.tgfoid='pg_catalog."RI_FKey_check_upd"()'::regprocedure)))
          OR (t.tgrelid=k.confrelid AND t.tgconstrrelid=k.conrelid AND (
            (t.tgtype=17 AND t.tgfoid='pg_catalog."RI_FKey_noaction_upd"()'::regprocedure)
            OR (t.tgtype=9 AND t.tgfoid=CASE WHEN k.confdeltype='c'
              THEN 'pg_catalog."RI_FKey_cascade_del"()'::regprocedure
              ELSE 'pg_catalog."RI_FKey_noaction_del"()'::regprocedure END))))
      )) THEN RAISE EXCEPTION '0029: trigger RI divergente'; END IF;
    SELECT array_agg(oid ORDER BY oid) INTO ri_oids FROM pg_trigger WHERE tgconstraint=ANY(fk_oids);
    IF cardinality(ri_oids)<>32 OR EXISTS (
        SELECT 1 FROM pg_constraint k WHERE k.oid=ANY(fk_oids)
          AND (SELECT count(*) FROM pg_trigger t WHERE t.tgconstraint=k.oid)<>4
    ) THEN RAISE EXCEPTION '0029: triggers RI incompletos'; END IF;

    -- Direcciones con claves y tipos numericos explicitos: identidad exacta.
    -- No usar arrays-tupla con @>: JSONB ignora orden y repeticiones.
    -- OID resueltos localmente; subobjeto0 representa objeto completo.
    WITH allowed(classid,objid,objsubid) AS (
        SELECT 'pg_class'::regclass::oid,x,0 FROM unnest(candidate_oids) x
        UNION SELECT 'pg_constraint'::regclass,k.oid,0 FROM pg_constraint k WHERE k.conrelid=ANY(candidate_oids)
        UNION SELECT 'pg_class'::regclass,i.indexrelid,0 FROM pg_index i WHERE i.indrelid=ANY(candidate_oids)
        UNION SELECT 'pg_class'::regclass,to_regclass('documentos.cierres_contables_id_seq')::oid,0
        UNION SELECT 'pg_class'::regclass,to_regclass('documentos.documentos_origenes_id_seq')::oid,0
        UNION SELECT 'pg_attrdef'::regclass,d.oid,0 FROM pg_attrdef d WHERE d.adrelid=ANY(candidate_oids)
        UNION SELECT 'pg_type'::regclass,c.reltype,0 FROM pg_class c WHERE c.oid=ANY(candidate_oids)
        UNION SELECT 'pg_type'::regclass,t.typarray,0 FROM pg_class c JOIN pg_type t ON t.oid=c.reltype WHERE c.oid=ANY(candidate_oids)
        UNION SELECT 'pg_class'::regclass,c.reltoastrelid,0 FROM pg_class c WHERE c.oid=ANY(candidate_oids) AND c.reltoastrelid<>0
        UNION SELECT 'pg_class'::regclass,i.indexrelid,0 FROM pg_class c JOIN pg_index i ON i.indrelid=c.reltoastrelid WHERE c.oid=ANY(candidate_oids)
        UNION SELECT 'pg_trigger'::regclass,x,0 FROM unnest(ri_oids) x
    ) SELECT jsonb_agg(jsonb_build_object('classid',classid::bigint,'objid',objid::bigint,'objsubid',objsubid::integer) ORDER BY classid,objid,objsubid)
        INTO allowed_objects FROM allowed;

    -- Clausura entrante completa: RESTRICT no es allowlist de auxiliares.
    WITH RECURSIVE closure(classid,objid,objsubid) AS (
        SELECT 'pg_class'::regclass::oid,x,0 FROM unnest(candidate_oids) x
        UNION
        SELECT d.classid,d.objid,d.objsubid FROM pg_depend d JOIN closure c
          ON d.refclassid=c.classid AND d.refobjid=c.objid
            AND (c.objsubid=0 OR d.refobjsubid=c.objsubid)
    ) SELECT jsonb_agg(jsonb_build_object('classid',classid::bigint,'objid',objid::bigint,'objsubid',objsubid::integer) ORDER BY classid,objid,objsubid)
        INTO closure_objects FROM closure;
    IF closure_objects IS DISTINCT FROM allowed_objects THEN
        RAISE EXCEPTION '0029: clausura de dependencias no autorizada';
    END IF;
    -- Una dependencia normal externa entrante debe bloquear RESTRICT;
    -- la propiedad interna saliente o extension no debe exceder la allowlist.
    IF EXISTS (
      SELECT 1 FROM pg_depend d
      WHERE allowed_objects @> jsonb_build_array(jsonb_build_object('classid',d.classid::bigint,'objid',d.objid::bigint,'objsubid',d.objsubid::integer))
        AND (d.deptype IN ('e','x') OR (d.deptype='i' AND NOT (
          allowed_objects @> jsonb_build_array(jsonb_build_object('classid',d.refclassid::bigint,'objid',d.refobjid::bigint,'objsubid',0::integer)))))
    ) THEN RAISE EXCEPTION '0029: extension o propietario interno externo'; END IF;
    IF EXISTS (
      SELECT 1 FROM pg_depend d
      WHERE allowed_objects @> jsonb_build_array(jsonb_build_object('classid',d.refclassid::bigint,'objid',d.refobjid::bigint,'objsubid',0::integer))
        AND d.deptype NOT IN ('a','i')
        AND NOT (allowed_objects @> jsonb_build_array(jsonb_build_object('classid',d.classid::bigint,'objid',d.objid::bigint,'objsubid',d.objsubid::integer)))
    ) THEN RAISE EXCEPTION '0029: dependencia externa normal'; END IF;

    -- Dos huellas identicas, excepto RI padres explicitamente retirados.
    FOR phase IN 0..1 LOOP
        IF phase=1 THEN
            IF EXISTS (SELECT 1 FROM pg_event_trigger WHERE evtenabled<>'D') THEN
                RAISE EXCEPTION '0029: event trigger activo antes de DROP';
            END IF;
            DROP TABLE
                documentos.cierres_contables,
                documentos.documentos_guia_remision,
                documentos.documentos_nota_ingreso,
                documentos.documentos_oc,
                documentos.documentos_origenes,
                documentos.documentos_os,
                documentos.documentos_otro,
                documentos.documentos_pago_detraccion,
                documentos.documentos_pago_transferencia
            RESTRICT;
        END IF;
        SELECT jsonb_agg(jsonb_build_object(
            'name',c.relname,'oid',c.oid,'kind',c.relkind,'type',c.reltype,
            'owner',c.relowner,'acl',c.relacl,'options',c.reloptions,'tablespace',c.reltablespace,
            'persistence',c.relpersistence,'partition',c.relispartition,'rls',c.relrowsecurity,
            'force_rls',c.relforcerowsecurity,'replica_identity',c.relreplident,
            'columns',(SELECT jsonb_agg(to_jsonb(a) ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0),
            'defaults',(SELECT jsonb_agg(to_jsonb(d) ORDER BY d.adnum) FROM pg_attrdef d WHERE d.adrelid=c.oid),
            'constraints',(SELECT jsonb_agg(to_jsonb(k) ORDER BY k.oid) FROM pg_constraint k WHERE k.conrelid=c.oid),
            'indexes',(SELECT jsonb_agg(jsonb_build_object('index',to_jsonb(i),'definition',pg_get_indexdef(i.indexrelid),
                'owner',ic.relowner,'acl',ic.relacl,'options',ic.reloptions,'tablespace',ic.reltablespace) ORDER BY i.indexrelid)
                FROM pg_index i JOIN pg_class ic ON ic.oid=i.indexrelid WHERE i.indrelid=c.oid),
            'triggers',(SELECT jsonb_agg(to_jsonb(t) ORDER BY t.oid) FROM pg_trigger t
                WHERE t.tgrelid=c.oid AND NOT t.oid=ANY(ri_oids)),
            'rules',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.oid) FROM pg_rewrite r WHERE r.ev_class=c.oid),
            'policies',(SELECT jsonb_agg(to_jsonb(q) ORDER BY q.oid) FROM pg_policy q WHERE q.polrelid=c.oid)
        ) ORDER BY c.relname) INTO fingerprint
        FROM pg_class c WHERE c.oid=ANY(protected_oids);
        IF phase=0 THEN protected_before:=fingerprint; ELSE protected_after:=fingerprint; END IF;
    END LOOP;
    IF protected_after IS DISTINCT FROM protected_before OR jsonb_array_length(protected_after)<>29 THEN
        RAISE EXCEPTION '0029: identidad/estructura protegida alterada';
    END IF;
    FOREACH table_name IN ARRAY candidates LOOP
        IF to_regclass(format('documentos.%I',table_name)) IS NOT NULL THEN
            RAISE EXCEPTION '0029: tabla no retirada: %',table_name;
        END IF;
    END LOOP;
    IF to_regclass('documentos.cierres_contables_id_seq') IS NOT NULL
       OR to_regclass('documentos.documentos_origenes_id_seq') IS NOT NULL
       OR EXISTS (SELECT 1 FROM pg_trigger WHERE oid=ANY(ri_oids)) THEN
        RAISE EXCEPTION '0029: auxiliar esperado no retirado';
    END IF;
    IF EXISTS (
        SELECT 1 FROM (
            SELECT 'pg_class'::regclass::oid AS classid,oid AS objid FROM pg_class
            UNION ALL SELECT 'pg_type'::regclass,oid FROM pg_type
            UNION ALL SELECT 'pg_constraint'::regclass,oid FROM pg_constraint
            UNION ALL SELECT 'pg_attrdef'::regclass,oid FROM pg_attrdef
            UNION ALL SELECT 'pg_trigger'::regclass,oid FROM pg_trigger
        ) remaining
        WHERE allowed_objects @> jsonb_build_array(jsonb_build_object('classid',classid::bigint,'objid',objid::bigint,'objsubid',0::integer))
    ) THEN RAISE EXCEPTION '0029: objeto autorizado de clausura no retirado'; END IF;
END
$retirement$;
