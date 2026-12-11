jest.mock('@documental/database', () => ({ sql: jest.fn() }));

import { BadRequestException } from '@nestjs/common';

import { WorkspaceDocumentalV2UseCase } from './workspace-documental-v2.usecase';
import type { ExpedienteV1ComoV2CompatibilidadView } from '../adapters/v1-v2-compatibility.types';

const compatibilidadBase: ExpedienteV1ComoV2CompatibilidadView = {
  origen: {
    modelo: 'V1',
    expedienteId: 41,
    modo: 'lectura',
  },
  contenedorOperativo: {
    empresaCodigo: 'BBTI',
    clienteDestinoId: 2,
    tipoContexto: 'expediente_v1',
    codigo: '050201',
    nombre: 'PRODUCCION C X DISTRIBUIR',
    descripcion: 'PRODUCCION C X DISTRIBUIR',
    centroCostoCodigo: null,
    ordenProduccionCodigo: null,
    proyectoCodigo: null,
    estado: 'abierto',
    metadata: {},
    origen: {
      modelo: 'V1',
      expedienteId: 41,
      modo: 'lectura',
    },
  },
  documentosOperativosPrincipales: [
    {
      documentoId: 1,
      tipoPrincipal: 'OC',
      esPrincipalActivo: true,
      estado: 'confirmado',
      metadata: {},
      origen: {
        modelo: 'V1',
        expedienteId: 41,
        modo: 'lectura',
        tipoRelacionV1: 'principal_oc',
        esPrincipalV1: true,
      },
    },
  ],
  gruposFactura: [
    {
      facturaDocumentoId: 2,
      documentoOperativoPrincipalDocumentoId: 1,
      estado: 'pendiente_revision',
      metadata: {},
      documentos: [],
      origen: {
        modelo: 'V1',
        expedienteId: 41,
        modo: 'lectura',
        tipoDocumentalV1: 'FACTURA',
        tipoRelacionV1: 'adjunto_factura',
      },
    },
  ],
  adjuntosNoClasificados: [],
  advertencias: [],
};

