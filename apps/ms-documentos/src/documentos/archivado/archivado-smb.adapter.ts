import { performanceSpan } from '../../common/performance/documental-performance';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import type { ArchivadoNas, PruebaContenido, ContenidoArchivado } from './archivado-move.service';

type SmbConfig = { host: string; share: string; raiz: string; usuario: string; authFile: string; destino: string; production?: boolean };
export type DiagnosticoSmb={fase:string;ntStatus:string[];exitCode:number|null;signal:string|null;timeout:boolean};
/** DEV adapter only. Credentials are read by smbclient from a protected DEV auth file. */
export class ArchivadoSmbAdapter implements ArchivadoNas {
  constructor(private readonly config: SmbConfig) {
    if (!/^[A-Za-z0-9][A-Za-z0-9.-]{0,252}$/.test(config.host)
      || !/^[A-Z0-9_-]+$/i.test(config.share) || !/^[A-Z0-9_-]+$/i.test(config.usuario)
      || (config.raiz!=='' && !/^[A-Z0-9_-]+(?:\/[A-Z0-9_-]+)*$/i.test(config.raiz)))
      throw new Error('ARCHIVADO_SMB_DESTINO_NO_AUTORIZADO');
    if (!config.production && (config.host !== '192.168.0.198' || config.share !== 'GESTION-DOCUMENTARIA'
      || config.raiz !== '_DEV_DOCUMENTAL_PLATFORM' || config.usuario !== 'documental_platform_dev')) {
      throw new Error('ARCHIVADO_SMB_DESTINO_NO_AUTORIZADO');
    }
  }
  private ruta(row: ContenidoArchivado): string {
    const csv=/^documentos\/((?!0000)\d{4})\/(0[1-9]|1[0-2])\/([A-Z0-9_-]{1,20})\/CENTROS_COSTO\/CENTROS_COSTO_\1\2(0[1-9]|[12]\d|3[01])_\d{9}\.csv$/.exec(row.ruta_relativa);
    // Master admission is bound to persisted class/provenance, never inferred from a client path.
    const master=/^documentos\/(OC_OS|RECEPCIONES)\/([A-Z0-9]+(?:[-_][A-Z0-9]+)*)\/(.+)$/.exec(row.ruta_relativa);
    const principal=/^(OC|OS)_[0-9]{1,30}(?:__V(?:[2-9]|[1-9][0-9]+))?\.(pdf|png|jpg)$/;
    const recepcion=/^(OC|OS)_[0-9]{1,30}_[1-9][0-9]*__(?:GUIA_[A-Z0-9]+(?:[-_][A-Z0-9]+)*-[0-9]{1,30}_[0-9]{11}(?:__V(?:[2-9]|[1-9][0-9]+))?|NOTA_INGRESO_[0-9]{1,30})\.(pdf|png|jpg)$/;
    const masterValida=!!master && row.nm_contrato===true && master[2]===row.empresa_codigo
      && (master[1]==='OC_OS' && row.nm_clase==='MAESTRO_OC_OS' && principal.test(master[3])
        || master[1]==='RECEPCIONES' && row.nm_clase==='MAESTRO_RECEPCION' && recepcion.test(master[3]));
    const rutaValida=row.origen==='EXPEDIENTES_IMPORTACION'
      ?!!csv&&csv[3]===row.empresa_codigo&&/^[1-9]\d*$/.test(row.importacion_id??'')
        &&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(row.solicitud_id??'')
        &&Number.isFinite(Date.parse(`${csv[1]}-${csv[2]}-${csv[4]}T00:00:00Z`))
        &&new Date(`${csv[1]}-${csv[2]}-${csv[4]}T00:00:00Z`).toISOString().slice(0,10)===`${csv[1]}-${csv[2]}-${csv[4]}`
      :row.nm_contrato===true && row.nm_clase!=='CUSTODIA_CONTABLE' ? masterValida :/^documentos\/\d{4}\/(0[1-9]|1[0-2])\/[A-Z0-9]+(?:[-_][A-Z0-9]+)*\/[A-Z0-9_,-]+\.(pdf|png|jpg)$/.test(row.ruta_relativa);
    if (row.nas_destino !== this.config.destino
      || !rutaValida
      || row.ruta_relativa.length > 220) throw new Error('ARCHIVADO_SMB_RUTA_INVALIDA');
    return [this.config.raiz,row.ruta_relativa].filter(Boolean).join('/');
  }
  private comando(command: string, allowCollision = false, allowMissing = false): Promise<'OK' | 'COLLISION' | 'ABSENT'> {
    return new Promise((resolve,reject) => {
      const child = spawn('smbclient',[`//${this.config.host}/${this.config.share}`,'-A',this.config.authFile,'-m','SMB3','-c',command], {
        shell:false,stdio:['ignore','pipe','pipe'],
        env:{PATH:process.env.PATH ?? '/usr/bin:/bin',LANG:'C'},timeout:30000,
      });
      let output = ''; let overflow = false;
      const fallo=(message:string,code:number|null,signal:NodeJS.Signals|null)=>{
        const error=new Error(message) as Error&{diagnosticoSmb:DiagnosticoSmb};
        error.diagnosticoSmb={fase:/^(get|put|mkdir|rename|allinfo)\s/.exec(command)?.[1]??'UNKNOWN',
          ntStatus:[...new Set(output.match(/NT_STATUS_[A-Z0-9_]{1,64}/g)??[])].slice(0,8),
          exitCode:code,signal:signal??null,timeout:child.killed&&!overflow&&signal!==null};
        return error;
      };
      const collect = (b: Buffer) => { if (output.length + b.length > 16384) { overflow = true;child.kill(); } else output += b.toString(); };
      child.stdout!.on('data',collect);child.stderr!.on('data',collect);
      child.once('error',()=>reject(fallo('ARCHIVADO_SMB_EXEC_FAILED',null,null)));
      child.once('close',(code,signal)=>{
        const codes=output.match(/NT_STATUS_[A-Z0-9_]+/g) ?? [];
        if (!overflow && !signal && allowMissing && codes.length && codes.every(c=>['NT_STATUS_OBJECT_NAME_NOT_FOUND','NT_STATUS_OBJECT_PATH_NOT_FOUND'].includes(c))) return resolve('ABSENT');
        if (!overflow && !signal && allowCollision && codes.length && codes.every(c=>c==='NT_STATUS_OBJECT_NAME_COLLISION')) return resolve('COLLISION');
        if (overflow || signal || code !== 0 || codes.length) return reject(fallo('ARCHIVADO_SMB_IO_FAILED',code,signal));
        resolve('OK');
      });
    });
  }
  private async hash(file: string): Promise<PruebaContenido> {
    const h=createHash('sha256');let bytes=0;
    for await (const chunk of createReadStream(file)) { bytes+=chunk.length;h.update(chunk); }
    return {sha256:h.digest('hex'),bytes};
  }
  async leerParaVisor(row: ContenidoArchivado): Promise<Buffer> {
    const remote=this.ruta(row),dir=await mkdtemp(join(tmpdir(),'bbti-archive-view-'));
    try {
      const target=join(dir,'read.bin');await this.comando(`get ${remote} ${target}`);
      const p=await this.hash(target);
      if(p.bytes!==Number(row.tamano_bytes)||p.sha256!==row.sha256)throw new Error('ARCHIVADO_NAS_INTEGRIDAD');
      return await readFile(target);
    } finally {await rm(dir,{recursive:true,force:true});}
  }
  /** Same authorized path validator and SMB reader; streams verified spool without buffering the PDF. */
  async *leerContenido(row: ContenidoArchivado, maxBytes?: number): AsyncGenerator<Uint8Array> {
    if(maxBytes!==undefined){yield* this.leerAcotado(row,maxBytes);return;}
    const remote=this.ruta(row),dir=await mkdtemp(join(tmpdir(),'bbti-archive-source-'));
    try {
      const file=join(dir,'source.bin');await this.comando(`get ${remote} ${file}`);
      const p=await this.hash(file);
      if(p.bytes!==Number(row.tamano_bytes)||p.sha256!==row.sha256)throw new Error('ARCHIVADO_NAS_INTEGRIDAD');
      for await(const bytes of createReadStream(file))yield bytes;
    } finally {await rm(dir,{recursive:true,force:true});}
  }

