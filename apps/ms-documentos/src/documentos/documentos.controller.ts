import { resolverIdentidadVersionDocumental } from './carga-segura/http/carga-segura-http.validation';
import type { AlmacenContexto } from './almacen-recuperacion.repository';
import { BadRequestException, Body, Controller, Get, Headers, Param, ParseIntPipe, Query, Post, Patch, Put, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags, ApiParam, ApiConsumes } from '@nestjs/swagger';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { DocumentosService } from './documentos.service'; import { DocumentosPreviewService } from './documentos-preview.service';
import { DocumentosUploadService } from './documentos-upload.service';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { documentosQuerySchema } from '../common/schemas/documentos-query.schema';
import type { DocumentosQueryDto } from '../common/schemas/documentos-query.schema';

@ApiTags('documentos')
@Controller('documentos')
export class DocumentosController {
  constructor(private readonly service: DocumentosService, private readonly preview: DocumentosPreviewService, private readonly upload: DocumentosUploadService) {}

  @Get('recuperacion-almacen')
  listarRecuperacionAlmacen(@Query() query: Record<string, string>, @Headers('authorization') authorization?: string) {
    return this.service.listarRecuperacionAlmacen({ expedienteId: Number(query.expedienteId), grupoFacturaId: Number(query.grupoFacturaId),
      documentoBaseId: Number(query.documentoBaseId), facturaDocumentoId: Number(query.facturaDocumentoId) }, authorization);
  }

  @Post('recuperacion-almacen/:documentoId/archivos/:archivoId/confirmar')
  confirmarRecuperacionAlmacen(@Param('documentoId', ParseIntPipe) documentoId: number,
    @Param('archivoId', ParseIntPipe) archivoId: number,
    @Body() body: { contexto: AlmacenContexto; metadata: Record<string, any>; ocrResultadoId?: number | null;grupoGuiaId?:number },
    @Headers('authorization') authorization?: string,@Headers('x-request-id') requestId?:string) {
    return this.service.confirmarRecuperacionAlmacen(documentoId, archivoId, body, authorization,requestId);
  }

  @ApiOperation({ summary: 'Listar documentos con filtros y paginación' })
  @ApiQuery({ name: 'cliente', required: false, example: 'BBTI' })
  @ApiQuery({ name: 'tipo', required: false, example: 'FACTURA' })
  @ApiQuery({ name: 'anio', required: false, example: 2026 })
  @ApiQuery({ name: 'mes', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'offset', required: false, example: 0 })
  @Get()
  findAll(
    @Query(new ZodValidationPipe(documentosQuerySchema))
    query: DocumentosQueryDto,
  ) {
    return this.service.findAll(query);
  }

  @Get('tipos')
  getTipos() {
    return this.service.getTipos();
  }

  @ApiOperation({ summary: 'Listar clientes destino' })
  @Get('clientes-destino')
  getClientesDestino() {
    return this.service.getClientesDestino();
  }

