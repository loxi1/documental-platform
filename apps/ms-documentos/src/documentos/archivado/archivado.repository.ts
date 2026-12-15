import { randomUUID } from 'node:crypto';

export interface ArchivadoSql {
  query<T>(text: string, params: unknown[]): Promise<T[]>;
}
export type ReservaArchivado = {
  reservaId: string; empresa: string; clienteId: number; expedienteId: number | null;
  workspaceId: number | null; contexto: Record<string, unknown>; regla: string;
  cuenta: string; bucket: string; key: string;
  sha256: string; bytes: number; nasDestino: string; ruta: string; actorId: number | null;
} & ({nmContrato:true;nmClase:'MAESTRO_OC_OS'|'MAESTRO_RECEPCION';anio:null;mes:null}
  | {nmContrato?:boolean;nmClase?:'CUSTODIA_CONTABLE';anio:number;mes:number});
export type ArchivadoRow = {
  nm_delete_autorizacion_id?:number|null;
  nm_contrato?:boolean;nm_clase?:'CUSTODIA_CONTABLE'|'MAESTRO_OC_OS'|'MAESTRO_RECEPCION';
  id: string; contexto: {modo?:string;origenFisico?:{bucket:string;key:string};origenMaterializacion?:{bucket:string;key:string}}; evidencia?:any[]; reserva_id: string; staging_relativa: string | null; archivo_id: number; documento_id: number; version: number;
  empresa_codigo: string; cliente_destino_id: number; confirmado_en: string;
  r2_cuenta: string; r2_bucket: string; r2_key: string; r2_estado: string;
  sha256: string; tamano_bytes: string; nas_destino: string; ruta_relativa: string;
  nas_estado: string; lease_token: string; generacion: string;
  eliminacion_intento_id: string | null; eliminacion_iniciada_en: string | Date | null; delete_respuesta_intento_id: string | null;
  delete_respuesta_http: number | null; delete_respuesta_en: string | Date | null;
};
export type LeaseArchivado = { id: string; token: string; generacion: string };
export type DistribucionNmLease={id:string;generacion:string;token:string;actorId:number};
export type DistribucionNmOperacion='PUBLICAR'|'RETIRAR'|'VERIFICAR'|'CONCILIAR';
export type DistribucionNmRespuesta='OK'|'COLLISION'|'ABSENT'|'ERROR';
export type DistribucionNmRow={id:string;archivo_id:number;documento_id:number;version:number;grupo_factura_id:string;
  empresa_codigo:string;cliente_destino_id:number;expediente_id:string|null;periodo_anio:number;periodo_mes:number;
  modalidad:'DIRECTA'|'COPIA';origen_archivado_uuid:string;destino_id:string;nas_destino:string;ruta_relativa:string;
  sha256:string;tamano_bytes:string;generacion:string;lease_token:string|null;lease_hasta:string|null;
  operacion:DistribucionNmOperacion|null;intento_abierto:boolean;intento_id:string|null;intento_generacion:string|null;
  intento_operacion:string|null;staging_relativa:string|null;nas_estado:string;deseada:boolean;justificaciones:unknown[];respuesta:unknown};
const TABLE = 'documentos.archivados_documentales';
export class ArchivadoRepository {
  constructor(private readonly db: ArchivadoSql) {}

  private validarLeaseNm(l:DistribucionNmLease){
    const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if(!uuid.test(l.id)||!uuid.test(l.token)||!/^(0|[1-9][0-9]*)$/.test(l.generacion)||
      !Number.isSafeInteger(l.actorId)||l.actorId<=0)throw new Error('NM_LEASE_DISTRIBUCION_INVALIDO');
  }
  async reclamarDistribucion(l:DistribucionNmLease,operacion:DistribucionNmOperacion,hasta:Date):Promise<DistribucionNmRow>{
    this.validarLeaseNm(l);
    if(!['PUBLICAR','RETIRAR','VERIFICAR','CONCILIAR'].includes(operacion)||!Number.isFinite(hasta.getTime()))throw new Error('NM_CLAIM_DISTRIBUCION_INVALIDO');
    const rows=await this.db.query<DistribucionNmRow>(`SELECT * FROM bbti_nm.nm_distribucion_reclamar($1::uuid,$2::bigint,$3::text,$4::uuid,$5::timestamptz,$6::bigint)`,[l.id,l.generacion,operacion,l.token,hasta.toISOString(),l.actorId]);
    if(rows.length!==1)throw new Error('NM_CLAIM_DISTRIBUCION_NO_ACREDITADO');return rows[0];
  }
  async renovarDistribucion(l:DistribucionNmLease,hasta:Date):Promise<void>{
    this.validarLeaseNm(l);if(!Number.isFinite(hasta.getTime()))throw new Error('NM_RENOVACION_LEASE_INVALIDA');
    await this.db.query(`SELECT bbti_nm.nm_distribucion_renovar($1::uuid,$2::bigint,$3::uuid,$4::timestamptz,$5::bigint)`,[l.id,l.generacion,l.token,hasta.toISOString(),l.actorId]);
  }
  async iniciarDistribucion(l:DistribucionNmLease,intento:string,autorizacionAuditoria:string|null):Promise<void>{
    this.validarLeaseNm(l);this.validarLeaseNm({...l,token:intento});
    if(autorizacionAuditoria!==null&&!/^[1-9][0-9]*$/.test(autorizacionAuditoria))throw new Error('NM_AUTORIZACION_DISTRIBUCION_INVALIDA');
    await this.db.query(`SELECT bbti_nm.nm_distribucion_iniciar($1::uuid,$2::bigint,$3::uuid,$4::uuid,$5::bigint,$6::bigint)`,[l.id,l.generacion,l.token,intento,autorizacionAuditoria,l.actorId]);
  }
  async responderDistribucion(l:DistribucionNmLease,intento:string,exito:boolean,codigo:DistribucionNmRespuesta):Promise<void>{
    this.validarLeaseNm(l);this.validarLeaseNm({...l,token:intento});
    if(typeof exito!=='boolean'||!['OK','COLLISION','ABSENT','ERROR'].includes(codigo))throw new Error('NM_RESPUESTA_INTENTO_INVALIDA');
    await this.db.query(`SELECT bbti_nm.nm_distribucion_respuesta($1::uuid,$2::bigint,$3::uuid,$4::uuid,$5::boolean,$6::text,$7::bigint)`,[l.id,l.generacion,l.token,intento,exito,codigo,l.actorId]);
  }
  async marcarDistribucionIncierta(l:DistribucionNmLease,codigo:string):Promise<void>{
    this.validarLeaseNm(l);if(!/^[A-Z0-9_]{1,100}$/.test(codigo))throw new Error('NM_ERROR_NO_SANITIZADO');
    await this.db.query(`SELECT bbti_nm.nm_distribucion_incierta($1::uuid,$2::bigint,$3::uuid,$4::text,$5::bigint)`,[l.id,l.generacion,l.token,codigo,l.actorId]);
  }
  async finalizarDistribucion(l:DistribucionNmLease,auditoriaId:string):Promise<void>{
    this.validarLeaseNm(l);if(!/^[1-9][0-9]*$/.test(auditoriaId))throw new Error('NM_AUDITORIA_DISTRIBUCION_INVALIDA');
    await this.db.query(`SELECT bbti_nm.nm_distribucion_finalizar($1::uuid,$2::bigint,$3::uuid,$4::bigint,$5::bigint)`,[l.id,l.generacion,l.token,auditoriaId,l.actorId]);
  }

