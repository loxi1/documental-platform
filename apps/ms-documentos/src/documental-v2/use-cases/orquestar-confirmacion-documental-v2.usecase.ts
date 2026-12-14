import { estadoRecuperacionNm } from '../../documentos/carga-segura/nm-recuperacion';
import { randomUUID } from 'node:crypto';
import { exigirAdmisionEconomica } from '../finanzas/admision-economica';
import { TmpRepository } from '../../documentos/tmp/tmp.repository';
import { CargaSeguraRepository } from '../../documentos/carga-segura/carga-segura.repository';
import { ArchivadoMaterializacionService } from '../../documentos/archivado/archivado-materializacion.service';
import { resolverMaestroNm, extensionArchivadoDesdeMime } from '../../documentos/archivado/archivado-nomenclatura';
import { ejecutarConfirmacion } from '../../documentos/archivado/archivado-postcommit';
import { ArchivadoDocumentalService } from '../../documentos/archivado/archivado-documental.service';
import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { sql } from '@documental/database';

import { DocumentosRepository } from '../../documentos/documentos.repository';
import { DocumentoExistenteReadonlyRepository } from '../documento-existente-readonly.repository';
import { GrupoFacturaRepository } from '../grupo-factura.repository';
import { DocumentoOperativoPrincipalRepository } from '../documento-operativo-principal.repository';
import type { SqlExecutor } from '../sql-executor';
import type { AccionDecisionCorrespondencia } from '../finanzas/correspondencia-pago-factura.types';
import { MaterializarContextoOperativoV2UseCase } from './materializar-contexto-operativo-v2.usecase';
import { AsociarDocumentoPrincipalV2UseCase } from './asociar-documento-principal-v2.usecase';
import { AsociarGrupoFacturaV2UseCase, type RecepcionFacturaNm } from './asociar-grupo-factura-v2.usecase';
import { AsociarDocumentoGrupoFacturaV2UseCase } from './asociar-documento-grupo-factura-v2.usecase';

export type ConfirmacionDocumentalIntegradaInput = {
  expedienteId: number;
  documentoBaseId?: number;
  grupoFacturaId?: number | null;
  recepcion?: RecepcionFacturaNm;
  origenObligacion?: 'ORDEN_PAGO';
  tipoRelacion?: string;
  esPrincipal?: boolean;
  orden?: number;
  metadata?: Record<string, any>;
  observacion?: string;
  decisionCorrespondencia?: {
    accion: AccionDecisionCorrespondencia;
    motivo?: string | null;
  };
};

export type ConfirmacionDocumentalAudit = {
  usuarioId?: number | null;
  workspaceId?: number | null;
  requestId?: string | null;
  correlationId?: string | null;
  tienePermisoAutorizarExcepcion?: boolean;
};

const RELACIONES_ADJUNTO_V2 = new Set([
  'adjunto_guia',
  'adjunto_nota_ingreso',
  'adjunto_transferencia',
  'adjunto_detraccion',
]);

@Injectable()
export class OrquestarConfirmacionDocumentalV2UseCase {
  constructor(
    private readonly documentosLegacy: DocumentosRepository,
    private readonly documentosV2: DocumentoExistenteReadonlyRepository,
    private readonly gruposFactura: GrupoFacturaRepository,
    private readonly materializarContexto: MaterializarContextoOperativoV2UseCase,
    private readonly asociarPrincipal: AsociarDocumentoPrincipalV2UseCase,
    private readonly asociarGrupoFactura: AsociarGrupoFacturaV2UseCase,
    private readonly asociarDocumentoGrupo: AsociarDocumentoGrupoFacturaV2UseCase,
    private readonly documentosOperativosPrincipales: DocumentoOperativoPrincipalRepository,
    @Optional() private readonly archivado?: ArchivadoDocumentalService,
    @Optional() private readonly nmTmp?:TmpRepository,
    @Optional() private readonly nmCargas?:CargaSeguraRepository,
    @Optional() private readonly nmMaterializador?:ArchivadoMaterializacionService,
  ) {}

