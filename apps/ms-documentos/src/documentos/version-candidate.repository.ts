import { withinPerformance } from '../common/performance/documental-performance';
import { exigirAdmisionDocumentoFinanciero } from '../documental-v2/finanzas/admision-economica';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { sql } from '@documental/database';
import { conExclusionFisica } from './archivado/archivado-exclusion';
import type { VersionDocumentalActor } from './carga-segura/http/carga-segura-http.validation';
import type { CargaSeguraStorage } from './carga-segura/carga-segura.storage';

export const VERSION_CANDIDATE_CONSUMER = 'VERSION_CANDIDATA';
export function candidateOperationId(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value))
    throw new BadRequestException('VERSION_OPERATION_ID_REQUIRED');
  return value.toLowerCase();
}
/** Tenant-authorized persisted context, never a field supplied by the upload form. */
export function expedienteVersionCandidata(snapshot:any):number|null {
  const values=[...(snapshot.expedientes??[]).map((e:any[])=>e[0]),
    ...(snapshot.groups??[]).map((g:any[])=>g[10])].filter(v=>v!==null&&v!==undefined);
  if(values.some(v=>!Number.isSafeInteger(Number(v))||Number(v)<=0))
    throw new ConflictException('VERSION_OPERATION_CONTEXT_INVALID');
  const ids=[...new Set(values.map(Number))];
  if(ids.length>1)throw new ConflictException('VERSION_OPERATION_CONTEXT_AMBIGUOUS');
  return ids[0]??null;
}
export type CandidateInput = { name: string; mime: string; bytes: number; hash: string;
  prefix: string; body: Buffer; area: string; observation: string | null; archiveEnabled?: boolean };
