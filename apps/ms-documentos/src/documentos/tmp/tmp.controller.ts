import { BadRequestException, Body, Controller, Get, Headers, Param, Post, UploadedFiles, UseFilters, UseInterceptors } from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { CARGA_SEGURA_MULTER_FIELDS, CARGA_SEGURA_MULTER_OPTIONS } from '../carga-segura/http/carga-segura-multer';
import { CargaSeguraHttpExceptionFilter } from '../carga-segura/http/carga-segura-http.filter';
import { resolveCargaSeguraHttpIdentity } from '../carga-segura/http/carga-segura-http.validation';
import { TmpService } from './tmp.service';
import { COMPRAS_FACTURA_ACCESS } from './tmp.repository';

@Controller('documentos/tmp')
@UseFilters(new CargaSeguraHttpExceptionFilter())
export class TmpController {
  constructor(private readonly service: TmpService) {}
  // Mismo contrato interno de identidad de carga-segura: headers de Gateway, nunca del body.
  private actor(h: Record<string, string>, read = false) {
    return resolveCargaSeguraHttpIdentity({ workspaceId: h['x-workspace-id'], empresaCodigo: h['x-empresa-codigo'],
      clienteDestinoId: h['x-cliente-destino-id'], actorId: h['x-actor-id'], userId: h['x-user-id'],
      requestId: h['x-request-id'], correlationId: h['x-correlation-id'], idempotencyKey: read ? 'consulta' : h['idempotency-key'] });
  }
  @Post()
  @UseInterceptors(FileFieldsInterceptor([...CARGA_SEGURA_MULTER_FIELDS], CARGA_SEGURA_MULTER_OPTIONS))
  reserve(@Headers() headers: Record<string, string>, @Body() body: Record<string, unknown>,
    @UploadedFiles() files: { archivo?: { originalname: string; mimetype: string; buffer: Buffer }[] }) {
    if (Object.keys(body ?? {}).some(k => k !== 'comprasFactura') || files?.archivo?.length !== 1) throw new BadRequestException('TEMP requiere únicamente un archivo');
    if (body?.comprasFactura === undefined) return this.service.reserve(this.actor(headers), files.archivo[0]);
    return this.reserveCompras(headers, body.comprasFactura, files.archivo[0]);
  }
  private async reserveCompras(headers: Record<string,string>, contextJson: unknown, file: { originalname: string; mimetype: string; buffer: Buffer }) {
    let raw: any;
    try { raw = JSON.parse(String(contextJson)); } catch { throw new BadRequestException('Contexto Compras inválido'); }
    if (!raw || Object.keys(raw).some(k => !['expedienteId','documentoBaseId'].includes(k))) throw new BadRequestException('Contexto Compras inválido');
    const actor = await this.service.comprasActor(this.actor(headers), headers.authorization, raw.expedienteId, raw.documentoBaseId);
    return this.service.reserve(this.actor(headers), file, actor[COMPRAS_FACTURA_ACCESS]);
  }
  @Post(':tempId/regularizacion-op/reemplazar')
  @UseInterceptors(
    FileFieldsInterceptor(
      [...CARGA_SEGURA_MULTER_FIELDS],
      CARGA_SEGURA_MULTER_OPTIONS,
    ),
  )
  replaceLostRegularizacionOp(
    @Headers() headers: Record<string, string>,
    @Param('tempId') id: string,
    @Body() body: Record<string, unknown>,
    @UploadedFiles()
    files: {
      archivo?: {
        originalname: string;
        mimetype: string;
        buffer: Buffer;
      }[];
    },
  ) {
    if (
      !body ||
      Object.keys(body).some(
        k => !['ordenPagoId', 'tipoRegularizador'].includes(k),
      ) ||
      files?.archivo?.length !== 1
    ) {
      throw new BadRequestException(
        'TEMP reemplazo regularización OP inválido',
      );
    }

    return this.service.replaceLostRegularizacionOp(
      Number(id),
      this.actor(headers),
      Number(body.ordenPagoId),
      body.tipoRegularizador as string,
      files.archivo[0],
    );
  }

