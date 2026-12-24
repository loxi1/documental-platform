import { performanceEvent, performanceSpan } from '../../common/performance/documental-performance';
import { pruebaEliminacionCoherente } from './archivado-seguridad';
import { createHash, randomUUID } from 'node:crypto';
import { ArchivadoRepository, type ArchivadoRow, type LeaseArchivado } from './archivado.repository';

export type PruebaContenido = { sha256: string; bytes: number };
/** Physical content identity, independent of a documento/archivo association. */
export type ContenidoArchivado = Pick<ArchivadoRow,
  'r2_cuenta'|'r2_bucket'|'r2_key'|'sha256'|'tamano_bytes'|'nas_destino'|'ruta_relativa'> & {
  reserva_id?: string; staging_relativa?: string | null;
  nm_contrato?:boolean;nm_clase?:'CUSTODIA_CONTABLE'|'MAESTRO_OC_OS'|'MAESTRO_RECEPCION';
  origen?: 'EXPEDIENTES_IMPORTACION'; importacion_id?: string;
  solicitud_id?: string; empresa_codigo?: string;
};
export interface ArchivadoR2 {
  /** All operations validate configured account against the immutable reservation. */
  identidad(): { cuenta: string; bucket: string };
  comprobarOrigen?(row:ArchivadoRow):Promise<'PRESENTE'|'AUSENTE'>;
  verificarOrigen?(row:ArchivadoRow):Promise<void|{etag:string;sha256:string;bytes:number}>;
  eliminarOrigen?(row:ArchivadoRow):Promise<{http:number;requestId:string|null}>;
  materializar?(row: ArchivadoRow): Promise<void>;
  leer(row: ContenidoArchivado): Promise<AsyncIterable<Uint8Array>>;
  comprobar(row: ContenidoArchivado): Promise<'PRESENTE' | 'AUSENTE'>;
  verificarParaEliminar?(row:ContenidoArchivado):Promise<{etag:string;sha256:string;bytes:number}>;
  requiereVerificacionParaEliminar?():boolean;
  eliminarExacto(row: ContenidoArchivado): Promise<{ http: number; requestId: string | null }>;
}
export interface ArchivadoNas {
  recuperarPublicacionDesdeStaging?(row:ContenidoArchivado,intento:{id:string;generacion:string;staging:string},
    renovar:()=>Promise<void>,antesPublicar:(proof:PruebaContenido)=>Promise<void>):Promise<{publicacion:'PUBLICADO'|'COLLISION'|'YA_PRESENTE';prueba:PruebaContenido}>;
  /** Spool and verify input BEFORE no-replace publication; reread destination. */
  publicarSinReemplazo(row: ContenidoArchivado, source: AsyncIterable<Uint8Array>,
    renovarLease: () => Promise<void>, registrarStaging: (ruta: string) => Promise<void>): Promise<PruebaContenido>;
  verificar(row: ContenidoArchivado): Promise<PruebaContenido>;
  leerContenido?(row:ContenidoArchivado):AsyncIterable<Uint8Array>;
}
/** Shared institutional staging/no-replace transfer and content verification. No DELETE. */
export async function transferirContenidoNas(row:ContenidoArchivado,r2:Pick<ArchivadoR2,'leer'>,
  nas:ArchivadoNas,renovar:()=>Promise<void>,registrarStaging:(ruta:string)=>Promise<void>,verificado=false):Promise<PruebaContenido>{
  const p=verificado?await nas.verificar(row)
    :await nas.publicarSinReemplazo(row,await r2.leer(row),renovar,registrarStaging);
  if(p.sha256!==row.sha256||!Number.isSafeInteger(p.bytes)||p.bytes!==Number(row.tamano_bytes))
    throw new Error('ARCHIVADO_INTEGRIDAD_NO_COINCIDE');
  return p;
}
export interface DisponibilidadArchivado {
  conExclusion?<T>(row: ArchivadoRow, work: () => Promise<T>): Promise<T>;
  /** Proves the same authorized viewer path used by the application, not SMB reachability alone. */
  verificarLectura(row: ArchivadoRow): Promise<boolean>;
  /** Includes domain references and exclusion shared with every participating writer. */
  verificarReferenciasYExclusion(row: ArchivadoRow): Promise<boolean>;
  verificarOrigenMaterializacion?(row:ArchivadoRow):Promise<boolean>;
  autorizarEliminacion?(row:ArchivadoRow):Promise<Record<string,unknown>|null>;
}
export type ResultadoMove = 'SIN_TRABAJO' | 'NAS_VERIFICADO_DELETE_DESHABILITADO'
  | 'NAS_VERIFICADO_VISOR_PENDIENTE' | 'COMPLETADO' | 'ELIMINACION_INCIERTA';