  private nmDependencias(){
    if(!this.nmCargas||!this.nmTmp||!this.nmMaterializador)throw new ConflictException('NM_COORDINADOR_NO_DISPONIBLE');
    return {cargas:this.nmCargas,tmp:this.nmTmp,materializador:this.nmMaterializador};
  }
  private nmActor(actor:any){
    if(![actor?.actorId,actor?.workspaceId].every(v=>Number.isSafeInteger(v)&&v>0)||!actor.requestId)
      throw new BadRequestException('NM_ACTOR_REQUEST_REQUERIDOS');
  }
  async listarPendientesAlmacenNm(
    query: Record<string, unknown>,
    actor: {
      actorId: number;
      workspaceId: number;
      requestId: string;
      empresaCodigo: string;
      clienteDestinoId: number;
    },
  ) {
    this.nmActor(actor);

    const id = (value: unknown, optional = false): number | null => {
      if (optional && (value === undefined || value === null))
        return null;
      if (
        typeof value !== 'string' && typeof value !== 'number' ||
        !/^[1-9][0-9]*$/.test(String(value)) ||
        !Number.isSafeInteger(Number(value))
      ) throw new BadRequestException('NM_CONTEXTO_INPUT_INVALIDO');
      return Number(value);
    };

    const expedienteId = id(query.expedienteId)!;
    const documentoBaseId = id(query.documentoBaseId)!;
    const grupoFacturaId = id(query.grupoFacturaId,true);
    const guiaDocumentoId = id(query.guiaDocumentoId,true);

    if (!actor.empresaCodigo ||
        !Number.isSafeInteger(actor.clienteDestinoId) ||
        actor.clienteDestinoId <= 0 ||
        (guiaDocumentoId !== null && grupoFacturaId === null))
      throw new BadRequestException('NM_CONTEXTO_INPUT_INVALIDO');

    const {cargas,tmp} = this.nmDependencias();

    return tmp.lockedBounded(
      `nm-discovery:${actor.empresaCodigo}:${actor.clienteDestinoId}:${documentoBaseId}`,
      c => tmp.transaction(c, tx =>
        cargas.listarPendientesAlmacenNm(tx,{
          expedienteId,
          documentoBaseId,
          grupoFacturaId,
          guiaDocumentoId,
          empresaCodigo: actor.empresaCodigo,
          clienteDestinoId: actor.clienteDestinoId,
          actorId: actor.actorId,
          workspaceId: actor.workspaceId,
        }),true),
    );
  }

  async listarPrincipalesAlmacenNm(query:Record<string,unknown>,actor:{actorId:number;workspaceId:number;requestId:string;empresaCodigo:string;clienteDestinoId:number}) {
    this.nmActor(actor);
    const texto = String(query.texto ?? '').trim(), offset = Number(query.offset ?? 0), limit = Number(query.limit ?? 21);
    if (!actor.empresaCodigo || !Number.isSafeInteger(actor.clienteDestinoId) || actor.clienteDestinoId<=0 ||
      texto.length>200 || !Number.isSafeInteger(offset) || offset<0 || offset>10000 ||
      !Number.isSafeInteger(limit) || limit<1 || limit>51) throw new BadRequestException('NM_CONSULTA_PRINCIPALES_INVALIDA');
    const {cargas,tmp}=this.nmDependencias();
    return tmp.lockedBounded(`nm-principales:${actor.workspaceId}`, c=>tmp.transaction(c,
      tx=>cargas.listarPrincipalesAlmacenNm(tx,{...actor,texto,offset,limit}),true));
  }

