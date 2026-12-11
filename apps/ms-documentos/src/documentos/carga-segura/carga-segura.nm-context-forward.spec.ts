jest.mock('@documental/database',()=>({sql:jest.fn()}));
import {CargaSeguraRepository} from './carga-segura.repository';
describe('NI exact group/Guide context before claim or transport',()=>{
 const command:any={documentoBaseId:18,grupoFacturaId:20,guiaDocumentoId:222,expedienteId:6,empresaCodigo:'BBTEC',clienteDestinoId:1,actorId:7,workspaceId:99,tipoDocumental:'NOTA_INGRESO',recepcionIntencion:'RECUPERAR_O_CREAR'};
 const fixture=(valid=true)=>jest.fn(async(strings:TemplateStringsArray)=>{
  const q=strings.join('?');if(q.includes('nm_actor_contexto'))return[{contexto:{principalId:12}}];
  if(q.includes('SELECT m.id'))return valid?[{id:1}]:[];return[{id:12}];
 }) as any;
 it('rejects a valid Guide in a valid principal but absent from requested group',async()=>{
  const c=fixture(false);await expect(new CargaSeguraRepository().contextoAlmacenNm(c,command)).rejects.toThrow('NM_GUIA_NO_PERTENECE_AL_GRUPO_SOLICITADO');
  const query=c.mock.calls.at(-1)[0].join('?');expect(query).toContain("m.estado='activo'");expect(query).toContain("d.estado='confirmado'");expect(query).toContain('m.grupo_factura_id=');
 });
 it('allows an exact Guide belonging to another legitimate shared group without tying to original uploader',async()=>{
  const c=fixture();await expect(new CargaSeguraRepository().contextoAlmacenNm(c,{...command,grupoFacturaId:21})).resolves.toEqual({principalId:12});
  expect(c.mock.calls.at(-1)[1]).toBe(21);
 });
 it.each([{grupoFacturaId:null},{recepcionIntencion:'OTRA_RECEPCION'}])('rejects %j before alias/claim paths',async change=>{
  const c=fixture();await expect(new CargaSeguraRepository().contextoAlmacenNm(c,{...command,...change})).rejects.toThrow('NM_NI_REQUIERE_GRUPO_EXPLICITO');expect(c.mock.calls.some(([q])=>q.join('?').includes('nm_r4_crear'))).toBe(false);
 });
});
