import { BadRequestException, Injectable } from '@nestjs/common';

import { V1V2CompatibilityAdapter } from '../adapters/v1-v2-compatibility.adapter';
import type {
  AdjuntosNoClasificadosCompatibilidadView,
  DocumentoOperativoPrincipalCompatibilidadView,
  GrupoFacturaCompatibilidadView,
  GrupoFacturaDocumentoCompatibilidadView,
} from '../adapters/v1-v2-compatibility.types';
import { ContenedorOperativoService } from '../contenedor-operativo.service';
import type {
  DocumentoOperativoPrincipalRow,
  GrupoFacturaDocumentoRow,
  GrupoFacturaRow,
  JsonObject,
} from '../documental-v2.types';
import { DocumentoExistenteReadonlyRepository } from '../documento-existente-readonly.repository';
import type { DocumentoExistenteV2 } from '../documento-existente-readonly.repository';
import { DocumentoOperativoPrincipalService } from '../documento-operativo-principal.service';
import { GrupoFacturaDocumentoService } from '../grupo-factura-documento.service';
import { GrupoFacturaService } from '../grupo-factura.service';
import { WorkspaceDocumentalV2ViewMapper } from '../mappers/workspace-documental-v2-view.mapper';
import type {
  AdjuntosNoClasificadosWorkspaceV2,
  DocumentoOperativoPrincipalWorkspaceV2,
  EntidadWorkspaceV2,
  GrupoFacturaDocumentoWorkspaceV2,
  GrupoFacturaWorkspaceV2,
  WorkspaceDocumentalV2View,
} from './workspace-documental-v2.types';

@Injectable()
export class WorkspaceDocumentalV2UseCase {
  constructor(
    private readonly compatibilityAdapter: V1V2CompatibilityAdapter,
    private readonly contenedores: ContenedorOperativoService,
    private readonly documentosOperativos: DocumentoOperativoPrincipalService,
    private readonly documentosExistentes: DocumentoExistenteReadonlyRepository,
    private readonly gruposFactura: GrupoFacturaService,
    private readonly grupoFacturaDocumentos: GrupoFacturaDocumentoService,
    private readonly viewMapper: WorkspaceDocumentalV2ViewMapper,
  ) {}

