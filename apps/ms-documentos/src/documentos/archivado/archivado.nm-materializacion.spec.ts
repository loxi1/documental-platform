jest.mock('@documental/database',()=>({sql:{reserve:jest.fn()}}));
import {sql} from '@documental/database';
import {ArchivadoMaterializacionService} from './archivado-materializacion.service';
import {resolverMaestroNm} from './archivado-nomenclatura';

describe('NM master durable preparation -> I/O -> short commit',()=>{
 function fixture(){
  let open=false,marked=false,present=false;const events:string[]=[];
  const c:any={unsafe:jest.fn(async(q:string)=>{
   events.push(q);
   if(['BEGIN','COMMIT','ROLLBACK'].includes(q)){open=q==='BEGIN';return Object.assign([],{command:q});}
   if(q.includes('pg_try_advisory_lock'))return[{locked:true}];
   if(q.startsWith('INSERT'))return[{id:'1'}];
   if(q.includes('NM_MATERIALIZACION_INICIADA')){if(marked)return[];marked=true;return[{id:'1'}];}
   if(q.startsWith('SELECT id,r2_estado'))return[{id:'1',r2_estado:'NO_COMPROBADO'}];
   return[];
  }),release:jest.fn()};(sql.reserve as jest.Mock).mockResolvedValue(c);
  const storage:any={conSesionFisica:jest.fn(async(_c,_b,_k,w)=>w()),statObject:jest.fn(async()=>({exists:present})),
   copyObject:jest.fn(async()=>{expect(open).toBe(false);events.push('COPY');present=true;}),
   verifyExistingObject:jest.fn(async()=>{expect(open).toBe(false);if(!present)throw new Error('ABSENT_UNCERTAIN');events.push('PROOF');}),deleteObject:jest.fn()};
  const service=new ArchivadoMaterializacionService({get:(k:string)=>({R2_ACCOUNT_ID:'synthetic-account',R2_NAS_DESTINATION:'SYNOLOGY_DEV'}[k])} as any,storage);
  const f={id:800,documento_id:900,nm_contrato:true,empresa_codigo:'BBTEC',cliente_destino_id:1,workspace_id:4,expediente_id:6,version:1,creado_por:4,storage_bucket:'synthetic',storage_key:'documentos/2026/12/BBTEC/800__guide.pdf',documento_mime:'application/pdf',bytes:17,hash_sha256:'a'.repeat(64)};
  return{service,storage,f,events,c,isOpen:()=>open};
 }
 const ruta='documentos/RECEPCIONES/BBTEC/OC_001_20__GUIA_T001-2_20123456789.pdf';
 it('durable NULL-period reservation and attempt COMMIT precede COPY; callback follows byte proof',async()=>{
  const h=fixture();await h.service.conMaestroNm(h.f,ruta,'MAESTRO_RECEPCION',async plan=>{
   expect(h.isOpen()).toBe(false);expect(plan.reserva).toMatchObject({anio:null,mes:null,nmContrato:true,nmClase:'MAESTRO_RECEPCION'});
   expect(h.events).toContain('PROOF');h.events.push('BUSINESS_COMMIT');
  });
  expect(h.events.lastIndexOf('COMMIT')).toBeLessThan(h.events.indexOf('COPY'));expect(h.storage.deleteObject).not.toHaveBeenCalled();
  expect(h.storage.conSesionFisica.mock.calls[0][0]).toBe(h.c);
 });
 it('lost COPY response followed by absence does not repeat COPY',async()=>{
  const h=fixture();h.storage.copyObject.mockRejectedValue(new Error('PUT_UNCERTAIN'));
  await expect(h.service.conMaestroNm(h.f,ruta,'MAESTRO_RECEPCION',async()=>{})).rejects.toThrow('PUT_UNCERTAIN');
  await expect(h.service.conMaestroNm(h.f,ruta,'MAESTRO_RECEPCION',async()=>{})).rejects.toThrow('ABSENT_UNCERTAIN');
  expect(h.storage.copyObject).toHaveBeenCalledTimes(1);expect(h.storage.deleteObject).not.toHaveBeenCalled();
 });
 it('uncertain durable COMMIT never initiates COPY',async()=>{
  const h=fixture(),original=h.c.unsafe.getMockImplementation();h.c.unsafe.mockImplementation(async q=>{if(q==='COMMIT')throw new Error('COMMIT_LOST');return original(q);});
  await expect(h.service.conMaestroNm(h.f,ruta,'MAESTRO_RECEPCION',async()=>{})).rejects.toThrow('COMMIT_LOST');expect(h.storage.copyObject).not.toHaveBeenCalled();
 });
 it('approved literals and NI version prohibition match the frozen naming contract',()=>{
  expect(resolverMaestroNm({empresa:'BBTEC',tipo:'OC',numero:'001',version:2,extension:'png'})).toBe('documentos/OC_OS/BBTEC/OC_001__V2.png');
  expect(resolverMaestroNm({empresa:'BBTEC',tipo:'NOTA_INGRESO',numero:'12',version:1,extension:'pdf',grupoOrigenId:20,principal:{tipo:'OS',numero:'001'}})).toBe('documentos/RECEPCIONES/BBTEC/OS_001_20__NOTA_INGRESO_12.pdf');
  expect(()=>resolverMaestroNm({empresa:'BBTEC',tipo:'NOTA_INGRESO',numero:'12',version:2,extension:'pdf',grupoOrigenId:20,principal:{tipo:'OS',numero:'001'}})).toThrow('NM_NI_IDENTIDAD_O_VERSION_INVALIDA');
 });
 it.each([546,552,553])('preserves protected DEV file %i before SQL reservation or storage I/O',async id=>{
  const h=fixture();await expect(h.service.conMaestroNm({...h.f,id},ruta,'MAESTRO_RECEPCION',async()=>{})).rejects.toThrow('ARCHIVADO_ARCHIVO_PROTEGIDO');
  expect(h.c.unsafe).not.toHaveBeenCalled();expect(h.storage.copyObject).not.toHaveBeenCalled();
 });

 it('accepts a period-independent reception candidate and materializes its single semantic V2 master',async()=>{
  const h=fixture();h.f.storage_key='documentos/RECEPCIONES/BBTEC/00000000-0000-4000-8000-000000000000__guide.pdf';h.f.version=2;
  const target=ruta.replace('.pdf','__V2.pdf');
  await h.service.conMaestroNm(h.f,target,'MAESTRO_RECEPCION',async plan=>{
    expect(plan.reserva).toMatchObject({key:target,anio:null,mes:null});expect(plan.origen.key).toBe(h.f.storage_key);
  });
  expect(h.storage.copyObject).toHaveBeenCalledTimes(1);
  expect(h.storage.copyObject.mock.calls[0][0]).toMatchObject({sourceKey:h.f.storage_key,destinationKey:target});
  expect(h.storage.deleteObject).not.toHaveBeenCalled();
 });

});
