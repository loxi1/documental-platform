import { OcrSourceService } from './ocr-source/ocr-source.service';
import { assertOcrEligible } from './ocr-source/ocr-source.policy';
import { withAuthorizedCausalFixture } from '../common/performance/documental-performance';
import { performanceEvent, performanceSpan } from '../common/performance/documental-performance';
import { exigirAdmisionDocumentoFinanciero } from '../documental-v2/finanzas/admision-economica';
import { observarConflictoNm } from '../documental-v2/nm-observabilidad';
import { ejecutarConfirmacion } from './archivado/archivado-postcommit';
import { ArchivadoDocumentalService } from './archivado/archivado-documental.service';
import type { SqlExecutor } from '../documental-v2/sql-executor';
import { AlmacenContexto, AlmacenRecuperacionRepository } from './almacen-recuperacion.repository';

import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, UnauthorizedException, ForbiddenException, Optional, Logger, HttpException, ServiceUnavailableException } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import { NatsSubjects } from '@documental/shared';
import { sql } from '@documental/database';
import { NATS_CLIENT } from '../nats/nats-client.provider';
import { DocumentoEventosService } from '../documento-eventos/documento-eventos.service';
import { ConfirmacionDocumentalService } from '../documental-v2/confirmacion-documental.service';
import {
  OrquestarConfirmacionDocumentalV2UseCase,
  type ConfirmacionDocumentalIntegradaInput,
} from '../documental-v2/use-cases/orquestar-confirmacion-documental-v2.usecase';
import { GrupoFacturaRepository } from '../documental-v2/grupo-factura.repository';

import {
  DocumentosFilters,
  DocumentosRepository,
  type CorreccionComercialScope,
} from './documentos.repository';
import { limpiarCamposLegacyOcr as normalizarCamposLegacyOcr } from './ocr-metadata-normalizer';

type ProcesarArchivoOcrContexto = {
  tipoEsperado?: string;
  areaOrigen?: string;
  expedienteId?: number;
  documentoBaseId?: number;
  tipoRelacionSugerida?: string;
  canalIngreso?: string;
  reprocesar?: boolean;
};

@Injectable()
export class DocumentosService {
  private readonly nmRecoveryLogger=new Logger('NmAlmacenRecovery');
  private readonly ocrEnCurso = new Map<string, Promise<any>>();
  constructor(
    private readonly repo: DocumentosRepository,
    private readonly orquestarConfirmacionV2: OrquestarConfirmacionDocumentalV2UseCase,
    private readonly documentoEventos: DocumentoEventosService,
    @Inject(NATS_CLIENT)
    private readonly nats: ClientProxy,
    private readonly confirmacionDocumental: ConfirmacionDocumentalService,
    private readonly grupoFacturaRepository: GrupoFacturaRepository,
    @Optional() private readonly archivado?: ArchivadoDocumentalService,
    @Optional() private readonly ocrSource?: OcrSourceService,
  ) {}

  findAll(filters: DocumentosFilters) {
    return this.repo.findAll(filters);
  }

  async findById(id: number) {
    const doc = await this.repo.findById(id);

    if (!doc) {
      throw new NotFoundException(`Documento ${id} no encontrado`);
    }

    return doc;
  }


  async findArchivosByDocumentoId(documentoId: number) {
    const doc = await this.repo.findById(documentoId);

    if (!doc) {
      throw new NotFoundException(`Documento ${documentoId} no encontrado`);
    }

    const archivos = await this.repo.findArchivosByDocumentoId(documentoId);

    return {
      documentoId,
      documento: {
        id: Number(doc.id),
        clienteAbreviatura: doc.cliente_abreviatura ?? null,
        tipoDocumental: doc.tipo_documental ?? null,
        serie: doc.serie ?? null,
        numero: doc.numero ?? null,
        claveDocumental: doc.clave_documental ?? null,
        estado: doc.estado ?? null,
        fechaEmision: doc.fecha_emision ?? null,
        rucEmisor: doc.ruc_emisor ?? null,
        razonSocialEmisor: doc.razon_social_emisor ?? null,
      },
      total: archivos.length,
      archivos,
      data: archivos,
    };
  }

  async getArchivoScope(archivoId: number) {
    const archivo = await this.repo.findArchivoById(archivoId);

    if (!archivo) {
      throw new NotFoundException(`Archivo ${archivoId} no encontrado`);
    }

    return {
      archivoId: Number(archivo.id),
      documentoId: archivo.documento_id ? Number(archivo.documento_id) : null,
      clienteAbreviatura: archivo.cliente_abreviatura ?? null,
      nombreArchivo: archivo.nombre_archivo ?? null,
      storageProvider: archivo.storage_provider ?? null,
    };
  }


  getTipos() {
    return this.repo.getTipos();
  }

    getClientesDestino() {
    return this.repo.getClientesDestino();
  }

  getProveedores(search?: string, limit?: number, offset?: number) {
    return this.repo.getProveedores(search, limit, offset);
  }

  findProveedoresMantenimiento(filters: {
    q?: string;
    limit?: number;
    offset?: number;
    page?: number;
    pageSize?: number;
  }) {
    return this.repo.findProveedoresMantenimiento({
      q: filters.q?.trim() || undefined,
      limit: filters.limit,
      offset: filters.offset,
      page: filters.page,
      pageSize: filters.pageSize,
    });
  }

  async findProveedorMantenimientoById(id: number) {
    const proveedor = await this.repo.findProveedorMantenimientoById(id);

    if (!proveedor) {
      throw new NotFoundException(`Proveedor ${id} no encontrado`);
    }

    return proveedor;
  }