  async construirDesdeExpedienteV1(expedienteId: number): Promise<WorkspaceDocumentalV2View> {
    const id = this.normalizeId(expedienteId, 'expedienteId');
    const compatibilidad = await this.compatibilityAdapter.construirVistaV2DesdeExpedienteV1(id);

    const contenedorPersistido = await this.contenedores.buscarPorClave({
      empresaCodigo: compatibilidad.contenedorOperativo.empresaCodigo,
      tipoContexto: compatibilidad.contenedorOperativo.tipoContexto,
      codigo: compatibilidad.contenedorOperativo.codigo,
    });

    const documentosOperativosPrincipalesCompatibilidad = await Promise.all(
      compatibilidad.documentosOperativosPrincipales.map((documento) =>
        this.mapDocumentoOperativoPrincipal(documento),
      ),
    );

    const documentosOperativosPrincipalesPersistidos =
      await this.mapDocumentosOperativosPrincipalesPersistidosPorContenedor(
        contenedorPersistido?.id ? Number(contenedorPersistido.id) : null,
        documentosOperativosPrincipalesCompatibilidad,
        id,
      );

    const documentosOperativosPrincipales = [
      ...documentosOperativosPrincipalesCompatibilidad,
      ...documentosOperativosPrincipalesPersistidos,
    ];

    const advertencias = this.filtrarAdvertenciasResueltasPorPersistencia(
      compatibilidad.advertencias,
      documentosOperativosPrincipales,
    );

    const gruposFacturaCompatibilidad = await Promise.all(
      compatibilidad.gruposFactura.map((grupo) => this.mapGrupoFactura(grupo)),
    );

    const gruposFacturaPersistidos = await this.mapGruposFacturaPersistidosPorPrincipales(
      documentosOperativosPrincipales,
      gruposFacturaCompatibilidad,
      id,
      contenedorPersistido?.id ? Number(contenedorPersistido.id) : null,
      compatibilidad.contenedorOperativo.empresaCodigo,
      contenedorPersistido?.expedienteV1Id != null
        ? Number(contenedorPersistido.expedienteV1Id)
        : null,
    );

    const gruposFactura = [
      ...gruposFacturaCompatibilidad,
      ...gruposFacturaPersistidos,
    ];

    await this.proyectarRelacionesGuiaNi(gruposFactura, {
      expedienteId: id, empresa: compatibilidad.contenedorOperativo.empresaCodigo,
      clienteDestinoId: Number(compatibilidad.contenedorOperativo.clienteDestinoId),
    });

    const adjuntosNoClasificados = await Promise.all(
      compatibilidad.adjuntosNoClasificados.map((adjunto) => this.mapAdjuntoNoClasificado(adjunto)),
    );

    const documentosGrupoFactura = gruposFactura.flatMap((grupo) => grupo.documentos);

    const workspace: WorkspaceDocumentalV2View = {
      origen: {
        modeloEntrada: 'V1',
        expedienteId: id,
        modo: 'lectura',
        adaptador: 'V1V2CompatibilityAdapter',
        casoUso: 'WorkspaceDocumentalV2UseCase',
      },
      compatibilidad: {
        ...compatibilidad,
        gruposFactura: gruposFactura.map((grupo) => ({
          ...grupo.vista,
          documentos: grupo.documentos.map((documento) => documento.vista),
        })),
        advertencias,
      },
      contenedorOperativo: this.wrap(compatibilidad.contenedorOperativo, contenedorPersistido),
      documentosOperativosPrincipales,
      gruposFactura,
      adjuntosNoClasificados,
      advertencias,
      resumen: {
        documentosOperativosPrincipales: documentosOperativosPrincipales.length,
        documentosOperativosPrincipalesPersistidos: documentosOperativosPrincipales.filter(
          (documento) => documento.estadoPersistencia === 'persistido',
        ).length,
        gruposFactura: gruposFactura.length,
        gruposFacturaPersistidos: gruposFactura.filter(
          (grupo) => grupo.estadoPersistencia === 'persistido',
        ).length,
        documentosGrupoFactura: documentosGrupoFactura.length,
        documentosGrupoFacturaPersistidos: documentosGrupoFactura.filter(
          (documento) => documento.estadoPersistencia === 'persistido',
        ).length,
        adjuntosNoClasificados: adjuntosNoClasificados.length,
        advertencias: advertencias.length,
      },
    };

    return this.viewMapper.enriquecer(workspace);
  }

  private async mapDocumentoOperativoPrincipal(
    documento: DocumentoOperativoPrincipalCompatibilidadView,
  ): Promise<DocumentoOperativoPrincipalWorkspaceV2> {
    const persistido = await this.documentosOperativos.buscarPorDocumentoId(documento.documentoId);
    return this.wrap(documento, persistido);
  }

  private async mapDocumentosOperativosPrincipalesPersistidosPorContenedor(
    contenedorOperativoId: number | null,
    documentosYaMapeados: DocumentoOperativoPrincipalWorkspaceV2[],
    expedienteId: number,
  ): Promise<DocumentoOperativoPrincipalWorkspaceV2[]> {
    if (!contenedorOperativoId) return [];

    const persistidos =
      await this.documentosOperativos.listarActivosPorContenedorOperativoId(contenedorOperativoId);

    const documentosYaIncluidos = new Set(
      documentosYaMapeados
        .map((documento) => {
          const persistidoDocumentoId = documento.persistido?.documentoId;
          const vistaDocumentoId = documento.vista?.documentoId;

          return Number(persistidoDocumentoId ?? vistaDocumentoId);
        })
        .filter((documentoId) => Number.isInteger(documentoId) && documentoId > 0),
    );

    const soloV2 = persistidos.filter(
      (principal) => !documentosYaIncluidos.has(Number(principal.documentoId)),
    );

    return Promise.all(
      soloV2.map((principal) =>
        this.mapDocumentoOperativoPrincipalPersistido(principal, expedienteId),
      ),
    );
  }

  private async mapDocumentoOperativoPrincipalPersistido(
    principal: DocumentoOperativoPrincipalRow,
    expedienteId: number,
  ): Promise<DocumentoOperativoPrincipalWorkspaceV2> {
    const documento = await this.documentosExistentes.buscarPorId(Number(principal.documentoId));

    const vista: DocumentoOperativoPrincipalCompatibilidadView = {
      documentoId: Number(principal.documentoId),
      tipoPrincipal: String(principal.tipoPrincipal ?? '').trim().toUpperCase(),
      esPrincipalActivo: Boolean(principal.esPrincipalActivo),
      estado: documento?.estado ?? principal.estado,
      metadata: this.buildMetadataPrincipalPersistido(principal, documento),
      origen: {
        modelo: 'V1',
        expedienteId,
        modo: 'lectura',
        tipoRelacionV1: null,
        esPrincipalV1: false,
      },
    };

    return this.wrap(vista, principal);
  }

