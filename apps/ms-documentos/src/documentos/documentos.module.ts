import { OcrSourceService } from './ocr-source/ocr-source.service';
import { OcrSourceResolver } from './ocr-source/ocr-source.resolver';
import { ArchivadoCoreModule } from './archivado/archivado-core.module';
import { ArchivadoRuntimeService } from './archivado/archivado-runtime.service';
import { ArchivadoController } from './archivado/archivado.controller';
import { ArchivadoDocumentalService } from './archivado/archivado-documental.service';
import { TmpController } from './tmp/tmp.controller';
import { OrdenPagoCreacionController } from './orden-pago/orden-pago-creacion.controller';
import { OrdenPagoArchivoService } from './orden-pago/orden-pago-archivo.service';
import { OrdenPagoArchivoRepository } from './orden-pago/orden-pago-archivo.repository';
import { TmpService } from './tmp/tmp.service';
import { TmpRepository } from './tmp/tmp.repository';
import { FacturaTempMaterializationController } from './factura-temp/factura-temp-materialization.controller';
import { FacturaTempMaterializationRepository } from './factura-temp/factura-temp-materialization.repository';
import { FacturaTempMaterializationService } from './factura-temp/factura-temp-materialization.service';
import { ReciboHonorarioTempMaterializationController } from './recibo-honorario-temp/recibo-honorario-temp-materialization.controller';
import { ReciboHonorarioTempMaterializationRepository } from './recibo-honorario-temp/recibo-honorario-temp-materialization.repository';
import { ReciboHonorarioTempMaterializationService } from './recibo-honorario-temp/recibo-honorario-temp-materialization.service';
import { Module } from '@nestjs/common';

import { DocumentoEventosModule } from '../documento-eventos/documento-eventos.module';
import { DocumentalV2Module } from '../documental-v2/documental-v2.module';
import { CARGA_SEGURA_STORAGE } from './carga-segura/carga-segura.constants';
import { CargaSeguraCompensation } from './carga-segura/carga-segura.compensation';
import { CargaSeguraPersistence } from './carga-segura/carga-segura.persistence';
import { CargaSeguraRepository } from './carga-segura/carga-segura.repository';
import { CargaSeguraService } from './carga-segura/carga-segura.service';
import { CargaSeguraController } from './carga-segura/http/carga-segura.controller';
import { R2CargaSeguraStorage } from './carga-segura/carga-segura.storage';
import { DocumentosController } from './documentos.controller';
import { DocumentosPreviewService } from './documentos-preview.service';
import { DocumentosRepository } from './documentos.repository';
import { DocumentosService } from './documentos.service';
import { DocumentosUploadService } from './documentos-upload.service';
import { PeriodoDocumentalR2Repository } from './periodo-documental-r2.repository';

@Module({
  imports: [ArchivadoCoreModule, DocumentoEventosModule, DocumentalV2Module],
  controllers: [ArchivadoController, DocumentosController, CargaSeguraController, TmpController, OrdenPagoCreacionController, FacturaTempMaterializationController, ReciboHonorarioTempMaterializationController],
  providers: [
    OcrSourceService, OcrSourceResolver,
    TmpService, TmpRepository,
    FacturaTempMaterializationRepository,
    FacturaTempMaterializationService,
    ReciboHonorarioTempMaterializationRepository,
    ReciboHonorarioTempMaterializationService,
    OrdenPagoArchivoService, OrdenPagoArchivoRepository,
    DocumentosService,
    DocumentosRepository,
    DocumentosPreviewService,
    DocumentosUploadService,
    PeriodoDocumentalR2Repository,
    CargaSeguraRepository,
    CargaSeguraPersistence,
    CargaSeguraCompensation,
    CargaSeguraService,
  ],
  exports: [CargaSeguraService],
})
export class DocumentosModule {}
