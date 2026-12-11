import { ArchivadoDocumentalService } from '../../documentos/archivado/archivado-documental.service';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { sql } from '@documental/database';

import { ContenedorOperativoRepository } from '../contenedor-operativo.repository';
import { DocumentoExistenteReadonlyRepository, DocumentoExistenteV2 } from '../documento-existente-readonly.repository';
import { DocumentoOperativoPrincipalRepository } from '../documento-operativo-principal.repository';
import { GrupoFacturaRepository } from '../grupo-factura.repository';
import { AuditoriaOperativaV2Repository } from '../auditoria-operativa-v2.repository';
import { GrupoFacturaDocumentoRepository } from '../grupo-factura-documento.repository';
import { ArchivadoPostcommit } from '../../documentos/archivado/archivado-postcommit';
import { createHash } from 'node:crypto';
import { snapshotFacturaInicial, ObligacionesSnapshotRepository } from '../obligaciones-snapshot.repository';
import type {
  ContenedorOperativoRow,
  DocumentoOperativoPrincipalRow,
  GrupoFacturaRow,
  JsonObject,
} from '../documental-v2.types';
import type { SqlExecutor } from '../sql-executor';

const ESTADO_GRUPO_FACTURA_INICIAL = 'pendiente_revision';
const TIPO_DOCUMENTAL_FACTURA = 'FACTURA';

export type ContextoAutenticadoV2 = {
  id?: number | null;
  email?: string | null;
  workspaceId?: number | null;
  empresaCodigo?: string | null;
  clienteDestinoId?: number | null;
  requestId?: string | null;
  correlationId?: string | null;
  origen?: string | null;
  tienePermisoAutorizarExcepcion?: boolean;
};

export type RecepcionFacturaNm = {
  grupoFundadorId:number; reclamacionId:string;
  guias:Array<{grupoFacturaId:number;documentoId:number}>;
};
export type AsociarGrupoFacturaV2Input = {
  documentoOperativoPrincipalId: number;
  facturaDocumentoId: number;
  recepcion?: RecepcionFacturaNm;
  usuario?: ContextoAutenticadoV2;
};

export type GrupoFacturaOperativoV2 = {
  id: number;
  contenedorOperativoId: number;
  documentoOperativoPrincipalId: number;
  facturaDocumentoId: number;
  estado: string;
  vista: {
    facturaLabel: string | null;
    facturaSerie: string | null;
    facturaNumero: string | null;
    proveedorNombre: string | null;
    proveedorRuc: string | null;
    fechaEmision: string | null;
    importeTotal: number | null;
    moneda: string | null;
    nombreArchivo: string | null;
    estadoRevisionLabel: string | null;
  };
};

export type AsociarGrupoFacturaV2Result = {
  grupoFactura: GrupoFacturaOperativoV2;
  idempotente: boolean;
  workspaceDebeRefrescar: boolean;
};

export type FacturaCandidataGrupoFacturaV2 = {
  documentoId: number;
  tipoDocumental: string;
  tipoDocumentalLabel: string;
  numeroDocumento: string | null;
  facturaLabel: string | null;
  proveedorNombre: string | null;
  proveedorRuc: string | null;
  fechaEmision: string | null;
  importeTotal: number | null;
  moneda: string | null;
  estado: string | null;
  nombreArchivo: string | null;
  yaTieneGrupoFacturaV2: boolean;
  elegibleRecepcion?:boolean;
};

function crearError(message: string, code: string, details?: JsonObject) {
  return { message, code, ...(details ? { details } : {}) };
}

function normalizarEmpresa(value: string | null | undefined): string | null {
  const normalized = value?.trim().toUpperCase();
  return normalized ? normalized : null;
}

function normalizarId(value: unknown, field: string): number {
  const normalized = Number(value);
  if (!Number.isInteger(normalized) || normalized <= 0) {
    throw new ConflictException(crearError(`${field} debe ser un entero positivo`, 'PARAMETRO_INVALIDO'));
  }
  return normalized;
}

function buildFacturaLabel(factura: DocumentoExistenteV2): string | null {
  const serie = factura.serie?.trim();
  const numero = factura.numero?.trim();
  if (serie && numero) return `Factura ${serie}-${numero}`;
  if (numero) return `Factura ${numero}`;
  return factura.id ? `Factura ${factura.id}` : null;
}

function estadoRevisionLabel(estado: string | null | undefined): string | null {
  if (!estado) return null;
  const labels: Record<string, string> = {
    pendiente_revision: 'Pendiente de revisión',
    confirmado: 'Confirmado',
    observado: 'Observado',
    anulado: 'Anulado',
  };
  return labels[estado] ?? estado;
}

@Injectable()
export class AsociarGrupoFacturaV2UseCase {
  constructor(
    private readonly contenedores: ContenedorOperativoRepository,
    private readonly principales: DocumentoOperativoPrincipalRepository,
    private readonly gruposFactura: GrupoFacturaRepository,
    private readonly documentos: DocumentoExistenteReadonlyRepository,
    private readonly auditoria: AuditoriaOperativaV2Repository,
    private readonly obligacionesSnapshot: ObligacionesSnapshotRepository,
    private readonly grupoFacturaDocumentos: GrupoFacturaDocumentoRepository = new GrupoFacturaDocumentoRepository(),
    @Optional() private readonly postcommit?:ArchivadoPostcommit,
    @Optional() private readonly archivado?:ArchivadoDocumentalService,
  ) {}


