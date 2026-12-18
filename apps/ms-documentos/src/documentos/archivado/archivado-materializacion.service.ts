import { performanceEvent, performanceSpan, withinPerformance, accreditCausalTransaction, causalAEligible } from '../../common/performance/documental-performance';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { ConflictException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sql } from '@documental/database';
import { R2CargaSeguraStorage } from '../carga-segura/carga-segura.storage';
import { ArchivadoRepository, ArchivadoSql, ReservaArchivado } from './archivado.repository';
import { extensionArchivadoDesdeMime } from './archivado-nomenclatura';
import { conExclusionFisica } from './archivado-exclusion';

type Tx={unsafe:(q:string,v:any[])=>PromiseLike<any[]>};
const adapter=(tx:Tx):ArchivadoSql=>({query:async<T>(q:string,v:unknown[])=>await tx.unsafe(q,v) as T[]});
/** reserve() exposes unsafe/release, not begin. Never returns an uncertain transaction to its owner. */
export async function transaccionReservaDurable<T>(connection:Tx,work:()=>Promise<T>,retener:()=>void):Promise<T>{
 try{
  const durable=performanceSpan('reservation.transaction',{resource:'B',pool:'database.sql'});
  const begin:any=await connection.unsafe('BEGIN',[]);
  performanceEvent('reservation.begin.completed',{conceptualPoint:'T06',resource:'B',quality:'PARTIALLY_OBSERVABLE'});
  if(begin.command!=='BEGIN')throw new Error('ARCHIVADO_RESERVA_BEGIN_NO_ACREDITADO');
  if(causalAEligible())await accreditCausalTransaction(connection,'B');
  const result=await work();
  performanceEvent('reservation.commit.await.start',{resource:'B',quality:'COMPOSITE_INTERVAL'});
  const commit:any=await connection.unsafe('COMMIT',[]);
  if(commit.command!=='COMMIT')throw new Error('ARCHIVADO_RESERVA_COMMIT_NO_ACREDITADO');
  performanceEvent('reservation.commit.completed',{conceptualPoint:'T09',resource:'B',quality:'PARTIALLY_OBSERVABLE'});durable();
  return result;
 }catch(error){
  try{const rollback:any=await connection.unsafe('ROLLBACK',[]);if(rollback.command!=='ROLLBACK')throw new Error('ARCHIVADO_RESERVA_ROLLBACK_NO_ACREDITADO');}
  catch(rollback){retener();throw new AggregateError([error,rollback],'ARCHIVADO_RESERVA_ROLLBACK_INCIERTO');}
  throw error;
 }
}
function identidad(parts:unknown[]):string{
 const h=createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0,32);
 return `${h.slice(0,8)}-${h.slice(8,12)}-8${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20)}`;
}
/** Durable pre-PUT reservation survives a rollback of the final business transaction.
 * The original remains untouched until the common MOVE proves NAS and cleanup safety.
 * No NAS I/O, OCR execution, period or name resolution occurs in this writer. */