  /** Bounded OCR path: a private FIFO provides backpressure instead of an unbounded SMB disk spool. */
  private async *leerAcotado(row:ContenidoArchivado,maxBytes:number):AsyncGenerator<Uint8Array>{
    const remote=this.ruta(row);
    if(!Number.isSafeInteger(maxBytes)||maxBytes<=0||Number(row.tamano_bytes)!==maxBytes)
      throw new Error('ARCHIVADO_NAS_LIMITE_INVALIDO');
    const dir=await mkdtemp(join(tmpdir(),'bbti-archive-pull-')),fifo=join(dir,'source.pipe');
    const env={PATH:process.env.PATH??'/usr/bin:/bin',LANG:'C'};
    let reader:ReturnType<typeof spawn>|undefined,child:ReturnType<typeof spawn>|undefined;
    const pending:Promise<unknown>[]=[];
    try{
      if(!/^\/[A-Za-z0-9_./-]+$/.test(fifo))throw new Error('ARCHIVADO_NAS_SPOOL_INVALIDO');
      const fifoOk=await new Promise<boolean>(resolve=>{
        const p=spawn('mkfifo',['-m','600',fifo],{shell:false,stdio:'ignore',env,timeout:5000});
        p.once('error',()=>resolve(false));p.once('close',(code,signal)=>resolve(code===0&&!signal));
      });
      if(!fifoOk)throw new Error('ARCHIVADO_NAS_FIFO_NO_DISPONIBLE');
      reader=spawn('cat',[fifo],{shell:false,stdio:['ignore','pipe','pipe'],env,timeout:35000});
      let failed=false,diagnostics=0;
      const collect=(b:Buffer)=>{diagnostics+=b.length;
        if(diagnostics>16384||/NT_STATUS_/.test(b.toString())){failed=true;if(diagnostics>16384){child?.kill();reader?.kill();}}
      };
      reader.stderr?.on('data',collect);
      const readDone=new Promise<boolean>(resolve=>{
        reader!.once('error',()=>resolve(false));reader!.once('close',(code,signal)=>resolve(code===0&&!signal));
      });
      pending.push(readDone);
      child=spawn('smbclient',[`//${this.config.host}/${this.config.share}`,'-A',this.config.authFile,'-m','SMB3',
        '-c',`get ${remote} ${fifo}`],{shell:false,stdio:['ignore','pipe','pipe'],env,timeout:30000});
      child.stdout?.on('data',collect);child.stderr?.on('data',collect);
      const transferDone=new Promise<boolean>(resolve=>{
        child!.once('error',()=>{reader?.kill();resolve(false);});
        child!.once('close',(code,signal)=>{if(code!==0||signal||failed)reader?.kill();resolve(code===0&&!signal&&!failed);});
      });
      pending.push(transferDone);
      const hash=createHash('sha256');let bytes=0;
      for await(const chunk of reader.stdout!){bytes+=chunk.length;
        if(bytes>maxBytes)throw new Error('ARCHIVADO_NAS_INTEGRIDAD');
        hash.update(chunk);yield chunk;
      }
      if(!await transferDone||!await readDone)throw new Error('ARCHIVADO_SMB_IO_FAILED');
      if(bytes!==maxBytes||hash.digest('hex')!==row.sha256)throw new Error('ARCHIVADO_NAS_INTEGRIDAD');
    }finally{
      if(child&&child.exitCode===null)child.kill();if(reader&&reader.exitCode===null)reader.kill();
      await Promise.allSettled(pending);
      await rm(dir,{recursive:true,force:true});
    }
  }