  @Post(':tempId/regularizacion-op')
  bindRegularizacionOp(
    @Headers() headers: Record<string, string>,
    @Param('tempId') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    if (
      !body ||
      Object.keys(body).some(k => !['ordenPagoId', 'tipoRegularizador'].includes(k))
    ) {
      throw new BadRequestException('TEMP regularización OP inválida');
    }

    return this.service.bindRegularizacionOp(
      Number(id),
      this.actor(headers),
      Number(body.ordenPagoId),
      body.tipoRegularizador as string,
    );
  }

  @Get('regularizacion-op/:ordenPagoId/:tipoRegularizador')
  recoverRegularizacionOp(
    @Headers() headers: Record<string, string>,
    @Param('ordenPagoId') ordenPagoId: string,
    @Param('tipoRegularizador') tipoRegularizador: string,
  ) {
    return this.service.recoverRegularizacionOp(
      this.actor(headers, true),
      Number(ordenPagoId),
      tipoRegularizador,
    );
  }

  @Get('compras-facturas/:expedienteId/:documentoBaseId')
  async listCompras(@Headers() h: Record<string,string>, @Param('expedienteId') e: string, @Param('documentoBaseId') d: string) {
    return this.service.listCompras(await this.service.comprasActor(this.actor(h, true), h.authorization, e, d));
  }
  @Get('compras-facturas/:expedienteId/:documentoBaseId/:tempId')
  async consultCompras(@Headers() h: Record<string,string>, @Param('expedienteId') e: string, @Param('documentoBaseId') d: string, @Param('tempId') id: string) {
    return this.service.consult(Number(id), await this.service.comprasActor(this.actor(h, true), h.authorization, e, d));
  }
  @Get('compras-facturas/:expedienteId/:documentoBaseId/:tempId/preview-url')
  async previewCompras(@Headers() h: Record<string,string>, @Param('expedienteId') e: string, @Param('documentoBaseId') d: string, @Param('tempId') id: string) {
    return this.service.previewUrl(Number(id), await this.service.comprasActor(this.actor(h, true), h.authorization, e, d));
  }
  @Post('compras-facturas/:expedienteId/:documentoBaseId/:tempId/promover')
  async confirmCompras(@Headers() h: Record<string,string>, @Param('expedienteId') e: string, @Param('documentoBaseId') d: string, @Param('tempId') id: string, @Body() body: Record<string,unknown>) {
    if (!body || Object.keys(body).length !== 1 || !('confirmacionDocumental' in body || 'borradorDocumental' in body)) throw new BadRequestException('Confirmación Compras inválida');
    const actor = await this.service.comprasActor(this.actor(h, true), h.authorization, e, d, true);
    return this.service.documental(Number(id), actor, body.confirmacionDocumental ?? body.borradorDocumental, 'borradorDocumental' in body);
  }

  @Get(':tempId')
  consult(@Headers() headers: Record<string, string>, @Param('tempId') id: string) {
    return this.service.consult(Number(id), this.actor(headers, true));
  }
  @Get(':tempId/preview-url')
  previewUrl(
    @Headers() headers: Record<string, string>,
    @Param('tempId') id: string,
  ) {
    return this.service.previewUrl(
      Number(id),
      this.actor(headers, true),
    );
  }

  @Post(':tempId/promover')
  promote(@Headers() headers: Record<string, string>, @Param('tempId') id: string, @Body() body: Record<string, unknown>) {
    if (!body || Object.keys(body).length !== 1) throw new BadRequestException('Campo TEMP no permitido');
    if ('confirmacionDocumental' in body || 'borradorDocumental' in body)
      return this.service.documental(Number(id), this.actor(headers),
        body.confirmacionDocumental ?? body.borradorDocumental, 'borradorDocumental' in body);
    if (!('destinoStorageKey' in body)) throw new BadRequestException('Campo TEMP no permitido');
    return this.service.promote(Number(id), this.actor(headers), body.destinoStorageKey);
  }

  @Post(':tempId/procesar-ocr')
  procesarOcr(
    @Headers() headers: Record<string, string>,
    @Param('tempId') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    if (
      !body ||
      Object.keys(body).some(k => !['tipoEsperado', 'canalIngreso'].includes(k)) ||
      typeof body.tipoEsperado !== 'string'
    ) {
      throw new BadRequestException('TEMP OCR requiere tipoEsperado y canalIngreso opcional');
    }

    return this.service.procesarOcr(
      Number(id),
      this.actor(headers),
      body.tipoEsperado,
      body.canalIngreso,
      headers.authorization,
    );
  }

}