type Actor = VersionDocumentalActor;
type Row = Record<string, any>;
/** Repository/consumer over existing TMP transport. Does not promote TMP or confirm versions. */
export class VersionCandidateRepository {
  private readonly retained = new Set<any>();
  constructor(private readonly database: any = sql) {}
  /** Complete an old compatible NULL context inside the caller's final transaction, not a repair job.
   * Original actor/workspace, fingerprint, snapshot, operation and physical identities remain unchanged. */
  async vincularContextoConfirmacion(tx:any,file:any,actor:Pick<Actor,'actorId'|'workspaceId'|'empresaCodigo'|'clienteDestinoId'>&{requestId?:string}):Promise<void>{
    if(!file.carga_operacion_id||file.origen_archivo!=='upload_version_candidata')return;
    const rows=await tx.unsafe('SELECT * FROM documentos.carga_operaciones WHERE id=$1::bigint FOR UPDATE NOWAIT',[file.carga_operacion_id]);
    const load=rows[0],candidate=load?.metadata?.versionCandidate;
    if(rows.length!==1||load.canal_ingreso!==VERSION_CANDIDATE_CONSUMER)return;
    if(!candidate||candidate.phase!=='DELIVERED'||load.estado!=='completada'
      ||Number(load.archivo_id)!==Number(file.id)||Number(load.documento_id)!==Number(file.documento_id)
      ||Number(candidate.documentId)!==Number(file.documento_id)||load.hash_sha256!==file.hash_sha256
      ||candidate.operationId!==file.metadata?.versionCandidateOperationId
      ||Number(load.actor_id)!==Number(file.creado_por)
      ||Number(load.workspace_id)!==Number(file.workspace_id)||load.empresa_codigo!==file.empresa_codigo
      ||Number(load.cliente_destino_id)!==Number(file.cliente_destino_id)
      ||!Number.isSafeInteger(Number(load.tamano_bytes))||Number(load.tamano_bytes)<=0)
      throw new ConflictException('VERSION_OPERATION_IDENTITY_CONFLICT');
    const current=await this.context(tx,Number(file.documento_id),actor);
    if(JSON.stringify(current)!==JSON.stringify(candidate.snapshot))throw new ConflictException('VERSION_OPERATION_CONTEXT_CHANGED');
    const expediente=expedienteVersionCandidata(current);
    if((load.expediente_id!=null&&Number(load.expediente_id)!==expediente)
      ||(file.expediente_id!=null&&Number(file.expediente_id)!==expediente))
      throw new ConflictException('VERSION_OPERATION_CONTEXT_CHANGED');
    if(expediente===null)return;
    if(load.expediente_id==null){
      const event={event:'CONTEXT_CONFIRMED',expedienteId:expediente,actorId:actor.actorId,
        workspaceId:actor.workspaceId,requestId:actor.requestId??null};
      const changed=await tx.unsafe(`UPDATE documentos.carga_operaciones SET expediente_id=$2::bigint,
        metadata=jsonb_set(metadata,'{versionCandidateEvidence}',coalesce(metadata->'versionCandidateEvidence','[]'::jsonb)
          ||jsonb_build_array($8::text::jsonb)),actualizado_en=clock_timestamp()
        WHERE id=$1::bigint AND expediente_id IS NULL AND archivo_id=$3::integer AND documento_id=$4::integer
          AND hash_sha256=$5::text AND workspace_id=$6::bigint AND estado='completada'
          AND canal_ingreso='VERSION_CANDIDATA' AND metadata#>>'{versionCandidate,fence}'=$7::text RETURNING id`,
        [load.id,expediente,file.id,file.documento_id,file.hash_sha256,file.workspace_id,candidate.fence,JSON.stringify(event)]);
      if(changed.length!==1)throw new ConflictException('VERSION_OPERATION_CAS_FAILED');
    }
    if(file.expediente_id==null){
      const changed=await tx.unsafe(`UPDATE documentos.documentos_archivos SET expediente_id=$3::bigint
        WHERE id=$1::integer AND documento_id=$2::integer AND expediente_id IS NULL AND carga_operacion_id=$4::bigint
          AND hash_sha256=$5::text AND workspace_id=$6::bigint RETURNING id`,
        [file.id,file.documento_id,expediente,load.id,file.hash_sha256,file.workspace_id]);
      if(changed.length!==1)throw new ConflictException('VERSION_OPERATION_CAS_FAILED');
      file.expediente_id=expediente;
    }
  }
  private async transaction<T>(c: any, work: () => Promise<T>): Promise<T> {
    let committing = false;
    try {
      const begin = await c.unsafe('BEGIN');
      if (begin.command !== 'BEGIN') throw new Error('VERSION_BEGIN_UNCERTAIN');
      const result = await work(); committing = true;
      const commit = await c.unsafe('COMMIT');
      if (commit.command !== 'COMMIT') throw new Error('VERSION_COMMIT_UNCERTAIN');
      return result;
    } catch (error) {
      // An ambiguous COMMIT must be reconciled in a later request, never retried here.
      if (committing && !/^[0-9A-Z]{5}$/.test(String((error as any)?.code ?? ''))) this.retained.add(c);
      try { const r = await c.unsafe('ROLLBACK'); if (r.command !== 'ROLLBACK') this.retained.add(c); }
      catch { this.retained.add(c); }
      throw error;
    }
  }
  private async context(c: any, documentId: number, actor: Pick<Actor,'actorId'|'workspaceId'|'empresaCodigo'|'clienteDestinoId'>) {
    const rows = await c.unsafe(`SELECT jsonb_build_object(
      'document',jsonb_build_object('id',d.id,'type',d.tipo_documental,'state',d.estado,
        'company',d.cliente_abreviatura,'date',d.fecha_emision,'native',d.nm_contrato,'founder',d.nm_grupo_origen,
        'key',d.clave_documental,'series',d.serie,'number',d.numero,'issuer',d.ruc_emisor),
      'current',(SELECT coalesce(jsonb_agg(jsonb_build_array(f.id,f.version,f.hash_sha256) ORDER BY f.id),'[]'::jsonb)
        FROM documentos.documentos_archivos f WHERE f.documento_id=d.id AND f.es_version_actual),
      'groups',(SELECT coalesce(jsonb_agg(jsonb_build_array(g.id,g.estado,g.factura_documento_id,
        p.id,p.estado,p.es_principal_activo,co.id,co.estado,co.empresa_codigo,co.cliente_destino_id,co.expediente_v1_id,fd.fecha_emision,p.documento_id,p.tipo_principal)
        ORDER BY g.id),'[]'::jsonb) FROM documentos.grupos_factura g
        JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
        JOIN documentos.contenedores_operativos co ON co.id=p.contenedor_operativo_id
        LEFT JOIN documentos.documentos fd ON fd.id=g.factura_documento_id
        WHERE g.factura_documento_id=d.id OR EXISTS(SELECT 1 FROM documentos.grupo_factura_documentos m
          WHERE m.grupo_factura_id=g.id AND m.documento_id=d.id AND m.estado='activo')),
      'expedientes',(SELECT coalesce(jsonb_agg(jsonb_build_array(e.id,e.empresa_codigo,e.cliente_destino_id) ORDER BY e.id),'[]'::jsonb)
        FROM documentos.expediente_documentos ed JOIN documentos.expedientes e ON e.id=ed.expediente_id WHERE ed.documento_id=d.id)
      ) AS snapshot FROM documentos.documentos d
      WHERE d.id=$1 AND d.cliente_abreviatura=$2 AND d.tipo_documental<>'NOTA_INGRESO'
        AND EXISTS(SELECT 1 FROM auth.usuario_workspaces w WHERE w.id=$3 AND w.usuario_id=$4
          AND w.empresa_codigo=$2 AND w.cliente_destino_id=$5 AND w.estado='activo'
          AND (w.vigencia_desde IS NULL OR w.vigencia_desde<=current_date)
          AND (w.vigencia_hasta IS NULL OR w.vigencia_hasta>=current_date))`,
      [documentId,actor.empresaCodigo,actor.workspaceId,actor.actorId,actor.clienteDestinoId]);
    if (rows.length !== 1) throw new ForbiddenException('VERSION_OPERATION_CONTEXT_INVALID');
    const snapshot = rows[0].snapshot;
    if ((!snapshot.groups.length && !snapshot.expedientes.length) || snapshot.groups.some((g: any[]) => g[8] !== actor.empresaCodigo || Number(g[9]) !== actor.clienteDestinoId)
      || snapshot.expedientes.some((e: any[]) => e[1] !== actor.empresaCodigo || Number(e[2]) !== actor.clienteDestinoId))
      throw new ForbiddenException('VERSION_OPERATION_CONTEXT_INVALID');
    return snapshot;
  }
  private async own(c: any, documentId: number, actor: Actor, key: string, lock = false): Promise<Row | undefined> {
    const rows = await c.unsafe(`SELECT * FROM documentos.carga_operaciones WHERE operacion_tipo='tmp'
      AND canal_ingreso='VERSION_CANDIDATA' AND workspace_id=$1 AND actor_id=$2 AND empresa_codigo=$3
      AND cliente_destino_id=$4 AND idempotency_key=$5 AND metadata->'versionCandidate'->>'documentId'=$6
      ${lock ? 'FOR UPDATE' : ''}`, [actor.workspaceId,actor.actorId,actor.empresaCodigo,actor.clienteDestinoId,
      'VERSION_CANDIDATA:'+key,String(documentId)]);
    return rows[0];
  }
  async list(documentId: number, actor: Actor) {
    // No connection reservation or physical access for projection.
    await this.context(this.database,documentId,actor);
    const rows = await this.database.unsafe(`SELECT id,nombre_archivo_original,estado,metadata->'versionCandidate' AS candidate
      FROM documentos.carga_operaciones WHERE operacion_tipo='tmp' AND canal_ingreso='VERSION_CANDIDATA'
      AND workspace_id=$1 AND actor_id=$2 AND empresa_codigo=$3 AND cliente_destino_id=$4
      AND metadata->'versionCandidate'->>'documentId'=$5 AND NOT EXISTS(SELECT 1 FROM documentos.documentos_archivos f WHERE f.id=carga_operaciones.archivo_id AND f.metadata ? 'versionado') ORDER BY id DESC LIMIT 50`,
      [actor.workspaceId,actor.actorId,actor.empresaCodigo,actor.clienteDestinoId,String(documentId)]);
    return rows.map((r: any) => ({ operationId:r.candidate.operationId, nombre:r.nombre_archivo_original,
      estado:r.estado, phase:r.candidate.phase, archivoId:r.candidate.result?.archivoId ?? null }));
  }
  private fingerprint(documentId:number,actor:Actor,input:CandidateInput) {
    return createHash('sha256').update(JSON.stringify([documentId,actor.actorId,actor.workspaceId,
      actor.empresaCodigo,actor.clienteDestinoId,input.name,input.mime,input.bytes,input.hash,input.prefix,
      input.area,input.observation,Boolean(input.archiveEnabled)])).digest('hex');
  }
  private async completed(c:any,row:Row,documentId:number,actor:Actor,key:string) {
    await this.context(c,documentId,actor);
    const [file] = await c.unsafe('SELECT id,documento_id,version,es_version_actual,metadata,storage_key,storage_provider,hash_sha256,carga_operacion_id FROM documentos.documentos_archivos WHERE id=$1 AND documento_id=$2',
      [row.metadata.versionCandidate.result.archivoId,documentId]);
    if (!file) throw new ConflictException('VERSION_OPERATION_RESULT_MISSING');
    if (Number(file.carga_operacion_id)!==Number(row.id) || file.hash_sha256!==row.hash_sha256
      || file.metadata?.versionCandidateOperationId!==key) throw new ConflictException('VERSION_OPERATION_RESULT_INCOMPATIBLE');
    return {...row.metadata.versionCandidate.result,storageKey:file.storage_key,storageProvider:file.storage_provider,
      recuperada:true,candidataConfirmada:Boolean(file.metadata?.versionado),version:file.version,
      esVersionActual:file.es_version_actual,operationId:key};
  }
  async run(documentId: number, actor: Actor, operation: unknown, storage: CargaSeguraStorage,
    account: string, bucket: string, input?: CandidateInput) {
    if (!Number.isSafeInteger(documentId) || documentId<=0) throw new BadRequestException('DOCUMENTO_ID_INVALIDO');
    const key = candidateOperationId(operation);
    if (!account || !bucket || !storage.conSesionFisica || !storage.verificarUploadNm) throw new Error('VERSION_STORAGE_REQUIRED');
    if (this.retained.size) {
      // Read positive persisted completion before refusing further writes on an uncertain session.
      const known = await this.own(this.database,documentId,actor,key);
      if (known?.metadata?.versionCandidate?.result) {
        if (input && this.fingerprint(documentId,actor,input)!==known.payload_fingerprint)
          throw new ConflictException('VERSION_OPERATION_FINGERPRINT_CONFLICT');
        return this.completed(this.database,known,documentId,actor,key);
      }
      throw new ConflictException('VERSION_SESSION_UNCERTAIN');
    }
    const c = await this.database.reserve(); let locked = false; let primaryError: unknown;
    const lockKey = `version-candidate:${actor.workspaceId}:${actor.empresaCodigo}:${key}`;
    try {
      const [guard] = await c.unsafe('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS locked',[lockKey]);
      if (!guard?.locked) throw new ConflictException('VERSION_OPERATION_BUSY'); locked = true;
      let row = await this.own(c,documentId,actor,key);
      if (!row) {
        if (!input) throw new ConflictException('VERSION_OPERATION_NOT_FOUND');
        row = await this.transaction(c,async()=>{
          const snapshot = await this.context(c,documentId,actor);
          const expedienteId=expedienteVersionCandidata(snapshot);
          const fingerprint = this.fingerprint(documentId,actor,input);
          const fence = randomUUID(), physical = randomUUID(), storageKey = input.prefix+physical+'__'+input.name;
          const metadata = { versionCandidateEvidence:[{event:'RESERVED',requestId:actor.requestId??null,actorId:actor.actorId,at:new Date().toISOString()}], integration:{consumer:VERSION_CANDIDATE_CONSUMER,identity:key}, versionCandidate:{schemaVersion:1,
            operationId:key,documentId,snapshot,fence,attempt:1,phase:'PRE_PUT',area:input.area,observation:input.observation,archiveEnabled:Boolean(input.archiveEnabled)} };
          const rows = await c.unsafe(`INSERT INTO documentos.carga_operaciones(operacion_tipo,workspace_id,empresa_codigo,
            cliente_destino_id,actor_id,idempotency_key,payload_fingerprint,fingerprint_version,request_id,correlation_id,
            canal_ingreso,nombre_archivo_original,content_type,tamano_bytes,hash_sha256,storage_provider,storage_bucket,storage_key,expira_en,metadata,expediente_id)
            VALUES('tmp',$1,$2,$3,$4,$5,$6,'version-candidate-v1',$7,$8,'VERSION_CANDIDATA',$9,$10,$11,$12,'r2',$13,$14,
              now()+interval '24 hours',$15::jsonb,$16::bigint) RETURNING *`, [actor.workspaceId,actor.empresaCodigo,actor.clienteDestinoId,
            actor.actorId,'VERSION_CANDIDATA:'+key,fingerprint,actor.requestId??null,actor.correlationId??null,input.name,input.mime,
            input.bytes,input.hash,bucket,storageKey,JSON.stringify(metadata),expedienteId]);
          return rows[0];
        });
      }
      const current = row!; const candidate = current.metadata.versionCandidate;
      const expedienteId=expedienteVersionCandidata(candidate.snapshot);
      if(current.expediente_id!=null&&Number(current.expediente_id)!==expedienteId)
        throw new ConflictException('VERSION_OPERATION_CONTEXT_CHANGED');
      if (current.storage_provider !== 'r2' || current.storage_bucket !== bucket)
        throw new ConflictException('VERSION_OPERATION_STORAGE_CHANGED');
      if (input) {
        const fingerprint = this.fingerprint(documentId,actor,input);
        if (fingerprint !== current.payload_fingerprint) throw new ConflictException('VERSION_OPERATION_FINGERPRINT_CONFLICT');
      }
      await this.context(c,documentId,actor); // Auth always revalidated, including a completed replay.
      if (candidate.result) return this.completed(c,current,documentId,actor,key);
      if (candidate.phase === 'PRE_PUT' && !input) throw new ConflictException('VERSION_OPERATION_REQUIRES_ORIGINAL_CONTENT');
      if (!['PRE_PUT','PUT_STARTED'].includes(candidate.phase)) throw new ConflictException('VERSION_OPERATION_STATE_INVALID');
      if (JSON.stringify(await this.context(c,documentId,actor)) !== JSON.stringify(candidate.snapshot))
        throw new ConflictException('VERSION_OPERATION_CONTEXT_CHANGED');
      return await storage.conSesionFisica(c,bucket,[current.storage_key],async()=>{
        if (candidate.phase === 'PRE_PUT') {
          await this.transaction(c,async()=>{
            const updated = await c.unsafe(`UPDATE documentos.carga_operaciones SET metadata=jsonb_set(metadata,
              '{versionCandidate,phase}','"PUT_STARTED"'::jsonb) || jsonb_build_object('versionCandidateEvidence',
              coalesce(metadata->'versionCandidateEvidence','[]'::jsonb)||jsonb_build_array(jsonb_build_object(
                'event','PUT_STARTED','requestId',$3::text,'at',clock_timestamp()))),actualizado_en=now()
              WHERE id=$1 AND estado='iniciada' AND metadata->'versionCandidate'->>'phase'='PRE_PUT'
                AND metadata->'versionCandidate'->>'fence'=$2 RETURNING id`,[current.id,candidate.fence,actor.requestId??null]);
            if (updated.length !== 1) throw new ConflictException('VERSION_OPERATION_CAS_FAILED');
          });
          // A failure after this fence never dispatches another PUT for this operation.
          await withinPerformance('io.r2.initial_candidate_put',()=>storage.putObject({provider:'r2',bucket,key:current.storage_key,body:input!.body,
            contentType:current.content_type,hashSha256:current.hash_sha256,operationIdentity:`version-candidate:${current.id}:${candidate.fence}`}),{bytes:Number(current.tamano_bytes)});
        }
        // Positive byte proof only; a 404 or uncertain request stays fenced, with no PUT retry.
        await storage.verificarUploadNm!({provider:'r2',bucket,key:current.storage_key,
          operationIdentity:`version-candidate:${current.id}:${candidate.fence}`,hashSha256:current.hash_sha256,tamanoBytes:Number(current.tamano_bytes)});
        return this.transaction(c,async()=>{
          const latest = await this.own(c,documentId,actor,key,true);
          const finalIdentity = latest?.metadata?.versionCandidate;
          if (!latest || !finalIdentity || finalIdentity.fence !== candidate.fence
            || finalIdentity.phase !== 'PUT_STARTED' || finalIdentity.attempt !== candidate.attempt
            || finalIdentity.operationId !== key || finalIdentity.documentId !== documentId
            || latest.storage_key !== current.storage_key || latest.storage_bucket !== current.storage_bucket
            || latest.hash_sha256 !== current.hash_sha256 || Number(latest.tamano_bytes) !== Number(current.tamano_bytes)
            || latest.payload_fingerprint !== current.payload_fingerprint
            || JSON.stringify(finalIdentity.snapshot) !== JSON.stringify(candidate.snapshot) || latest.archivo_id)
            throw new ConflictException('VERSION_OPERATION_CAS_FAILED');
          await c.unsafe(`SELECT bbti_nm.nm_adquirir_anclas(jsonb_build_array(
            jsonb_build_object('clase','DOCUMENTO','llave',$1::text,'modo','X')))`,[String(documentId)]);
          if (JSON.stringify(await this.context(c,documentId,actor)) !== JSON.stringify(candidate.snapshot))
            throw new ConflictException('VERSION_OPERATION_CONTEXT_CHANGED');
          await exigirAdmisionDocumentoFinanciero(c,documentId,candidate.snapshot.document.type);
          const files = await c.unsafe(`INSERT INTO documentos.documentos_archivos(documento_id,nombre_archivo,ruta_archivo,
            hash_sha256,tipo_version,area_origen,estado,origen_archivo,observacion,metadata,storage_provider,storage_bucket,
            storage_key,public_url,version,es_version_actual,workspace_id,empresa_codigo,cliente_destino_id,creado_por,carga_operacion_id,expediente_id)
            VALUES($1,$2,$3,$4,NULL,$5,'subido','upload_version_candidata',$6,$7::jsonb,'r2',$8,$3,NULL,1,false,$9,$10,$11,$12,$13,$14::bigint) RETURNING id`,
            [documentId,current.nombre_archivo_original,current.storage_key,current.hash_sha256,candidate.area,candidate.observation,
              JSON.stringify({origen:'UPLOAD_VERSION_CANDIDATA',...(candidate.archiveEnabled?{archivadoNuevo:true,contentType:current.content_type,
                tamanoBytes:Number(current.tamano_bytes)}:{}),documentoIdDestino:documentId,empresaCodigo:actor.empresaCodigo,
                versionCandidateOperationId:key}),bucket,actor.workspaceId,actor.empresaCodigo,actor.clienteDestinoId,actor.actorId,current.id,
              expedienteVersionCandidata(candidate.snapshot)]);
          const result = {ok:true,documentoId:documentId,archivoId:Number(files[0].id),storageProvider:'r2',
            storageKey:current.storage_key,esVersionActual:false,operationId:key};
          const done = await c.unsafe(`UPDATE documentos.carga_operaciones SET estado='completada',requiere_reconciliacion=false,
            expediente_id=$7::bigint,
            almacenada_en=coalesce(almacenada_en,now()),completada_en=now(),documento_id=$2,archivo_id=$3,
            destino_storage_provider=storage_provider,destino_storage_bucket=storage_bucket,destino_storage_key=storage_key,
            destino_hash_sha256=hash_sha256,destino_tamano_bytes=tamano_bytes,promovida_en=now(),actualizado_en=now(),
            metadata=jsonb_set(jsonb_set(jsonb_set(metadata,'{versionCandidate,result}',$4::jsonb),
              '{versionCandidate,phase}','"DELIVERED"'::jsonb),'{integration,completed}','true'::jsonb)
              || jsonb_build_object('versionCandidateEvidence',coalesce(metadata->'versionCandidateEvidence','[]'::jsonb)
                || jsonb_build_array(jsonb_build_object('event','CANDIDATE_DELIVERED','requestId',$6::text,'at',clock_timestamp())))
            WHERE id=$1 AND archivo_id IS NULL AND metadata->'versionCandidate'->>'fence'=$5 RETURNING id`,
            [current.id,documentId,result.archivoId,JSON.stringify(result),candidate.fence,actor.requestId??null,expedienteId]);
          if (done.length !== 1) throw new ConflictException('VERSION_OPERATION_CAS_FAILED');
          return result;
        });
      });
    } catch (error) { primaryError=error; throw error; } finally {
      if (!this.retained.has(c)) {
        try { if (locked) { const [r] = await c.unsafe('SELECT pg_advisory_unlock(hashtextextended($1,0)) AS unlocked',[lockKey]);
          if (r?.unlocked !== true) { this.retained.add(c); throw new Error('VERSION_UNLOCK_UNCERTAIN'); } } }
        catch (error) { this.retained.add(c); if (!primaryError) throw error; }
        finally { if (!this.retained.has(c)) c.release(); }
      }
    }
  }
}
