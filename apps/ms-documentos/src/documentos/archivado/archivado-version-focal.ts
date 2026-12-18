import type {ArchivadoSql} from './archivado.repository';

export type ScopeVersionFocal={empresa:string;clienteId:number;expedienteId:number|null;actorId?:number;workspaceId?:number};
export type VersionFocal={f:any;original:any;principalId:number;contexto:any};

/** The existing original-version selector, without imposing current physical R2 presence. */
export async function seleccionarOriginalVersion(db:ArchivadoSql,f:any,soloR2=false):Promise<any[]>{
  return db.query(`SELECT coalesce(a.ruta_relativa,v.storage_key) AS ruta_original,v.expediente_id
    FROM documentos.documentos_archivos v LEFT JOIN documentos.archivados_documentales a
      ON a.archivo_id=v.id AND a.documento_id=v.documento_id AND a.version=v.version
        AND a.empresa_codigo=v.empresa_codigo AND a.cliente_destino_id=v.cliente_destino_id
    WHERE v.documento_id=$1 AND v.id<>$2 AND v.version=1 AND v.empresa_codigo=$3
      AND v.cliente_destino_id=$4 ${soloR2?"AND v.storage_provider='r2'":''}
      AND v.tipo_version='original'
      AND v.origen_archivo IS DISTINCT FROM 'upload_version_candidata'
      AND v.estado NOT IN ('anulado','duplicado_absorbido')
      AND (v.expediente_id IS NULL OR EXISTS(SELECT 1 FROM documentos.expedientes e WHERE e.id=v.expediente_id
        AND e.empresa_codigo=v.empresa_codigo AND e.cliente_destino_id=v.cliente_destino_id)) ORDER BY v.id ${soloR2?'':'FOR SHARE OF v NOWAIT'}`,
    [f.documento_id,f.id,f.empresa_codigo,f.cliente_destino_id]);
}

/** Caller supplies a short transaction. Institutional actor locks precede file locks.
 * A0 completes initial authorization without anchors; subsequent phases receive that
 * proof, acquire institutional anchors first, and fully reauthorize before business effects. */