/** Same entry for ordinary confirmation, manual regularization and daily invocation.
 * No scheduler, startup work or implicit enablement. Domain hooks are separate. */
export class ArchivadoMoveService {
  constructor(private readonly repo: ArchivadoRepository, private readonly r2: ArchivadoR2,
    private readonly nas: ArchivadoNas, private readonly disponibilidad: DisponibilidadArchivado,
    private readonly politica: { eliminacionRealHabilitada: boolean; autorizacionDurableRequerida?:boolean } = { eliminacionRealHabilitada: false }) {}

  async procesarUno(empresa: string, clienteId: number, expedienteId?: number | null): Promise<ResultadoMove> {
    const row = await this.repo.reclamar(empresa, clienteId, expedienteId);
    if (!row) return 'SIN_TRABAJO';
    return this.disponibilidad.conExclusion
      ? this.disponibilidad.conExclusion(row,()=>this.procesarReclamado(row)) : this.procesarReclamado(row);
  }
  /**
   * Procesa exclusivamente una reserva documental identificada.
   * Reutiliza el movimiento institucional, sin seleccionar otros trabajos.
   */
  async procesarReservaExacta(
    reservaId: number,
    archivoId: number,
    documentoId: number,
    empresa: string,
    clienteId: number,
    expedienteId: number | null,
    version?: number,
  ): Promise<ResultadoMove> {
    const row = await this.repo.reclamarReservaExacta(
      reservaId, archivoId, documentoId, empresa, clienteId, expedienteId, ...(version===undefined?[]:[version]),
    );
    if (!row) return 'SIN_TRABAJO';
    performanceEvent('physical.job.claimed',{conceptualPoint:'T13',reservationId:row.reserva_id,fileId:Number(row.archivo_id),documentId:Number(row.documento_id)});

    return this.disponibilidad.conExclusion
      ? this.disponibilidad.conExclusion(row, () => this.procesarReclamado(row))
      : this.procesarReclamado(row);
  }

