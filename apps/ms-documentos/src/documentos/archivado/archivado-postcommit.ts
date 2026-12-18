import { performanceEvent, observeNative, flushPerformance } from '../../common/performance/documental-performance';
import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';

export type ModalidadPlanificacionArchivado='DOCUMENTO'|'ARCHIVO_EXACTO';
export type ModalidadDespachoArchivado='ORDINARIO'|'ARCHIVO_EXACTO';
export type ActorArchivadoPostcommit={documentoId:number;archivoId:number;actorId:number;workspaceId?:number;modalidadDespacho?:ModalidadDespachoArchivado;distribucionIds?:string[]};

/** Collects domain intents; never performs I/O until the outer commit resolves. */
@Injectable()
export class ArchivadoPostcommit {
  private readonly scope = new AsyncLocalStorage<{documentos:Set<number>;archivos:Set<number>;actores:Map<number,ActorArchivadoPostcommit>}>();
  private processor?: (documentos: number[],archivos:number[],actores?:ActorArchivadoPostcommit[]) => Promise<void>;
  registrar(documentoId: number,archivoId:number,actor?:{actorId:number;workspaceId?:number;modalidadDespacho?:ModalidadDespachoArchivado;distribucionIds?:string[]}) {
    const scope=this.scope.getStore();
    const exacta=actor?.modalidadDespacho==='ARCHIVO_EXACTO';
    if(exacta&&(!scope||!Number.isSafeInteger(documentoId)||documentoId<=0
      ||!Number.isSafeInteger(archivoId)||archivoId<=0
      ||!Number.isSafeInteger(actor?.actorId)||Number(actor?.actorId)<=0
      ||!Number.isSafeInteger(actor?.workspaceId)||Number(actor?.workspaceId)<=0))
      throw new Error('ARCHIVADO_POSTCOMMIT_FOCAL_INVALIDO');
    if(exacta&&actor?.distribucionIds!==undefined&&
      (!Array.isArray(actor.distribucionIds)||actor.distribucionIds.some(id=>
        typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))))
      throw new Error('ARCHIVADO_POSTCOMMIT_DISTRIBUCION_INVALIDA');
    const anterior=scope?.actores.get(archivoId);
    // A focal transaction cannot transport ordinary intents.
    if(scope&&scope.archivos.size){
      const contieneFocal=[...scope.actores.values()].some(
        a=>a.modalidadDespacho==='ARCHIVO_EXACTO');
      if((exacta&&!contieneFocal)||(!exacta&&contieneFocal))
        throw new Error('ARCHIVADO_POSTCOMMIT_INTENCION_INCOMPATIBLE');
    }
    if(anterior&&(exacta||anterior.modalidadDespacho==='ARCHIVO_EXACTO')){
      if(!actor||anterior.documentoId!==documentoId
        ||anterior.actorId!==actor.actorId||anterior.workspaceId!==actor.workspaceId
        ||anterior.modalidadDespacho!==actor.modalidadDespacho)
        throw new Error('ARCHIVADO_POSTCOMMIT_INTENCION_INCOMPATIBLE');
    }
    if(exacta&&scope?.archivos.has(archivoId)&&!anterior)
      throw new Error('ARCHIVADO_POSTCOMMIT_INTENCION_INCOMPATIBLE');
    const obligaciones=exacta?[...new Set([
      ...(anterior?.distribucionIds??[]),
      ...(actor?.distribucionIds??[])
    ])]:undefined;
    if(exacta&&!obligaciones?.length)
      throw new Error('ARCHIVADO_POSTCOMMIT_OBLIGACIONES_REQUERIDAS');
    scope?.documentos.add(documentoId);scope?.archivos.add(archivoId);
    if(scope&&actor&&Number.isSafeInteger(actor.actorId)&&actor.actorId>0)
      scope.actores.set(archivoId,{documentoId,archivoId,...actor,
        ...(exacta?{distribucionIds:obligaciones}:{})});
  }
  conectar(processor: (documentos: number[],archivos:number[],actores?:ActorArchivadoPostcommit[]) => Promise<void>) { this.processor = processor; }
  async ejecutar<T>(commit: () => Promise<T>): Promise<T> {
    if (this.scope.getStore()) return commit();
    const documentos = {documentos:new Set<number>(),archivos:new Set<number>(),actores:new Map<number,ActorArchivadoPostcommit>()};
    const result = await this.scope.run(documentos, commit);
    // A failed commit never reaches here. Durable intents survive any I/O failure.
    if (documentos.archivos.size && this.processor) {
      const processor=this.processor;
      // P3/P5 intents are already durable. Dispatch the same executor without
      // extending the business response through SMB I/O or other group copies.
      // A process interruption leaves the existing daily/manual recovery intact.
      performanceEvent('physical.dispatch.scheduled');
      const job=Promise.resolve().then(()=>{performanceEvent('physical.dispatch.start');return documentos.actores.size
        ? processor([...documentos.documentos],[...documentos.archivos],[...documentos.actores.values()])
        : processor([...documentos.documentos],[...documentos.archivos]);})
        .catch(()=>{performanceEvent('physical.dispatch.failed',{outcome:'ERROR'}); /* durable reservation/distribution retains retry evidence */ });
      observeNative(job,()=>{performanceEvent('physical.dispatch.finished');flushPerformance();});
    }
    return result;
  }
}

/** Optional bridge keeps legacy/test construction valid without creating a second runtime. */
export function ejecutarConfirmacion<T>(
  bridge: { conConfirmacion?: <R>(work: () => Promise<R>) => Promise<R> } | undefined,
  work: () => Promise<T>,
): Promise<T> { return bridge?.conConfirmacion ? bridge.conConfirmacion(work) : work(); }