  async createProveedorMantenimiento(data: {
    ruc?: string;
    razonSocial?: string;
    direccion?: string | null;
    tipoPersona?: string;
  }) {
    const ruc = this.normalizeProveedorRuc(data.ruc);
    const razonSocial = this.normalizeProveedorRazonSocial(data.razonSocial);
    const tipoPersona = this.normalizeProveedorTipoPersona(data.tipoPersona, ruc);
    const direccion = this.normalizeProveedorDireccion(data.direccion);

    const duplicate = await this.repo.existsProveedorRuc(ruc);

    if (duplicate) {
      throw new ConflictException(`Ya existe un proveedor con RUC ${ruc}`);
    }

    return this.repo.createProveedorMantenimiento({
      ruc,
      razonSocial,
      direccion,
      tipoPersona,
    });
  }

  async updateProveedorMantenimiento(
    id: number,
    data: {
      ruc?: string;
      razonSocial?: string;
      direccion?: string | null;
      tipoPersona?: string;
    },
  ) {
    const current = await this.findProveedorMantenimientoById(id);

    const ruc =
      data.ruc !== undefined
        ? this.normalizeProveedorRuc(data.ruc)
        : String(current.ruc);

    const razonSocial =
      data.razonSocial !== undefined
        ? this.normalizeProveedorRazonSocial(data.razonSocial)
        : String(current.razonSocial);

    const tipoPersona =
      data.tipoPersona !== undefined
        ? this.normalizeProveedorTipoPersona(data.tipoPersona, ruc)
        : String(current.tipoPersona);

    const direccion =
      data.direccion !== undefined
        ? this.normalizeProveedorDireccion(data.direccion)
        : current.direccion ?? null;

    const duplicate = await this.repo.existsProveedorRuc(ruc, id);

    if (duplicate) {
      throw new ConflictException(`Ya existe un proveedor con RUC ${ruc}`);
    }

    const proveedor = await this.repo.updateProveedorMantenimiento(id, {
      ruc,
      razonSocial,
      direccion,
      tipoPersona,
    });

    if (!proveedor) {
      throw new NotFoundException(`Proveedor ${id} no encontrado`);
    }

    return proveedor;
  }

  private normalizeProveedorRuc(value?: string) {
    const ruc = String(value ?? '').trim();

    if (!/^\d{11}$/.test(ruc)) {
      throw new BadRequestException('El RUC debe contener exactamente 11 dígitos');
    }

    return ruc;
  }

  private normalizeProveedorRazonSocial(value?: string) {
    const razonSocial = String(value ?? '').trim();

    if (!razonSocial) {
      throw new BadRequestException('La razón social es obligatoria');
    }

    return razonSocial;
  }

  private normalizeProveedorDireccion(value?: string | null) {
    const direccion = String(value ?? '').trim();
    return direccion || null;
  }

  private normalizeProveedorTipoPersona(value: string | undefined, ruc: string) {
    const tipoPersona = String(
      value ?? (ruc.startsWith('10') ? 'NATURAL' : 'JURIDICA'),
    )
      .trim()
      .toUpperCase();

    if (tipoPersona !== 'NATURAL' && tipoPersona !== 'JURIDICA') {
      throw new BadRequestException(
        'El tipo de persona debe ser NATURAL o JURIDICA',
      );
    }

    return tipoPersona;
  }

  private resultadoOcrPersistido(ocr: Record<string, any>) {
    const persistida = ocr.metadata && typeof ocr.metadata === 'object' && !Array.isArray(ocr.metadata)
      ? ocr.metadata : {};
    return {
      ...persistida,
      ...ocr,
      ok: true,
      documentoId: ocr.documento_id,
      archivoId: ocr.archivo_id,
      ocrResultadoId: ocr.id,
      tipoDocumental: ocr.tipo_propuesto,
      claveDocumental: ocr.clave_documental,
      estado: ocr.estado,
      ocrResultadoYaExistia: true,
      ocrResultadoMotivo: 'MISMO_DOCUMENTO_ARCHIVO',
      requiereValidacionUsuario: ocr.estado === 'pendiente_validacion' || ocr.estado === 'editado',
    };
  }

  async procesarOcrArchivo(archivoId: number, contexto: ProcesarArchivoOcrContexto = {}, authorization?: string) {
    // Explicit historical reprocessing keeps its semantics. Normal uploads/recovery
    // share extraction in this process; the repository serializes cross-process saves.
    if (contexto.reprocesar === true) return this.procesarOcrArchivoInterno(archivoId, contexto, authorization);
    const key = JSON.stringify([archivoId, authorization ?? null, contexto.tipoEsperado ?? null,
      contexto.areaOrigen ?? null, contexto.expedienteId ?? null,
      contexto.documentoBaseId ?? null, contexto.tipoRelacionSugerida ?? null,
      contexto.canalIngreso ?? null]);
    const current = this.ocrEnCurso.get(key);
    if (current) return current;
    const pending = this.procesarOcrArchivoInterno(archivoId, contexto, authorization);
    this.ocrEnCurso.set(key, pending);
    try { return await pending; }
    finally { if (this.ocrEnCurso.get(key) === pending) this.ocrEnCurso.delete(key); }
  }