  async registrarEjecutorDistribucionDetenido(l:DistribucionNmLease,workspaceId:number,intento:string):Promise<void>{
    this.validarLeaseNm(l);this.validarLeaseNm({...l,token:intento});
    const rows=await this.db.query(`INSERT INTO core.auditoria_eventos
      (workspace_id,usuario_id,empresa_codigo,modulo,entidad,entidad_id,accion,descripcion,despues)
      SELECT $4::integer,$5::integer,d.empresa_codigo,'documentos','distribucion',d.id::text,
        'NM_EJECUTOR_DISTRIBUCION_DETENIDO','El ejecutor agotó su cadena local de I/O',
        jsonb_build_object('distribucionId',d.id,'destinoId',d.destino_id,'intentoId',d.intento_id,
          'generacionIntento',d.intento_generacion,'ejecutorDetenido',true,'comprobadoEn',clock_timestamp())
      FROM bbti_nm.distribuciones_documentales d WHERE d.id=$1::uuid AND d.generacion=$2::bigint AND d.lease_token=$3::uuid
        AND d.intento_id=$6::uuid AND d.intento_abierto RETURNING id`,[l.id,l.generacion,l.token,workspaceId,l.actorId,intento]);
    if(rows.length!==1)throw new Error('NM_QUIESCENCIA_NO_ACREDITADA');
  }
  async quiescenciaDistribucion(id:string):Promise<boolean>{
    const rows=await this.db.query(`SELECT d.id FROM bbti_nm.distribuciones_documentales d
      JOIN core.auditoria_eventos e ON e.entidad_id=d.id::text AND e.empresa_codigo=d.empresa_codigo
        AND e.accion='NM_EJECUTOR_DISTRIBUCION_DETENIDO'
      WHERE d.id=$1::uuid AND d.intento_abierto AND e.despues @> jsonb_build_object('distribucionId',d.id,
        'destinoId',d.destino_id,'intentoId',d.intento_id,'generacionIntento',d.intento_generacion,'ejecutorDetenido',true)
        AND (e.despues->>'comprobadoEn')::timestamptz>=d.intento_en`,[id]);return rows.length>0;
  }

  /** Durable planning in the business commit. No physical I/O; no historical adoption. */
  async planificarDocumentoNm(documentoId:number,actorId:number,workspaceId?:number,archivoVersionId?:number):Promise<string[]>{
    if(!Number.isSafeInteger(actorId)||actorId<=0)throw new Error('NM_PLAN_ACTOR_REQUERIDO');
    const grupos=await this.db.query<{id:string;workspace:number}>(`SELECT g.id,min(w.id)::integer AS workspace
      FROM documentos.grupos_factura g JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
      JOIN documentos.contenedores_operativos co ON co.id=p.contenedor_operativo_id
      JOIN documentos.documentos factura ON factura.id=g.factura_documento_id AND factura.estado='confirmado' AND factura.tipo_documental='FACTURA'
      JOIN auth.usuario_workspaces w ON w.usuario_id=$2 AND w.empresa_codigo=co.empresa_codigo AND w.cliente_destino_id=co.cliente_destino_id AND w.estado='activo'
      JOIN core.sistemas sistema ON sistema.id=w.sistema_id AND sistema.codigo='DOCUMENTAL' AND sistema.estado='activo'
      WHERE g.estado<>'anulado' AND p.estado='activo' AND p.es_principal_activo AND p.tipo_principal IN ('OC','OS') AND co.estado='activo'
        AND ($3::integer IS NULL OR w.id=$3) AND (w.vigencia_desde IS NULL OR w.vigencia_desde<=current_date) AND (w.vigencia_hasta IS NULL OR w.vigencia_hasta>=current_date)
        AND bbti_nm.nm_fase_efectiva(g.origen_obligacion,g.nm_fase,g.factura_documento_id)='CON_FACTURA'
        AND jsonb_array_length(bbti_nm.nm_justificaciones(g.id,$1::integer,extract(year FROM factura.fecha_emision)::integer,extract(month FROM factura.fecha_emision)::integer))>0
        AND EXISTS(SELECT 1 FROM documentos.archivados_documentales a WHERE a.documento_id=$1 AND a.nm_contrato AND a.confirmado_en IS NOT NULL)
      GROUP BY g.id ORDER BY g.id`,[documentoId,actorId,workspaceId??null]);
    const ids:string[]=[];for(const g of grupos)ids.push(...await (archivoVersionId===undefined
      ?this.planificarGrupoNm(Number(g.id),actorId,g.workspace)
      :this.planificarGrupoNm(Number(g.id),actorId,g.workspace,archivoVersionId)));return ids;
  }

