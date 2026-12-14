import { OrquestarConfirmacionDocumentalV2UseCase } from './use-cases/orquestar-confirmacion-documental-v2.usecase';
import { observarConflictoNm } from './nm-observabilidad';
import { Body, Controller, Get, Param, ParseIntPipe, Optional, HttpException, BadRequestException, ConflictException, ForbiddenException, ServiceUnavailableException, Headers, Patch, Post, Query, Logger } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';

import { ContenedorOperativoService } from './contenedor-operativo.service';
import type {
  ActualizarContenedorOperativoDto,
  ActualizarDocumentoOperativoPrincipalDto,
  ActualizarGrupoFacturaDocumentoDto,
  ActualizarGrupoFacturaDto,
  AnularDocumentalV2Dto,
  AnularContenedorOperativoV2Dto,
  CrearContenedorOperativoDto,
  CrearDocumentoOperativoPrincipalDto,
  CrearGrupoFacturaDocumentoDto,
  CrearGrupoFacturaDto,
} from './documental-v2.dto';
import { DocumentoOperativoPrincipalService } from './documento-operativo-principal.service';
import { GrupoFacturaDocumentoService } from './grupo-factura-documento.service';
import { GrupoFacturaService } from './grupo-factura.service';
import { WorkspaceDocumentalV2UseCase } from './use-cases/workspace-documental-v2.usecase';

import { AsociarDocumentoPrincipalV2UseCase } from './use-cases/asociar-documento-principal-v2.usecase';
import { AsociarGrupoFacturaV2UseCase } from './use-cases/asociar-grupo-factura-v2.usecase';
import { AsociarDocumentoGrupoFacturaV2UseCase } from './use-cases/asociar-documento-grupo-factura-v2.usecase';
import { RegularizarObligacionOpFacturaUseCase } from './use-cases/regularizar-obligacion-op-factura.usecase';
import { RegularizarObligacionOpReciboHonorarioUseCase } from './use-cases/regularizar-obligacion-op-recibo-honorario.usecase';
import { DocumentoExistenteReadonlyRepository } from './documento-existente-readonly.repository';
import { ConsultarTrazabilidadV2UseCase } from './use-cases/consultar-trazabilidad-v2.usecase';
import { MaterializarContextoOperativoV2UseCase } from './use-cases/materializar-contexto-operativo-v2.usecase';
import { AnularContenedorOperativoV2UseCase } from './use-cases/anular-contenedor-operativo-v2.usecase';
import { EvaluarCorrespondenciaPagoFacturaUseCase } from './finanzas/evaluar-correspondencia-pago-factura.usecase';

@ApiTags('documental-v2')
@Controller('documental-v2')
export class DocumentalV2Controller {
  private readonly nmLogger=new Logger('NmDocumental');
  constructor(
    private readonly contenedores: ContenedorOperativoService,
    private readonly documentosOperativos: DocumentoOperativoPrincipalService,
    private readonly gruposFactura: GrupoFacturaService,
    private readonly grupoFacturaDocumentos: GrupoFacturaDocumentoService,
    private readonly workspaceDocumentalV2: WorkspaceDocumentalV2UseCase,
    private readonly materializarContextoOperativoV2UseCase: MaterializarContextoOperativoV2UseCase,
    private readonly anularContenedorOperativoV2UseCase: AnularContenedorOperativoV2UseCase,
    private readonly asociarDocumentoPrincipalV2UseCase: AsociarDocumentoPrincipalV2UseCase,
    private readonly asociarGrupoFacturaV2UseCase: AsociarGrupoFacturaV2UseCase,
    private readonly asociarDocumentoGrupoFacturaV2UseCase: AsociarDocumentoGrupoFacturaV2UseCase,
    private readonly regularizarObligacionOpFacturaUseCase: RegularizarObligacionOpFacturaUseCase,
    private readonly regularizarObligacionOpReciboHonorarioUseCase: RegularizarObligacionOpReciboHonorarioUseCase,
    private readonly consultarTrazabilidadV2UseCase: ConsultarTrazabilidadV2UseCase,
    private readonly documentoExistenteReadonlyRepository: DocumentoExistenteReadonlyRepository,
    private readonly evaluarCorrespondenciaPagoFacturaUseCase: EvaluarCorrespondenciaPagoFacturaUseCase,
    @Optional() private readonly confirmacionNm?:OrquestarConfirmacionDocumentalV2UseCase,
  ) {}


