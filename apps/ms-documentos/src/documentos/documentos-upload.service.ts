import { VersionCandidateRepository, candidateOperationId } from './version-candidate.repository';
import { R2CargaSeguraStorage } from './carga-segura/carga-segura.storage';
import { performanceSpan, observeNative } from '../common/performance/documental-performance';
import { extensionArchivadoDesdeMime } from './archivado/archivado-nomenclatura';
import { exigirAdmisionEconomica, exigirAdmisionDocumentoFinanciero } from '../documental-v2/finanzas/admision-economica';
import { conExclusionFisica, protegerReservaConfirmadaFisica } from './archivado/archivado-exclusion';
import { PeriodoDocumentalR2Repository } from './periodo-documental-r2.repository';
import { resolverIdentidadVersionDocumental, type VersionDocumentalActor } from './carga-segura/http/carga-segura-http.validation';
import { BadRequestException, ConflictException, Injectable,
  ForbiddenException,} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { sql } from '@documental/database';
import { DocumentoEventosService } from '../documento-eventos/documento-eventos.service';
import { WorkspaceDocumentalV2UseCase } from '../documental-v2/use-cases/workspace-documental-v2.usecase';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';

const DEFAULT_AREA_ORIGEN = 'COMPRAS';
const DEFAULT_CANAL_INGRESO = 'WEB_ADMIN_GUIADO';

type UploadedFileLike = {
  originalname?: string;
  mimetype?: string;
  buffer?: Buffer;
  size?: number;
};

type CargaGuiadaBody = {
  documentoId?: string | number | null;
  expedienteId?: string | number | null;
  documentoBaseId?: string | number | null;
  grupoFacturaId?: string | number | null;
  clienteAbreviatura?: string;
  areaOrigen?: string;
  tipoEsperado?: string;
  tipoRelacionSugerida?: string;
  canalIngreso?: string;
  observacion?: string;
  claveDocumental?: string;
  codigoExpediente?: string;
};

type DocumentoRow = { id: number };
type ArchivoRow = { id: number };
type DuplicadoRow = {
  id: number;
  documento_id: number | null;
  nombre_archivo?: string | null;
  storage_key?: string | null;
  expediente_id?: number | null;
  tipo_relacion?: string | null;
  es_principal?: boolean | null;
  estado_documento?: string;
  tipo_documental?: string;
  principal_documento_id?: number | null;
};

function firstNonEmpty(...values: Array<string | undefined | null>) {
  return values.find((value) => typeof value === 'string' && value.trim().length > 0)?.trim();
}

function toOptionalNumber(value: unknown) {
  if (value === null || value === undefined || value === '') return null;
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
}

function toOptionalPositiveInteger(value: unknown, field: string) {
  if (value === null || value === undefined || value === '') return null;
  const normalized = Number(value);
  if (!Number.isInteger(normalized) || normalized <= 0) {
    throw new BadRequestException(`${field} debe ser un entero positivo`);
  }
  return normalized;
}

function sanitizeFilename(filename: string) {
  const base = path.basename(filename || 'documento.pdf');
  return base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 180) || 'documento.pdf';
}

function inferContentType(file: UploadedFileLike, filename: string) {
  const mimetype = firstNonEmpty(file.mimetype);
  if (mimetype) return mimetype;

  const lower = filename.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'application/octet-stream';
}

function normalizeUpper(value: string | undefined | null, fallback: string) {
  const normalized = String(value ?? '').trim().toUpperCase();
  return normalized || fallback;
}

@Injectable()
export class DocumentosUploadService {
  private readonly versionCandidates = new VersionCandidateRepository();
  private candidateStorage?: R2CargaSeguraStorage;
  constructor(
    private readonly config: ConfigService,
    private readonly documentoEventos: DocumentoEventosService,
    private readonly workspaceV2: WorkspaceDocumentalV2UseCase,
    private readonly periodoR2: PeriodoDocumentalR2Repository,
  ) {}