  /** Caller owns a short transaction. Route/period/identity come exclusively from SQL/domain. */
  async planificarGrupoNm(grupoId:number,actorId:number,workspaceId:number,archivoVersionId?:number):Promise<string[]>{
    if(archivoVersionId!==undefined&&(!Number.isSafeInteger(archivoVersionId)||archivoVersionId<=0))throw new Error('NM_PLAN_ARCHIVO_INVALIDO');
    if(![grupoId,actorId,workspaceId].every(v=>Number.isSafeInteger(v)&&v>0))throw new Error('NM_PLAN_CONTEXTO_INVALIDO');
    const grupos=await this.db.query<any>(`SELECT g.id,g.documento_operativo_principal_id,
      bbti_nm.nm_actor_contexto($2::integer,$3::integer,g.documento_operativo_principal_id) AS contexto
      FROM documentos.grupos_factura g WHERE g.id=$1::bigint AND g.estado<>'anulado'
        AND bbti_nm.nm_fase_efectiva(g.origen_obligacion,g.nm_fase,g.factura_documento_id)='CON_FACTURA'
      FOR UPDATE NOWAIT`,[grupoId,actorId,workspaceId]);
    if(grupos.length!==1)throw new Error('NM_PLAN_GRUPO_NO_ELEGIBLE');
    const sources=await this.db.query<any>(`SELECT a.*,extract(year FROM factura.fecha_emision)::integer AS anio,
      extract(month FROM factura.fecha_emision)::integer AS mes,
      bbti_nm.nm_ruta_contable(a.documento_id,$1::bigint,a.version,substring(a.ruta_relativa FROM '[.](pdf|png|jpg)$')) AS ruta
      FROM documentos.grupos_factura g JOIN documentos.documentos factura ON factura.id=g.factura_documento_id
      JOIN documentos.archivados_documentales a ON a.empresa_codigo=$2::text AND a.cliente_destino_id=$3::integer
        AND a.expediente_id=$4::bigint AND a.confirmado_en IS NOT NULL
      JOIN documentos.documentos d ON d.id=a.documento_id AND d.estado='confirmado'
      WHERE g.id=$1::bigint AND factura.estado='confirmado' AND factura.tipo_documental='FACTURA'
        AND (a.nm_contrato OR (
          -- Typed continuation of the same legacy materialization; never reclassify/adopt a P4 owner.
          d.id=factura.id AND d.tipo_documental='FACTURA' AND a.nm_clase='CUSTODIA_CONTABLE'
          AND a.contexto->>'origen'='MATERIALIZACION_CONFIRMADA' AND a.contexto->>'modo'='NUEVO'
          AND a.contexto->>'archivoId'=a.archivo_id::text AND a.contexto->>'documentoId'=a.documento_id::text
          AND a.periodo_anio=extract(year FROM factura.fecha_emision)::integer
          AND a.periodo_mes=extract(month FROM factura.fecha_emision)::integer
          AND a.r2_key=a.ruta_relativa
          AND a.ruta_relativa=bbti_nm.nm_ruta_contable(d.id,g.id,a.version,substring(a.ruta_relativa FROM '[.](pdf|png|jpg)$'))
          AND EXISTS(SELECT 1 FROM documentos.documentos_archivos f WHERE f.id=a.archivo_id
            AND f.documento_id=d.id AND f.version=a.version AND f.hash_sha256=a.sha256
            AND f.storage_bucket=a.r2_bucket AND f.storage_key=a.r2_key
            AND f.origen_archivo='upload_version_candidata'
            AND f.metadata#>>'{versionado,accion}'='AGREGADO_COMO_VERSION'
            AND f.metadata#>>'{archivadoReserva,reservaId}'=a.reserva_id::text
            AND f.metadata->'archivadoOrigenTecnico'=a.contexto->'origenMaterializacion')
          AND EXISTS(SELECT 1 FROM bbti_nm.destinos_fisicos_documentales owner
            WHERE owner.id=a.reserva_id AND owner.propietario_tipo='ARCHIVADO'
              AND owner.archivado_propietario=a.reserva_id AND owner.nas_destino=a.nas_destino
              AND owner.ruta_original=a.ruta_relativa AND owner.sha256=a.sha256 AND owner.tamano_bytes=a.tamano_bytes)
          AND EXISTS(SELECT 1 FROM documentos.archivados_documentales original
            WHERE original.documento_id=d.id AND original.nm_contrato AND original.nm_clase='CUSTODIA_CONTABLE'
              AND original.confirmado_en IS NOT NULL AND original.version<a.version
              AND original.contexto->>'grupoFacturaId'=g.id::text
              AND original.empresa_codigo=a.empresa_codigo AND original.cliente_destino_id=a.cliente_destino_id
              AND original.expediente_id=a.expediente_id AND original.r2_cuenta=a.r2_cuenta AND original.r2_bucket=a.r2_bucket)
        ))
        AND d.tipo_documental IN ('OC','OS','GUIA_REMISION','NOTA_INGRESO','FACTURA','TRANSFERENCIA','PAGO_TRANSFERENCIA','DETRACCION','PAGO_DETRACCION')
        AND jsonb_array_length(bbti_nm.nm_justificaciones(g.id,d.id,
          extract(year FROM factura.fecha_emision)::integer,extract(month FROM factura.fecha_emision)::integer))>0
      ORDER BY a.documento_id,a.version,a.id`,[grupoId,grupos[0].contexto.empresa,grupos[0].contexto.clienteId,grupos[0].contexto.expedienteId]);
    if(archivoVersionId!==undefined&&!sources.some(a=>Number(a.archivo_id)===archivoVersionId))throw new Error('NM_PLAN_VERSION_SIN_CUSTODIA');
    const ids:string[]=[];
    for(const a of sources){
      // Version confirmation owes this exact file in every linked invoice period.
      // Do not replay the group's other historical custodians inside its commit.
      if(archivoVersionId!==undefined&&Number(a.archivo_id)!==archivoVersionId)continue;
      const existing=await this.db.query<{id:string}>(`SELECT id FROM bbti_nm.distribuciones_documentales
        WHERE grupo_factura_id=$1::bigint AND archivo_id=$2::integer AND periodo_anio=$3::integer
          AND periodo_mes=$4::integer AND nas_destino=$5`,[grupoId,a.archivo_id,a.anio,a.mes,a.nas_destino]);
      const id=existing[0]?.id??randomUUID();
      const payload={id,archivo_id:a.archivo_id,documento_id:a.documento_id,version:a.version,grupo_factura_id:grupoId,
        empresa_codigo:a.empresa_codigo,cliente_destino_id:a.cliente_destino_id,expediente_id:a.expediente_id,
        periodo_anio:a.anio,periodo_mes:a.mes,modalidad:a.nm_clase==='CUSTODIA_CONTABLE'?'DIRECTA':'COPIA',
        origen:{tipo:'P3',reservaId:a.reserva_id},origen_archivado_uuid:a.reserva_id,nas_destino:a.nas_destino,
        ruta_relativa:a.ruta,sha256:a.sha256,tamano_bytes:a.tamano_bytes};
      await this.db.query(`SELECT bbti_nm.nm_crear_distribucion($1::jsonb,$2::bigint)`,[JSON.stringify(payload),actorId]);ids.push(id);
    }
    return ids;
  }

