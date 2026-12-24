import { autorizarVersionFocal, identidadVersionFocal } from './archivado-version-focal';
import { performanceEvent } from '../../common/performance/documental-performance';
import { idArchivadoDevAdmitido } from './archivado-seguridad';
import { mimeArchivadoDesdeContenido, extensionArchivadoDesdeMime } from './archivado-nomenclatura';
import { configuracionNas, origenPublicoArchivado } from './archivado-configuracion';
import { ArchivadoPostcommit, type ActorArchivadoPostcommit } from './archivado-postcommit';
import { ArchivadoDocumentalService } from './archivado-documental.service';
import { conExclusionFisica } from './archivado-exclusion';
import { Injectable, Inject, ServiceUnavailableException, UnauthorizedException, ForbiddenException, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import { sql } from '@documental/database';
import { NatsSubjects } from '@documental/shared';
import { NATS_CLIENT } from '../../nats/nats-client.provider';
import { lstatSync, readFileSync } from 'node:fs';
import { R2CargaSeguraStorage } from '../carga-segura/carga-segura.storage';
import { ArchivadoRepository, type ArchivadoRow, type ArchivadoSql } from './archivado.repository';
import { ArchivadoMoveService, transferirContenidoNas, type ContenidoArchivado, type ResultadoMove } from './archivado-move.service';
import { ArchivadoR2Adapter } from './archivado-r2.adapter';
import { ArchivadoSmbAdapter } from './archivado-smb.adapter';
import { ArchivadoPreviewToken } from './archivado-preview-token';
import { politicaDeleteProduccion, identidadDeletePermitida } from './archivado-delete-policy';
type Exacta={id:number;archivoId:number;documentoId:number;version:number;autorizado?:boolean};
export type ReservaPendienteExacta={reservaId:number;archivoId:number;documentoId:number;empresa:string;clienteId:number;expedienteId:number|null};
// Current PO storage-deletion authorization; not the ordinary archive eligibility rule.
export const RECUPERACION_DEV_554_555:ReadonlyArray<ReservaPendienteExacta>=Object.freeze([
  Object.freeze({reservaId:3,archivoId:554,documentoId:549,empresa:'BBTEC',clienteId:1,expedienteId:6}),
  Object.freeze({reservaId:4,archivoId:555,documentoId:550,empresa:'BBTEC',clienteId:1,expedienteId:6}),
]);
type Scope={empresa:string;clienteId:number;expedienteId:number|null;actorId?:number;workspaceId?:number};
@Injectable()
export class ArchivadoRuntimeService {
  constructor(private readonly config:ConfigService,private readonly storage:R2CargaSeguraStorage,
    @Inject(NATS_CLIENT) private readonly nats:ClientProxy, @Optional() private readonly documental?:ArchivadoDocumentalService,
    @Optional() private readonly postcommit?:ArchivadoPostcommit) {}
  onModuleInit(){ this.postcommit?.conectar((ids,archivos,actores)=>this.procesarDocumentosConfirmados(ids,archivos,actores)); }
  /** CSV identity is its import row; no fictional accounting associations. */
  async archivarImportacionCsv(input:{origen:'EXPEDIENTES_IMPORTACION';importacionId:string;
    solicitudId:string;empresaCodigo:string;cuenta:string;bucket:string;storageKey:string;
    sha256:string;tamanoBytes:number;workspaceId?:number;clienteDestinoId?:number;usuarioId?:number},
    persistir?:(evento:string,datos:Record<string,unknown>,db:ArchivadoSql)=>Promise<void>){
    this.requireEnabled();
    if(!this.automaticoHabilitado())throw new Error('ARCHIVADO_AUTOMATICO_NO_HABILITADO');
    const cuenta=this.config.get<string>('R2_ACCOUNT_ID')||this.config.get<string>('CLOUDFLARE_ACCOUNT_ID');
    const bucket=this.config.get<string>('R2_BUCKET')||this.config.get<string>('R2_BUCKET_NAME')||this.config.get<string>('STORAGE_R2_BUCKET');
    if(input.origen!=='EXPEDIENTES_IMPORTACION'||input.cuenta!==cuenta||input.bucket!==bucket
      ||!/^[1-9]\d*$/.test(input.importacionId)||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(input.solicitudId)
      ||!/^[0-9a-f]{64}$/.test(input.sha256)||!Number.isSafeInteger(input.tamanoBytes)||input.tamanoBytes<=0)
      throw new Error('ARCHIVADO_IMPORTACION_IDENTIDAD_INVALIDA');
    const destino=configuracionNas(this.config),nas=this.nas();
    const row:ContenidoArchivado={origen:input.origen,importacion_id:input.importacionId,
      solicitud_id:input.solicitudId,empresa_codigo:input.empresaCodigo,r2_cuenta:input.cuenta,
      r2_bucket:input.bucket,r2_key:input.storageKey,ruta_relativa:input.storageKey,
      nas_destino:destino.destino,sha256:input.sha256,tamano_bytes:String(input.tamanoBytes)};
    // Validate CSV-only scope before any network read, even when NAS was verified earlier.
    const route=/^documentos\/((?!0000)\d{4})\/(0[1-9]|1[0-2])\/([A-Z0-9_-]{1,20})\/CENTROS_COSTO\/CENTROS_COSTO_\1\2(0[1-9]|[12]\d|3[01])_\d{9}\.csv$/.exec(input.storageKey);
    if(!route||route[3]!==input.empresaCodigo||!Number.isFinite(Date.parse(`${route[1]}-${route[2]}-${route[4]}T00:00:00Z`))
      ||new Date(`${route[1]}-${route[2]}-${route[4]}T00:00:00Z`).toISOString().slice(0,10)!==`${route[1]}-${route[2]}-${route[4]}`)
      throw new Error('ARCHIVADO_IMPORTACION_RUTA_INVALIDA');
    const client=this.storage.getArchivadoClient();
    if(destino.production){const endpoint=await client.config.endpoint?.();
      if(!endpoint||endpoint.protocol!=='https:'||endpoint.hostname!==`${cuenta}.r2.cloudflarestorage.com`)throw new Error('ARCHIVADO_R2_ENDPOINT_NO_ACREDITADO');}
    const r2=new ArchivadoR2Adapter(client,input.cuenta,input.bucket,undefined,{exclusionRequerida:true});
    await r2.acreditarProveedor();
    const connection=await sql.reserve();
    try{return await conExclusionFisica(connection,input.cuenta,input.bucket,input.storageKey,async()=>{
      const rows=await connection`SELECT * FROM documentos.expedientes_importaciones
        WHERE id=${input.importacionId}::bigint AND solicitud_id=${input.solicitudId}::uuid
          AND empresa_codigo=${input.empresaCodigo} AND estado_importacion='confirmada'
          AND confirmado_en IS NOT NULL AND r2_verificado_en IS NOT NULL
          AND r2_cuenta=${input.cuenta} AND r2_bucket=${input.bucket} AND storage_key=${input.storageKey}
          AND sha256=${input.sha256} AND tamano_bytes=${input.tamanoBytes}::bigint`;
      const saved=rows[0];
      if(rows.length!==1||input.workspaceId!==undefined&&Number(saved.workspace_id)!==input.workspaceId
        ||input.clienteDestinoId!==undefined&&Number(saved.cliente_destino_id)!==input.clienteDestinoId
        ||input.usuarioId!==undefined&&Number(saved.usuario_id)!==input.usuarioId)
        throw new Error('ARCHIVADO_IMPORTACION_NO_CONFIRMADA');
      const db:ArchivadoSql={query:async<T>(q:string,v:unknown[])=>await connection.unsafe(q,v as any[]) as T[]};
      const proofData={...input,nasDestino:destino.destino};
      await transferirContenidoNas(row,r2,nas,async()=>{},async()=>{},saved.nas_estado==='verificado');
      const proof=await nas.verificar(row);
      if(proof.sha256!==row.sha256||proof.bytes!==input.tamanoBytes)throw new Error('ARCHIVADO_INTEGRIDAD_NO_COINCIDE');
      const event=async(name:string,data:Record<string,unknown>)=>{if(!persistir)throw new Error('IMPORTACION_NAS_AUDITORIA_REQUERIDA');await persistir(name,{...proofData,...data},db);};
      if(saved.nas_estado!=='verificado'&&persistir)await event('NAS_VERIFICADO',{nasSha256:proof.sha256,nasTamanoBytes:proof.bytes});
      // Separate, opt-in CSV authorization. Accounting DELETE flags/policies have no effect here.
      const enabled=()=>this.config.get<string>('R2_NAS_EXPEDIENTES_CSV_DELETE_ENABLED')==='true'
        &&['development','production'].includes(this.config.get<string>('NODE_ENV')??'')
        &&[input.workspaceId,input.clienteDestinoId,input.usuarioId].every(v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0);
      if(!enabled()||!persistir||saved.r2_estado==='eliminado')return proofData;
      const head=await r2.comprobar(row);
      const intento=saved.r2_delete_intento_id;
      if(intento){
        if(head==='AUSENTE'&&saved.r2_delete_respuesta_http>=200&&saved.r2_delete_respuesta_http<300)
          await event('DELETE_AUSENCIA',{intentoId:intento});
        else await event('DELETE_INCIERTO',{intentoId:intento,error:'IMPORTACION_NAS_DELETE_INCIERTO'});
        return proofData;
      }
      if(head==='AUSENTE'){await event('R2_AUSENCIA_OBSERVADA',{error:'IMPORTACION_NAS_AUSENCIA_SIN_AUTORIA'});return proofData;}
      const r2Proof=await r2.verificarParaEliminar(row);
      if(!saved.r2_etag||r2Proof.etag!==saved.r2_etag)throw new Error('ARCHIVADO_R2_OBJETO_SUSTITUIDO');
      if(!enabled())return proofData;
      const intentoId=(await import('node:crypto')).randomUUID();
      await event('DELETE_INTENT',{intentoId,etag:r2Proof.etag,autorizacion:{variable:'R2_NAS_EXPEDIENTES_CSV_DELETE_ENABLED',habilitada:true,entorno:this.config.get<string>('NODE_ENV')}});
      try{
        const response=await r2.eliminarExacto(row);
        await event('DELETE_RESPUESTA',{intentoId,http:response.http,requestId:response.requestId});
        if(await r2.comprobar(row)!=='AUSENTE')throw new Error('IMPORTACION_NAS_AUSENCIA_NO_CONFIRMADA');
        await event('DELETE_AUSENCIA',{intentoId});
      }catch(error){
        await event('DELETE_INCIERTO',{intentoId,error:'IMPORTACION_NAS_DELETE_INCIERTO'});
        throw error;
      }
      return proofData;
    });}finally{connection.release();}
  }
  private automaticoHabilitado(){return this.habilitado() && this.config.get<string>('R2_NAS_AUTO_ENABLED')==='true';}
  private permitidos(key='R2_NAS_DEV_ALLOWED_FILE_IDS'):number[]{
    return String(this.config.get<string>(key)??'').split(',')
      .filter(v=>/^[1-9]\d*$/.test(v)).map(Number).filter(Number.isSafeInteger);
  }
  private contextoDevPermitido(row:any):boolean{
    // Institutional relations in nuevoAutorizado remain authoritative; DEV dynamic mode is explicit.
    if(this.config.get<string>('R2_NAS_DEV_DYNAMIC_CONTEXTS')==='true')return true;
    const raw=this.config.get<string>('R2_NAS_DEV_CONTEXTS');
    if(raw!==undefined){
      try{
        const pairs=JSON.parse(raw);
        return Array.isArray(pairs)&&pairs.length>0&&pairs.every(p=>p&&typeof p.empresa==='string'&&/^[A-Z0-9_-]+$/.test(p.empresa)
          &&Number.isSafeInteger(p.clienteId)&&p.clienteId>0)
          &&pairs.some(p=>p.empresa===row.empresa_codigo&&p.clienteId===Number(row.cliente_destino_id));
      }catch{return false;}
    }
    // Compatibility only for one unambiguous legacy pair, never a Cartesian product.
    const empresas=String(this.config.get<string>('R2_NAS_DEV_EMPRESAS')??'').split(',').map(s=>s.trim()).filter(Boolean);
    const clientes=this.permitidos('R2_NAS_DEV_CLIENTE_IDS');
    return empresas.length===1&&clientes.length===1&&empresas[0]===row.empresa_codigo&&clientes[0]===Number(row.cliente_destino_id);
  }
  private async nuevoAutorizado(row:any):Promise<boolean>{
    const production=this.config.get<string>('NODE_ENV')==='production';
    const enabled=this.config.get<string>(production?'R2_NAS_NEW_DOCUMENTS_ENABLED':'R2_NAS_DEV_NEW_DOCUMENTS_ENABLED')==='true';
    if(!enabled)return false;
    if(!production && (this.config.get<string>('NODE_ENV')!=='development'||this.config.get<string>('R2_NAS_DESTINATION')!=='SYNOLOGY_DEV'
      ||!this.contextoDevPermitido(row)))return false;
    const from=this.config.get<string>('R2_NAS_ACTIVATION_FROM');
    if(!from||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(from)||!Number.isFinite(Date.parse(from)))return false;
    // One persisted identity watermark for the next DEV acceptance, not a per-file allowlist.
    const configuredFloor=this.config.get<string>('R2_NAS_DEV_ACCEPTANCE_MIN_FILE_ID');
    if(!production&&this.config.get<string>('R2_NAS_DEV_DELETE_NEW_CONFIRMED')==='true'&&!configuredFloor)return false;
    const floor=production?'1':(configuredFloor??'1');
    if(!/^[1-9]\d*$/.test(floor)||!Number.isSafeInteger(Number(floor))||Number(row.archivo_id)<Number(floor))return false;
    const cargaFloor=production?undefined:this.config.get<string>('R2_NAS_DEV_ACCEPTANCE_MIN_CARGA_ID');
    if(!idArchivadoDevAdmitido(null,cargaFloor,true))return false;
    const cargaMin=cargaFloor===undefined?null:Number(cargaFloor);
    const matches=await sql`SELECT f.id FROM documentos.documentos_archivos f
      JOIN documentos.documentos d ON d.id=f.documento_id
      LEFT JOIN documentos.expedientes e ON e.id=f.expediente_id
      WHERE f.id=${row.archivo_id} AND f.documento_id=${row.documento_id} AND f.version=${row.version}
        AND f.metadata->>'archivadoNuevo'='true' AND f.creado_en>=${from}::timestamptz
        AND f.id>=${Number(floor)}
        AND (${cargaMin}::bigint IS NULL OR f.carga_operacion_id IS NULL OR f.carga_operacion_id>=${cargaMin})
        AND d.estado='confirmado' AND f.empresa_codigo=${row.empresa_codigo} AND f.cliente_destino_id=${row.cliente_destino_id}
        AND ((e.id IS NOT NULL AND e.empresa_codigo=f.empresa_codigo AND e.cliente_destino_id=f.cliente_destino_id)
          OR (f.expediente_id IS NULL AND EXISTS(SELECT 1 FROM documentos.documentos_operativos_principales p
            JOIN documentos.contenedores_operativos c ON c.id=p.contenedor_operativo_id
            JOIN documentos.documentos pd ON pd.id=p.documento_id
            WHERE p.tipo_principal='ORDEN_PAGO' AND p.estado='activo' AND p.es_principal_activo=true
              AND c.estado='activo' AND c.expediente_v1_id IS NULL
              AND c.empresa_codigo=f.empresa_codigo AND c.cliente_destino_id=f.cliente_destino_id
              AND (pd.id=d.id OR EXISTS(SELECT 1 FROM documentos.grupos_factura g
                JOIN documentos.grupo_factura_documentos r ON r.grupo_factura_id=g.id
                WHERE g.documento_operativo_principal_id=p.id AND g.estado<>'anulado' AND r.estado='activo' AND r.documento_id=d.id)))))`;
    return matches.length===1&&Number(matches[0].id)===Number(row.archivo_id);
  }
  private async permitido(row:any):Promise<boolean>{
    if(this.config.get<string>('NODE_ENV')!=='production'&&[546,552,553].includes(Number(row.archivo_id)))return false;
    if(this.config.get<string>('NODE_ENV')==='development'
      &&!idArchivadoDevAdmitido(row.id,this.config.get<string>('R2_NAS_DEV_ACCEPTANCE_MIN_RESERVA_ID')))return false;
    // Explicit legacy IDs never bypass age, confirmation or tenant identity.
    return this.nuevoAutorizado(row);
  }
  async recuperarPendientesExactosDev(expected:ReservaPendienteExacta[]){
    return this.recuperarPendientesExactos(expected,false);
  }
  /** Internal institutional entry only: no public DELETE endpoint and no broad selector. */
  async recuperarPendientesExactosProduccion(expected:ReservaPendienteExacta[]){
    return this.recuperarPendientesExactos(expected,true);
  }
  private async recuperarPendientesExactos(expected:ReservaPendienteExacta[],production:boolean){
    this.requireEnabled();
    if((production?!politicaDeleteProduccion(this.config):
       this.config.get<string>('NODE_ENV')!=='development'||this.config.get<string>('R2_NAS_DESTINATION')!=='SYNOLOGY_DEV')
      ||!expected.length||expected.length>20)throw new ForbiddenException('ARCHIVADO_RECUPERACION_DEV_INVALIDA');
    const ids=new Set<number>(),ready:any[]=[];
    // Validate the complete batch before any claim/storage operation.
    for(const e of expected){
      if(![e.reservaId,e.archivoId,e.documentoId,e.clienteId].every(v=>Number.isSafeInteger(v)&&v>0)
        ||(e.expedienteId!==null&&(!Number.isSafeInteger(e.expedienteId)||e.expedienteId<=0))
        ||!/^[A-Z0-9_-]+$/.test(e.empresa)||(!production&&[546,552,553].includes(e.archivoId))||ids.has(e.reservaId))
        throw new ForbiddenException('ARCHIVADO_RECUPERACION_IDENTIDAD_INVALIDA');
      ids.add(e.reservaId);
      const rows=await sql.unsafe(`SELECT a.* FROM documentos.archivados_documentales a
        JOIN documentos.documentos_archivos f ON f.id=a.archivo_id AND f.documento_id=a.documento_id AND f.version=a.version
        JOIN documentos.documentos d ON d.id=a.documento_id
        WHERE a.id=$1 AND a.archivo_id=$2 AND a.documento_id=$3 AND a.empresa_codigo=$4 AND a.cliente_destino_id=$5
          AND a.expediente_id IS NOT DISTINCT FROM $6::bigint AND a.confirmado_en IS NOT NULL AND d.estado='confirmado'
          AND f.empresa_codigo=a.empresa_codigo AND f.cliente_destino_id=a.cliente_destino_id
          AND f.metadata->>'archivadoNuevo'='true' AND f.storage_bucket=a.r2_bucket AND f.storage_key=a.r2_key
          AND f.hash_sha256=a.sha256`,[e.reservaId,e.archivoId,e.documentoId,e.empresa,e.clienteId,e.expedienteId]);
      const row=rows[0];
      if(rows.length!==1||Number(row.id)!==e.reservaId||Number(row.archivo_id)!==e.archivoId||Number(row.documento_id)!==e.documentoId
        ||row.empresa_codigo!==e.empresa||Number(row.cliente_destino_id)!==e.clienteId
        ||(row.expediente_id==null?null:Number(row.expediente_id))!==e.expedienteId
        ||!await this.permitido(row)||row.r2_key!==row.ruta_relativa||row.contexto?.modo==='NUEVO_TARDIO'
        ||row.contexto?.origenFisico||(!production&&row.contexto?.origenMaterializacion))
        throw new ForbiddenException('ARCHIVADO_RECUPERACION_NO_ACREDITADA');
      ready.push({e,row});
    }
    if(production)for(const {e,row} of ready){
      if(!await this.eliminacionProduccionAutorizada({empresa:e.empresa,clienteId:e.clienteId,expedienteId:e.expedienteId},
        {id:e.reservaId,archivoId:e.archivoId,documentoId:e.documentoId,version:Number(row.version),autorizado:true}))
        throw new ForbiddenException('ARCHIVADO_RECUPERACION_PRODUCCION_NO_AUTORIZADA');
    }
    const results:any[]=[];
    for(const {e,row} of ready){
      if(row.r2_estado==='ELIMINADO_ACREDITADO'&&row.trabajo_estado==='COMPLETADO'&&row.nas_estado==='VERIFICADO'){
        results.push({reservaId:e.reservaId,archivoId:e.archivoId,resultados:['SIN_TRABAJO']});continue;
      }
      try{
        const result=await this.procesarContexto({empresa:e.empresa,clienteId:e.clienteId,expedienteId:e.expedienteId},
          {id:e.reservaId,archivoId:e.archivoId,documentoId:e.documentoId,version:Number(row.version),autorizado:true});
        results.push({reservaId:e.reservaId,archivoId:e.archivoId,resultados:result.resultados});
      }catch(error){
        if(error instanceof Error)Object.assign(error,{resultadosParciales:results});
        throw error;
      }
    }
    return results;
  }
  async procesarDocumentosConfirmados(ids:number[],archivoIds:number[]=[],actores:ActorArchivadoPostcommit[]=[]):Promise<void>{
    if(!this.automaticoHabilitado())return;
    const focales=actores.filter(a=>a.modalidadDespacho==='ARCHIVO_EXACTO');
    if(focales.length&&(
      !ids.length||!archivoIds.length
      ||ids.some(v=>!Number.isSafeInteger(v)||v<=0)
      ||archivoIds.some(v=>!Number.isSafeInteger(v)||v<=0)))
      throw new Error('ARCHIVADO_POSTCOMMIT_ALCANCE_FOCAL_INCOMPATIBLE');
    const documentos=[...new Set(ids)].filter(v=>Number.isSafeInteger(v)&&v>0);
    const archivos=[...new Set(archivoIds)].filter(v=>Number.isSafeInteger(v)&&v>0);
    if(!documentos.length||!archivos.length)return;
    if(focales.length){
      if(focales.length!==actores.length
        ||focales.length!==archivos.length
        ||new Set(focales.map(a=>a.archivoId)).size!==archivos.length
        ||documentos.some(id=>!focales.some(a=>a.documentoId===id))
        ||focales.some(a=>!documentos.includes(a.documentoId)
          ||!archivos.includes(a.archivoId)
          ||!Number.isSafeInteger(a.actorId)||a.actorId<=0
          ||!Number.isSafeInteger(a.workspaceId)||Number(a.workspaceId)<=0
          ||!Array.isArray(a.distribucionIds)
          ||!a.distribucionIds.length
          ||a.distribucionIds.some(id=>typeof id!=='string'
            ||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))))
        throw new Error('ARCHIVADO_POSTCOMMIT_ALCANCE_FOCAL_INCOMPATIBLE');
      const autorizadas=await this.autorizarDistribucionesFocales(focales);
      await this.despacharDistribucionesFocales(autorizadas);
      return;
    }
    const rows=await sql.unsafe(`SELECT a.* FROM documentos.archivados_documentales a
      JOIN documentos.documentos_archivos f ON f.id=a.archivo_id AND f.documento_id=a.documento_id AND f.version=a.version
      JOIN documentos.documentos d ON d.id=a.documento_id
      WHERE a.documento_id=ANY($1::integer[]) AND a.archivo_id=ANY($2::integer[]) AND a.confirmado_en IS NOT NULL
        AND d.estado='confirmado' AND f.metadata->>'archivadoNuevo'='true'
        AND (${this.config.get<string>('NODE_ENV')==='production'}::boolean OR a.archivo_id NOT IN(546,552,553)) AND a.r2_estado<>'ELIMINADO_ACREDITADO'
        AND f.empresa_codigo=a.empresa_codigo AND f.cliente_destino_id=a.cliente_destino_id`,[documentos,archivos]);
    for(const row of rows){
      if(!await this.permitido(row))continue;
      try{await this.procesarContexto({empresa:row.empresa_codigo,clienteId:Number(row.cliente_destino_id),
        expedienteId:row.expediente_id==null?null:Number(row.expediente_id)},
        {id:Number(row.id),archivoId:Number(row.archivo_id),documentoId:Number(row.documento_id),version:Number(row.version),autorizado:true});}
      catch{/* persistent reservation records failure; the domain commit is never rolled back */}
    }
    await this.planificarDistribucionesConfirmadas(documentos,actores);
  }

  /**
   * Authorize the complete focal batch before any P3/P5 physical work.
   * These snapshots do not replace institutional executor revalidation.
   */
  private async autorizarDistribucionesFocales(
    actores:ActorArchivadoPostcommit[],
    repo=new ArchivadoRepository(this.db())
  ){
    const autorizadas:Array<
      {id:string;actor:ActorArchivadoPostcommit}
      & Awaited<ReturnType<ArchivadoRepository['leerDistribucionFocalAutorizada']>>
    >=[];
    const identidades=new Map<string,number>();
    for(const actor of actores){
      for(const id of new Set((actor.distribucionIds??[]).map(v=>v.toLowerCase()))){
        const anterior=identidades.get(id);
        if(anterior!==undefined&&anterior!==actor.archivoId)
          throw new Error('NM_DISTRIBUCION_FOCAL_IDENTIDAD_INCOMPATIBLE');
        identidades.set(id,actor.archivoId);
        const acreditada=await repo.leerDistribucionFocalAutorizada(
          id,actor.actorId,actor.workspaceId!,
          actor.documentoId,actor.archivoId);
        autorizadas.push({id,actor,...acreditada});
      }
    }
    return autorizadas;
  }

  /** Dispatch committed obligations without reconstructing the accounting group. */
  private async despacharDistribucionesFocales(
    autorizadas:Awaited<ReturnType<ArchivadoRuntimeService['autorizarDistribucionesFocales']>>
  ){
    type Obligacion=typeof autorizadas[number];
    const reservas=new Map<string,Obligacion[]>();

    // Validate and group the complete authorized batch before physical work.
    for(const obligacion of autorizadas){
      const {origen,distribucion,actor}=obligacion;
      const reserva=origen.reserva_id;
      const id=Number(origen.id);
      const archivoId=Number(origen.archivo_id);
      const documentoId=Number(origen.documento_id);
      const version=Number(origen.version);
      const clienteId=Number(distribucion.cliente_destino_id);
      const expedienteId=Number(distribucion.expediente_id);

      if(typeof reserva!=='string'||!reserva.length
        ||![id,archivoId,documentoId,version,clienteId,expedienteId]
          .every(v=>Number.isSafeInteger(v)&&v>0)
        ||archivoId!==actor.archivoId
        ||documentoId!==actor.documentoId
        ||typeof distribucion.deseada!=='boolean')
        throw new Error('NM_DESPACHO_FOCAL_IDENTIDAD_NO_ACREDITADA');

      const grupo=reservas.get(reserva)??[];
      const anterior=grupo[0]?.origen;
      if(anterior&&(
        String(anterior.id)!==String(origen.id)
        ||anterior.archivo_id!==origen.archivo_id
        ||anterior.documento_id!==origen.documento_id
        ||anterior.version!==origen.version
        ||anterior.empresa_codigo!==origen.empresa_codigo
        ||String(anterior.cliente_destino_id)!==String(origen.cliente_destino_id)
        ||String(anterior.expediente_id)!==String(origen.expediente_id)
        ||anterior.nas_destino!==origen.nas_destino
        ||anterior.ruta_relativa!==origen.ruta_relativa
        ||anterior.sha256!==origen.sha256
        ||String(anterior.tamano_bytes)!==String(origen.tamano_bytes)))
        throw new Error('NM_DESPACHO_FOCAL_RESERVA_INCOMPATIBLE');

      grupo.push(obligacion);
      reservas.set(reserva,grupo);
    }

    for(const obligaciones of reservas.values()){
      // D10: inactive P5 obligations do not trigger independent P3 custody.
      const activa=obligaciones.find(o=>o.distribucion.deseada===true);
      if(activa){
        const {origen,distribucion,actor}=activa;
        const scope:Scope={
          empresa:distribucion.empresa_codigo,
          clienteId:Number(distribucion.cliente_destino_id),
          expedienteId:Number(distribucion.expediente_id),
          actorId:actor.actorId,
          workspaceId:actor.workspaceId
        };
        const exacta:Exacta={
          id:Number(origen.id),
          archivoId:Number(origen.archivo_id),
          documentoId:Number(origen.documento_id),
          version:Number(origen.version),
          autorizado:true
        };
        try{
          // D12: contextual P5 authorization never bypasses P3 admission.
          if(await this.permitido(origen)){
            // D9: exact institutional custody without expediente summary.
            const executor=await this.construirEjecutor(scope,exacta);
            // D11: normal returns, including SIN_TRABAJO, do not prove
            // NAS availability. P5 retains its institutional revalidation.
            await executor.procesarReservaExacta(
              exacta.id,exacta.archivoId,exacta.documentoId,
              scope.empresa,scope.clienteId,scope.expedienteId,exacta.version
            );
          }
        }catch(error){
          performanceEvent('physical.dispatch.failed',{outcome:'ERROR'});
          // Preserve durable obligations; do not dispatch this failed group.
          continue;
        }
      }

      for(const {id,distribucion,actor} of obligaciones){
        try{
          // DIRECTA, COPIA, COMPLETADO and inactive obligations retain
          // their institutional evaluation and physical revalidation.
          await this.procesarDistribucionScoped({
            empresa:distribucion.empresa_codigo,
            clienteId:Number(distribucion.cliente_destino_id),
            expedienteId:Number(distribucion.expediente_id),
            actorId:actor.actorId,
            workspaceId:actor.workspaceId
          },id);
        }catch(error){
          performanceEvent('physical.dispatch.failed',{outcome:'ERROR'});
          // The committed obligation remains recoverable.
        }
      }
    }
  }
  private async planificarDistribucionesConfirmadas(documentos:number[],actores:ActorArchivadoPostcommit[]){
    const seen=new Set<string>();
    for(const actor of actores){
      if(!documentos.includes(actor.documentoId)||!Number.isSafeInteger(actor.actorId)||actor.actorId<=0)continue;
      const groups=await sql.unsafe(`SELECT g.id,co.empresa_codigo,co.cliente_destino_id,co.expediente_v1_id,min(w.id)::integer AS workspace
        FROM documentos.grupos_factura g JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
        JOIN documentos.contenedores_operativos co ON co.id=p.contenedor_operativo_id
        JOIN auth.usuario_workspaces w ON w.usuario_id=$2::integer AND w.empresa_codigo=co.empresa_codigo
          AND w.cliente_destino_id=co.cliente_destino_id AND w.estado='activo'
        JOIN core.sistemas sistema ON sistema.id=w.sistema_id AND sistema.codigo='DOCUMENTAL' AND sistema.estado='activo'
        WHERE g.estado<>'anulado' AND p.estado='activo' AND p.es_principal_activo AND p.tipo_principal IN ('OC','OS') AND co.estado='activo'
          AND bbti_nm.nm_fase_efectiva(g.origen_obligacion,g.nm_fase,g.factura_documento_id)='CON_FACTURA'
          AND ($3::integer IS NULL OR w.id=$3::integer)
          AND (w.vigencia_desde IS NULL OR w.vigencia_desde<=current_date) AND (w.vigencia_hasta IS NULL OR w.vigencia_hasta>=current_date)
          AND (p.documento_id=$1::integer OR g.factura_documento_id=$1::integer
            OR EXISTS(SELECT 1 FROM documentos.grupo_factura_documentos m WHERE m.grupo_factura_id=g.id AND m.documento_id=$1::integer AND m.estado='activo')
            OR EXISTS(SELECT 1 FROM documentos.grupo_factura_documentos m JOIN documentos.documento_relaciones r ON r.documento_origen_id=m.documento_id
              WHERE m.grupo_factura_id=g.id AND m.estado='activo' AND m.tipo_relacion='adjunto_guia'
                AND r.tipo_relacion='guia_ni_oc_os' AND r.nm_activa AND r.nm_principal_id=p.id AND r.documento_destino_id=$1::integer))
        GROUP BY g.id,co.empresa_codigo,co.cliente_destino_id,co.expediente_v1_id ORDER BY g.id`,[actor.documentoId,actor.actorId,actor.workspaceId??null]);
      for(const g of groups){
        const key=g.id+':'+actor.actorId+':'+g.workspace;if(seen.has(key))continue;seen.add(key);
        const scope:Scope={empresa:g.empresa_codigo,clienteId:Number(g.cliente_destino_id),expedienteId:Number(g.expediente_v1_id),actorId:actor.actorId,workspaceId:Number(g.workspace)};
        try{
          const ids=await sql.begin(async tx=>{
            await tx.unsafe('SET LOCAL jit=off');
            const repo=new ArchivadoRepository({query:async<T>(q:string,v:unknown[])=>await tx.unsafe(q,v as any[]) as T[]});
            return repo.planificarGrupoNm(Number(g.id),actor.actorId,Number(g.workspace));
          });
          for(const id of ids)await this.procesarDistribucionScoped(scope,id);
        }catch(error){
          // Domain commit is already durable. Preserve a sanitized retry reason in the existing audit log.
          const code=/^NM_[A-Z_]+$/.test((error as Error)?.message??'')?(error as Error).message:'NM_DISTRIBUCION_POSTCOMMIT_PENDIENTE';
          await sql`INSERT INTO core.auditoria_eventos(workspace_id,usuario_id,empresa_codigo,modulo,entidad,entidad_id,accion,descripcion,despues)
            VALUES(${Number(g.workspace)}::integer,${actor.actorId}::integer,${g.empresa_codigo},'documentos','grupo_factura',${String(g.id)},
              'NM_DISTRIBUCION_POSTCOMMIT_PENDIENTE','Distribución pendiente de regularización',
              ${JSON.stringify({grupoFacturaId:Number(g.id),documentoId:actor.documentoId,actorEfectivoId:actor.actorId,codigo:code})}::jsonb)`;
        }
      }
    }
  }

  habilitado(){return this.config.get<string>('R2_NAS_ARCHIVE_ENABLED')==='true';}
  visorHabilitado(){return this.config.get<string>('R2_NAS_VIEWER_ENABLED')==='true';}
  private requireViewerEnabled(){
    if(!this.visorHabilitado())throw new ServiceUnavailableException('ARCHIVADO_VISOR_NO_HABILITADO');
  }
  private requireEnabled(){if(!this.habilitado())throw new ServiceUnavailableException('ARCHIVADO_NO_HABILITADO');}
  private db():ArchivadoSql{return{query:async<T>(q:string,v:unknown[])=>await sql.unsafe(q,v as any[]) as T[]};}
  private tokens(){return new ArchivadoPreviewToken(this.config.get<string>('R2_NAS_PREVIEW_SECRET')??'');}
  /** Internal OCR reader: custody/auth are resolved by OcrSourceResolver, never a preview ticket. */
  leerContenidoOcr(row:ArchivadoRow,maxBytes:number){return this.nas().leerContenido(row,maxBytes);}
  private nas(){
    const file=this.config.get<string>('R2_NAS_SMB_AUTH_FILE');
    if(!file)throw new ServiceUnavailableException('ARCHIVADO_NAS_AUTH_NO_CONFIGURADA');
    const destino=configuracionNas(this.config);
    return new ArchivadoSmbAdapter({...destino,
      authFile:(()=>{
        const info=lstatSync(file);
        if(!info.isFile()||(info.mode&0o077)!==0
          || (typeof process.getuid==='function' && info.uid!==process.getuid()))
          throw new Error('ARCHIVADO_NAS_AUTH_PERMISOS');
        if(info.size<=0||info.size>4096)throw new Error('ARCHIVADO_NAS_AUTH_FORMATO');
        const first=readFileSync(file,'utf8').split(/\r?\n/,1)[0];
        const user=/^\s*username\s*=\s*(.*?)\s*$/i.exec(first)?.[1];
        if(user!==destino.usuario)throw new Error('ARCHIVADO_NAS_AUTH_IDENTIDAD');
        return file;
      })()});
  }
  private async scope(expedienteId:number,authorization?:string,escritura=false):Promise<Scope>{
    if(!Number.isSafeInteger(expedienteId)||expedienteId<=0)throw new ForbiddenException('ARCHIVADO_CONTEXTO_INVALIDO');
    if(!authorization?.startsWith('Bearer '))throw new UnauthorizedException('Token requerido');
    const auth:any=await firstValueFrom(this.nats.send(NatsSubjects.AuthValidateToken,{token:authorization.slice(7).trim()}).pipe(timeout(10000)));
    if(!auth?.valid)throw new UnauthorizedException('Token inválido');
    const p=auth.payload,empresa=String(p?.empresa??p?.empresaCodigo??'').trim().toUpperCase(),clienteId=Number(p?.clienteDestinoId);
    if(p?.sistema!=='DOCUMENTAL'||!Number.isSafeInteger(clienteId)||clienteId<=0||!empresa
      ||(escritura && (!Array.isArray(p?.permisos?.actions)||!p.permisos.actions.some((v:string)=>['documentos.confirmar_ocr','ocr.confirmar'].includes(v)))))
      throw new ForbiddenException('ARCHIVADO_PERMISO_REQUERIDO');
    const rows=await sql`SELECT id FROM documentos.expedientes WHERE id=${expedienteId} AND empresa_codigo=${empresa} AND cliente_destino_id=${clienteId}`;
    if(rows.length!==1)throw new ForbiddenException('ARCHIVADO_CONTEXTO_NO_AUTORIZADO');
    return{empresa,clienteId,expedienteId,actorId:Number(p.sub),workspaceId:Number(p.workspaceId)};
  }
  async resumen(expedienteId:number,authorization?:string){this.requireViewerEnabled();const s=await this.scope(expedienteId,authorization);return this.resumenScope(s);}
  private async resumenScope(s:Scope){
    const rows=await sql`SELECT nas_estado,r2_estado,trabajo_estado,count(*)::integer AS cantidad
      FROM documentos.archivados_documentales WHERE empresa_codigo=${s.empresa} AND cliente_destino_id=${s.clienteId}
      AND expediente_id IS NOT DISTINCT FROM ${s.expedienteId}::bigint AND confirmado_en IS NOT NULL GROUP BY nas_estado,r2_estado,trabajo_estado`;
    const bloqueos=await sql`SELECT coalesce(f.metadata->>'archivadoBloqueo',co.metadata->>'archivadoBloqueo') AS motivo,count(*)::integer AS cantidad
      FROM documentos.documentos_archivos f JOIN documentos.documentos d ON d.id=f.documento_id
      LEFT JOIN documentos.carga_operaciones co ON co.id=f.carga_operacion_id
      WHERE f.empresa_codigo=${s.empresa} AND f.cliente_destino_id=${s.clienteId} AND f.expediente_id IS NOT DISTINCT FROM ${s.expedienteId}::bigint
      AND d.estado='confirmado' AND coalesce(f.metadata->>'archivadoBloqueo',co.metadata->>'archivadoBloqueo') IS NOT NULL
      GROUP BY coalesce(f.metadata->>'archivadoBloqueo',co.metadata->>'archivadoBloqueo')`;
    return{expedienteId:s.expedienteId,estados:rows,bloqueosNomenclatura:bloqueos};
  }
  /** Recover native planning/destinations from durable domain rows, never from an historical backlog. */
  private async recuperarDistribucionesNm(s:Scope){
    const cutoff=this.config.get<string>('R2_NAS_ACTIVATION_FROM');
    if(!cutoff||!Number.isFinite(Date.parse(cutoff)))return {recuperadas:0,estado:'NM_CORTE_NO_CONFIGURADO'};
    const rows=await sql.unsafe(`SELECT DISTINCT a.documento_id,a.archivo_id,
        coalesce($4::integer,a.solicitado_por) AS actor_id
      FROM documentos.archivados_documentales a JOIN documentos.documentos_archivos f ON f.id=a.archivo_id
      JOIN documentos.documentos d ON d.id=a.documento_id AND d.estado='confirmado'
      JOIN documentos.grupos_factura g ON g.estado<>'anulado'
      JOIN documentos.documentos factura ON factura.id=g.factura_documento_id AND factura.estado='confirmado'
      LEFT JOIN bbti_nm.distribuciones_documentales distrib ON distrib.grupo_factura_id=g.id AND distrib.archivo_id=a.archivo_id
        AND distrib.periodo_anio=extract(year FROM factura.fecha_emision)::integer
        AND distrib.periodo_mes=extract(month FROM factura.fecha_emision)::integer AND distrib.nas_destino=a.nas_destino
      WHERE a.nm_contrato AND a.confirmado_en IS NOT NULL AND a.confirmado_en>=$5::timestamptz
        AND a.empresa_codigo=$1 AND a.cliente_destino_id=$2 AND a.expediente_id IS NOT DISTINCT FROM $3::bigint
        AND f.documento_id=a.documento_id AND f.version=a.version AND f.hash_sha256=a.sha256
        AND f.metadata->>'archivadoNuevo'='true'
        AND (distrib.id IS NULL OR (distrib.modalidad='COPIA' AND distrib.deseada AND distrib.trabajo_estado<>'COMPLETADO'))
        AND jsonb_array_length(bbti_nm.nm_justificaciones(g.id,a.documento_id,
          extract(year FROM factura.fecha_emision)::integer,extract(month FROM factura.fecha_emision)::integer))>0
      ORDER BY a.documento_id,a.archivo_id LIMIT 100`,[s.empresa,s.clienteId,s.expedienteId,s.actorId??null,cutoff]);
    let recuperadas=0;
    for(const row of rows){
      if(!Number.isSafeInteger(Number(row.actor_id))||Number(row.actor_id)<=0)continue;
      const actor=Number(row.actor_id);
      const workspaces=await sql.unsafe(`SELECT w.id FROM auth.usuario_workspaces w JOIN core.sistemas sistema ON sistema.id=w.sistema_id
        WHERE w.usuario_id=$1 AND w.empresa_codigo=$2 AND w.cliente_destino_id=$3 AND w.estado='activo'
          AND sistema.codigo='DOCUMENTAL' AND sistema.estado='activo' AND ($4::integer IS NULL OR w.id=$4)
          AND (w.vigencia_desde IS NULL OR w.vigencia_desde<=current_date) AND (w.vigencia_hasta IS NULL OR w.vigencia_hasta>=current_date)
        ORDER BY w.id LIMIT 1`,[actor,s.empresa,s.clienteId,s.workspaceId??null]);
      if(!workspaces.length)continue;
      const workspaceId=Number(workspaces[0].id);
      const ids=await sql.begin(async tx=>{
        await tx.unsafe('SET LOCAL jit=off');
        return new ArchivadoRepository({query:async<T>(q:string,v:unknown[])=>await tx.unsafe(q,v as any[]) as T[]})
          .planificarDocumentoNm(Number(row.documento_id),actor,workspaceId);
      });
      for(const id of new Set(ids)){await this.procesarDistribucionScoped({...s,actorId:actor,workspaceId},id);recuperadas++;}
    }
    return {recuperadas};
  }

  /**
   * Recover existing durable P5 obligations for one exact file.
   * Empty discovery is not proof that planning is unnecessary.
   * No group planning or broad custody sweep is performed here.
   */
  private async recuperarCustodiaFocalExistente(
    s:Scope,documentoId:number,archivoId:number,version:number
  ){
    const expedienteId=s.expedienteId;
    if(expedienteId===null
      ||![documentoId,archivoId,version,s.actorId,s.workspaceId,
      s.clienteId,expedienteId]
      .every(v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0)
      ||typeof s.empresa!=='string'||!s.empresa.trim())
      throw new Error('NM_RECUPERACION_FOCAL_CONTEXTO_INVALIDO');

    const repo=new ArchivadoRepository(this.db());

    const ids=await repo.descubrirDistribucionesFocales(
      documentoId,archivoId,version,
      s.empresa,s.clienteId,expedienteId
    );

    if(!ids.length)
      return {estado:'SIN_DISTRIBUCIONES_DESCUBIERTAS' as const,
        obligaciones:0};

    const actor:ActorArchivadoPostcommit={
      documentoId,archivoId,
      actorId:s.actorId!,
      workspaceId:s.workspaceId!,
      modalidadDespacho:'ARCHIVO_EXACTO',
      distribucionIds:ids
    };

    const autorizadas=await this.autorizarDistribucionesFocales([actor]);

    // Reconcile discovery with the authorized identity before dispatch.
    if(autorizadas.length!==ids.length
      ||autorizadas.some(o=>
        Number(o.origen.version)!==version
        ||o.origen.empresa_codigo!==s.empresa
        ||Number(o.origen.cliente_destino_id)!==s.clienteId
        ||Number(o.origen.expediente_id)!==expedienteId))
      throw new Error('NM_RECUPERACION_FOCAL_IDENTIDAD_INCOMPATIBLE');

    await this.despacharDistribucionesFocales(autorizadas);

    // Dispatch evaluation is not a certification of NAS availability.
    return {estado:'DESPACHO_EVALUADO' as const,
      obligaciones:ids.length};
  }

  /**
   * Reconcile missing obligations for an already confirmed exact P3.
   * All durable planning and P4 authorization share one transaction.
   * No physical dispatch is performed by this method.
   */
  private async reconciliarCustodiaFocalExistente(
    s:Scope,documentoId:number,archivoId:number,version:number
  ){
    const expedienteId=s.expedienteId;
    if(expedienteId===null
      ||![documentoId,archivoId,version,s.actorId,s.workspaceId,
        s.clienteId,expedienteId]
        .every(v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0)
      ||typeof s.empresa!=='string'||!s.empresa.trim())
      throw new Error('NM_RECUPERACION_FOCAL_CONTEXTO_INVALIDO');

    return sql.begin(async tx=>{
      await tx.unsafe('SET LOCAL jit=off');

      const db:ArchivadoSql={
        query:async<T>(q:string,v:unknown[])=>
          await tx.unsafe(q,v as any[]) as T[]
      };

      return this.reconciliarCustodiaFocalEnTransaccion(
        db,s,documentoId,archivoId,version
      );
    });
  }

  /**
   * Shared focal reconciliation using the caller's transaction.
   * Does not open a transaction or dispatch physical work.
   */
  private async reconciliarCustodiaFocalEnTransaccion(
    db:ArchivadoSql,s:Scope,
    documentoId:number,archivoId:number,version:number
  ){
    const expedienteId=s.expedienteId;
    if(expedienteId===null
      ||![documentoId,archivoId,version,s.actorId,s.workspaceId,
        s.clienteId,expedienteId]
        .every(v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0)
      ||typeof s.empresa!=='string'||!s.empresa.trim())
      throw new Error('NM_RECUPERACION_FOCAL_CONTEXTO_INVALIDO');

    const repo=new ArchivadoRepository(db);


    // Case B requires an existing confirmed P3 with exact ownership.
    const custodia=await db.query<{id:string}>(`
      SELECT a.id
      FROM documentos.archivados_documentales a
      JOIN documentos.documentos_archivos f
        ON f.id=a.archivo_id
        AND f.documento_id=a.documento_id
        AND f.version=a.version
      JOIN documentos.documentos doc ON doc.id=a.documento_id
      JOIN bbti_nm.destinos_fisicos_documentales po
        ON po.id=a.reserva_id
        AND po.propietario_tipo='ARCHIVADO'
        AND po.archivado_propietario=a.reserva_id
        AND po.distribucion_propietario IS NULL
        AND po.nas_destino=a.nas_destino
        AND po.ruta_original=a.ruta_relativa
        AND po.sha256=a.sha256
        AND po.tamano_bytes=a.tamano_bytes
      WHERE a.documento_id=$1::integer
        AND a.archivo_id=$2::integer
        AND a.version=$3::integer
        AND a.empresa_codigo=$4::text
        AND a.cliente_destino_id=$5::integer
        AND a.expediente_id=$6::bigint
        AND a.confirmado_en IS NOT NULL
        AND doc.estado='confirmado'
        AND doc.cliente_abreviatura=a.empresa_codigo
        AND f.empresa_codigo=a.empresa_codigo
        AND f.cliente_destino_id=a.cliente_destino_id
        AND f.expediente_id=a.expediente_id
        AND f.hash_sha256=a.sha256`,
      [documentoId,archivoId,version,
        s.empresa,s.clienteId,expedienteId]);

    if(custodia.length!==1)
      throw new Error('NM_RECUPERACION_FOCAL_P3_NO_ACREDITADO');

    const descubrir=()=>repo.descubrirDistribucionesFocales(
      documentoId,archivoId,version,
      s.empresa,s.clienteId,expedienteId
    );

    const existentes=await descubrir();

    const acreditar=async(ids:string[])=>{
      const actor:ActorArchivadoPostcommit={
        documentoId,archivoId,
        actorId:s.actorId!,
        workspaceId:s.workspaceId!,
        modalidadDespacho:'ARCHIVO_EXACTO',
        distribucionIds:ids
      };

      const autorizadas=await this.autorizarDistribucionesFocales(
        [actor],repo
      );

      if(autorizadas.length!==ids.length
        ||autorizadas.some(o=>
          Number(o.origen.id)!==Number(custodia[0].id)
          ||Number(o.origen.version)!==version
          ||o.origen.empresa_codigo!==s.empresa
          ||Number(o.origen.cliente_destino_id)!==s.clienteId
          ||Number(o.origen.expediente_id)!==expedienteId))
        throw new Error('NM_RECUPERACION_FOCAL_IDENTIDAD_INCOMPATIBLE');

      return autorizadas;
    };

    // Reject incompatible existing ownership before creating anything.
    if(existentes.length)await acreditar(existentes);

    // Reconcile even when some durable obligations already exist.
    const planificadas=await repo.planificarDocumentoNm(
      documentoId,s.actorId!,s.workspaceId!,archivoId,
      'RECONCILIAR_FALTANTES'
    );

    const persistidas=await descubrir();
    const ids=[...new Set(
      [...existentes,...planificadas,...persistidas]
        .map(id=>id.toLowerCase())
    )].sort();

    // Every returned obligation must be visible in this transaction.
    const durables=new Set(persistidas);
    if(ids.some(id=>!durables.has(id)))
      throw new Error('NM_RECUPERACION_FOCAL_P5_NO_DURABLE');

    // Absence is not proof of legitimate non-eligibility.
    if(!ids.length)
      throw new Error('NM_RECUPERACION_FOCAL_ELEGIBILIDAD_NO_ACREDITADA');

    const autorizadas=await acreditar(ids);

    return {
      estado:'OBLIGACIONES_RECONCILIADAS' as const,
      obligaciones:ids.length,
      autorizadas
    };
  }

  /** Internal integration only: no endpoint is exposed by this implementation. */
  private async confirmarVersionAceptadaFocal(expedienteId:number,documentoId:number,archivoId:number,
    version:number,authorization?:string){
    this.requireEnabled();
    const s=await this.scope(expedienteId,authorization,true);
    if(!this.documental||!this.postcommit)throw new Error('ARCHIVADO_RECONCILIACION_FOCAL_REQUERIDA');
    const db=(tx:{unsafe:(q:string,v:any[])=>PromiseLike<any[]>}):ArchivadoSql=>({
      query:async<T>(q:string,v:unknown[])=>await tx.unsafe(q,v) as T[]
    });
    return this.documental.conConfirmacion(async()=>{
      const proof=await sql.begin(async tx=>{
        await tx.unsafe('SET LOCAL jit=off');
        return autorizarVersionFocal(db(tx),s,documentoId,archivoId,version);
      });
      const identity=identidadVersionFocal(proof);
      const revalidar=async(tx:{unsafe:(q:string,v:any[])=>PromiseLike<any[]>},confirmacion=false)=>{
        const current=await autorizarVersionFocal(db(tx),s,documentoId,archivoId,version,confirmacion,proof);
        if(identidadVersionFocal(current)!==identity)throw new Error('ARCHIVADO_VERSION_FOCAL_CONTEXTO_CAMBIO');
      };
      return this.documental!.conMaterializacionVersionFocal(proof,
        {actorId:s.actorId!,workspaceId:s.workspaceId!},revalidar,
        plan=>sql.begin(async tx=>{
          await tx.unsafe('SET LOCAL jit=off');
          await revalidar(tx,true);
          // The original-context CAS is permitted only after authorization under institutional locks.
          if(proof.f.expediente_id==null){
            const rows=await tx.unsafe(`UPDATE documentos.documentos_archivos SET expediente_id=$2::bigint
              WHERE id=$1 AND documento_id=$3 AND version=$4 AND empresa_codigo=$5 AND cliente_destino_id=$6
                AND expediente_id IS NULL RETURNING id`,[archivoId,expedienteId,documentoId,version,s.empresa,s.clienteId]);
            if(rows.length!==1)throw new Error('ARCHIVADO_VERSION_CONTEXTO_CAS');
          }
          // Existing confirmed custody is authoritative even after R2 removal/provider changes.
          // Reconciliation rechecks exact P3/P4 ownership; no ordinary admission/materialization hook.
          if(Number(proof.f.custodias_confirmadas)===1){
            const result=await this.reconciliarCustodiaFocalEnTransaccion(db(tx),s,documentoId,archivoId,version);
            this.postcommit!.registrar(documentoId,archivoId,{actorId:s.actorId!,workspaceId:s.workspaceId!,
              modalidadDespacho:'ARCHIVO_EXACTO',distribucionIds:result.autorizadas.map(o=>o.id)});
            return {estado:'CONFIRMACION_FOCAL_DURABLE' as const,documentoId,archivoId,version,obligaciones:result.obligaciones};
          }
          if(plan)await this.documental!.aplicarMaterializacionVersionFocal(tx,plan);
          const transaction=db(tx);
          let obligaciones=0;
          await this.documental!.registrarDocumentoConfirmado(tx,documentoId,s.actorId!,
            'REGULARIZACION_VERSION_FOCAL',archivoId,s.workspaceId!, 'ARCHIVO_EXACTO','ARCHIVO_EXACTO',
            async(doc,file,v)=>{
              const result=await this.reconciliarCustodiaFocalEnTransaccion(transaction,s,doc,file,v);
              obligaciones=result.obligaciones;
              return result.autorizadas.map(o=>o.id);
            },true);
          return {estado:'CONFIRMACION_FOCAL_DURABLE' as const,documentoId,archivoId,version,obligaciones};
        }));
    });
  }

  async regularizar(expedienteId:number,authorization?:string){
    this.requireEnabled();
    const s=await this.scope(expedienteId,authorization,true);
    if(this.documental)await sql.begin(async tx=>{
      const docs=await tx<{id:number}[]>`SELECT d.id FROM documentos.documentos d JOIN documentos.documentos_archivos f ON f.documento_id=d.id
        WHERE d.estado='confirmado' AND f.empresa_codigo=${s.empresa} AND f.cliente_destino_id=${s.clienteId}
          AND f.expediente_id IS NOT DISTINCT FROM ${s.expedienteId}::bigint AND f.storage_provider='r2'
          AND f.metadata->>'archivadoNuevo'='true'
          AND (${this.config.get<string>('NODE_ENV')==='production'}::boolean OR f.id NOT IN(546,552,553))
          AND NOT EXISTS(SELECT 1 FROM documentos.archivados_documentales a WHERE a.archivo_id=f.id)
        GROUP BY d.id ORDER BY min(f.metadata->>'archivadoIntentadoEn') NULLS FIRST,d.id LIMIT 20`;
      for(const d of docs)await this.documental!.registrarDocumentoConfirmado(tx,Number(d.id),null,'REGULARIZACION_MANUAL');
    });
    const custodia=await this.procesarContexto(s);
    const distribuciones=await this.recuperarDistribucionesNm(s);
    return {custodia,distribuciones};
  }
  async alGuardar(documentoIds:number[],archivoIds:number[]){return this.procesarDocumentosConfirmados(documentoIds,archivoIds);}
  /** Existing operational invocation may call this method; no cron/timer is created. */
  async ejecutarDiario(){this.requireEnabled();const scopes=await sql<Scope[]>`SELECT DISTINCT empresa_codigo AS empresa,cliente_destino_id AS "clienteId",expediente_id AS "expedienteId"
    FROM documentos.archivados_documentales a WHERE confirmado_en IS NOT NULL AND (trabajo_estado<>'COMPLETADO' OR nm_contrato AND EXISTS(
      SELECT 1 FROM documentos.grupos_factura g JOIN documentos.documentos factura ON factura.id=g.factura_documento_id AND factura.estado='confirmado'
      WHERE g.estado<>'anulado' AND jsonb_array_length(bbti_nm.nm_justificaciones(g.id,a.documento_id,
        extract(year FROM factura.fecha_emision)::integer,extract(month FROM factura.fecha_emision)::integer))>0
        AND NOT EXISTS(SELECT 1 FROM bbti_nm.distribuciones_documentales d WHERE d.archivo_id=a.archivo_id AND d.grupo_factura_id=g.id
          AND d.periodo_anio=extract(year FROM factura.fecha_emision)::integer AND d.periodo_mes=extract(month FROM factura.fecha_emision)::integer
          AND d.nas_destino=a.nas_destino AND (d.modalidad='DIRECTA' OR d.trabajo_estado='COMPLETADO' OR NOT d.deseada))))
      ORDER BY empresa_codigo,cliente_destino_id,expediente_id LIMIT 100`;
    for(const s of scopes){await this.procesarContexto(s);await this.recuperarDistribucionesNm(s);}return{contextos:scopes.length};}
  async procesarReservaExactaDev():Promise<ResultadoMove>{
    throw new ForbiddenException('ARCHIVADO_FOCAL_546_CERRADO');
  }

  private eliminacionDevAutorizada(s:Scope,exacta?:Exacta):boolean{
    const floor=this.config.get<string>('R2_NAS_DEV_ACCEPTANCE_MIN_FILE_ID');
    const newRun=!!floor&&/^[1-9]\d*$/.test(floor)&&Number.isSafeInteger(Number(floor))
      &&!!exacta&&exacta.archivoId>=Number(floor);
    return !!exacta&&exacta.autorizado===true
      &&![546,552,553].includes(exacta.archivoId)
      &&(this.config.get<string>('R2_NAS_DEV_DELETE_NEW_CONFIRMED')==='true'&&newRun
        ||(RECUPERACION_DEV_554_555.some(e=>e.reservaId===exacta.id&&e.archivoId===exacta.archivoId&&e.documentoId===exacta.documentoId
          &&e.empresa===s.empresa&&e.clienteId===s.clienteId&&e.expedienteId===s.expedienteId)
          &&this.permitidos('R2_NAS_DEV_DELETE_FILE_IDS').includes(exacta.archivoId)))
      &&this.config.get<string>('NODE_ENV')==='development'
      &&this.config.get<string>('R2_NAS_DESTINATION')==='SYNOLOGY_DEV'
      &&this.config.get<string>('R2_NAS_VIEWER_ACCEPTED')==='true'
      &&this.config.get<string>('R2_NAS_DEV_DELETE_ENABLED')==='true';
  }

  private async eliminacionProduccionAutorizada(s:Scope,exacta?:Exacta){
    const policy=politicaDeleteProduccion(this.config);
    if(!policy||!exacta?.autorizado)return null;
    const identity={reservaId:exacta.id,archivoId:exacta.archivoId,documentoId:exacta.documentoId,
      version:exacta.version,empresa:s.empresa,clienteId:s.clienteId,expedienteId:s.expedienteId};
    // The immutable policy context is checked before querying or claiming any candidate.
    if(!policy.contextos.some(c=>c.empresa===s.empresa&&c.clienteId===s.clienteId))return null;
    if(policy.modo==='EXACTO'&&!identidadDeletePermitida(policy,identity,null))return null;
    const rows=await sql`SELECT a.*,f.creado_en AS archivo_creado_en FROM documentos.archivados_documentales a
      JOIN documentos.documentos_archivos f ON f.id=a.archivo_id AND f.documento_id=a.documento_id AND f.version=a.version
      JOIN documentos.documentos d ON d.id=a.documento_id
      WHERE a.id=${exacta.id} AND a.archivo_id=${exacta.archivoId} AND a.documento_id=${exacta.documentoId}
        AND a.version=${exacta.version} AND a.empresa_codigo=${s.empresa} AND a.cliente_destino_id=${s.clienteId}
        AND a.expediente_id IS NOT DISTINCT FROM ${s.expedienteId}::bigint
        AND a.confirmado_en IS NOT NULL AND d.estado='confirmado'
        AND a.confirmado_en>=${this.config.get<string>('R2_NAS_ACTIVATION_FROM')??''}::timestamptz
        AND f.metadata->>'archivadoNuevo'='true' AND f.creado_en>=${this.config.get<string>('R2_NAS_ACTIVATION_FROM')??''}::timestamptz
        AND f.empresa_codigo=a.empresa_codigo AND f.cliente_destino_id=a.cliente_destino_id
        AND f.storage_provider='r2' AND f.storage_bucket=a.r2_bucket AND f.storage_key=a.r2_key
        AND f.hash_sha256=a.sha256 AND a.r2_key=a.ruta_relativa AND a.nas_destino='SYNOLOGY_PROD'`;
    const row=rows[0];
    if(rows.length!==1||!identidadDeletePermitida(policy,identity,row.confirmado_en)
      ||row.contexto?.origenFisico||row.contexto?.modo==='NUEVO_TARDIO')return null;
    // Confirm all institutional relationships, including operational OP without expediente.
    if(!await this.permitido(row))return null;
    return {decisionId:policy.decisionId,proteccion:policy.proteccion,modo:policy.modo,
      desde:policy.desde,...(policy.permanente===true?{permanente:true}:{hasta:policy.hasta}),identidad:identity};
  }

  private async construirEjecutor(s:Scope,exacta?:Exacta,connection?:any):Promise<ArchivadoMoveService>{
    this.requireEnabled();const nas=this.nas(),repo=new ArchivadoRepository(connection?{query:async<T>(q:string,v:unknown[])=>await connection.unsafe(q,v as any[]) as T[]}:this.db());
    const cuenta=this.config.get<string>('R2_ACCOUNT_ID')||this.config.get<string>('CLOUDFLARE_ACCOUNT_ID');
    const bucket=this.config.get<string>('R2_BUCKET')||this.config.get<string>('R2_BUCKET_NAME')||this.config.get<string>('STORAGE_R2_BUCKET');
    if(!cuenta||!bucket)throw new ServiceUnavailableException('ARCHIVADO_R2_IDENTIDAD_NO_CONFIGURADA');
    const production=this.config.get<string>('NODE_ENV')==='production';
    // Authorization remains environment-specific; real SDK deletion proof is mandatory in every environment.
    // The adapter requires the canonical Cloudflare endpoint in DEV as well as PROD.
    const r2=new ArchivadoR2Adapter(this.storage.getArchivadoClient(),cuenta,bucket,this.storage,{exclusionRequerida:production});
    await r2.acreditarProveedor();
    const productionApproval=production?await this.eliminacionProduccionAutorizada(s,exacta):null;
    const deleteRequested=production?!!productionApproval:this.eliminacionDevAutorizada(s,exacta);
    const deleteEligible=deleteRequested&&await this.permitido({id:exacta!.id,archivo_id:exacta!.archivoId,documento_id:exacta!.documentoId,
      version:exacta!.version,empresa_codigo:s.empresa,cliente_destino_id:s.clienteId});
    const service=new ArchivadoMoveService(repo,r2,nas,{
      conExclusion:async(row,work)=>{const c=connection??await sql.reserve();try{
        const keys=[row.r2_key,...(row.contexto?.origenFisico?[row.contexto.origenFisico.key]:[]),...(row.contexto?.origenMaterializacion?[row.contexto.origenMaterializacion.key]:[])].sort();
        const run=async(i:number):Promise<any>=>i===keys.length?work():conExclusionFisica(c,row.r2_cuenta,row.r2_bucket,keys[i],()=>run(i+1));
        return await run(0);
      }finally{if(!connection)c.release();}},
      verificarLectura:async row=>{
        // Actual viewer acceptance is an explicit future gate, never inferred from a build.
        if(this.config.get<string>('R2_NAS_VIEWER_ACCEPTED')!=='true')return false;
        const ticket=this.tokens().emitir({archivoId:row.archivo_id,reservaId:row.reserva_id,empresa:row.empresa_codigo,clienteId:row.cliente_destino_id,sha256:row.sha256},Date.now());
        await this.leerPreview(row.archivo_id,ticket);return true;
      },
      autorizarEliminacion:production?async()=>this.eliminacionProduccionAutorizada(s,exacta):undefined,
      verificarOrigenMaterializacion:async row=>{
        const origin=row.contexto?.origenMaterializacion;if(!origin)return true;
        const [r]=await sql`SELECT
          NOT EXISTS(SELECT 1 FROM documentos.documentos_archivos f WHERE f.storage_bucket=${origin.bucket}
            AND (f.storage_key=${origin.key} OR f.ruta_archivo=${origin.key}))
          AND NOT EXISTS(SELECT 1 FROM documentos.carga_operaciones c WHERE c.storage_bucket=${origin.bucket}
            AND (c.storage_key=${origin.key} OR c.destino_storage_key=${origin.key} OR c.metadata->>'destinoReservado'=${origin.key}))
          AND NOT EXISTS(SELECT 1 FROM documentos.ocr_resultados o WHERE o.metadata->>'storageKey'=${origin.key}
            OR o.metadata->>'storage_key'=${origin.key})
          AND NOT EXISTS(SELECT 1 FROM documentos.archivados_documentales a WHERE a.r2_cuenta=${row.r2_cuenta}
            AND a.r2_bucket=${origin.bucket} AND a.r2_key=${origin.key}) AS safe`;
        return r?.safe===true;
      },
      verificarReferenciasYExclusion:async row=>{
        const [r]=await sql`SELECT EXISTS(SELECT 1 FROM documentos.documentos_archivos f
          JOIN documentos.documentos d ON d.id=f.documento_id
          WHERE f.id=${row.archivo_id} AND f.documento_id=${row.documento_id} AND f.version=${row.version}
            AND d.estado='confirmado' AND f.storage_bucket=${row.r2_bucket} AND f.storage_key=${row.r2_key}
            AND f.hash_sha256=${row.sha256} AND f.empresa_codigo=${row.empresa_codigo} AND f.cliente_destino_id=${row.cliente_destino_id})
          AND NOT EXISTS(SELECT 1 FROM documentos.documentos_archivos f WHERE f.id<>${row.archivo_id}
            AND (f.storage_bucket=${row.r2_bucket} OR f.storage_bucket IS NULL)
            AND (f.storage_key=${row.r2_key} OR f.ruta_archivo=${row.r2_key}))
          AND NOT EXISTS(SELECT 1 FROM documentos.carga_operaciones co
            WHERE ((co.storage_bucket=${row.r2_bucket} AND co.storage_key=${row.r2_key})
              OR (co.destino_storage_bucket=${row.r2_bucket} AND co.destino_storage_key=${row.r2_key})
              OR (co.storage_bucket=${row.r2_bucket} AND co.metadata->>'destinoReservado'=${row.r2_key}))
            AND NOT((co.archivo_id=${row.archivo_id} AND co.promovida_en IS NOT NULL
              AND co.metadata#>>'{integration,completed}'='true') IS TRUE)
              AND NOT((co.archivo_id=${row.archivo_id} AND co.documento_id=${row.documento_id}
                AND co.estado IN('almacenada','completada') AND co.almacenada_en IS NOT NULL
                AND co.requiere_reconciliacion=false) IS TRUE))
          AND NOT EXISTS(SELECT 1 FROM documentos.ocr_resultados o
            WHERE (o.metadata->>'storageKey'=${row.r2_key} OR o.metadata->>'storage_key'=${row.r2_key})
              AND NOT((o.archivo_id=${row.archivo_id} AND o.documento_id=${row.documento_id}
                AND o.estado IN('confirmado','confirmado_como_version')) IS TRUE)) AS safe`;
        return r?.safe===true;
      },
    },{eliminacionRealHabilitada:deleteEligible,autorizacionDurableRequerida:production});
    return service;
  }
  async procesarDistribucion(expedienteId:number,id:string,authorization?:string){
    this.requireEnabled();
    const s=await this.scope(expedienteId,authorization,true);
    if(!Number.isSafeInteger(s.actorId)||Number(s.actorId)<=0||!Number.isSafeInteger(s.workspaceId)||Number(s.workspaceId)<=0)
      throw new ForbiddenException('NM_DISTRIBUCION_ACTOR_REQUERIDO');
    return this.procesarDistribucionScoped(s,id);
  }
  private async procesarDistribucionScoped(s:Scope,id:string){
    const repo=new ArchivadoRepository(this.db());
    const original=await repo.leerDistribucionAutorizada(id,s.actorId!,s.workspaceId!);
    if(original.distribucion.empresa_codigo!==s.empresa || Number(original.distribucion.cliente_destino_id)!==s.clienteId
      || Number(original.distribucion.expediente_id)!==s.expedienteId)throw new ForbiddenException('NM_DISTRIBUCION_CONTEXTO_NO_AUTORIZADO');
    // Separate from R2 deletion authorization: no exact R2 reservation is passed to the executor.
    const connection=await sql.reserve();let locked=false,releaseSafe=true;
    const physical='nm-destino:'+original.distribucion.destino_id;
    try {
      const [guard]=await connection.unsafe('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS locked',[physical]);
      if(guard?.locked!==true)throw new Error('NM_DESTINO_EN_OPERACION_EXTERNA');locked=true;
      const service=await this.construirEjecutor(s,undefined,connection);
      return{distribucionId:id,resultado:await service.procesarDistribucionExacta(id,s.actorId!,s.workspaceId!)};
    } finally {
      if(locked){
        try{const [guard]=await connection.unsafe('SELECT pg_advisory_unlock(hashtextextended($1,0)) AS unlocked',[physical]);
          if(guard?.unlocked!==true)throw new Error('NM_DESTINO_UNLOCK_NO_ACREDITADO');}
        catch(error){releaseSafe=false;throw error;}
      }
      if(releaseSafe)connection.release();
    }
  }
  private async procesarContexto(s:Scope,exacta?:Exacta):Promise<{resultados:ResultadoMove[];expedienteId:number|null;estados:any[];bloqueosNomenclatura:any[]}>{
    const service=await this.construirEjecutor(s,exacta);
    const production=this.config.get<string>('NODE_ENV')==='production';
    const resultados:ResultadoMove[]=[];
    if(exacta){
      resultados.push(await service.procesarReservaExacta(exacta.id,exacta.archivoId,exacta.documentoId,
        s.empresa,s.clienteId,s.expedienteId,exacta.version));
    }else{
      // Manual/daily use the same exact selector; never claim unrelated/historical rows.
      const rows=await sql`SELECT a.* FROM documentos.archivados_documentales a
        JOIN documentos.documentos_archivos f ON f.id=a.archivo_id
        WHERE a.empresa_codigo=${s.empresa} AND a.cliente_destino_id=${s.clienteId}
          AND a.expediente_id IS NOT DISTINCT FROM ${s.expedienteId}::bigint
          AND a.confirmado_en IS NOT NULL AND a.r2_estado<>'ELIMINADO_ACREDITADO'
          AND f.metadata->>'archivadoNuevo'='true'
          AND (${production}::boolean OR a.archivo_id NOT IN(546,552,553))
        ORDER BY a.id LIMIT 20`;
      for(const row of rows)if(await this.permitido(row)){
        const r=await this.procesarContexto(s,{id:Number(row.id),archivoId:Number(row.archivo_id),
          documentoId:Number(row.documento_id),version:Number(row.version),autorizado:true});
        resultados.push(...r.resultados);
      }
    }
    return{resultados,...await this.resumenScope(s)};
  }
  async previewUrl(archivoId:number,authorization?:string):Promise<{url:string;expiresIn:number}|null>{
    const rows=await sql<ArchivadoRow[]>`SELECT * FROM documentos.archivados_documentales WHERE archivo_id=${archivoId}`;
    const row=rows[0];if(!row)return null;
    if(!this.visorHabilitado()){
      if(row.r2_estado==='ELIMINADO_ACREDITADO')throw new ServiceUnavailableException('ARCHIVADO_VISOR_NO_HABILITADO');
      return null;
    }
    if(!authorization?.startsWith('Bearer '))throw new UnauthorizedException('Token requerido');
    const auth:any=await firstValueFrom(this.nats.send(NatsSubjects.AuthValidateToken,{token:authorization.slice(7).trim()}).pipe(timeout(10000)));
    if(!auth?.valid)throw new UnauthorizedException('Token inválido');
    const p=auth.payload,empresa=String(p?.empresa??p?.empresaCodigo??'').trim().toUpperCase();
    if(p?.sistema!=='DOCUMENTAL'||empresa!==row.empresa_codigo||Number(p?.clienteDestinoId)!==row.cliente_destino_id
      )
      throw new ForbiddenException('ARCHIVADO_PREVIEW_CONTEXTO');
    if(row.nas_estado!=='VERIFICADO'){
      if(row.r2_estado==='ELIMINADO_ACREDITADO')throw new ServiceUnavailableException('ARCHIVADO_NAS_NO_DISPONIBLE');return null;
    }
    const base=this.config.get<string>('R2_NAS_PUBLIC_GATEWAY_URL');
    if(!base){if(row.r2_estado==='ELIMINADO_ACREDITADO')throw new ServiceUnavailableException('ARCHIVADO_VISOR_NO_CONFIGURADO');return null;}
    let origin:string;
    try{origin=origenPublicoArchivado(this.config,base);}catch{throw new ServiceUnavailableException('ARCHIVADO_VISOR_ORIGEN_INVALIDO');}
    try{await this.nas().verificar(row);}catch{
      if(row.r2_estado==='PRESENTE')return null;
      throw new ServiceUnavailableException('ARCHIVADO_NAS_NO_DISPONIBLE');
    }
    const ticket=this.tokens().emitir({archivoId,reservaId:row.reserva_id,empresa:row.empresa_codigo,clienteId:row.cliente_destino_id,sha256:row.sha256},Date.now());
    return{url:`${origin}/api/v1/documentos/archivado/preview/${archivoId}?ticket=${encodeURIComponent(ticket)}`,expiresIn:120};
  }
  async leerPreview(archivoId:number,ticket:string):Promise<Buffer>{
    this.requireViewerEnabled();let c;try{c=this.tokens().validar(ticket,archivoId,Date.now());}catch{throw new UnauthorizedException('ARCHIVADO_PREVIEW_INVALID');}
    const rows=await sql<ArchivadoRow[]>`SELECT a.* FROM documentos.archivados_documentales a
      JOIN documentos.documentos_archivos f ON f.id=a.archivo_id WHERE a.archivo_id=${archivoId} AND a.reserva_id=${c.reservaId}
      AND a.empresa_codigo=${c.empresa} AND a.cliente_destino_id=${c.clienteId} AND a.sha256=${c.sha256}
      AND a.nas_estado='VERIFICADO' AND f.empresa_codigo=a.empresa_codigo AND f.cliente_destino_id=a.cliente_destino_id`;
    if(rows.length!==1)throw new ForbiddenException('ARCHIVADO_PREVIEW_CONTEXTO');
    const data=await this.nas().leerParaVisor(rows[0]);
    const mime=mimeArchivadoDesdeContenido(data);
    if(!mime||!rows[0].ruta_relativa.endsWith('.'+extensionArchivadoDesdeMime(mime)))throw new ServiceUnavailableException('ARCHIVADO_FORMATO_NO_COINCIDE');
    return data;
  }
}