  async recuperarCargaNm(operacionId:number,actor:{actorId:number;workspaceId:number;requestId:string}){
    if(!Number.isSafeInteger(operacionId)||operacionId<=0)throw new BadRequestException('NM_OPERACION_ID_INVALIDA');
    this.nmActor(actor);const {cargas,tmp}=this.nmDependencias();
    return tmp.lockedBounded(`nm-read:${operacionId}`,c=>tmp.transaction(c,async tx=>{
      const o=await cargas.leerAlmacenNm(tx,operacionId,actor);
      const ocr=o.archivoId==null?[]:await tx`SELECT id,estado,metadata FROM documentos.ocr_resultados
        WHERE archivo_id=${o.archivoId}::integer AND documento_id=${o.documentoId}::integer ORDER BY id DESC`;
      const [doc]=o.documentoId?await tx`SELECT estado,nm_guia_id,
        EXISTS(SELECT 1 FROM documentos.documento_relaciones r WHERE r.documento_destino_id=documentos.documentos.id
          AND r.documento_origen_id=documentos.documentos.nm_guia_id AND r.tipo_relacion='guia_ni_oc_os' AND r.nm_activa) AS guia_vinculada
        FROM documentos.documentos WHERE id=${o.documentoId}::integer`:[];
      return {recuperacion:estadoRecuperacionNm({documentoId:o.documentoId,archivoId:o.archivoId,metadata:o.metadata,ocr,documentoEstado:doc?.estado,requiereReconciliacion:o.requiereReconciliacion}),operacionId:o.id,documentoId:o.documentoId,archivoId:o.archivoId,contexto:o.nmContextoAlmacen,
        grupoGuiaId:o.nmContextoAlmacen?.tipoDocumental==='GUIA_REMISION'?o.documentoId:o.nmContextoAlmacen?.guiaDocumentoId??null,
        ...(o.nmContextoAlmacen?.tipoDocumental==='NOTA_INGRESO'?{vinculacionGuia:{
          grupoGuiaId:o.nmContextoAlmacen.guiaDocumentoId,
          relacionConfirmada:doc?.guia_vinculada===true,origen:'RESERVA_NATIVA'}}:{}),
        revision:o.nmRevisionRecuperacion,borrador:o.metadata?.nmBorrador??null,ocr,
        confirmacion:o.metadata?.nmConfirmacion??null,requiereReconciliacion:o.requiereReconciliacion};
    },true));
  }
  async guardarBorradorNm(operacionId:number,revision:number,borrador:Record<string,unknown>,actor:{actorId:number;workspaceId:number;requestId:string}){
    if(!Number.isSafeInteger(operacionId)||operacionId<=0)throw new BadRequestException('NM_OPERACION_ID_INVALIDA');
    this.nmActor(actor);const {tmp}=this.nmDependencias();
    if(!Number.isSafeInteger(revision)||revision<0||!borrador||typeof borrador!=='object'||Array.isArray(borrador))throw new BadRequestException('NM_BORRADOR_INPUT_INVALIDO');
    return tmp.lockedBounded(`nm-draft:${operacionId}`,c=>tmp.transaction(c,async tx=>{
      const [r]=await tx`SELECT bbti_nm.nm_almacen_guardar_borrador(${operacionId}::bigint,${revision}::bigint,
        ${JSON.stringify(borrador)}::jsonb,${actor.actorId}::integer,${actor.workspaceId}::integer,${actor.requestId}) AS revision`;
      return {operacionId,revision:Number(r.revision)};
    },true));
  }
  private async exigirVinculoNiNm(tx:SqlExecutor,o:any){
    const ctx=o.nmContextoAlmacen;
    if(ctx.tipoDocumental!=='NOTA_INGRESO')return;
    if(!Number.isSafeInteger(Number(ctx.guiaDocumentoId))||Number(ctx.guiaDocumentoId)<=0)
      throw new ConflictException('NM_NI_VINCULACION_EXPLICITA_REQUERIDA');
    const guides=await tx`SELECT guia.id FROM documentos.documentos guia
      JOIN documentos.documentos ni ON ni.id=${o.documentoId}::integer AND ni.nm_guia_id=guia.id AND ni.nm_contrato
      JOIN bbti_nm.nm_reclamaciones_documentales reclamacion ON reclamacion.id=ni.nm_reclamacion_id
        AND reclamacion.tipo='NOTA_INGRESO' AND reclamacion.guia_documento_id=guia.id
        AND reclamacion.carga_operacion_id=${o.id}::bigint AND reclamacion.estado IN ('ACTIVA','CONSUMIDA')
        AND reclamacion.cancelacion_intento IS NULL AND reclamacion.principal_id=${Number(ctx.principalId)}::bigint
      JOIN documentos.grupo_factura_documentos miembro ON miembro.documento_id=guia.id
      JOIN documentos.grupos_factura grupo ON grupo.id=miembro.grupo_factura_id
      WHERE guia.id=${Number(ctx.guiaDocumentoId)}::integer AND guia.tipo_documental='GUIA_REMISION'
        AND guia.estado='confirmado' AND guia.cliente_abreviatura=${o.empresaCodigo}
        AND miembro.estado='activo' AND miembro.tipo_relacion='adjunto_guia'
        AND grupo.id=${Number(ctx.grupoOrigenId)}::bigint AND grupo.estado<>'anulado'
        AND grupo.documento_operativo_principal_id=${Number(ctx.principalId)}::bigint FOR SHARE OF guia,miembro`;
    if(guides.length!==1)throw new ConflictException('NM_NI_GUIA_CONTEXTO_NO_ACREDITADO');
  }