  private async procesarOcrArchivoInterno(
    archivoId: number,
    contexto: ProcesarArchivoOcrContexto,
    authorization?: string,
  ) {
    const archivo = await this.repo.findArchivoById(archivoId);

    if (!archivo) {
      throw new NotFoundException(`Archivo ${archivoId} no encontrado`);
    }

    assertOcrEligible(archivo, { tipo_documental: archivo.documento_tipo_documental });
    const clienteAbreviatura = String(
      archivo.cliente_abreviatura ?? '',
    ).trim().toUpperCase();

    if (!clienteAbreviatura) {
      throw new BadRequestException(
        `El archivo ${archivoId} no tiene cliente_abreviatura. No se puede procesar OCR sin empresa destino.`,
      );
    }

    if (contexto.reprocesar !== true && archivo.documento_id != null) {
      const existentes = await this.repo.findOcrReutilizablesByDocumentoArchivo(
        archivo.documento_id,
        archivo.id,
      );
      if (existentes.length > 1) {
        throw new ConflictException({
          code: 'OCR_REUTILIZACION_AMBIGUA',
          message: 'Existen múltiples resultados OCR reutilizables para el documento y archivo.',
          details: { documentoId: archivo.documento_id, archivoId: archivo.id,
            ocrResultadoIds: existentes.map((ocr) => ocr.id) },
        });
      }
      if (existentes.length === 1) {
        return this.resultadoOcrPersistido(existentes[0]);
      }
    }

    const payload = {
      documentoId: archivo.documento_id,
      archivoId: archivo.id,
      clienteAbreviatura,
      storageProvider: archivo.storage_provider ?? 'local',
      storageKey: archivo.storage_key ?? archivo.ruta_archivo,
      tipoSolicitud: 'clasificar_extraer',

      tipoEsperado: contexto.tipoEsperado ?? null,
      areaOrigen: contexto.areaOrigen ?? null,
      expedienteId: contexto.expedienteId ?? null,
      documentoBaseId: contexto.documentoBaseId ?? null,
      tipoRelacionSugerida: contexto.tipoRelacionSugerida ?? null,
      canalIngreso: contexto.canalIngreso ?? null,
    };

    const ref = this.ocrSource?.enabled()
      ? await this.ocrSource.issue({kind:'FILE',id:archivoId},authorization) : undefined;
    let reply: any;
    try {
      const request = ref ? {...payload,protocolVersion:2,sourceRef:ref,ocrFallbackTimeoutSeconds:this.ocrSource!.fallbackTimeoutSeconds,
        storageKey:undefined,storageProvider:undefined} : payload;
      if(ref)this.ocrSource!.assertEnvelope(request);
      const response = this.nats.send(process.env.OCR_REQUEST_SUBJECT?.trim() || NatsSubjects.OcrProcesarArchivo,request);
      reply = await firstValueFrom(ref ? response.pipe(timeout(this.ocrSource!.requestTimeoutMs)) : response);
      if(ref && reply?.ok)await this.ocrSource!.accept(ref,reply);
    } finally { if(ref)await this.ocrSource!.release(ref); }
    const result = this.limpiarCamposLegacyOcr(reply);

    if (result?.ok) {
      const saved = await this.repo.saveOcrResultado({
        archivoId: archivo.id,
        documentoId: archivo.documento_id ?? null,
        tipoPropuesto: result.tipoDocumental ?? null,
        estado: 'pendiente_validacion',
        confidence: result.confidence ?? null,
        claveDocumental: result.claveDocumental ?? null,
        metadata: result,
        forceReprocess: contexto.reprocesar === true,
      }).catch((error) => {
        const conflictosPersistencia = [
          'OCR_ARCHIVO_DOCUMENTO_INVALIDO', 'OCR_ARCHIVO_NO_ELEGIBLE',
          'OCR_DOCUMENTO_NO_ELEGIBLE', 'OCR_REUTILIZACION_AMBIGUA',
          'OCR_CONFIRMACION_INCONSISTENTE', 'OCR_DOCUMENTO_YA_CONFIRMADO',
        ];
        if (contexto.reprocesar !== true && conflictosPersistencia.includes(error?.code)) {
          throw new ConflictException({ code: error.code, message: error.message, details: error.details });
        }
        throw error;
      });

      if (saved?.yaExistia && saved.row) {
        return this.resultadoOcrPersistido(saved.row);
      }

      if (saved?.row?.id) {
        await this.documentoEventos.registrarEvento({
          documentoId: saved.row.documento_id ? Number(saved.row.documento_id) : archivo.documento_id ? Number(archivo.documento_id) : null,
          archivoId: Number(archivo.id),
          tipoEvento: 'ocr.procesado',
          entidadTipo: 'ocr_resultado',
          entidadId: Number(saved.row.id),
          expedienteId: saved.row.expediente_id ? Number(saved.row.expediente_id) : saved.expediente?.id ? Number(saved.expediente.id) : contexto.expedienteId ?? null,
          descripcion: 'OCR procesado y registrado como pendiente de validación.',
          metadata: {
            tipoPropuesto: saved.row.tipo_propuesto ?? result.tipoDocumental ?? null,
            estado: saved.row.estado ?? 'pendiente_validacion',
            confidence: saved.row.confidence ?? result.confidence ?? null,
            claveDocumental: saved.row.clave_documental ?? result.claveDocumental ?? null,
            yaExistia: saved.yaExistia ?? false,
            motivo: saved.motivo ?? null,
          },
          origen: 'ocr',
        });
      }

      return {
        ...result,
        expedienteId: saved?.row?.expediente_id ?? saved?.expediente?.id ?? null,
        expedienteVinculado: saved?.expediente ?? null,
        ocrResultadoId: saved?.row?.id,
        ocrResultadoYaExistia: saved?.yaExistia ?? false,
        ocrResultadoMotivo: saved?.motivo ?? null,
        estado: 'pendiente_validacion',
        requiereValidacionUsuario: true,
      };
    }

    return result;
  }

  async findOcrResultados(filters: {
    documentoId?: number;
    archivoId?: number;
    estado?: string;
    cliente?: string;
    limit?: number;
    offset?: number;
    soloNoVinculados?: boolean;
    grupoFacturaId?: number;
  }) {
    const rows = await this.repo.findOcrResultados(filters);

    return rows.map((row: any) => {
      const { grupo_factura_id: grupoFacturaIdRaw, ...rest } = row;
      return {
        ...rest,
        grupoFacturaId:
          grupoFacturaIdRaw === null || grupoFacturaIdRaw === undefined
            ? null
            : Number(grupoFacturaIdRaw),
      };
    });
  }

  async findOcrResultadoById(id: number) {
    const result = await this.repo.findOcrResultadoById(id);

    if (!result) {
      throw new NotFoundException(`Resultado OCR ${id} no encontrado`);
    }

    const { grupo_factura_id: grupoFacturaIdRaw, ...rest } = result as Record<string, any>;
    return {
      ...rest,
      grupoFacturaId:
        grupoFacturaIdRaw === null || grupoFacturaIdRaw === undefined
          ? null
          : Number(grupoFacturaIdRaw),
    };
  }

