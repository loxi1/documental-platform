jest.mock('@documental/database', () => ({ sql: jest.fn() }));
jest.mock('@documental/shared', () => ({ NatsSubjects: { AuthValidateToken: 'auth.validateToken' } }));
import { of } from 'rxjs';
import { DocumentosService } from './documentos.service';

function setup(code?: string) {
  const repo = { actualizarDocumentoManual: code
    ? jest.fn().mockRejectedValue(Object.assign(new Error('Revise las facturas vinculadas'), { code }))
    : jest.fn().mockResolvedValue({ id: 10, estado: 'confirmado', metadata: {} }) };
  const payload = { sub: 1, workspaceId: 7, empresa: 'BBTI', clienteDestinoId: 2,
    permisos: { actions: ['documentos.editar'] } };
  const nats = { send: jest.fn(() => of({ valid: true, payload })) };
  const service = new DocumentosService(repo as any,{} as any,{} as any,nats as any,{} as any,{} as any);
  return { repo, payload, nats, service };
}
describe('Autorización y error funcional de corrección OC/OS', () => {
  it('deriva actor y contexto del token, no del x-user-id', async () => {
    const { service, repo } = setup();
    await service.actualizarDocumentoManual(10,{},99,'Bearer synthetic');
    expect(repo.actualizarDocumentoManual).toHaveBeenCalledWith(10,{},1,
      expect.objectContaining({ actorId: 1, workspaceId: 7, empresa: 'BBTI', clienteDestinoId: 2 }));
  });
  it('rechaza token sin permiso sin llamar al writer', async () => {
    const { service, repo, payload } = setup(); payload.permisos.actions = [];
    await expect(service.actualizarDocumentoManual(10,{},1,'Bearer synthetic')).rejects.toMatchObject({ status: 403 });
    expect(repo.actualizarDocumentoManual).not.toHaveBeenCalled();
  });
  it('preserva HTTP409, código y mensaje de dominio', async () => {
    const { service } = setup('CORRECCION_COMERCIAL_FACTURAS_INCOMPATIBLES');
    await expect(service.actualizarDocumentoManual(10,{},1,'Bearer synthetic')).rejects.toMatchObject({ status: 409,
      response: { code: 'CORRECCION_COMERCIAL_FACTURAS_INCOMPATIBLES', message: 'Revise las facturas vinculadas' } });
  });
  it.each(['40001','40P01'])('conflicto concurrente %s se presenta como HTTP409 recuperable', async code => {
    const { service } = setup(code);
    await expect(service.actualizarDocumentoManual(10,{},1,'Bearer synthetic')).rejects.toMatchObject({ status: 409,
      response: { code: 'CORRECCION_COMERCIAL_CONCURRENCIA' } });
  });
});
