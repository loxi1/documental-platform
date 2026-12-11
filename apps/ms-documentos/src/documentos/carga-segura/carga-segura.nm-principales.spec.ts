jest.mock('@documental/database',()=>({sql:{}}));
import { CargaSeguraRepository } from './carga-segura.repository';

describe('NM authorized principal autocomplete',()=>{
 it('binds effective actor, workspace, company and client with validity and confirmed OC/OS filters',async()=>{
  const c=jest.fn(async()=>[]),q="%'; DROP TABLE x;--";
  await new CargaSeguraRepository().listarPrincipalesAlmacenNm(c as any,{actorId:4,workspaceId:8,empresaCodigo:'BBTEC',clienteDestinoId:1,texto:q,offset:20,limit:21});
  const [parts,...params]=(c.mock.calls as any)[0],sql=parts.join('?');
  expect(sql).toContain('w.usuario_id=');expect(sql).toContain("d.estado='confirmado'");
  expect(sql).toContain("p.tipo_principal IN ('OC','OS')");expect(sql).toContain('e.cliente_destino_id=co.cliente_destino_id');
  expect(sql).toContain('w.vigencia_hasta>=current_date');expect(sql).not.toContain(q);
  expect(params).toEqual(expect.arrayContaining([4,8,'BBTEC',1,20,21,'%'+q+'%']));
  expect(sql).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|COPY)\b/);
 });
});