  /** The caller supplies only identity/context; all physical coordinates come from durable SQL. */
  async leerDistribucionAutorizada(id:string,actorId:number,workspaceId:number):Promise<{distribucion:DistribucionNmRow;origen:ArchivadoRow}> {
    this.validarLeaseNm({id,token:id,generacion:'0',actorId});
    if(!Number.isSafeInteger(workspaceId)||workspaceId<=0)throw new Error('NM_WORKSPACE_DISTRIBUCION_INVALIDO');
    const rows=await this.db.query<{distribucion:DistribucionNmRow;origen:ArchivadoRow}>(`
      SELECT to_jsonb(d) AS distribucion,to_jsonb(a) AS origen
      FROM bbti_nm.distribuciones_documentales d
      JOIN documentos.grupos_factura g ON g.id=d.grupo_factura_id
      JOIN documentos.archivados_documentales a ON a.reserva_id=d.origen_archivado_uuid
      CROSS JOIN LATERAL(SELECT bbti_nm.nm_actor_contexto($2::integer,$3::integer,g.documento_operativo_principal_id) AS c) auth
      WHERE d.id=$1::uuid AND auth.c IS NOT NULL AND g.estado<>'anulado'
        AND d.empresa_codigo=auth.c->>'empresa' AND d.cliente_destino_id=(auth.c->>'clienteId')::integer
        AND d.expediente_id=(auth.c->>'expedienteId')::bigint
        AND a.archivo_id=d.archivo_id AND a.documento_id=d.documento_id AND a.version=d.version
        AND a.sha256=d.sha256 AND a.tamano_bytes=d.tamano_bytes AND a.nas_destino=d.nas_destino
        AND a.confirmado_en IS NOT NULL`,[id,actorId,workspaceId]);
    if(rows.length!==1)throw new Error('NM_DISTRIBUCION_CONTEXTO_NO_ACREDITADO');return rows[0];
  }

  /** Called only after the executor has stopped all I/O and independently reread NAS. */
  async acreditarDistribucion(l:DistribucionNmLease,workspaceId:number,prueba:{sha256:string;bytes:number;evidenciaSha256:string}):Promise<string>{
    this.validarLeaseNm(l);
    if(!Number.isSafeInteger(workspaceId)||workspaceId<=0||!Number.isSafeInteger(prueba.bytes)||prueba.bytes<=0
      ||![prueba.sha256,prueba.evidenciaSha256].every(s=>/^[0-9a-f]{64}$/.test(s)))throw new Error('NM_PRUEBA_DISTRIBUCION_INVALIDA');
    const rows=await this.db.query<{id:string}>(`INSERT INTO core.auditoria_eventos
      (workspace_id,usuario_id,empresa_codigo,modulo,entidad,entidad_id,accion,descripcion,despues)
      SELECT $4::integer,$5::integer,d.empresa_codigo,'documentos','distribucion',d.id::text,
        'NM_DISTRIBUCION_VERIFICADA','Lectura NAS independiente verificada',
        jsonb_build_object('distribucionId',d.id,'destinoId',d.destino_id,'destino',d.nas_destino,
          'ruta',d.ruta_relativa,'archivoId',d.archivo_id,'version',d.version,'sha256',d.sha256,
          'bytes',d.tamano_bytes,'evidenciaSha256',$8::text,'comprobadoEn',clock_timestamp(),
          'resultado','PRESENTE_VERIFICADO','lecturaIndependiente',true,'ejecutorDetenido',true,
          'intentoId',d.intento_id,'generacionIntento',d.intento_generacion)
      FROM bbti_nm.distribuciones_documentales d
      WHERE d.id=$1::uuid AND d.generacion=$2::bigint AND d.lease_token=$3::uuid
        AND d.sha256=$6::text AND d.tamano_bytes=$7::bigint AND d.trabajo_estado='PROCESANDO'
        AND d.lease_hasta>clock_timestamp()
        AND EXISTS(SELECT 1 FROM documentos.grupos_factura g WHERE g.id=d.grupo_factura_id
          AND bbti_nm.nm_actor_contexto($5::integer,$4::integer,g.documento_operativo_principal_id) IS NOT NULL)
        RETURNING id::text`,
      [l.id,l.generacion,l.token,workspaceId,l.actorId,prueba.sha256,prueba.bytes,prueba.evidenciaSha256]);
    if(rows.length!==1)throw new Error('NM_PRUEBA_DISTRIBUCION_CAS_RECHAZADO');return rows[0].id;
  }