  private resultadoNm(work:Promise<unknown>,requestId?:string){return work.catch((error:any)=>{
    const {nmCode}=observarConflictoNm(error,this.nmLogger,'documental-v2',requestId);
    if(error instanceof HttpException)throw error;
    const code=String(error?.code??''),message=String(error?.message??'');
    if(message==='NM_ACTOR_CONTEXTO_NO_AUTORIZADO')throw new ForbiddenException({code:message,message:'Contexto documental no autorizado'});
    if(code==='OCR_VALIDACION_INVALIDA')throw new BadRequestException({code,message,details:error.details??null});
    if(['23514','23505','55P03','40001','40P01'].includes(code)||message==='P3_MUTEX_BUSY'||message.startsWith('NM_'))
      throw new ConflictException({code:nmCode??'NM_CONFLICTO_RECUPERABLE',message:'La operación requiere recuperar o actualizar su estado'});
    throw new ServiceUnavailableException({code:'NM_OPERACION_NO_DISPONIBLE',message:'No se pudo completar la operación documental'});
  });}
  private actorNm(headers:Record<string,string>){return {actorId:Number(headers['x-user-id']),workspaceId:Number(headers['x-workspace-id']),requestId:String(headers['x-request-id']??'')};}
  @Get('almacen/principales')
  listarPrincipalesAlmacenNm(@Query() query:Record<string,unknown>,@Headers() headers:Record<string,string>) {
    return this.resultadoNm(this.confirmacionNm!.listarPrincipalesAlmacenNm(query,{
      ...this.actorNm(headers),empresaCodigo:String(headers['x-empresa-codigo']??''),clienteDestinoId:Number(headers['x-cliente-destino-id']),
    }));
  }
  @Get('almacen/cargas')
  listarPendientesAlmacenNm(
    @Query() query: Record<string, unknown>,
    @Headers() headers: Record<string,string>,
  ) {
    return this.resultadoNm(
      this.confirmacionNm!.listarPendientesAlmacenNm(query,{
        ...this.actorNm(headers),
        empresaCodigo: String(headers['x-empresa-codigo'] ?? ''),
        clienteDestinoId: Number(headers['x-cliente-destino-id']),
      }),
    );
  }

  @Get('almacen/cargas/:id')
  recuperarCargaNm(@Param('id',ParseIntPipe) id:number,@Headers() headers:Record<string,string>){
    return this.resultadoNm(this.confirmacionNm!.recuperarCargaNm(id,this.actorNm(headers)),headers['x-request-id']);
  }
  @Patch('almacen/cargas/:id/borrador')
  guardarBorradorNm(@Param('id',ParseIntPipe) id:number,@Body() body:{revision:number;borrador:Record<string,unknown>},@Headers() headers:Record<string,string>){
    return this.resultadoNm(this.confirmacionNm!.guardarBorradorNm(id,body.revision,body.borrador,this.actorNm(headers)),headers['x-request-id']);
  }
  @Post('almacen/cargas/:id/confirmar')
  confirmarCargaNm(@Param('id',ParseIntPipe) id:number,@Body() body:{revision:number;confirmacionId:string;ocrResultadoId?:number|null;grupoGuiaId?:number;metadata:Record<string,any>},@Headers() headers:Record<string,string>){
    return this.resultadoNm(this.confirmacionNm!.confirmarCargaNm(id,body,this.actorNm(headers)),headers['x-request-id']);
  }

  @Post('grupos-factura/abrir-recepcion')
  abrirRecepcion(
    @Body() body: { principalId: number; aperturaClave: string; fingerprint: string },
    @Headers() headers: Record<string, string>,
  ) {
    return this.gruposFactura.abrirRecepcion(body, {
      id: Number(headers['x-user-id']), workspaceId: Number(headers['x-workspace-id']),
      empresaCodigo: String(headers['x-empresa-codigo'] ?? '').trim().toUpperCase(),
      clienteDestinoId: headers['x-cliente-destino-id'] ? Number(headers['x-cliente-destino-id']) : null,
    });
  }

