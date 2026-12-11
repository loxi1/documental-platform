jest.mock('../contenedor-operativo.repository', () => ({}));
jest.mock('@documental/database', () => ({sql:{}}));
jest.mock('../documento-operativo-principal.repository', () => ({}));
jest.mock('../grupo-factura.repository', () => ({}));
jest.mock('../grupo-factura-documento.repository', () => ({}));
jest.mock('../documento-existente-readonly.repository', () => ({}));
jest.mock('../auditoria-operativa-v2.repository', () => ({}));

import { AsociarDocumentoGrupoFacturaV2UseCase } from './asociar-documento-grupo-factura-v2.usecase';

describe('AsociarDocumentoGrupoFacturaV2UseCase recreación', () => {
  const contenedores = { buscarPorId: jest.fn() };
  const principales = { buscarPorId: jest.fn() };
  const grupos = { buscarPorId: jest.fn() };
  const relaciones = {
    buscarActivoPorDocumentoId: jest.fn(),
    buscarActivoPorGrupoDocumentoRelacion: jest.fn(),
    guiaCompartible: jest.fn(),
    listarHistoricosPorDocumentoId: jest.fn(),
    crear: jest.fn(),
    actualizar: jest.fn(),
  };
  const documentos = { buscarPorId: jest.fn() };
  const auditoria = { registrarCreacion: jest.fn() };

  const useCase = () =>
    new AsociarDocumentoGrupoFacturaV2UseCase(
      contenedores as any,
      principales as any,
      grupos as any,
      relaciones as any,
      documentos as any,
      auditoria as any,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    grupos.buscarPorId.mockResolvedValue({
      id: 30,
      documentoOperativoPrincipalId: 20,
      facturaDocumentoId: 4,
      origenObligacion: 'FACTURA',
      estado: 'pendiente_revision',
    });
    principales.buscarPorId.mockResolvedValue({
      id: 20,
      contenedorOperativoId: 10,
      documentoId: 3,
      estado: 'activo',
    });
    contenedores.buscarPorId.mockResolvedValue({
      id: 10,
      empresaCodigo: 'BBTI',
      clienteDestinoId: 2,
      estado: 'activo',
    });
    documentos.buscarPorId.mockResolvedValue({
      id: 5,
      tipoDocumental: 'NOTA_INGRESO',
      clienteAbreviatura: 'BBTI',
      estado: 'confirmado',
      numero: 'NI-01',
    });
    relaciones.buscarActivoPorDocumentoId.mockResolvedValue(null);
    relaciones.listarHistoricosPorDocumentoId.mockResolvedValue([12]);
    relaciones.crear.mockResolvedValue({
      id: 40,
      grupoFacturaId: 30,
      documentoId: 5,
      tipoRelacion: 'adjunto_nota_ingreso',
      estado: 'activo',
      metadata: {},
    });
    relaciones.actualizar.mockResolvedValue(null);
  });

  it('crea nueva fila y audita vínculos históricos', async () => {
    const result = await useCase().execute({
      grupoFacturaId: 30,
      documentoId: 5,
      tipoRelacion: 'adjunto_nota_ingreso',
      usuario: {
        id: 7,
        empresaCodigo: 'BBTI',
        clienteDestinoId: 2,
      },
    });

    expect(result.idempotente).toBe(false);
    expect(relaciones.crear).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({
          resultadoOperacion: 'RECREADO',
          documentosHistoricosIds: [12],
        }),
      }),
      undefined,
    );
    expect(auditoria.registrarCreacion).toHaveBeenCalledWith(
      expect.objectContaining({
        despues: expect.objectContaining({
          documentosHistoricosIds: [12],
          recreacion: true,
        }),
      }),
      undefined,
    );
  });

  it('resuelve unique_violation idéntica como idempotente', async () => {
    relaciones.crear.mockRejectedValueOnce({ code: '23505' });
    relaciones.buscarActivoPorDocumentoId
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 41,
        grupoFacturaId: 30,
        documentoId: 5,
        tipoRelacion: 'adjunto_nota_ingreso',
        estado: 'activo',
      });

    const result = await useCase().execute({
      grupoFacturaId: 30,
      documentoId: 5,
      tipoRelacion: 'adjunto_nota_ingreso',
      usuario: {
        id: 7,
        empresaCodigo: 'BBTI',
        clienteDestinoId: 2,
      },
    });

    expect(result.idempotente).toBe(true);
    expect(auditoria.registrarCreacion).not.toHaveBeenCalled();
  });
  function prepararGuia() {
    principales.buscarPorId.mockResolvedValue({ id:20,contenedorOperativoId:10,documentoId:3,estado:'activo',tipoPrincipal:'OC' });
    documentos.buscarPorId.mockResolvedValue({ id:5,tipoDocumental:'GUIA_REMISION',clienteAbreviatura:'BBTI',estado:'confirmado' });
    relaciones.buscarActivoPorDocumentoId.mockResolvedValue({ id:51,grupoFacturaId:31,documentoId:5,tipoRelacion:'adjunto_guia' });
    relaciones.buscarActivoPorGrupoDocumentoRelacion.mockResolvedValue(null);
    relaciones.crear.mockResolvedValue({ id:40,grupoFacturaId:30,documentoId:5,tipoRelacion:'adjunto_guia',estado:'activo' });
  }
  const vincularGuia = () => useCase().execute({ grupoFacturaId:30,documentoId:5,tipoRelacion:'adjunto_guia',usuario:{id:7,empresaCodigo:'BBTI',clienteDestinoId:2} });
  it('comparte una guía solamente con autorización del principal canónico', async () => {
    prepararGuia(); relaciones.guiaCompartible.mockResolvedValue(true);
    expect((await vincularGuia()).idempotente).toBe(false);
    expect(relaciones.guiaCompartible).toHaveBeenCalledWith(5,20,undefined);
  });
  it('rechaza guía asociada a otro principal', async () => {
    prepararGuia(); relaciones.guiaCompartible.mockResolvedValue(false);
    await expect(vincularGuia()).rejects.toMatchObject({status:409});
    expect(relaciones.crear).not.toHaveBeenCalled();
  });
  it('replay resuelve el vínculo del grupo solicitado, no otro vínculo N:M', async () => {
    prepararGuia(); relaciones.buscarActivoPorGrupoDocumentoRelacion.mockResolvedValue({id:40,grupoFacturaId:30,documentoId:5,tipoRelacion:'adjunto_guia'});
    expect((await vincularGuia()).idempotente).toBe(true);
    expect(relaciones.crear).not.toHaveBeenCalled();
  });
  it('permite recepción sobre SIN_FACTURA sin inventar una obligación', async () => {
    prepararGuia(); relaciones.buscarActivoPorDocumentoId.mockResolvedValue(null);
    grupos.buscarPorId.mockResolvedValue({id:30,documentoOperativoPrincipalId:20,facturaDocumentoId:null,origenObligacion:'FACTURA',estado:'pendiente_revision',nmFase:'SIN_FACTURA'});
    expect((await vincularGuia()).idempotente).toBe(false);
  });

  describe('vinculación externa Guía confirmada',()=>{
    const input={grupoFacturaId:30,documentoId:5,tipoRelacion:'adjunto_guia',usuario:{empresaCodigo:'BBTI',clienteDestinoId:2}};
    function guia(){principales.buscarPorId.mockResolvedValue({id:20,contenedorOperativoId:10,documentoId:3,tipoPrincipal:'OC',estado:'activo'});
      documentos.buscarPorId.mockResolvedValue({id:5,tipoDocumental:'GUIA_REMISION',clienteAbreviatura:'BBTI',estado:'confirmado'});
      relaciones.guiaCompartible.mockResolvedValue(true);}
    it('rechaza pendiente y contexto incompatible sin crear vínculo',async()=>{
      guia();documentos.buscarPorId.mockResolvedValue({id:5,tipoDocumental:'GUIA_REMISION',clienteAbreviatura:'BBTI',estado:'pendiente_validacion'});
      await expect(useCase().vincularGuiaExistente(input)).rejects.toThrow('La Guía no es elegible');expect(relaciones.crear).not.toHaveBeenCalled();
      guia();relaciones.guiaCompartible.mockResolvedValue(false);
      await expect(useCase().vincularGuiaExistente(input)).rejects.toThrow('La Guía no es elegible');expect(relaciones.crear).not.toHaveBeenCalled();
    });
    it('replay en el mismo grupo consulta sin mutar ni duplicar documento',async()=>{
      guia();relaciones.buscarActivoPorGrupoDocumentoRelacion.mockResolvedValue({id:40,grupoFacturaId:30,documentoId:5,tipoRelacion:'adjunto_guia',estado:'activo'});
      const result=await useCase().vincularGuiaExistente(input);expect(result.idempotente).toBe(true);expect(relaciones.crear).not.toHaveBeenCalled();expect(auditoria.registrarCreacion).not.toHaveBeenCalled();
    });
  });

});
