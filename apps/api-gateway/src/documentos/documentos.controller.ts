import { hasFinanzasWorkspaceAccess } from '../common/finanzas-workspace-access';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UnauthorizedException,
  ForbiddenException,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import axios, { Method } from 'axios';
import FormData from 'form-data';
import {
  AnyFilesInterceptor,
  FileFieldsInterceptor,
} from '@nestjs/platform-express';
import { firstValueFrom } from 'rxjs';
import { ClientProxy } from '@nestjs/microservices';
import { Inject } from '@nestjs/common';
import { NatsSubjects, REQUEST_ID_HEADER } from '@documental/shared';
import type { Response } from 'express';

import { SECURE_UPLOAD } from './carga-segura.contract';
import {
  SecureUploadFile,
  validateIdempotencyKey,
  validateSecureUploadBody,
  validateSecureUploadFile,
} from './carga-segura.validation';
import {
  mapSecureUploadSuccess,
  throwSecureUploadError,
} from './carga-segura.mapper';

import { NATS_CLIENT } from '../nats/nats-client.provider';

@ApiTags('documentos')
@ApiBearerAuth()
@Controller('documentos')
export class DocumentosGatewayController {
  constructor(
    private readonly config: ConfigService,
    @Inject(NATS_CLIENT)
    private readonly nats: ClientProxy,
  ) {}

  private async validateAuthorization(authHeader?: string) {
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token requerido');
    }

    const token = authHeader.replace('Bearer ', '').trim();