  async verificar(row: ContenidoArchivado): Promise<PruebaContenido> {
    const observed=performanceSpan('io.nas.independent_verify',{quality:'COMPOSITE_INTERVAL'});
    const remote=this.ruta(row),dir=await mkdtemp(join(tmpdir(),'bbti-archive-read-'));
    try {const target=join(dir,'read.bin');await this.comando(`get ${remote} ${target}`);
      const p=await this.hash(target);
      if (p.bytes!==Number(row.tamano_bytes)||p.sha256!==row.sha256) throw new Error('ARCHIVADO_NAS_INTEGRIDAD');observed('OK',p.bytes);return p;
    } finally {await rm(dir,{recursive:true,force:true});}
  }
  /** Resume only a stopped, durably owned attempt. Never creates directories, uploads or reads a source. */
  async recuperarPublicacionDesdeStaging(row:ContenidoArchivado,intento:{id:string;generacion:string;staging:string},
    renovar:()=>Promise<void>,antesPublicar:(proof:PruebaContenido)=>Promise<void>):Promise<{publicacion:'PUBLICADO'|'COLLISION'|'YA_PRESENTE';prueba:PruebaContenido}>{
    const remote=this.ruta(row);
    await renovar();
    if(await this.comando(`allinfo ${remote}`,false,true)!=='ABSENT')
      return{publicacion:'YA_PRESENTE',prueba:await this.verificar(row)};
    if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(intento.id)
      ||!/^[1-9][0-9]*$/.test(intento.generacion)
      ||intento.staging!==row.ruta_relativa.slice(0,row.ruta_relativa.lastIndexOf('/')+1)+`staging-${intento.id}/payload.bin`)
      throw new Error('NM_STAGING_INTENTO_NO_COINCIDE');
    const staging=[this.config.raiz,intento.staging].filter(Boolean).join('/');
    const dir=await mkdtemp(join(tmpdir(),'bbti-archive-resume-'));
    try{
      const local=join(dir,'staging.bin');
      if(await this.comando(`get ${staging} ${local}`,false,true)==='ABSENT')throw new Error('NM_STAGING_AUSENTE');
      const proof=await this.hash(local);
      if(proof.bytes!==Number(row.tamano_bytes)||proof.sha256!==row.sha256)throw new Error('NM_STAGING_INTEGRIDAD');
      await renovar();await antesPublicar(proof);await renovar();
      // SMB rename without replace; a racing destination is accepted only after full verification.
      // An uncertain response is never retried here: the next invocation can reconcile the destination.
      const result=await this.comando(`rename ${staging} ${remote}`,true);
      return{publicacion:result==='COLLISION'?'COLLISION':'PUBLICADO',prueba:await this.verificar(row)};
    }finally{await rm(dir,{recursive:true,force:true});}
  }
  async publicarSinReemplazo(row: ContenidoArchivado, source: AsyncIterable<Uint8Array>, renovar: () => Promise<void>, registrarStaging: (ruta: string) => Promise<void>): Promise<PruebaContenido> {
    const remote=this.ruta(row),dir=await mkdtemp(join(tmpdir(),'bbti-archive-copy-'));
    try {
      const local=join(dir,'payload.bin'),expected=Number(row.tamano_bytes);
      if (!Number.isSafeInteger(expected)||expected<=0) throw new Error('ARCHIVADO_TAMANO_INVALIDO');
      let bytes=0;const hash=createHash('sha256');
      const check = new Transform({transform(chunk:Buffer,_encoding,callback){bytes+=chunk.length;
        if(bytes>expected)return callback(new Error('ARCHIVADO_R2_TAMANO_EXCEDIDO'));
        hash.update(chunk);callback(null,chunk);}});
      const bodyObserved=performanceSpan('io.nas.source_body_hash',{quality:'COMPOSITE_INTERVAL'});
      await pipeline(source,check,createWriteStream(local,{flags:'wx',mode:0o600}));bodyObserved('OK',bytes);
      if(bytes!==expected||hash.digest('hex')!==row.sha256)throw new Error('ARCHIVADO_R2_INTEGRIDAD');
      if((await stat(local)).size!==expected)throw new Error('ARCHIVADO_SPOOL_INTEGRIDAD');
      await renovar();
      const parts=remote.split('/');let parent='';
      for(const segment of parts.slice(0,-1)){parent=parent?`${parent}/${segment}`:segment;await this.comando(`mkdir ${parent}`,true);}
      const stagingId=row.origen==='EXPEDIENTES_IMPORTACION'?row.solicitud_id:row.reserva_id;
      if (!/^[0-9a-f-]{36}$/.test(stagingId??'')) throw new Error('ARCHIVADO_RESERVA_INVALIDA');
      const relativa=`${row.ruta_relativa.slice(0,row.ruta_relativa.lastIndexOf('/'))}/staging-${stagingId}`;
      if (row.staging_relativa && row.staging_relativa!==relativa) throw new Error('ARCHIVADO_STAGING_NO_COINCIDE');
      await registrarStaging(relativa);
      const staging=[this.config.raiz,relativa].filter(Boolean).join('/');
      await this.comando(`mkdir ${staging}`,true);
      const uploaded=join(dir,'uploaded.bin');
      const previous=await this.comando(`get ${staging}/payload.bin ${uploaded}`,false,true);
      if(previous==='ABSENT') {
        await this.comando(`put ${local} ${staging}/payload.bin`);
        await this.comando(`get ${staging}/payload.bin ${uploaded}`);
      }
      const p=await this.hash(uploaded);
      if(p.bytes!==expected||p.sha256!==row.sha256)throw new Error('ARCHIVADO_NAS_STAGING_INTEGRIDAD');
      await renovar();
      // No -f. Existing target is accepted only after full identity verification.
      await this.comando(`rename ${staging}/payload.bin ${remote}`,true);
      return await this.verificar(row);
    } finally { await rm(dir,{recursive:true,force:true}); }
  }
}
