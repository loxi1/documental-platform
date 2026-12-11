import { exigirAdmisionEconomica,requiereAdmisionEconomica } from './admision-economica';
const executor=(rows:any[])=>jest.fn().mockResolvedValue(rows) as any;
describe('D9 economic admission independent from documentary read',()=>{
 it.each(['GUIA_REMISION','NOTA_INGRESO','FACTURA','OC','OS'])('does not turn %s into an obligation',async tipo=>{
  const tx=executor([]);await exigirAdmisionEconomica(tx,{tipoDocumental:tipo});expect(tx).not.toHaveBeenCalled();
 });
 it.each(['TRANSFERENCIA','PAGO_TRANSFERENCIA','DETRACCION','PAGO_DETRACCION'])('requires an accredited group for %s before I/O',async tipo=>{
  const tx=executor([]);await expect(exigirAdmisionEconomica(tx,{tipoDocumental:tipo})).rejects.toMatchObject({response:{code:'OBLIGACION_ECONOMICA_NO_ACREDITADA'}});expect(tx).not.toHaveBeenCalled();
 });
 it('rejects legacy/native group without accredited obligation',async()=>{
  await expect(exigirAdmisionEconomica(executor([]),{grupoFacturaId:126,tipoRelacion:'adjunto_transferencia'})).rejects.toThrow();
 });
 it('allows the exact accredited economic group, including independent OP branch',async()=>{
  const tx=executor([{id:57}]);await exigirAdmisionEconomica(tx,{grupoFacturaId:57,tipoRelacion:'adjunto_detraccion'});
  const query=tx.mock.calls[0][0].join('?');expect(query).toContain('JOIN documentos.obligaciones_snapshot');expect(query).toContain("g.origen_obligacion='ORDEN_PAGO'");expect(query).toContain('FOR UPDATE OF g FOR SHARE OF p,s,d');
 });
 it('recognizes relation even when caller omits a type',()=>expect(requiereAdmisionEconomica(null,'sustento_pago')).toBe(true));
});