  async confirmarOcrResultado(id: number, usuarioId?: number) {
    const result = await this.repo.findOcrResultadoById(id);

    if (!result) {
      throw new NotFoundException(`Resultado OCR ${id} no encontrado`);
    }

    const metadata = result.metadata;
    const extracted = metadata?.metadata ?? {};

    const guardar = async (tx?: SqlExecutor) => {
      if(result.estado!=='confirmado'&&result.documento_id)await exigirAdmisionDocumentoFinanciero(tx??sql,Number(result.documento_id),String(result.tipo_propuesto));
      const update={documentoId:result.documento_id,tipoDocumental:result.tipo_propuesto,estado:'confirmado',metadata};
      if(tx) await this.repo.updateDocumentoOcrResult(update,tx);
      else await this.repo.updateDocumentoOcrResult(update);
      const confirmed=tx?await this.repo.confirmarOcrResultado(id,usuarioId,tx):await this.repo.confirmarOcrResultado(id,usuarioId);
      if(tx && result.documento_id) await this.archivado?.registrarDocumentoConfirmado(tx,Number(result.documento_id),usuarioId??null,'CONFIRMACION_SIMPLE',result.archivo_id?Number(result.archivo_id):undefined);
      return confirmed;
    };
    const confirmado = await ejecutarConfirmacion(this.archivado,()=>sql.begin(async tx=>{
      const rows=await tx`SELECT id FROM documentos.ocr_resultados WHERE id=${id}
        AND documento_id IS NOT DISTINCT FROM ${result.documento_id}::integer
        AND archivo_id IS NOT DISTINCT FROM ${result.archivo_id}::integer FOR UPDATE`;
      if(rows.length!==1)throw new ConflictException('ARCHIVADO_CONFIRMACION_CAMBIO_CONCURRENTE');
      return guardar(tx);
    }));

    await this.documentoEventos.registrarEvento({
      documentoId: result.documento_id ? Number(result.documento_id) : null,
      archivoId: result.archivo_id ? Number(result.archivo_id) : null,
      tipoEvento: 'ocr.confirmado',
      entidadTipo: 'ocr_resultado',
      entidadId: id,
      expedienteId: result.expediente_id ? Number(result.expediente_id) : null,
      descripcion: 'Resultado OCR confirmado.',
      metadata: {
        tipoPropuesto: result.tipo_propuesto ?? null,
        claveDocumental: result.clave_documental ?? null,
        usuarioId: usuarioId ?? null,
      },
      usuarioId: usuarioId ?? null,
      origen: 'api',
    });

    return {
      id: confirmado.id,
      estado: confirmado.estado,
      documentoId: result.documento_id,
      tipoDocumental: result.tipo_propuesto,
      claveDocumental: result.clave_documental,
      metadata: extracted,
    };
  }

  async confirmarOcrResultadoConExpediente(
    id: number,
    input: {
      expedienteId: number;
      documentoBaseId?: number;
      grupoFacturaId?: number | null;
      tipoRelacion?: string;
      esPrincipal?: boolean;
      orden?: number;
      metadata?: Record<string, any>;
      observacion?: string;
      decisionCorrespondencia?: {
        accion: 'ACEPTAR' | 'OBSERVAR' | 'AUTORIZAR_EXCEPCION';
        motivo?: string | null;
      };
    },
    audit?: {
      usuarioId?: number | null;
      requestId?: string | null;
      correlationId?: string | null;
      tienePermisoAutorizarExcepcion?: boolean;
    },
  ) {
    return this.confirmacionDocumental.confirmarOcrResultadoConExpediente(
      id,
      input,
      audit,
    );
  }