  async reservar(i: ReservaArchivado): Promise<'RESERVADO' | 'REPLAY'> {
    if (!/^[0-9a-f]{64}$/.test(i.sha256) || !Number.isSafeInteger(i.bytes) || i.bytes <= 0
      || i.key.startsWith('documentos/tmp/') || !i.ruta.startsWith('documentos/')) throw new Error('ARCHIVADO_RESERVA_INVALIDA');
    const clase=i.nmClase??'CUSTODIA_CONTABLE',nm=i.nmContrato===true;
    if(clase==='CUSTODIA_CONTABLE' ? !Number.isSafeInteger(i.anio) || !Number.isSafeInteger(i.mes)
      || Number(i.anio)<1 || Number(i.mes)<1 || Number(i.mes)>12
      : !nm || i.anio!==null || i.mes!==null ||
        !['MAESTRO_OC_OS','MAESTRO_RECEPCION'].includes(clase))throw new Error('ARCHIVADO_CLASE_PERIODO_INCOMPATIBLE');
    // @documental/database shares sql with Drizzle, whose JSONB serializer is transparent.
    // unsafe($n::jsonb) must receive JSON text, not a plain JavaScript object.
    const contexto = JSON.stringify(i.contexto);
    const inserted = await this.db.query<{ id: string }>(`INSERT INTO ${TABLE}
      (reserva_id,empresa_codigo,cliente_destino_id,expediente_id,workspace_origen_id,contexto,
       regla_nomenclatura,periodo_anio,periodo_mes,r2_cuenta,r2_bucket,r2_key,sha256,tamano_bytes,
       nas_destino,ruta_relativa,solicitado_por,evidencia,nm_clase,nm_contrato)
      VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,
        jsonb_build_array(jsonb_build_object('evento','RESERVA','actorId',$17::integer,'fecha',clock_timestamp())),$18,$19)
      ON CONFLICT DO NOTHING RETURNING id`, [i.reservaId,i.empresa,i.clienteId,i.expedienteId,i.workspaceId,
      contexto,i.regla,i.anio,i.mes,i.cuenta,i.bucket,i.key,i.sha256,i.bytes,i.nasDestino,i.ruta,i.actorId,clase,nm]);
    if (inserted.length) return 'RESERVADO';
    // A different reservation never adopts a path, including after R2 deletion.
    const matches = await this.db.query<{ id: string; r2_estado: string }>(`SELECT id,r2_estado FROM ${TABLE}
      WHERE reserva_id=$1 AND empresa_codigo=$2 AND cliente_destino_id=$3
      AND expediente_id IS NOT DISTINCT FROM $4::bigint AND workspace_origen_id IS NOT DISTINCT FROM $5::integer
      AND contexto=$6::jsonb AND regla_nomenclatura=$7 AND periodo_anio IS NOT DISTINCT FROM $8::integer AND periodo_mes IS NOT DISTINCT FROM $9::integer
      AND r2_cuenta=$10 AND r2_bucket=$11 AND r2_key=$12 AND sha256=$13 AND tamano_bytes=$14
      AND nas_destino=$15 AND ruta_relativa=$16 AND solicitado_por IS NOT DISTINCT FROM $17::integer
      AND nm_clase=$18 AND nm_contrato=$19`, [i.reservaId,i.empresa,i.clienteId,
      i.expedienteId,i.workspaceId,contexto,i.regla,i.anio,i.mes,i.cuenta,i.bucket,i.key,
      i.sha256,i.bytes,i.nasDestino,i.ruta,i.actorId,clase,nm]);
    if (!matches.length) throw new Error('ARCHIVADO_COLISION_RESERVA_PERMANENTE');
    if (matches[0].r2_estado === 'ELIMINADO_ACREDITADO') throw new Error('ARCHIVADO_IDENTIDAD_YA_ARCHIVADA');
    if (['ELIMINACION_INICIADA','ELIMINACION_INCIERTA','AUSENTE_OBSERVADO'].includes(matches[0].r2_estado))
      throw new Error('ARCHIVADO_IDENTIDAD_EN_CONCILIACION');
    return 'REPLAY';
  }

  /** Invoke with the domain transaction executor, after confirmation and associations. */
  async confirmar(reservaId: string, archivoId: number, documentoId: number, version: number): Promise<void> {
    const rows = await this.db.query(`UPDATE ${TABLE} a SET archivo_id=$2,documento_id=$3,version=$4,
      expediente_id=coalesce(a.expediente_id,f.expediente_id),
      contexto=a.contexto||jsonb_build_object('documentoId',$3::integer,'archivoId',$2::integer)
        ||CASE WHEN coalesce(a.expediente_id,f.expediente_id) IS NOT NULL
           THEN jsonb_build_object('expedienteId',coalesce(a.expediente_id,f.expediente_id)) ELSE '{}'::jsonb END,
      confirmado_en=coalesce(a.confirmado_en,clock_timestamp()),actualizado_en=clock_timestamp(),
      evidencia=a.evidencia||jsonb_build_array(jsonb_build_object('evento','CONFIRMACION','fecha',clock_timestamp()))
      FROM documentos.documentos_archivos f JOIN documentos.documentos d ON d.id=f.documento_id
      WHERE a.reserva_id=$1 AND f.id=$2 AND f.documento_id=$3 AND f.version=$4
      AND d.estado='confirmado' AND f.storage_provider='r2'
      AND f.storage_bucket=a.r2_bucket AND (f.storage_key=a.r2_key OR (a.contexto->>'modo'='NUEVO_TARDIO'
        AND f.storage_bucket=a.contexto#>>'{origenFisico,bucket}' AND f.storage_key=a.contexto#>>'{origenFisico,key}'))
      AND f.hash_sha256=a.sha256
      AND f.empresa_codigo=a.empresa_codigo AND f.cliente_destino_id=a.cliente_destino_id
      AND (a.expediente_id IS NULL OR f.expediente_id=a.expediente_id)
      AND (f.expediente_id IS NULL OR EXISTS(SELECT 1 FROM documentos.expedientes e WHERE e.id=f.expediente_id
           AND e.empresa_codigo=a.empresa_codigo AND e.cliente_destino_id=a.cliente_destino_id))
      AND (a.archivo_id IS NULL OR a.archivo_id=$2) AND (a.documento_id IS NULL OR a.documento_id=$3)
      RETURNING a.id`, [reservaId,archivoId,documentoId,version]);
    if (rows.length !== 1) throw new Error('ARCHIVADO_CONFIRMACION_NO_ACREDITADA');
  }