  private buildMetadataPrincipalPersistido(
    principal: DocumentoOperativoPrincipalRow,
    documento: DocumentoExistenteV2 | null,
  ): JsonObject {
    const metadataBase =
      principal.metadata && typeof principal.metadata === 'object'
        ? (principal.metadata as JsonObject)
        : {};

    const compatibilidadBase =
      metadataBase.compatibilidad &&
      typeof metadataBase.compatibilidad === 'object' &&
      !Array.isArray(metadataBase.compatibilidad)
        ? (metadataBase.compatibilidad as JsonObject)
        : {};

    return {
      ...metadataBase,
      compatibilidad: {
        ...compatibilidadBase,
        origen: 'V2',
        documentoOperativoPrincipalId: principal.id,
        documentoV1: documento ? this.buildDocumentoV1Metadata(documento) : null,
      },
    };
  }

  private buildDocumentoV1Metadata(documento: DocumentoExistenteV2): JsonObject {
    return {
      documentoId: documento.id,
      tipoDocumental: documento.tipoDocumental,
      rucEmisor: documento.rucEmisor,
      razonSocialEmisor: documento.razonSocialEmisor,
      serie: documento.serie,
      numero: documento.numero,
      claveDocumental: documento.claveDocumental,
      estado: documento.estado,
      fechaEmision: documento.fechaEmision,
      moneda: documento.moneda,
      montoTotal: documento.montoTotal,
      banco: this.pickBanco(documento.metadata),
      metadata: documento.metadata ?? null,
      nombreArchivo: documento.nombreArchivo,
    };
  }

  private pickBanco(metadata: JsonObject | null | undefined): string | null {
    if (!metadata) return null;

    const direct = metadata.banco;
    if (typeof direct === 'string' && direct.trim() !== '') {
      return direct.trim();
    }

    const ocr = metadata.ocr;
    if (!ocr || typeof ocr !== 'object' || Array.isArray(ocr)) {
      return null;
    }

    const ocrMetadata = (ocr as JsonObject).metadata;
    if (!ocrMetadata || typeof ocrMetadata !== 'object' || Array.isArray(ocrMetadata)) {
      return null;
    }

    const nested = (ocrMetadata as JsonObject).banco;
    if (typeof nested === 'string' && nested.trim() !== '') {
      return nested.trim();
    }

    return null;
  }