  async confirmarFacturaManualConExpediente(
    params: {
      documentoId: number;
      archivoId: number;
    },
    input: {
      expedienteId: number;
      documentoBaseId?: number;
      grupoFacturaId?: number | null;
      tipoRelacion?: string;
      esPrincipal?: boolean;
      orden?: number;
      metadata?: Record<string, any>;
      observacion?: string;
    },
    audit?: {
      usuarioId?: number | null;
      requestId?: string | null;
      correlationId?: string | null;
      tienePermisoAutorizarExcepcion?: boolean;
      workspaceId?: number | null;
      empresaCodigo?: string | null;
      clienteDestinoId?: number | null;
    },
  ) {
    if (!input?.expedienteId) {
      throw new BadRequestException(
        'El expediente es obligatorio para confirmar la factura manual',
      );
    }

    const metadataManual = input.metadata ?? {};
    const camposAutoridadProhibidos = [
      'claveDocumental',
      'clienteAbreviatura',
      'codigoExpediente',
      'rucComprador',
      'documentoBaseId',
      'contextoValidacion',
    ];
    const recibidos = camposAutoridadProhibidos.filter(
      (campo) => Object.prototype.hasOwnProperty.call(metadataManual, campo),
    );

    if (recibidos.length > 0) {
      throw new BadRequestException({
        code: 'METADATA_MANUAL_AUTORIDAD_PROHIBIDA',
        message:
          'La metadata manual contiene campos que deben ser derivados por el backend.',
        details: { campos: recibidos },
      });
    }

    let inputConfiable: ConfirmacionDocumentalIntegradaInput = input;

    if (input.grupoFacturaId != null) {
      const usuarioId = Number(audit?.usuarioId ?? NaN);
      const workspaceId = Number(audit?.workspaceId ?? NaN);
      const empresaCodigo = String(audit?.empresaCodigo ?? '')
        .trim()
        .toUpperCase();
      const clienteDestinoId = Number(audit?.clienteDestinoId ?? NaN);

      if (
        !Number.isInteger(usuarioId) ||
        usuarioId <= 0 ||
        !Number.isInteger(workspaceId) ||
        workspaceId <= 0 ||
        !empresaCodigo ||
        !Number.isInteger(clienteDestinoId) ||
        clienteDestinoId <= 0
      ) {
        throw new BadRequestException({
          code: 'CONTEXTO_AUTENTICADO_INCOMPLETO',
          message:
            'No se pudo acreditar el contexto autenticado para resolver la obligación.',
        });
      }

      const obligacion =
        await this.grupoFacturaRepository.buscarObligacionScoped(
          input.grupoFacturaId,
          {
            id: usuarioId,
            workspaceId,
            empresaCodigo,
            clienteDestinoId,
          },
          sql,
        );

      if (!obligacion) {
        throw new BadRequestException({
          code: 'GRUPO_FACTURA_NO_AUTORIZADO',
          message:
            'El grupo indicado no existe o no pertenece al contexto autorizado.',
        });
      }

      if (obligacion.origenObligacion === 'ORDEN_PAGO') {
        if (
          obligacion.tipoPrincipal !== 'ORDEN_PAGO' ||
          obligacion.expedienteId !== input.expedienteId
        ) {
          throw new BadRequestException({
            code: 'CONTEXTO_OP_INCONSISTENTE',
            message:
              'La obligación de Orden de Pago no corresponde al expediente autorizado.',
          });
        }

        if (
          input.documentoBaseId != null &&
          input.documentoBaseId !== obligacion.documentoPrincipalId
        ) {
          throw new BadRequestException({
            code: 'DOCUMENTO_BASE_OP_INCONSISTENTE',
            message:
              'El documento base indicado no corresponde a la obligación autorizada.',
          });
        }

        inputConfiable = {
          ...input,
          grupoFacturaId: input.grupoFacturaId,
          documentoBaseId: obligacion.documentoPrincipalId,
          origenObligacion: 'ORDEN_PAGO',
        };
      }
    }

    let confirmado;
    try {
      confirmado = await this.orquestarConfirmacionV2.executeManualFactura(
        params,
        inputConfiable,
        audit,
      );
    } catch (error: any) {
      if (error?.code === 'OCR_VALIDACION_INVALIDA') {
        throw new BadRequestException({
          code: error.code,
          message: error.message,
          details: error.details ?? null,
        });
      }
      throw error;
    }

    if (!confirmado) {
      throw new NotFoundException(
        `No se pudo confirmar manualmente el documento ${params.documentoId}`,
      );
    }

    const documentoId = Number(confirmado.documento?.id ?? params.documentoId);
    const archivoId = Number(
      confirmado.ocrResultado?.archivo_id ?? params.archivoId,
    );
    const expedienteId = Number(confirmado.expediente?.id ?? input.expedienteId);
    const ocrResultadoId = Number(confirmado.ocrResultado?.id ?? NaN);
    const usuarioId = audit?.usuarioId ?? null;
    const requestId = audit?.requestId ?? null;
    const correlationId = audit?.correlationId ?? requestId;

    await this.documentoEventos.registrarEvento({
      documentoId: Number.isFinite(documentoId) ? documentoId : null,
      archivoId: Number.isFinite(archivoId) ? archivoId : null,
      expedienteId: Number.isFinite(expedienteId) ? expedienteId : null,
      tipoEvento: 'ocr.confirmado',
      entidadTipo: 'ocr_resultado',
      entidadId: Number.isFinite(ocrResultadoId) ? ocrResultadoId : null,
      descripcion:
        'Factura confirmada manualmente sobre archivo persistido sin reprocesar OCR.',
      metadata: {
        tipoPropuesto: confirmado.tipoDocumental ?? 'FACTURA',
        claveDocumental: confirmado.claveDocumental ?? null,
        tipoRelacion: confirmado.tipoRelacion ?? null,
        esPrincipal: confirmado.vinculo?.es_principal ?? false,
        origenValidacion: 'manual_sin_ocr',
      },
      usuarioId,
      origen: 'api',
      requestId,
      correlationId,
    });

    await this.documentoEventos.registrarEvento({
      documentoId: Number.isFinite(documentoId) ? documentoId : null,
      archivoId: Number.isFinite(archivoId) ? archivoId : null,
      expedienteId: Number.isFinite(expedienteId) ? expedienteId : null,
      tipoEvento: 'expediente.vinculado',
      entidadTipo: 'expediente',
      entidadId: Number.isFinite(expedienteId) ? expedienteId : null,
      descripcion: 'Factura manual vinculada a expediente.',
      metadata: {
        ocrResultadoId: Number.isFinite(ocrResultadoId)
          ? ocrResultadoId
          : null,
        tipoRelacion: confirmado.tipoRelacion ?? null,
        esPrincipal: confirmado.vinculo?.es_principal ?? false,
        orden: confirmado.vinculo?.orden ?? null,
        origenValidacion: 'manual_sin_ocr',
      },
      usuarioId,
      origen: 'api',
      requestId,
      correlationId,
    });

    return confirmado;
  }

  private async scopeRecuperacionAlmacen(contexto: AlmacenContexto, authorization?: string) {
    if (![contexto?.expedienteId, contexto?.grupoFacturaId, contexto?.documentoBaseId, contexto?.facturaDocumentoId]
      .every(v => Number.isSafeInteger(v) && v > 0)) throw new BadRequestException('Contexto Almacén inválido');
    if (!authorization?.startsWith('Bearer ')) throw new UnauthorizedException('Token requerido');
    const auth: any = await firstValueFrom(this.nats.send(NatsSubjects.AuthValidateToken,
      { token: authorization.slice(7).trim() }).pipe(timeout(10000)));
    if (!auth?.valid) throw new UnauthorizedException('Token inválido');
    const scope = { workspaceId: Number(auth.payload?.workspaceId), clienteDestinoId: Number(auth.payload?.clienteDestinoId),
      empresa: String(auth.payload?.empresa ?? auth.payload?.empresaCodigo ?? '').trim().toUpperCase(), actorId:Number(auth.payload?.sub) };
    if (![scope.workspaceId, scope.clienteDestinoId].every(v => Number.isSafeInteger(v) && v > 0) || !scope.empresa)
      throw new ForbiddenException('Workspace incompleto');
    return scope;
  }