  @ApiOperation({
    summary: 'Evaluar correspondencia documental entre factura y sustento de pago',
  })
  @ApiQuery({ name: 'facturaDocumentoId', required: true, example: 26 })
  @ApiQuery({ name: 'pagoDocumentoId', required: false, example: 29 })
  @Get('finanzas/correspondencia/evaluar')
  evaluarCorrespondenciaPagoFactura(
    @Query('facturaDocumentoId', ParseIntPipe) facturaDocumentoId: number,
    @Query('pagoDocumentoId') pagoDocumentoId?: string,
  ) {
    return this.evaluarCorrespondenciaPagoFacturaUseCase.execute({
      facturaDocumentoId,
      pagoDocumentoId:
        pagoDocumentoId === undefined || pagoDocumentoId === ''
          ? null
          : Number(pagoDocumentoId),
    });
  }

  @ApiOperation({ summary: 'Construir vista interna Workspace Documental V2 desde Expediente V1' })
  @ApiParam({ name: 'expedienteId', example: 41 })
  @Get('workspace/expedientes-v1/:expedienteId')
  construirWorkspaceDesdeExpedienteV1(@Param('expedienteId', ParseIntPipe) expedienteId: number) {
    return this.workspaceDocumentalV2.construirDesdeExpedienteV1(expedienteId);
  }

  @ApiOperation({ summary: 'Materializar Contexto Operativo V2 desde Expediente V1 existente' })
  @ApiParam({ name: 'expedienteId', example: 16 })
  @Post('workspace/expedientes-v1/:expedienteId/materializar-contenedor')
  materializarContextoOperativoDesdeExpedienteV1(
    @Param('expedienteId', ParseIntPipe) expedienteId: number,
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-email') userEmail?: string,
    @Headers('x-workspace-id') workspaceId?: string,
    @Headers('x-empresa-codigo') empresaCodigo?: string,
    @Headers('x-cliente-destino-id') clienteDestinoId?: string,
    @Headers('x-request-id') requestId?: string,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    return this.materializarContextoOperativoV2UseCase.execute({
      expedienteId,
      usuario: {
        id: userId ? Number(userId) : null,
        email: userEmail ?? null,
        workspaceId: workspaceId ? Number(workspaceId) : null,
        empresaCodigo: empresaCodigo ?? null,
        clienteDestinoId: clienteDestinoId ? Number(clienteDestinoId) : null,
        requestId: requestId ?? null,
        correlationId: correlationId ?? null,
        origen: 'api-gateway',
      },
    });
  }

  @ApiOperation({ summary: 'Consultar trazabilidad canónica V2 por Contenedor Operativo' })
  @ApiParam({ name: 'contenedorOperativoId', example: 2 })
  @Get('trazabilidad/contenedores/:contenedorOperativoId')
  consultarTrazabilidadPorContenedor(
    @Param('contenedorOperativoId', ParseIntPipe) contenedorOperativoId: number,
    @Headers('x-empresa-codigo') empresaCodigo?: string,
    @Headers('x-cliente-destino-id') clienteDestinoId?: string,
  ) {
    return this.consultarTrazabilidadV2UseCase.execute({
      contenedorOperativoId,
      usuario: {
        empresaCodigo: empresaCodigo ?? null,
        clienteDestinoId: clienteDestinoId ? Number(clienteDestinoId) : null,
      },
    });
  }

  @ApiOperation({ summary: 'Crear Contenedor Operativo V2' })
  @Post('contenedores')
  crearContenedor(@Body() body: CrearContenedorOperativoDto) {
    return this.contenedores.crear(body);
  }

  @ApiOperation({ summary: 'Listar Contenedores Operativos V2' })
  @ApiQuery({ name: 'empresaCodigo', required: false, example: 'BBTI' })
  @ApiQuery({ name: 'clienteDestinoId', required: false, example: 2 })
  @ApiQuery({ name: 'tipoContexto', required: false, example: 'centro_costo_op' })
  @ApiQuery({ name: 'estado', required: false, example: 'activo' })
  @ApiQuery({ name: 'q', required: false, example: '050201' })
  @ApiQuery({ name: 'limit', required: false, example: 50 })
  @ApiQuery({ name: 'offset', required: false, example: 0 })
  @Get('contenedores')
  listarContenedores(
    @Query('empresaCodigo') empresaCodigo?: string,
    @Query('clienteDestinoId') clienteDestinoId?: string,
    @Query('tipoContexto') tipoContexto?: string,
    @Query('estado') estado?: string,
    @Query('q') q?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.contenedores.listar({
      empresaCodigo,
      clienteDestinoId: clienteDestinoId ? Number(clienteDestinoId) : undefined,
      tipoContexto,
      estado,
      q,
      limit: limit ? Number(limit) : undefined,
      offset: offset ? Number(offset) : undefined,
    });
  }