  private async mapGruposFacturaPersistidosPorPrincipales(
    documentosOperativosPrincipales: DocumentoOperativoPrincipalWorkspaceV2[],
    gruposYaMapeados: GrupoFacturaWorkspaceV2[],
    expedienteId: number,
    contenedorOperativoId: number | null,
    empresaCodigo: string,
    expedienteV1IdPersistido: number | null,
  ): Promise<GrupoFacturaWorkspaceV2[]> {
    const principalesPersistidos = documentosOperativosPrincipales
      .map((principal) => principal.persistido)
      .filter((principal): principal is DocumentoOperativoPrincipalRow => Boolean(principal));

    if (principalesPersistidos.length === 0) return [];

    const facturasYaIncluidas = new Set(
      gruposYaMapeados
        .map((grupo) => {
          const persistidoFacturaId = grupo.persistido?.facturaDocumentoId;
          const vistaFacturaId = grupo.vista?.facturaDocumentoId;

          return Number(persistidoFacturaId ?? vistaFacturaId);
        })
        .filter((facturaDocumentoId) => Number.isInteger(facturaDocumentoId) && facturaDocumentoId > 0),
    );

    const gruposPorPrincipal = await Promise.all(
      principalesPersistidos.map(async (principal) => {
        const grupos = await this.gruposFactura.listarPorDocumentoOperativoPrincipal(
          Number(principal.id),
        );

        return grupos.map((grupo) => ({ grupo, principal }));
      }),
    );

    const gruposPersistidos = gruposPorPrincipal
      .flat()
      .filter(({ grupo, principal }) => {
        if (grupo.estado === 'anulado') return false;

        if (grupo.origenObligacion === 'FACTURA') {
          return (
            (grupo.facturaDocumentoId != null && !facturasYaIncluidas.has(Number(grupo.facturaDocumentoId))) ||
            (grupo.facturaDocumentoId == null && ['RESERVADA','SIN_FACTURA'].includes(grupo.nmFase ?? '') &&
              ['OC','OS'].includes(principal.tipoPrincipal) && principal.estado === 'activo' && principal.esPrincipalActivo &&
              Number(grupo.documentoOperativoPrincipalId) === Number(principal.id) &&
              Number(principal.contenedorOperativoId) === contenedorOperativoId && expedienteV1IdPersistido === expedienteId)
          );
        }

        if (grupo.origenObligacion === 'ORDEN_PAGO') {
          return (
            grupo.facturaDocumentoId == null &&
            contenedorOperativoId != null &&
            expedienteV1IdPersistido === expedienteId &&
            Number(grupo.documentoOperativoPrincipalId) === Number(principal.id) &&
            Number(principal.contenedorOperativoId) === contenedorOperativoId &&
            Boolean(principal.esPrincipalActivo) &&
            principal.estado !== 'anulado' &&
            String(principal.tipoPrincipal ?? '').trim().toUpperCase() === 'ORDEN_PAGO' &&
            Number.isInteger(Number(principal.documentoId)) &&
            Number(principal.documentoId) > 0
          );
        }

        return false;
      });

    const proyectados = await Promise.all(
      gruposPersistidos.map(async ({ grupo, principal }) => {
        if (grupo.origenObligacion === 'ORDEN_PAGO') {
          return this.mapGrupoOrdenPagoPersistido(
            grupo,
            principal,
            expedienteId,
            contenedorOperativoId,
            empresaCodigo,
            expedienteV1IdPersistido,
          );
        }

        return this.mapGrupoFacturaPersistido(grupo, principal, expedienteId);
      }),
    );

    return proyectados.filter(
      (grupo): grupo is GrupoFacturaWorkspaceV2 => grupo !== null,
    );
  }

  private async mapGrupoFacturaPersistido(
    grupo: GrupoFacturaRow,
    principal: DocumentoOperativoPrincipalRow,
    expedienteId: number,
  ): Promise<GrupoFacturaWorkspaceV2 | null> {
    if (grupo.origenObligacion !== 'FACTURA' || (grupo.facturaDocumentoId == null &&
      !(['RESERVADA','SIN_FACTURA'].includes(grupo.nmFase ?? '') && ['OC','OS'].includes(principal.tipoPrincipal)))) {
      return null;
    }

    const factura = grupo.facturaDocumentoId == null ? null : await this.documentosExistentes.buscarPorId(Number(grupo.facturaDocumentoId));

    const documentos = await this.mapGrupoFacturaDocumentosPersistidos(
      Number(grupo.id),
      [],
      expedienteId,
    );

    const vista: GrupoFacturaCompatibilidadView = {
      facturaDocumentoId: grupo.facturaDocumentoId == null ? null : Number(grupo.facturaDocumentoId),
      documentoOperativoPrincipalDocumentoId: Number(principal.documentoId),
      estado: 'pendiente_revision',
      metadata: { ...this.buildMetadataGrupoFacturaPersistido(grupo, factura), nmFase: grupo.nmFase ?? null },
      documentos: documentos.map((documento) => documento.vista),
      origen: {
        modelo: 'V1',
        expedienteId,
        modo: 'lectura',
        tipoDocumentalV1: 'FACTURA',
        tipoRelacionV1: null,
      },
    };

    return {
      ...this.wrap(vista, grupo),
      documentos,
    };
  }