  async listarRecuperacionAlmacen(contexto: AlmacenContexto, authorization?: string) {
    return new AlmacenRecuperacionRepository().listar(contexto, await this.scopeRecuperacionAlmacen(contexto, authorization));
  }

  async confirmarRecuperacionAlmacen(documentoId: number, archivoId: number,
    input: { contexto: AlmacenContexto; metadata: Record<string, any>; ocrResultadoId?: number | null;grupoGuiaId?:number }, authorization?: string, requestId?:string) {
    const scope = await this.scopeRecuperacionAlmacen(input.contexto, authorization);
    if (![documentoId, archivoId].every(v => Number.isSafeInteger(v) && v > 0)
      || (input.ocrResultadoId != null && (!Number.isSafeInteger(input.ocrResultadoId) || input.ocrResultadoId <= 0)))
      throw new BadRequestException('Identidad del candidato inválida');
    try {
      return await this.orquestarConfirmacionV2.executeRecuperacionAlmacen(documentoId, archivoId, { ...input, scope,requestId });
    } catch (error: any) {
      const observed=observarConflictoNm(error,this.nmRecoveryLogger,'recuperacion-almacen',requestId);
      if(error instanceof HttpException&&!(error instanceof NotFoundException))throw error;
      if(observed.recovery)throw new ConflictException({code:observed.nmCode??'NM_CONFLICTO_RECUPERABLE',message:'La operación requiere recuperar o actualizar su estado'});
      if(observed.sqlstate)throw new ServiceUnavailableException({code:'NM_OPERACION_NO_DISPONIBLE',message:'No se pudo completar la operación documental'});
      if (error?.code === 'OCR_VALIDACION_INVALIDA') throw new BadRequestException({ code: error.code, message: error.message, details: error.details });
      if (/^(ALMACEN_|OCR_|DOCUMENTO_|EXPEDIENTE_|GRUPO_)/.test(String(error?.code ?? '')) || ['40001','40P01'].includes(error?.code) || error instanceof NotFoundException) throw new ConflictException({ code: error.code ?? 'ALMACEN_RECOVERY_CONFLICTO', message: error.message, details: error.details });
      throw error;
    }
  }

  async agregarArchivoComoVersion(
    documentoId: number,
    archivoId: number,
    input: {
      tipoVersion?: string;
      observacion?: string;
      marcarComoActual?: boolean;
      recuperacionAlmacen?: { contexto: AlmacenContexto; documentoIdCandidato: number };
      recuperacionCompras?: { expedienteId: number; principalId: number; documentoIdCandidato: number };
    } = {},
    usuarioId?: number,
    authorization?: string,
  ) {
    // The HTTP controller supplies no usuarioId. Resolve the effective actor from
    // the validated token, never from candidate ownership or client metadata.
    if (authorization === undefined && (!Number.isSafeInteger(usuarioId) || Number(usuarioId) <= 0))
      throw new UnauthorizedException('Actor de versión requerido');
    let versionWorkspaceId: number | undefined;
    if (authorization !== undefined) {
      if (!authorization.startsWith('Bearer ')) throw new UnauthorizedException('Token requerido');
      let auth: any;
      try {
        auth = await firstValueFrom(this.nats.send(NatsSubjects.AuthValidateToken,
          { token: authorization.slice(7).trim() }).pipe(timeout(10000)));
      } catch { throw new UnauthorizedException('No se pudo validar el token'); }
      if (!auth?.valid) throw new UnauthorizedException('Token inválido');
      usuarioId = Number(auth.payload?.sub);
      versionWorkspaceId = Number(auth.payload?.workspaceId);
      if (![usuarioId, versionWorkspaceId].every(v => Number.isSafeInteger(v) && Number(v) > 0))
        throw new UnauthorizedException('Actor de versión incompleto');
    }
    const recuperacionAlmacen = input.recuperacionAlmacen ? {
      ...input.recuperacionAlmacen, scope: await this.scopeRecuperacionAlmacen(input.recuperacionAlmacen.contexto, authorization),
    } : undefined;
    if (recuperacionAlmacen && (!Number.isSafeInteger(recuperacionAlmacen.documentoIdCandidato) || recuperacionAlmacen.documentoIdCandidato <= 0))
      throw new BadRequestException('Documento candidato inválido');
    let recuperacionCompras;
    if (input.recuperacionCompras) {
      const contexto = input.recuperacionCompras;
      if (![contexto.expedienteId, contexto.principalId, contexto.documentoIdCandidato, documentoId, archivoId]
        .every(v => Number.isSafeInteger(v) && v > 0)) throw new BadRequestException('Contexto de versión inválido');
      if (!authorization?.startsWith('Bearer ')) throw new UnauthorizedException('Token requerido');
      let auth: any;
      try {
        auth = await firstValueFrom(this.nats.send(NatsSubjects.AuthValidateToken,
          { token: authorization.slice(7).trim() }).pipe(timeout(10000)));
      } catch { throw new UnauthorizedException('No se pudo validar el token'); }
      if (!auth?.valid) throw new UnauthorizedException('Token inválido');
      const scope = { workspaceId: Number(auth.payload?.workspaceId), clienteDestinoId: Number(auth.payload?.clienteDestinoId),
        empresa: String(auth.payload?.empresa ?? auth.payload?.empresaCodigo ?? '').trim().toUpperCase() };
      if (![scope.workspaceId, scope.clienteDestinoId].every(v => Number.isSafeInteger(v) && v > 0) || !scope.empresa)
        throw new ForbiddenException('Workspace autenticado incompleto');
      recuperacionCompras = { ...contexto, scope };
    }
    performanceEvent('version.authorized',{conceptualPoint:'T01',documentId:documentoId,fileId:archivoId,quality:'PARTIALLY_OBSERVABLE'});
    const confirmation=performanceSpan('version.repository');
    try {
      const result = await withAuthorizedCausalFixture({documentId:documentoId,fileId:archivoId,actorId:usuarioId,workspaceId:versionWorkspaceId,recovery:!!(recuperacionAlmacen||recuperacionCompras),tokenAuthorized:authorization!==undefined},()=>this.repo.agregarArchivoComoVersion({
        documentoId,
        ...(recuperacionAlmacen ? { recuperacionAlmacen } : {}),
        ...(recuperacionCompras ? { recuperacionCompras } : {}),
        archivoId,
        tipoVersion: input.tipoVersion ?? 'evidencia',
        observacion: input.observacion ?? null,
        marcarComoActual: input.marcarComoActual !== false,
        usuarioId: usuarioId ?? null,
        workspaceId: versionWorkspaceId,
      }));
      confirmation();return result;
    } catch (error: any) {
      confirmation('ERROR');
      if ((recuperacionCompras || recuperacionAlmacen) && (['VERSION_CANDIDATO_CAMBIO', '40001', '40P01'].includes(error?.code)
        || error instanceof NotFoundException)) {
        throw new ConflictException({ code: 'VERSION_CANDIDATO_CAMBIO', message: 'La factura cambió; actualiza los pendientes antes de agregar la versión.' });
      }
      if (error?.code === 'DOCUMENTO_NO_ENCONTRADO') {
        throw new NotFoundException({
          code: error.code,
          message: error.message,
          details: error.details ?? null,
        });
      }

      if (error?.code === 'ARCHIVO_NO_ENCONTRADO') {
        throw new NotFoundException({
          code: error.code,
          message: error.message,
          details: error.details ?? null,
        });
      }

      throw error;
    }
  }