  async confirmarCargaNm(operacionId:number,input:{revision:number;confirmacionId:string;ocrResultadoId?:number|null;grupoGuiaId?:number;metadata:Record<string,any>},
    actor:{actorId:number;workspaceId:number;requestId:string}){
    if(!Number.isSafeInteger(operacionId)||operacionId<=0)throw new BadRequestException('NM_OPERACION_ID_INVALIDA');
    this.nmActor(actor);const {cargas,tmp,materializador}=this.nmDependencias();
    if(!Number.isSafeInteger(input?.revision)||input.revision<0||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.confirmacionId??'')
      ||!input.metadata||typeof input.metadata!=='object'||Array.isArray(input.metadata))throw new BadRequestException('NM_CONFIRMACION_INPUT_INVALIDO');
    const validar=(v:any,depth=0)=>{if(depth>6)throw new BadRequestException('NM_METADATA_INVALIDA');if(v&&typeof v==='object')for(const[k,x]of Object.entries(v)){
      if(/^(?:nm(?:_|[A-Z]|$)|r2IdentityV2$|r2RecoveryV1$|actorOriginalId$|fencingToken$|documentoBaseId$|grupoFacturaId$|guiaDocumentoId$|expedienteId$)/.test(k))throw new BadRequestException('NM_METADATA_INTERNA_NO_ADMITIDA');validar(x,depth+1);}};
    validar(input.metadata);
    const ocrId=input.ocrResultadoId==null?null:Number(input.ocrResultadoId);
    if(ocrId!==null&&(!Number.isSafeInteger(ocrId)||ocrId<=0))throw new BadRequestException('NM_OCR_NO_CORRESPONDE');
    // Discovery is authorized; immutable original identity selects the canonical mutex.
    const original=await tmp.lockedBounded(`nm-discovery:${operacionId}`,c=>tmp.transaction(c,tx=>cargas.leerAlmacenNm(tx,operacionId,actor),true));
    if(input.grupoGuiaId!==undefined){
      if(!Number.isSafeInteger(input.grupoGuiaId)||input.grupoGuiaId<=0)throw new BadRequestException('NM_GUIA_SELECCION_INVALIDA');
      if(original.nmContextoAlmacen?.tipoDocumental!=='NOTA_INGRESO'
        ||input.grupoGuiaId!==Number(original.nmContextoAlmacen.guiaDocumentoId))
        throw new ConflictException('NM_GUIA_SELECCION_CONTRADICE_RESERVA');
    }
    return tmp.lockedBounded(`${original.workspaceId}:${original.empresaCodigo}:${original.id}`,async c=>{
      const prepared=await tmp.transaction(c,async tx=>{
        const o=await cargas.leerAlmacenNm(tx,operacionId,actor),ctx=o.nmContextoAlmacen!;
        if(!o.documentoId||!o.archivoId||o.requiereReconciliacion||o.metadata?.nmCancelacionPreparada)throw new ConflictException('NM_CONFIRMACION_STALE_O_EN_CONCILIACION');
        await this.exigirVinculoNiNm(tx,o);
        const [estadoDocumento]=await tx`SELECT estado FROM documentos.documentos WHERE id=${o.documentoId}::integer FOR SHARE`;
        if(estadoRecuperacionNm({documentoId:o.documentoId,archivoId:o.archivoId,metadata:o.metadata,documentoEstado:estadoDocumento?.estado}).estado==='CONFIRMADO_SIN_RESULTADO')
          throw new ConflictException('NM_CONFIRMADO_SIN_RESULTADO_REQUIERE_CONCILIACION');
        const metadata=await this.documentosLegacy.prevalidarFormularioNm(tx,o,input.metadata);
        const payload={metadata:input.metadata,ocrResultadoId:ocrId};
        if(ctx.tipoDocumental==='NOTA_INGRESO' && !(o.metadata as any)?.nmConfirmacion?.resultado){
          const reclamo=String(o.metadata?.nmReclamacionId??'');
          const [r]=await tx`SELECT fingerprint FROM bbti_nm.nm_reclamaciones_documentales WHERE id=${reclamo}::uuid`;
          if(!r)throw new ConflictException('NM_RECLAMACION_INEXISTENTE');
          await tx`SELECT bbti_nm.nm_r4_fijar_identidad(${reclamo}::uuid,${r.fingerprint}::text,${JSON.stringify(input.metadata)}::jsonb,
            ${o.documentoId}::integer,${o.archivoId}::integer,${actor.actorId}::integer,${actor.workspaceId}::integer,${actor.requestId})`;
        }
        const [claim]=await tx`SELECT bbti_nm.nm_almacen_reclamar_confirmacion(${o.id}::bigint,${input.revision}::bigint,${input.confirmacionId}::uuid,
          ${JSON.stringify(payload)}::jsonb,${actor.actorId}::integer,${actor.workspaceId}::integer,${actor.requestId}) AS value`;
        if(claim.value.resultado)return {replay:claim.value.resultado};
        const [f]=await tx`SELECT f.*,d.nm_contrato,d.tipo_documental,co.tamano_bytes AS bytes,co.content_type AS documento_mime,
            pd.tipo_documental AS principal_tipo,pd.numero AS principal_numero
          FROM documentos.documentos_archivos f JOIN documentos.documentos d ON d.id=f.documento_id
          JOIN documentos.carga_operaciones co ON co.id=f.carga_operacion_id
          JOIN documentos.documentos_operativos_principales p ON p.id=${Number(ctx.principalId)}::bigint
          JOIN documentos.documentos pd ON pd.id=p.documento_id
          WHERE f.id=${o.archivoId}::integer AND f.documento_id=${o.documentoId}::integer AND d.nm_contrato`;
        if(!f)throw new ConflictException('NM_CANDIDATO_PROPIO_NO_ACREDITADO');
        const ruta=resolverMaestroNm({empresa:o.empresaCodigo,tipo:String(ctx.tipoDocumental),numero:String(metadata.numero??''),
          serie:metadata.serie==null?undefined:String(metadata.serie),ruc:String(metadata.rucEmisor??metadata.rucProveedor??metadata.ruc??''),
          version:Number(f.version),extension:extensionArchivadoDesdeMime(f.documento_mime),grupoOrigenId:Number(ctx.grupoOrigenId),
          principal:{tipo:f.principal_tipo,numero:f.principal_numero}});
        return {o,f,ruta,metadata,claim:claim.value};
      },true);
      if('replay'in prepared)return {...prepared.replay,grupoGuiaId:original.nmContextoAlmacen?.tipoDocumental==='GUIA_REMISION'?original.documentoId:original.nmContextoAlmacen?.guiaDocumentoId??null};
      const {o,f,ruta,metadata,claim}=prepared;
      return ejecutarConfirmacion(this.archivado,()=>materializador.conMaestroNm(f,ruta,'MAESTRO_RECEPCION',plan=>tmp.transaction(c,async tx=>{
        const current=await cargas.leerAlmacenNm(tx,operacionId,actor),ctx=current.nmContextoAlmacen!;
        await tx`SELECT id FROM documentos.grupos_factura WHERE id=${Number(ctx.grupoOrigenId)}::bigint FOR UPDATE NOWAIT`;
        if(ctx.tipoDocumental==='NOTA_INGRESO')await tx`SELECT bbti_nm.nm_r4_bloquear_reclamacion(${String(current.metadata?.nmReclamacionId)}::uuid)`;
        await this.exigirVinculoNiNm(tx,current);
        const [reserved]=await tx`SELECT bbti_nm.nm_almacen_reclamar_confirmacion(${o.id}::bigint,${input.revision}::bigint,${claim.id}::uuid,
          ${JSON.stringify({metadata:input.metadata,ocrResultadoId:ocrId})}::jsonb,${actor.actorId}::integer,${actor.workspaceId}::integer,${actor.requestId}) AS value`;
        if(reserved.value.resultado)return reserved.value.resultado;
        await materializador.aplicarMaestroNm(tx,plan);
        const confirmed=await this.documentosLegacy.confirmarAlmacenNmConExecutor(tx,current,metadata,ocrId,actor.actorId);
        await this.confirmarConExecutor(tx,ocrId??0,{expedienteId:o.expedienteId!,documentoBaseId:Number(ctx.documentoBaseId),grupoFacturaId:Number(ctx.grupoOrigenId)},
          {usuarioId:actor.actorId,workspaceId:actor.workspaceId,requestId:actor.requestId},confirmed);
        if(ctx.tipoDocumental==='NOTA_INGRESO'){
          const claimId=String(current.metadata?.nmReclamacionId);
          await tx`INSERT INTO documentos.documento_relaciones(documento_origen_id,documento_destino_id,tipo_relacion,nm_principal_id,nm_activa,nm_evidencia)
            VALUES(${Number(ctx.guiaDocumentoId)}::integer,${o.documentoId}::integer,'guia_ni_oc_os',${Number(ctx.principalId)}::bigint,true,
              jsonb_build_array(jsonb_build_object('evento','NI_CONFIRMADA','actorEfectivoId',${actor.actorId}::integer,'requestId',${actor.requestId}::text,'fecha',clock_timestamp())))`;
          const [r]=await tx`SELECT fingerprint FROM bbti_nm.nm_reclamaciones_documentales WHERE id=${claimId}::uuid`;
          await tx`SELECT bbti_nm.nm_r4_consumir_reclamacion(${claimId}::uuid,${o.documentoId}::integer,${r.fingerprint}::text,
            ${actor.actorId}::bigint,${actor.workspaceId}::integer,${actor.requestId})`;
        }
        const [result]=await tx`SELECT bbti_nm.nm_almacen_registrar_confirmacion(${o.id}::bigint,${claim.id}::uuid,
          ${o.documentoId}::integer,${o.archivoId}::integer,${actor.actorId}::integer,${actor.workspaceId}::integer,${actor.requestId}) AS value`;
        return {...result.value,grupoGuiaId:ctx.tipoDocumental==='GUIA_REMISION'?o.documentoId:ctx.guiaDocumentoId??null};
      },true)));
    });
  }

  execute(
    ocrResultadoId: number,
    input: ConfirmacionDocumentalIntegradaInput,
    audit: ConfirmacionDocumentalAudit = {},
  ) {
    return ejecutarConfirmacion(this.archivado,()=>sql.begin((tx) =>
      this.confirmarConExecutor(tx, ocrResultadoId, input, audit),
    ));
  }

  executeManualFactura(
    params: {
      documentoId: number;
      archivoId: number;
    },
    input: ConfirmacionDocumentalIntegradaInput,
    audit: ConfirmacionDocumentalAudit = {},
  ) {
    return ejecutarConfirmacion(this.archivado,()=>sql.begin(async (tx) => {
      const validacionManual =
        await this.documentosLegacy.crearValidacionManualFacturaConExecutor(
          tx,
          params,
        );

      return this.confirmarConExecutor(
        tx,
        Number(validacionManual.id),
        {
          ...input,
          metadata: {
            ...(input.metadata ?? {}),
            tipoDocumental: 'FACTURA',
          },
        },
        audit,
      );
    }));
  }

  async executeRecuperacionAlmacen(documentoId: number, archivoId: number, input: any, usuarioId?: number) {
    // Classification is persisted. No client flag, filename or path selects the native contract.
    const [identity]=await sql`SELECT d.nm_contrato,f.carga_operacion_id FROM documentos.documentos d
      JOIN documentos.documentos_archivos f ON f.documento_id=d.id WHERE d.id=${documentoId}::integer AND f.id=${archivoId}::integer`;
    if(identity?.nm_contrato===true){
      const actor={actorId:usuarioId??input.scope?.actorId,workspaceId:input.scope?.workspaceId,requestId:input.requestId};
      this.nmActor(actor);
      const {tmp,cargas}=this.nmDependencias();
      const original=await tmp.lockedBounded(`nm-recovery:${identity.carga_operacion_id}`,c=>tmp.transaction(c,
        tx=>cargas.leerAlmacenNm(tx,Number(identity.carga_operacion_id),actor),true));
      const ctx=original.nmContextoAlmacen!;
      if(Number(original.documentoId)!==documentoId||Number(original.archivoId)!==archivoId
        ||original.empresaCodigo!==input.scope.empresa||Number(original.clienteDestinoId)!==input.scope.clienteDestinoId
        ||Number(original.expedienteId)!==input.contexto.expedienteId
        ||Number(ctx.documentoBaseId)!==input.contexto.documentoBaseId||Number(ctx.grupoOrigenId)!==input.contexto.grupoFacturaId)
        throw new ConflictException('NM_RECUPERACION_CONTEXTO_INCOMPATIBLE');
      if(ctx.tipoDocumental==='NOTA_INGRESO'&&!ctx.guiaDocumentoId)
        throw new ConflictException('NM_NI_VINCULACION_EXPLICITA_REQUERIDA');
      return this.confirmarCargaNm(original.id,{revision:Number(original.nmRevisionRecuperacion),
        confirmacionId:(original.metadata as any)?.nmConfirmacion?.id??randomUUID(),
        ocrResultadoId:input.ocrResultadoId??null,grupoGuiaId:input.grupoGuiaId,metadata:input.metadata},actor);
    }
    return ejecutarConfirmacion(this.archivado,()=>sql.begin(async tx => {
      const confirmado = await this.documentosLegacy.confirmarRecuperacionAlmacenConExecutor(tx, documentoId, archivoId, input, usuarioId);
      return this.confirmarConExecutor(tx, input.ocrResultadoId ?? 0, {
        expedienteId: input.contexto.expedienteId, documentoBaseId: input.contexto.documentoBaseId,
        grupoFacturaId: input.contexto.grupoFacturaId,
      }, { usuarioId }, confirmado);
    }));
  }

  normalizarRecepcionNm(input:RecepcionFacturaNm){return this.asociarGrupoFactura.normalizarRecepcion(input);}

  async prepararFacturaOrdinariaNm(c:any,row:any,input:any,actor:any,fingerprint:string){
    if(input.tipoDocumental!=='FACTURA'||input.recepcion||input.grupoFacturaId!=null)
      throw new BadRequestException('NM_FACTURA_ORDINARIA_GRUPO_CLIENTE_NO_ADMITIDO');
    const {tmp,cargas}=this.nmDependencias();
    return tmp.transaction(c,async tx=>{
      const [current]=await tx`SELECT * FROM documentos.carga_operaciones WHERE id=${row.id} FOR UPDATE`;
      await tmp.assertDocumentalScope(tx,current,input);
      const contexto=await cargas.contextoAlmacenNm(tx,{...actor,expedienteId:input.expedienteId,documentoBaseId:input.documentoBaseId});
      const sello=await this.asociarGrupoFactura.prepararFacturaOrdinariaNm(tx,Number(contexto.principalId),Number(row.id),input.metadata,fingerprint,
        {id:actor.actorId,workspaceId:actor.workspaceId,empresaCodigo:actor.empresaCodigo,clienteDestinoId:actor.clienteDestinoId,requestId:actor.requestId});
      await tmp.saveDocumentalMetadata(tx,Number(row.id),{...current.metadata,facturaNm:sello,borradorDocumental:input,documentalFingerprint:fingerprint});
      return sello;
    },true);
  }

  async prepararFacturaRecepcionNm(c:any,row:any,input:any,actor:any,fingerprint:string){
    const {tmp,cargas}=this.nmDependencias();
    return tmp.transaction(c,async tx=>{
      await tmp.assertDocumentalScope(tx,row,input);
      const contexto=await cargas.contextoAlmacenNm(tx,{...actor,expedienteId:input.expedienteId,
        documentoBaseId:input.documentoBaseId,grupoFacturaId:input.recepcion.grupoFundadorId});
      const usuario={id:actor.actorId,workspaceId:actor.workspaceId,empresaCodigo:actor.empresaCodigo,
        clienteDestinoId:actor.clienteDestinoId,requestId:actor.requestId};
      const r=await this.asociarGrupoFactura.prepararRecepcionNm(tx,Number(contexto.principalId),input.recepcion,{metadata:input.metadata},fingerprint,usuario);
      await tx`SELECT bbti_nm.nm_r4_vincular_carga(${r.id}::uuid,${row.id}::bigint,${actor.actorId}::bigint,
        ${actor.workspaceId}::integer,${actor.requestId})`;
      return {reclamacionId:r.id,principalId:Number(contexto.principalId),fingerprint,
        grupoFacturaId:Number(input.recepcion.grupoFundadorId),cargaOperacionId:Number(row.id)};
    },true);
  }

  async integrarTemporalConExecutor(tx: SqlExecutor, confirmado: any,
    input: ConfirmacionDocumentalIntegradaInput, audit: ConfirmacionDocumentalAudit, facturaOrdinaria?:any) {
    return this.confirmarConExecutor(tx, Number(confirmado.ocrResultado?.id ?? 0), input, audit, confirmado,facturaOrdinaria);
  }

  private async confirmarConExecutor(
    tx: SqlExecutor,
    ocrResultadoId: number,
    input: ConfirmacionDocumentalIntegradaInput,
    audit: ConfirmacionDocumentalAudit,
    confirmadoPrevio?: any,
    facturaOrdinaria?:any,
  ) {
      await exigirAdmisionEconomica(tx,{grupoFacturaId:input.grupoFacturaId,tipoRelacion:input.tipoRelacion});
      const confirmado = confirmadoPrevio ?? await this.documentosLegacy.confirmarOcrResultadoConExpedienteConExecutor(
        tx,
        ocrResultadoId,
        input,
        audit.usuarioId ?? undefined,
      );

      if (!confirmado) return null;

      const expediente = confirmado.expediente;
      const documentoId = Number(confirmado.documento?.id ?? NaN);
      const tipoDocumental = String(confirmado.tipoDocumental ?? '').trim().toUpperCase();
      const tipoRelacion = String(confirmado.tipoRelacion ?? '').trim().toLowerCase();

      if (!Number.isInteger(documentoId) || documentoId <= 0) {
        throw new ConflictException({
          code: 'DOCUMENTO_CONFIRMADO_INVALIDO',
          message: 'La confirmación V1 no devolvió un documento válido',
        });
      }

      const esPrincipalOperativoV2 =
        confirmado.vinculo?.es_principal === true &&
        ['OC', 'OS'].includes(tipoDocumental);
      const esFacturaGrupoV2 =
        tipoDocumental === 'FACTURA' &&
        confirmado.vinculo?.es_principal !== true;
      const esAdjuntoGrupoV2 = RELACIONES_ADJUNTO_V2.has(tipoRelacion);

      if (!esPrincipalOperativoV2 && !esFacturaGrupoV2 && !esAdjuntoGrupoV2) {
        const id = documentoId;
        if (Number.isSafeInteger(id)&&id>0) await this.archivado?.registrarDocumentoConfirmado(tx,id,audit.usuarioId??null,'CONFIRMACION_DOCUMENTAL',
          confirmado.ocrResultado?.archivo_id?Number(confirmado.ocrResultado.archivo_id):undefined,audit.workspaceId??undefined);
        return {
          ...confirmado,
          documentalV2: null,
        };
      }

      const usuario = {
        id: audit.usuarioId ?? null,
        workspaceId:audit.workspaceId??null,
        empresaCodigo: String(expediente?.empresaCodigo ?? '').trim().toUpperCase(),
        clienteDestinoId: Number(expediente?.clienteDestinoId ?? NaN),
        requestId: audit.requestId ?? null,
        correlationId: audit.correlationId ?? audit.requestId ?? null,
        origen: 'confirmacion-ocr-integrada',
        tienePermisoAutorizarExcepcion:
          audit.tienePermisoAutorizarExcepcion === true,
      };

      const contexto = await this.materializarContexto.execute(
        {
          expedienteId: Number(expediente.id),
          usuario,
        },
        tx,
      );

      const documentoBaseId = esPrincipalOperativoV2
        ? documentoId
        : Number(confirmado.documentoBaseId ?? input.documentoBaseId ?? NaN);

      if (!Number.isInteger(documentoBaseId) || documentoBaseId <= 0) {
        throw new BadRequestException({
          code: 'DOCUMENTO_BASE_REQUERIDO',
          message: 'Debe resolverse un documento principal OC/OS para materializar V2',
        });
      }

      const documentoBase = await this.documentosV2.buscarPorId(documentoBaseId, tx);
      if (!documentoBase) {
        throw new NotFoundException({
          code: 'DOCUMENTO_BASE_NO_ENCONTRADO',
          message: `Documento base ${documentoBaseId} no encontrado`,
        });
      }

      const tipoPrincipal = String(documentoBase.tipoDocumental ?? '').trim().toUpperCase();
      const principal =
        tipoPrincipal === 'ORDEN_PAGO'
          ? {
              documentoOperativoPrincipal:
                await this.documentosOperativosPrincipales.buscarActivoPorDocumentoId(
                  documentoBaseId,
                  tx,
                ),
            }
          : await this.asociarPrincipal.execute(
              {
                contenedorOperativoId: contexto.contenedorOperativo.id,
                documentoId: documentoBaseId,
                tipoPrincipal,
                crearProveedorSiNoExiste: esPrincipalOperativoV2,
                usuario,
              },
              tx,
            );

      if (tipoPrincipal === 'ORDEN_PAGO') {
        const op = principal.documentoOperativoPrincipal;
        if (
          !op ||
          Number(op.documentoId) !== documentoBaseId ||
          op.tipoPrincipal !== 'ORDEN_PAGO' ||
          op.estado !== 'activo' ||
          op.esPrincipalActivo !== true ||
          Number(op.contenedorOperativoId) !== Number(contexto.contenedorOperativo.id)
        ) {
          throw new ConflictException({
            code: 'PRINCIPAL_OP_EXISTENTE_INVALIDO',
            message: 'El principal OP existente no corresponde al documento y contexto activo',
          });
        }
      }

      if (!principal.documentoOperativoPrincipal) {
        throw new NotFoundException({
          code: 'PRINCIPAL_OPERATIVO_NO_ENCONTRADO',
          message: `No existe principal operativo activo para documento base ${documentoBaseId}`,
        });
      }

      let grupoFactura: any = null;
      let documentoGrupoFactura: any = null;

      if (esFacturaGrupoV2) {
        if(facturaOrdinaria&&Number(facturaOrdinaria.principalId)!==Number(principal.documentoOperativoPrincipal.id))
          throw new ConflictException('NM_FACTURA_ORDINARIA_PRINCIPAL_DIFERENTE');
        if (input.origenObligacion !== 'ORDEN_PAGO') {
          grupoFactura = input.recepcion
            ? await this.asociarGrupoFactura.confirmarRecepcionNm(tx,input.recepcion.reclamacionId,documentoId,usuario)
            : facturaOrdinaria
            ? await this.asociarGrupoFactura.confirmarFacturaOrdinariaNm(tx,facturaOrdinaria,documentoId,usuario)
            : await this.asociarGrupoFactura.execute(
            {
              documentoOperativoPrincipalId: principal.documentoOperativoPrincipal.id,
              facturaDocumentoId: documentoId,
              ...(input.recepcion?{recepcion:input.recepcion}:{}),
              usuario,
            },
            tx,
          );
        }
      } else if (esAdjuntoGrupoV2) {
        const grupoFacturaId = await this.resolverGrupoFacturaId(
          principal.documentoOperativoPrincipal.id,
          input.grupoFacturaId,
          tx,
        );

        documentoGrupoFactura = await this.asociarDocumentoGrupo.execute(
          {
            grupoFacturaId,
            documentoId,
            tipoRelacion,
            usuario,
            ...(input.decisionCorrespondencia
              ? { decisionCorrespondencia: input.decisionCorrespondencia }
              : {}),
          },
          tx,
        );

        const accionDecision = input.decisionCorrespondencia?.accion;
        if (
          accionDecision === 'ACEPTAR' ||
          accionDecision === 'OBSERVAR' ||
          accionDecision === 'AUTORIZAR_EXCEPCION'
        ) {
          const consumida = await this.documentosLegacy.consumirValidacionPendientePagoConExecutor(
            tx,
            ocrResultadoId,
            accionDecision,
            input.decisionCorrespondencia?.motivo ?? null,
            ...(input.origenObligacion === 'ORDEN_PAGO' && accionDecision === 'OBSERVAR' ? [{
              version: 1,
              identidad: {
                ocrResultadoId, documentoId,
                archivoId: Number(confirmado.ocrResultado?.archivo_id),
                expedienteId: Number(expediente.id), documentoBaseId, grupoFacturaId,
                facturaDocumentoId: null,
              },
              request: { metadata: input.metadata ?? {}, observacion: input.observacion ?? null },
              evaluacion: documentoGrupoFactura?.correspondencia ?? null,
            }] : []),
          );
          if (input.origenObligacion === 'ORDEN_PAGO' && accionDecision === 'OBSERVAR' && !consumida) {
            throw new ConflictException({ code: 'PAGO_OBSERVACION_NO_CONSUMIDA', message: 'No se pudo registrar la observación de forma consistente' });
          }
        }
      }

      const documentoArchivo = documentoId;
      if (Number.isSafeInteger(documentoArchivo) && documentoArchivo>0)
        await this.archivado?.registrarDocumentoConfirmado(tx,documentoArchivo,audit.usuarioId??null,'CONFIRMACION_DOCUMENTAL',
          confirmado.ocrResultado?.archivo_id?Number(confirmado.ocrResultado.archivo_id):undefined,audit.workspaceId??undefined);
      return {
        ...confirmado,
        documentalV2: {
          contenedorOperativo: contexto.contenedorOperativo,
          documentoOperativoPrincipal: principal.documentoOperativoPrincipal,
          grupoFactura: grupoFactura?.grupoFactura ?? null,
          documentoGrupoFactura: documentoGrupoFactura?.documentoGrupoFactura ?? null,
          correspondencia: documentoGrupoFactura?.correspondencia ?? null,
        },
      };
  }

  private async resolverGrupoFacturaId(
    documentoOperativoPrincipalId: number,
    grupoFacturaIdSolicitado: number | null | undefined,
    tx: SqlExecutor,
  ): Promise<number> {
    const grupos = (await this.gruposFactura.listarPorDocumentoOperativoPrincipal(
      documentoOperativoPrincipalId,
      tx,
    )).filter((grupo) => grupo.estado !== 'anulado');

    if (grupoFacturaIdSolicitado != null) {
      const grupoFacturaId = Number(grupoFacturaIdSolicitado);
      const grupo = grupos.find((item) => Number(item.id) === grupoFacturaId);

      if (!grupo) {
        throw new ConflictException({
          code: 'GRUPO_FACTURA_NO_PERTENECE_AL_PRINCIPAL',
          message: 'El Grupo Factura indicado no pertenece al principal operativo seleccionado',
          details: { documentoOperativoPrincipalId, grupoFacturaId },
        });
      }

      return grupoFacturaId;
    }

    if (grupos.length === 0) {
      throw new ConflictException({
        code: 'GRUPO_FACTURA_REQUERIDO',
        message: 'El principal seleccionado todavía no tiene un Grupo Factura activo',
        details: { documentoOperativoPrincipalId },
      });
    }

    if (grupos.length > 1) {
      throw new ConflictException({
        code: 'GRUPO_FACTURA_AMBIGUO',
        message: 'Existen varios Grupos Factura activos; debe indicar grupoFacturaId',
        details: {
          documentoOperativoPrincipalId,
          gruposFacturaIds: grupos.map((grupo) => Number(grupo.id)),
        },
      });
    }

    return Number(grupos[0].id);
  }
}
