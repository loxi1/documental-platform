jest.mock('@documental/database', () => ({ sql: jest.fn() }));

import { DocumentalV2Controller } from './documental-v2.controller';

describe('DocumentalV2Controller', () => {
  const contenedores = {
    crear: jest.fn(),
    listar: jest.fn(),
    buscarPorClave: jest.fn(),
    buscarPorId: jest.fn(),
    actualizar: jest.fn(),
    anular: jest.fn(),
  };

  const documentosOperativos = {
    crear: jest.fn(),
    listarPorContenedor: jest.fn(),
    buscarPorDocumentoId: jest.fn(),
    buscarPorId: jest.fn(),
    actualizar: jest.fn(),
    anular: jest.fn(),
  };

  const gruposFactura = {
    crear: jest.fn(),
    listarPorDocumentoOperativoPrincipal: jest.fn(),
    buscarPorFacturaDocumentoId: jest.fn(),
    buscarPorId: jest.fn(),
    actualizar: jest.fn(),
    anular: jest.fn(),
  };

  const grupoFacturaDocumentos = {
    crear: jest.fn(),
    listarPorGrupoFactura: jest.fn(),
    buscarActivoPorDocumentoId: jest.fn(),
    buscarPorId: jest.fn(),
    actualizar: jest.fn(),
    anular: jest.fn(),
  };

  const workspaceDocumentalV2 = {
    construirDesdeExpedienteV1: jest.fn(),
  };

  const materializarContextoOperativoV2UseCase = {
    execute: jest.fn(),
  };

  const anularContenedorOperativoV2UseCase = {
    execute: jest.fn(),
  };

  const asociarDocumentoPrincipalV2UseCase = {
    execute: jest.fn(),
  };

  const asociarGrupoFacturaV2UseCase = {
    execute: jest.fn(),
    listarFacturasCandidatas: jest.fn(),
  };

  const asociarDocumentoGrupoFacturaV2UseCase = {
    vincularGuiaExistente: jest.fn(),
    execute: jest.fn(),
    listarDocumentosCandidatos: jest.fn(),
  };

  const regularizarObligacionOpFacturaUseCase = {
    execute: jest.fn(),
  };

  const regularizarObligacionOpReciboHonorarioUseCase = {
    execute: jest.fn(),
  };

  const documentoExistenteReadonlyRepository = {
    listarCandidatosPrincipal: jest.fn(),
  };

  const consultarTrazabilidadV2UseCase = {
    execute: jest.fn(),
  };

  const evaluarCorrespondenciaPagoFacturaUseCase = {
    execute: jest.fn(),
  };

  let controller: DocumentalV2Controller;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new DocumentalV2Controller(
      contenedores as any,
      documentosOperativos as any,
      gruposFactura as any,
      grupoFacturaDocumentos as any,
      workspaceDocumentalV2 as any,
      materializarContextoOperativoV2UseCase as any,
      anularContenedorOperativoV2UseCase as any,
      asociarDocumentoPrincipalV2UseCase as any,
      asociarGrupoFacturaV2UseCase as any,
      asociarDocumentoGrupoFacturaV2UseCase as any,
      regularizarObligacionOpFacturaUseCase as any,
      regularizarObligacionOpReciboHonorarioUseCase as any,
      consultarTrazabilidadV2UseCase as any,
      documentoExistenteReadonlyRepository as any,
      evaluarCorrespondenciaPagoFacturaUseCase as any,
    );
  });


  it('materializa contexto operativo desde expediente V1 propagando headers confiables', async () => {
    const esperado = {
      expedienteId: 16,
      contenedorOperativo: {
        id: 10,
        empresaCodigo: 'BBTI',
        clienteDestinoId: 2,
        tipoContexto: 'expediente_v1',
        codigo: '0501',
        estado: 'activo',
      },
      idempotente: false,
      workspaceDebeRefrescar: true,
    };
    materializarContextoOperativoV2UseCase.execute.mockResolvedValue(esperado);

    await expect(
      controller.materializarContextoOperativoDesdeExpedienteV1(
        16,
        '1',
        'admin@documental.local',
        '1',
        'BBTI',
        '2',
        'req-1',
        'corr-1',
      ),
    ).resolves.toBe(esperado);

    expect(materializarContextoOperativoV2UseCase.execute).toHaveBeenCalledWith({
      expedienteId: 16,
      usuario: {
        id: 1,
        email: 'admin@documental.local',
        workspaceId: 1,
        empresaCodigo: 'BBTI',
        clienteDestinoId: 2,
        requestId: 'req-1',
        correlationId: 'corr-1',
        origen: 'api-gateway',
      },
    });
  });

  it('consulta trazabilidad canónica V2 por contenedor operativo', async () => {
    const esperado = {
      version: 1,
      contenedorOperativoId: 2,
      items: [],
      cobertura: { auditoria: false, documentoEventos: false, parcial: true },
      advertencias: ['SIN_EVENTOS_DOCUMENTALES'],
    };
    consultarTrazabilidadV2UseCase.execute.mockResolvedValue(esperado);

    await expect(
      controller.consultarTrazabilidadPorContenedor(2, 'BBTI', '2'),
    ).resolves.toBe(esperado);

    expect(consultarTrazabilidadV2UseCase.execute).toHaveBeenCalledWith({
      contenedorOperativoId: 2,
      usuario: {
        empresaCodigo: 'BBTI',
        clienteDestinoId: 2,
      },
    });
  });

  it('crea un contenedor operativo usando el service V2', async () => {
    const esperado = { id: 1, codigo: '050201' };
    contenedores.crear.mockResolvedValue(esperado);

    await expect(
      controller.crearContenedor({
        empresaCodigo: 'BBTI',
        tipoContexto: 'centro_costo_op',
        codigo: '050201',
      }),
    ).resolves.toBe(esperado);

    expect(contenedores.crear).toHaveBeenCalledWith({
      empresaCodigo: 'BBTI',
      tipoContexto: 'centro_costo_op',
      codigo: '050201',
    });
  });

  it('lista contenedores normalizando query numérica', () => {
    contenedores.listar.mockReturnValue({ items: [], total: 0, limit: 10, offset: 0 });

    controller.listarContenedores('BBTI', '2', 'centro_costo_op', 'activo', '050201', '10', '0');

    expect(contenedores.listar).toHaveBeenCalledWith({
      empresaCodigo: 'BBTI',
      clienteDestinoId: 2,
      tipoContexto: 'centro_costo_op',
      estado: 'activo',
      q: '050201',
      limit: 10,
      offset: 0,
    });
  });

  it('crea un documento operativo principal usando el service V2', async () => {
    const esperado = { id: 10, documentoId: 99 };
    documentosOperativos.crear.mockResolvedValue(esperado);

    await expect(
      controller.crearDocumentoOperativoPrincipal({
        contenedorOperativoId: 1,
        documentoId: 99,
        tipoPrincipal: 'OC',
      }),
    ).resolves.toBe(esperado);

    expect(documentosOperativos.crear).toHaveBeenCalledWith({
      contenedorOperativoId: 1,
      documentoId: 99,
      tipoPrincipal: 'OC',
    });
  });

  it('crea un grupo de factura usando el service V2', async () => {
    const esperado = { id: 20, facturaDocumentoId: 200 };
    gruposFactura.crear.mockResolvedValue(esperado);

    await expect(
      controller.crearGrupoFactura({
        documentoOperativoPrincipalId: 10,
        facturaDocumentoId: 200,
      }),
    ).resolves.toBe(esperado);

    expect(gruposFactura.crear).toHaveBeenCalledWith({
      documentoOperativoPrincipalId: 10,
      facturaDocumentoId: 200,
    });
  });

  it('lista facturas candidatas para Grupo de Factura V2 usando el usecase operativo', async () => {
    const esperado = [{ documentoId: 910002, facturaLabel: 'Factura F001-00009001' }];
    asociarGrupoFacturaV2UseCase.listarFacturasCandidatas.mockResolvedValue(esperado);

    await expect(
      controller.listarFacturasCandidatas(
        '3',
        'F001',
        '1',
        '20',
        '1',
        'admin@documental.local',
        '1',
        'BBTI',
        '2',
        'req-1',
        'corr-1',
      ),
    ).resolves.toBe(esperado);

    expect(asociarGrupoFacturaV2UseCase.listarFacturasCandidatas).toHaveBeenCalledWith({
      documentoOperativoPrincipalId: 3,
      texto: 'F001',
      pagina: 1,
      limite: 20,
      usuario: {
        id: 1,
        email: 'admin@documental.local',
        workspaceId: 1,
        empresaCodigo: 'BBTI',
        clienteDestinoId: 2,
        requestId: 'req-1',
        correlationId: 'corr-1',
        origen: 'api-gateway',
      },
    });
  });

  it('asocia una factura creando Grupo de Factura V2 usando el usecase operativo', async () => {
    const esperado = {
      grupoFactura: { id: 4, documentoOperativoPrincipalId: 3, facturaDocumentoId: 910002 },
      idempotente: false,
      workspaceDebeRefrescar: true,
    };
    asociarGrupoFacturaV2UseCase.execute.mockResolvedValue(esperado);

    await expect(
      controller.asociarGrupoFactura(
        { documentoOperativoPrincipalId: 3, facturaDocumentoId: 910002 },
        '1',
        'admin@documental.local',
        '1',
        'BBTI',
        '2',
        'req-1',
        'corr-1',
      ),
    ).resolves.toBe(esperado);

    expect(asociarGrupoFacturaV2UseCase.execute).toHaveBeenCalledWith({
      documentoOperativoPrincipalId: 3,
      facturaDocumentoId: 910002,
      usuario: {
        id: 1,
        email: 'admin@documental.local',
        workspaceId: 1,
        empresaCodigo: 'BBTI',
        clienteDestinoId: 2,
        requestId: 'req-1',
        correlationId: 'corr-1',
        origen: 'api-gateway',
      },
    });
  });

  it('lista documentos candidatos para Grupo de Factura V2 usando el usecase operativo', async () => {
    const esperado = [{ documentoId: 910007, tipoDocumental: 'GUIA_REMISION' }];
    asociarDocumentoGrupoFacturaV2UseCase.listarDocumentosCandidatos.mockResolvedValue(esperado);

    await expect(
      controller.listarDocumentosCandidatosGrupo(
        '2',
        'GUIA_REMISION',
        'T001',
        '1',
        '20',
        '1',
        'admin@documental.local',
        '1',
        'BBTI',
        '2',
        'req-2',
        'corr-2',
      ),
    ).resolves.toBe(esperado);

    expect(asociarDocumentoGrupoFacturaV2UseCase.listarDocumentosCandidatos).toHaveBeenCalledWith({
      grupoFacturaId: 2,
      tipoDocumental: 'GUIA_REMISION',
      texto: 'T001',
      pagina: 1,
      limite: 20,
      usuario: {
        id: 1,
        email: 'admin@documental.local',
        workspaceId: 1,
        empresaCodigo: 'BBTI',
        clienteDestinoId: 2,
        requestId: 'req-2',
        correlationId: 'corr-2',
        origen: 'api-gateway',
      },
    });
  });

  it('asocia un documento a Grupo de Factura V2 usando el usecase operativo', async () => {
    const esperado = {
      documentoGrupoFactura: { id: 1, grupoFacturaId: 2, documentoId: 910007 },
      idempotente: false,
      workspaceDebeRefrescar: true,
    };
    asociarDocumentoGrupoFacturaV2UseCase.vincularGuiaExistente.mockResolvedValue(esperado);

    await expect(
      controller.asociarDocumentoGrupoFactura(
        { grupoFacturaId: 2, documentoId: 910007, tipoRelacion: 'adjunto_guia' },
        '1',
        'admin@documental.local',
        '1',
        'BBTI',
        '2',
        'req-2',
        'corr-2',
      ),
    ).resolves.toBe(esperado);

    expect(asociarDocumentoGrupoFacturaV2UseCase.vincularGuiaExistente).toHaveBeenCalledWith({
      grupoFacturaId: 2,
      documentoId: 910007,
      tipoRelacion: 'adjunto_guia',
      decisionCorrespondencia: undefined,
      usuario: {
        id: 1,
        email: 'admin@documental.local',
        workspaceId: 1,
        empresaCodigo: 'BBTI',
        clienteDestinoId: 2,
        requestId: 'req-2',
        correlationId: 'corr-2',
        origen: 'api-gateway',
        tienePermisoAutorizarExcepcion: false,
      },
    });
  });

  it('regulariza una obligación OP mediante el usecase dedicado preservando contexto confiable', async () => {
    const esperado = {
      grupoFacturaId: 116,
      documentoId: 910008,
      tipoRelacion: 'regularizador_factura',
      estadoRegularizacion: 'REGULARIZADO',
      idempotente: false,
    };

    regularizarObligacionOpFacturaUseCase.execute.mockResolvedValue(esperado);

    await expect(
      controller.regularizarObligacionOpFactura(
        { grupoFacturaId: 116, documentoId: 910008 },
        '6',
        'finanzas@documental.local',
        '12',
        'BBTI',
        '2',
        'req-b4',
        'corr-b4',
      ),
    ).resolves.toBe(esperado);

    expect(regularizarObligacionOpFacturaUseCase.execute).toHaveBeenCalledTimes(1);
    expect(regularizarObligacionOpFacturaUseCase.execute).toHaveBeenCalledWith({
      grupoFacturaId: 116,
      documentoId: 910008,
      usuario: {
        id: 6,
        email: 'finanzas@documental.local',
        workspaceId: 12,
        empresaCodigo: 'BBTI',
        clienteDestinoId: 2,
        requestId: 'req-b4',
        correlationId: 'corr-b4',
        origen: 'api-gateway',
      },
    });

    expect(asociarDocumentoGrupoFacturaV2UseCase.execute).not.toHaveBeenCalled();
  });

  it('regulariza una obligación OP mediante RECIBO_HONORARIO preservando contexto confiable', async () => {
    const esperado = {
      grupoFacturaId: 116,
      documentoId: 701,
      tipoRelacion: 'regularizador_recibo_honorario',
      estadoRegularizacion: 'REGULARIZADO',
      idempotente: false,
    };

    regularizarObligacionOpReciboHonorarioUseCase.execute.mockResolvedValue(
      esperado,
    );

    await expect(
      controller.regularizarObligacionOpReciboHonorario(
        {
          grupoFacturaId: 116,
          documentoId: 701,
        },
        '1',
        'admin@documental.local',
        '1',
        'BBTI',
        '2',
        'req-rh-1',
        'corr-rh-1',
      ),
    ).resolves.toBe(esperado);

    expect(
      regularizarObligacionOpReciboHonorarioUseCase.execute,
    ).toHaveBeenCalledTimes(1);

    expect(
      regularizarObligacionOpReciboHonorarioUseCase.execute,
    ).toHaveBeenCalledWith({
      grupoFacturaId: 116,
      documentoId: 701,
      usuario: {
        id: 1,
        email: 'admin@documental.local',
        workspaceId: 1,
        empresaCodigo: 'BBTI',
        clienteDestinoId: 2,
        requestId: 'req-rh-1',
        correlationId: 'corr-rh-1',
        origen: 'api-gateway',
      },
    });
  });

  it('vincula un documento a un grupo de factura usando el service V2', async () => {
    const esperado = { id: 30, documentoId: 300 };
    grupoFacturaDocumentos.crear.mockResolvedValue(esperado);

    await expect(
      controller.crearGrupoFacturaDocumento({
        grupoFacturaId: 20,
        documentoId: 300,
        tipoRelacion: 'guia',
      }),
    ).resolves.toBe(esperado);

    expect(grupoFacturaDocumentos.crear).toHaveBeenCalledWith({
      grupoFacturaId: 20,
      documentoId: 300,
      tipoRelacion: 'guia',
    });
  });


  it('construye vista interna workspace V2 desde expediente V1', async () => {
    const esperado = {
      origen: {
        modeloEntrada: 'V1',
        expedienteId: 41,
        modo: 'lectura',
      },
      resumen: {
        documentosOperativosPrincipales: 1,
        gruposFactura: 1,
      },
    };
    workspaceDocumentalV2.construirDesdeExpedienteV1.mockResolvedValue(esperado);

    await expect(controller.construirWorkspaceDesdeExpedienteV1(41)).resolves.toBe(esperado);

    expect(workspaceDocumentalV2.construirDesdeExpedienteV1).toHaveBeenCalledWith(41);
  });

  it('propaga contexto autenticado al anular un Contenedor Operativo V2', async () => {
    const esperado = {
      contenedorOperativo: {
        id: 4,
        estado: 'anulado',
        motivoAnulacion: 'Motivo controlado',
      },
      idempotente: false,
      workspaceDebeRefrescar: true,
    };

    anularContenedorOperativoV2UseCase.execute.mockResolvedValue(esperado);

    await expect(
      controller.anularContenedor(
        4,
        { motivo: 'Motivo controlado' },
        '1',
        'admin@documental.local',
        '1',
        'BBTI',
        '2',
        'bc8faa7a-ff31-4fd9-9014-86c92db3c3fa',
        'DOCUMENTAL',
        'admin',
        'b2ea3424-91c9-45d3-b12c-1f0fac78e6c6',
        'b2ea3424-91c9-45d3-b12c-1f0fac78e6c6',
      ),
    ).resolves.toBe(esperado);

    expect(anularContenedorOperativoV2UseCase.execute).toHaveBeenCalledWith({
      contenedorOperativoId: 4,
      motivo: 'Motivo controlado',
      usuario: {
        id: 1,
        email: 'admin@documental.local',
        workspaceId: 1,
        empresaCodigo: 'BBTI',
        clienteDestinoId: 2,
        sessionContextId: 'bc8faa7a-ff31-4fd9-9014-86c92db3c3fa',
        sistemaCodigo: 'DOCUMENTAL',
        perfilCodigo: 'admin',
        requestId: 'b2ea3424-91c9-45d3-b12c-1f0fac78e6c6',
        correlationId: 'b2ea3424-91c9-45d3-b12c-1f0fac78e6c6',
        origen: 'api-gateway',
      },
    });
  });

});