  /** Validate the exact frozen SQL class authority before any destructive source cleanup. */
  async claseMaestraDeleteAutorizada(row:ArchivadoRow,l:LeaseArchivado):Promise<boolean>{
    if(row.nm_delete_autorizacion_id==null)return false;
    const rows=await this.db.query(`SELECT a.id FROM documentos.archivados_documentales a
      JOIN core.auditoria_eventos e ON e.id=a.nm_delete_autorizacion_id
      WHERE a.id=$1::bigint AND a.generacion=$2::bigint AND a.lease_token=$3::uuid
        AND a.trabajo_estado='PROCESANDO' AND a.lease_hasta>clock_timestamp()
        AND a.nm_contrato AND a.nm_clase IN ('MAESTRO_OC_OS','MAESTRO_RECEPCION')
        AND e.accion='NM_DELETE_CLASE_AUTORIZADO' AND e.entidad_id=a.reserva_id::text
        AND e.empresa_codigo=a.empresa_codigo AND NULLIF(e.despues->>'decisionId','') IS NOT NULL
        AND e.despues @> jsonb_build_object('clase',a.nm_clase,'reservaId',a.reserva_id,
          'archivoId',a.archivo_id,'version',a.version,'clienteId',a.cliente_destino_id,
          'cuenta',a.r2_cuenta,'bucket',a.r2_bucket,'key',a.r2_key,'sha256',a.sha256,
          'bytes',a.tamano_bytes,'permitido',true)`,[l.id,l.generacion,l.token]);
    return rows.length===1;
  }

  /** Master availability survives an unapproved DELETE class; SQL owns lease/CAS/audit. */
  async suspenderMaestroSinDelete(row:ArchivadoRow,l:LeaseArchivado):Promise<void>{
    if(row.nm_contrato!==true || !['MAESTRO_OC_OS','MAESTRO_RECEPCION'].includes(row.nm_clase??'')
      || l.id!==row.id || !row.reserva_id)throw new Error('ARCHIVADO_MAESTRO_SUSPENSION_INVALIDA');
    await this.db.query(`SELECT bbti_nm.nm_archivado_suspender_sin_delete($1::uuid,$2::bigint,$3::uuid,NULL::integer)`,
      [row.reserva_id,l.generacion,l.token]);
  }

  async reclamar(empresa: string, clienteId: number, expedienteId?: number | null): Promise<ArchivadoRow | null> {
    const token = randomUUID();
    const rows = await this.db.query<ArchivadoRow>(`UPDATE ${TABLE} a SET
      trabajo_estado='PROCESANDO',lease_token=$3,lease_hasta=clock_timestamp()+interval '60 seconds',
      generacion=a.generacion+1,intentos=a.intentos+1,actualizado_en=clock_timestamp(),
      operacion=CASE WHEN a.r2_estado IN('ELIMINACION_INICIADA','ELIMINACION_INCIERTA') THEN 'CONCILIAR_ELIMINACION'
        WHEN a.nas_estado='VERIFICADO' THEN 'VERIFICAR_NAS' ELSE 'COPIAR' END,
      evidencia=a.evidencia||jsonb_build_array(jsonb_build_object('evento','CLAIM','token',$3::text,'fecha',clock_timestamp()))
      WHERE a.id=(SELECT id FROM ${TABLE} WHERE empresa_codigo=$1 AND cliente_destino_id=$2 AND ($4::boolean OR expediente_id IS NOT DISTINCT FROM $5::bigint)
        AND confirmado_en IS NOT NULL AND archivo_id IS NOT NULL AND documento_id IS NOT NULL AND version IS NOT NULL
        AND r2_estado<>'ELIMINADO_ACREDITADO'
        AND ((trabajo_estado IN('PENDIENTE','REINTENTABLE') AND (proximo_intento IS NULL OR proximo_intento<=clock_timestamp()))
          OR (trabajo_estado='PROCESANDO' AND lease_hasta<clock_timestamp()))
        ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING a.*`, [empresa,clienteId,token,expedienteId===undefined,expedienteId??null]);
    return rows[0] ?? null;
  }

  /**
   * Reclamación focal por identidad completa.
   * No modifica el selector general ni permite adoptar otra reserva.
   */
  async reclamarReservaExacta(
    reservaId: number,
    archivoId: number,
    documentoId: number,
    empresa: string,
    clienteId: number,
    expedienteId: number | null,
    version?: number,
  ): Promise<ArchivadoRow | null> {
    if (![reservaId, archivoId, documentoId, clienteId]
      .every(v => Number.isSafeInteger(v) && v > 0)
      || (expedienteId !== null && (!Number.isSafeInteger(expedienteId) || expedienteId <= 0))
      || (version !== undefined && (!Number.isSafeInteger(version) || version <= 0))
      || !/^[A-Z0-9_-]+$/.test(empresa)) {
      throw new Error('ARCHIVADO_IDENTIDAD_FOCAL_INVALIDA');
    }

    const token = randomUUID();
    const rows = await this.db.query<ArchivadoRow>(`UPDATE ${TABLE} a SET
      trabajo_estado='PROCESANDO',
      lease_token=$7::uuid,
      lease_hasta=clock_timestamp()+interval '60 seconds',
      generacion=a.generacion+1,
      intentos=a.intentos+1,
      actualizado_en=clock_timestamp(),
      operacion=CASE
        WHEN a.r2_estado IN('ELIMINACION_INICIADA','ELIMINACION_INCIERTA')
          THEN 'CONCILIAR_ELIMINACION'
        WHEN a.nas_estado='VERIFICADO' THEN 'VERIFICAR_NAS'
        ELSE 'COPIAR'
      END,
      evidencia=a.evidencia||jsonb_build_array(
        jsonb_build_object('evento','CLAIM','token',$7::text,'fecha',clock_timestamp())
      )
      WHERE a.id=(
        SELECT id FROM ${TABLE}
        WHERE id=$1::bigint
          AND archivo_id=$2
          AND documento_id=$3
          AND empresa_codigo=$4
          AND cliente_destino_id=$5
          AND expediente_id IS NOT DISTINCT FROM $6::bigint
          AND ($8::integer IS NULL OR version=$8::integer)
          AND ($6::bigint IS NOT NULL OR EXISTS (
            SELECT 1 FROM documentos.documentos_operativos_principales p
            JOIN documentos.contenedores_operativos c ON c.id=p.contenedor_operativo_id
            WHERE p.tipo_principal='ORDEN_PAGO' AND p.estado='activo' AND p.es_principal_activo=true
              AND c.estado='activo' AND c.expediente_v1_id IS NULL
              AND c.empresa_codigo=$4 AND c.cliente_destino_id=$5
              AND (p.documento_id=$3 OR EXISTS (
                SELECT 1 FROM documentos.grupos_factura g
                JOIN documentos.grupo_factura_documentos r ON r.grupo_factura_id=g.id
                WHERE g.documento_operativo_principal_id=p.id AND g.estado<>'anulado'
                  AND r.estado='activo' AND r.documento_id=$3))))
          AND confirmado_en IS NOT NULL
          AND version IS NOT NULL
          AND r2_estado<>'ELIMINADO_ACREDITADO'
          AND (
            (trabajo_estado IN('PENDIENTE','REINTENTABLE')
              AND (proximo_intento IS NULL OR proximo_intento<=clock_timestamp()))
            OR (trabajo_estado='PROCESANDO'
              AND lease_hasta<clock_timestamp())
          )
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      RETURNING a.*`,
      [reservaId, archivoId, documentoId, empresa, clienteId, expedienteId, token, version??null]);

    return rows[0] ?? null;
  }