  private async mapGrupoOrdenPagoPersistido(
    grupo: GrupoFacturaRow,
    principal: DocumentoOperativoPrincipalRow,
    expedienteId: number,
    contenedorOperativoId: number | null,
    empresaCodigo: string,
    expedienteV1IdPersistido: number | null,
  ): Promise<GrupoFacturaWorkspaceV2 | null> {
    if (
      grupo.origenObligacion !== 'ORDEN_PAGO' ||
      grupo.facturaDocumentoId != null ||
      contenedorOperativoId == null ||
      expedienteV1IdPersistido !== expedienteId ||
      Number(grupo.documentoOperativoPrincipalId) !== Number(principal.id) ||
      Number(principal.contenedorOperativoId) !== contenedorOperativoId ||
      !principal.esPrincipalActivo ||
      principal.estado === 'anulado' ||
      String(principal.tipoPrincipal ?? '').trim().toUpperCase() !== 'ORDEN_PAGO'
    ) {
      return null;
    }

    const documentoPrincipalId = Number(principal.documentoId);
    if (!Number.isInteger(documentoPrincipalId) || documentoPrincipalId <= 0) {
      return null;
    }

    const documentoPrincipal = await this.documentosExistentes.buscarPorId(documentoPrincipalId);
    if (!documentoPrincipal) return null;

    if (
      String(documentoPrincipal.clienteAbreviatura ?? '').trim().toUpperCase() !==
      String(empresaCodigo ?? '').trim().toUpperCase()
    ) {
      return null;
    }

    const documentos = await this.mapGrupoFacturaDocumentosPersistidos(
      Number(grupo.id),
      [],
      expedienteId,
    );

    const vista: GrupoFacturaCompatibilidadView = {
      facturaDocumentoId: null,
      documentoOperativoPrincipalDocumentoId: documentoPrincipalId,
      estado: 'pendiente_revision',
      metadata: this.buildMetadataGrupoOrdenPagoPersistido(grupo, principal, documentoPrincipal),
      documentos: documentos.map((documento) => documento.vista),
      origen: {
        modelo: 'V1',
        expedienteId,
        modo: 'lectura',
        tipoDocumentalV1: null,
        tipoRelacionV1: null,
      },
    };

    return {
      ...this.wrap(vista, grupo),
      documentos,
    };
  }

  private buildMetadataGrupoOrdenPagoPersistido(
    grupo: GrupoFacturaRow,
    principal: DocumentoOperativoPrincipalRow,
    documentoPrincipal: DocumentoExistenteV2,
  ): JsonObject {
    const metadataBase =
      grupo.metadata && typeof grupo.metadata === 'object'
        ? (grupo.metadata as JsonObject)
        : {};

    const compatibilidadBase =
      metadataBase.compatibilidad &&
      typeof metadataBase.compatibilidad === 'object' &&
      !Array.isArray(metadataBase.compatibilidad)
        ? (metadataBase.compatibilidad as JsonObject)
        : {};

    return {
      ...metadataBase,
      compatibilidad: {
        ...compatibilidadBase,
        origen: 'V2',
        grupoFacturaId: grupo.id,
        origenObligacion: 'ORDEN_PAGO',
        documentoOperativoPrincipalId: principal.id,
        documentoPrincipal: this.buildDocumentoV1Metadata(documentoPrincipal),
      },
    };
  }

  private buildMetadataGrupoFacturaPersistido(
    grupo: GrupoFacturaRow,
    factura: DocumentoExistenteV2 | null,
  ): JsonObject {
    const metadataBase =
      grupo.metadata && typeof grupo.metadata === 'object'
        ? (grupo.metadata as JsonObject)
        : {};

    const compatibilidadBase =
      metadataBase.compatibilidad &&
      typeof metadataBase.compatibilidad === 'object' &&
      !Array.isArray(metadataBase.compatibilidad)
        ? (metadataBase.compatibilidad as JsonObject)
        : {};

    return {
      ...metadataBase,
      compatibilidad: {
        ...compatibilidadBase,
        origen: 'V2',
        grupoFacturaId: grupo.id,
        documentoFundador: 'FACTURA',
        documentoV1: factura ? this.buildDocumentoV1Metadata(factura) : null,
      },
    };
  }

  private async mapGrupoFactura(
    grupo: GrupoFacturaCompatibilidadView,
  ): Promise<GrupoFacturaWorkspaceV2> {
    if (grupo.facturaDocumentoId == null) {
      throw new BadRequestException(
        'facturaDocumentoId es obligatorio para grupos de compatibilidad FACTURA',
      );
    }

    const persistido = await this.gruposFactura.buscarPorFacturaDocumentoId(grupo.facturaDocumentoId);
    const documentosCompatibilidad = await Promise.all(
      grupo.documentos.map((documento) => this.mapGrupoFacturaDocumento(documento)),
    );
    const documentos = await this.mapGrupoFacturaDocumentosPersistidos(
      persistido?.id ? Number(persistido.id) : null,
      persistido
        ? documentosCompatibilidad.filter(
            (documento) => documento.estadoPersistencia === 'persistido',
          )
        : documentosCompatibilidad,
      grupo.origen.expedienteId,
    );

    let documentoOperativoPrincipalDocumentoId =
      grupo.documentoOperativoPrincipalDocumentoId;

    if (persistido?.documentoOperativoPrincipalId) {
      const principalPersistido = await this.documentosOperativos.buscarPorId(
        Number(persistido.documentoOperativoPrincipalId),
      );

      documentoOperativoPrincipalDocumentoId = Number(principalPersistido.documentoId);
    }

    return {
      ...this.wrap(
        {
          ...grupo,
          documentoOperativoPrincipalDocumentoId,
          documentos: documentos.map((documento) => documento.vista),
        },
        persistido,
      ),
      documentos,
    };
  }

