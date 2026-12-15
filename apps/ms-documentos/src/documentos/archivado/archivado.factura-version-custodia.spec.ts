jest.mock('@documental/database',()=>({sql:{reserve:jest.fn()}}));
import {createHash} from 'node:crypto';
import {sql} from '@documental/database';
import {ArchivadoMaterializacionService} from './archivado-materializacion.service';
import {ArchivadoRepository} from './archivado.repository';
import {ArchivadoPostcommit} from './archivado-postcommit';

describe('Factura version: accounting custody, not reception master',()=>{
 function fixture(native=true){
  const events:string[]=[],reservations:any[]=[],objects=new Map<string,any>();
  const f:any={id:9001,documento_id:9000,tipo_documental:'FACTURA',nm_contrato:false,version:2,origen_archivo:'upload_version_candidata',
   empresa_codigo:'BBTEC',cliente_destino_id:1,expediente_id:6,workspace_id:9,creado_por:2,
   storage_bucket:'synthetic',storage_key:'documentos/2026/04/BBTEC/candidate.pdf',documento_mime:'application/pdf',
   hash_sha256:createHash('sha256').update('pdf').digest('hex'),bytes:3};
  const ruta='documentos/2026/04/BBTEC/OC_001_100__FACTURA_F001-2_20123456789__V2.pdf';
  const c:any={unsafe:jest.fn(async(q:string,v:any[])=>{
   if(['BEGIN','COMMIT','ROLLBACK'].includes(q))return Object.assign([],{command:q});
   if(q.startsWith('SELECT pg_'))return[{locked:true}];
   if(q.startsWith('INSERT')){reservations.push(v);events.push('reserve');return[{id:'1'}];}
   return[];
  }),release:jest.fn()};(sql.reserve as jest.Mock).mockResolvedValue(c);
  const tx:any={unsafe:jest.fn(async(q:string)=>{
   if(q.includes('SELECT d.id,d.nm_contrato'))return[{id:9000,nm_contrato:false}];
   if(q.startsWith('SELECT a.reserva_id'))return native?[{reserva_id:'original',grupo_id:'100'}]:[];
   if(q.startsWith('SELECT g.id FROM'))return[{id:'100'}];
   events.push(q.startsWith('UPDATE documentos.documentos_archivos')?'bind':'confirm');return[{id:'1'}];
  })};
  const storage:any={statObject:jest.fn(async({key})=>({exists:objects.has(key)})),copyObject:jest.fn(async x=>{events.push('copy');objects.set(x.destinationKey,x)}),
   verifyExistingObject:jest.fn(async x=>{events.push('proof');expect(objects.get(x.destinationKey)).toMatchObject({operationIdentity:x.operationIdentity,hashSha256:f.hash_sha256,tamanoBytes:3})}),deleteObject:jest.fn()};
  const service=new ArchivadoMaterializacionService({get:(k:string)=>k==='R2_ACCOUNT_ID'?'synthetic-account':undefined} as any,storage);
  const run=()=>service.ejecutar(tx,f,{rutaRelativa:ruta,regla:'R1'},{anio:2026,mes:4},undefined,{actorId:2,workspaceId:9});
  return{f,tx,c,storage,service,run,reservations,events,ruta,objects};
 }
 it.each(['Compras','Almacén'])('%s: native accounting provenance sets true + group, preserving calendar/V2 and exact planning',async()=>{
  const h=fixture();await h.run();const v=h.reservations[0];
  expect(v[18]).toBe(true);expect(v[17]).toBe('CUSTODIA_CONTABLE');expect(JSON.parse(v[5])).toMatchObject({grupoFacturaId:100,archivoId:9001,documentoId:9000});
  expect(v[7]).toBe(2026);expect(v[8]).toBe(4);expect(v[11]).toBe(h.ruta);
  expect(h.events.indexOf('reserve')).toBeLessThan(h.events.indexOf('copy'));expect(h.events.indexOf('proof')).toBeLessThan(h.events.indexOf('bind'));
  const confirmed={archivo_id:9001,documento_id:9000,version:2,nm_contrato:v[18],nm_clase:v[17],ruta:h.ruta,anio:2026,mes:4};
  const db:any={query:jest.fn(async(q:string)=>q.includes('FOR UPDATE NOWAIT')?[{id:100,contexto:{empresa:'BBTEC',clienteId:1,expedienteId:6}}]:q.startsWith('SELECT a.*')?[confirmed]:q.startsWith('SELECT id FROM')?[]:[{id:'distribution'}])};
  const ids=await new ArchivadoRepository(db).planificarGrupoNm(100,2,9,9001);expect(ids).toHaveLength(1);expect(ids[0]).toMatch(/^[a-f0-9-]{36}$/);
  const payload=JSON.parse(db.query.mock.calls.find(([q])=>q.includes('nm_crear_distribucion'))![1][0]);expect(payload).toMatchObject({archivo_id:9001,version:2,modalidad:'DIRECTA',periodo_anio:2026,periodo_mes:4});
  expect(db.query.mock.calls.find(([q])=>q.includes('nm_crear_distribucion'))?.[1]).toBeDefined();expect(h.storage.copyObject).toHaveBeenCalledTimes(1);expect(h.storage.deleteObject).not.toHaveBeenCalled();
 });
 it('a genuinely historical Factura preserves false accounting reservation',async()=>{const h=fixture(false);await h.run();expect(h.reservations[0][18]).toBe(false);expect(JSON.parse(h.reservations[0][5]).grupoFacturaId).toBeUndefined();});
 it.each(['tenant/period/route/actor validation','ambiguous original group','missing original group'])('%s fails before reserve or COPY',async reason=>{
  const h=fixture(),original=h.tx.unsafe.getMockImplementation();h.tx.unsafe.mockImplementation(async(q,v)=>{
   if(q.startsWith('SELECT a.reserva_id')&&reason!=='tenant/period/route/actor validation')return reason==='missing original group'?[{grupo_id:null}]:[{grupo_id:100},{grupo_id:101}];
   if(q.startsWith('SELECT g.id FROM'))return[];return original(q,v);
  });await expect(h.run()).rejects.toThrow('NM_VERSION_FACTURA_CONTEXTO_NO_ACREDITADO');expect(h.c.unsafe).not.toHaveBeenCalled();expect(h.storage.copyObject).not.toHaveBeenCalled();
 });
 it('current actor/workspace required for native accounting; never inferred from upload actor',async()=>{const h=fixture();await expect(h.service.ejecutar(h.tx,h.f,{rutaRelativa:h.ruta,regla:'R1'},{anio:2026,mes:4})).rejects.toThrow('CONTEXTO_NO_ACREDITADO');expect(h.storage.copyObject).not.toHaveBeenCalled();});
 it('rollback retains same native reservation and object; replay reuses bytes without second COPY',async()=>{
  const h=fixture(),boundary=new ArchivadoPostcommit(),nas=jest.fn();boundary.conectar(nas);
  await expect(boundary.ejecutar(async()=>{await h.run();boundary.registrar(9000,9001);throw new Error('rollback');})).rejects.toThrow('rollback');expect(nas).not.toHaveBeenCalled();
  await h.run();expect(h.reservations[0]).toEqual(h.reservations[1]);expect(h.storage.copyObject).toHaveBeenCalledTimes(1);expect(h.f.version).toBe(2);expect(h.storage.deleteObject).not.toHaveBeenCalled();
 });
 it('permanent residual false owner cannot be reclassified/adopted: fail before COPY/binding',async()=>{
  const h=fixture();h.c.unsafe.mockImplementation(async(q:string)=>['BEGIN','COMMIT','ROLLBACK'].includes(q)?Object.assign([],{command:q}):q.startsWith('SELECT pg_')?[{locked:true}]:[]);
  await expect(h.run()).rejects.toThrow('ARCHIVADO_COLISION_RESERVA_PERMANENTE');expect(h.storage.copyObject).not.toHaveBeenCalled();expect(h.events).not.toContain('bind');
 });
 it('typed residual continues the identical false reservation/context; no owner or class UPDATE',async()=>{
  const h=fixture(),original=h.c.unsafe.getMockImplementation();
  h.c.unsafe.mockImplementation(async(q,v)=>q.startsWith('SELECT a.reserva_id')?[{reserva_id:'same-owner'}]:original(q,v));
  await h.run();expect(h.reservations[0][18]).toBe(false);expect(h.reservations[0][17]).toBe('CUSTODIA_CONTABLE');
  expect(JSON.parse(h.reservations[0][5])).not.toHaveProperty('grupoFacturaId');
  expect(h.c.unsafe.mock.calls.some(([q])=>/^UPDATE/.test(q))).toBe(false);expect(h.storage.copyObject).toHaveBeenCalledTimes(1);
  const guard=h.c.unsafe.mock.calls.find(([q])=>q.startsWith('SELECT a.reserva_id'))![0];
  expect(guard).toContain("p.archivado_propietario=a.reserva_id");expect(guard).toContain('a.archivo_id IS NULL');
 });
 it('OP/legacy non-Factura keeps existing path, while native reception is rejected before reservation',async()=>{
  const h=fixture();h.f.tipo_documental='ORDEN_PAGO';await h.run();expect(h.reservations[0][18]).toBe(false);
  h.f.tipo_documental='GUIA_REMISION';h.f.nm_contrato=true;await expect(h.run()).rejects.toThrow('NM_RECUPERACION_COORDINADOR_REQUERIDO');expect(h.storage.copyObject).toHaveBeenCalledTimes(1);
 });
});