  async listarFacturasCandidatas(input: {
    documentoOperativoPrincipalId: number;
    grupoFundadorId?:number;
    texto?: string | null;
    pagina?: number | null;
    limite?: number | null;
    usuario?: ContextoAutenticadoV2;
  }, executor?: SqlExecutor): Promise<FacturaCandidataGrupoFacturaV2[]> {
    const documentoOperativoPrincipalId = normalizarId(
      input.documentoOperativoPrincipalId,
      'documentoOperativoPrincipalId',
    );

    const principal = await this.principales.buscarPorId(documentoOperativoPrincipalId, executor);
    if (!principal) {
      throw new NotFoundException(
        crearError(
          'Documento Operativo Principal no encontrado',
          'DOCUMENTO_OPERATIVO_PRINCIPAL_NO_ENCONTRADO',
        ),
      );
    }

    this.validarPrincipalActivo(principal);

    const contenedor = await this.contenedores.buscarPorId(Number(principal.contenedorOperativoId), executor);
    if (!contenedor) {
      throw new NotFoundException(
        crearError(
          'Contexto operativo no encontrado para el Documento Operativo Principal',
          'DOCUMENTO_OPERATIVO_PRINCIPAL_NO_ENCONTRADO',
        ),
      );
    }

    this.validarContenedorActivo(contenedor);
    this.validarAutorizacion(contenedor, input.usuario);

    if(input.grupoFundadorId!=null){
      const id=normalizarId(input.grupoFundadorId,'grupoFundadorId');
      const grupo=await this.gruposFactura.buscarPorId(id,executor);
      if(!grupo||Number(grupo.documentoOperativoPrincipalId)!==documentoOperativoPrincipalId||grupo.estado==='anulado'
        ||grupo.nmFase!=='SIN_FACTURA'||grupo.facturaDocumentoId!=null)throw new ConflictException('NM_RECEPCION_ORIGEN_NO_ELEGIBLE');
    }
    const facturas = await this.documentos.listarFacturasCandidatas({
      empresaCodigo: contenedor.empresaCodigo,
      ...(input.grupoFundadorId!=null?{principalRecepcionId:documentoOperativoPrincipalId}:{}),
      texto: input.texto ?? undefined,
      pagina: input.pagina ?? undefined,
      limite: input.limite ?? undefined,
    }, executor);

    return facturas.map((factura) => ({
      documentoId: factura.id,
      tipoDocumental: factura.tipoDocumental,
      tipoDocumentalLabel: 'Factura',
      numeroDocumento: factura.numero,
      facturaLabel: buildFacturaLabel(factura),
      proveedorNombre: factura.razonSocialEmisor,
      proveedorRuc: factura.rucEmisor,
      fechaEmision: factura.fechaEmision,
      importeTotal: factura.montoTotal,
      moneda: factura.moneda,
      estado: factura.estado,
      nombreArchivo: factura.nombreArchivo,
      yaTieneGrupoFacturaV2: factura.yaTieneGrupoFacturaV2,
      ...(input.grupoFundadorId!=null?{elegibleRecepcion:true}:{}),
    }));
  }

  private actorRecepcion(usuario:ContextoAutenticadoV2):asserts usuario is ContextoAutenticadoV2 & {id:number;workspaceId:number;requestId:string;empresaCodigo:string;clienteDestinoId:number}{
    if(![usuario.id,usuario.workspaceId,usuario.clienteDestinoId].every(v=>Number.isSafeInteger(v)&&Number(v)>0)
      ||!usuario.requestId||!usuario.empresaCodigo)throw new BadRequestException('NM_RECEPCION_ACTOR_INVALIDO');
  }