  createDocumentoRelacion(data: {
    documentoOrigenId: number;
    documentoDestinoId: number;
    tipoRelacion: string;
    metadata?: unknown;
  }) {
    return this.repo.createDocumentoRelacion(data);
  }

  findDocumentoRelaciones(documentoId: number) {
    return this.repo.findDocumentoRelaciones(documentoId);
  }

  async crearExpedienteDesdeOcr(
    id: number,
    body: {
      clienteDestinoId: number;
      empresaCodigo: string;
      codigoExpediente: string;
      descripcion?: string | null;
      metadata?: Record<string, any> | null;
      tipoRelacionPrincipal?: string;
    },
  ) {
    const result = await this.repo.findOcrResultadoById(id);

    if (!result) {
      throw new NotFoundException(`Resultado OCR ${id} no encontrado`);
    }

    if (!result.documento_id) {
      throw new NotFoundException(
        `Resultado OCR ${id} no tiene documento asociado`,
      );
    }

    const tipoRelacionPrincipal =
      body.tipoRelacionPrincipal ??
      `principal_${String(result.tipo_propuesto ?? 'documento').toLowerCase()}`;

    const expediente = await this.repo.createExpedienteDesdeOcr({
      ocrResultadoId: id,
      clienteDestinoId: body.clienteDestinoId,
      empresaCodigo: body.empresaCodigo,
      codigoExpediente: body.codigoExpediente,
      descripcion: body.descripcion,
      metadata: body.metadata,
      tipoRelacionPrincipal,
    });

    if (!expediente) {
      throw new NotFoundException(`No se pudo crear expediente desde OCR ${id}`);
    }

    return {
      expediente,
      documentoId: result.documento_id,
      ocrResultadoId: id,
      tipoRelacionPrincipal,
    };
  }

  async sugerirExpedienteParaOcr(id: number) {
    const result = await this.repo.sugerirExpedienteParaOcr(id);

    if (!result) {
      throw new NotFoundException(`Resultado OCR ${id} no encontrado`);
    }

    return result.sugerencia;
  }

  async vincularOcrAExpediente(
    id: number,
    body: {
      expedienteId: number;
      tipoRelacion: string;
      esPrincipal?: boolean;
      orden?: number;
    },
  ) {
    const result = await this.repo.vincularOcrAExpediente({
      ocrResultadoId: id,
      expedienteId: body.expedienteId,
      tipoRelacion: body.tipoRelacion,
      esPrincipal: body.esPrincipal ?? false,
      orden: body.orden ?? 0,
    });

    if (!result) {
      throw new NotFoundException(`Resultado OCR ${id} no encontrado`);
    }

    if (result?.yaVinculado) {
      return {
        ok: false,
        mensaje: 'Documento OCR ya vinculado a otro expediente',
        expedienteId: result.expedienteId,
      };
    }

    await this.documentoEventos.registrarEvento({
      documentoId: Number(result.ocr.documento_id),
      expedienteId: Number(body.expedienteId),
      tipoEvento: 'expediente.vinculado',
      entidadTipo: 'expediente',
      entidadId: Number(body.expedienteId),
      descripcion: 'Documento OCR vinculado a expediente.',
      metadata: {
        ocrResultadoId: id,
        tipoRelacion: body.tipoRelacion,
        esPrincipal: body.esPrincipal ?? false,
        orden: body.orden ?? 0,
        vinculo: result.vinculo ?? null,
      },
      origen: 'api',
    });

    return {
      ocrResultadoId: id,
      expedienteId: body.expedienteId,
      documentoId: result.ocr.documento_id,
      tipoRelacion: body.tipoRelacion,
      esPrincipal: body.esPrincipal ?? false,
      orden: body.orden ?? 0,
      vinculo: result.vinculo,
    };
  }

  async findEventosByDocumentoId(documentoId: number) {
    const doc = await this.repo.findById(documentoId);

    if (!doc) {
      throw new NotFoundException(`Documento ${documentoId} no encontrado`);
    }

    const eventos = await this.documentoEventos.listarPorDocumento(documentoId);

    return {
      documentoId,
      total: eventos.length,
      eventos,
    };
  }

  createDocumentoAlerta(
    documentoId: number,
    data: {
      tipoAlerta: string;
      mensaje?: string | null;
    },
  ) {
    return this.repo.createDocumentoAlerta({
      documentoId,
      tipoAlerta: data.tipoAlerta,
      mensaje: data.mensaje,
    });
  }

