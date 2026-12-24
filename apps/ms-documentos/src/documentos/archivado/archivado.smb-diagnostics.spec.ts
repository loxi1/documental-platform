import {EventEmitter} from 'node:events';
import {spawn} from 'node:child_process';
import {ArchivadoSmbAdapter} from './archivado-smb.adapter';
jest.mock('node:child_process',()=>({spawn:jest.fn()}));
function fixture(){
 const child:any=new EventEmitter();child.stdout=new EventEmitter();child.stderr=new EventEmitter();child.killed=false;child.kill=jest.fn(()=>{child.killed=true;return true});
 (spawn as jest.Mock).mockReturnValue(child);
 const adapter=new ArchivadoSmbAdapter({host:'192.168.0.198',share:'GESTION-DOCUMENTARIA',raiz:'_DEV_DOCUMENTAL_PLATFORM',usuario:'documental_platform_dev',authFile:'/private/SECRET',destino:'SYNOLOGY_DEV'});
 return{child,run:(collision=false,missing=false)=>(adapter as any).comando('rename private-source private-target',collision,missing)};
}
afterEach(()=>jest.clearAllMocks());
it('records only phase, NT_STATUS and process outcome, never raw output or command paths',async()=>{
 const h=fixture(),p=h.run();h.child.stderr.emit('data',Buffer.from('SECRET credential/path NT_STATUS_ACCESS_DENIED'));h.child.emit('close',1,null);
 const e=await p.catch((x:Error)=>x);expect(e.message).toBe('ARCHIVADO_SMB_IO_FAILED');expect(e.diagnosticoSmb).toEqual({fase:'rename',ntStatus:['NT_STATUS_ACCESS_DENIED'],exitCode:1,signal:null,timeout:false});expect(JSON.stringify(e)).not.toContain('SECRET');expect(JSON.stringify(e)).not.toContain('private-source');
});
it.each([false,true])('distinguishes external signal from spawn timeout kill marker=%s',async killed=>{
 const h=fixture(),p=h.run();h.child.killed=killed;h.child.emit('close',null,'SIGTERM');const e=await p.catch((x:Error)=>x);expect(e.diagnosticoSmb.signal).toBe('SIGTERM');expect(e.diagnosticoSmb.timeout).toBe(killed);
});
it('output overflow remains failure and is not reported as timeout',async()=>{
 const h=fixture(),p=h.run();h.child.stderr.emit('data',Buffer.alloc(17000));h.child.emit('close',null,'SIGTERM');const e=await p.catch((x:Error)=>x);expect(e.diagnosticoSmb.timeout).toBe(false);expect(h.child.kill).toHaveBeenCalled();
});
it('preserves recognized absence semantics',async()=>{const h=fixture(),p=h.run(false,true);h.child.stderr.emit('data',Buffer.from('NT_STATUS_OBJECT_NAME_NOT_FOUND'));h.child.emit('close',1,null);expect(await p).toBe('ABSENT')});
it('preserves collision semantics',async()=>{const h=fixture(),p=h.run(true);h.child.stderr.emit('data',Buffer.from('NT_STATUS_OBJECT_NAME_COLLISION'));h.child.emit('close',1,null);expect(await p).toBe('COLLISION')});
it('preserves EXEC_FAILED while collecting no raw spawn exception',async()=>{const h=fixture(),p=h.run();h.child.emit('error',new Error('SECRET binary/path'));const e=await p.catch((x:Error)=>x);expect(e.message).toBe('ARCHIVADO_SMB_EXEC_FAILED');expect(e.diagnosticoSmb.exitCode).toBeNull();expect(JSON.stringify(e)).not.toContain('SECRET')});