  /** Exact NAS distribution through the institutional executor; never touches R2 or removes a master. */
  async procesarDistribucionExacta(id:string,actorId:number,workspaceId:number):Promise<'DISTRIBUCION_VERIFICADA'|'DIRECTA_DISPONIBLE'|'DIRECTA_NO_DISPONIBLE'|'CONCILIACION_REQUERIDA'|'RETIRADA_NO_AUTORIZADA'>{
    const inicial=await this.repo.leerDistribucionAutorizada(id,actorId,workspaceId);
    if(!this.disponibilidad.conExclusion)throw new Error('NM_DISTRIBUCION_EXCLUSION_REQUERIDA');
    return this.disponibilidad.conExclusion(inicial.origen,async()=>{
      const {distribucion:d,origen}=await this.repo.leerDistribucionAutorizada(id,actorId,workspaceId);
      if(d.modalidad==='DIRECTA')return d.deseada && origen.nas_estado==='VERIFICADO' ? 'DIRECTA_DISPONIBLE':'DIRECTA_NO_DISPONIBLE';
      if(!d.deseada)return 'RETIRADA_NO_AUTORIZADA';
      if(d.intento_abierto){
        if(d.intento_operacion!=='PUBLICAR'||!await this.repo.quiescenciaDistribucion(id))return 'CONCILIACION_REQUERIDA';
        const token=randomUUID();
        const claimed=await this.repo.reclamarDistribucion({id,generacion:d.generacion,token,actorId},'CONCILIAR',new Date(Date.now()+120000));
        const lease={id,generacion:claimed.generacion,token,actorId};
        // Positive-only reconciliation: a missing or unreadable destination never authorizes another COPY.
        const target:ContenidoArchivado={...origen,nm_contrato:false,nm_clase:'CUSTODIA_CONTABLE',ruta_relativa:d.ruta_relativa,
          sha256:d.sha256,tamano_bytes:d.tamano_bytes,reserva_id:d.id,staging_relativa:null};
        try{
          let proof:PruebaContenido;
          if(this.nas.recuperarPublicacionDesdeStaging){
            // The typed claim validates permanent ownership; recheck the exact domain/P4 identity
            // under the same owning physical session before touching the old attempt's staging.
            const fresh=await this.repo.leerDistribucionFocalAutorizada(id,actorId,workspaceId,
              Number(d.documento_id),Number(d.archivo_id));
            const current=fresh.distribucion;
            if(!current.deseada||String(current.generacion)!==String(lease.generacion)||current.lease_token!==token
              ||current.intento_id!==d.intento_id||String(current.intento_generacion)!==String(d.intento_generacion)
              ||current.staging_relativa!==d.staging_relativa||current.ruta_relativa!==d.ruta_relativa
              ||current.destino_id!==d.destino_id||current.sha256!==d.sha256
              ||String(current.tamano_bytes)!==String(d.tamano_bytes)
              ||!await this.repo.quiescenciaDistribucion(id))throw new Error('NM_RECUPERACION_CONTEXTO_CAMBIO');
            const renovar=()=>this.repo.renovarDistribucion(lease,new Date(Date.now()+120000));
            const result=await this.nas.recuperarPublicacionDesdeStaging(target,
              {id:d.intento_id!,generacion:String(d.intento_generacion),staging:d.staging_relativa!},renovar,
              async p=>{
                if(d.respuesta!==null)throw new Error('NM_RECUPERACION_RESPUESTA_PREVIA');
                await this.repo.registrarReanudacionDistribucion(lease,workspaceId,d.intento_id!,p);
              });
            proof=result.prueba;
            if(result.publicacion!=='YA_PRESENTE')await this.repo.responderDistribucion(lease,d.intento_id!,true,
              result.publicacion==='COLLISION'?'COLLISION':'OK');
            // A new independent read is required after the adapter's publication/collision check.
            proof=await this.nas.verificar(target);
          }else proof=await this.nas.verificar(target);
          if(proof.sha256!==d.sha256||proof.bytes!==Number(d.tamano_bytes))throw new Error('NM_DISTRIBUCION_INTEGRIDAD');
          const evidenciaSha256=createHash('sha256').update(JSON.stringify({id,proof,intento:d.intento_id,origen:'CONCILIACION_POSITIVA'})).digest('hex');
          const audit=await this.repo.acreditarDistribucion(lease,workspaceId,{...proof,evidenciaSha256});
          await this.repo.finalizarDistribucion(lease,audit);return 'DISTRIBUCION_VERIFICADA';
        }catch(error){return this.falloDistribucion(lease,workspaceId,d.intento_id!,error);}
      }
      if(origen.nas_estado!=='VERIFICADO'||!this.nas.leerContenido)throw new Error('NM_MAESTRO_NAS_NO_DISPONIBLE');
      const token=randomUUID(),operacion=['VERIFICADO','INCIERTO'].includes(d.nas_estado)?'VERIFICAR':'PUBLICAR';
      const claimed=await this.repo.reclamarDistribucion({id,generacion:d.generacion,token,actorId},operacion,new Date(Date.now()+120000));
      const lease={id,generacion:claimed.generacion,token,actorId};
      const intento=operacion==='PUBLICAR'?randomUUID():null;
      const destino:ContenidoArchivado={...origen,nm_contrato:false,nm_clase:'CUSTODIA_CONTABLE',
        ruta_relativa:d.ruta_relativa,sha256:d.sha256,tamano_bytes:d.tamano_bytes,
        reserva_id:intento??d.id,staging_relativa:null};
      try {
        if(intento)await this.repo.iniciarDistribucion(lease,intento,null);
        const renovar=()=>this.repo.renovarDistribucion(lease,new Date(Date.now()+120000));
        await transferirContenidoNas(destino,{leer:async()=>this.nas.leerContenido!(origen)},this.nas,renovar,
          async ruta=>{const esperada=d.ruta_relativa.slice(0,d.ruta_relativa.lastIndexOf('/'))+'/staging-'+intento;
            if(ruta!==esperada)throw new Error('NM_STAGING_DISTRIBUCION_NO_COINCIDE');},operacion==='VERIFICAR');
        // Await a new independent read even if the adapter already verified publication.
        const proof=await this.nas.verificar(destino);
        if(proof.sha256!==d.sha256||proof.bytes!==Number(d.tamano_bytes))throw new Error('NM_DISTRIBUCION_INTEGRIDAD');
        if(intento)await this.repo.responderDistribucion(lease,intento,true,'OK');
        await renovar();
        const evidenciaSha256=createHash('sha256').update(JSON.stringify({id,destinoId:d.destino_id,ruta:d.ruta_relativa,proof,intento})).digest('hex');
        const auditoria=await this.repo.acreditarDistribucion(lease,workspaceId,{...proof,evidenciaSha256});
        await this.repo.finalizarDistribucion(lease,auditoria);
        return 'DISTRIBUCION_VERIFICADA';
      } catch(error){
        // All adapter awaits/finally blocks have settled. Do not infer this from lease expiry or process absence.
        return this.falloDistribucion(lease,workspaceId,intento,error);
      }
    });
  }