  @ApiOperation({ summary: 'Buscar Contenedor Operativo V2 por clave funcional' })
  @ApiQuery({ name: 'empresaCodigo', required: true, example: 'BBTI' })
  @ApiQuery({ name: 'tipoContexto', required: true, example: 'centro_costo_op' })
  @ApiQuery({ name: 'codigo', required: true, example: '050201' })
  @Get('contenedores/buscar')
  buscarContenedorPorClave(
    @Query('empresaCodigo') empresaCodigo: string,
    @Query('tipoContexto') tipoContexto: string,
    @Query('codigo') codigo: string,
  ) {
    return this.contenedores.buscarPorClave({ empresaCodigo, tipoContexto, codigo });
  }

  @ApiOperation({ summary: 'Obtener Contenedor Operativo V2 por ID' })
  @ApiParam({ name: 'id', example: 1 })
  @Get('contenedores/:id')
  buscarContenedorPorId(@Param('id', ParseIntPipe) id: number) {
    return this.contenedores.buscarPorId(id);
  }

  @ApiOperation({ summary: 'Actualizar Contenedor Operativo V2' })
  @ApiParam({ name: 'id', example: 1 })
  @Patch('contenedores/:id')
  actualizarContenedor(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ActualizarContenedorOperativoDto,
  ) {
    return this.contenedores.actualizar({ ...body, id });
  }

  @ApiOperation({ summary: 'Anular Contenedor Operativo V2' })
  @ApiParam({ name: 'id', example: 1 })
  @Post('contenedores/:id/anular')
  anularContenedor(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: AnularContenedorOperativoV2Dto,
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-email') userEmail?: string,
    @Headers('x-workspace-id') workspaceId?: string,
    @Headers('x-empresa-codigo') empresaCodigo?: string,
    @Headers('x-cliente-destino-id') clienteDestinoId?: string,
    @Headers('x-session-context-id') sessionContextId?: string,
    @Headers('x-sistema-codigo') sistemaCodigo?: string,
    @Headers('x-perfil-codigo') perfilCodigo?: string,
    @Headers('x-request-id') requestId?: string,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    return this.anularContenedorOperativoV2UseCase.execute({
      contenedorOperativoId: id,
      motivo: body?.motivo,
      usuario: {
        id: userId ? Number(userId) : null,
        email: userEmail ?? null,
        workspaceId: workspaceId ? Number(workspaceId) : null,
        empresaCodigo: empresaCodigo ?? null,
        clienteDestinoId: clienteDestinoId
          ? Number(clienteDestinoId)
          : null,
        sessionContextId: sessionContextId ?? null,
        sistemaCodigo: sistemaCodigo ?? null,
        perfilCodigo: perfilCodigo ?? null,
        requestId: requestId ?? null,
        correlationId: correlationId ?? requestId ?? null,
        origen: 'api-gateway',
      },
    });
  }

  @ApiOperation({ summary: 'Crear Documento Operativo Principal V2' })
  @Post('documentos-operativos-principales')
  crearDocumentoOperativoPrincipal(@Body() body: CrearDocumentoOperativoPrincipalDto) {
    return this.documentosOperativos.crear(body);
  }

  @ApiOperation({ summary: 'Listar Documentos Operativos Principales de un Contenedor V2' })
  @ApiParam({ name: 'contenedorOperativoId', example: 1 })
  @Get('contenedores/:contenedorOperativoId/documentos-operativos-principales')
  listarDocumentosOperativosPorContenedor(
    @Param('contenedorOperativoId', ParseIntPipe) contenedorOperativoId: number,
  ) {
    return this.documentosOperativos.listarPorContenedor(contenedorOperativoId);
  }

  @ApiOperation({ summary: 'Buscar Documento Operativo Principal V2 por documento_id' })
  @ApiParam({ name: 'documentoId', example: 10 })
  @Get('documentos-operativos-principales/documento/:documentoId')
  buscarDocumentoOperativoPorDocumentoId(@Param('documentoId', ParseIntPipe) documentoId: number) {
    return this.documentosOperativos.buscarPorDocumentoId(documentoId);
  }

