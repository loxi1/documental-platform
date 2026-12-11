import { Readable } from 'node:stream';
import { createHash } from 'node:crypto';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { R2CargaSeguraStorage } from './carga-segura.storage';

jest.mock('@documental/database',()=>({sql:{reserve:jest.fn()}}));
describe('NM persisted upload byte proof (offline)',()=>{
 const bytes=Buffer.from('NM synthetic bytes'),hash=createHash('sha256').update(bytes).digest('hex');
 const input={provider:'r2' as const,bucket:'synthetic',key:'documentos/2026/12/BBTEC/50__guide.pdf',operationIdentity:'nm:50:1:original-fence',hashSha256:hash,tamanoBytes:bytes.length};
 function scenario(over:any={}){
  const adapter=new R2CargaSeguraStorage({get:()=>undefined} as any);
  const send=jest.fn(async(_command:unknown)=>({Body:Readable.from([bytes]),ContentLength:bytes.length,Metadata:{sha256:hash,'operation-id':input.operationIdentity},...over}));
  (adapter as any).client={send};return {adapter,send};
 }
 it('requires actual GET bytes with original operation/fence identity; no HEAD/PUT/DELETE',async()=>{
  const h=scenario();await h.adapter.verificarUploadNm(input);
  expect(h.send).toHaveBeenCalledTimes(1);expect(h.send.mock.calls[0][0]).toBeInstanceOf(GetObjectCommand);
 });
 it.each([
  {ContentLength:bytes.length+1},
  {Metadata:{sha256:hash,'operation-id':'another-operation'}},
  {Metadata:{sha256:'0'.repeat(64),'operation-id':input.operationIdentity}},
  {Body:Readable.from([Buffer.alloc(bytes.length)])},
  {Body:Readable.from([bytes.subarray(0,2)])},
 ])('rejects missing, corrupt or foreign evidence %#',async over=>{const h=scenario(over);await expect(h.adapter.verificarUploadNm(input)).rejects.toThrow();});
 it('does not accept a stream that fails after partial content',async()=>{
  const h=scenario({Body:Readable.from((async function*(){yield bytes.subarray(0,2);throw new Error('IO_LOST');})())});
  await expect(h.adapter.verificarUploadNm(input)).rejects.toThrow('IO_LOST');
 });
});