  private async mapGrupoFacturaDocumento(
    documento: GrupoFacturaDocumentoCompatibilidadView,
  ): Promise<GrupoFacturaDocumentoWorkspaceV2> {
    const persistido = await this.grupoFacturaDocumentos.buscarActivoPorDocumentoId(
      documento.documentoId,
    );
    return this.wrap(documento, persistido);
  }


  private async proyectarRelacionesGuiaNi(
    grupos: GrupoFacturaWorkspaceV2[],
    contexto: { expedienteId: number; empresa: string; clienteDestinoId: number },
  ): Promise<void> {
    const grupoIds = grupos.map(g => Number(g.persistido?.id)).filter(id => Number.isSafeInteger(id) && id > 0);
    // Errors propagate: an incomplete query must never look like an accredited absence.
    const relaciones = await this.grupoFacturaDocumentos.listarRelacionesGuiaNi({ ...contexto, grupoIds });
    for (const grupo of grupos) {
      const propias = relaciones.filter(r => Number(r.grupoFacturaId) === Number(grupo.persistido?.id));
      grupo.relacionesGuiaNi = propias;
      grupo.consultaGuiaNi = 'COMPLETA';
      const vistos = new Set(grupo.documentos.map(d => Number(d.vista.documentoId)));
      for (const relacion of propias) {
        const ni = relacion.documento;
        if (relacion.estado !== 'EXPLICITA' || !ni || vistos.has(Number(ni.documentoId))) continue;
        vistos.add(Number(ni.documentoId));
        grupo.documentos.push(this.wrap<GrupoFacturaDocumentoCompatibilidadView, GrupoFacturaDocumentoRow>({
          documentoId: Number(ni.documentoId), tipoRelacion: 'adjunto_nota_ingreso', estado: 'activo',
          metadata: { procedencia: 'DERIVADA_GUIA_NI', guiaDocumentoId: Number(relacion.guiaDocumentoId),
            relacionGuiaNiId: Number(relacion.relacionGuiaNiId),
            compatibilidad: { origen: 'V2', grupoFacturaDocumentoId: null,
              grupoFacturaId: Number(grupo.persistido!.id), tipoRelacion: 'adjunto_nota_ingreso', documentoV1: ni } },
          origen: { modelo: 'V1', expedienteId: contexto.expedienteId, modo: 'lectura',
            tipoDocumentalV1: 'NOTA_INGRESO', tipoRelacionV1: 'guia_ni_oc_os' },
        }, null));
      }
    }
  }

  private async mapGrupoFacturaDocumentosPersistidos(
    grupoFacturaId: number | null,
    documentosCompatibilidad: GrupoFacturaDocumentoWorkspaceV2[],
    expedienteId: number,
  ): Promise<GrupoFacturaDocumentoWorkspaceV2[]> {
    if (!grupoFacturaId) return documentosCompatibilidad.filter(d => d.vista.estado !== 'anulado');

    const persistidos = await this.grupoFacturaDocumentos.listarPorGrupoFactura(grupoFacturaId);

    // La pertenencia persistida del grupo solicitado prevalece
    // sobre cualquier representación de compatibilidad.
    const documentosPersistidosIds = new Set(
      persistidos.map((documento) => Number(documento.documentoId)),
    );

    const documentosCompatibilidadSinPertenencia =
      documentosCompatibilidad.filter(
        (documento) =>
          documento.persistido == null &&
          documento.vista.estado !== 'anulado' &&
          !documentosPersistidosIds.has(Number(documento.vista.documentoId)),
      );

    const documentosPersistidos = await Promise.all(
      // Keep all IDs above as tombstones against legacy fallback, but expose
      // only active memberships. The repository retains history for C06/audit.
      persistidos.filter(documento => documento.estado === 'activo').map((documento) =>
        this.mapGrupoFacturaDocumentoPersistido(documento, expedienteId),
      ),
    );

    return [
      ...documentosCompatibilidadSinPertenencia,
      ...documentosPersistidos,
    ];
  }