  @ApiOperation({ summary: 'Obtener Documento Operativo Principal V2 por ID' })
  @ApiParam({ name: 'id', example: 1 })
  @Get('documentos-operativos-principales/:id')
  buscarDocumentoOperativoPorId(@Param('id', ParseIntPipe) id: number) {
    return this.documentosOperativos.buscarPorId(id);
  }

  @ApiOperation({ summary: 'Actualizar Documento Operativo Principal V2' })
  @ApiParam({ name: 'id', example: 1 })
  @Patch('documentos-operativos-principales/:id')
  actualizarDocumentoOperativoPrincipal(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ActualizarDocumentoOperativoPrincipalDto,
  ) {
    return this.documentosOperativos.actualizar({ ...body, id });
  }

  @ApiOperation({ summary: 'Anular Documento Operativo Principal V2' })
  @ApiParam({ name: 'id', example: 1 })
  @Post('documentos-operativos-principales/:id/anular')
  anularDocumentoOperativoPrincipal(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: AnularDocumentalV2Dto = {},
  ) {
    return this.documentosOperativos.anular({ id, ...body });
  }

  @ApiOperation({ summary: 'Crear Grupo de Factura V2' })
  @Post('grupos-factura')
  crearGrupoFactura(@Body() body: CrearGrupoFacturaDto) {
    return this.gruposFactura.crear(body);
  }

  @ApiOperation({ summary: 'Listar Grupos de Factura de un Documento Operativo Principal V2' })
  @ApiParam({ name: 'documentoOperativoPrincipalId', example: 1 })
  @Get('documentos-operativos-principales/:documentoOperativoPrincipalId/grupos-factura')
  listarGruposFacturaPorDocumentoOperativoPrincipal(
    @Param('documentoOperativoPrincipalId', ParseIntPipe) documentoOperativoPrincipalId: number,
  ) {
    return this.gruposFactura.listarPorDocumentoOperativoPrincipal(documentoOperativoPrincipalId);
  }

  @ApiOperation({ summary: 'Buscar Grupo de Factura V2 por factura_documento_id' })
  @ApiParam({ name: 'facturaDocumentoId', example: 20 })
  @Get('grupos-factura/factura/:facturaDocumentoId')
  buscarGrupoFacturaPorFacturaDocumentoId(
    @Param('facturaDocumentoId', ParseIntPipe) facturaDocumentoId: number,
  ) {
    return this.gruposFactura.buscarPorFacturaDocumentoId(facturaDocumentoId);
  }

  @ApiOperation({ summary: 'Obtener Grupo de Factura V2 por ID' })
  @ApiParam({ name: 'id', example: 1 })
  @Get('grupos-factura/:id')
  buscarGrupoFacturaPorId(@Param('id', ParseIntPipe) id: number) {
    return this.gruposFactura.buscarPorId(id);
  }

  @ApiOperation({ summary: 'Actualizar Grupo de Factura V2' })
  @ApiParam({ name: 'id', example: 1 })
  @Patch('grupos-factura/:id')
  actualizarGrupoFactura(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ActualizarGrupoFacturaDto,
  ) {
    return this.gruposFactura.actualizar({ ...body, id });
  }

  @ApiOperation({ summary: 'Anular Grupo de Factura V2' })
  @ApiParam({ name: 'id', example: 1 })
  @Post('grupos-factura/:id/anular')
  anularGrupoFactura(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: AnularDocumentalV2Dto = {},
  ) {
    return this.gruposFactura.anular({ id, ...body });
  }

  @ApiOperation({ summary: 'Vincular documento a Grupo de Factura V2' })
  @Post('grupo-factura-documentos')
  crearGrupoFacturaDocumento(@Body() body: CrearGrupoFacturaDocumentoDto) {
    return this.grupoFacturaDocumentos.crear(body);
  }

  @ApiOperation({ summary: 'Listar documentos de un Grupo de Factura V2' })
  @ApiParam({ name: 'grupoFacturaId', example: 1 })
  @Get('finanzas/grupos-factura/:grupoFacturaId/resumen')
  obtenerResumenFinanciero(
    @Param('grupoFacturaId') id: string,
    @Headers() headers: Record<string, string>,
  ) {
    return this.gruposFactura.obtenerResumenFinanciero(Number(id), {
      id: Number(headers['x-user-id']), workspaceId: Number(headers['x-workspace-id']),
      empresaCodigo: String(headers['x-empresa-codigo'] ?? '').trim().toUpperCase(),
      clienteDestinoId: headers['x-cliente-destino-id'] ? Number(headers['x-cliente-destino-id']) : null,
    });
  }