  async evidenciaOrigen(l:LeaseArchivado,evento:'ORIGEN_INTENTO'|'ORIGEN_RESPUESTA'|'ORIGEN_AUSENCIA',datos:Record<string,unknown>):Promise<any>{
    const rows=await this.db.query<{evento:any}>(`UPDATE ${TABLE} SET actualizado_en=clock_timestamp(),
      evidencia=evidencia||jsonb_build_array(jsonb_build_object('evento',$4::text,'datos',$5::jsonb,'fecha',clock_timestamp()))
      WHERE id=$1 AND lease_token=$2 AND generacion=$3 AND trabajo_estado='PROCESANDO'
        AND lease_hasta>clock_timestamp() RETURNING evidencia->-1 AS evento`,
      [l.id,l.token,l.generacion,evento,JSON.stringify(datos)]);
    if(rows.length!==1)throw new Error('ARCHIVADO_LEASE_PERDIDO');
    return rows[0].evento;
  }

  async renovar(l: LeaseArchivado): Promise<void> {
    await this.cas(l,`lease_hasta=clock_timestamp()+interval '60 seconds'`,'LEASE_RENOVADO');
  }

  async registrarStaging(l: LeaseArchivado, ruta: string): Promise<void> {
    const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
    const calendar=new RegExp(`^documentos/\\d{4}/(0[1-9]|1[0-2])/[A-Z0-9_-]+/staging-${uuid}$`);
    const master=new RegExp(`^documentos/(OC_OS|RECEPCIONES)/[A-Z0-9]+(?:[-_][A-Z0-9]+)*/staging-${uuid}$`);
    if (!calendar.test(ruta)&&!master.test(ruta)) throw new Error('ARCHIVADO_STAGING_INVALIDO');
    // Bind staging to the actual leased reservation, never just an accepted path shape.
    const rows=await this.db.query(`UPDATE ${TABLE} SET staging_relativa=$4,actualizado_en=clock_timestamp(),
      evidencia=evidencia||jsonb_build_array(jsonb_build_object('evento','NAS_STAGING_RESERVADO','fecha',clock_timestamp(),'datos',jsonb_build_array($4::text)))
      WHERE id=$1 AND lease_token=$2 AND generacion=$3 AND trabajo_estado='PROCESANDO'
        AND lease_hasta>clock_timestamp()
        AND regexp_replace(ruta_relativa,'/[^/]+$','')=regexp_replace($4::text,'/[^/]+$','')
        AND ((split_part($4::text,'/',2) IN ('OC_OS','RECEPCIONES') AND nm_contrato
          AND split_part($4::text,'/',3)=empresa_codigo
          AND ((nm_clase='MAESTRO_OC_OS' AND split_part($4::text,'/',2)='OC_OS')
            OR (nm_clase='MAESTRO_RECEPCION' AND split_part($4::text,'/',2)='RECEPCIONES')))
          OR (split_part($4::text,'/',2) ~ '^[0-9]{4}$' AND split_part($4::text,'/',4)=empresa_codigo
            AND nm_clase='CUSTODIA_CONTABLE')) RETURNING id`,[l.id,l.token,l.generacion,ruta]);
    if(rows.length!==1)throw new Error('ARCHIVADO_STAGING_CONTEXTO_O_LEASE_INVALIDO');
  }
  async nasVerificado(l: LeaseArchivado, hash: string, bytes: number, lectura = false): Promise<void> {
    await this.cas(l,`nas_estado='VERIFICADO',nas_sha256=$4,nas_tamano_bytes=$5,
      nas_verificado_en=clock_timestamp(),nas_lectura_verificada_en=CASE WHEN $6::boolean THEN clock_timestamp() ELSE nas_lectura_verificada_en END`, 'NAS_VERIFICADO', [hash,bytes,lectura]);
  }
  async materializado(l:LeaseArchivado):Promise<void>{
    const rows=await this.db.query(`WITH owned AS(SELECT * FROM ${TABLE} WHERE id=$1 AND lease_token=$2
      AND generacion=$3 AND trabajo_estado='PROCESANDO' AND lease_hasta>clock_timestamp() FOR UPDATE),
      bound AS(UPDATE documentos.documentos_archivos f SET storage_key=a.r2_key,ruta_archivo=a.r2_key,
        metadata=coalesce(f.metadata,'{}'::jsonb)||jsonb_build_object('archivadoOrigenFisico',a.contexto->'origenFisico')
      FROM owned a WHERE f.id=a.archivo_id AND f.documento_id=a.documento_id AND f.version=a.version
        AND f.hash_sha256=a.sha256 AND f.storage_bucket=a.r2_bucket AND f.empresa_codigo=a.empresa_codigo
        AND f.cliente_destino_id=a.cliente_destino_id
        AND (f.storage_key=a.r2_key OR f.storage_key=a.contexto#>>'{origenFisico,key}') RETURNING f.id)
      UPDATE ${TABLE} a SET r2_estado='PRESENTE',actualizado_en=clock_timestamp(),
        evidencia=a.evidencia||jsonb_build_array(jsonb_build_object('evento','NOMENCLATURA_MATERIALIZADA','fecha',clock_timestamp()))
      FROM bound WHERE a.id=$1 AND a.archivo_id=bound.id RETURNING a.id`,[l.id,l.token,l.generacion]);
    if(rows.length!==1)throw new Error('ARCHIVADO_MATERIALIZACION_CAS_CONFLICT');
  }
  async observarAusencia(l: LeaseArchivado, intentoIniciado: boolean): Promise<void> {
    await this.cas(l,`r2_ausencia_observada_en=clock_timestamp(),
      r2_estado=CASE WHEN $4::boolean THEN 'ELIMINACION_INCIERTA' ELSE 'AUSENTE_OBSERVADO' END`,
      'AUSENCIA_OBSERVADA_SIN_ATRIBUIR_AUTORIA',[intentoIniciado]);
  }
  async iniciarEliminacion(l: LeaseArchivado, intento: string): Promise<void> {
    await this.cas(l,`r2_estado='ELIMINACION_INICIADA',operacion='ELIMINAR_R2',
      eliminacion_intento_id=$4,eliminacion_iniciada_en=clock_timestamp(),delete_respuesta_http=NULL,
      delete_respuesta_en=NULL,delete_request_id=NULL,delete_respuesta_intento_id=NULL,
      ausencia_intento_id=NULL,r2_ausencia_comprobada_en=NULL`, 'DELETE_INTENT', [intento]);
  }
  async autorizarEliminacion(l:LeaseArchivado,decision:Record<string,unknown>):Promise<void>{
    const rows=await this.db.query(`UPDATE ${TABLE} SET actualizado_en=clock_timestamp(),
      evidencia=evidencia||jsonb_build_array(jsonb_build_object('evento','DELETE_PRODUCCION_AUTORIZADO',
        'datos',$4::jsonb,'fecha',clock_timestamp()))
      WHERE id=$1 AND lease_token=$2 AND generacion=$3 AND trabajo_estado='PROCESANDO'
        AND lease_hasta>clock_timestamp() RETURNING id`,[l.id,l.token,l.generacion,JSON.stringify(decision)]);
    if(rows.length!==1)throw new Error('ARCHIVADO_LEASE_PERDIDO');
  }
  async respuestaDelete(l: LeaseArchivado, intento: string, http: number, requestId: string | null): Promise<void> {
    if (http < 200 || http >= 300) throw new Error('ARCHIVADO_DELETE_NO_EXITOSO');
    await this.cas(l,`delete_respuesta_intento_id=$4,delete_respuesta_http=$5,delete_request_id=$6,delete_respuesta_en=clock_timestamp()`,
      'DELETE_RESPUESTA_EXITOSA', [intento,http,requestId],intento);
  }
  async completar(l: LeaseArchivado, intento: string): Promise<void> {
    await this.cas(l,`r2_estado='ELIMINADO_ACREDITADO',ausencia_intento_id=$4,r2_ausencia_comprobada_en=statement_timestamp(),
      r2_eliminado_en=statement_timestamp(),trabajo_estado='COMPLETADO',operacion=NULL,lease_token=NULL,lease_hasta=NULL`,
      'AUSENCIA_POST_DELETE_ACREDITADA',[intento],intento);
  }
  async liberar(l: LeaseArchivado, motivo: string, incierta = false): Promise<void> {
    if (!/^[A-Z0-9_]{1,80}$/.test(motivo)) throw new Error('ARCHIVADO_ERROR_NO_SANITIZADO');
    await this.cas(l,`trabajo_estado='REINTENTABLE',operacion=NULL,lease_token=NULL,lease_hasta=NULL,
      proximo_intento=clock_timestamp()+interval '5 minutes',ultimo_error_codigo=$4,
      r2_estado=CASE WHEN $5::boolean THEN 'ELIMINACION_INCIERTA' ELSE r2_estado END`, motivo,[motivo,incierta]);
  }
  private async cas(l: LeaseArchivado, assignments: string, event: string, values: unknown[] = [], intento?: string): Promise<void> {
    // assignments/event are internal constants, never request input or raw exception text.
    const rows = await this.db.query(`UPDATE ${TABLE} SET ${assignments},actualizado_en=clock_timestamp(),
      evidencia=evidencia||jsonb_build_array(jsonb_build_object('evento','${event}','fecha',clock_timestamp(),
        'datos',$${values.length+4}::jsonb,'intentoAnterior',eliminacion_intento_id,
        'respuestaAnterior',jsonb_build_object('intentoId',delete_respuesta_intento_id,'http',delete_respuesta_http,
          'fecha',delete_respuesta_en,'requestId',delete_request_id),
        'ausenciaAnterior',jsonb_build_object('intentoId',ausencia_intento_id,'fecha',r2_ausencia_comprobada_en)))
      WHERE id=$1 AND lease_token=$2 AND generacion=$3 AND trabajo_estado='PROCESANDO'
      AND lease_hasta>clock_timestamp()${intento ? ` AND eliminacion_intento_id=$${values.length+5}::uuid` : ''} RETURNING id`,
      [l.id,l.token,l.generacion,...values,JSON.stringify(values),...(intento?[intento]:[])]);
    if (rows.length !== 1) throw new Error('ARCHIVADO_LEASE_PERDIDO');
  }
}