  private async mapGrupoFacturaDocumentoPersistido(
    documentoGrupo: GrupoFacturaDocumentoRow,
    expedienteId: number,
  ): Promise<GrupoFacturaDocumentoWorkspaceV2> {
    const documento = await this.documentosExistentes.buscarPorId(Number(documentoGrupo.documentoId));

    const vista: GrupoFacturaDocumentoCompatibilidadView = {
      documentoId: Number(documentoGrupo.documentoId),
      tipoRelacion: String(documentoGrupo.tipoRelacion ?? '').trim().toLowerCase(),
      estado: documentoGrupo.estado ?? 'activo',
      metadata: this.buildMetadataGrupoFacturaDocumentoPersistido(documentoGrupo, documento),
      origen: {
        modelo: 'V1',
        expedienteId,
        modo: 'lectura',
        tipoDocumentalV1: documento?.tipoDocumental ?? null,
        tipoRelacionV1: documentoGrupo.tipoRelacion,
      },
    };

    return this.wrap(vista, documentoGrupo);
  }

  private buildMetadataGrupoFacturaDocumentoPersistido(
    documentoGrupo: GrupoFacturaDocumentoRow,
    documento: DocumentoExistenteV2 | null,
  ): JsonObject {
    const metadataBase =
      documentoGrupo.metadata && typeof documentoGrupo.metadata === 'object'
        ? (documentoGrupo.metadata as JsonObject)
        : {};

    const compatibilidadBase =
      metadataBase.compatibilidad &&
      typeof metadataBase.compatibilidad === 'object' &&
      !Array.isArray(metadataBase.compatibilidad)
        ? (metadataBase.compatibilidad as JsonObject)
        : {};

    return {
      ...metadataBase,
      compatibilidad: {
        ...compatibilidadBase,
        origen: 'V2',
        grupoFacturaDocumentoId: documentoGrupo.id,
        grupoFacturaId: documentoGrupo.grupoFacturaId,
        tipoRelacion: documentoGrupo.tipoRelacion,
        documentoV1: documento ? this.buildDocumentoV1Metadata(documento) : null,
      },
    };
  }

  private async mapAdjuntoNoClasificado(
    adjunto: AdjuntosNoClasificadosCompatibilidadView,
  ): Promise<AdjuntosNoClasificadosWorkspaceV2> {
    const persistido = await this.grupoFacturaDocumentos.buscarActivoPorDocumentoId(
      adjunto.documentoId,
    );
    return this.wrap(adjunto, persistido);
  }

  private wrap<TVista, TPersistida>(
    vista: TVista,
    persistido: TPersistida | null,
  ): EntidadWorkspaceV2<TVista, TPersistida> {
    return {
      estadoPersistencia: persistido ? 'persistido' : 'no_persistido',
      vista,
      persistido,
    };
  }

  private filtrarAdvertenciasResueltasPorPersistencia(
    advertencias: string[],
    documentosOperativosPrincipales: DocumentoOperativoPrincipalWorkspaceV2[],
  ): string[] {
    const existePrincipal = documentosOperativosPrincipales.some(
      (documento) =>
        documento.estadoPersistencia === 'persistido' ||
        Boolean(documento.persistido) ||
        Boolean(documento.vista?.documentoId),
    );

    if (!existePrincipal) {
      return advertencias;
    }

    return advertencias.filter((advertencia) => {
      const texto = String(advertencia ?? '').toUpperCase();

      return !(
        texto.includes('SIN_DOCUMENTO_PRINCIPAL') ||
        texto.includes('FALTA_ASOCIAR_DOCUMENTO_OPERATIVO_PRINCIPAL') ||
        texto.includes('FALTA ASOCIAR UN DOCUMENTO OPERATIVO PRINCIPAL') ||
        texto.includes('EXPEDIENTE_V1_SIN_DOCUMENTO_PRINCIPAL')
      );
    });
  }

  private normalizeId(value: unknown, field: string): number {
    const normalized = Number(value);

    if (!Number.isInteger(normalized) || normalized <= 0) {
      throw new BadRequestException(`${field} debe ser un entero positivo`);
    }

    return normalized;
  }
}
