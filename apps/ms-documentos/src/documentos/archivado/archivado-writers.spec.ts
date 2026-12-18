const mockReserve = jest.fn();
const mockUnsafe = jest.fn();
const mockDatabase = () => ({
  sql: { reserve: mockReserve, unsafe: mockUnsafe },
});
jest.mock('@documental/database', () => mockDatabase());
// Runtime Jest supports ESM mocking; installed ambient types omit this API.
const esmJest = jest as typeof jest & {
  unstable_mockModule(
    moduleName: string,
    factory: typeof mockDatabase
  ): typeof jest;
};
esmJest.unstable_mockModule('@documental/database', mockDatabase);

import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { GetObjectCommand,PutObjectCommand,DeleteObjectCommand } from '@aws-sdk/client-s3';
import { R2CargaSeguraStorage } from '../carga-segura/carga-segura.storage';
import { DocumentosUploadService } from '../documentos-upload.service';
import { poseeExclusionFisica } from './archivado-exclusion';
describe('Todos los escritores R2 institucionales usan exclusión con feature habilitada',()=>{
 const body=Buffer.from('synthetic-writer-test'),hash=createHash('sha256').update(body).digest('hex');
 let config:any,connection:any,send:jest.Mock,storage:R2CargaSeguraStorage;
 beforeEach(async()=>{
  const dynamicDatabase=await import('@documental/database');
  const staticDatabase=jest.requireMock('@documental/database');
  expect(dynamicDatabase.sql.reserve).toBe(mockReserve);
  expect(dynamicDatabase.sql.unsafe).toBe(mockUnsafe);
  expect(staticDatabase.sql.reserve).toBe(mockReserve);
  expect(staticDatabase.sql.unsafe).toBe(mockUnsafe);
  config={get:(k:string)=>({R2_NAS_ARCHIVE_ENABLED:'true',R2_ACCOUNT_ID:'dev'} as any)[k]};
  expect(config.get('R2_NAS_ARCHIVE_ENABLED')).toBe('true');
  connection={unsafe:jest.fn(async(q:string)=>{
   if(q.includes('pg_try_advisory_lock'))return [{locked:true}];
   if(q.includes('pg_advisory_unlock'))return [{pg_advisory_unlock:true}];
   if(q.includes('SELECT confirmado_en,r2_estado'))return [];
   throw new Error('UNEXPECTED_WRITER_SQL:'+q);
  }),release:jest.fn()};
  mockReserve.mockReset().mockResolvedValue(connection);
  mockUnsafe.mockReset().mockResolvedValue([]);
  send=jest.fn(async()=>({}));storage=new R2CargaSeguraStorage(config);(storage as any).client={send};
 });
 it('PUT condicional sostiene lock durante S3 y lo libera',async()=>{
  send.mockImplementation(async(c:any)=>{expect(c).toBeInstanceOf(PutObjectCommand);expect(c.input.IfNoneMatch).toBe('*');expect(poseeExclusionFisica('dev','bucket','key')).toBe(true);return{}});
  await storage.putObject({provider:'r2',bucket:'bucket',key:'key',body,contentType:'application/pdf',hashSha256:hash});
  expect(mockReserve).toHaveBeenCalledTimes(1);
  expect(connection.unsafe).toHaveBeenNthCalledWith(1,
   expect.stringContaining('pg_try_advisory_lock'),
   ['r2-nas:'+JSON.stringify(['dev','bucket','key'])]);
  expect(connection.unsafe).toHaveBeenNthCalledWith(2,
   expect.stringContaining('pg_advisory_unlock'),
   ['r2-nas:'+JSON.stringify(['dev','bucket','key'])]);
  expect(connection.release).toHaveBeenCalledTimes(1);expect(poseeExclusionFisica('dev','bucket','key')).toBe(false);
 });
 it('COPY seguro excluye origen y destino durante GET/PUT/verificación',async()=>{
  send.mockImplementation(async(c:any)=>{expect(poseeExclusionFisica('dev','bucket','source')).toBe(true);expect(poseeExclusionFisica('dev','bucket','target')).toBe(true);
   if(c instanceof GetObjectCommand)return{Body:Readable.from([body]),ContentLength:body.length,Metadata:{sha256:hash,'operation-id':'reservation'}};
   expect(c).toBeInstanceOf(PutObjectCommand);expect(c.input.IfNoneMatch).toBe('*');return{};
  });
  await storage.copyObject({provider:'r2',bucket:'bucket',sourceKey:'source',destinationKey:'target',contentType:'application/pdf',hashSha256:hash,tamanoBytes:body.length,operationIdentity:'reservation'});
  expect(connection.unsafe).toHaveBeenCalledTimes(4);
  const source='r2-nas:'+JSON.stringify(['dev','bucket','source']);
  const target='r2-nas:'+JSON.stringify(['dev','bucket','target']);
  expect(connection.unsafe).toHaveBeenNthCalledWith(1,
   expect.stringContaining('pg_try_advisory_lock'),[source]);
  expect(connection.unsafe).toHaveBeenNthCalledWith(2,
   expect.stringContaining('pg_try_advisory_lock'),[target]);
  expect(connection.unsafe).toHaveBeenNthCalledWith(3,
   expect.stringContaining('pg_advisory_unlock'),[target]);
  expect(connection.unsafe).toHaveBeenNthCalledWith(4,
   expect.stringContaining('pg_advisory_unlock'),[source]);
  expect(connection.release).toHaveBeenCalledTimes(1);
 });
 it('DELETE interno sostiene el mismo lock de identidad física',async()=>{
  send.mockImplementation(async(c:any)=>{expect(c).toBeInstanceOf(DeleteObjectCommand);expect(poseeExclusionFisica('dev','bucket','key')).toBe(true);return{}});
  await storage.deleteObject({provider:'r2',bucket:'bucket',key:'key'});
 });
 it('key ocupada impide PUT externo',async()=>{
  connection.unsafe.mockResolvedValue([{locked:false}]);await expect(storage.putObject({provider:'r2',bucket:'bucket',key:'key',body,contentType:'application/pdf',hashSha256:hash})).rejects.toThrow('ARCHIVADO_OBJETO_OCUPADO');expect(send).not.toHaveBeenCalled();
  expect(mockReserve).toHaveBeenCalledTimes(1);
  expect(connection.unsafe).toHaveBeenCalledTimes(1);
  expect(connection.release).toHaveBeenCalledTimes(1);
 });
 it('upload guiado/versionado directo participa en lock y PUT condicional',async()=>{
  const service=Object.create(DocumentosUploadService.prototype) as any;service.config=config;service.resolveS3Client=()=>({send});
  send.mockImplementation(async(c:any)=>{expect(poseeExclusionFisica('dev','bucket','direct')).toBe(true);expect(c.input.IfNoneMatch).toBe('*');return{}});
  await service.subirAR2({bucket:'bucket',storageKey:'direct',body,contentType:'application/pdf'});
 });
});
