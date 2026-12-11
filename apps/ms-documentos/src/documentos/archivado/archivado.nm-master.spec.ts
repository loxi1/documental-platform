import { ArchivadoRepository } from './archivado.repository';
import { ArchivadoSmbAdapter } from './archivado-smb.adapter';

describe('NM master custody primitive contracts (offline)',()=>{
 const base:any={reservaId:'0219fcc9-594f-4320-8f91-e9e8626cb8fd',empresa:'BBTEC',clienteId:1,expedienteId:6,workspaceId:4,contexto:{origen:'NM_TEST'},regla:'NM_MAESTRO',anio:null,mes:null,cuenta:'synthetic-account',bucket:'synthetic',key:'documentos/OC_OS/BBTEC/OC_001.pdf',ruta:'documentos/OC_OS/BBTEC/OC_001.pdf',sha256:'a'.repeat(64),bytes:17,nasDestino:'SYNOLOGY_DEV',actorId:4,nmContrato:true,nmClase:'MAESTRO_OC_OS'};
 it('inserts class/provenance with NULL period and preserves null-safe replay identity',async()=>{
  const query=jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{id:'1',r2_estado:'NO_COMPROBADO'}]);
  expect(await new ArchivadoRepository({query}).reservar(base)).toBe('REPLAY');
  expect(query.mock.calls[0][0]).toContain('evidencia,nm_clase,nm_contrato');expect(query.mock.calls[0][1].slice(17)).toEqual(['MAESTRO_OC_OS',true]);
  expect(query.mock.calls[0][1].slice(7,9)).toEqual([null,null]);expect(query.mock.calls[1][0]).toContain('periodo_anio IS NOT DISTINCT FROM $8::integer');
  expect(query.mock.calls[1][0]).toContain('nm_clase=$18 AND nm_contrato=$19');
 });
 it.each([{anio:2026,mes:12},{nmContrato:false},{nmClase:'CUSTODIA_CONTABLE'},{anio:null,mes:12}])('rejects incompatible class or invented period %j',async change=>{
  const query=jest.fn();await expect(new ArchivadoRepository({query}).reservar({...base,...change})).rejects.toThrow('ARCHIVADO_CLASE_PERIODO_INCOMPATIBLE');expect(query).not.toHaveBeenCalled();
 });
 const smb=new ArchivadoSmbAdapter({host:'192.168.0.198',share:'GESTION-DOCUMENTARIA',raiz:'_DEV_DOCUMENTAL_PLATFORM',usuario:'documental_platform_dev',authFile:'/synthetic/auth',destino:'SYNOLOGY_DEV'});
 const ruta=(path:string,change:any={})=>(smb as any).ruta({ruta_relativa:path,empresa_codigo:'BBTEC',nas_destino:'SYNOLOGY_DEV',nm_contrato:true,nm_clase:'MAESTRO_OC_OS',...change});
 it.each(['OC_001.pdf','OS_001__V2.png','OC_001__V12.jpg'])('admits approved master principal %s',name=>{expect(ruta('documentos/OC_OS/BBTEC/'+name)).toBe('_DEV_DOCUMENTAL_PLATFORM/documentos/OC_OS/BBTEC/'+name);});
 it.each(['OC_001_20__GUIA_T001-2_20123456789.pdf','OS_001_20__GUIA_T001-2_20123456789__V2.pdf','OC_001_20__NOTA_INGRESO_12.pdf'])('admits approved master reception %s',name=>{expect(ruta('documentos/RECEPCIONES/BBTEC/'+name,{nm_clase:'MAESTRO_RECEPCION'})).toContain('/RECEPCIONES/BBTEC/');});
 it.each([
  ['documentos/OC_OS/BBTEC/OC_001.pdf',{nm_contrato:false}],['documentos/OC_OS/BBTI/OC_001.pdf',{}],
  ['documentos/OC_OS/BBTEC/OC_001__V1.pdf',{}],['documentos/OC_OS/BBTEC/../../OC_001.pdf',{}],
  ['documentos/RECEPCIONES/BBTEC/OC_001_20__NOTA_INGRESO_12__V2.pdf',{nm_clase:'MAESTRO_RECEPCION'}],
  ['documentos/RECEPCIONES/BBTEC/OC_001_20__GUIA_T001-2_20123456789.pdf',{}],
 ])('rejects unproven/mismatching master path %s', (path,change)=>expect(()=>ruta(path as string,change)).toThrow('ARCHIVADO_SMB_RUTA_INVALIDA'));
 it('preserves ordinary calendar paths',()=>{expect(ruta('documentos/2026/12/BBTEC/OP_001.pdf',{nm_contrato:false})).toContain('/documentos/2026/12/BBTEC/OP_001.pdf');});
});