@Injectable()
export class ArchivadoMaterializacionService {
 private readonly session=new AsyncLocalStorage<Awaited<ReturnType<typeof sql.reserve>>>();
 private active=0;
 // No public per-reserved-connection destroy API in postgres@3.4.9. Retain, never release to pool.
 private readonly retenidas=new Set<Awaited<ReturnType<typeof sql.reserve>>>();
 private readonly waiting:Array<()=>void>=[];
 constructor(private readonly config:ConfigService,private readonly storage:R2CargaSeguraStorage){}
 async conSesion<T>(work:()=>Promise<T>):Promise<T>{
  if(this.retenidas.size)throw new ServiceUnavailableException('ARCHIVADO_CONEXION_RETENIDA_REQUIERE_REVISION');
  if(this.session.getStore()){performanceEvent('connection.B.reused',{resource:'B',pool:'database.sql'});return work();}
  const limiter=performanceSpan('materialization.limiter');
  // Acquire the independent reservation channel BEFORE any business row locks.
  // Bound concurrency prevents all pool slots being held by reservations waiting for business transactions.
  if(this.active>=2)await new Promise<void>(resolve=>this.waiting.push(resolve));else this.active++;
  limiter();
  let connection:Awaited<ReturnType<typeof sql.reserve>>|undefined;
  try{
   if(this.retenidas.size)throw new ServiceUnavailableException('ARCHIVADO_CONEXION_RETENIDA_REQUIERE_REVISION');
   performanceEvent('connection.B.request',{conceptualPoint:'T02',resource:'B',pool:'database.sql'});
   connection=await sql.reserve();
   performanceEvent('connection.B.acquired',{conceptualPoint:'T03',resource:'B',pool:'database.sql',quality:'EXACTLY_OBSERVABLE'});
   return await this.session.run(connection,()=>withinPerformance('materialization.session',work));
  }
  finally{
   try{if(connection&&!this.retenidas.has(connection)){performanceEvent('connection.B.release.request',{resource:'B'});connection.release();performanceEvent('connection.B.returned',{resource:'B',conceptualPoint:'T11',outcome:'RELEASE_CONFIRMED',quality:'EXACTLY_OBSERVABLE'});}else if(connection)performanceEvent('connection.B.retained',{resource:'B',outcome:'RETAINED_UNCERTAIN'});}
   catch(error){if(connection)this.retenidas.add(connection);performanceEvent('connection.B.release.failed',{resource:'B',outcome:'RELEASE_FAILED'});throw error;}
   finally{const next=this.waiting.shift();if(next)next();else this.active--;}
  }
 }
 /** NM holds physical exclusion through the short final commit, but never SQL BEGIN during I/O. */
 async conMaestroNm<T>(f:any,ruta:string,clase:'MAESTRO_OC_OS'|'MAESTRO_RECEPCION',work:(plan:any)=>Promise<T>):Promise<T>{
  if(this.config.get<string>('NODE_ENV')!=='production'&&[546,552,553].includes(Number(f.id)))throw new Error('ARCHIVADO_ARCHIVO_PROTEGIDO');
  return this.conSesion(async()=>{
   const session=this.session.getStore()!;
   const cuenta=this.config.get<string>('R2_ACCOUNT_ID')||this.config.get<string>('CLOUDFLARE_ACCOUNT_ID');
   if(!cuenta)throw new Error('ARCHIVADO_R2_CUENTA_NO_CONFIGURADA');
   if(!f.nm_contrato||!f.storage_bucket||!f.storage_key||!Number.isSafeInteger(Number(f.bytes))||Number(f.bytes)<=0)
     throw new Error('NM_MAESTRO_IDENTIDAD_INVALIDA');
   const reservaId=identidad(['NM_MAESTRO',cuenta,f.storage_bucket,Number(f.id),Number(f.version),ruta]);
   const origen={bucket:f.storage_bucket,key:f.storage_key};
   const reserva={reservaId,empresa:f.empresa_codigo,clienteId:Number(f.cliente_destino_id),
    expedienteId:f.expediente_id==null?null:Number(f.expediente_id),workspaceId:f.workspace_id==null?null:Number(f.workspace_id),
    contexto:{origen:'NM_MAESTRO',modo:'NUEVO',archivoId:Number(f.id),documentoId:Number(f.documento_id),origenMaterializacion:origen},
    regla:clase,anio:null,mes:null,nmContrato:true as const,nmClase:clase,cuenta,bucket:f.storage_bucket,key:ruta,
    sha256:f.hash_sha256,bytes:Number(f.bytes),nasDestino:this.config.get<string>('R2_NAS_DESTINATION')||'SYNOLOGY_DEV',ruta,
    actorId:f.creado_por==null?null:Number(f.creado_por)};
   await transaccionReservaDurable(session,()=>new ArchivadoRepository(adapter(session)).reservar(reserva),()=>this.retenidas.add(session));
   const keys=[...new Set([origen.key,ruta])].sort();
   const locked=(index:number):Promise<T>=>index===keys.length?(async()=>{
    const input={provider:'r2' as const,bucket:f.storage_bucket,sourceKey:origen.key,destinationKey:ruta,
      hashSha256:f.hash_sha256,tamanoBytes:Number(f.bytes),operationIdentity:reservaId,contentType:f.documento_mime};
    // A previous uncertain COPY can only be adopted by full immutable identity and byte proof.
    const fresh=await transaccionReservaDurable(session,async()=>{
      const rows=await session.unsafe(`UPDATE documentos.archivados_documentales SET actualizado_en=clock_timestamp(),
        evidencia=evidencia||jsonb_build_array(jsonb_build_object('evento','NM_MATERIALIZACION_INICIADA','fecha',clock_timestamp()))
        WHERE reserva_id=$1::uuid AND nm_contrato AND confirmado_en IS NULL
          AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(evidencia) e WHERE e->>'evento'='NM_MATERIALIZACION_INICIADA') RETURNING id`,[reservaId]);
      return rows.length===1;
    },()=>this.retenidas.add(session));
    if(!fresh)await this.storage.verifyExistingObject(input); // uncertain request: GET proof, never another COPY
    else if((await this.storage.statObject({provider:'r2',bucket:f.storage_bucket,key:ruta},{purpose:'SEMANTIC_DESTINATION',callsite:'materialization.master'})).exists)await this.storage.verifyExistingObject(input);
    else await this.storage.copyObject(input);
    await this.storage.verifyExistingObject(input);
    return work({f,n:{rutaRelativa:ruta,regla:clase},reserva,origen});
   })():conExclusionFisica(session,cuenta,f.storage_bucket,keys[index],()=>locked(index+1));
   return this.storage.conSesionFisica(session,f.storage_bucket,keys,()=>locked(0));
  });
 }
 async aplicarMaestroNm(tx:Tx,plan:any):Promise<void>{
  const {f,n,reserva,origen}=plan;
  if(!f.nm_contrato||!reserva.nmContrato)throw new Error('NM_MAESTRO_PLAN_INVALIDO');
  await this.aplicarPunteros(tx,f,n,reserva,origen);
 }
 private async aplicarPunteros(tx:Tx,f:any,n:{rutaRelativa:string},reserva:{reservaId:string},origen:{bucket:string;key:string}):Promise<void>{
     const rows=await tx.unsafe(`UPDATE documentos.documentos_archivos SET storage_key=$2,ruta_archivo=$2,
       metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('archivadoReserva',$3::jsonb,'archivadoOrigenTecnico',$4::jsonb)
       WHERE id=$1 AND documento_id=$5 AND version=$6 AND storage_bucket=$7 AND storage_key=$8
         AND hash_sha256=$9 AND empresa_codigo=$10 AND cliente_destino_id=$11 RETURNING id`,
       [f.id,n.rutaRelativa,JSON.stringify({reservaId:reserva.reservaId,key:n.rutaRelativa}),JSON.stringify(origen),f.documento_id,f.version,
        f.storage_bucket,origen.key,f.hash_sha256,f.empresa_codigo,f.cliente_destino_id]);
     if(rows.length!==1)throw new Error('ARCHIVADO_MATERIALIZACION_CAS_CONFLICT');
     // Move only this file's mutable read pointers; retain original identity in durable audit/context.
     await tx.unsafe(`UPDATE documentos.ocr_resultados SET metadata=coalesce(metadata,'{}'::jsonb)
       ||jsonb_build_object('archivadoOrigenTecnico',$3::text)
       ||CASE WHEN metadata->>'storageKey'=$3 THEN jsonb_build_object('storageKey',$2::text) ELSE '{}'::jsonb END
       ||CASE WHEN metadata->>'storage_key'=$3 THEN jsonb_build_object('storage_key',$2::text) ELSE '{}'::jsonb END
       WHERE archivo_id=$1 AND (metadata->>'storageKey'=$3 OR metadata->>'storage_key'=$3)`,[f.id,n.rutaRelativa,origen.key]);
     await tx.unsafe(`UPDATE documentos.carga_operaciones SET
       storage_key=CASE WHEN storage_key=$3 THEN $2 ELSE storage_key END,
       destino_storage_key=CASE WHEN destino_storage_key=$3 THEN $2 ELSE destino_storage_key END,
       metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('archivadoOrigenTecnico',$3::text)
         ||CASE WHEN metadata->>'destinoReservado'=$3 THEN jsonb_build_object('destinoReservado',$2::text) ELSE '{}'::jsonb END
       WHERE archivo_id=$1 AND storage_bucket=$4
         AND (storage_key=$3 OR destino_storage_key=$3 OR metadata->>'destinoReservado'=$3)`,
       [f.id,n.rutaRelativa,origen.key,f.storage_bucket]);
 }
 private async custodiaFacturaNm(tx:Tx,f:any,ruta:string,periodo:{anio:number;mes:number},actor?:{actorId:number;workspaceId?:number}):Promise<number|undefined>{
  if(f.tipo_documental!=='FACTURA')return undefined;
  // A Factura is not a reception master. Its original accounting custody is the authority.
  const originales=await tx.unsafe(`SELECT a.reserva_id,a.contexto->>'grupoFacturaId' AS grupo_id
    FROM documentos.archivados_documentales a
    WHERE a.documento_id=$1 AND a.nm_contrato AND a.nm_clase='CUSTODIA_CONTABLE'
      AND a.confirmado_en IS NOT NULL ORDER BY a.version,a.id`,[f.documento_id]);
  if(!originales.length)return undefined; // genuinely historical accounting keeps its original writer
  const grupos=[...new Set(originales.map(a=>Number(a.grupo_id)))];
  if(grupos.length!==1||!Number.isSafeInteger(grupos[0])||grupos[0]<=0||!actor?.actorId||!actor.workspaceId)
    throw new ConflictException('NM_VERSION_FACTURA_CONTEXTO_NO_ACREDITADO');
  const rows=await tx.unsafe(`SELECT g.id FROM documentos.grupos_factura g
    JOIN documentos.documentos factura ON factura.id=g.factura_documento_id
    JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
    JOIN documentos.contenedores_operativos c ON c.id=p.contenedor_operativo_id
    JOIN auth.usuario_workspaces w ON w.id=$3 AND w.usuario_id=$2 AND w.estado='activo'
      AND w.empresa_codigo=c.empresa_codigo AND w.cliente_destino_id=c.cliente_destino_id
    JOIN core.sistemas s ON s.id=w.sistema_id AND s.codigo='DOCUMENTAL' AND s.estado='activo'
    WHERE g.id=$1 AND g.factura_documento_id=$4 AND g.estado<>'anulado'
      AND bbti_nm.nm_fase_efectiva(g.origen_obligacion,g.nm_fase,g.factura_documento_id)='CON_FACTURA'
      AND factura.estado='confirmado' AND factura.tipo_documental='FACTURA'
      AND p.estado='activo' AND p.es_principal_activo AND p.tipo_principal IN ('OC','OS') AND c.estado='activo'
      AND c.empresa_codigo=$5 AND c.cliente_destino_id=$6 AND c.expediente_v1_id=$7
      AND extract(year FROM factura.fecha_emision)=$8 AND extract(month FROM factura.fecha_emision)=$9
      AND (w.vigencia_desde IS NULL OR w.vigencia_desde<=current_date)
      AND (w.vigencia_hasta IS NULL OR w.vigencia_hasta>=current_date)
      AND $10::text=bbti_nm.nm_ruta_contable(factura.id,g.id,$11::integer,$12::text)
      AND EXISTS(SELECT 1 FROM documentos.archivados_documentales a
        WHERE a.documento_id=factura.id AND a.nm_contrato AND a.nm_clase='CUSTODIA_CONTABLE'
          AND a.confirmado_en IS NOT NULL AND a.contexto->>'grupoFacturaId'=g.id::text
          AND a.empresa_codigo=c.empresa_codigo AND a.cliente_destino_id=c.cliente_destino_id
          AND a.expediente_id=c.expediente_v1_id AND a.r2_cuenta=$13 AND a.r2_bucket=$14)
    FOR SHARE OF g,p,c,factura,w,s`,[grupos[0],actor.actorId,actor.workspaceId,f.documento_id,f.empresa_codigo,
      f.cliente_destino_id,f.expediente_id,periodo.anio,periodo.mes,ruta,f.version,
      extensionArchivadoDesdeMime(f.documento_mime??f.metadata?.contentType),
      this.config.get<string>('R2_ACCOUNT_ID')||this.config.get<string>('CLOUDFLARE_ACCOUNT_ID'),f.storage_bucket]);
  if(rows.length!==1)throw new ConflictException('NM_VERSION_FACTURA_CONTEXTO_NO_ACREDITADO');
  return grupos[0];
 }
 async ejecutar(tx:Tx,f:any,n:{rutaRelativa:string;regla:string},periodo:{anio:number;mes:number},ordenPagoId?:number,
   actor?:{actorId:number;workspaceId?:number}):Promise<void>{
  // Native identity is domain authority, even when a legacy caller omitted its projection.
  const native=await tx.unsafe(`SELECT d.id,d.nm_contrato FROM documentos.documentos d
    JOIN documentos.documentos_archivos a ON a.documento_id=d.id
    WHERE d.id=$1 AND a.id=$2`,[f.documento_id,f.id]);
  if(native.length!==1||typeof native[0].nm_contrato!=='boolean')throw new Error('ARCHIVADO_IDENTIDAD_DOCUMENTAL_NO_ACREDITADA');
  if(f.nm_contrato===true||native[0].nm_contrato)throw new Error('NM_RECUPERACION_COORDINADOR_REQUERIDO');
  if(this.config.get<string>('NODE_ENV')!=='production'&&[546,552,553].includes(Number(f.id)))throw new Error('ARCHIVADO_ARCHIVO_PROTEGIDO');
  const contentType=f.documento_mime??f.metadata?.contentType;
  const ext=extensionArchivadoDesdeMime(contentType);
  if(ext==='SIN_REGLA'||!n.rutaRelativa.endsWith('.'+ext))throw new Error('ARCHIVADO_FORMATO_NO_COINCIDE');
  const custody=performanceSpan('materialization.invoice_custody');
  const grupoFacturaId=await this.custodiaFacturaNm(tx,f,n.rutaRelativa,periodo,actor);custody();
  // Preserve the ordinary caller's revalidation after acquiring its session.
  if(!this.session.getStore())return this.conSesion(()=>this.ejecutar(tx,f,n,periodo,ordenPagoId,actor));
  return this.materializarConfirmada(f,n,periodo,grupoFacturaId,ordenPagoId,async plan=>{
   await this.aplicarPunteros(tx,f,n,plan.reserva,plan.origen);
   await new ArchivadoRepository(adapter(tx)).confirmar(plan.reserva.reservaId,Number(f.id),Number(f.documento_id),Number(f.version));
  });
 }
 /** Focal accepted-version preparation: short authorization transactions, then I/O,
  * then caller-owned final transaction under the same physical exclusions. */
 async conVersionAceptadaFocal<T>(f:any,n:{rutaRelativa:string;regla:string},periodo:{anio:number;mes:number},
   actor:{actorId:number;workspaceId:number},revalidar:(tx:Tx)=>Promise<void>,
   work:(plan:{f:any;n:{rutaRelativa:string;regla:string};reserva:ReservaArchivado;origen:{bucket:string;key:string}})=>Promise<T>):Promise<T>{
  return this.conSesion(async()=>{
   const session=this.session.getStore()!;
   const grupo=await transaccionReservaDurable(session,async()=>{
    await revalidar(session);
    const native=await session.unsafe(`SELECT d.id,d.nm_contrato FROM documentos.documentos d
      JOIN documentos.documentos_archivos a ON a.documento_id=d.id WHERE d.id=$1 AND a.id=$2`,[f.documento_id,f.id]);
    if(native.length!==1||native[0].nm_contrato!==false||f.nm_contrato!==false)
      throw new Error('NM_RECUPERACION_COORDINADOR_REQUERIDO');
    return this.custodiaFacturaNm(session,f,n.rutaRelativa,periodo,actor);
   },()=>this.retenidas.add(session));
   return this.materializarConfirmada(f,n,periodo,grupo,undefined,work,async()=>{
    await revalidar(session);
    const current=await this.custodiaFacturaNm(session,f,n.rutaRelativa,periodo,actor);
    if(current!==grupo)throw new Error('ARCHIVADO_VERSION_FOCAL_CONTEXTO_CAMBIO');
   },true);
  });
 }
 async aplicarVersionAceptadaFocal(tx:Tx,plan:{f:any;n:{rutaRelativa:string};reserva:ReservaArchivado;origen:{bucket:string;key:string}}):Promise<void>{
  await this.aplicarPunteros(tx,plan.f,plan.n,plan.reserva,plan.origen);
  await new ArchivadoRepository(adapter(tx)).confirmar(plan.reserva.reservaId,Number(plan.f.id),Number(plan.f.documento_id),Number(plan.f.version));
 }
 private async materializarConfirmada<T>(f:any,n:{rutaRelativa:string;regla:string},periodo:{anio:number;mes:number},
   grupoFacturaId:number|undefined,ordenPagoId:number|undefined,
   work:(plan:{f:any;n:{rutaRelativa:string;regla:string};reserva:ReservaArchivado;origen:{bucket:string;key:string}})=>Promise<T>,
   revalidar?:()=>Promise<void>,estricta=false):Promise<T>{
  const contentType=f.documento_mime??f.metadata?.contentType;
  const ext=extensionArchivadoDesdeMime(contentType);
  if(ext==='SIN_REGLA'||!n.rutaRelativa.endsWith('.'+ext))throw new Error('ARCHIVADO_FORMATO_NO_COINCIDE');
  const session=this.session.getStore();
  if(!session)return this.conSesion(()=>this.materializarConfirmada(f,n,periodo,grupoFacturaId,ordenPagoId,work,revalidar,estricta));
  const cuenta=this.config.get<string>('R2_ACCOUNT_ID')||this.config.get<string>('CLOUDFLARE_ACCOUNT_ID');
  if(!cuenta)throw new Error('ARCHIVADO_R2_CUENTA_NO_CONFIGURADA');
  const reservaId=identidad(['MATERIALIZACION_CONFIRMADA',cuenta,f.storage_bucket,Number(f.id),n.rutaRelativa]);
  const origen={bucket:f.storage_bucket,key:f.storage_key};
  let reserva:ReservaArchivado={reservaId,empresa:f.empresa_codigo,clienteId:Number(f.cliente_destino_id),
   expedienteId:f.expediente_id==null?null:Number(f.expediente_id),workspaceId:f.workspace_id==null?null:Number(f.workspace_id),
   contexto:{origen:'MATERIALIZACION_CONFIRMADA',modo:'NUEVO',archivoId:Number(f.id),documentoId:Number(f.documento_id),
    origenMaterializacion:origen,...(ordenPagoId?{ordenPagoId}:{}),...(grupoFacturaId?{grupoFacturaId}:{})},
   ...(grupoFacturaId?{nmContrato:true as const,nmClase:'CUSTODIA_CONTABLE' as const}:{}),regla:n.regla,anio:periodo.anio,mes:periodo.mes,
   cuenta,bucket:f.storage_bucket,key:n.rutaRelativa,sha256:f.hash_sha256,bytes:Number(f.bytes),
   nasDestino:this.config.get<string>('R2_NAS_DESTINATION')||'SYNOLOGY_DEV',ruta:n.rutaRelativa,
   actorId:f.creado_por==null?null:Number(f.creado_por)};
  // No uncommitted document/file FK is introduced here; only the physical identity is reserved.
  const reserveStage=performanceSpan('materialization.durable_reservation');
  await transaccionReservaDurable(session,async()=>{
   await revalidar?.();
   if(grupoFacturaId&&Number(f.version)>1&&(f.origen_archivo==='upload_version_candidata'
      ||(estricta&&f.metadata?.versionado?.accion==='AGREGADO_COMO_VERSION'
        &&Number(f.metadata.versionado.documentoIdDestino)===Number(f.documento_id)
        &&Number(f.metadata.versionado.archivoId)===Number(f.id)
        &&Number(f.metadata.versionado.version)===Number(f.version)))){
    // Continue only this pre-existing, unconfirmed materialization. Never reclassify it or change its owner.
    const residual=await session.unsafe(`SELECT a.reserva_id FROM documentos.archivados_documentales a
      JOIN bbti_nm.destinos_fisicos_documentales p ON p.id=a.reserva_id
        AND p.propietario_tipo='ARCHIVADO' AND p.archivado_propietario=a.reserva_id
        AND p.nas_destino=a.nas_destino AND p.ruta_original=a.ruta_relativa
        AND p.sha256=a.sha256 AND p.tamano_bytes=a.tamano_bytes
      WHERE a.reserva_id=$1::uuid AND NOT a.nm_contrato AND a.nm_clase='CUSTODIA_CONTABLE'
        AND a.confirmado_en IS NULL AND a.archivo_id IS NULL AND a.documento_id IS NULL AND a.version IS NULL
        AND a.contexto->>'origen'='MATERIALIZACION_CONFIRMADA' AND a.contexto->>'modo'='NUEVO'
        AND a.contexto->>'archivoId'=$2::text AND a.contexto->>'documentoId'=$3::text`,
      [reservaId,String(f.id),String(f.documento_id)]);
    if(residual.length===1){
     const {grupoFacturaId:_grupo,...contexto}=reserva.contexto;
     reserva={...reserva,nmContrato:false,nmClase:'CUSTODIA_CONTABLE',anio:periodo.anio,mes:periodo.mes,contexto};
    }
   }
   // Full replay equality (physical identity, bytes, actor, context, period, class) still applies.
   await new ArchivadoRepository(adapter(session)).reservar(reserva);
  },()=>{this.retenidas.add(session)});reserveStage();
  const lock=session;
  {
   const keys=[origen.key,n.rutaRelativa].sort();
   try{return await conExclusionFisica(lock,cuenta,f.storage_bucket,keys[0],()=>
    conExclusionFisica(lock,cuenta,f.storage_bucket,keys[1],async()=>{
     const input={provider:'r2' as const,bucket:f.storage_bucket,sourceKey:origen.key,destinationKey:n.rutaRelativa,
      hashSha256:f.hash_sha256,tamanoBytes:Number(f.bytes),operationIdentity:reservaId,contentType};
     const material=performanceSpan('materialization.semantic_copy',{reservationId:reservaId});
     const existing=await this.storage.statObject({provider:'r2',bucket:f.storage_bucket,key:n.rutaRelativa},{purpose:'SEMANTIC_DESTINATION',callsite:'materialization.execute'});
     if(existing.exists)await this.storage.verifyExistingObject(input);
     else await this.storage.copyObject(input);
     // Re-read/verify even after PUT: a successful request alone is not content evidence.
     await this.storage.verifyExistingObject(input);material();
     return work({f,n,reserva,origen});
    },estricta),estricta);}catch(error){
     if(estricta&&error instanceof Error&&error.message==='ARCHIVADO_EXCLUSION_LIBERACION_INCIERTA')this.retenidas.add(session);
     throw error;
    }
  }
 }
}