  private async falloDistribucion(lease:Parameters<ArchivadoRepository['marcarDistribucionIncierta']>[0],
    workspaceId:number,intento:string|null,error:unknown):Promise<never>{
    const codigo=(e:unknown)=>{
      const value=e as {code?:unknown;message?:unknown;name?:unknown};
      return [value?.code,value?.message,value?.name].find(v=>typeof v==='string'&&/^[A-Za-z0-9_]{1,100}$/.test(v)) as string|undefined;
    };
    const errors:unknown[]=[error];
    const raw=(error as {diagnosticoSmb?:import('./archivado-smb.adapter').DiagnosticoSmb})?.diagnosticoSmb;
    const smb=raw?{fase:['get','put','mkdir','rename','allinfo'].includes(raw.fase)?raw.fase:'UNKNOWN',
      ntStatus:Array.isArray(raw.ntStatus)?raw.ntStatus.filter(x=>/^NT_STATUS_[A-Z0-9_]{1,64}$/.test(x)).slice(0,8):[],
      exitCode:Number.isInteger(raw.exitCode)&&Number(raw.exitCode)>=0&&Number(raw.exitCode)<=255?raw.exitCode:null,
      signal:typeof raw.signal==='string'&&/^SIG[A-Z0-9]{1,12}$/.test(raw.signal)?raw.signal:null,timeout:raw.timeout===true}:undefined;
    const detail={original:codigo(error)??'ERROR_NO_SANITIZADO',...(smb?{smb}:{})};
    try{if(intento)await this.repo.registrarEjecutorDistribucionDetenido(lease,workspaceId,intento,detail);}catch(e){errors.push(e);}
    try{await this.repo.marcarDistribucionIncierta(lease,'NM_DISTRIBUCION_REQUIERE_CONCILIACION');}catch(e){
      errors.push(e);
      try{if(intento)await this.repo.registrarEjecutorDistribucionDetenido(lease,workspaceId,intento,
        {...detail,secundario:codigo(e)??'ERROR_NO_SANITIZADO'});}catch(audit){errors.push(audit);}
    }
    if(errors.length>1)throw new AggregateError(errors,'NM_DISTRIBUCION_FALLO_Y_DIAGNOSTICO');
    throw error;
  }