  @Get('grupos-factura/:grupoFacturaId/documentos')
  listarDocumentosPorGrupoFactura(@Param('grupoFacturaId', ParseIntPipe) grupoFacturaId: number) {
    return this.grupoFacturaDocumentos.listarPorGrupoFactura(grupoFacturaId);
  }

  @ApiOperation({ summary: 'Buscar vínculo activo de documento en Grupo de Factura V2' })
  @ApiParam({ name: 'documentoId', example: 30 })
  @Get('grupo-factura-documentos/documento/:documentoId/activo')
  buscarGrupoFacturaDocumentoActivoPorDocumentoId(
    @Param('documentoId', ParseIntPipe) documentoId: number,
  ) {
    return this.grupoFacturaDocumentos.buscarActivoPorDocumentoId(documentoId);
  }

  @ApiOperation({ summary: 'Obtener vínculo de documento con Grupo de Factura V2 por ID' })
  @ApiParam({ name: 'id', example: 1 })
  @Get('grupo-factura-documentos/:id')
  buscarGrupoFacturaDocumentoPorId(@Param('id', ParseIntPipe) id: number) {
    return this.grupoFacturaDocumentos.buscarPorId(id);
  }

  @ApiOperation({ summary: 'Actualizar vínculo de documento con Grupo de Factura V2' })
  @ApiParam({ name: 'id', example: 1 })
  @Patch('grupo-factura-documentos/:id')
  actualizarGrupoFacturaDocumento(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ActualizarGrupoFacturaDocumentoDto,
  ) {
    return this.grupoFacturaDocumentos.actualizar({ ...body, id });
  }

  @ApiOperation({ summary: 'Asociar documento existente como Documento Operativo Principal V2' })
  @Post('documentos-operativos-principales/asociar')
  async asociarDocumentoPrincipal(
    @Body() dto: any,
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-email') userEmail?: string,
    @Headers('x-workspace-id') workspaceId?: string,
    @Headers('x-empresa-codigo') empresaCodigo?: string,
    @Headers('x-cliente-destino-id') clienteDestinoId?: string,
    @Headers('x-request-id') requestId?: string,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    return this.asociarDocumentoPrincipalV2UseCase.execute({
      contenedorOperativoId: Number(dto.contenedorOperativoId),
      documentoId: Number(dto.documentoId),
      tipoPrincipal: dto.tipoPrincipal,
      usuario: {
        id: userId ? Number(userId) : null,
        email: userEmail ?? null,
        workspaceId: workspaceId ? Number(workspaceId) : null,
        empresaCodigo: empresaCodigo ?? null,
        clienteDestinoId: clienteDestinoId ? Number(clienteDestinoId) : null,
        requestId: requestId ?? null,
        correlationId: correlationId ?? null,
        origen: 'api-gateway',
      },
    });
  }

  @ApiOperation({ summary: 'Listar documentos candidatos para Documento Operativo Principal V2' })
  @Get('documentos-candidatos-principal')
  async listarCandidatosPrincipal(@Query() query: any) {
    const data = await this.documentoExistenteReadonlyRepository.listarCandidatosPrincipal({
      empresaCodigo: query.empresaCodigo,
      tipoPrincipal: query.tipoPrincipal,
      q: query.q,
      estado: query.estado,
      limit: query.limit ? Number(query.limit) : undefined,
    });

    return data.map((documento) => ({
      documentoId: documento.id,
      tipoDocumental: documento.tipoDocumental,
      tipoDocumentalLabel: documento.tipoDocumental === 'OC' ? 'Orden de compra' : documento.tipoDocumental,
      numeroDocumento: documento.numero,
      titulo: `${documento.tipoDocumental} ${documento.numero ?? documento.id}`,
      proveedorNombre: documento.razonSocialEmisor,
      proveedorRuc: documento.rucEmisor,
      fechaEmision: documento.fechaEmision,
      montoTotal: documento.montoTotal,
      moneda: documento.moneda,
      estado: documento.estado,
      nombreArchivo: documento.nombreArchivo,
      yaEsPrincipalV2: documento.yaEsPrincipalV2,
    }));
  }