describe('WorkspaceDocumentalV2UseCase', () => {
  const adapter = {
    construirVistaV2DesdeExpedienteV1: jest.fn(),
  };
  const contenedores = {
    buscarPorClave: jest.fn(),
  };
  const documentosOperativos = {
    buscarPorId: jest.fn(),
    buscarPorDocumentoId: jest.fn(),
    listarActivosPorContenedorOperativoId: jest.fn(),
  };
  const documentosExistentes = {
    buscarPorId: jest.fn(),
  };
  const gruposFactura = {
    buscarPorFacturaDocumentoId: jest.fn(),
    listarPorDocumentoOperativoPrincipal: jest.fn(),
  };
  const grupoFacturaDocumentos = {
    listarRelacionesGuiaNi: jest.fn(),
    buscarActivoPorDocumentoId: jest.fn(),
    listarPorGrupoFactura: jest.fn(),
  };
  const viewMapper = {
    enriquecer: jest.fn((workspace) => workspace),
  };

  let useCase: WorkspaceDocumentalV2UseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    grupoFacturaDocumentos.listarRelacionesGuiaNi.mockResolvedValue([]);

    documentosOperativos.listarActivosPorContenedorOperativoId.mockResolvedValue([]);
    documentosExistentes.buscarPorId.mockResolvedValue(null);
    gruposFactura.listarPorDocumentoOperativoPrincipal.mockResolvedValue([]);
    grupoFacturaDocumentos.buscarActivoPorDocumentoId.mockResolvedValue(null);
    grupoFacturaDocumentos.listarPorGrupoFactura.mockResolvedValue([]);

    useCase = new WorkspaceDocumentalV2UseCase(
      adapter as any,
      contenedores as any,
      documentosOperativos as any,
      documentosExistentes as any,
      gruposFactura as any,
      grupoFacturaDocumentos as any,
      viewMapper as any,
    );
  });

  it('construye una vista workspace con compatibilidad V1 y estado de persistencia V2', async () => {
    adapter.construirVistaV2DesdeExpedienteV1.mockResolvedValue(compatibilidadBase);
    contenedores.buscarPorClave.mockResolvedValue({ id: 1, codigo: '050201' });
    documentosOperativos.buscarPorDocumentoId.mockResolvedValue({ id: 1, documentoId: 1 });
    gruposFactura.buscarPorFacturaDocumentoId.mockResolvedValue({ id: 1, facturaDocumentoId: 2 });

    const result = await useCase.construirDesdeExpedienteV1(41);

    expect(adapter.construirVistaV2DesdeExpedienteV1).toHaveBeenCalledWith(41);
    expect(contenedores.buscarPorClave).toHaveBeenCalledWith({
      empresaCodigo: 'BBTI',
      tipoContexto: 'expediente_v1',
      codigo: '050201',
    });
    expect(documentosOperativos.buscarPorDocumentoId).toHaveBeenCalledWith(1);
    expect(gruposFactura.buscarPorFacturaDocumentoId).toHaveBeenCalledWith(2);
    expect(viewMapper.enriquecer).toHaveBeenCalledTimes(1);
    expect(documentosOperativos.listarActivosPorContenedorOperativoId).toHaveBeenCalledWith(1);
    expect(result.resumen).toEqual({
      documentosOperativosPrincipales: 1,
      documentosOperativosPrincipalesPersistidos: 1,
      gruposFactura: 1,
      gruposFacturaPersistidos: 1,
      documentosGrupoFactura: 0,
      documentosGrupoFacturaPersistidos: 0,
      adjuntosNoClasificados: 0,
      advertencias: 0,
    });
    expect(result.contenedorOperativo.estadoPersistencia).toBe('persistido');
    expect(result.documentosOperativosPrincipales[0].estadoPersistencia).toBe('persistido');
    expect(result.gruposFactura[0].estadoPersistencia).toBe('persistido');
  });

  it('usa el principal V2 persistido cuando el grupo derivado V1 apunta a otro principal', async () => {
    adapter.construirVistaV2DesdeExpedienteV1.mockResolvedValue(compatibilidadBase);
    contenedores.buscarPorClave.mockResolvedValue({ id: 5, codigo: '050201' });
    documentosOperativos.buscarPorDocumentoId.mockResolvedValue({ id: 3, documentoId: 21 });
    documentosOperativos.buscarPorId.mockResolvedValue({
      id: 3,
      contenedorOperativoId: 5,
      documentoId: 21,
      tipoPrincipal: 'OC',
      esPrincipalActivo: true,
      estado: 'activo',
      metadata: {},
      creadoPor: 1,
      creadoEn: '2026-07-30 14:35:00+00',
      actualizadoPor: null,
      actualizadoEn: null,
      anuladoPor: null,
      anuladoEn: null,
      motivoAnulacion: null,
    });
    gruposFactura.buscarPorFacturaDocumentoId.mockResolvedValue({
      id: 3,
      documentoOperativoPrincipalId: 3,
      facturaDocumentoId: 2,
      estado: 'pendiente_revision',
      metadata: {},
      creadoPor: 1,
      creadoEn: '2026-07-30 14:38:00+00',
      actualizadoPor: null,
      actualizadoEn: null,
      anuladoPor: null,
      anuladoEn: null,
      motivoAnulacion: null,
    });

    const result = await useCase.construirDesdeExpedienteV1(41);

    expect(documentosOperativos.buscarPorId).toHaveBeenCalledWith(3);
    expect(result.gruposFactura).toHaveLength(1);
    expect(result.gruposFactura[0].estadoPersistencia).toBe('persistido');
    expect(
      result.gruposFactura[0].vista.documentoOperativoPrincipalDocumentoId,
    ).toBe(21);
    expect(result.gruposFactura[0].persistido?.documentoOperativoPrincipalId).toBe(3);
  });

  it('no escribe V2 y marca entidades no persistidas cuando los services no encuentran filas', async () => {
    adapter.construirVistaV2DesdeExpedienteV1.mockResolvedValue(compatibilidadBase);
    contenedores.buscarPorClave.mockResolvedValue(null);
    documentosOperativos.buscarPorDocumentoId.mockResolvedValue(null);
    gruposFactura.buscarPorFacturaDocumentoId.mockResolvedValue(null);

    const result = await useCase.construirDesdeExpedienteV1(41);

    expect(result.contenedorOperativo.estadoPersistencia).toBe('no_persistido');
    expect(result.documentosOperativosPrincipales[0].estadoPersistencia).toBe('no_persistido');
    expect(result.gruposFactura[0].estadoPersistencia).toBe('no_persistido');
    expect(contenedores.buscarPorClave).toHaveBeenCalledTimes(1);
    expect(documentosOperativos.buscarPorDocumentoId).toHaveBeenCalledTimes(1);
    expect(gruposFactura.buscarPorFacturaDocumentoId).toHaveBeenCalledTimes(1);
    expect(grupoFacturaDocumentos.buscarActivoPorDocumentoId).not.toHaveBeenCalled();

    expect(documentosOperativos.listarActivosPorContenedorOperativoId).not.toHaveBeenCalled();
    expect(documentosExistentes.buscarPorId).not.toHaveBeenCalled();
  });

  it('incluye documentos operativos principales V2 persistidos aunque V1 no traiga principal', async () => {
    const compatibilidadSinPrincipal = {
      ...compatibilidadBase,
      documentosOperativosPrincipales: [],
      advertencias: [
        'EXPEDIENTE_V1_SIN_DOCUMENTO_PRINCIPAL: Falta asociar un documento operativo principal.',
      ],
    };

    adapter.construirVistaV2DesdeExpedienteV1.mockResolvedValue(compatibilidadSinPrincipal);
    contenedores.buscarPorClave.mockResolvedValue({
      id: 2,
      empresaCodigo: 'BBTI',
      clienteDestinoId: 2,
      tipoContexto: 'expediente_v1',
      codigo: '900003',
      estado: 'activo',
    });

    documentosOperativos.buscarPorDocumentoId.mockResolvedValue(null);
    documentosOperativos.listarActivosPorContenedorOperativoId.mockResolvedValue([
      {
        id: 3,
        contenedorOperativoId: 2,
        documentoId: 910001,
        tipoPrincipal: 'OC',
        esPrincipalActivo: true,
        estado: 'activo',
        metadata: {},
        creadoPor: 1,
        creadoEn: '2026-07-13 13:00:00+00',
        actualizadoPor: null,
        actualizadoEn: null,
        anuladoPor: null,
        anuladoEn: null,
        motivoAnulacion: null,
      },
    ]);

    documentosExistentes.buscarPorId.mockImplementation(async (documentoId: number) => {
      if (documentoId === 910001) {
        return {
          id: 910001,
          clienteAbreviatura: 'BBTI',
          tipoDocumental: 'OC',
          rucEmisor: '20100011111',
          razonSocialEmisor: 'PROVEEDOR SANDBOX OC A S.A.C.',
          serie: null,
          numero: 'OC-900001',
          claveDocumental: 'BBTI|OC|OC-900001',
          estado: 'confirmado',
          fechaEmision: '2026-07-01',
          moneda: 'PEN',
          montoTotal: 1200,
          nombreArchivo: 'OC_OC-900001.pdf',
        };
      }

      if (documentoId === 910002) {
        return {
          id: 910002,
          clienteAbreviatura: 'BBTI',
          tipoDocumental: 'FACTURA',
          rucEmisor: '20100011111',
          razonSocialEmisor: 'PROVEEDOR SANDBOX OC A S.A.C.',
          serie: 'F001',
          numero: '900002',
          claveDocumental: 'BBTI|FACTURA|F001|900002',
          estado: 'confirmado',
          fechaEmision: '2026-07-02',
          moneda: 'PEN',
          montoTotal: 1200,
          nombreArchivo: 'FACTURA_F001-900002.pdf',
        };
      }

      return null;
    });

    gruposFactura.buscarPorFacturaDocumentoId.mockResolvedValue(null);

    const result = await useCase.construirDesdeExpedienteV1(900003);

    expect(documentosOperativos.buscarPorDocumentoId).not.toHaveBeenCalled();
    expect(documentosOperativos.listarActivosPorContenedorOperativoId).toHaveBeenCalledWith(2);
    expect(documentosExistentes.buscarPorId).toHaveBeenCalledWith(910001);

    expect(result.documentosOperativosPrincipales).toHaveLength(1);
    expect(result.documentosOperativosPrincipales[0].estadoPersistencia).toBe('persistido');
    expect(result.documentosOperativosPrincipales[0].persistido?.id).toBe(3);
    expect(result.documentosOperativosPrincipales[0].persistido?.documentoId).toBe(910001);

    expect(result.resumen.documentosOperativosPrincipales).toBe(1);
    expect(result.resumen.documentosOperativosPrincipalesPersistidos).toBe(1);
    expect(result.advertencias).toHaveLength(0);
    expect(result.resumen.advertencias).toBe(0);
  });

  it('incluye Grupos de Factura V2 persistidos aunque V1 no traiga grupo base', async () => {
    const compatibilidadSinGrupo = {
      ...compatibilidadBase,
      gruposFactura: [],
    };

    adapter.construirVistaV2DesdeExpedienteV1.mockResolvedValue(compatibilidadSinGrupo);
    contenedores.buscarPorClave.mockResolvedValue({
      id: 2,
      empresaCodigo: 'BBTI',
      clienteDestinoId: 2,
      tipoContexto: 'expediente_v1',
      codigo: '900003',
      estado: 'activo',
    });

    documentosOperativos.buscarPorDocumentoId.mockResolvedValue(null);
    documentosOperativos.listarActivosPorContenedorOperativoId.mockResolvedValue([
      {
        id: 3,
        contenedorOperativoId: 2,
        documentoId: 910001,
        tipoPrincipal: 'OC',
        esPrincipalActivo: true,
        estado: 'activo',
        metadata: {},
        creadoPor: 1,
        creadoEn: '2026-07-13 13:00:00+00',
        actualizadoPor: null,
        actualizadoEn: null,
        anuladoPor: null,
        anuladoEn: null,
        motivoAnulacion: null,
      },
    ]);

    gruposFactura.buscarPorFacturaDocumentoId.mockResolvedValue(null);
    gruposFactura.listarPorDocumentoOperativoPrincipal.mockResolvedValue([
      {
        id: 4,
        documentoOperativoPrincipalId: 3,
        facturaDocumentoId: 910002,
        origenObligacion: 'FACTURA',
        estado: 'pendiente_revision',
        metadata: {},
        creadoPor: 1,
        creadoEn: '2026-07-13 13:10:00+00',
        actualizadoPor: null,
        actualizadoEn: null,
        anuladoPor: null,
        anuladoEn: null,
        motivoAnulacion: null,
      },
    ]);

    documentosExistentes.buscarPorId.mockResolvedValueOnce({
      id: 910001,
      clienteAbreviatura: 'BBTI',
      tipoDocumental: 'OC',
      rucEmisor: '20100011111',
      razonSocialEmisor: 'PROVEEDOR SANDBOX OC A S.A.C.',
      serie: null,
      numero: 'OC-900001',
      claveDocumental: 'BBTI|OC|OC-900001',
      estado: 'confirmado',
      fechaEmision: '2026-07-01',
      moneda: 'PEN',
      montoTotal: 1500,
      nombreArchivo: 'OC_OC-900001.pdf',
    }).mockResolvedValueOnce({
      id: 910002,
      clienteAbreviatura: 'BBTI',
      tipoDocumental: 'FACTURA',
      rucEmisor: '20100022222',
      razonSocialEmisor: 'PROVEEDOR SANDBOX FACTURA A S.A.C.',
      serie: 'F001',
      numero: '00009001',
      claveDocumental: 'BBTI|FACTURA|F001|00009001',
      estado: 'confirmado',
      fechaEmision: '2026-07-02',
      moneda: 'PEN',
      montoTotal: 1800,
      nombreArchivo: 'FACTURA_F001-00009001.pdf',
    });

    const result = await useCase.construirDesdeExpedienteV1(900003);

    expect(gruposFactura.listarPorDocumentoOperativoPrincipal).toHaveBeenCalledWith(3);
    expect(documentosExistentes.buscarPorId).toHaveBeenCalledWith(910002);
    expect(result.gruposFactura).toHaveLength(1);
    expect(result.gruposFactura[0].estadoPersistencia).toBe('persistido');
    expect(Number(result.gruposFactura[0].persistido?.id)).toBe(4);
    expect(Number(result.gruposFactura[0].persistido?.facturaDocumentoId)).toBe(910002);
    expect(result.gruposFactura[0].documentos).toHaveLength(0);
    expect(result.resumen.gruposFactura).toBe(1);
    expect(result.resumen.gruposFacturaPersistidos).toBe(1);
    expect(result.resumen.documentosGrupoFactura).toBe(0);
  });

  describe('proyeccion persistida ORDEN_PAGO', () => {
    const documentoOp = {
      id: 443,
      clienteAbreviatura: 'BBTI',
      tipoDocumental: 'ORDEN_PAGO',
      rucEmisor: null,
      razonSocialEmisor: null,
      serie: null,
      numero: 'OP-153',
      claveDocumental: 'BBTI|ORDEN_PAGO|OP-153',
      estado: 'confirmado',
      fechaEmision: '2026-09-15',
      moneda: 'PEN',
      montoTotal: 100,
      nombreArchivo: 'OP-153.pdf',
      metadata: {},
    };

    const principalOp = {
      id: 153,
      contenedorOperativoId: 1,
      documentoId: 443,
      tipoPrincipal: 'ORDEN_PAGO',
      esPrincipalActivo: true,
      estado: 'activo',
      metadata: {},
      creadoPor: 1,
      creadoEn: '2026-09-15 00:00:00+00',
      actualizadoPor: null,
      actualizadoEn: null,
      anuladoPor: null,
      anuladoEn: null,
      motivoAnulacion: null,
    };

    const grupoOp = {
      id: 116,
      documentoOperativoPrincipalId: 153,
      facturaDocumentoId: null,
      origenObligacion: 'ORDEN_PAGO' as const,
      estado: 'pendiente_revision',
      metadata: {},
      creadoPor: 1,
      creadoEn: '2026-09-15 00:00:00+00',
      actualizadoPor: null,
      actualizadoEn: null,
      anuladoPor: null,
      anuladoEn: null,
      motivoAnulacion: null,
    };

    const compatibilidadOp = {
      ...compatibilidadBase,
      origen: {
        ...compatibilidadBase.origen,
        expedienteId: 118,
      },
      contenedorOperativo: {
        ...compatibilidadBase.contenedorOperativo,
        empresaCodigo: 'BBTI',
        clienteDestinoId: 2,
        codigo: '090101',
        nombre: 'CC Pruebas',
        descripcion: 'CC Pruebas',
        origen: {
          ...compatibilidadBase.contenedorOperativo.origen,
          expedienteId: 118,
        },
      },
      documentosOperativosPrincipales: [],
      gruposFactura: [],
      advertencias: [],
    };

    const prepararOp = ({
      principal = principalOp,
      grupo = grupoOp,
      documento = documentoOp,
      contenedorId = 1,
    }: {
      principal?: typeof principalOp;
      grupo?: typeof grupoOp | {
        id: number;
        documentoOperativoPrincipalId: number;
        facturaDocumentoId: number | null;
        origenObligacion: 'FACTURA' | 'ORDEN_PAGO';
        estado: string;
        metadata: Record<string, unknown>;
        creadoPor: number | null;
        creadoEn: string;
        actualizadoPor: number | null;
        actualizadoEn: string | null;
        anuladoPor: number | null;
        anuladoEn: string | null;
        motivoAnulacion: string | null;
      };
      documento?: typeof documentoOp | null;
      contenedorId?: number;
    } = {}) => {
      adapter.construirVistaV2DesdeExpedienteV1.mockResolvedValue(compatibilidadOp);
      contenedores.buscarPorClave.mockResolvedValue({
        id: contenedorId,
        empresaCodigo: 'BBTI',
        clienteDestinoId: 2,
        expedienteV1Id: 118,
        tipoContexto: 'expediente_v1',
        codigo: '090101',
        estado: 'activo',
      });
      documentosOperativos.listarActivosPorContenedorOperativoId.mockResolvedValue([principal]);
      gruposFactura.listarPorDocumentoOperativoPrincipal.mockResolvedValue([grupo]);
      documentosExistentes.buscarPorId.mockResolvedValue(documento);
    };

    it('proyecta OP sin Factura y conserva grupo y documento base del principal', async () => {
      prepararOp();

      const result = await useCase.construirDesdeExpedienteV1(118);
      const grupo = result.gruposFactura.find(
        (item) => Number(item.persistido?.id) === 116,
      );

      expect(grupo).toBeDefined();
      expect(grupo?.vista.facturaDocumentoId).toBeNull();
      expect(grupo?.vista.documentoOperativoPrincipalDocumentoId).toBe(443);
      expect(Number(grupo?.persistido?.id)).toBe(116);
      expect(documentosExistentes.buscarPorId).toHaveBeenCalledWith(443);

      expect(grupo?.vista.documentoOperativoPrincipalDocumentoId).not.toBe(153);
      expect(grupo?.vista.documentoOperativoPrincipalDocumentoId).not.toBe(116);

      expect(grupo?.vista.origen.tipoDocumentalV1).toBeNull();
      expect(grupo?.vista.metadata).not.toMatchObject({
        compatibilidad: {
          documentoFundador: 'FACTURA',
        },
      });
    });

    it('mantiene Factura NULL fuera de la proyeccion persistida', async () => {
      prepararOp({
        grupo: {
          ...grupoOp,
          origenObligacion: 'FACTURA',
          facturaDocumentoId: null,
        },
      });

      const result = await useCase.construirDesdeExpedienteV1(118);

      expect(result.gruposFactura).toHaveLength(0);
    });

    it('no infiere ORDEN_PAGO cuando origenObligacion esta ausente y Factura es NULL', async () => {
      prepararOp({
        grupo: {
          ...grupoOp,
          origenObligacion: undefined as unknown as 'FACTURA' | 'ORDEN_PAGO',
          facturaDocumentoId: null,
        },
      });

      const result = await useCase.construirDesdeExpedienteV1(118);

      expect(result.gruposFactura).toHaveLength(0);
    });

    it('no proyecta OP con principal inactivo', async () => {
      prepararOp({
        principal: {
          ...principalOp,
          esPrincipalActivo: false,
        },
      });

      const result = await useCase.construirDesdeExpedienteV1(118);

      expect(result.gruposFactura).toHaveLength(0);
    });

    it('no proyecta OP cuando el grupo apunta a otro principal', async () => {
      prepararOp({
        grupo: {
          ...grupoOp,
          documentoOperativoPrincipalId: 999,
        },
      });

      const result = await useCase.construirDesdeExpedienteV1(118);

      expect(result.gruposFactura).toHaveLength(0);
    });

    it('no proyecta OP cuyo principal pertenece a otro contenedor', async () => {
      prepararOp({
        principal: {
          ...principalOp,
          contenedorOperativoId: 999,
        },
      });

      const result = await useCase.construirDesdeExpedienteV1(118);

      expect(result.gruposFactura).toHaveLength(0);
    });

    it('no proyecta OP cuando el contenedor no pertenece al expediente actual', async () => {
      prepararOp();

      contenedores.buscarPorClave.mockResolvedValue({
        id: 1,
        empresaCodigo: 'BBTI',
        clienteDestinoId: 2,
        expedienteV1Id: 999,
        tipoContexto: 'expediente_v1',
        codigo: '090101',
        estado: 'activo',
      });

      const result = await useCase.construirDesdeExpedienteV1(118);

      expect(result.gruposFactura).toHaveLength(0);
    });

    it('no proyecta OP cuando documento principal y empresa del contexto son incoherentes', async () => {
      prepararOp({
        documento: {
          ...documentoOp,
          clienteAbreviatura: 'OTRA_EMPRESA',
        },
      });

      const result = await useCase.construirDesdeExpedienteV1(118);

      expect(result.gruposFactura).toHaveLength(0);
    });

    it('no proyecta OP cuando falta el documento principal real', async () => {
      prepararOp({
        documento: null,
      });

      const result = await useCase.construirDesdeExpedienteV1(118);

      expect(result.gruposFactura).toHaveLength(0);
    });

    it('caso OP153 equivalente expone grupo116 para validacion contextual de carga-segura', async () => {
      prepararOp();

      const result = await useCase.construirDesdeExpedienteV1(118);
      const grupoSolicitado = result.gruposFactura.find(
        (item) => Number(item.persistido?.id) === 116,
      );

      expect(grupoSolicitado).toBeDefined();
      expect(Number(grupoSolicitado?.persistido?.id)).toBe(116);
      expect(grupoSolicitado?.vista.documentoOperativoPrincipalDocumentoId).toBe(443);
    });
  });

  it('rechaza expedienteId inválido', async () => {
    await expect(useCase.construirDesdeExpedienteV1(0)).rejects.toBeInstanceOf(BadRequestException);
  });

  describe('recepciones durables sin factura', () => {
    function preparar(fase: string | null, principalGrupo = 20) {
      adapter.construirVistaV2DesdeExpedienteV1.mockResolvedValue({...compatibilidadBase,gruposFactura:[],documentosOperativosPrincipales:[]});
      contenedores.buscarPorClave.mockResolvedValue({id:10,expedienteV1Id:41,empresaCodigo:'BBTI'});
      documentosOperativos.listarActivosPorContenedorOperativoId.mockResolvedValue([{id:20,documentoId:1,contenedorOperativoId:10,tipoPrincipal:'OC',esPrincipalActivo:true,estado:'activo'}]);
      gruposFactura.listarPorDocumentoOperativoPrincipal.mockResolvedValue([{id:30,documentoOperativoPrincipalId:principalGrupo,facturaDocumentoId:null,origenObligacion:'FACTURA',estado:'pendiente_revision',nmFase:fase,metadata:{}}]);
    }
    it.each(['RESERVADA','SIN_FACTURA'])('proyecta %s por grupo sin inventar factura', async fase => {
      preparar(fase);
      const result=await useCase.construirDesdeExpedienteV1(41);
      expect(result.gruposFactura).toHaveLength(1);
      expect(result.gruposFactura[0].vista.facturaDocumentoId).toBeNull();
      expect(result.gruposFactura[0].vista.metadata.nmFase).toBe(fase);
      expect(documentosExistentes.buscarPorId).not.toHaveBeenCalledWith(0);
    });
    it('no adopta grupos legacy sin contrato', async () => {
      preparar(null);expect((await useCase.construirDesdeExpedienteV1(41)).gruposFactura).toHaveLength(0);
    });
    it('no proyecta una recepción de otro principal', async () => {
      preparar('SIN_FACTURA',999);expect((await useCase.construirDesdeExpedienteV1(41)).gruposFactura).toHaveLength(0);
    });
  });

  describe('integridad de pertenencias NM por grupo', () => {
    const pertenencia = (
      id: number,
      grupoFacturaId: number,
      documentoId = 70,
      tipoRelacion = 'adjunto_guia',
    ) => ({
      id,
      grupoFacturaId,
      documentoId,
      tipoRelacion,
      estado: 'activo',
      metadata: {},
    });

    const compatibilidad = (
      documentoId: number,
      persistido: any = null,
      tipoRelacion = 'adjunto_guia',
    ) => ({
      vista: {
        documentoId,
        tipoRelacion,
        estado: 'activo',
        metadata: {},
        origen: {
          modelo: 'V1',
          expedienteId: 41,
          modo: 'lectura',
        },
      },
      persistido,
      estadoPersistencia: persistido
        ? 'persistido'
        : 'no_persistido',
    });

    const resolver = (grupoId: number, documentos: any[]) =>
      (useCase as any).mapGrupoFacturaDocumentosPersistidos(
        grupoId,
        documentos,
        41,
      );

    it('conserva la pertenencia exacta de una Guia compartida entre dos grupos', async () => {
      const a = pertenencia(80, 30);
      const b = pertenencia(81, 31);

      grupoFacturaDocumentos.listarPorGrupoFactura
        .mockImplementation(async (id: number) =>
          id === 30 ? [a] : id === 31 ? [b] : [],
        );

      const resultadoA = await resolver(30, [
        compatibilidad(70, a),
      ]);

      const resultadoB = await resolver(31, [
        compatibilidad(70, a),
      ]);

      expect(resultadoA).toHaveLength(1);
      expect(resultadoB).toHaveLength(1);

      expect(resultadoA[0].persistido.id).toBe(80);
      expect(resultadoB[0].persistido.id).toBe(81);

      expect(resultadoA[0].vista.documentoId).toBe(70);
      expect(resultadoB[0].vista.documentoId).toBe(70);

      expect(
        resultadoB[0].vista.metadata.compatibilidad.grupoFacturaId,
      ).toBe(31);
    });

    it('no acredita una pertenencia ajena sin fila propia', async () => {
      grupoFacturaDocumentos.listarPorGrupoFactura
        .mockResolvedValue([]);

      const resultado = await resolver(31, [
        compatibilidad(70, pertenencia(80, 30)),
      ]);

      expect(resultado).toEqual([]);
    });

    it('preserva una NI historica independiente sin inventar pertenencia', async () => {
      grupoFacturaDocumentos.listarPorGrupoFactura
        .mockResolvedValue([pertenencia(80, 30)]);

      const historica = compatibilidad(
        71,
        null,
        'adjunto_nota_ingreso',
      );

      const resultado = await resolver(30, [historica]);

      expect(resultado).toHaveLength(2);
      expect(resultado.find(
        (d: any) => d.vista.documentoId === 71,
      )).toEqual(historica);
    });

    it('deduplica compatibilidad sin pertenencia cuando existe fila exacta', async () => {
      grupoFacturaDocumentos.listarPorGrupoFactura
        .mockResolvedValue([pertenencia(80, 30)]);

      const resultado = await resolver(30, [
        compatibilidad(70),
      ]);

      expect(resultado).toHaveLength(1);
      expect(resultado[0].persistido.id).toBe(80);
    });

    it('incorpora documentos persistidos ausentes en compatibilidad', async () => {
      grupoFacturaDocumentos.listarPorGrupoFactura
        .mockResolvedValue([pertenencia(80, 30)]);

      const resultado = await resolver(30, []);

      expect(resultado).toHaveLength(1);
      expect(resultado[0].vista.documentoId).toBe(70);
      expect(resultado[0].persistido.grupoFacturaId).toBe(30);
    });

    it('no resucita membresías anuladas mediante compatibilidad ni altera el historial recibido', async () => {
      const historia = [{...pertenencia(369,316,853),estado:'anulado'},
        {...pertenencia(370,316,854,'adjunto_nota_ingreso'),estado:'anulado'},pertenencia(373,316,855)];
      const original = JSON.stringify(historia);
      grupoFacturaDocumentos.listarPorGrupoFactura.mockResolvedValue(historia);
      const resultado = await resolver(316,[compatibilidad(853),compatibilidad(854,null,'adjunto_nota_ingreso')]);
      expect(resultado.map((d:any)=>d.vista.documentoId)).toEqual([855]);
      expect(JSON.stringify(historia)).toBe(original);
      expect(documentosExistentes.buscarPorId.mock.calls.flat()).not.toContain(853);
    });

    it('donante sin miembros activos no recupera documentos desde fallback legacy', async () => {
      grupoFacturaDocumentos.listarPorGrupoFactura.mockResolvedValue([{...pertenencia(369,316,853),estado:'anulado'}]);
      expect(await resolver(316,[compatibilidad(853)])).toEqual([]);
      const anulada=compatibilidad(72);anulada.vista.estado='anulado';
      expect(await (useCase as any).mapGrupoFacturaDocumentosPersistidos(null,[anulada],41)).toEqual([]);
    });

    it('proyecta 315/316/317 con Guía compartida y NI canónica, sin exponer 369/370', async () => {
      const historia:any = {315:[pertenencia(367,315,851),pertenencia(368,315,852,'adjunto_nota_ingreso')],
        316:[{...pertenencia(369,316,853),estado:'anulado'},{...pertenencia(370,316,854,'adjunto_nota_ingreso'),estado:'anulado'},pertenencia(373,316,855)],
        317:[pertenencia(371,317,855),pertenencia(372,317,856,'adjunto_nota_ingreso'),pertenencia(374,317,853)]};
      grupoFacturaDocumentos.listarPorGrupoFactura.mockImplementation(async(id:number)=>historia[id]);
      const grupos:any[]=[];
      for(const id of [315,316,317])grupos.push({persistido:{id},documentos:await resolver(id,[])});
      const arista=(g:number,guia:number,miembro:number,ni:number,rel:number)=>({grupoFacturaId:g,guiaDocumentoId:guia,guiaGrupoFacturaDocumentoId:miembro,
        relacionGuiaNiId:rel,estado:'EXPLICITA',documento:{documentoId:ni,tipoDocumental:'NOTA_INGRESO',estado:'confirmado'}});
      grupoFacturaDocumentos.listarRelacionesGuiaNi.mockResolvedValue([arista(315,851,367,852,28),arista(316,855,373,856,30),arista(317,853,374,854,29),arista(317,855,371,856,30)]);
      await (useCase as any).proyectarRelacionesGuiaNi(grupos,{expedienteId:5,empresa:'BBTEC',clienteDestinoId:1});
      expect(grupos.map(g=>g.documentos.map((d:any)=>d.vista.documentoId).sort())).toEqual([[851,852],[855,856],[853,854,855,856]]);
      expect(grupos[1].documentos.find((d:any)=>d.vista.documentoId===856).persistido).toBeNull();
      expect(historia[316]).toHaveLength(3);
    });

    it('conserva metadata persistida y metadata documental institucional', async () => {
      grupoFacturaDocumentos.listarPorGrupoFactura
        .mockResolvedValue([{
          ...pertenencia(80, 30),
          metadata: { testigoPersistido: 'CONSERVAR' },
        }]);

      documentosExistentes.buscarPorId.mockResolvedValue({
        id: 70,
        tipoDocumental: 'GUIA_REMISION',
        serie: 'EG07',
        numero: '00006843',
        estado: 'confirmado',
        metadata: {},
      });

      const resultado = await resolver(30, []);

      expect(resultado[0].vista.metadata.testigoPersistido)
        .toBe('CONSERVAR');

      expect(
        resultado[0].vista.metadata.compatibilidad,
      ).toMatchObject({
        grupoFacturaDocumentoId: 80,
        grupoFacturaId: 30,
        documentoV1: expect.any(Object),
      });

      expect(documentosExistentes.buscarPorId)
        .toHaveBeenCalledWith(70);
    });
  });

  describe('proyección conjunta explícita Guía–NI', () => {
    const relacion = { grupoFacturaId: 30, guiaDocumentoId: 70, guiaGrupoFacturaDocumentoId: 80,
      relacionGuiaNiId: 90, estado: 'EXPLICITA', documento: { documentoId: 71, archivoId: 72, tipoDocumental: 'NOTA_INGRESO' } };
    const grupo = (id: number) => ({ persistido: { id }, documentos: [] });
    it('proyecta la misma NI en cada grupo, sin pertenencia física inventada ni N+1', async () => {
      grupoFacturaDocumentos.listarRelacionesGuiaNi.mockResolvedValue([relacion,{...relacion,grupoFacturaId:31}]);
      const grupos:any[]=[grupo(30),grupo(31)];
      await (useCase as any).proyectarRelacionesGuiaNi(grupos,{expedienteId:41,empresa:'BBTI',clienteDestinoId:2});
      expect(grupoFacturaDocumentos.listarRelacionesGuiaNi).toHaveBeenCalledTimes(1);
      expect(grupoFacturaDocumentos.listarRelacionesGuiaNi).toHaveBeenCalledWith({grupoIds:[30,31],expedienteId:41,empresa:'BBTI',clienteDestinoId:2});
      for(const g of grupos){expect(g.documentos).toHaveLength(1);expect(g.documentos[0].persistido).toBeNull();expect(g.documentos[0].vista.metadata.compatibilidad.grupoFacturaDocumentoId).toBeNull();expect(g.documentos[0].vista.documentoId).toBe(71);}
      expect(documentosExistentes.buscarPorId).not.toHaveBeenCalled();
    });
    it('deduplica NI directa y no infiere parejas históricas', async () => {
      grupoFacturaDocumentos.listarRelacionesGuiaNi.mockResolvedValue([relacion,{...relacion,guiaDocumentoId:99,estado:'NO_ACREDITADA',documento:null}]);
      const grupos:any[]=[{...grupo(30),documentos:[{vista:{documentoId:71},persistido:{id:1}}]}];
      await (useCase as any).proyectarRelacionesGuiaNi(grupos,{expedienteId:41,empresa:'BBTI',clienteDestinoId:2});
      expect(grupos[0].documentos).toHaveLength(1);expect(grupos[0].relacionesGuiaNi[1].estado).toBe('NO_ACREDITADA');
    });
    it('distingue inconsistencia de ausencia y propaga consultas incompletas', async () => {
      grupoFacturaDocumentos.listarRelacionesGuiaNi.mockResolvedValue([{...relacion,estado:'INCONSISTENTE',documento:null}]);
      const grupos:any[]=[grupo(30)];
      const context={expedienteId:41,empresa:'BBTI',clienteDestinoId:2};
      await (useCase as any).proyectarRelacionesGuiaNi(grupos,context);
      expect(grupos[0].documentos).toEqual([]);expect(grupos[0].relacionesGuiaNi[0].estado).toBe('INCONSISTENTE');
      grupoFacturaDocumentos.listarRelacionesGuiaNi.mockRejectedValue(new Error('DB_UNAVAILABLE'));
      await expect((useCase as any).proyectarRelacionesGuiaNi([grupo(30)],context)).rejects.toThrow('DB_UNAVAILABLE');
    });
  });

});