  private async limpiarOrigenMaterializacion(row:ArchivadoRow,lease:LeaseArchivado):Promise<void>{
    const o=row.contexto?.origenMaterializacion;if(!o)return;
    if(!this.r2.comprobarOrigen||!this.r2.verificarOrigen||!this.r2.eliminarOrigen
      ||!await this.disponibilidad.verificarOrigenMaterializacion?.(row))throw new Error('ARCHIVADO_ORIGEN_REFERENCIAS_PENDIENTES');
    const eventos=(row.evidencia??[]).filter(e=>e?.datos?.key===o.key);
    const intentos=eventos.filter(e=>e.evento==='ORIGEN_INTENTO');
    const previo=intentos.at(-1);
    const respuesta=eventos.find(e=>e.evento==='ORIGEN_RESPUESTA'&&e.datos.intento===previo?.datos.intento);
    if(await this.r2.comprobarOrigen(row)==='AUSENTE'){
      if(!previo||!respuesta||respuesta.datos.http<200||respuesta.datos.http>=300
        ||!(Date.parse(respuesta.fecha)>=Date.parse(previo.fecha)))throw new Error('ARCHIVADO_ORIGEN_ELIMINACION_INCIERTA');
      await this.repo.evidenciaOrigen(lease,'ORIGEN_AUSENCIA',{key:o.key,intento:previo.datos.intento});return;
    }
    if(previo)throw new Error('ARCHIVADO_ORIGEN_ELIMINACION_INCIERTA');
    const proof=await this.r2.verificarOrigen(row);
    if(this.r2.requiereVerificacionParaEliminar?.()
      &&(!proof?.etag||proof.sha256!==row.sha256||proof.bytes!==Number(row.tamano_bytes)))
      throw new Error('ARCHIVADO_DELETE_IDENTIDAD_NO_ACREDITADA');
    await this.repo.renovar(lease);
    const intento=randomUUID();
    await this.repo.evidenciaOrigen(lease,'ORIGEN_INTENTO',{key:o.key,bucket:o.bucket,intento,
      cuenta:row.r2_cuenta,reservaId:row.reserva_id,sha256:row.sha256,bytes:Number(row.tamano_bytes),
      ...(proof?{etag:proof.etag}:{})});
    const response=await this.r2.eliminarOrigen(row);
    if(response.http<200||response.http>=300)throw new Error('ARCHIVADO_ORIGEN_DELETE_NO_EXITOSO');
    await this.repo.evidenciaOrigen(lease,'ORIGEN_RESPUESTA',{key:o.key,intento,http:response.http,requestId:response.requestId});
    if(await this.r2.comprobarOrigen(row)!=='AUSENTE')throw new Error('ARCHIVADO_ORIGEN_AUSENCIA_NO_CONFIRMADA');
    await this.repo.evidenciaOrigen(lease,'ORIGEN_AUSENCIA',{key:o.key,intento});
  }