  async prevalidarCarga(file: UploadedFileLike | undefined, body: CargaGuiadaBody) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Archivo requerido en el campo file o archivo');
    }

    const clienteAbreviatura = normalizeUpper(body.clienteAbreviatura, '');
    if (!clienteAbreviatura) {
      throw new BadRequestException('clienteAbreviatura es obligatorio');
    }

    const tipoEsperadoRaw = normalizeUpper(body.tipoEsperado, 'OTRO');
    const tipoEsperado =
      tipoEsperadoRaw === 'PAGO_TRANSFERENCIA' ? 'TRANSFERENCIA' : tipoEsperadoRaw;
    const tipoRelacionSugerida = firstNonEmpty(body.tipoRelacionSugerida) ?? null;
    const expedienteId = toOptionalNumber(body.expedienteId);
    const documentoIdPayload = toOptionalNumber(body.documentoId);
    const documentoBaseId = toOptionalPositiveInteger(body.documentoBaseId, 'documentoBaseId');
    const grupoFacturaId = toOptionalPositiveInteger(body.grupoFacturaId, 'grupoFacturaId');
    await exigirAdmisionEconomica(sql,{grupoFacturaId,tipoDocumental:tipoEsperado,tipoRelacion:tipoRelacionSugerida});
    if (grupoFacturaId !== null) {
      await this.validarGrupoFacturaContextual({ expedienteId, documentoBaseId, grupoFacturaId });
    }
    const claveDocumental = firstNonEmpty(body.claveDocumental) ?? null;
    const codigoExpedientePayload = firstNonEmpty(body.codigoExpediente) ?? null;

    const originalFilename = sanitizeFilename(file.originalname ?? 'documento.pdf');
    const contentType = inferContentType(file, originalFilename);
    const sha256 = createHash('sha256').update(file.buffer).digest('hex');

    const solicitudPrincipal = this.esSolicitudPrincipal(
      tipoRelacionSugerida,
      body,
    );
    const relacionPrincipalSolicitada =
      solicitudPrincipal &&
      String(tipoRelacionSugerida ?? '').trim().toLowerCase().startsWith('principal_')
        ? String(tipoRelacionSugerida).trim().toLowerCase()
        : null;

    const expedienteInfo = expedienteId
      ? await this.obtenerResumenExpediente(
          expedienteId,
          relacionPrincipalSolicitada,
        )
      : null;

    const tenantEmpresaCodigo = expedienteInfo?.empresaCodigo
      ? normalizeUpper(expedienteInfo.empresaCodigo, '')
      : null;

    const [duplicados, documentoExistente] = await Promise.all([
      tenantEmpresaCodigo
        ? this.buscarDuplicadosPorHash({
            sha256,
            documentoId: documentoIdPayload,
            expedienteId,
            empresaCodigo: tenantEmpresaCodigo,
          })
        : Promise.resolve([]),
      claveDocumental ? this.buscarDocumentoPorClave(claveDocumental) : Promise.resolve(null),
    ]);

    // Detection is unchanged. Only expose a navigable association after validating its real scope.
    await Promise.all(duplicados.map(async item => {
      const valido = await this.asociacionNavegableValida(item.documento_id, item.id,
        item.principal_documento_id, item.expediente_id, tenantEmpresaCodigo, expedienteInfo?.clienteDestinoId);
      if (!valido) item.principal_documento_id = null;
    }));
    if (documentoExistente && !await this.asociacionNavegableValida(documentoExistente.id,
      documentoExistente.archivoId, documentoExistente.principalDocumentoId, documentoExistente.expedienteId,
      tenantEmpresaCodigo, expedienteInfo?.clienteDestinoId)) documentoExistente.principalDocumentoId = null;

    const documentoYaVinculado = documentoExistente?.expedienteId
      ? {
          expedienteId: documentoExistente.expedienteId,
          tipoRelacion: documentoExistente.tipoRelacion ?? null,
          esPrincipal: documentoExistente.esPrincipal === true,
        }
      : null;

    const codigoExpedienteCoincide = !codigoExpedientePayload || !expedienteInfo?.codigoExpediente
      ? null
      : codigoExpedientePayload === expedienteInfo.codigoExpediente;

    const expedienteTienePrincipal = expedienteInfo?.principalActivo ? true : false;

    let accionSugerida: 'abrir_existente' | 'vincular_existente' | 'cargar_nuevo' | 'bloquear' | 'requiere_confirmacion' = 'cargar_nuevo';
    let motivo: string | null = null;

    if (duplicados.length > 0) {
      accionSugerida = 'abrir_existente';
      motivo = 'ARCHIVO_DUPLICADO_POR_HASH';
    } else if (documentoExistente?.id && documentoYaVinculado?.expedienteId && expedienteId && Number(documentoYaVinculado.expedienteId) !== Number(expedienteId)) {
      accionSugerida = 'bloquear';
      motivo = 'DOCUMENTO_YA_VINCULADO_A_OTRO_EXPEDIENTE';    } else if (documentoExistente?.id && expedienteId) {
      accionSugerida = 'vincular_existente';
      motivo = 'MISMA_CLAVE_DOCUMENTAL';
    }

    return {
      hashSha256: sha256,
      filename: originalFilename,
      contentType,
      clienteAbreviatura,
      tipoEsperado,
      expedienteId,
      documentoId: documentoIdPayload,
      claveDocumental,
      documentoExistente,
      documentoYaVinculado,
      expedienteTienePrincipal,
      principalActivo: expedienteInfo?.principalActivo ?? null,
      codigoExpedienteCoincide,
      codigoExpedienteSeleccionado: expedienteInfo?.codigoExpediente ?? null,
      codigoExpedienteDetectado: codigoExpedientePayload,
      duplicadoArchivo: duplicados.length > 0,
      duplicados: duplicados.map((item) => ({
        archivoId: item.id,
        documentoId: item.documento_id,
        nombreArchivo: item.nombre_archivo ?? null,
        storageKey: item.storage_key ?? null,
        expedienteId: item.expediente_id ?? null,
        tipoRelacion: item.tipo_relacion ?? null,
        esPrincipal: item.es_principal ?? null,
        estadoDocumento: item.estado_documento ?? null,
        tipoDocumental: item.tipo_documental ?? null,
        principalDocumentoId: item.principal_documento_id ?? null,
      })),
      accionSugerida,
      motivo,
      persistido: false,
      storageProvider: null,
    };
  }

  /**
   * 42-B-03A: sube un archivo candidato para un documento existente.
   * NO promueve la versión. La promoción final queda exclusivamente en
   * agregarArchivoComoVersion(), después de OCR + validación.
   */
  async subirVersionDocumentoExistente(
    documentoIdRaw: string | number,
    file: UploadedFileLike | undefined,
    input: Record<string, unknown>,
    actor: VersionDocumentalActor,
  ) {
    const documentoId = Number(documentoIdRaw);
    if (!Number.isInteger(documentoId) || documentoId <= 0) {
      throw new BadRequestException('DOCUMENTO_ID_INVALIDO');
    }

    // Revalidate at the service boundary; body never supplies tenant authority.
    const identity = resolverIdentidadVersionDocumental({
      workspaceId: String(actor?.workspaceId ?? ''), empresaCodigo: actor?.empresaCodigo,
      clienteDestinoId: String(actor?.clienteDestinoId ?? ''), actorId: String(actor?.actorId ?? ''),
      userId: undefined, requestId: actor?.requestId, correlationId: actor?.correlationId,
    });
    const empresaSolicitada = identity.empresaCodigo.trim().toUpperCase();
    for (const field of ['empresaCodigo', 'clienteAbreviatura', 'workspaceId', 'clienteDestinoId', 'actorId']) {
      const expected = field === 'clienteAbreviatura' || field === 'empresaCodigo'
        ? empresaSolicitada : identity[field as keyof VersionDocumentalActor];
      if (input[field] !== undefined && String(input[field]).trim().toUpperCase() !== String(expected).toUpperCase()) {
        throw new ForbiddenException('VERSION_CONTEXTO_INCOMPATIBLE');
      }
    }

    const operationId = candidateOperationId(input.operationId);
    const operationStorage = this.candidateStorage ??= new R2CargaSeguraStorage(this.config);
    const account = this.config.get<string>('R2_ACCOUNT_ID') || this.config.get<string>('CLOUDFLARE_ACCOUNT_ID') || '';
    if (input.recuperar === true || input.recuperar === 'true') {
      return this.versionCandidates.run(documentoId,identity,operationId,operationStorage,account,this.resolveBucket());
    }
    if (!file?.buffer?.length) throw new BadRequestException('ARCHIVO_REQUERIDO');

    const documentoRows = await sql<
      Array<{
        id: number;
        cliente_abreviatura: string | null;
        tipo_documental: string;
        nm_contrato: boolean;
      }>
    >`
      SELECT
        d.id,
        d.cliente_abreviatura, d.tipo_documental, d.nm_contrato
      FROM documentos.documentos d
      WHERE d.id = ${documentoId}::bigint
      LIMIT 1
    `;

    const documentoDestino = documentoRows[0];
    if (!documentoDestino) {
      throw new BadRequestException('DOCUMENTO_DESTINO_NO_ENCONTRADO');
    }

    const empresaDocumento = String(
      documentoDestino.cliente_abreviatura ?? '',
    )
      .trim()
      .toUpperCase();

    if (!empresaDocumento || empresaDocumento !== empresaSolicitada) {
      throw new ForbiddenException('DOCUMENTO_FUERA_DE_EMPRESA');
    }

    const originalName = path.basename(String(file.originalname || 'archivo.bin'));
    const contentType =
      String(file.mimetype || '').trim() || 'application/octet-stream';
    const sha256 = createHash('sha256').update(file.buffer).digest('hex');
    const bucket = this.resolveBucket();

    const tipoPersistido = documentoDestino.tipo_documental;
    if(tipoPersistido==='NOTA_INGRESO')throw new ConflictException('NM_NI_SIN_VERSIONES');
    await exigirAdmisionDocumentoFinanciero(sql,documentoId,tipoPersistido);
    const guiaMaestraNm=tipoPersistido==='GUIA_REMISION'&&documentoDestino.nm_contrato===true;
    if(guiaMaestraNm){
      if(extensionArchivadoDesdeMime(contentType)==='SIN_REGLA')throw new BadRequestException('NM_VERSION_FORMATO_NO_ADMITIDO');
      const maestro=await this.periodoR2.verificarMaestroGuiaNm(identity,documentoId);
      for(const [key,expected] of Object.entries({expedienteId:maestro.expedienteId,documentoBaseId:maestro.documentoBaseId}))
        if(input[key]!==undefined&&Number(input[key])!==expected)throw new ForbiddenException('NM_VERSION_CONTEXTO_INCOMPATIBLE');
    }
    const periodo = !guiaMaestraNm&&['FACTURA', 'GUIA_REMISION'].includes(tipoPersistido)
      ? await this.periodoR2.resolverParaVersion(identity, documentoId, tipoPersistido)
      : null;
    const now = periodo?.fecha ?? new Date();
    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    const storagePrefix = guiaMaestraNm ? `documentos/RECEPCIONES/${empresaDocumento}/` : `documentos/${year}/${month}/${empresaDocumento}/`;

    return this.versionCandidates.run(documentoId,identity,operationId,operationStorage,account,bucket,{
      name:originalName,mime:contentType,bytes:file.buffer.length,hash:sha256,prefix:storagePrefix,
      body:file.buffer,archiveEnabled:this.config.get<string>('R2_NAS_ARCHIVE_ENABLED')==='true',area:String(input.areaOrigen??'ALMACEN'),observation:String(input.observacion??'')||null,
    });
  }

  async listarVersionCandidates(documentoId:number,actor:VersionDocumentalActor) {
    return this.versionCandidates.list(documentoId,resolverIdentidadVersionDocumental({
      workspaceId:String(actor.workspaceId),empresaCodigo:actor.empresaCodigo,clienteDestinoId:String(actor.clienteDestinoId),
      actorId:String(actor.actorId),userId:undefined,requestId:actor.requestId,correlationId:actor.correlationId,
    }));
  }


  async cargaGuiada(file: UploadedFileLike | undefined, body: CargaGuiadaBody, actor?:VersionDocumentalActor) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Archivo requerido en el campo file o archivo');
    }

    if(this.config.get<string>('R2_NAS_ARCHIVE_ENABLED')==='true' && !actor)throw new ForbiddenException('CARGA_GUIADA_CONTEXTO_REQUERIDO');
    const clienteAbreviatura = normalizeUpper(body.clienteAbreviatura, '');
    if(actor && actor.empresaCodigo!==clienteAbreviatura)throw new ForbiddenException('CARGA_GUIADA_TENANT_INVALIDO');
    if (!clienteAbreviatura) {
      throw new BadRequestException('clienteAbreviatura es obligatorio');
    }

    const tipoEsperadoRaw = normalizeUpper(body.tipoEsperado, 'OTRO');
    const tipoEsperado =
      tipoEsperadoRaw === 'PAGO_TRANSFERENCIA' ? 'TRANSFERENCIA' : tipoEsperadoRaw;
    const areaOrigen = normalizeUpper(body.areaOrigen, DEFAULT_AREA_ORIGEN);
    const canalIngreso = normalizeUpper(body.canalIngreso, DEFAULT_CANAL_INGRESO);
    const tipoRelacionSugerida = firstNonEmpty(body.tipoRelacionSugerida) ?? null;
    const observacion = firstNonEmpty(body.observacion) ?? null;
    const expedienteId = toOptionalNumber(body.expedienteId);
    const documentoIdPayload = toOptionalNumber(body.documentoId);
    const documentoBaseId = toOptionalPositiveInteger(body.documentoBaseId, 'documentoBaseId');
    const grupoFacturaId = toOptionalPositiveInteger(body.grupoFacturaId, 'grupoFacturaId');
    await exigirAdmisionEconomica(sql,{grupoFacturaId,tipoDocumental:tipoEsperado,tipoRelacion:tipoRelacionSugerida});
    if (grupoFacturaId !== null) {
      await this.validarGrupoFacturaContextual({ expedienteId, documentoBaseId, grupoFacturaId });
    }

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const monthPadded = String(month).padStart(2, '0');

    const originalFilename = sanitizeFilename(file.originalname ?? 'documento.pdf');
    const contentType = inferContentType(file, originalFilename);
    const sha256 = createHash('sha256').update(file.buffer).digest('hex');

    const expedienteTenantInfoCarga = expedienteId
      ? await this.obtenerResumenExpediente(expedienteId)
      : null;
    if(actor && (!expedienteTenantInfoCarga || expedienteTenantInfoCarga.empresaCodigo!==actor.empresaCodigo
      || expedienteTenantInfoCarga.clienteDestinoId!==actor.clienteDestinoId))throw new ForbiddenException('CARGA_GUIADA_TENANT_INVALIDO');
    const tenantEmpresaCodigoCarga = expedienteTenantInfoCarga?.empresaCodigo
      ? normalizeUpper(expedienteTenantInfoCarga.empresaCodigo, '')
      : null;

    const duplicadosPrevios = tenantEmpresaCodigoCarga
      ? await this.buscarDuplicadosPorHash({
      sha256,
      documentoId: documentoIdPayload,
      expedienteId,
      empresaCodigo: tenantEmpresaCodigoCarga,
        })
      : [];

    if (duplicadosPrevios.length > 0) {
      throw new ConflictException({
        code: 'ARCHIVO_DUPLICADO_EN_CARGA_GUIADA',
        message: 'Ya existe un archivo equivalente. No se subió nuevamente a R2.',
        details: {
          expedienteId,
          documentoId: documentoIdPayload,
          hashSha256: sha256,
          duplicados: duplicadosPrevios.map((item) => ({
            archivoId: item.id,
            documentoId: item.documento_id,
            nombreArchivo: item.nombre_archivo ?? null,
            storageKey: item.storage_key ?? null,
            expedienteId: item.expediente_id ?? null,
            tipoRelacion: item.tipo_relacion ?? null,
            esPrincipal: item.es_principal ?? null,
          })),
          accionSugerida: 'abrir_existente',
        },
      });
    }
    const bucket = this.resolveBucket();
    const storageKey = [
      'documentos',
      String(year),
      monthPadded,
      clienteAbreviatura,
      `${randomUUID()}__${originalFilename}`,
    ].join('/');

    const documentoCreado = !documentoIdPayload;
    const documentoId = documentoIdPayload ?? await this.crearDocumentoContenedor({
      clienteAbreviatura,
      tipoEsperado,
      year,
      month,
      expedienteId,
      tipoRelacionSugerida,
      canalIngreso,
      originalFilename,
      contentType,
      sha256,
    });

    if (documentoCreado) {
      await this.documentoEventos.registrarEvento({
        documentoId,
        tipoEvento: 'documento.creado',
        entidadTipo: 'documento',
        entidadId: documentoId,
        expedienteId,
        descripcion: 'Documento contenedor creado desde carga guiada.',
        metadata: {
          clienteAbreviatura,
          tipoEsperado,
          canalIngreso,
          areaOrigen,
          filename: originalFilename,
          contentType,
          hashSha256: sha256,
        },
        origen: 'api',
      });
    }

    const duplicados: DuplicadoRow[] = [];

    await this.subirAR2({
      bucket,
      storageKey,
      body: file.buffer,
      contentType,
    });

    const archivoRows = await sql<ArchivoRow[]>`
      INSERT INTO documentos.documentos_archivos (
        documento_id,
        nombre_archivo,
        ruta_archivo,
        hash_sha256,
        tipo_version,
        area_origen,
        estado,
        origen_archivo,
        observacion,
        metadata,
        storage_provider,
        storage_bucket,
        storage_key,
        public_url,
        version,
        es_version_actual,workspace_id,empresa_codigo,cliente_destino_id,expediente_id,creado_por
      ) VALUES (
        ${documentoId},
        ${originalFilename},
        ${storageKey},
        ${sha256},
        'original',
        ${areaOrigen},
        'subido',
        ${canalIngreso},
        ${observacion},
        ${JSON.stringify({
          contentType,
          size: file.size ?? file.buffer.length,
          expedienteId,
          grupoFacturaId,
          clienteAbreviatura,
          tipoEsperado,
          tipoRelacionSugerida,
          canalIngreso,
          uploadOrigen: 'carga-guiada',
          ...(this.config.get<string>('R2_NAS_ARCHIVE_ENABLED')==='true'?{archivadoNuevo:true}:{}),
          duplicadoAdvertencia: duplicados.length > 0,
          duplicados: duplicados.map((item) => ({
            archivoId: item.id,
            documentoId: item.documento_id,
          })),
        })}::jsonb,
        'r2',
        ${bucket},
        ${storageKey},
        NULL,
        1,
        true,${actor?.workspaceId??null},${actor?.empresaCodigo??null},${actor?.clienteDestinoId??null},${expedienteId},${actor?.actorId??null}
      )
      RETURNING id
    `;

    const archivoId = archivoRows[0]?.id;
    if (!archivoId) {
      throw new BadRequestException('No se pudo registrar documentos_archivos');
    }

    await this.documentoEventos.registrarEvento({
      documentoId,
      archivoId,
      tipoEvento: 'archivo.subido',
      entidadTipo: 'archivo',
      entidadId: archivoId,
      expedienteId,
      descripcion: 'Archivo subido desde carga guiada.',
      metadata: {
        filename: originalFilename,
        contentType,
        storageProvider: 'r2',
        storageBucket: bucket,
        storageKey,
        areaOrigen,
        canalIngreso,
        tipoEsperado,
        hashSha256: sha256,
        duplicadoAdvertencia: duplicados.length > 0
      },
      origen: 'api',
    });

    return {
      archivoId,
      documentoId,
      grupoFacturaId,
      filename: originalFilename,
      contentType,
      storageProvider: 'r2',
      storageBucket: bucket,
      storageKey,
      estado: 'subido',
      hashSha256: sha256,
      duplicadoAdvertencia: duplicados.length > 0,
      duplicados: duplicados.map((item) => ({
        archivoId: item.id,
        documentoId: item.documento_id,
      })),
    };
  }

  private async validarGrupoFacturaContextual(params: {
    expedienteId: number | null;
    documentoBaseId: number | null;
    grupoFacturaId: number;
  }) {
    if (!params.expedienteId) {
      throw new BadRequestException('expedienteId es obligatorio cuando se envía grupoFacturaId');
    }
    if (!params.documentoBaseId) {
      throw new BadRequestException('documentoBaseId es obligatorio cuando se envía grupoFacturaId');
    }

    const workspace = await this.workspaceV2.construirDesdeExpedienteV1(params.expedienteId);
    const grupo = workspace.gruposFactura.find(
      (item) =>
        item.estadoPersistencia === 'persistido' &&
        Number(item.persistido?.id ?? NaN) === params.grupoFacturaId,
    );

    if (!grupo || String(grupo.persistido?.estado ?? '').trim().toLowerCase() === 'anulado') {
      throw new ConflictException({
        code: 'GRUPO_FACTURA_NO_PERTENECE_AL_CONTEXTO',
        message: 'El Grupo Factura indicado no pertenece al contexto seleccionado o no está activo.',
        details: { expedienteId: params.expedienteId, grupoFacturaId: params.grupoFacturaId },
      });
    }

    const documentoPrincipalGrupoId = Number(
      grupo.vista?.documentoOperativoPrincipalDocumentoId ?? NaN,
    );
    if (documentoPrincipalGrupoId !== params.documentoBaseId) {
      throw new ConflictException({
        code: 'GRUPO_FACTURA_NO_PERTENECE_AL_PRINCIPAL',
        message: 'El Grupo Factura indicado no pertenece al principal operativo seleccionado.',
        details: {
          expedienteId: params.expedienteId,
          documentoBaseId: params.documentoBaseId,
          grupoFacturaId: params.grupoFacturaId,
          documentoPrincipalGrupoId:
            Number.isInteger(documentoPrincipalGrupoId) && documentoPrincipalGrupoId > 0
              ? documentoPrincipalGrupoId
              : null,
        },
      });
    }
  }

  private async crearDocumentoContenedor(params: {
    clienteAbreviatura: string;
    tipoEsperado: string;
    year: number;
    month: number;
    expedienteId: number | null;
    tipoRelacionSugerida: string | null;
    canalIngreso: string;
    originalFilename: string;
    contentType: string;
    sha256: string;
  }) {
    const rows = await sql<DocumentoRow[]>`
      INSERT INTO documentos.documentos (
        cliente_abreviatura,
        anio,
        mes,
        tipo_documental,
        estado,
        metadata,
        periodo_anio,
        periodo_mes
      ) VALUES (
        ${params.clienteAbreviatura},
        ${params.year},
        ${params.month},
        ${params.tipoEsperado},
        'pendiente_ocr',
        ${JSON.stringify({
          origen: 'WEB_ADMIN_CARGA_GUIADA',
          storageProvider: 'r2',
          expedienteId: params.expedienteId,
          tipoRelacionSugerida: params.tipoRelacionSugerida,
          canalIngreso: params.canalIngreso,
          filename: params.originalFilename,
          contentType: params.contentType,
          hashSha256: params.sha256,
        })}::jsonb,
        ${params.year},
        ${params.month}
      )
      RETURNING id
    `;

    const documentoId = rows[0]?.id;
    if (!documentoId) {
      throw new BadRequestException('No se pudo crear documento contenedor');
    }

    return documentoId;
  }

  private async asociacionNavegableValida(documentoId: unknown, archivoId: unknown, principalId: unknown,
    expedienteId: unknown, empresa: string | null, clienteId: unknown): Promise<boolean> {
    if (!empresa || ![documentoId, archivoId, principalId, expedienteId, clienteId]
      .every(id => id != null && Number.isSafeInteger(Number(id)) && Number(id) > 0)) return false;
    const rows = await sql`
      SELECT p.id
      FROM documentos.documentos p
      JOIN documentos.expedientes e ON e.id=${Number(expedienteId)}::bigint
      JOIN documentos.documentos d ON d.id=${Number(documentoId)}::bigint
      JOIN documentos.documentos_archivos a ON a.id=${Number(archivoId)}::bigint AND a.documento_id=d.id
      WHERE p.id=${Number(principalId)}::bigint AND p.tipo_documental IN ('OC','OS') AND p.estado='confirmado'
        AND d.estado<>'anulado' AND a.estado NOT IN ('anulado','duplicado_absorbido')
        AND p.cliente_abreviatura=${empresa} AND d.cliente_abreviatura=${empresa}
        AND e.empresa_codigo=${empresa} AND e.cliente_destino_id=${Number(clienteId)}::bigint
        AND (a.expediente_id IS NULL OR a.expediente_id=e.id)
        AND (a.empresa_codigo IS NULL OR a.empresa_codigo=e.empresa_codigo)
        AND (a.cliente_destino_id IS NULL OR a.cliente_destino_id=e.cliente_destino_id)
        AND NOT EXISTS (SELECT 1 FROM documentos.expediente_documentos ed
          WHERE ed.documento_id IN (d.id,p.id) AND ed.expediente_id<>e.id)
        AND (
          EXISTS (SELECT 1 FROM documentos.expediente_documentos ed
            WHERE ed.documento_id=p.id AND ed.expediente_id=e.id AND ed.es_principal=true
              AND ed.tipo_relacion IN ('principal_oc','principal_os')
              AND NOT EXISTS (SELECT 1 FROM documentos.documentos_operativos_principales registrado WHERE registrado.documento_id=p.id))
          OR EXISTS (SELECT 1 FROM documentos.documentos_operativos_principales op
            JOIN documentos.contenedores_operativos c ON c.id=op.contenedor_operativo_id
            WHERE op.documento_id=p.id AND op.estado='activo' AND op.es_principal_activo=true
              AND c.estado='activo' AND c.expediente_v1_id=e.id
              AND c.empresa_codigo=e.empresa_codigo AND c.cliente_destino_id=e.cliente_destino_id)
        )
        AND NOT EXISTS (SELECT 1 FROM documentos.documentos_operativos_principales op
          JOIN documentos.contenedores_operativos c ON c.id=op.contenedor_operativo_id
          WHERE op.documento_id=p.id AND op.estado='activo' AND c.estado='activo'
            AND (c.expediente_v1_id IS DISTINCT FROM e.id OR c.empresa_codigo IS DISTINCT FROM e.empresa_codigo
              OR c.cliente_destino_id IS DISTINCT FROM e.cliente_destino_id))
    `;
    return rows.length === 1 && Number(rows[0].id) === Number(principalId);
  }

  private async buscarDuplicadosPorHash(params: {
    sha256: string;
    documentoId: number | null;
    expedienteId: number | null;
    empresaCodigo: string;
  }) {
    return sql<DuplicadoRow[]>`
      SELECT
        da.id,
        da.documento_id,
        da.nombre_archivo,
        da.storage_key,
        COALESCE(ed.expediente_id, da.expediente_id, (
          SELECT CASE WHEN count(DISTINCT c.expediente_v1_id)=1 THEN min(c.expediente_v1_id) END
          FROM documentos.documentos_operativos_principales p
          JOIN documentos.contenedores_operativos c ON c.id=p.contenedor_operativo_id
          WHERE p.estado='activo' AND c.estado='activo' AND (
            p.documento_id=d.id OR EXISTS (
              SELECT 1 FROM documentos.grupos_factura g
              WHERE g.documento_operativo_principal_id=p.id AND g.estado<>'anulado'
                AND (g.factura_documento_id=d.id OR EXISTS (
                  SELECT 1 FROM documentos.grupo_factura_documentos r
                  WHERE r.grupo_factura_id=g.id AND r.documento_id=d.id AND r.estado='activo'))
            ))
        )) AS expediente_id,
        ed.tipo_relacion,
        ed.es_principal,
        d.estado AS estado_documento,
        d.tipo_documental,
        CASE WHEN d.tipo_documental IN ('OC','OS') THEN d.id
          ELSE (SELECT CASE WHEN count(DISTINCT candidate)=1 THEN min(candidate) END
            FROM (
              SELECT CASE WHEN value ~ '^[1-9][0-9]*$' THEN value::bigint END AS candidate
              FROM (VALUES (da.metadata->>'documentoBaseId'),
                (d.metadata->>'documentoBaseId'),
                (d.metadata #>> '{ocr,metadata,documentoBaseId}'),
                (d.metadata #>> '{ocr,contextoCarga,documentoBaseId}'),
                (d.metadata #>> '{ocr,contextoValidacion,documentoBaseId}'),
                (d.metadata #> '{ocr,audit}' -> -1 #>> '{cambios,metadata,documentoBaseId}'),
                (d.metadata #> '{ocr,audit}' -> -1 #>> '{cambios,contextoValidacion,documentoBaseId}')) refs(value)
              UNION ALL
              SELECT p.documento_id FROM documentos.grupo_factura_documentos r
              JOIN documentos.grupos_factura g ON g.id=r.grupo_factura_id
              JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
              WHERE r.documento_id=d.id AND r.estado='activo' AND g.estado<>'anulado'
              UNION ALL
              SELECT p.documento_id FROM documentos.grupos_factura g
              JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
              WHERE g.factura_documento_id=d.id AND g.estado<>'anulado'
            ) candidates)
        END AS principal_documento_id
      FROM documentos.documentos_archivos da
      JOIN documentos.documentos d
        ON d.id = da.documento_id
      LEFT JOIN documentos.expediente_documentos ed
        ON ed.documento_id = da.documento_id
      WHERE da.hash_sha256 = ${params.sha256}
        AND UPPER(TRIM(d.cliente_abreviatura)) = ${params.empresaCodigo}
        AND da.estado <> 'duplicado_absorbido'
        AND (
          ${params.documentoId}::bigint IS NULL
          OR da.documento_id = ${params.documentoId}::bigint
          OR ${params.expedienteId}::bigint IS NULL
          OR ed.expediente_id = ${params.expedienteId}::bigint
        )
      ORDER BY da.id DESC
      LIMIT 10
    `;
  }

  private async buscarDocumentoPorClave(claveDocumental: string) {
    const rows = await sql`
      SELECT
        d.id,
        d.clave_documental,
        d.tipo_documental,
        d.serie,
        d.numero,
        COALESCE(ed.expediente_id, da.expediente_id, (
          SELECT CASE WHEN count(DISTINCT c.expediente_v1_id)=1 THEN min(c.expediente_v1_id) END
          FROM documentos.documentos_operativos_principales p
          JOIN documentos.contenedores_operativos c ON c.id=p.contenedor_operativo_id
          WHERE p.estado='activo' AND c.estado='activo' AND (
            p.documento_id=d.id OR EXISTS (
              SELECT 1 FROM documentos.grupos_factura g
              WHERE g.documento_operativo_principal_id=p.id AND g.estado<>'anulado'
                AND (g.factura_documento_id=d.id OR EXISTS (
                  SELECT 1 FROM documentos.grupo_factura_documentos r
                  WHERE r.grupo_factura_id=g.id AND r.documento_id=d.id AND r.estado='activo'))
            ))
        )) AS expediente_id,
        ed.tipo_relacion,
        ed.es_principal,
        d.estado AS estado_documento,
        da.id AS archivo_id,
        CASE WHEN d.tipo_documental IN ('OC','OS') THEN d.id
          ELSE (SELECT CASE WHEN count(DISTINCT candidate)=1 THEN min(candidate) END
            FROM (
              SELECT CASE WHEN value ~ '^[1-9][0-9]*$' THEN value::bigint END AS candidate
              FROM (VALUES (da.metadata->>'documentoBaseId'),
                (d.metadata->>'documentoBaseId'),
                (d.metadata #>> '{ocr,metadata,documentoBaseId}'),
                (d.metadata #>> '{ocr,contextoCarga,documentoBaseId}'),
                (d.metadata #>> '{ocr,contextoValidacion,documentoBaseId}'),
                (d.metadata #> '{ocr,audit}' -> -1 #>> '{cambios,metadata,documentoBaseId}'),
                (d.metadata #> '{ocr,audit}' -> -1 #>> '{cambios,contextoValidacion,documentoBaseId}')) refs(value)
              UNION ALL
              SELECT p.documento_id FROM documentos.grupo_factura_documentos r
              JOIN documentos.grupos_factura g ON g.id=r.grupo_factura_id
              JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
              WHERE r.documento_id=d.id AND r.estado='activo' AND g.estado<>'anulado'
              UNION ALL
              SELECT p.documento_id FROM documentos.grupos_factura g
              JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
              WHERE g.factura_documento_id=d.id AND g.estado<>'anulado'
            ) candidates)
        END AS principal_documento_id
      FROM documentos.documentos d
      LEFT JOIN documentos.expediente_documentos ed
        ON ed.documento_id = d.id
      LEFT JOIN LATERAL (SELECT id, metadata, expediente_id FROM documentos.documentos_archivos WHERE documento_id=d.id AND estado<>'duplicado_absorbido' ORDER BY version DESC, id DESC LIMIT 1) da ON true
      WHERE d.clave_documental = ${claveDocumental}
      ORDER BY d.id DESC
      LIMIT 1
    `;

    const row = rows[0];
    if (!row) return null;

    return {
      id: Number(row.id),
      archivoId: row.archivo_id == null ? null : Number(row.archivo_id),
      estadoDocumento: row.estado_documento ?? null,
      principalDocumentoId: row.principal_documento_id == null ? null : Number(row.principal_documento_id),
      claveDocumental: row.clave_documental ?? null,
      tipoDocumental: row.tipo_documental ?? null,
      serie: row.serie ?? null,
      numero: row.numero ?? null,
      expedienteId: row.expediente_id ? Number(row.expediente_id) : null,
      tipoRelacion: row.tipo_relacion ?? null,
      esPrincipal: row.es_principal === true,
    };
  }

  private async obtenerResumenExpediente(
    expedienteId: number,
    tipoRelacionPrincipal: string | null = null,
  ) {
    const expedienteRows = await sql`
      SELECT id, codigo_expediente, empresa_codigo, cliente_destino_id
      FROM documentos.expedientes
      WHERE id = ${expedienteId}::bigint
      LIMIT 1
    `;

    const expediente = expedienteRows[0];
    if (!expediente) return null;

    const principalRows = await sql`
      SELECT
        ed.documento_id,
        ed.tipo_relacion,
        d.tipo_documental,
        d.serie,
        d.numero,
        d.clave_documental
      FROM documentos.expediente_documentos ed
      JOIN documentos.documentos d
        ON d.id = ed.documento_id
      WHERE ed.expediente_id = ${expedienteId}::bigint
        AND ed.es_principal = true
        AND (
          ${tipoRelacionPrincipal}::text IS NULL
          OR ed.tipo_relacion = ${tipoRelacionPrincipal}::text
        )
        AND COALESCE(d.estado, '') <> 'anulado'
      ORDER BY ed.orden ASC, ed.creado_en ASC
      LIMIT 1
    `;

    const principal = principalRows[0] ?? null;

    return {
      id: Number(expediente.id),
      codigoExpediente: expediente.codigo_expediente ?? null,
      empresaCodigo: expediente.empresa_codigo ?? null,
      clienteDestinoId: expediente.cliente_destino_id ? Number(expediente.cliente_destino_id) : null,
      principalActivo: principal
        ? {
            documentoId: Number(principal.documento_id),
            tipoRelacion: principal.tipo_relacion ?? null,
            tipoDocumental: principal.tipo_documental ?? null,
            serie: principal.serie ?? null,
            numero: principal.numero ?? null,
            claveDocumental: principal.clave_documental ?? null,
          }
        : null,
    };
  }

  private esSolicitudPrincipal(tipoRelacionSugerida: string | null, body: CargaGuiadaBody) {
    const rawEsPrincipal = (body as any).esPrincipal;
    if (rawEsPrincipal === true || rawEsPrincipal === 'true' || rawEsPrincipal === '1') {
      return true;
    }

    const tipo = String(tipoRelacionSugerida ?? '').trim().toLowerCase();
    if (['principal_oc', 'principal_os', 'principal_factura'].includes(tipo)) {
      return true;
    }

    const canalIngreso = String(body.canalIngreso ?? '').trim().toUpperCase();
    return canalIngreso === 'COMPRAS_NUEVO_UPLOAD_PRINCIPAL'
      || canalIngreso.endsWith('_UPLOAD_PRINCIPAL')
      || canalIngreso.includes('UPLOAD_PRINCIPAL');
  }

  private resolveBucket() {
    const bucket = firstNonEmpty(
      this.config.get<string>('R2_BUCKET'),
      process.env.R2_BUCKET,
      this.config.get<string>('R2_BUCKET_NAME'),
      process.env.R2_BUCKET_NAME,
      this.config.get<string>('STORAGE_R2_BUCKET'),
      process.env.STORAGE_R2_BUCKET,
    );

    if (!bucket) {
      throw new BadRequestException('R2_BUCKET no está configurado');
    }

    return bucket;
  }

  private resolveS3Client() {
    const accountId = firstNonEmpty(
      this.config.get<string>('R2_ACCOUNT_ID'),
      process.env.R2_ACCOUNT_ID,
      this.config.get<string>('CLOUDFLARE_ACCOUNT_ID'),
      process.env.CLOUDFLARE_ACCOUNT_ID,
    );

    const endpoint = firstNonEmpty(
      this.config.get<string>('R2_ENDPOINT'),
      process.env.R2_ENDPOINT,
      this.config.get<string>('R2_ENDPOINT_URL'),
      process.env.R2_ENDPOINT_URL,
      this.config.get<string>('CLOUDFLARE_R2_ENDPOINT'),
      process.env.CLOUDFLARE_R2_ENDPOINT,
      accountId ? `https://${accountId}.r2.cloudflarestorage.com` : null,
    );

    const accessKeyId = firstNonEmpty(
      this.config.get<string>('R2_ACCESS_KEY_ID'),
      process.env.R2_ACCESS_KEY_ID,
      this.config.get<string>('AWS_ACCESS_KEY_ID'),
      process.env.AWS_ACCESS_KEY_ID,
    );

    const secretAccessKey = firstNonEmpty(
      this.config.get<string>('R2_SECRET_ACCESS_KEY'),
      process.env.R2_SECRET_ACCESS_KEY,
      this.config.get<string>('AWS_SECRET_ACCESS_KEY'),
      process.env.AWS_SECRET_ACCESS_KEY,
    );

    if (!endpoint || !accessKeyId || !secretAccessKey) {
      throw new BadRequestException('Configuración R2 incompleta para upload');
    }

    const forcePathStyleConfig = firstNonEmpty(
      this.config.get<string>('R2_FORCE_PATH_STYLE'),
      process.env.R2_FORCE_PATH_STYLE,
    );

    const forcePathStyle =
      forcePathStyleConfig?.toLowerCase() === 'true' ||
      endpoint.includes('minio-lab') ||
      endpoint.includes('localhost') ||
      endpoint.includes('127.0.0.1');

    return new S3Client({
      region: firstNonEmpty(this.config.get<string>('R2_REGION'), process.env.R2_REGION) ?? 'auto',
      endpoint,
      forcePathStyle,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  private async subirAR2(params: {
    bucket: string;
    storageKey: string;
    body: Buffer;
    contentType: string;
  }) {
    const client = this.resolveS3Client();

    const write=()=>{const observed=performanceSpan('io.r2.initial_candidate_put');const pending=client.send(
      new PutObjectCommand({
        Bucket: params.bucket,
        Key: params.storageKey,
        Body: params.body,
        ContentType: params.contentType,
        ...(this.config.get<string>('R2_NAS_ARCHIVE_ENABLED')==='true'
          ?{IfNoneMatch:'*',Metadata:{sha256:createHash('sha256').update(params.body).digest('hex')}}:{}),
      }),
    );return observeNative(pending,()=>observed('OK',params.body.length),()=>observed('ERROR'));};
    if(this.config.get<string>('R2_NAS_ARCHIVE_ENABLED')!=='true'){await write();return;}
    const account=this.config.get<string>('R2_ACCOUNT_ID')||this.config.get<string>('CLOUDFLARE_ACCOUNT_ID');
    if(!account)throw new Error('ARCHIVADO_CUENTA_R2_REQUERIDA');
    const c=await sql.reserve();try{await conExclusionFisica(c,account,params.bucket,params.storageKey,async()=>{
      await protegerReservaConfirmadaFisica(c,account,params.bucket,params.storageKey);await write();
    });}finally{c.release();}
  }
}
