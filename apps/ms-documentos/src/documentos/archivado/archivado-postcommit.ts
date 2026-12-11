import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';

export type ActorArchivadoPostcommit={documentoId:number;archivoId:number;actorId:number;workspaceId?:number};

/** Collects domain intents; never performs I/O until the outer commit resolves. */
@Injectable()
export class ArchivadoPostcommit {
  private readonly scope = new AsyncLocalStorage<{documentos:Set<number>;archivos:Set<number>;actores:Map<number,ActorArchivadoPostcommit>}>();
  private processor?: (documentos: number[],archivos:number[],actores?:ActorArchivadoPostcommit[]) => Promise<void>;
  registrar(documentoId: number,archivoId:number,actor?:{actorId:number;workspaceId?:number}) {
    const scope=this.scope.getStore();scope?.documentos.add(documentoId);scope?.archivos.add(archivoId);
    if(scope&&actor&&Number.isSafeInteger(actor.actorId)&&actor.actorId>0)scope.actores.set(archivoId,{documentoId,archivoId,...actor});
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
      void Promise.resolve().then(()=>documentos.actores.size
        ? processor([...documentos.documentos],[...documentos.archivos],[...documentos.actores.values()])
        : processor([...documentos.documentos],[...documentos.archivos]))
        .catch(()=>{ /* durable reservation/distribution retains retry evidence */ });
    }
    return result;
  }
}

/** Optional bridge keeps legacy/test construction valid without creating a second runtime. */
export function ejecutarConfirmacion<T>(
  bridge: { conConfirmacion?: <R>(work: () => Promise<R>) => Promise<R> } | undefined,
  work: () => Promise<T>,
): Promise<T> { return bridge?.conConfirmacion ? bridge.conConfirmacion(work) : work(); }