  private async procesarReclamado(row: ArchivadoRow): Promise<ResultadoMove> {
    const lease: LeaseArchivado = { id: row.id, token: row.lease_token, generacion: row.generacion };
    let intentoId = row.eliminacion_intento_id;
    let intentoIniciado = ['ELIMINACION_INICIADA','ELIMINACION_INCIERTA'].includes(row.r2_estado);
    const comprobarPrueba = (p: PruebaContenido) => {
      if (p.sha256 !== row.sha256 || !Number.isSafeInteger(p.bytes) || p.bytes !== Number(row.tamano_bytes)) {
        throw new Error('ARCHIVADO_INTEGRIDAD_NO_COINCIDE');
      }
    };
    try {
      const identidad = this.r2.identidad();
      if (identidad.cuenta !== row.r2_cuenta || identidad.bucket !== row.r2_bucket) throw new Error('ARCHIVADO_ENTORNO_NO_COINCIDE');
      if (!row.confirmado_en || !row.archivo_id || !row.documento_id || !row.version) throw new Error('ARCHIVADO_NO_CONFIRMADO');
      if (row.r2_key.startsWith('documentos/tmp/')) throw new Error('ARCHIVADO_TEMP_EXCLUIDO');
      if(row.contexto?.modo==='NUEVO_TARDIO' && !intentoIniciado){
        if(!this.r2.materializar)throw new Error('ARCHIVADO_MATERIALIZADOR_REQUERIDO');
        await this.r2.materializar(row);await this.repo.materializado(lease);
      }
      if(await this.r2.comprobar(row)==='AUSENTE')await this.repo.observarAusencia(lease,intentoIniciado);
      const renovacion = () => this.repo.renovar(lease);
      await renovacion();
      const transfer=performanceSpan('io.nas.publish_or_verify',{reservationId:row.reserva_id});
      await transferirContenidoNas(row,this.r2,this.nas,renovacion,
        ruta=>this.repo.registrarStaging(lease,ruta),row.nas_estado==='VERIFICADO'||intentoIniciado);transfer();
      // Persist NAS availability before exercising the actual viewer query.
      await this.repo.nasVerificado(lease,row.sha256,Number(row.tamano_bytes),false);
      const lectura = await this.disponibilidad.verificarLectura(row);
      if (lectura) {await this.repo.nasVerificado(lease,row.sha256,Number(row.tamano_bytes),true);performanceEvent('physical.availability.verified',{conceptualPoint:'T14',reservationId:row.reserva_id,bytes:Number(row.tamano_bytes)});}
      if (!lectura) {
        await this.repo.liberar(lease,'ARCHIVADO_VISOR_PENDIENTE',intentoIniciado);
        return 'NAS_VERIFICADO_VISOR_PENDIENTE';
      }
      const origen = await this.r2.comprobar(row);
      if (origen === 'AUSENTE') {
        // Lost DELETE response plus 404 is not proof of authorship.
        if (intentoIniciado && pruebaEliminacionCoherente({intentoId,respuestaIntentoId:row.delete_respuesta_intento_id,
            ausenciaIntentoId:intentoId,intencionEn:row.eliminacion_iniciada_en?new Date(row.eliminacion_iniciada_en).getTime():NaN,
            respuestaEn:row.delete_respuesta_en?new Date(row.delete_respuesta_en).getTime():NaN,
            ausenciaEn:Date.now(),acreditacionEn:Date.now(),http:row.delete_respuesta_http})) {
          await this.repo.completar(lease,intentoId!); return 'COMPLETADO';
        }
        if (intentoIniciado) {
          await this.repo.liberar(lease,'ARCHIVADO_DELETE_AUTORIA_INCIERTA',true);
          return 'ELIMINACION_INCIERTA';
        }
        throw new Error('ARCHIVADO_ORIGEN_AUSENTE_SIN_DELETE');
      }
      // The existing permanent accounting flag never authorizes a new master class.
      // Do not clear a pending deletion attempt or invent COMPLETADO to expose NAS.
      if(row.nm_contrato===true && ['MAESTRO_OC_OS','MAESTRO_RECEPCION'].includes(row.nm_clase??'')
        && !intentoIniciado && !await this.repo.claseMaestraDeleteAutorizada(row,lease)){
        await this.repo.suspenderMaestroSinDelete(row,lease);
        return 'NAS_VERIFICADO_DELETE_DESHABILITADO';
      }
      if (!this.politica.eliminacionRealHabilitada) {
        await this.repo.liberar(lease,'ARCHIVADO_DELETE_DESHABILITADO',intentoIniciado);
        return 'NAS_VERIFICADO_DELETE_DESHABILITADO';
      }
      // An unknown previous request may still be in flight. Never issue another DELETE,
      // even when a later HEAD currently observes the object present.
      if(intentoIniciado){
        await this.repo.liberar(lease,'ARCHIVADO_DELETE_AUTORIA_INCIERTA',true);
        return 'ELIMINACION_INCIERTA';
      }
      if(row.contexto?.origenFisico && row.contexto.origenFisico.key!==row.r2_key)
        throw new Error('ARCHIVADO_ORIGEN_PREVIO_REQUIERE_REGULARIZACION');
      if (!await this.disponibilidad.verificarReferenciasYExclusion(row)) throw new Error('ARCHIVADO_REFERENCIAS_O_EXCLUSION_PENDIENTES');
      // Recheck NAS and application availability immediately before destructive work.
      comprobarPrueba(await this.nas.verificar(row));
      if (!await this.disponibilidad.verificarLectura(row)) throw new Error('ARCHIVADO_VISOR_NO_DISPONIBLE');
      let pruebaDelete: {etag:string;sha256:string;bytes:number}|undefined;
      if(this.politica.autorizacionDurableRequerida){
        const decision=await this.disponibilidad.autorizarEliminacion?.(row);
        if(!decision)throw new Error('ARCHIVADO_DELETE_PRODUCCION_NO_AUTORIZADO');
        if(!this.r2.verificarParaEliminar)throw new Error('ARCHIVADO_DELETE_IDENTIDAD_NO_ACREDITADA');
        const proof=await this.r2.verificarParaEliminar(row);
        if(!proof?.etag)throw new Error('ARCHIVADO_DELETE_IDENTIDAD_NO_ACREDITADA');
        comprobarPrueba(proof);
        pruebaDelete=proof;
        await this.repo.autorizarEliminacion(lease,{...decision,r2:{cuenta:row.r2_cuenta,bucket:row.r2_bucket,
          key:row.r2_key,etag:proof.etag,sha256:proof.sha256,bytes:proof.bytes}});
      } else if(this.r2.requiereVerificacionParaEliminar?.()) {
        // Physical DEV needs the same object proof without inheriting PROD authorization.
        // The executor already owns the physical session; no new connection or transaction is acquired.
        if(!this.r2.verificarParaEliminar)throw new Error('ARCHIVADO_DELETE_IDENTIDAD_NO_ACREDITADA');
        const proof=await this.r2.verificarParaEliminar(row);
        if(!proof?.etag)throw new Error('ARCHIVADO_DELETE_IDENTIDAD_NO_ACREDITADA');
        comprobarPrueba(proof);
        pruebaDelete=proof;
      }
      await this.limpiarOrigenMaterializacion(row,lease);
      await renovacion();
      intentoId = randomUUID();
      await this.repo.iniciarEliminacion(lease,intentoId,pruebaDelete?{
        cuenta:row.r2_cuenta,bucket:row.r2_bucket,key:row.r2_key,reservaId:row.reserva_id,
        etag:pruebaDelete.etag,sha256:pruebaDelete.sha256,bytes:pruebaDelete.bytes}:undefined); intentoIniciado = true;
      const response = await this.r2.eliminarExacto(row);
      await this.repo.respuestaDelete(lease,intentoId,response.http,response.requestId);
      if (await this.r2.comprobar(row) !== 'AUSENTE') throw new Error('ARCHIVADO_AUSENCIA_NO_CONFIRMADA');
      await this.repo.completar(lease,intentoId!);return 'COMPLETADO';
    } catch (error) {
      const code = error instanceof Error && /^ARCHIVADO_[A-Z0-9_]+$/.test(error.message)
        ? error.message : 'ARCHIVADO_IO_ERROR';
      // A stale worker must never alter a new owner's record.
      if (code !== 'ARCHIVADO_LEASE_PERDIDO') await this.repo.liberar(lease,code,intentoIniciado);
      throw new Error(code);
    }
  }
}
