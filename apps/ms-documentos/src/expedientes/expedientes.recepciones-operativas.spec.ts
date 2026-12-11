jest.mock('@documental/database',()=>({sql:jest.fn()}));
import {sql} from '@documental/database';
import {ExpedientesRepository} from './expedientes.repository';
describe('BE01-B operational reception query',()=>{
 const filters={empresa:'BBTEC',criterioPeriodo:'CREACION_RECEPCION',tipoPrincipal:'OC,OS',nmFase:'SIN_FACTURA',anio:2026,mes:12,limit:11,offset:0};
 const scope={workspaceId:99,clienteDestinoId:1};beforeEach(()=>{jest.clearAllMocks();(sql as unknown as jest.Mock).mockResolvedValue([]);});
 it('returns one real group projection and uses a single scoped query',async()=>{
  const row={grupoFacturaId:20,nmFase:'SIN_FACTURA',factura_id:null};(sql as unknown as jest.Mock).mockResolvedValue([{row}]);
  expect(await new ExpedientesRepository().getRevisionContable(filters,scope)).toEqual([row]);expect(sql).toHaveBeenCalledTimes(1);
  const [strings,...params]=(sql as unknown as jest.Mock).mock.calls[0];const query=strings.join('?');
  expect(query).toContain("p.tipo_principal IN ('OC','OS')");expect(query).toContain("a.fase<>'RESERVADA'");expect(query).toContain("w.id=");expect(query).not.toContain('workspace_origen_id=');
  expect(query.indexOf('WHERE a.fase=')).toBeLessThan(query.indexOf('LIMIT ? OFFSET ?'));
  expect(query).toContain("CASE WHEN a.fase='SIN_FACTURA' THEN true");
   expect(query).toContain("a.factura_fecha>=?::date");
   expect(params).toContain('BBTEC');expect(params).toContain(99);
 });
 it('CON_FACTURA uses invoice emission month independently of guide creation or versions',async()=>{
   await new ExpedientesRepository().getRevisionContable({
     ...filters,criterioPeriodo:'EMISION_FACTURA',
     nmFase:'CON_FACTURA',anio:2026,mes:4
   },scope);
   const [strings,...params]=(sql as unknown as jest.Mock).mock.calls[0];
   const q=strings.join('?');
   expect(q).toContain('a.factura_fecha>=?::date');
   expect(q).toContain('a.factura_fecha<?::date');
   expect(q).toContain("EXTRACT(YEAR FROM a.factura_fecha)");
   expect(q).toContain("EXTRACT(MONTH FROM a.factura_fecha)");
   expect(q).not.toContain('(d.creado_en AT TIME ZONE');
   expect(q).not.toContain('a.grupo_creado>=');
   expect(params).toContain('2026-04-01');
   expect(params).toContain('2026-05-01');
   expect(params).toContain('EMISION_FACTURA');
 });
 it('rejects technical creation period for CON_FACTURA',async()=>{
   await expect(new ExpedientesRepository().getRevisionContable({
     ...filters,nmFase:'CON_FACTURA'
   },scope)).rejects.toMatchObject({status:400});
   expect(sql).not.toHaveBeenCalled();
 });
 it('rejects invoice period criterion for SIN_FACTURA',async()=>{
   await expect(new ExpedientesRepository().getRevisionContable({
     ...filters,criterioPeriodo:'EMISION_FACTURA'
   },scope)).rejects.toMatchObject({status:400});
   expect(sql).not.toHaveBeenCalled();
 });
 it('CON_FACTURA preserves complete document number search',async()=>{
   await new ExpedientesRepository().getRevisionContable({
     ...filters,criterioPeriodo:'EMISION_FACTURA',
     nmFase:'CON_FACTURA',q:'F001-0028271'
   },scope);
   const [strings,...params]=(sql as unknown as jest.Mock).mock.calls[0];
   const q=strings.join('?');
   expect(q).toContain("concat_ws('-',NULLIF(a.factura_serie");
   expect(q).toContain("concat_ws('-',NULLIF(d.serie");
   expect(params).toContain('%F001-0028271%');
 });
 it('projects derived NI without inventing group membership IDs',async()=>{
  await new ExpedientesRepository().getRevisionContable(filters,scope);const q=(sql as unknown as jest.Mock).mock.calls[0][0].join('?');
  expect(q).toContain("r.tipo_relacion='guia_ni_oc_os'");expect(q).toContain('r.nm_principal_id=a.principal_id');expect(q).toContain("NULL::bigint,'adjunto_nota_ingreso'");
  expect(q).toContain("'NO_ACREDITADA'");expect(q).toContain("'INCONSISTENTE'");expect(q).toContain("'grupoFacturaDocumentoId',m.pertenencia_id");
 });
 it.each([{criterioPeriodo:'other'},{tipoPrincipal:'ORDEN_PAGO'},{nmFase:'RESERVADA'},{mes:13},{anio:undefined},{limit:0},{offset:-1},{q:'ab'},{soloPendientesFinanzas:true}])('rejects malformed filter combination %j rather than falling back',async change=>{
  await expect(new ExpedientesRepository().getRevisionContable({...filters,...change},scope)).rejects.toMatchObject({status:400});expect(sql).not.toHaveBeenCalled();
 });
 it('pending receptions are not filtered by an accounting month; both omitted dates are legitimate',async()=>{
  await new ExpedientesRepository().getRevisionContable({...filters,anio:undefined,mes:undefined},scope);
  const q=(sql as unknown as jest.Mock).mock.calls[0][0].join('?');expect(q).toContain("CASE WHEN a.fase='SIN_FACTURA' THEN true");
 });
 it('rejects missing authorized company/client context before SQL',async()=>{
  await expect(new ExpedientesRepository().getRevisionContable(filters)).rejects.toMatchObject({status:400});expect(sql).not.toHaveBeenCalled();
 });
});