  normalizarRecepcion(input:RecepcionFacturaNm):RecepcionFacturaNm {
    if(!input || !Number.isSafeInteger(input.grupoFundadorId)||input.grupoFundadorId<=0
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.reclamacionId??'')
      || !Array.isArray(input.guias)||input.guias.length>100
      || Object.keys(input).some(k=>!['grupoFundadorId','reclamacionId','guias'].includes(k)))
      throw new BadRequestException('NM_RECEPCION_SELECCION_INVALIDA');
    const guias=input.guias.map(g=>{
      if(!g||Object.keys(g).some(k=>!['grupoFacturaId','documentoId'].includes(k))
        || ![g.grupoFacturaId,g.documentoId].every(v=>Number.isSafeInteger(v)&&v>0))throw new BadRequestException('NM_GUIA_SELECCION_INVALIDA');
      return {grupoFacturaId:g.grupoFacturaId,documentoId:g.documentoId};
    }).sort((a,b)=>a.grupoFacturaId-b.grupoFacturaId||a.documentoId-b.documentoId);
    if(new Set(guias.map(g=>g.documentoId)).size!==guias.length)throw new BadRequestException('NM_GUIA_SELECCION_DUPLICADA');
    return {...input,guias};
  }

  /** Ordinary invoices reserve their own founder; they are not C06 receptions. */
  async prepararFacturaOrdinariaNm(tx:SqlExecutor,principalId:number,cargaId:number,
    metadata:Record<string,unknown>,fingerprint:string,usuario:ContextoAutenticadoV2){
    this.actorRecepcion(usuario);
    if(!Number.isSafeInteger(cargaId)||cargaId<=0||!/^[a-f0-9]{64}$/.test(fingerprint))
      throw new BadRequestException('NM_FACTURA_ORDINARIA_INPUT_INVALIDO');
    const [auth]=await tx`SELECT bbti_nm.nm_actor_contexto(${usuario.id}::integer,${usuario.workspaceId}::integer,${principalId}::bigint) AS contexto`;
    if(auth.contexto.empresa!==usuario.empresaCodigo||Number(auth.contexto.clienteId)!==Number(usuario.clienteDestinoId))
      throw new ForbiddenException('NM_FACTURA_ORDINARIA_CONTEXTO_NO_AUTORIZADO');
    const [comercial]=await tx`SELECT bbti_nm.nm_clave_formulario(${auth.contexto.empresa},'FACTURA',${JSON.stringify(metadata)}::jsonb) AS clave`;
    if(!comercial?.clave)throw new ConflictException('NM_FACTURA_IDENTIDAD_INCOMPLETA_O_AJENA');
    const uuid=(tag:string)=>{const h=createHash('sha256').update(tag+':'+cargaId).digest('hex');return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-a'+h.slice(17,20)+'-'+h.slice(20,32);};
    const contexto={...auth.contexto,facturaOrdinaria:{cargaOperacionId:cargaId}};
    const [grupo]=await tx`SELECT bbti_nm.nm_abrir_grupo(${principalId}::bigint,${uuid('NM_FACTURA_APERTURA')}::uuid,${fingerprint},${JSON.stringify(contexto)}::jsonb,${usuario.id}::bigint) AS id`;
    const [claim]=await tx`SELECT to_jsonb(bbti_nm.nm_r4_crear_reclamacion(${uuid('NM_FACTURA_RECLAMACION')}::uuid,'FACTURA',${grupo.id}::bigint,NULL,${principalId}::bigint,
      ${JSON.stringify(contexto)}::jsonb,${fingerprint},${comercial.clave},NULL,${usuario.id}::bigint,${usuario.workspaceId}::integer,${usuario.requestId})) AS r`;
    await tx`SELECT bbti_nm.nm_r4_vincular_carga(${claim.r.id}::uuid,${cargaId}::bigint,${usuario.id}::bigint,${usuario.workspaceId}::integer,${usuario.requestId})`;
    return {reclamacionId:String(claim.r.id),grupoFacturaId:Number(grupo.id),principalId,cargaOperacionId:cargaId,fingerprint};
  }

  async confirmarFacturaOrdinariaNm(tx:SqlExecutor,sello:{reclamacionId:string;grupoFacturaId:number;principalId:number;cargaOperacionId:number;fingerprint:string},documentoId:number,usuario:ContextoAutenticadoV2){
    this.actorRecepcion(usuario);
    const [claim]=await tx`SELECT to_jsonb(bbti_nm.nm_r4_bloquear_reclamacion(${sello.reclamacionId}::uuid)) AS r`;
    const r=claim?.r;
    if(!r||r.tipo!=='FACTURA'||Number(r.grupo_factura_id)!==sello.grupoFacturaId||Number(r.principal_id)!==sello.principalId
      ||Number(r.carga_operacion_id)!==sello.cargaOperacionId||r.fingerprint!==sello.fingerprint
      ||Number(r.contexto?.facturaOrdinaria?.cargaOperacionId)!==sello.cargaOperacionId)
      throw new ConflictException('NM_FACTURA_ORDINARIA_RECLAMACION_DIFERENTE');
    const replay=r.estado==='CONSUMIDA';
    await tx`SELECT bbti_nm.nm_r4_confirmar_factura(${r.id}::uuid,${documentoId}::integer,${sello.fingerprint},${JSON.stringify(snapshotFacturaInicial())}::jsonb,
      ${usuario.id}::integer,${usuario.workspaceId}::integer,${usuario.requestId})`;
    await this.archivado?.planificarGrupoConfirmadoNm(tx,sello.grupoFacturaId,Number(usuario.id),usuario.workspaceId??undefined);
    return {grupoFactura:await this.gruposFactura.buscarPorId(sello.grupoFacturaId,tx),idempotente:replay,workspaceDebeRefrescar:!replay};
  }

  async prepararRecepcionNm(tx:SqlExecutor,principalId:number,seleccion:RecepcionFacturaNm,
    identidad:{metadata?:Record<string,unknown>;documentoId?:number},fingerprint:string,usuario:ContextoAutenticadoV2){
    this.actorRecepcion(usuario);
    const recepcion=this.normalizarRecepcion(seleccion);
    if(![principalId,usuario.id,usuario.workspaceId].every(v=>Number.isSafeInteger(v)&&Number(v)>0)
      ||!usuario.requestId||!/^[0-9a-f]{64}$/.test(fingerprint))throw new BadRequestException('NM_RECEPCION_ACTOR_INVALIDO');
    const [auth]=await tx`SELECT bbti_nm.nm_actor_contexto(${usuario.id}::integer,${usuario.workspaceId}::integer,${principalId}::bigint) AS contexto`;
    const contexto={...auth.contexto,recepcion};
    if(contexto.empresa!==usuario.empresaCodigo||Number(contexto.clienteId)!==Number(usuario.clienteDestinoId))
      throw new ForbiddenException('NM_RECEPCION_CONTEXTO_NO_AUTORIZADO');
    const [comercial]=identidad.documentoId
      ? await tx`SELECT bbti_nm.nm_clave_fila(to_jsonb(d)) AS clave FROM documentos.documentos d
          WHERE d.id=${identidad.documentoId}::integer AND d.tipo_documental='FACTURA' AND d.estado='confirmado'
            AND bbti_nm.nm_documento_en_principal(d.id,${principalId}::bigint)`
      : await tx`SELECT bbti_nm.nm_clave_formulario(${contexto.empresa}::text,'FACTURA',${JSON.stringify(identidad.metadata)}::jsonb) AS clave`;
    if(!comercial?.clave)throw new ConflictException('NM_FACTURA_IDENTIDAD_INCOMPLETA_O_AJENA');
    const [r]=await tx`SELECT to_jsonb(bbti_nm.nm_r4_crear_reclamacion(${recepcion.reclamacionId}::uuid,'FACTURA',
      ${recepcion.grupoFundadorId}::bigint,NULL,${principalId}::bigint,${JSON.stringify(contexto)}::jsonb,
      ${fingerprint}::text,${comercial.clave}::text,${identidad.documentoId??null}::integer,
      ${usuario.id}::bigint,${usuario.workspaceId}::integer,${usuario.requestId}::text)) AS reclamacion`;
    if(r.reclamacion.estado==='CONSUMIDA')return r.reclamacion;
    const ids=[...new Set([recepcion.grupoFundadorId,...recepcion.guias.map(g=>g.grupoFacturaId)])].sort((a,b)=>a-b);
    const groups=await tx`SELECT id,nm_fase,factura_documento_id FROM documentos.grupos_factura
      WHERE id=ANY(${ids}::bigint[]) AND documento_operativo_principal_id=${principalId}::bigint
        AND origen_obligacion='FACTURA' AND estado<>'anulado' AND nm_fase='SIN_FACTURA'
        AND factura_documento_id IS NULL ORDER BY id FOR UPDATE NOWAIT`;
    if(groups.length!==ids.length)throw new ConflictException('NM_RECEPCION_ORIGEN_NO_ELEGIBLE');
    for(const guia of recepcion.guias){
      const [valid]=await tx`SELECT m.id FROM documentos.grupo_factura_documentos m JOIN documentos.documentos d ON d.id=m.documento_id
        WHERE m.grupo_factura_id=${guia.grupoFacturaId}::bigint AND m.documento_id=${guia.documentoId}::integer
          AND m.estado='activo' AND m.tipo_relacion='adjunto_guia' AND d.tipo_documental='GUIA_REMISION' AND d.estado='confirmado'
          AND NOT EXISTS(SELECT 1 FROM bbti_nm.nm_reclamaciones_documentales q WHERE q.guia_documento_id=d.id AND q.estado='ACTIVA')`;
      if(!valid)throw new ConflictException('NM_GUIA_SELECCION_NO_ELEGIBLE');
    }
    return r.reclamacion;
  }

  async confirmarRecepcionNm(tx:SqlExecutor,reclamacionId:string,documentoId:number,usuario:ContextoAutenticadoV2){
    this.actorRecepcion(usuario);
    const [locked]=await tx`SELECT to_jsonb(bbti_nm.nm_r4_bloquear_reclamacion(${reclamacionId}::uuid)) AS r`;
    const r=locked?.r,seleccion=this.normalizarRecepcion(r?.contexto?.recepcion);
    await tx`SELECT bbti_nm.nm_actor_contexto(${usuario.id}::integer,${usuario.workspaceId}::integer,${r.principal_id}::bigint)`;
    if(r.estado==='CONSUMIDA'){
      if(Number(r.documento_id)!==documentoId)throw new ConflictException('NM_REPLAY_FACTURA_DIFERENTE');
      return {grupoFactura:await this.gruposFactura.buscarPorId(seleccion.grupoFundadorId,tx),idempotente:true,workspaceDebeRefrescar:false};
    }
    if(r.estado!=='ACTIVA'||r.cancelacion_intento)throw new ConflictException('NM_RECLAMACION_NO_CONFIRMABLE');
    const [doc]=await tx`SELECT * FROM documentos.documentos WHERE id=${documentoId}::integer AND estado='confirmado' FOR UPDATE`;
    if(!doc||doc.tipo_documental!=='FACTURA')throw new ConflictException('NM_FACTURA_NO_CONFIRMADA');
    if(r.carga_operacion_id && r.documento_id==null){
      const [o]=await tx`SELECT archivo_id FROM documentos.carga_operaciones WHERE id=${r.carga_operacion_id}::bigint AND documento_id=${documentoId}::integer`;
      if(!o?.archivo_id)throw new ConflictException('NM_CANDIDATO_PROPIO_NO_ACREDITADO');
      await tx`SELECT bbti_nm.nm_r4_fijar_identidad(${r.id}::uuid,${r.fingerprint},
        ${JSON.stringify({rucEmisor:doc.ruc_emisor,serie:doc.serie,numero:doc.numero})}::jsonb,${documentoId}::integer,
        ${o.archivo_id}::integer,${usuario.id}::integer,${usuario.workspaceId}::integer,${usuario.requestId})`;
    }
    // Repeat scope/selection checks after physical I/O; never rely on an earlier snapshot.
    await this.prepararRecepcionNm(tx,Number(r.principal_id),seleccion,{documentoId},r.fingerprint,usuario);
    const founder=seleccion.grupoFundadorId;
    // Founder's complete reception stays with its identity; only explicit donor Guides move.
    const residuales:number[]=[];
    const mover=async(origen:number,destino:number,guia:number)=>{
      const old=await this.grupoFacturaDocumentos.listarPorGrupoFactura(origen,tx);
      for(const m of old.filter(m=>Number(m.documentoId)===guia&&m.estado==='activo'&&m.tipoRelacion==='adjunto_guia'))
        await this.grupoFacturaDocumentos.anular({id:Number(m.id),usuarioId:usuario.id,motivo:'NM_REGULARIZACION_SELECCION_EXPLICITA'},tx);
      const existente=await this.grupoFacturaDocumentos.buscarActivoPorGrupoDocumentoRelacion({grupoFacturaId:destino,documentoId:guia,tipoRelacion:'adjunto_guia'},tx);
      if(!existente)await this.grupoFacturaDocumentos.crear({grupoFacturaId:destino,documentoId:guia,tipoRelacion:'adjunto_guia',creadoPor:usuario.id},tx);
      // Explicit NI follows its Guide by derivation. Preserve historical unpaired NI without inference.
      await tx`UPDATE documentos.grupo_factura_documentos m SET estado='anulado',anulado_por=${usuario.id}::bigint,anulado_en=now(),
        motivo_anulacion='NM_NI_DERIVADA_DE_GUIA',actualizado_por=${usuario.id}::bigint,actualizado_en=now()
        WHERE m.grupo_factura_id=${origen}::bigint AND m.estado='activo' AND m.tipo_relacion='adjunto_nota_ingreso'
          AND EXISTS(SELECT 1 FROM documentos.documento_relaciones x WHERE x.documento_origen_id=${guia}::integer
            AND x.documento_destino_id=m.documento_id AND x.tipo_relacion='guia_ni_oc_os' AND x.nm_activa AND x.nm_principal_id=${r.principal_id}::bigint)`;
    };
    for(const g of seleccion.guias)if(g.grupoFacturaId!==founder)await mover(g.grupoFacturaId,founder,g.documentoId);
    const touched=[...new Set(seleccion.guias.map(g=>g.grupoFacturaId))].filter(id=>id!==founder);
    const cerrados:number[]=[];
    for(const id of touched){
      const changed=await tx`UPDATE documentos.grupos_factura g SET estado='anulado',anulado_por=${usuario.id}::bigint,
        anulado_en=now(),motivo_anulacion='NM_RECEPCION_VACIA_REGULARIZADA',actualizado_por=${usuario.id}::bigint,actualizado_en=now(),
        nm_evidencia=nm_evidencia||jsonb_build_array(jsonb_build_object('evento','RECEPCION_VACIA_CERRADA','reclamacionId',${reclamacionId}::uuid,'actorEfectivoId',${usuario.id}::integer,'fecha',clock_timestamp()))
        WHERE g.id=${id}::bigint AND g.nm_fase='SIN_FACTURA' AND g.factura_documento_id IS NULL
          AND NOT EXISTS(SELECT 1 FROM documentos.grupo_factura_documentos m WHERE m.grupo_factura_id=g.id AND m.estado='activo')
          AND NOT EXISTS(SELECT 1 FROM bbti_nm.nm_reclamaciones_documentales q WHERE q.grupo_factura_id=g.id AND q.estado='ACTIVA') RETURNING id`;
      if(changed.length)cerrados.push(id);else residuales.push(id);
    }
    await tx`SELECT bbti_nm.nm_r4_confirmar_factura(${reclamacionId}::uuid,${documentoId}::integer,${r.fingerprint},
      ${JSON.stringify(snapshotFacturaInicial())}::jsonb,${usuario.id}::integer,${usuario.workspaceId}::integer,${usuario.requestId})`;
    await tx`INSERT INTO core.auditoria_eventos(workspace_id,usuario_id,empresa_codigo,modulo,entidad,entidad_id,accion,descripcion,despues)
      VALUES(${usuario.workspaceId}::integer,${usuario.id}::integer,${usuario.empresaCodigo},'documental-v2','grupo_factura',${String(founder)},
        'NM_FACTURA_RECEPCION_REGULARIZADA','Regularización explícita de recepciones',
        ${JSON.stringify({reclamacionId,documentoId,seleccion,residuales,cerrados,actorEfectivoId:usuario.id})}::jsonb)`;
    await this.archivado?.planificarGrupoConfirmadoNm(tx,founder,Number(usuario.id),usuario.workspaceId??undefined);
    const files=await tx`SELECT id FROM documentos.documentos_archivos WHERE documento_id=${documentoId}::integer AND es_version_actual`;
    for(const f of files)this.postcommit?.registrar(documentoId,Number(f.id),{actorId:usuario.id,workspaceId:usuario.workspaceId});
    return {grupoFactura:await this.gruposFactura.buscarPorId(founder,tx),idempotente:false,workspaceDebeRefrescar:true,residuales,cerrados};
  }

  async execute(
    input: AsociarGrupoFacturaV2Input,
    executor?: SqlExecutor,
  ): Promise<AsociarGrupoFacturaV2Result> {
    if (!executor){const work=()=>sql.begin((tx)=>this.executeConExecutor(input,tx));return this.postcommit?this.postcommit.ejecutar(work):work();}
    if ('begin' in executor) {
      return executor.begin((tx) => this.executeConExecutor(input, tx));
    }
    return this.executeConExecutor(input, executor);
  }

  private async executeConExecutor(
    input: AsociarGrupoFacturaV2Input,
    executor: SqlExecutor,
  ): Promise<AsociarGrupoFacturaV2Result> {
    const documentoOperativoPrincipalId = normalizarId(
      input.documentoOperativoPrincipalId,
      'documentoOperativoPrincipalId',
    );
    const facturaDocumentoId = normalizarId(input.facturaDocumentoId, 'facturaDocumentoId');

    if(input.recepcion){
      const recepcion=this.normalizarRecepcion(input.recepcion);
      const fingerprint=createHash('sha256').update(JSON.stringify({principalId:documentoOperativoPrincipalId,facturaDocumentoId,recepcion})).digest('hex');
      const r=await this.prepararRecepcionNm(executor,documentoOperativoPrincipalId,recepcion,{documentoId:facturaDocumentoId},fingerprint,input.usuario??{});
      const result=await this.confirmarRecepcionNm(executor,r.id,facturaDocumentoId,input.usuario??{});
      const p=await this.principales.buscarPorId(documentoOperativoPrincipalId,executor);
      const f=await this.documentos.buscarPorId(facturaDocumentoId,executor);
      if(!p||!f||!result.grupoFactura)throw new ConflictException('NM_CONFIRMACION_RECEPCION_SIN_RESULTADO');
      return {...result,grupoFactura:this.enriquecerVista(result.grupoFactura,p,f)};
    }

    const principal = await this.principales.buscarPorId(documentoOperativoPrincipalId, executor, true);
    if (!principal) {
      throw new NotFoundException(
        crearError(
          'Documento Operativo Principal no encontrado',
          'DOCUMENTO_OPERATIVO_PRINCIPAL_NO_ENCONTRADO',
        ),
      );
    }

    this.validarPrincipalActivo(principal);

    const contenedor = await this.contenedores.buscarPorId(Number(principal.contenedorOperativoId), executor);
    if (!contenedor) {
      throw new NotFoundException(
        crearError(
          'Contexto operativo no encontrado para el Documento Operativo Principal',
          'DOCUMENTO_OPERATIVO_PRINCIPAL_NO_ENCONTRADO',
        ),
      );
    }

    this.validarContenedorActivo(contenedor);
    this.validarAutorizacion(contenedor, input.usuario);

    const factura = await this.documentos.buscarPorId(facturaDocumentoId, executor);
    if (!factura) {
      throw new NotFoundException(crearError('Factura no encontrada', 'FACTURA_NO_ENCONTRADA'));
    }

    if (factura.tipoDocumental !== TIPO_DOCUMENTAL_FACTURA) {
      throw new ConflictException(
        crearError('El documento seleccionado no es una Factura', 'DOCUMENTO_NO_ES_FACTURA'),
      );
    }

    if (factura.estado === 'anulado') {
      throw new ConflictException(
        crearError(
          'Una Factura anulada no puede fundar un Grupo de Factura.',
          'FACTURA_ANULADA',
          {
            facturaDocumentoId,
            estado: factura.estado,
          },
        ),
      );
    }

    if (factura.estado !== 'confirmado') {
      throw new ConflictException(
        crearError(
          'La Factura debe estar confirmada antes de crear un Grupo de Factura.',
          'FACTURA_NO_CONFIRMADA',
          {
            facturaDocumentoId,
            estado: factura.estado,
          },
        ),
      );
    }

    if (factura.clienteAbreviatura !== contenedor.empresaCodigo) {
      throw new ForbiddenException(
        crearError(
          'La factura no pertenece al contexto autorizado',
          'FACTURA_NO_PERTENECE_AL_CONTEXTO_AUTORIZADO',
        ),
      );
    }

    const normalizarRuc = (value: unknown) =>
      String(value ?? '').replace(/\D/g, '');

    const rucFactura = normalizarRuc(factura.rucEmisor);
    const rucPrincipal = normalizarRuc(principal.rucProveedor);

    if (!rucFactura) {
      throw new ConflictException(
        crearError(
          'La Factura debe tener un RUC emisor para asociarse a la OC/OS principal.',
          'FACTURA_RUC_EMISOR_REQUERIDO',
          { facturaDocumentoId },
        ),
      );
    }

    if (!rucPrincipal) {
      throw new ConflictException(
        crearError(
          'La OC/OS principal no tiene un RUC de proveedor registrado.',
          'PRINCIPAL_SIN_RUC_PROVEEDOR',
          {
            documentoOperativoPrincipalId,
            principalDocumentoId: principal.documentoId,
          },
        ),
      );
    }

    if (rucFactura !== rucPrincipal) {
      throw new ConflictException(
        crearError(
          'El RUC emisor de la Factura no coincide con el proveedor de la OC/OS principal.',
          'FACTURA_PROVEEDOR_NO_COINCIDE_CON_PRINCIPAL',
          {
            documentoOperativoPrincipalId,
            facturaDocumentoId,
            rucProveedorPrincipal: rucPrincipal,
            rucEmisorFactura: rucFactura,
          },
        ),
      );
    }

    const existente = await this.gruposFactura.buscarVigentePorFacturaDocumentoId(facturaDocumentoId, executor);
    if (existente) {
      if (
        existente.estado !== 'anulado' &&
        Number(existente.documentoOperativoPrincipalId) === documentoOperativoPrincipalId
      ) {
        await this.validarSnapshotExistente(existente.id, executor);
        return {
          grupoFactura: this.enriquecerVista(existente, principal, factura),
          idempotente: true,
          workspaceDebeRefrescar: false,
        };
      }

      throw new ConflictException(
        crearError('La factura ya pertenece a un Grupo de Factura persistido', 'FACTURA_YA_TIENE_GRUPO_ACTIVO', {
          grupoFacturaId: existente.id,
          facturaDocumentoId,
          estadoGrupoFactura: existente.estado,
        }),
      );
    }

    const gruposHistoricosIds =
      await this.gruposFactura.listarHistoricosPorFacturaDocumentoId(
        facturaDocumentoId,
        executor,
      );

    const metadataCreacion = this.buildMetadataCreacion({
      principal,
      contenedor,
      factura,
      usuario: input.usuario,
      gruposHistoricosIds,
    });

    let creadoInicial: GrupoFacturaRow;
    try {
      const crearGrupo = (tx: SqlExecutor) => this.gruposFactura.crear({
        documentoOperativoPrincipalId,
        facturaDocumentoId,
        estado: ESTADO_GRUPO_FACTURA_INICIAL,
        metadata: metadataCreacion,
        creadoPor: input.usuario?.id ?? null,
      }, tx);
      // PostgreSQL must roll back the failed INSERT before the recovery SELECT.
      creadoInicial = 'savepoint' in executor
        ? await executor.savepoint((tx) => crearGrupo(tx))
        : await crearGrupo(executor);
    } catch (error: any) {
      if (error?.code !== '23505') throw error;

      const recuperado =
        await this.gruposFactura.buscarVigentePorFacturaDocumentoId(
          facturaDocumentoId,
          executor,
        );

      if (
        recuperado &&
        Number(recuperado.documentoOperativoPrincipalId) ===
          documentoOperativoPrincipalId
      ) {
        await this.validarSnapshotExistente(recuperado.id, executor);
        return {
          grupoFactura: this.enriquecerVista(recuperado, principal, factura),
          idempotente: true,
          workspaceDebeRefrescar: false,
        };
      }

      throw new ConflictException(
        crearError(
          'La factura ya pertenece a otro Grupo de Factura vigente',
          'FACTURA_YA_TIENE_GRUPO_ACTIVO',
          {
            facturaDocumentoId,
            grupoFacturaId: recuperado?.id ?? null,
          },
        ),
      );
    }

    await this.obligacionesSnapshot.crear({
      grupoFacturaId: Number(creadoInicial.id),
      ...snapshotFacturaInicial(),
    }, executor);

    const metadataFinal = this.completarMetadataEntidad(metadataCreacion, Number(creadoInicial.id));
    const creado =
      (await this.gruposFactura.actualizar({
        id: Number(creadoInicial.id),
        metadata: metadataFinal,
        actualizadoPor: input.usuario?.id ?? null,
      }, executor)) ?? creadoInicial;

    await this.auditoria.registrarCreacion({
      accion: 'GRUPO_FACTURA_CREADO',
      entidad: 'grupo_factura',
      entidadId: creado.id,
      descripcion: 'Grupo de Factura creado desde operación V2.',
      empresaCodigo: contenedor.empresaCodigo,
      usuario: input.usuario,
      despues: {
        contenedorOperativoId: contenedor.id,
        documentoOperativoPrincipalId,
        grupoFacturaId: creado.id,
        facturaDocumentoId,
        gruposHistoricosIds,
        recreacion: gruposHistoricosIds.length > 0,
        documentoOperativoPrincipalDocumentoId: principal.documentoId,
        empresaCodigo: contenedor.empresaCodigo,
        estado: creado.estado,
      },
    }, executor);

    return {
      grupoFactura: this.enriquecerVista(creado, principal, factura),
      idempotente: false,
      workspaceDebeRefrescar: true,
    };
  }

  private async validarSnapshotExistente(
    grupoFacturaId: number,
    executor: SqlExecutor,
  ): Promise<void> {
    const existe =
      await this.obligacionesSnapshot.existePorGrupoFacturaId(
        Number(grupoFacturaId),
        executor,
      );

    if (!existe) {
      throw new ConflictException(
        crearError(
          'Grupo de Factura vigente sin snapshot de obligación',
          'OBLIGACION_SNAPSHOT_AUSENTE',
          { grupoFacturaId: Number(grupoFacturaId) },
        ),
      );
    }
  }

  private validarPrincipalActivo(principal: DocumentoOperativoPrincipalRow) {
    if (principal.estado !== 'activo' || principal.esPrincipalActivo !== true) {
      throw new ConflictException(
        crearError('Documento principal no activo', 'DOCUMENTO_PRINCIPAL_NO_ACTIVO'),
      );
    }
  }

  private validarContenedorActivo(contenedor: ContenedorOperativoRow) {
    if (contenedor.estado !== 'activo') {
      throw new ConflictException(
        crearError('Contexto operativo inactivo', 'CONTEXTO_OPERATIVO_INACTIVO'),
      );
    }
  }

  private validarAutorizacion(contenedor: ContenedorOperativoRow, usuario?: ContextoAutenticadoV2) {
    const empresaToken = normalizarEmpresa(usuario?.empresaCodigo);
    const empresaContenedor = normalizarEmpresa(contenedor.empresaCodigo);

    if (!empresaToken || empresaToken !== empresaContenedor) {
      throw new ForbiddenException(
        crearError(
          'Documento Operativo Principal no autorizado',
          'DOCUMENTO_OPERATIVO_PRINCIPAL_NO_AUTORIZADO',
        ),
      );
    }

    const clienteDestinoToken = usuario?.clienteDestinoId ? Number(usuario.clienteDestinoId) : null;
    const clienteDestinoContenedor = contenedor.clienteDestinoId
      ? Number(contenedor.clienteDestinoId)
      : null;

    if (
      clienteDestinoToken &&
      clienteDestinoContenedor &&
      clienteDestinoToken !== clienteDestinoContenedor
    ) {
      throw new ForbiddenException(
        crearError(
          'Principal no pertenece al contexto autorizado',
          'PRINCIPAL_NO_PERTENECE_AL_CONTEXTO_AUTORIZADO',
        ),
      );
    }
  }

  private buildMetadataCreacion(input: {
    principal: DocumentoOperativoPrincipalRow;
    contenedor: ContenedorOperativoRow;
    factura: DocumentoExistenteV2;
    usuario?: ContextoAutenticadoV2;
    gruposHistoricosIds: number[];
  }): JsonObject {
    return {
      tipoOperacion: 'GRUPO_FACTURA_CREADO',
      accion: 'GRUPO_FACTURA_CREADO',
      entidadTipo: 'grupo_factura',
      entidadId: null,
      entidad: 'grupo_factura',
      origen: 'OPERACION_DOCUMENTAL_V2',
      sprint: '2.0B',
      resultadoOperacion:
        input.gruposHistoricosIds.length > 0 ? 'RECREADO' : 'CREADO',
      gruposHistoricosIds: input.gruposHistoricosIds,
      usuario: input.usuario ?? null,
      contexto: {
        contenedorOperativoId: input.contenedor.id,
        documentoOperativoPrincipalId: input.principal.id,
        documentoOperativoPrincipalDocumentoId: input.principal.documentoId,
        facturaDocumentoId: input.factura.id,
        empresaCodigo: input.contenedor.empresaCodigo,
        tipoContexto: input.contenedor.tipoContexto,
        codigo: input.contenedor.codigo,
      },
      request: {
        requestId: input.usuario?.requestId ?? null,
        correlationId: input.usuario?.correlationId ?? null,
        origen: input.usuario?.origen ?? 'api-gateway',
      },
      compatibilidad: {
        origen: 'V2',
        documentoFundador: 'FACTURA',
        documentoV1: this.buildDocumentoV1Metadata(input.factura),
      },
    };
  }


  private completarMetadataEntidad(metadata: JsonObject, grupoFacturaId: number): JsonObject {
    return {
      ...metadata,
      entidadId: grupoFacturaId,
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
      nombreArchivo: documento.nombreArchivo,
    };
  }

  private enriquecerVista(
    grupo: GrupoFacturaRow,
    principal: DocumentoOperativoPrincipalRow,
    factura: DocumentoExistenteV2,
  ): GrupoFacturaOperativoV2 {
    return {
      id: Number(grupo.id),
      contenedorOperativoId: Number(principal.contenedorOperativoId),
      documentoOperativoPrincipalId: Number(grupo.documentoOperativoPrincipalId),
      facturaDocumentoId: Number(grupo.facturaDocumentoId),
      estado: grupo.estado,
      vista: {
        facturaLabel: buildFacturaLabel(factura),
        facturaSerie: factura.serie,
        facturaNumero: factura.numero,
        proveedorNombre: factura.razonSocialEmisor,
        proveedorRuc: factura.rucEmisor,
        fechaEmision: factura.fechaEmision,
        importeTotal: factura.montoTotal,
        moneda: factura.moneda,
        nombreArchivo: factura.nombreArchivo,
        estadoRevisionLabel: estadoRevisionLabel(grupo.estado),
      },
    };
  }
}