export async function autorizarVersionFocal(db:ArchivadoSql,s:ScopeVersionFocal,
  documentoId:number,archivoId:number,version:number,confirmacion=false,preautorizacion?:VersionFocal):Promise<VersionFocal>{
  const fail=()=>{throw new Error('ARCHIVADO_VERSION_FOCAL_NO_AUTORIZADA');};
  if(![documentoId,archivoId,version,s.actorId,s.workspaceId,s.clienteId,s.expedienteId]
    .every(v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0)||version<=1||!s.empresa)fail();
  // A0 authorizes without guard bookkeeping and commits before the locked B/A1 phases.
  // Only the internal caller's completed A0 proof permits anchors before actor/row locks.
  if(confirmacion&&!preautorizacion)throw new Error('ARCHIVADO_VERSION_FOCAL_PREAUTORIZACION_REQUERIDA');
  if(preautorizacion){
    if(Number(preautorizacion.f.id)!==archivoId||Number(preautorizacion.f.documento_id)!==documentoId
      ||Number(preautorizacion.f.version)!==version||Number(preautorizacion.original.expediente_id)!==s.expedienteId)fail();
    await db.query('SELECT bbti_nm.nm_adquirir_anclas($1::text::jsonb)',
      [JSON.stringify([{clase:'DOCUMENTO',llave:String(documentoId),modo:confirmacion?'X':'S'}])]);
  }
  // The actor function locks and rechecks the canonical expediente/container/principal.
  // Return every principal: multiple invoices on one principal are legitimate, multiple principals are not.
  const leerPrincipales=()=>db.query<any>(`SELECT DISTINCT p.id AS principal_id
    FROM documentos.documentos_operativos_principales p
    JOIN documentos.documentos pd ON pd.id=p.documento_id
    JOIN documentos.contenedores_operativos c ON c.id=p.contenedor_operativo_id
    WHERE p.estado='activo' AND p.es_principal_activo AND p.tipo_principal IN ('OC','OS')
      AND pd.tipo_documental=p.tipo_principal AND pd.estado='confirmado' AND pd.cliente_abreviatura=c.empresa_codigo
      AND c.estado='activo'
      AND (p.documento_id=$1 OR EXISTS(SELECT 1 FROM documentos.grupos_factura g
        WHERE g.documento_operativo_principal_id=p.id AND g.estado<>'anulado'
          AND (g.factura_documento_id=$1 OR EXISTS(SELECT 1 FROM documentos.grupo_factura_documentos r
            WHERE r.grupo_factura_id=g.id AND r.documento_id=$1 AND r.estado='activo'))))`,
    [documentoId]);
  const principals=await leerPrincipales();
  if(principals.length!==1||(!Number.isSafeInteger(Number(principals[0].principal_id))||Number(principals[0].principal_id)<=0))fail();
  const principalId=Number(principals[0].principal_id);
  const contexts=await db.query<any>('SELECT bbti_nm.nm_actor_contexto($1::integer,$2::integer,$3::bigint) AS contexto',
    [s.actorId!,s.workspaceId!,principalId]);
  const contexto=contexts[0]?.contexto;
  if(contexts.length!==1||!contexto||contexto.empresa!==s.empresa||Number(contexto.clienteId)!==s.clienteId
    ||Number(contexto.expedienteId)!==s.expedienteId||Number(contexto.principalId)!==principalId)fail();
  if(preautorizacion)await db.query(`SELECT id FROM documentos.documentos WHERE id=$1
    FOR ${confirmacion?'UPDATE':'SHARE'} NOWAIT`,[documentoId]);
  const rows=await db.query<any>(`SELECT f.*,d.estado AS estado_documental,d.cliente_abreviatura AS empresa_documental,
      d.nm_contrato,d.tipo_documental,d.numero,d.serie,d.ruc_emisor,d.metadata AS documento_metadata,
      coalesce(co.destino_tamano_bytes,co.tamano_bytes,CASE WHEN f.metadata->>'tamanoBytes' ~ '^[0-9]{1,15}$' THEN (f.metadata->>'tamanoBytes')::bigint END,
        CASE WHEN f.metadata->>'size' ~ '^[0-9]{1,15}$' THEN (f.metadata->>'size')::bigint END) AS bytes,
      coalesce(co.content_type,f.metadata->>'contentType') AS documento_mime,
      (SELECT count(*) FROM documentos.archivados_documentales a WHERE a.archivo_id=f.id
        AND a.documento_id=f.documento_id AND a.version=f.version AND a.confirmado_en IS NOT NULL) AS custodias_confirmadas
    FROM documentos.documentos_archivos f JOIN documentos.documentos d ON d.id=f.documento_id
    LEFT JOIN documentos.carga_operaciones co ON co.id=f.carga_operacion_id
    WHERE f.id=$1 AND d.id=$2 AND f.version=$3 ${preautorizacion?(confirmacion?'FOR UPDATE OF f NOWAIT':'FOR SHARE OF f NOWAIT'):'FOR SHARE OF f,d NOWAIT'}`,[archivoId,documentoId,version]);
  const f=rows[0],accepted=f?.metadata?.versionado;
  if(rows.length!==1||Number(f.id)!==archivoId||Number(f.documento_id)!==documentoId||Number(f.version)!==version
    ||f.estado_documental!=='confirmado'||f.estado!=='activo'||f.empresa_documental!==s.empresa
    ||f.empresa_codigo!==s.empresa||Number(f.cliente_destino_id)!==s.clienteId
    ||(f.expediente_id!=null&&Number(f.expediente_id)!==s.expedienteId)
    ||accepted?.accion!=='AGREGADO_COMO_VERSION'||Number(accepted.documentoIdDestino)!==documentoId
    ||Number(accepted.archivoId)!==archivoId||Number(accepted.version)!==version)fail();
  const originals=await seleccionarOriginalVersion(db,f);
  if(originals.length!==1||Number(originals[0].expediente_id)!==s.expedienteId)fail();
  // Recheck association after taking the institutional context and file locks.
  const association=await db.query<any>('SELECT bbti_nm.nm_documento_en_principal($1::integer,$2::bigint) AS autorizado',
    [documentoId,principalId]);
  if(association.length!==1||association[0].autorizado!==true)fail();
  // Recheck membership after the institutional anchors and row locks (or within A0).
  const stable=await leerPrincipales();
  if(stable.length!==1||Number(stable[0].principal_id)!==principalId)fail();
  const membership=await db.query<any>('SELECT bbti_nm.nm_documento_en_principal($1::integer,$2::bigint) AS autorizado',
    [documentoId,principalId]);
  if(membership.length!==1||membership[0].autorizado!==true)fail();
  return {f,original:originals[0],principalId,contexto};
}

/** Immutable projection equality across separate durable/materialization/confirmation phases. */
export function identidadVersionFocal(v:VersionFocal):string{
  const f=v.f;
  return JSON.stringify([f.id,f.documento_id,f.version,f.empresa_codigo,Number(f.cliente_destino_id),
    f.expediente_id==null?null:Number(f.expediente_id),f.hash_sha256,Number(f.bytes),f.storage_provider,f.storage_bucket,
    f.storage_key,f.nm_contrato,f.tipo_documental,f.numero,f.serie,f.ruc_emisor,f.documento_mime,
    f.metadata?.versionado,f.metadata?.archivadoReserva??null,f.metadata?.archivadoNuevo??null,
    Number(f.custodias_confirmadas??0),
    v.original,v.principalId]);
}