  @ApiOperation({ summary: 'Listar Facturas candidatas para crear Grupo de Factura V2' })
  @Get('facturas-candidatas')
  async listarFacturasCandidatas(
    @Query('documentoOperativoPrincipalId') documentoOperativoPrincipalId: string,
    @Query('texto') texto?: string,
    @Query('pagina') pagina?: string,
    @Query('limite') limite?: string,
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-email') userEmail?: string,
    @Headers('x-workspace-id') workspaceId?: string,
    @Headers('x-empresa-codigo') empresaCodigo?: string,
    @Headers('x-cliente-destino-id') clienteDestinoId?: string,
    @Headers('x-request-id') requestId?: string,
    @Headers('x-correlation-id') correlationId?: string,
    @Query('grupoFundadorId') grupoFundadorId?:string,
  ) {
    return this.asociarGrupoFacturaV2UseCase.listarFacturasCandidatas({
      documentoOperativoPrincipalId: Number(documentoOperativoPrincipalId),
      ...(grupoFundadorId!=null?{grupoFundadorId:Number(grupoFundadorId)}:{}),
      texto,
      pagina: pagina ? Number(pagina) : undefined,
      limite: limite ? Number(limite) : undefined,
      usuario: {
        id: userId ? Number(userId) : null,
        email: userEmail ?? null,
        workspaceId: workspaceId ? Number(workspaceId) : null,
        empresaCodigo: empresaCodigo ?? null,
        clienteDestinoId: clienteDestinoId ? Number(clienteDestinoId) : null,
        requestId: requestId ?? null,
        correlationId: correlationId ?? null,
        origen: 'api-gateway',
      },
    });
  }

  @ApiOperation({ summary: 'Asociar Factura existente creando Grupo de Factura V2' })
  @Post('grupos-factura/asociar')
  async asociarGrupoFactura(
    @Body() dto: any,
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-email') userEmail?: string,
    @Headers('x-workspace-id') workspaceId?: string,
    @Headers('x-empresa-codigo') empresaCodigo?: string,
    @Headers('x-cliente-destino-id') clienteDestinoId?: string,
    @Headers('x-request-id') requestId?: string,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    return this.asociarGrupoFacturaV2UseCase.execute({
      documentoOperativoPrincipalId: Number(dto.documentoOperativoPrincipalId),
      facturaDocumentoId: Number(dto.facturaDocumentoId),
      ...(dto.recepcion?{recepcion:dto.recepcion}:{}),
      usuario: {
        id: userId ? Number(userId) : null,
        email: userEmail ?? null,
        workspaceId: workspaceId ? Number(workspaceId) : null,
        empresaCodigo: empresaCodigo ?? null,
        clienteDestinoId: clienteDestinoId ? Number(clienteDestinoId) : null,
        requestId: requestId ?? null,
        correlationId: correlationId ?? null,
        origen: 'api-gateway',
      },
    });
  }

  @ApiOperation({ summary: 'Listar documentos candidatos para asociar a Grupo de Factura V2' })
  @Get('documentos-candidatos-grupo')
  async listarDocumentosCandidatosGrupo(
    @Query('grupoFacturaId') grupoFacturaId: string,
    @Query('tipoDocumental') tipoDocumental?: string,
    @Query('texto') texto?: string,
    @Query('pagina') pagina?: string,
    @Query('limite') limite?: string,
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-email') userEmail?: string,
    @Headers('x-workspace-id') workspaceId?: string,
    @Headers('x-empresa-codigo') empresaCodigo?: string,
    @Headers('x-cliente-destino-id') clienteDestinoId?: string,
    @Headers('x-request-id') requestId?: string,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    return this.asociarDocumentoGrupoFacturaV2UseCase.listarDocumentosCandidatos({
      grupoFacturaId: Number(grupoFacturaId),
      tipoDocumental,
      texto,
      pagina: pagina ? Number(pagina) : undefined,
      limite: limite ? Number(limite) : undefined,
      usuario: {
        id: userId ? Number(userId) : null,
        email: userEmail ?? null,
        workspaceId: workspaceId ? Number(workspaceId) : null,
        empresaCodigo: empresaCodigo ?? null,
        clienteDestinoId: clienteDestinoId ? Number(clienteDestinoId) : null,
        requestId: requestId ?? null,
        correlationId: correlationId ?? null,
        origen: 'api-gateway',
      },
    });
  }