  findDocumentoAlertas(documentoId: number) {
    return this.repo.findDocumentoAlertas(documentoId);
  }

  async resolverDocumentoAlerta(
    documentoId: number,
    alertaId: number,
  ) {
    const alerta = await this.repo.resolverDocumentoAlerta({
      documentoId,
      alertaId,
    });

    if (!alerta) {
      throw new NotFoundException(
        `Alerta ${alertaId} no encontrada para documento ${documentoId}`,
      );
    }

    return alerta;
  }

  async rechazarOcrResultado(
    id: number,
    motivo?: string,
    usuarioId?: number,
  ) {
    const motivoFinal = motivo?.trim() || 'Rechazado por usuario';

    const rechazado = await this.repo.rechazarOcrResultado(
      id,
      motivoFinal,
      usuarioId,
    );

    if (rechazado) {
      await this.documentoEventos.registrarEvento({
        documentoId: rechazado.documento_id ? Number(rechazado.documento_id) : null,
        archivoId: rechazado.archivo_id ? Number(rechazado.archivo_id) : null,
        tipoEvento: 'ocr.rechazado',
        entidadTipo: 'ocr_resultado',
        entidadId: Number(rechazado.id),
        expedienteId: rechazado.expediente_id ? Number(rechazado.expediente_id) : null,
        descripcion: 'Resultado OCR rechazado.',
        metadata: {
          motivo: motivoFinal,
          usuarioId: usuarioId ?? null,
        },
        usuarioId: usuarioId ?? null,
        origen: 'api',
      });
    }

    return rechazado;
  }


  async actualizarDocumentoManual(
    id: number,
    input: {
      tipoDocumental?: string;
      ocrResultadoId?: number;
      metadata?: Record<string, any>;
      observacion?: string;
      motivo?: string;
      origen?: string;
    },
    usuarioId?: number,
    authorization?: string,
    requestId?: string,
  ) {
    try {
      let scope: CorreccionComercialScope | undefined;
      if (authorization) {
        if (!authorization.startsWith('Bearer ')) throw new UnauthorizedException('Token requerido');
        const auth: any = await firstValueFrom(this.nats.send(NatsSubjects.AuthValidateToken,
          { token: authorization.slice(7).trim() }).pipe(timeout(10000)));
        if (!auth?.valid) throw new UnauthorizedException('Token inválido');
        const payload = auth.payload;
        if (!['documentos.editar', 'documentos.validar'].some(action => payload?.permisos?.actions?.includes(action)))
          throw new ForbiddenException('No tiene permiso para corregir documentos');
        scope = { actorId: Number(payload?.sub), workspaceId: Number(payload?.workspaceId),
          empresa: String(payload?.empresa ?? payload?.empresaCodigo ?? '').trim().toUpperCase(),
          clienteDestinoId: Number(payload?.clienteDestinoId), requestId };
        usuarioId = scope.actorId;
      }
      const actualizado = await this.repo.actualizarDocumentoManual(
        id,
        input,
        usuarioId,
        scope,
      );

      if (!actualizado) {
        throw new NotFoundException(`Documento ${id} no encontrado`);
      }

      return {
        id: actualizado.id,
        estado: actualizado.estado,
        tipoDocumental: actualizado.tipo_documental,
        claveDocumental: actualizado.clave_documental,
        numero: actualizado.numero,
        fechaEmision: actualizado.fecha_emision,
        moneda: actualizado.moneda,
        montoTotal: actualizado.monto_total,
        metadata: actualizado.metadata?.ocr?.metadata ?? actualizado.metadata ?? {},
      };
    } catch (error: any) {
      if (
        error instanceof BadRequestException ||
        error instanceof ConflictException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }

      const code = String(error?.code ?? '');
      const payload = {
        code,
        message: String(error?.message ?? 'No se pudo corregir el documento'),
        details: error?.details ?? null,
      };

      if (code === 'CORRECCION_COMERCIAL_NO_AUTORIZADA') throw new ForbiddenException(payload);
      if (code.startsWith('CORRECCION_COMERCIAL_') || ['40001', '40P01'].includes(code)) {
        throw new ConflictException(['40001', '40P01'].includes(code)
          ? { code: 'CORRECCION_COMERCIAL_CONCURRENCIA', message: 'El contexto cambió durante la corrección; actualice antes de reintentar.' }
          : payload);
      }

      if (code === 'DOCUMENTO_DUPLICADO') {
        throw new ConflictException(payload);
      }

      if (code === 'ESTADO_DOCUMENTAL_NO_PERMITE_CORRECCION') {
        throw new ConflictException(payload);
      }

      if (
        code === 'MOTIVO_CORRECCION_REQUERIDO' ||
        code === 'OCR_RESULTADO_REQUERIDO' ||
        code === 'OCR_RESULTADO_NO_PERTENECE_DOCUMENTO'
      ) {
        throw new BadRequestException(payload);
      }

      throw error;
    }
  }

  async editarOcrResultado(
    id: number,
    input: {
      tipoPropuesto?: string;
      metadata?: Record<string, any>;
      observacion?: string;
    },
    usuarioId?: number,
  ) {
    const editado = await this.repo.editarOcrResultado(id, input, usuarioId);

    if (!editado) {
      throw new NotFoundException(`Resultado OCR ${id} no encontrado`);
    }

    return {
      id: editado.id,
      estado: editado.estado,
      documentoId: editado.documento_id,
      tipoDocumental: editado.tipo_propuesto,
      claveDocumental: editado.clave_documental,
      metadata: editado.metadata?.metadata ?? {},
      metadataSource: editado.metadata?.metadataSource ?? {},
      audit: editado.metadata?.audit ?? [],
    };
  }
  private limpiarCamposLegacyOcr<T>(value: T): T {
    return normalizarCamposLegacyOcr(value);
  }

}