    try {
      const response = await firstValueFrom(
        this.nats.send(NatsSubjects.AuthValidateToken, { token }),
      );

      if (!response?.valid) {
        throw new UnauthorizedException('Token inválido o expirado');
      }

      return response.payload;
    } catch {
      throw new UnauthorizedException('Token inválido o expirado');
    }
  }


  private getEmpresaFromContext(payload: any): string | null {
    const empresa = payload?.empresa ?? payload?.empresaCodigo ?? null;

    if (typeof empresa !== 'string') {
      return null;
    }

    const normalized = empresa.trim().toUpperCase();
    return normalized.length > 0 ? normalized : null;
  }

  private assertEmpresaPermitida(
    payload: any,
    empresaRecurso?: string | null,
    label = 'recurso',
  ) {
    const empresaContexto = this.getEmpresaFromContext(payload);

    if (!empresaContexto) {
      throw new ForbiddenException('El token no tiene empresa de workspace válida');
    }

    const empresa = String(empresaRecurso ?? '').trim().toUpperCase();

    if (!empresa) {
      throw new ForbiddenException(`No se pudo determinar la empresa del ${label}`);
    }

    if (empresa !== empresaContexto) {
      throw new ForbiddenException(
        `No tienes permiso para acceder a ${label} de la empresa ${empresa}`,
      );
    }

    return empresaContexto;
  }

  private buildWorkspaceScopedDocumentosQuery(
    query: Record<string, string>,
    payload: any,
  ): Record<string, string> {
    const empresaContexto = this.getEmpresaFromContext(payload);

    if (!empresaContexto) {
      throw new ForbiddenException('El token no tiene empresa de workspace válida');
    }

    const clienteSolicitado = String(query?.cliente ?? query?.empresa ?? '')
      .trim()
      .toUpperCase();

    if (clienteSolicitado && clienteSolicitado !== empresaContexto) {
      throw new ForbiddenException(
        `No tienes permiso para consultar documentos de la empresa ${clienteSolicitado}`,
      );
    }

    return {
      ...query,
      cliente: empresaContexto,
    };
  }

  private async fetchDocumentoScope(documentoId: string, requestId?: string) {
    const response = await axios.get(`${this.getBaseUrl()}/documentos/${documentoId}`, {
      headers: this.buildForwardHeaders(undefined, requestId),
    });

    const documento = this.unwrap(response);

    return {
      documentoId,
      empresa: documento?.cliente_abreviatura ?? documento?.clienteAbreviatura ?? null,
      documento,
    };
  }

  private async fetchArchivoScope(archivoId: string, requestId?: string) {
    const response = await axios.get(
      `${this.getBaseUrl()}/documentos/archivos/${archivoId}/scope`,
      {
        headers: this.buildForwardHeaders(undefined, requestId),
      },
    );

    return this.unwrap(response);
  }

  private async fetchOcrScope(ocrResultadoId: string, requestId?: string) {
    const response = await axios.get(
      `${this.getBaseUrl()}/documentos/ocr-resultados/${ocrResultadoId}`,
      {
        headers: this.buildForwardHeaders(undefined, requestId),
      },
    );

    const ocr = this.unwrap(response);

    return {
      ocrResultadoId,
      empresa: ocr?.cliente_abreviatura ?? ocr?.clienteAbreviatura ?? null,
      ocr,
    };
  }


  private getClienteDestinoIdFromContext(payload: any): number | null {
    const clienteDestinoId = Number(payload?.clienteDestinoId ?? NaN);
    return Number.isFinite(clienteDestinoId) && clienteDestinoId > 0
      ? clienteDestinoId
      : null;
  }

  private async fetchExpedienteScope(expedienteId: string, requestId?: string) {
    const response = await axios.get(`${this.getBaseUrl()}/expedientes/${expedienteId}`, {
      headers: this.buildForwardHeaders(undefined, requestId),
    });

    const expediente = this.unwrap(response);

    return {
      expedienteId,
      empresa:
        expediente?.empresa_codigo ??
        expediente?.empresaCodigo ??
        expediente?.cliente_abreviatura ??
        expediente?.clienteAbreviatura ??
        null,
      expediente,
    };
  }

  private buildWorkspaceScopedOcrExpedienteBody(body: any, payload: any) {
    const empresaContexto = this.getEmpresaFromContext(payload);
    const clienteDestinoIdContexto = this.getClienteDestinoIdFromContext(payload);

    if (!empresaContexto) {
      throw new ForbiddenException('El token no tiene empresa de workspace válida');
    }

    if (!clienteDestinoIdContexto) {
      throw new ForbiddenException('El token no tiene cliente destino de workspace válido');
    }

    const empresaSolicitada = String(body?.empresaCodigo ?? body?.empresa ?? '')
      .trim()
      .toUpperCase();

    if (empresaSolicitada && empresaSolicitada !== empresaContexto) {
      throw new ForbiddenException(
        `No tienes permiso para crear expedientes en la empresa ${empresaSolicitada}`,
      );
    }

    const clienteDestinoIdSolicitado = Number(body?.clienteDestinoId ?? NaN);

    if (
      Number.isFinite(clienteDestinoIdSolicitado) &&
      clienteDestinoIdSolicitado > 0 &&
      clienteDestinoIdSolicitado !== clienteDestinoIdContexto
    ) {
      throw new ForbiddenException(
        'No tienes permiso para crear expedientes en otro cliente destino',
      );
    }

    return {
      ...(body ?? {}),
      empresaCodigo: empresaContexto,
      clienteDestinoId: clienteDestinoIdContexto,
    };
  }

  private async assertDocumentoPermitido(
    documentoId: string,
    payload: any,
    requestId?: string,
  ) {
    const scope = await this.fetchDocumentoScope(documentoId, requestId);
    return this.assertEmpresaPermitida(payload, scope.empresa, `documento ${documentoId}`);
  }

  private async assertArchivoPermitido(
    archivoId: string,
    payload: any,
    requestId?: string,
  ) {
    const scope = await this.fetchArchivoScope(archivoId, requestId);
    return this.assertEmpresaPermitida(payload, scope?.clienteAbreviatura ?? scope?.empresa, `archivo ${archivoId}`);
  }


  private async assertExpedientePermitido(
    expedienteId: string | number | undefined | null,
    payload: any,
    requestId?: string,
  ) {
    if (expedienteId === undefined || expedienteId === null || String(expedienteId).trim() === '') {
      throw new ForbiddenException('El expediente es obligatorio para validar el workspace');
    }

    const scope = await this.fetchExpedienteScope(String(expedienteId), requestId);
    this.assertEmpresaPermitida(payload, scope.empresa, `expediente ${expedienteId}`);

    const clienteDestinoIdContexto = this.getClienteDestinoIdFromContext(payload);
    const clienteDestinoIdExpediente = this.getClienteDestinoIdFromExpediente(
      scope.expediente,
    );

    if (!clienteDestinoIdContexto) {
      throw new ForbiddenException(
        'El token no tiene cliente destino de workspace válido',
      );
    }

    if (!clienteDestinoIdExpediente) {
      throw new ForbiddenException(
        'No se pudo validar el cliente destino del expediente solicitado',
      );
    }

    if (clienteDestinoIdExpediente !== clienteDestinoIdContexto) {
      throw new ForbiddenException(
        'No tienes permiso para operar expedientes de otro cliente destino',
      );
    }

    return scope;
  }

  private async assertOcrPermitido(
    ocrResultadoId: string,
    payload: any,
    requestId?: string,
  ) {
    const scope = await this.fetchOcrScope(ocrResultadoId, requestId);
    return this.assertEmpresaPermitida(payload, scope.empresa, `resultado OCR ${ocrResultadoId}`);
  }



  private getActionsFromContext(payload: any): string[] {
    const actions = payload?.permisos?.actions;

    if (!Array.isArray(actions)) {
      return [];
    }

    return actions
      .filter((action) => typeof action === 'string')
      .map((action) => action.trim())
      .filter(Boolean);
  }

  private assertAnyActionPermitida(
    payload: any,
    actionsPermitidas: string[],
    label: string,
  ) {
    const actions = this.getActionsFromContext(payload);
    const tienePermiso = actionsPermitidas.some((action) => actions.includes(action));

    if (!tienePermiso) {
      throw new ForbiddenException(
        `No tienes permiso para ${label}. Acción requerida: ${actionsPermitidas.join(' o ')}`,
      );
    }
  }

  private getBaseUrl() {
    return (
      this.config.get<string>('MS_DOCUMENTOS_URL') ??
      process.env.MS_DOCUMENTOS_URL ??
      'http://localhost:3002/api/v1'
    );
  }

  private buildForwardHeaders(
    authorization: string | undefined,
    requestId: string | undefined,
  ) {
    return {
      ...(authorization ? { authorization } : {}),
      ...(requestId ? { [REQUEST_ID_HEADER]: requestId } : {}),
    };
  }

  private buildAuditForwardHeaders(
    authorization: string | undefined,
    requestId: string | undefined,
    contexto: any,
  ): Record<string, string> {
    const empresaCodigo = this.getEmpresaFromContext(contexto);
    const clienteDestinoId = Number(contexto?.clienteDestinoId ?? NaN);

    return {
      ...this.buildForwardHeaders(authorization, requestId),
      ...(contexto?.sub ? { 'x-user-id': String(contexto.sub) } : {}),
      ...(contexto?.email ? { 'x-user-email': String(contexto.email) } : {}),
      ...(contexto?.workspaceId
        ? { 'x-workspace-id': String(contexto.workspaceId) }
        : {}),
      ...(empresaCodigo ? { 'x-empresa-codigo': empresaCodigo } : {}),
      ...(Number.isFinite(clienteDestinoId) && clienteDestinoId > 0
        ? { 'x-cliente-destino-id': String(clienteDestinoId) }
        : {}),
      ...(requestId ? { 'x-correlation-id': requestId } : {}),
      // Derived only from the server-validated workspace, never request headers/body.
      'x-finanzas-correspondencia-autorizar-excepcion': String(
        hasFinanzasWorkspaceAccess(contexto),
      ),
    };
  }

  private unwrap(response: any) {
    return response?.data?.data ?? response?.data;
  }



  private throwUpstreamHttpException(error: any): never {
    if (axios.isAxiosError(error) && error.response) {
      const status = error.response.status ?? 500;
      const payload = error.response.data;
      const upstreamError = payload?.error ?? payload;
      const upstreamDetails = upstreamError?.details ?? payload?.details ?? null;

      throw new HttpException(
        {
          message:
            upstreamError?.message ??
            payload?.message ??
            error.message ??
            'Error del microservicio documentos',
          code: upstreamError?.code ?? payload?.code ?? 'UPSTREAM_ERROR',
          details: upstreamDetails,
          upstream: payload ?? null,
        },
        status,
      );
    }

    throw error;
  }

  private asUnknownRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  }

  private readContextString(
    source: Record<string, unknown>,
    key: string,
  ): string | null {
    const value = source[key];

    return typeof value === 'string' && value.trim() ? value.trim() : null;
  }

  private getSistemaFromContext(payload: unknown): string | null {
    const context = this.asUnknownRecord(payload);

    if (!context) {
      return null;
    }

    const sistema = context.sistema;
    const sistemaRecord = this.asUnknownRecord(sistema);

    const direct =
      this.readContextString(context, 'sistemaCodigo') ??
      (typeof sistema === 'string'
        ? sistema
        : sistemaRecord
          ? this.readContextString(sistemaRecord, 'codigo')
          : null);

    const normalized = direct?.trim().toUpperCase() ?? '';
    return normalized || null;
  }

  private assertSecureUploadContext(contexto: unknown) {
    if (this.getSistemaFromContext(contexto) !== SECURE_UPLOAD.system) {
      throw new ForbiddenException(
        'La carga documental segura requiere el sistema DOCUMENTAL',
      );
    }

    this.assertAnyActionPermitida(
      contexto,
      [SECURE_UPLOAD.permission],
      'realizar carga documental segura',
    );

    const context = this.asUnknownRecord(contexto);

    if (!context) {
      throw new ForbiddenException('El token no contiene un contexto válido');
    }

    const empresaCodigo = this.getEmpresaFromContext(contexto);
    const clienteDestinoId = this.getClienteDestinoIdFromContext(contexto);

    const workspaceValue = context.workspaceId;
    const workspaceId =
      typeof workspaceValue === 'number'
        ? workspaceValue
        : typeof workspaceValue === 'string'
          ? Number(workspaceValue)
          : Number.NaN;

    const actorValue = context.sub;
    const actorId =
      typeof actorValue === 'string' || typeof actorValue === 'number'
        ? String(actorValue)
        : '';

    if (!empresaCodigo) {
      throw new ForbiddenException(
        'El token no tiene empresa de workspace válida',
      );
    }

    if (!clienteDestinoId) {
      throw new ForbiddenException(
        'El token no tiene cliente destino de workspace válido',
      );
    }

    if (!Number.isSafeInteger(workspaceId) || workspaceId <= 0) {
      throw new ForbiddenException('El token no tiene workspace válido');
    }

    if (!actorId.trim()) {
      throw new ForbiddenException('El token no tiene actor válido');
    }

    return {
      workspaceId,
      empresaCodigo,
      clienteDestinoId,
      actorId,
    };
  }

  private getClienteDestinoIdFromExpediente(
    expediente: unknown,
  ): number | null {
    const source = this.asUnknownRecord(expediente);

    if (!source) {
      return null;
    }

    const nested = this.asUnknownRecord(source.expediente);

    const value =
      source.cliente_destino_id ??
      source.clienteDestinoId ??
      nested?.cliente_destino_id ??
      nested?.clienteDestinoId;

    const parsed =
      typeof value === 'number'
        ? value
        : typeof value === 'string'
          ? Number(value)
          : Number.NaN;

    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }

  private async assertSecureUploadExpedienteScope(
    expedienteId: number,
    contexto: unknown,
    requestId?: string,
  ) {
    const secureContext = this.assertSecureUploadContext(contexto);

    const rawScope: unknown = await this.fetchExpedienteScope(
      String(expedienteId),
      requestId,
    );

    const scope = this.asUnknownRecord(rawScope);

    if (!scope) {
      throw new ForbiddenException(
        'No se pudo determinar el scope del expediente',
      );
    }

    const empresaValue = scope.empresa;
    const empresa = typeof empresaValue === 'string' ? empresaValue : null;

    this.assertEmpresaPermitida(
      contexto,
      empresa,
      `expediente ${expedienteId}`,
    );

    const expedienteClienteDestinoId = this.getClienteDestinoIdFromExpediente(
      scope.expediente,
    );

    if (
      !expedienteClienteDestinoId ||
      expedienteClienteDestinoId !== secureContext.clienteDestinoId
    ) {
      throw new ForbiddenException(
        'El expediente no pertenece al cliente destino del contexto activo',
      );
    }

    return secureContext;
  }

  private async proxy(params: {
    method: Method;
    path: string;
    authorization?: string;
    requestId?: string;
    query?: Record<string, any>;
    body?: unknown;
    headers?: Record<string, string>;
  }) {
    await this.validateAuthorization(params.authorization);

    try {
      const response = await axios.request({
        method: params.method,
        url: `${this.getBaseUrl()}${params.path}`,
        params: params.query,
        data: params.body,
        headers: {
          ...(params.headers ?? {}),
          ...this.buildForwardHeaders(
            params.authorization,
            params.requestId,
          ),
        },
      });

      return this.unwrap(response);
    } catch (error: any) {
      this.throwUpstreamHttpException(error);
    }
  }

  @ApiOperation({ summary: 'Listar documentos vía API Gateway' })
  @Get()
  async findAll(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Query() query: Record<string, string>,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    const scopedQuery = this.buildWorkspaceScopedDocumentosQuery(query, contexto);

    return this.proxy({
      method: 'GET',
      path: '/documentos',
      authorization,
      requestId,
      query: scopedQuery,
    });
  }


  @ApiOperation({ summary: 'Prevalidar carga guiada sin persistencia definitiva vía API Gateway' })
  @ApiConsumes('multipart/form-data')
  @Post('carga-guiada/prevalidar')
  @UseInterceptors(FileFieldsInterceptor([
    { name: 'file', maxCount: 1 },
    { name: 'archivo', maxCount: 1 },
  ]))
  async prevalidarCargaGuiada(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @UploadedFiles() files: Record<string, any[]>,
    @Body() body: Record<string, any>,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['documentos.subir'], 'prevalidar carga de documentos');
    await this.assertExpedientePermitido(
      body?.expedienteId,
      contexto,
      requestId,
    );
    const empresaContexto = this.getEmpresaFromContext(contexto);

    if (!empresaContexto) {
      throw new ForbiddenException('El token no tiene empresa de workspace válida');
    }

    const file = files?.file?.[0] ?? files?.archivo?.[0];

    if (!file?.buffer) {
      throw new Error('Archivo requerido en el campo file o archivo');
    }

    const form = new FormData();
    form.append('file', file.buffer, {
      filename: file.originalname,
      contentType: file.mimetype,
      knownLength: file.size,
    });

    for (const [key, value] of Object.entries(body ?? {})) {
      if (value === undefined || value === null) continue;
      if (['cliente', 'clienteAbreviatura', 'empresa', 'empresaCodigo'].includes(key)) {
        continue;
      }
      if (Array.isArray(value)) {
        value.forEach((item) => form.append(key, String(item)));
      } else {
        form.append(key, String(value));
      }
    }

    form.append('cliente', empresaContexto);
    form.append('clienteAbreviatura', empresaContexto);
    form.append('empresa', empresaContexto);
    form.append('empresaCodigo', empresaContexto);

    try {
      const response = await axios.request({
        method: 'POST',
        url: `${this.getBaseUrl()}/documentos/carga-guiada/prevalidar`,
        data: form,
        headers: {
          ...this.buildForwardHeaders(authorization, requestId),
          ...form.getHeaders(),
        },
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
      });

      return this.unwrap(response);
    } catch (error: any) {
      this.throwUpstreamHttpException(error);
    }
  }

  @ApiOperation({ summary: 'Carga guiada de archivo vía API Gateway' })
  @ApiConsumes('multipart/form-data')
  @Post('carga-guiada')
  @UseInterceptors(FileFieldsInterceptor([
    { name: 'file', maxCount: 1 },
    { name: 'archivo', maxCount: 1 },
  ]))
  async cargaGuiada(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @UploadedFiles() files: Record<string, any[]>,
    @Body() body: Record<string, any>,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['documentos.subir'], 'subir documentos');
    await this.assertExpedientePermitido(
      body?.expedienteId,
      contexto,
      requestId,
    );
    const secureContext = this.assertSecureUploadContext(contexto);
    const empresaContexto = this.getEmpresaFromContext(contexto);

    if (!empresaContexto) {
      throw new ForbiddenException('El token no tiene empresa de workspace válida');
    }

    const file = files?.file?.[0] ?? files?.archivo?.[0];

    if (!file?.buffer) {
      throw new Error('Archivo requerido en el campo file o archivo');
    }

    const form = new FormData();
    form.append('file', file.buffer, {
      filename: file.originalname,
      contentType: file.mimetype,
      knownLength: file.size,
    });
    form.append('archivo', file.buffer, {
      filename: file.originalname,
      contentType: file.mimetype,
      knownLength: file.size,
    });

    for (const [key, value] of Object.entries(body ?? {})) {
      if (value === undefined || value === null) continue;
      if (['cliente', 'clienteAbreviatura', 'empresa', 'empresaCodigo'].includes(key)) {
        continue;
      }
      if (Array.isArray(value)) {
        value.forEach((item) => form.append(key, String(item)));
      } else {
        form.append(key, String(value));
      }
    }

    form.append('cliente', empresaContexto);
    form.append('clienteAbreviatura', empresaContexto);
    form.append('empresa', empresaContexto);
    form.append('empresaCodigo', empresaContexto);

    try {
      const response = await axios.request({
        method: 'POST',
        url: `${this.getBaseUrl()}/documentos/carga-guiada`,
        data: form,
        headers: {
          ...this.buildForwardHeaders(authorization, requestId),
          'x-workspace-id':String(secureContext.workspaceId),'x-empresa-codigo':secureContext.empresaCodigo,
          'x-cliente-destino-id':String(secureContext.clienteDestinoId),'x-actor-id':secureContext.actorId,
          ...form.getHeaders(),
        },
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
      });

      return this.unwrap(response);
    } catch (error: any) {
      this.throwUpstreamHttpException(error);
    }
  }

  private async tmpHeaders(authorization: string | undefined, requestId: string | undefined, key?: string) {
    const context = this.assertSecureUploadContext(await this.validateAuthorization(authorization));
    return { authorization, 'x-request-id': requestId, 'x-correlation-id': requestId,
      'x-workspace-id': String(context.workspaceId), 'x-empresa-codigo': context.empresaCodigo,
      'x-cliente-destino-id': String(context.clienteDestinoId), 'x-actor-id': context.actorId,
      ...(key === undefined ? {} : { 'idempotency-key': validateIdempotencyKey(key) }) };
  }

  @Post('tmp')
  @UseInterceptors(AnyFilesInterceptor({ limits: { fileSize: SECURE_UPLOAD.fileSizeBytes, files: 1, fields: 1, fieldSize: 2048, parts: SECURE_UPLOAD.maxParts } }))
  async reservarTmp(@Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Headers('idempotency-key') key: string, @UploadedFiles() files: SecureUploadFile[], @Body() body: Record<string, unknown>) {
    const headers = await this.tmpHeaders(authorization, requestId, key);
    if (Object.keys(body ?? {}).some(k => k !== 'comprasFactura') || files?.length !== 1) throw new HttpException('TEMP requiere únicamente un archivo y contexto Compras opcional', 400);
    const file = validateSecureUploadFile(files[0]);
    const form = new FormData();
    form.append('archivo', file.buffer, { filename: file.originalname, contentType: file.mimetype, knownLength: file.size });
    if (body?.comprasFactura !== undefined) {
      let input: any;
      try { input = JSON.parse(String(body.comprasFactura)); } catch { throw new HttpException('Contexto Compras inválido', 400); }
      if (!input || Object.keys(input).some(k => !['expedienteId','documentoBaseId'].includes(k))) throw new HttpException('Contexto Compras inválido', 400);
      await this.comprasTmpScope(authorization, requestId, String(input.expedienteId), String(input.documentoBaseId));
      form.append('comprasFactura', JSON.stringify(input));
    }
    return this.tmpRequest('POST', '/documentos/tmp', { ...headers, ...form.getHeaders() }, form);
  }

  private async comprasTmpScope(authorization: string | undefined, requestId: string | undefined, e: string, d: string, confirm = false) {
    const expedienteId = this.tmpId(e), documentoBaseId = this.tmpId(d);
    const context = await this.validateAuthorization(authorization);
    if (!Array.isArray(context?.permisos?.menus) || !context.permisos.menus.includes('compras')) throw new ForbiddenException('TMP_COMPRAS_PERMISSION_REQUIRED');
    this.assertAnyActionPermitida(context, ['documentos.subir'], 'recuperar facturas TEMP de Compras');
    this.assertAnyActionPermitida(context, ['documentos.vincular_expediente'], 'vincular facturas TEMP');
    if (confirm) this.assertAnyActionPermitida(context, ['documentos.confirmar_ocr','ocr.confirmar'], 'confirmar factura TEMP');
    await this.assertExpedientePermitido(Number(expedienteId), context, requestId);
    await this.assertDocumentoPermitido(documentoBaseId, context, requestId);
    return `/documentos/tmp/compras-facturas/${expedienteId}/${documentoBaseId}`;
  }
  @Get('tmp/compras-facturas/:expedienteId/:documentoBaseId')
  async listarFacturasTmp(@Headers('authorization') auth: string | undefined, @Headers(REQUEST_ID_HEADER) req: string | undefined,
    @Param('expedienteId') e: string, @Param('documentoBaseId') d: string) {
    const path = await this.comprasTmpScope(auth, req, e, d);
    return this.tmpRequest('GET', path, await this.tmpHeaders(auth, req));
  }
  @Get('tmp/compras-facturas/:expedienteId/:documentoBaseId/:tempId')
  async recuperarFacturaTmp(@Headers('authorization') auth: string | undefined, @Headers(REQUEST_ID_HEADER) req: string | undefined,
    @Param('expedienteId') e: string, @Param('documentoBaseId') d: string, @Param('tempId') id: string) {
    const path = await this.comprasTmpScope(auth, req, e, d);
    return this.tmpRequest('GET', `${path}/${this.tmpId(id)}`, await this.tmpHeaders(auth, req));
  }
  @Get('tmp/compras-facturas/:expedienteId/:documentoBaseId/:tempId/preview-url')
  async previewFacturaTmp(@Headers('authorization') auth: string | undefined, @Headers(REQUEST_ID_HEADER) req: string | undefined,
    @Param('expedienteId') e: string, @Param('documentoBaseId') d: string, @Param('tempId') id: string) {
    const path = await this.comprasTmpScope(auth, req, e, d);
    return this.tmpRequest('GET', `${path}/${this.tmpId(id)}/preview-url`, await this.tmpHeaders(auth, req));
  }
  @Post('tmp/compras-facturas/:expedienteId/:documentoBaseId/:tempId/promover')
  async confirmarFacturaTmp(@Headers('authorization') auth: string | undefined, @Headers(REQUEST_ID_HEADER) req: string | undefined,
    @Param('expedienteId') e: string, @Param('documentoBaseId') d: string, @Param('tempId') id: string, @Body() body: Record<string,unknown>) {
    const path = await this.comprasTmpScope(auth, req, e, d, true);
    return this.tmpRequest('POST', `${path}/${this.tmpId(id)}/promover`, await this.tmpHeaders(auth, req), body);
  }

  @Get('tmp/:tempId')
  async consultarTmp(@Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined, @Param('tempId') id: string) {
    const headers = await this.tmpHeaders(authorization, requestId);
    return this.tmpRequest('GET', `/documentos/tmp/${this.tmpId(id)}`, headers);
  }

  @Get('tmp/:tempId/preview-url')
  async obtenerPreviewTmp(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('tempId') id: string,
  ) {
    const headers = await this.tmpHeaders(authorization, requestId);
    return this.tmpRequest(
      'GET',
      `/documentos/tmp/${this.tmpId(id)}/preview-url`,
      headers,
    );
  }

  @Post('tmp/:tempId/promover')
  async promoverTmp(@Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined, @Headers('idempotency-key') key: string,
    @Param('tempId') id: string, @Body() body: Record<string, unknown>) {
    const headers = await this.tmpHeaders(authorization, requestId, key);
    const input = body?.confirmacionDocumental ?? body?.borradorDocumental;
    if (input != null) {
      const context = await this.validateAuthorization(authorization);
      this.assertAnyActionPermitida(context, ['documentos.confirmar_ocr','ocr.confirmar'], 'confirmar documento TEMP');
      this.assertAnyActionPermitida(context, ['documentos.vincular_expediente'], 'vincular documento TEMP');
      await this.assertExpedientePermitido((input as any).expedienteId, context, requestId);
      if ((input as any).documentoBaseId != null)
        await this.assertDocumentoPermitido(String((input as any).documentoBaseId), context, requestId);
    }
    return this.tmpRequest('POST', `/documentos/tmp/${this.tmpId(id)}/promover`, headers, body);
  }

  @Post('tmp/:tempId/procesar-ocr')
  async procesarOcrTmp(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Headers('idempotency-key') key: string,
    @Param('tempId') id: string,
    @Body() body: { tipoEsperado?: unknown },
  ) {
    const headers = await this.tmpHeaders(authorization, requestId, key);
    return this.tmpRequest(
      'POST',
      `/documentos/tmp/${this.tmpId(id)}/procesar-ocr`,
      headers,
      body,
    );
  }

  @Post('tmp/:tempId/materializar-factura-op')
  async materializarFacturaOpTmp(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Headers('idempotency-key') key: string,
    @Param('tempId') id: string,
    @Body() body: { metadata?: Record<string, unknown> },
  ) {
    const headers = await this.tmpHeaders(authorization, requestId, key);
    return this.tmpRequest(
      'POST',
      `/documentos/tmp/${this.tmpId(id)}/materializar-factura-op`,
      headers,
      body,
    );
  }

  @Post('tmp/:tempId/materializar-recibo-honorario-op')
  async materializarReciboHonorarioOpTmp(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Headers('idempotency-key') key: string,
    @Param('tempId') id: string,
    @Body() body: { metadata?: Record<string, unknown> },
  ) {
    const headers = await this.tmpHeaders(authorization, requestId, key);
    return this.tmpRequest(
      'POST',
      `/documentos/tmp/${this.tmpId(id)}/materializar-recibo-honorario-op`,
      headers,
      body,
    );
  }

  @Post('tmp/:tempId/regularizacion-op')
  async vincularRegularizacionOpTmp(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Headers('idempotency-key') key: string,
    @Param('tempId') id: string,
    @Body() body: { ordenPagoId?: unknown; tipoRegularizador?: unknown },
  ) {
    const headers = await this.tmpHeaders(authorization, requestId, key);
    const tempId = this.tmpId(id);
    const ordenPagoId = this.tmpOrdenPagoId(body?.ordenPagoId);
    const tipoRegularizador = this.tmpTipoRegularizador(
      body?.tipoRegularizador,
    );

    return this.tmpRequest(
      'POST',
      `/documentos/tmp/${tempId}/regularizacion-op`,
      headers,
      { ordenPagoId, tipoRegularizador },
    );
  }

  @Get('tmp/regularizacion-op/:ordenPagoId/:tipoRegularizador')
  async recoverRegularizacionOpTmp(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('ordenPagoId') ordenPagoIdRaw: string,
    @Param('tipoRegularizador') tipoRegularizadorRaw: string,
  ) {
    const headers = await this.tmpHeaders(authorization, requestId);
    const ordenPagoId = this.tmpOrdenPagoId(ordenPagoIdRaw);
    const tipoRegularizador = this.tmpTipoRegularizador(
      tipoRegularizadorRaw,
    );

    return this.tmpRequest(
      'GET',
      `/documentos/tmp/regularizacion-op/${ordenPagoId}/${tipoRegularizador}`,
      headers,
    );
  }

  @Post('tmp/:tempId/regularizacion-op/reemplazar')
  @UseInterceptors(
    AnyFilesInterceptor({
      limits: {
        fileSize: SECURE_UPLOAD.fileSizeBytes,
        files: 1,
        fields: 2,
        parts: SECURE_UPLOAD.maxParts,
      },
    }),
  )
  async reemplazarRegularizacionOpTmp(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Headers('idempotency-key') key: string,
    @Param('tempId') id: string,
    @UploadedFiles() files: SecureUploadFile[],
    @Body() body: Record<string, unknown>,
  ) {
    const headers = await this.tmpHeaders(authorization, requestId, key);
    const tempId = this.tmpId(id);

    if (
      !body ||
      Object.keys(body).some(
        k => !['ordenPagoId', 'tipoRegularizador'].includes(k),
      ) ||
      files?.length !== 1
    ) {
      throw new HttpException(
        'TEMP reemplazo regularización OP inválido',
        400,
      );
    }

    const ordenPagoId = this.tmpOrdenPagoId(body.ordenPagoId);
    const tipoRegularizador = this.tmpTipoRegularizador(
      body.tipoRegularizador,
    );
    const file = validateSecureUploadFile(files[0]);

    const form = new FormData();
    form.append('ordenPagoId', String(ordenPagoId));
    form.append('tipoRegularizador', tipoRegularizador);
    form.append('archivo', file.buffer, {
      filename: file.originalname,
      contentType: file.mimetype,
      knownLength: file.size,
    });

    return this.tmpRequest(
      'POST',
      `/documentos/tmp/${tempId}/regularizacion-op/reemplazar`,
      { ...headers, ...form.getHeaders() },
      form,
    );
  }

  private tmpOrdenPagoId(value: unknown) {
    const raw = String(value ?? '').trim();
    const parsed = Number(raw);

    if (
      !/^\d+$/.test(raw) ||
      !Number.isSafeInteger(parsed) ||
      parsed <= 0
    ) {
      throw new HttpException('ordenPagoId inválido', 400);
    }

    return parsed;
  }

  private tmpTipoRegularizador(value: unknown) {
    const tipo = String(value ?? '').trim().toUpperCase();

    if (!['FACTURA', 'RECIBO_HONORARIO'].includes(tipo)) {
      throw new HttpException('tipoRegularizador inválido', 400);
    }

    return tipo;
  }

  private tmpId(id: string) {
    if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) <= 0) throw new HttpException('tempId inválido', 400);
    return id;
  }
  private async tmpRequest(method: Method, path: string, headers: Record<string, string | undefined>, data?: unknown) {
    try {
      const result = await axios.request({ method, url: `${this.getBaseUrl()}${path}`, headers, data,
        timeout: SECURE_UPLOAD.timeoutMs, maxBodyLength: SECURE_UPLOAD.multipartTotalBytes });
      return result.data?.data ?? result.data;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response) {
        const upstream = error.response.data?.error ?? error.response.data;
        // The global ms-documentos filter wraps the domain exception in details
        // and uses CONFLICT as the outer code. Normalize before authorization.
        const domainCodes = ['FACTURA_TEMP_DOCUMENT_DUPLICATE', 'RECIBO_HONORARIO_TEMP_DOCUMENT_DUPLICATE', 'FACTURA_TEMP_ALREADY_RESERVED', 'RECIBO_HONORARIO_TEMP_ALREADY_RESERVED'];
        const domainCode = [upstream?.code, upstream?.message].find(value => domainCodes.includes(value));
        const nested = upstream?.details;
        const domain = nested && typeof nested === 'object' &&
          (nested.code === domainCode || nested.message === domainCode) ? nested : upstream;
        if (error.response.status === 409 && (domainCode === 'FACTURA_TEMP_ALREADY_RESERVED' || domainCode === 'RECIBO_HONORARIO_TEMP_ALREADY_RESERVED')) {
          throw new HttpException({ code: domainCode, message: domainCode, details: null }, 409);
        }
        if (error.response.status === 409 && (domainCode === 'FACTURA_TEMP_DOCUMENT_DUPLICATE' || domainCode === 'RECIBO_HONORARIO_TEMP_DOCUMENT_DUPLICATE')) {
          const candidate = domain.details?.duplicateCandidateId;
          let details: { documentoId: number; authorized: true; origin?: { type: string; number: string; ordenPagoId?: number; expedienteId?: number; grupoFacturaId?: number } } | null = null;
          if (typeof candidate === 'number' && Number.isSafeInteger(candidate) && candidate > 0) {
            try {
              const context = await this.validateAuthorization(headers.authorization);
              await this.assertDocumentoPermitido(String(candidate), context, headers['x-request-id']);
              details = { documentoId: candidate, authorized: true };
              const origin = domain.details?.duplicateOrigin;
              const menus = context?.permisos?.menus ?? context?.permissions?.menus ?? [];
              const validId = (id: unknown) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
              if (Array.isArray(menus) && menus.includes('finanzas') && typeof origin?.number === 'string' && origin.number.trim() &&
                  validId(origin.obligationDocumentId) && validId(origin.groupId)) {
                try {
                  await this.assertDocumentoPermitido(String(origin.obligationDocumentId), context, headers['x-request-id']);
                  if (origin.type === 'OP' && validId(origin.ordenPagoId) && validId(origin.associationId)) {
                    details.origin = { type: 'OP', number: origin.number.trim(), ordenPagoId: origin.ordenPagoId };
                  } else if (['OC', 'OS'].includes(origin.type) && origin.linkKind === 'FACTURA_FUNDADORA' && validId(origin.expedienteId)) {
                    await this.assertExpedientePermitido(origin.expedienteId, context, headers['x-request-id']);
                    details.origin = { type: origin.type, number: origin.number.trim(), expedienteId: origin.expedienteId, grupoFacturaId: origin.groupId };
                  }
                } catch { /* Keep the authorized document, never disclose an unauthorized origin. */ }
              }
            } catch { /* Fail closed: retain conflict without disclosing the identifier. */ }
          }
          throw new HttpException({ code: domainCode, message: domainCode, details }, 409);
        }
        throw new HttpException(upstream, error.response.status);
      }
      throw new HttpException('Servicio TEMP no disponible', 502);
    }
  }

  @ApiOperation({ summary: 'Carga documental segura vía API Gateway' })
  @ApiConsumes('multipart/form-data')
  @Post('carga-segura')
  @UseInterceptors(
    AnyFilesInterceptor({
      limits: {
        fileSize: SECURE_UPLOAD.fileSizeBytes,
        files: 1,
        fields: SECURE_UPLOAD.maxFields,
        parts: SECURE_UPLOAD.maxParts,
        fieldSize: SECURE_UPLOAD.maxFieldSizeBytes,
      },
    }),
  )
  async cargaSegura(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Headers('idempotency-key')
    idempotencyKeyHeader: string | string[] | undefined,
    @UploadedFiles() files: SecureUploadFile[],
    @Body() body: Record<string, unknown>,
    @Res({ passthrough: true }) response: Response,
  ) {
    const contexto: unknown = await this.validateAuthorization(authorization);
    const validatedBody = validateSecureUploadBody(body ?? {});
    const idempotencyKey = validateIdempotencyKey(idempotencyKeyHeader);

    if (!Array.isArray(files) || files.length !== 1) {
      throw new HttpException(
        {
          code: 'CARGA_SEGURA_SOLICITUD_INVALIDA',
          message: 'Debe enviarse exactamente un archivo',
          details: null,
        },
        422,
      );
    }

    const file = validateSecureUploadFile(files[0]);
    const secureContext = await this.assertSecureUploadExpedienteScope(
      validatedBody.expedienteId,
      contexto,
      requestId,
    );

    const form = new FormData();

    form.append('archivo', file.buffer, {
      filename: file.originalname,
      contentType: file.mimetype,
      knownLength: file.size,
    });
    form.append('expedienteId', String(validatedBody.expedienteId));

    if (validatedBody.documentoBaseId !== null) {
      form.append('documentoBaseId', String(validatedBody.documentoBaseId));
    }

    if (validatedBody.grupoFacturaId !== null) {
      form.append('grupoFacturaId', String(validatedBody.grupoFacturaId));
    }
    for (const field of ['guiaDocumentoId','recepcionIntencion','aperturaClave'] as const) {
      if (validatedBody[field] != null) form.append(field,String(validatedBody[field]));
    }
    form.append('tipoDocumental', validatedBody.tipoDocumental);

    if (validatedBody.tipoRelacion) {
      form.append('tipoRelacion', validatedBody.tipoRelacion);
    }

    form.append('esPrincipal', String(validatedBody.esPrincipal));
    form.append('canalIngreso', validatedBody.canalIngreso);

    if (validatedBody.metadata) {
      form.append('metadata', JSON.stringify(validatedBody.metadata));
    }

    try {
      const upstreamResponse = await axios.request<unknown>({
        method: 'POST',
        url: `${this.getBaseUrl()}/documentos/carga-segura`,
        data: form,
        headers: {
          ...form.getHeaders(),
          ...(authorization ? { authorization } : {}),
          'idempotency-key': idempotencyKey,
          ...(requestId ? { [REQUEST_ID_HEADER]: requestId } : {}),
          ...(requestId ? { 'x-correlation-id': requestId } : {}),
          'x-workspace-id': String(secureContext.workspaceId),
          'x-empresa-codigo': secureContext.empresaCodigo,
          'x-cliente-destino-id': String(secureContext.clienteDestinoId),
          'x-actor-id': secureContext.actorId,
        },
        timeout: SECURE_UPLOAD.timeoutMs,
        maxBodyLength: SECURE_UPLOAD.multipartTotalBytes,
        maxContentLength: SECURE_UPLOAD.multipartTotalBytes,
      });

      const mapped = mapSecureUploadSuccess(upstreamResponse.data);

      response.status(mapped.status);
      return mapped.data;
    } catch (error: unknown) {
      throwSecureUploadError(error);
    }
  }

  @ApiOperation({ summary: 'Procesar OCR de archivo vía API Gateway' })
  @Post('archivos/:archivoId/procesar-ocr')
  async procesarOcrArchivo(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('archivoId') archivoId: string,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['documentos.validar', 'ocr.procesar'], 'procesar OCR');
    await this.assertArchivoPermitido(archivoId, contexto, requestId);

    return this.proxy({
      method: 'POST',
      path: `/documentos/archivos/${archivoId}/procesar-ocr`,
      authorization,
      requestId,
      body,
    });
  }

  @ApiOperation({ summary: 'Editar resultado OCR vía API Gateway' })
  @Put('ocr-resultados/:id/editar')
  async editarOcrResultadoPut(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['documentos.editar_ocr'], 'editar resultados OCR');
    await this.assertOcrPermitido(id, contexto, requestId);

    return this.proxy({
      method: 'PUT',
      path: `/documentos/ocr-resultados/${id}/editar`,
      authorization,
      requestId,
      body,
    });
  }

  @Patch('ocr-resultados/:id/editar')
  async editarOcrResultadoPatch(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['documentos.editar_ocr'], 'editar resultados OCR');
    await this.assertOcrPermitido(id, contexto, requestId);

    return this.proxy({
      method: 'PATCH',
      path: `/documentos/ocr-resultados/${id}/editar`,
      authorization,
      requestId,
      body,
    });
  }

  @ApiOperation({ summary: 'Confirmar resultado OCR vía API Gateway' })
  @Post('ocr-resultados/:id/confirmar')
  async confirmarOcrResultado(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['documentos.confirmar_ocr', 'ocr.confirmar'], 'confirmar resultados OCR');
    await this.assertOcrPermitido(id, contexto, requestId);

    return this.proxy({
      method: 'POST',
      path: `/documentos/ocr-resultados/${id}/confirmar`,
      authorization,
      requestId,
      body,
    });
  }

  @ApiOperation({ summary: 'Confirmar OCR con expediente de forma transaccional vía API Gateway' })
  @Post('ocr-resultados/:id/confirmar-con-expediente')
  async confirmarOcrResultadoConExpediente(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['documentos.confirmar_ocr', 'ocr.confirmar'], 'confirmar resultados OCR');
    this.assertAnyActionPermitida(contexto, ['documentos.vincular_expediente'], 'vincular documentos a expedientes');
    await this.assertOcrPermitido(id, contexto, requestId);
    await this.assertExpedientePermitido((body as any)?.expedienteId, contexto, requestId);

    return this.proxy({
      method: 'POST',
      path: `/documentos/ocr-resultados/${id}/confirmar-con-expediente`,
      authorization,
      requestId,
      body,
      headers: this.buildAuditForwardHeaders(
        authorization,
        requestId,
        contexto,
      ),
    });
  }

  @ApiOperation({ summary: 'Confirmar factura manual sobre archivo persistido vía API Gateway' })
  @Post(':documentoId/archivos/:archivoId/confirmar-factura-manual')
  async confirmarFacturaManualConExpediente(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('documentoId') documentoId: string,
    @Param('archivoId') archivoId: string,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);

    this.assertAnyActionPermitida(
      contexto,
      ['documentos.confirmar_ocr', 'ocr.confirmar'],
      'confirmar documentos',
    );
    this.assertAnyActionPermitida(
      contexto,
      ['documentos.vincular_expediente'],
      'vincular documentos a expedientes',
    );

    await this.assertDocumentoPermitido(
      documentoId,
      contexto,
      requestId,
    );
    await this.assertExpedientePermitido(
      (body as any)?.expedienteId,
      contexto,
      requestId,
    );

    return this.proxy({
      method: 'POST',
      path: `/documentos/${documentoId}/archivos/${archivoId}/confirmar-factura-manual`,
      authorization,
      requestId,
      body,
      headers: this.buildAuditForwardHeaders(
        authorization,
        requestId,
        contexto,
      ),
    });
  }

  @ApiOperation({ summary: 'Rechazar resultado OCR vía API Gateway' })
  @Post('ocr-resultados/:id/rechazar')
  async rechazarOcrResultado(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['documentos.rechazar_ocr', 'ocr.rechazar'], 'rechazar resultados OCR');
    await this.assertOcrPermitido(id, contexto, requestId);

    return this.proxy({
      method: 'POST',
      path: `/documentos/ocr-resultados/${id}/rechazar`,
      authorization,
      requestId,
      body,
    });
  }

  @ApiOperation({ summary: 'Resumen general de documentos vía API Gateway' })
  @Get('resumen')
  getResumen(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
  ) {
    return this.proxy({
      method: 'GET',
      path: '/documentos/resumen',
      authorization,
      requestId,
    });
  }

  @ApiOperation({ summary: 'Listar tipos documentales vía API Gateway' })
  @Get('tipos')
  getTipos(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
  ) {
    return this.proxy({
      method: 'GET',
      path: '/documentos/tipos',
      authorization,
      requestId,
    });
  }

  @ApiOperation({ summary: 'Listar clientes destino vía API Gateway' })
  @Get('clientes-destino')
  getClientesDestino(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
  ) {
    return this.proxy({
      method: 'GET',
      path: '/documentos/clientes-destino',
      authorization,
      requestId,
    });
  }

  @ApiOperation({ summary: 'Buscar proveedores vía API Gateway' })
  @Get('proveedores')
  getProveedores(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Query() query: Record<string, string>,
  ) {
    return this.proxy({
      method: 'GET',
      path: '/documentos/proveedores',
      authorization,
      requestId,
      query,
    });
  }

  @ApiOperation({ summary: 'Mantenimiento de proveedores - listar' })
  @Get('proveedores/mantenimiento')
  async findProveedoresMantenimiento(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Query() query: Record<string, string>,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(
      contexto,
      ['proveedores.ver'],
      'consultar el mantenimiento de proveedores',
    );

    return this.proxy({
      method: 'GET',
      path: '/documentos/proveedores/mantenimiento',
      authorization,
      requestId,
      query,
    });
  }

  @ApiOperation({ summary: 'Mantenimiento de proveedores - detalle' })
  @Get('proveedores/mantenimiento/:id')
  async findProveedorMantenimientoById(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(
      contexto,
      ['proveedores.ver'],
      'consultar el mantenimiento de proveedores',
    );

    return this.proxy({
      method: 'GET',
      path: `/documentos/proveedores/mantenimiento/${id}`,
      authorization,
      requestId,
    });
  }

  @ApiOperation({ summary: 'Mantenimiento de proveedores - crear' })
  @Post('proveedores/mantenimiento')
  async createProveedorMantenimiento(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(
      contexto,
      ['proveedores.crear'],
      'crear proveedores',
    );

    return this.proxy({
      method: 'POST',
      path: '/documentos/proveedores/mantenimiento',
      authorization,
      requestId,
      body,
    });
  }

  @ApiOperation({ summary: 'Mantenimiento de proveedores - actualizar' })
  @Patch('proveedores/mantenimiento/:id')
  async updateProveedorMantenimiento(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(
      contexto,
      ['proveedores.editar'],
      'editar proveedores',
    );

    return this.proxy({
      method: 'PATCH',
      path: `/documentos/proveedores/mantenimiento/${id}`,
      authorization,
      requestId,
      body,
    });
  }

  @ApiOperation({ summary: 'Listar resultados OCR vía API Gateway' })
  @Get('ocr-resultados')
  async findOcrResultados(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Query() query: Record<string, string>,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    const scopedQuery = this.buildWorkspaceScopedDocumentosQuery(query, contexto);

    return this.proxy({
      method: 'GET',
      path: '/documentos/ocr-resultados',
      authorization,
      requestId,
      query: scopedQuery,
    });
  }

  @ApiOperation({ summary: 'Obtener resultado OCR por ID vía API Gateway' })
  @Get('ocr-resultados/:id')
  async findOcrResultadoById(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    await this.assertOcrPermitido(id, contexto, requestId);

    return this.proxy({
      method: 'GET',
      path: `/documentos/ocr-resultados/${id}`,
      authorization,
      requestId,
    });
  }

  @ApiOperation({ summary: 'Crear expediente desde OCR vía API Gateway' })
  @Post('ocr-resultados/:id/crear-expediente')
  async crearExpedienteDesdeOcr(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['documentos.vincular_expediente'], 'crear expedientes desde OCR');
    await this.assertOcrPermitido(id, contexto, requestId);
    const scopedBody = this.buildWorkspaceScopedOcrExpedienteBody(body, contexto);

    return this.proxy({
      method: 'POST',
      path: `/documentos/ocr-resultados/${id}/crear-expediente`,
      authorization,
      requestId,
      body: scopedBody,
    });
  }

  @ApiOperation({ summary: 'Sugerir expediente para OCR vía API Gateway' })
  @Post('ocr-resultados/:id/sugerir-expediente')
  async sugerirExpedienteParaOcr(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['documentos.validar', 'documentos.vincular_expediente'], 'sugerir expedientes');
    await this.assertOcrPermitido(id, contexto, requestId);

    return this.proxy({
      method: 'POST',
      path: `/documentos/ocr-resultados/${id}/sugerir-expediente`,
      authorization,
      requestId,
      body,
    });
  }

  @ApiOperation({ summary: 'Vincular OCR a expediente vía API Gateway' })
  @Post('ocr-resultados/:id/vincular-expediente')
  async vincularOcrAExpediente(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['documentos.vincular_expediente'], 'vincular documentos a expedientes');
    await this.assertOcrPermitido(id, contexto, requestId);
    await this.assertExpedientePermitido((body as any)?.expedienteId, contexto, requestId);

    return this.proxy({
      method: 'POST',
      path: `/documentos/ocr-resultados/${id}/vincular-expediente`,
      authorization,
      requestId,
      body,
    });
  }

  @ApiOperation({ summary: 'Listar eventos documentales de un documento vía API Gateway' })
  @Get(':id/eventos')
  async findDocumentoEventos(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    await this.assertDocumentoPermitido(id, contexto, requestId);

    return this.proxy({
      method: 'GET',
      path: `/documentos/${id}/eventos`,
      authorization,
      requestId,
    });
  }

  @ApiOperation({ summary: 'Listar versiones/archivos físicos de un documento lógico vía API Gateway' })
  @Get(':id/archivos')
  async findArchivosByDocumentoId(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
    @Query('operacionesVersion') operations?: string,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    await this.assertDocumentoPermitido(id, contexto, requestId);

    if (operations === 'true') this.assertAnyActionPermitida(contexto,['documentos.subir'],'recuperar candidata');
    return this.proxy({
      method: 'GET',
      headers:operations === 'true' ? this.buildAuditForwardHeaders(authorization,requestId,contexto) : undefined,
      path: `/documentos/${id}/archivos${operations === 'true' ? '?operacionesVersion=true' : ''}`,
      authorization,
      requestId,
    });
  }

  @ApiOperation({ summary: 'Subir nueva versión física de un documento vía API Gateway' })
  @ApiConsumes('multipart/form-data')
  @Post(':documentoId/archivos/subir-version')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'file', maxCount: 1 },
      { name: 'archivo', maxCount: 1 },
    ]),
  )
  async subirVersionArchivo(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('documentoId') documentoId: string,
    @UploadedFiles() files: Record<string, any[]>,
    @Body() body: Record<string, any>,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(
      contexto,
      ['documentos.subir'],
      'subir versiones de documentos',
    );
    await this.assertDocumentoPermitido(documentoId, contexto, requestId);

    const empresaContexto = this.getEmpresaFromContext(contexto);

    if (!empresaContexto) {
      throw new ForbiddenException(
        'El token no tiene empresa de workspace válida',
      );
    }

    const file = files?.file?.[0] ?? files?.archivo?.[0];

    if (!file?.buffer && body?.recuperar !== true && body?.recuperar !== 'true') {
      throw new Error('Archivo requerido en el campo file o archivo');
    }

    const form = new FormData();
    if (file?.buffer) form.append('file', file.buffer, {
      filename: file.originalname,
      contentType: file.mimetype,
      knownLength: file.size,
    });

    const forbiddenTenantFields = new Set([
      'cliente',
      'clienteAbreviatura',
      'empresa',
      'empresaCodigo',
      'clienteDestinoId',
      'workspaceId',
    ]);

    for (const [key, value] of Object.entries(body ?? {})) {
      if (value === undefined || value === null) continue;
      if (forbiddenTenantFields.has(key)) continue;

      if (Array.isArray(value)) {
        value.forEach((item) => form.append(key, String(item)));
      } else {
        form.append(key, String(value));
      }
    }

    form.append('empresaCodigo', empresaContexto);

    try {
      const response = await axios.request({
        method: 'POST',
        url: `${this.getBaseUrl()}/documentos/${documentoId}/archivos/subir-version`,
        data: form,
        headers: {
          ...this.buildAuditForwardHeaders(
            authorization,
            requestId,
            contexto,
          ),
          ...form.getHeaders(),
        },
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
      });

      return this.unwrap(response);
    } catch (error: any) {
      this.throwUpstreamHttpException(error);
    }
  }

  @ApiOperation({ summary: 'Agregar archivo existente como versión de un documento lógico vía API Gateway' })
  @Get('recuperacion-almacen')
  async listarRecuperacionAlmacen(@Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined, @Query() query: Record<string, string>) {
    const contexto = await this.validateAuthorization(authorization);
    await this.assertExpedientePermitido(query.expedienteId, contexto, requestId);
    return this.proxy({ method: 'GET', path: '/documentos/recuperacion-almacen', authorization, requestId, query });
  }

  @Post('recuperacion-almacen/:documentoId/archivos/:archivoId/confirmar')
  async confirmarRecuperacionAlmacen(@Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('documentoId') documentoId: string, @Param('archivoId') archivoId: string, @Body() body: unknown) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['documentos.confirmar_ocr', 'ocr.confirmar'], 'confirmar documento recuperado');
    this.assertAnyActionPermitida(contexto, ['documentos.vincular_expediente'], 'vincular documento recuperado');
    await this.assertExpedientePermitido((body as any)?.contexto?.expedienteId, contexto, requestId);
    await this.assertDocumentoPermitido(documentoId, contexto, requestId);
    await this.assertArchivoPermitido(archivoId, contexto, requestId);
    return this.proxy({ method: 'POST', path: `/documentos/recuperacion-almacen/${documentoId}/archivos/${archivoId}/confirmar`, authorization, requestId, body });
  }

  @Post(':documentoId/archivos/:archivoId/agregar-version')
  async agregarArchivoComoVersion(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('documentoId') documentoId: string,
    @Param('archivoId') archivoId: string,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['documentos.vincular_expediente'], 'agregar versiones de archivo');
    await this.assertDocumentoPermitido(documentoId, contexto, requestId);
    await this.assertArchivoPermitido(archivoId, contexto, requestId);

    return this.proxy({
      method: 'POST',
      path: `/documentos/${documentoId}/archivos/${archivoId}/agregar-version`,
      authorization,
      requestId,
      body,
    });
  }

  @ApiOperation({ summary: 'Crear relación documental vía API Gateway' })
  @Post('relaciones')
  async createDocumentoRelacion(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['documentos.vincular_expediente'], 'crear relaciones documentales');
    const relacion = body as any;

    await this.assertDocumentoPermitido(relacion?.documentoOrigenId, contexto, requestId);
    await this.assertDocumentoPermitido(relacion?.documentoDestinoId, contexto, requestId);

    return this.proxy({
      method: 'POST',
      path: '/documentos/relaciones',
      authorization,
      requestId,
      body,
    });
  }

  @ApiOperation({ summary: 'Listar relaciones de documento vía API Gateway' })
  @Get(':id/relaciones')
  async findDocumentoRelaciones(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    await this.assertDocumentoPermitido(id, contexto, requestId);

    return this.proxy({
      method: 'GET',
      path: `/documentos/${id}/relaciones`,
      authorization,
      requestId,
    });
  }

  @ApiOperation({ summary: 'Crear alerta de documento vía API Gateway' })
  @Post(':id/alertas')
  async createDocumentoAlerta(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['alertas.crear'], 'crear alertas');
    await this.assertDocumentoPermitido(id, contexto, requestId);

    return this.proxy({
      method: 'POST',
      path: `/documentos/${id}/alertas`,
      authorization,
      requestId,
      body,
    });
  }

  @ApiOperation({ summary: 'Listar alertas de documento vía API Gateway' })
  @Get(':id/alertas')
  async findDocumentoAlertas(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    await this.assertDocumentoPermitido(id, contexto, requestId);

    return this.proxy({
      method: 'GET',
      path: `/documentos/${id}/alertas`,
      authorization,
      requestId,
    });
  }

  @ApiOperation({ summary: 'Resolver alerta de documento vía API Gateway' })
  @Patch(':documentoId/alertas/:alertaId/resolver')
  async resolverDocumentoAlerta(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('documentoId') documentoId: string,
    @Param('alertaId') alertaId: string,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['alertas.resolver'], 'resolver alertas');
    await this.assertDocumentoPermitido(documentoId, contexto, requestId);

    return this.proxy({
      method: 'PATCH',
      path: `/documentos/${documentoId}/alertas/${alertaId}/resolver`,
      authorization,
      requestId,
      body,
    });
  }

  @Get('archivado/expedientes/:expedienteId')
  async resumenArchivado(@Param('expedienteId') id: string, @Headers('authorization') auth?: string,
    @Headers(REQUEST_ID_HEADER) requestId?: string) {
    const contexto = await this.validateAuthorization(auth);
    await this.assertSecureUploadExpedienteScope(Number(id), contexto, requestId);
    return this.proxy({method:'GET',path:`/documentos/archivado/expedientes/${Number(id)}`,authorization:auth,requestId});
  }

  @Post('archivado/expedientes/:expedienteId/regularizar')
  async regularizarArchivado(@Param('expedienteId') id: string, @Headers('authorization') auth?: string,
    @Headers(REQUEST_ID_HEADER) requestId?: string) {
    const contexto = await this.validateAuthorization(auth);
    this.assertAnyActionPermitida(contexto, ['documentos.confirmar_ocr', 'ocr.confirmar'], 'regularizar archivado');
    await this.assertSecureUploadExpedienteScope(Number(id), contexto, requestId);
    return this.proxy({method:'POST',path:`/documentos/archivado/expedientes/${Number(id)}/regularizar`,authorization:auth,requestId});
  }

  @Post('archivado/expedientes/:expedienteId/distribuciones/:distribucionId/procesar')
  async procesarDistribucionArchivado(@Param('expedienteId') id:string,@Param('distribucionId') distribucionId:string,
    @Headers('authorization') auth?:string,@Headers(REQUEST_ID_HEADER) requestId?:string){
    const contexto=await this.validateAuthorization(auth);
    this.assertAnyActionPermitida(contexto,['documentos.confirmar_ocr','ocr.confirmar'],'procesar distribución documental');
    await this.assertSecureUploadExpedienteScope(Number(id),contexto,requestId);
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(distribucionId))
      throw new BadRequestException('NM_DISTRIBUCION_ID_INVALIDO');
    return this.proxy({method:'POST',path:`/documentos/archivado/expedientes/${Number(id)}/distribuciones/${distribucionId}/procesar`,authorization:auth,requestId});
  }

  // A short-lived purpose-bound capability is validated by MS Documentos, as with signed R2 previews.
  @Get('archivado/preview/:archivoId')
  async previewArchivado(@Param('archivoId') id: string, @Query('ticket') ticket: string, @Res() response: Response) {
    if (!/^[1-9]\d*$/.test(id) || typeof ticket !== 'string' || ticket.length > 2048) throw new UnauthorizedException('ARCHIVADO_PREVIEW_INVALID');
    try {
      const upstream = await axios.get(`${this.getBaseUrl()}/documentos/archivado/preview/${id}`,
        {params:{ticket},responseType:'arraybuffer',timeout:30000,maxRedirects:0,maxContentLength:52428800});
      const mime=String(upstream.headers['content-type']??'').split(';')[0].trim().toLowerCase();
      const extension=new Map([['application/pdf','pdf'],['image/png','png'],['image/jpeg','jpg']]).get(mime);
      if(!extension)throw new Error('ARCHIVADO_FORMATO_NO_ADMITIDO');
      // Endpoint-only embedding allowlist approved by PO; never derive it from Origin/Referer
      // or R2_NAS_PUBLIC_GATEWAY_ALLOWED_ORIGINS (which validates generated API URLs).
      const frameAncestors=process.env.NODE_ENV==='production'
        ? 'https://bbtecnologia.com'
        : process.env.NODE_ENV==='development'?"'self' http://localhost:3005":undefined;
      if(frameAncestors){
        const csp=response.getHeader('Content-Security-Policy');
        if(typeof csp==='string'&&/(?:^|;)\s*frame-ancestors\s+[^;]+/i.test(csp)){
          response.setHeader('Content-Security-Policy',csp.replace(
            /(^|;)\s*frame-ancestors\s+[^;]+/i,(_match,prefix)=>`${prefix}frame-ancestors ${frameAncestors}`));
          response.removeHeader('X-Frame-Options');
        }
      }
      response.set({'Content-Type':mime,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',
        'X-Content-Type-Options':'nosniff','Content-Disposition':`inline; filename="documento.${extension}"`}).send(upstream.data);
    } catch { throw new HttpException('ARCHIVADO_PREVIEW_NO_DISPONIBLE',503); }
  }

  @Get('archivos/:archivoId/preview-url')
  async obtenerPreviewUrl(
    @Param('archivoId') archivoId: string,
    @Headers('authorization') authorization?: string,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    await this.assertArchivoPermitido(archivoId, contexto, requestId);

    return this.proxy({
      method: 'GET',
      path: `/documentos/archivos/${archivoId}/preview-url`,
      authorization,
      requestId,
    });
  }


  @Patch(':id/editar')
  async actualizarDocumentoManual(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    this.assertAnyActionPermitida(contexto, ['documentos.validar', 'documentos.editar'], 'editar documentos');
    await this.assertDocumentoPermitido(id, contexto, requestId);

    return this.proxy({
      method: 'PATCH',
      path: `/documentos/${id}/editar`,
      authorization,
      requestId,
      body,
    });
  }

  @ApiOperation({ summary: 'Obtener documento por ID vía API Gateway' })
  @Get(':id')
  async findById(
    @Headers('authorization') authorization: string | undefined,
    @Headers(REQUEST_ID_HEADER) requestId: string | undefined,
    @Param('id') id: string,
  ) {
    const contexto = await this.validateAuthorization(authorization);
    await this.assertDocumentoPermitido(id, contexto, requestId);

    return this.proxy({
      method: 'GET',
      path: `/documentos/${id}`,
      authorization,
      requestId,
    });
  }
}