  @ApiOperation({ summary: 'Buscar proveedores por RUC o razón social' })
  @ApiQuery({ name: 'search', required: false, example: 'EDEN' })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'offset', required: false, example: 0 })
  @Get('proveedores')
  getProveedores(
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.service.getProveedores(
      search,
      limit ? Number(limit) : 20,
      offset ? Number(offset) : 0,
    );
  }


  @ApiOperation({ summary: 'Mantenimiento de proveedores - listar' })
  @Get('proveedores/mantenimiento')
  findProveedoresMantenimiento(
    @Query('q') q?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.service.findProveedoresMantenimiento({
      q: q ?? search,
      limit: limit ? Number(limit) : undefined,
      offset: offset ? Number(offset) : undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @ApiOperation({ summary: 'Mantenimiento de proveedores - detalle' })
  @Get('proveedores/mantenimiento/:id')
  findProveedorMantenimientoById(@Param('id', ParseIntPipe) id: number) {
    return this.service.findProveedorMantenimientoById(id);
  }

  @ApiOperation({ summary: 'Mantenimiento de proveedores - crear' })
  @Post('proveedores/mantenimiento')
  createProveedorMantenimiento(@Body() body: any) {
    return this.service.createProveedorMantenimiento(body ?? {});
  }

  @ApiOperation({ summary: 'Mantenimiento de proveedores - actualizar' })
  @Patch('proveedores/mantenimiento/:id')
  updateProveedorMantenimiento(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
  ) {
    return this.service.updateProveedorMantenimiento(id, body ?? {});
  }

  @ApiOperation({ summary: 'Prevalidar carga guiada sin persistir ni subir a R2' })
  @ApiConsumes('multipart/form-data')
  @Post('carga-guiada/prevalidar')
  @UseInterceptors(FileFieldsInterceptor([
    { name: 'file', maxCount: 1 },
    { name: 'archivo', maxCount: 1 },
  ]))
  prevalidarCargaGuiada(
    @UploadedFiles() files: Record<string, any[]>,
    @Body() body: any,
  ) {
    const file = files?.file?.[0] ?? files?.archivo?.[0];
    return this.upload.prevalidarCarga(file, body);
  }

  @ApiOperation({ summary: 'Carga guiada de archivo a R2 sin procesar OCR' })
  @ApiConsumes('multipart/form-data')
  @Post('carga-guiada')
  @UseInterceptors(FileFieldsInterceptor([
    { name: 'file', maxCount: 1 },
    { name: 'archivo', maxCount: 1 },
  ]))
  cargaGuiada(
    @UploadedFiles() files: Record<string, any[]>,
    @Body() body: any,
    @Headers() headers?:Record<string,string|string[]|undefined>,
  ) {
    const file = files?.file?.[0] ?? files?.archivo?.[0];
    const actor=headers?.['x-workspace-id']?resolverIdentidadVersionDocumental({
      workspaceId:headers['x-workspace-id'],empresaCodigo:headers['x-empresa-codigo'],
      clienteDestinoId:headers['x-cliente-destino-id'],actorId:headers['x-actor-id'],userId:headers['x-user-id'],
      requestId:headers['x-request-id'],correlationId:headers['x-correlation-id'],
    }):undefined;
    return this.upload.cargaGuiada(file, body,actor);
  }

  @ApiOperation({ summary: 'Scope de archivo para validación por workspace' })
  @Get('archivos/:archivoId/scope')
  getArchivoScope(@Param('archivoId', ParseIntPipe) archivoId: number) {
    return this.service.getArchivoScope(archivoId);
  }

  @ApiOperation({ summary: 'Generar URL temporal de preview para archivo privado R2' })
  @Get('archivos/:archivoId/preview-url')
  getArchivoPreviewUrl(@Param('archivoId', ParseIntPipe) archivoId: number, @Headers('authorization') authorization?: string) {
    return this.preview.getArchivoPreviewUrl(archivoId, authorization);
  }

  @Post('archivos/:archivoId/procesar-ocr')
  procesarOcrArchivo(
    @Param('archivoId', ParseIntPipe) archivoId: number,
    @Body() body: {
      tipoEsperado?: string;
      areaOrigen?: string;
      expedienteId?: number;
      documentoBaseId?: number;
      tipoRelacionSugerida?: string;
      canalIngreso?: string;
      reprocesar?: boolean;
    } = {},
    @Headers('authorization') authorization?: string,
  ) {
    return this.service.procesarOcrArchivo(archivoId, body, authorization);
  }

  @Get('ocr-resultados')
  findOcrResultados(
    @Query('documentoId') documentoId?: string,
    @Query('archivoId') archivoId?: string,
    @Query('estado') estado?: string,
    @Query('cliente') cliente?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('soloNoVinculados') soloNoVinculados?: string,
    @Query('grupoFacturaId') grupoFacturaId?: string,
  ) {
    for (const [key, value] of Object.entries({ documentoId, archivoId })) {
      if (value !== undefined && (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))) {
        throw new BadRequestException(`${key} debe ser un entero positivo`);
      }
    }
    const grupoFacturaIdNumber =
      grupoFacturaId === undefined || grupoFacturaId === ''
        ? undefined
        : Number(grupoFacturaId);

    if (
      grupoFacturaIdNumber !== undefined &&
      (!Number.isInteger(grupoFacturaIdNumber) || grupoFacturaIdNumber <= 0)
    ) {
      throw new BadRequestException('grupoFacturaId debe ser un entero positivo');
    }

    return this.service.findOcrResultados({
      documentoId: documentoId === undefined ? undefined : Number(documentoId),
      archivoId: archivoId === undefined ? undefined : Number(archivoId),
      estado,
      cliente,
      limit: limit ? Number(limit) : 20,
      offset: offset ? Number(offset) : 0,
      soloNoVinculados: soloNoVinculados === 'true',
      grupoFacturaId: grupoFacturaIdNumber,
    });
  }

  @Get('ocr-resultados/:id')
  findOcrResultadoById(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.findOcrResultadoById(id);
  }

  @Post('ocr-resultados/:id/confirmar')
  confirmarOcrResultado(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.confirmarOcrResultado(id);
  }

  @Post('ocr-resultados/:id/confirmar-con-expediente')
  confirmarOcrResultadoConExpediente(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: {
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
    @Headers('x-user-id') userId?: string,
    @Headers('x-request-id') requestId?: string,
    @Headers('x-correlation-id') correlationId?: string,
    @Headers('x-finanzas-correspondencia-autorizar-excepcion')
    autorizarExcepcion?: string,
  ) {
    const usuarioId = Number(userId ?? NaN);

    return this.service.confirmarOcrResultadoConExpediente(id, body, {
      usuarioId: Number.isFinite(usuarioId) && usuarioId > 0 ? usuarioId : null,
      requestId: requestId?.trim() || null,
      correlationId: correlationId?.trim() || requestId?.trim() || null,
      tienePermisoAutorizarExcepcion:
        String(autorizarExcepcion ?? '').trim().toLowerCase() === 'true',
    });
  }


  @Post(':documentoId/archivos/:archivoId/confirmar-factura-manual')
  confirmarFacturaManualConExpediente(
    @Param('documentoId', ParseIntPipe) documentoId: number,
    @Param('archivoId', ParseIntPipe) archivoId: number,
    @Body() body: {
      expedienteId: number;
      documentoBaseId?: number;
      grupoFacturaId?: number | null;
      tipoRelacion?: string;
      esPrincipal?: boolean;
      orden?: number;
      metadata?: Record<string, any>;
      observacion?: string;
    },
    @Headers('x-user-id') userId?: string,
    @Headers('x-workspace-id') workspaceId?: string,
    @Headers('x-empresa-codigo') empresaCodigo?: string,
    @Headers('x-cliente-destino-id') clienteDestinoId?: string,
    @Headers('x-request-id') requestId?: string,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    const usuarioId = Number(userId ?? NaN);

    return this.service.confirmarFacturaManualConExpediente(
      {
        documentoId,
        archivoId,
      },
      body,
      {
        usuarioId:
          Number.isFinite(usuarioId) && usuarioId > 0 ? usuarioId : null,
        requestId: requestId?.trim() || null,
        correlationId: correlationId?.trim() || requestId?.trim() || null,
        workspaceId:
          Number.isFinite(Number(workspaceId)) && Number(workspaceId) > 0
            ? Number(workspaceId)
            : null,
        empresaCodigo: empresaCodigo?.trim().toUpperCase() || null,
        clienteDestinoId:
          Number.isFinite(Number(clienteDestinoId)) &&
          Number(clienteDestinoId) > 0
            ? Number(clienteDestinoId)
            : null,
      },
    );
  }



  @ApiOperation({ summary: 'Listar eventos documentales de un documento' })
  @ApiParam({ name: 'id', example: 3747 })
  @Get(':id/eventos')
  findEventosByDocumentoId(@Param('id', ParseIntPipe) id: number) {
    return this.service.findEventosByDocumentoId(id);
  }

  @ApiOperation({ summary: 'Listar versiones/archivos físicos de un documento lógico' })
  @ApiParam({ name: 'id', example: 3747 })
  @Get(':id/archivos')
  async findArchivosByDocumentoId(@Param('id', ParseIntPipe) id: number,
    @Query('operacionesVersion') operations?: string, @Headers() headers:Record<string,string|undefined> = {}) {
    if (operations === 'true') {
      const actor = resolverIdentidadVersionDocumental({workspaceId:headers['x-workspace-id'],empresaCodigo:headers['x-empresa-codigo'],
        clienteDestinoId:headers['x-cliente-destino-id'],actorId:headers['x-actor-id'],userId:headers['x-user-id'],requestId:headers['x-request-id'],correlationId:headers['x-correlation-id']});
      return {operacionesVersion:await this.upload.listarVersionCandidates(id,actor)};
    }
    return this.service.findArchivosByDocumentoId(id);
  }


  @Post(':documentoId/archivos/subir-version')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'file', maxCount: 1 },
      { name: 'archivo', maxCount: 1 },
    ]),
  )
  async subirVersionDocumentoExistente(
    @Param('documentoId') documentoId: string,
    @UploadedFiles()
    files: Record<string, any[]>,
    @Body() body: Record<string, unknown>,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    const file = files?.file?.[0] ?? files?.archivo?.[0];

    if (!file && body.recuperar !== true && body.recuperar !== 'true') {
      throw new BadRequestException('ARCHIVO_REQUERIDO');
    }

    const actor = resolverIdentidadVersionDocumental({
      workspaceId: headers['x-workspace-id'], empresaCodigo: headers['x-empresa-codigo'],
      clienteDestinoId: headers['x-cliente-destino-id'], actorId: headers['x-actor-id'],
      userId: headers['x-user-id'], requestId: headers['x-request-id'],
      correlationId: headers['x-correlation-id'],
    });
    return this.upload.subirVersionDocumentoExistente(documentoId, file, body, actor);
  }