  @ApiOperation({ summary: 'Asociar documento existente a Grupo de Factura V2' })
  @Post('grupos-factura/documentos/asociar')
  async asociarDocumentoGrupoFactura(
    @Body() dto: any,
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-email') userEmail?: string,
    @Headers('x-workspace-id') workspaceId?: string,
    @Headers('x-empresa-codigo') empresaCodigo?: string,
    @Headers('x-cliente-destino-id') clienteDestinoId?: string,
    @Headers('x-request-id') requestId?: string,
    @Headers('x-correlation-id') correlationId?: string,
    @Headers('x-finanzas-correspondencia-autorizar-excepcion')
    permisoAutorizarExcepcion?: string,
  ) {
    const casoUso=this.asociarDocumentoGrupoFacturaV2UseCase;
    const vincular=dto.tipoRelacion==='adjunto_guia' ? casoUso.vincularGuiaExistente.bind(casoUso) : casoUso.execute.bind(casoUso);
    return vincular({
      grupoFacturaId: Number(dto.grupoFacturaId),
      documentoId: Number(dto.documentoId),
      tipoRelacion: dto.tipoRelacion,
      decisionCorrespondencia: dto.decisionCorrespondencia,
      usuario: {
        id: userId ? Number(userId) : null,
        email: userEmail ?? null,
        workspaceId: workspaceId ? Number(workspaceId) : null,
        empresaCodigo: empresaCodigo ?? null,
        clienteDestinoId: clienteDestinoId ? Number(clienteDestinoId) : null,
        requestId: requestId ?? null,
        correlationId: correlationId ?? null,
        origen: 'api-gateway',
        tienePermisoAutorizarExcepcion:
          permisoAutorizarExcepcion === 'true',
      },
    });
  }

  @ApiOperation({
    summary: 'Regularizar obligación de Orden de Pago mediante Factura',
  })
  @Post('finanzas/ordenes-pago/regularizar-factura')
  async regularizarObligacionOpFactura(
    @Body() dto: { grupoFacturaId: number; documentoId: number },
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-email') userEmail?: string,
    @Headers('x-workspace-id') workspaceId?: string,
    @Headers('x-empresa-codigo') empresaCodigo?: string,
    @Headers('x-cliente-destino-id') clienteDestinoId?: string,
    @Headers('x-request-id') requestId?: string,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    return this.regularizarObligacionOpFacturaUseCase.execute({
      grupoFacturaId: Number(dto.grupoFacturaId),
      documentoId: Number(dto.documentoId),
      usuario: {
        id: userId ? Number(userId) : null,
        email: userEmail ?? null,
        workspaceId: workspaceId ? Number(workspaceId) : null,
        empresaCodigo: empresaCodigo ?? null,
        clienteDestinoId: clienteDestinoId ? Number(clienteDestinoId) : null,
        requestId: requestId ?? null,
        correlationId: correlationId ?? null,
        origen: 'api-gateway',
      },
    });
  }

  @ApiOperation({
    summary: 'Regularizar obligación de Orden de Pago mediante Recibo por Honorarios',
  })
  @Post('finanzas/ordenes-pago/regularizar-recibo-honorario')
  async regularizarObligacionOpReciboHonorario(
    @Body() dto: { grupoFacturaId: number; documentoId: number },
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-email') userEmail?: string,
    @Headers('x-workspace-id') workspaceId?: string,
    @Headers('x-empresa-codigo') empresaCodigo?: string,
    @Headers('x-cliente-destino-id') clienteDestinoId?: string,
    @Headers('x-request-id') requestId?: string,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    return this.regularizarObligacionOpReciboHonorarioUseCase.execute({
      grupoFacturaId: Number(dto.grupoFacturaId),
      documentoId: Number(dto.documentoId),
      usuario: {
        id: userId ? Number(userId) : null,
        email: userEmail ?? null,
        workspaceId: workspaceId ? Number(workspaceId) : null,
        empresaCodigo: empresaCodigo ?? null,
        clienteDestinoId: clienteDestinoId ? Number(clienteDestinoId) : null,
        requestId: requestId ?? null,
        correlationId: correlationId ?? null,
        origen: 'api-gateway',
      },
    });
  }

  @ApiOperation({ summary: 'Anular vínculo de documento con Grupo de Factura V2' })
  @ApiParam({ name: 'id', example: 1 })
  @Post('grupo-factura-documentos/:id/anular')
  anularGrupoFacturaDocumento(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: AnularDocumentalV2Dto = {},
  ) {
    return this.grupoFacturaDocumentos.anular({ id, ...body });
  }
}
