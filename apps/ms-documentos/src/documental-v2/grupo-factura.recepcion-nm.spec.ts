jest.mock('@documental/database', () => ({ sql: jest.fn() }));
import { GrupoFacturaService } from './grupo-factura.service';

describe('Apertura durable de recepción N:M', () => {
  const actor = { id: 4, workspaceId: 2, empresaCodigo: 'BBTEC', clienteDestinoId: 1 };
  const input = { principalId: 12, aperturaClave: 'd2ac4c09-0c24-4d5e-ae58-b0c8f44baeba', fingerprint: 'a'.repeat(64) };
  const repository = { abrirRecepcion: jest.fn() };
  const service = () => new GrupoFacturaService(repository as any, {} as any, {} as any, {} as any);
  beforeEach(() => jest.resetAllMocks());
  it('preserva clave, fingerprint y actor al abrir la reserva', async () => {
    repository.abrirRecepcion.mockResolvedValue({ id: 123, nmFase: 'RESERVADA', facturaDocumentoId: null });
    expect(await service().abrirRecepcion(input, actor)).toMatchObject({ nmFase: 'RESERVADA' });
    expect(repository.abrirRecepcion).toHaveBeenCalledWith(input, actor);
  });
  it.each([{ ...input, principalId: 0 }, { ...input, aperturaClave: 'invalida' }, { ...input, fingerprint: 'abc' }])('rechaza identidad incompleta sin reservar', async body => {
    await expect(service().abrirRecepcion(body, actor)).rejects.toMatchObject({ status: 400 });
    expect(repository.abrirRecepcion).not.toHaveBeenCalled();
  });
  it('no reemplaza al actor ni autoriza un contexto ajeno', async () => {
    repository.abrirRecepcion.mockRejectedValue(new Error('NM_ACTOR_CONTEXTO_NO_AUTORIZADO'));
    await expect(service().abrirRecepcion(input, actor)).rejects.toMatchObject({ status: 403 });
  });
  it.each(['55P03','40001','23505'])('conserva la identidad ante conflicto %s', async code => {
    repository.abrirRecepcion.mockRejectedValue({ code, message: 'NM_IDENTIDAD_OCUPADA' });
    await expect(service().abrirRecepcion(input, actor)).rejects.toMatchObject({ status: 409 });
    expect(repository.abrirRecepcion).toHaveBeenCalledTimes(1);
  });
});