@Post(':documentoId/archivos/:archivoId/agregar-version')
  agregarArchivoComoVersion(
    @Param('documentoId', ParseIntPipe) documentoId: number,
    @Param('archivoId', ParseIntPipe) archivoId: number,
    @Body() body: {
      tipoVersion?: string;
      observacion?: string;
      marcarComoActual?: boolean;
      recuperacionAlmacen?: { contexto: AlmacenContexto; documentoIdCandidato: number };
      recuperacionCompras?: { expedienteId: number; principalId: number; documentoIdCandidato: number };
    } = {},
    @Headers('authorization') authorization?: string,
  ) {
    return this.service.agregarArchivoComoVersion(documentoId, archivoId, body, undefined, authorization);
  }

  @Post('relaciones')
  createDocumentoRelacion(@Body() body: any) {
    return this.service.createDocumentoRelacion(body);
  }

  @Get(':id/relaciones')
  findDocumentoRelaciones(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.findDocumentoRelaciones(id);
  }

  @Post('ocr-resultados/:id/crear-expediente')
  crearExpedienteDesdeOcr(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
  ) {
    return this.service.crearExpedienteDesdeOcr(id, body);
  }

  @Post('ocr-resultados/:id/sugerir-expediente')
  sugerirExpedienteParaOcr(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.sugerirExpedienteParaOcr(id);
  }

  @Post('ocr-resultados/:id/vincular-expediente')
  vincularOcrAExpediente(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
  ) {
    return this.service.vincularOcrAExpediente(id, body);
  }

  @Post(':id/alertas')
  createDocumentoAlerta(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
  ) {
    return this.service.createDocumentoAlerta(id, body);
  }

  @Get(':id/alertas')
  findDocumentoAlertas(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.findDocumentoAlertas(id);
  }

  @Patch(':documentoId/alertas/:alertaId/resolver')
  resolverDocumentoAlerta(
    @Param('documentoId', ParseIntPipe) documentoId: number,
    @Param('alertaId', ParseIntPipe) alertaId: number,
  ) {
    return this.service.resolverDocumentoAlerta(
      documentoId,
      alertaId,
    );
  }


  @Patch(':id/editar')
  actualizarDocumentoManual(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: {
      tipoDocumental?: string;
      ocrResultadoId?: number;
      metadata?: Record<string, any>;
      observacion?: string;
      motivo?: string;
      origen?: string;
    },
    @Headers('x-user-id') userId?: string,
    @Headers('authorization') authorization?: string,
    @Headers('x-request-id') requestId?: string,
  ) {
    const usuarioId = Number(userId ?? NaN);

    return this.service.actualizarDocumentoManual(
      id,
      body,
      Number.isFinite(usuarioId) && usuarioId > 0 ? usuarioId : undefined,
      authorization,
      requestId,
    );
  }

  @Post('ocr-resultados/:id/rechazar')
  rechazarOcrResultado(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { motivo?: string },
  ) {
    return this.service.rechazarOcrResultado(
      id,
      body?.motivo,
    );
  }

  @Put('ocr-resultados/:id/editar')
  editarOcrResultadoPut(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: {
      tipoPropuesto?: string;
      metadata?: Record<string, any>;
      observacion?: string;
    },
  ) {
    return this.service.editarOcrResultado(id, body);
  }

  @Patch('ocr-resultados/:id/editar')
  editarOcrResultado(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: {
      tipoPropuesto?: string;
      metadata?: Record<string, any>;
      observacion?: string;
    },
  ) {
    return this.service.editarOcrResultado(id, body);
  }

  @ApiOperation({ summary: 'Obtener documento por ID con archivos vinculados' })
  @ApiParam({ name: 'id', example: 1 })
  @Get(':id')
  findById(@Param('id', ParseIntPipe) id: number) {
    return this.service.findById(id);
  }
}
