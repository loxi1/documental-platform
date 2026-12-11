jest.mock('@documental/database',()=>({sql:{}}));
const mockConfirmar=jest.fn(async()=>{}),mockPlanificar=jest.fn(async()=>{});
jest.mock('./archivado.repository',()=>({ArchivadoRepository:jest.fn().mockImplementation(()=>({confirmar:mockConfirmar,planificarDocumentoNm:mockPlanificar}))}));
import {ArchivadoDocumentalService} from './archivado-documental.service';
describe('C06 custody old seal recovery without rewriting the operation',()=>{
 const id='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',fp='a'.repeat(64),reserva='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
 const row=()=>({id:50,metadata:{recepcionNm:{reclamacionId:id,principalId:20,fingerprint:fp},documentalFingerprint:fp,
   borradorDocumental:{recepcion:{grupoFundadorId:309,reclamacionId:id,guias:[{grupoFacturaId:309,documentoId:828}]}},
   archivadoReserva:{reservaId:reserva,key:'documentos/2026/04/BBTEC/OC_003160_309__FACTURA_F001-86965_20100246172.pdf',nmContrato:true,nmClase:'CUSTODIA_CONTABLE'}}});
 beforeEach(()=>jest.clearAllMocks());
 it('completes legacy C06 fields only in memory and requires consumed claim/selection/physical proof with additive audit',async()=>{
  const r=row(),before=JSON.stringify(r),tx:any={unsafe:jest.fn(async()=>[{id:132}])};
  const svc=new ArchivadoDocumentalService({get:()=> 'true'} as any);
  await svc.confirmar(tx,r,901,900,{actorId:4,workspaceId:8});
  const [sql,params]=tx.unsafe.mock.calls[0];expect(params[1]).toBe(309);expect(params[2]).toBe('50');expect(params[9]).toBe(20);
  expect(JSON.parse(params[10])).toEqual(r.metadata.borradorDocumental.recepcion);
  expect(sql).toContain("q.estado='CONSUMIDA'");expect(sql).toContain("q.contexto->'recepcion'=$11::jsonb");
  expect(sql).toContain('a.evidencia||jsonb_build_array');expect(sql).toContain('f.storage_key=a.r2_key');
  expect(JSON.stringify(r)).toBe(before);expect(mockConfirmar).toHaveBeenCalledWith(reserva,901,900,1);
 });
 it.each(['group','load','fingerprint','claim'])('rejects contradictory %s before any SQL write',async field=>{
  const r:any=row();if(field==='group')r.metadata.recepcionNm.grupoFacturaId=310;
  if(field==='load')r.metadata.recepcionNm.cargaOperacionId=51;
  if(field==='fingerprint')r.metadata.documentalFingerprint='b'.repeat(64);
  if(field==='claim')r.metadata.borradorDocumental.recepcion.reclamacionId=reserva;
  const tx:any={unsafe:jest.fn()};await expect(new ArchivadoDocumentalService({get:()=> 'true'} as any).confirmar(tx,r,901,900)).rejects.toThrow('NM_CUSTODIA_RECLAMACION_NO_ACREDITADA');
  expect(tx.unsafe).not.toHaveBeenCalled();expect(mockConfirmar).not.toHaveBeenCalled();
 });
 it('does not finalize custody if the SQL proof fails',async()=>{
  const tx:any={unsafe:jest.fn(async()=>[])};await expect(new ArchivadoDocumentalService({get:()=> 'true'} as any).confirmar(tx,row(),901,900)).rejects.toThrow('NM_CUSTODIA_CONTEXTO_NO_ACREDITADO');expect(mockConfirmar).not.toHaveBeenCalled();
 });
 it('preserves ordinary invoice custody without applying the C06 selection fallback',async()=>{
  const r:any=row();r.metadata.facturaNm={...r.metadata.recepcionNm,grupoFacturaId:309,cargaOperacionId:50};delete r.metadata.recepcionNm;
  const tx:any={unsafe:jest.fn(async()=>[{id:132}])};
  await new ArchivadoDocumentalService({get:()=> 'true'} as any).confirmar(tx,r,901,900,{actorId:4,workspaceId:8});
  expect(tx.unsafe.mock.calls[0][1].slice(9)).toEqual([null,null]);expect(mockConfirmar).toHaveBeenCalledTimes(1);
 });

});
