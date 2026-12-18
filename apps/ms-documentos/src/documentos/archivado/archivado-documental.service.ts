import { seleccionarOriginalVersion, type VersionFocal } from './archivado-version-focal';
import { exigirIdentidadVersionNm } from '../nm-identidad-version';
import { idArchivadoDevAdmitido } from './archivado-seguridad';
import { resolverFechaDocumentalR2 } from '../periodo-documental-r2.fecha';
import { resolverPeriodoDesdeRelacionesR2 } from '../periodo-documental-r2.resolver';
import type { ArchivadoMaterializacionService } from './archivado-materializacion.service';
import { ArchivadoPostcommit } from './archivado-postcommit';
import { conExclusionFisica } from './archivado-exclusion';
import { createHash } from 'node:crypto';
import { Injectable, Optional, Inject, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ArchivadoRepository, type ArchivadoSql } from './archivado.repository';
import { resolverNombreArchivado, resolverMaestroNm, extensionArchivadoDesdeMime } from './archivado-nomenclatura';

type Executor = { unsafe: (query: string, values: any[]) => PromiseLike<any[]> };
function adapter(tx: Executor): ArchivadoSql {
  return { query: async <T>(query: string, values: unknown[]) => await tx.unsafe(query,values) as T[] };
}
function reservaEstable(parts: unknown[]): string {
  const h=createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0,32);
  return `${h.slice(0,8)}-${h.slice(8,12)}-8${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20)}`;
}
export type ReservaDocumental = { reservaId: string; key: string; nmContrato?:true; nmClase?:'MAESTRO_OC_OS'|'CUSTODIA_CONTABLE' };

/** Domain bridge using existing period rules and writers; NAS remains exclusively postcommit. */
@Injectable()
export class ArchivadoDocumentalService {
  constructor(private readonly config: ConfigService, @Optional() private readonly postcommit?: ArchivadoPostcommit,
    @Optional() @Inject('ARCHIVADO_MATERIALIZACION') private readonly materializacion?:ArchivadoMaterializacionService) {}
  conConfirmacion<T>(work: () => Promise<T>): Promise<T> {
    // Release the materialization session/exclusion before dispatching physical work.
    const commit=()=>this.habilitado() && this.materializacion ? this.materializacion.conSesion(work) : work();
    return this.postcommit ? this.postcommit.ejecutar(commit) : commit();
  }
  habilitado(): boolean { return this.config.get<string>('R2_NAS_ARCHIVE_ENABLED') === 'true'; }

  async prepararCompras(tx: Executor, row: any, input: any, tecnico: string, actor: any, fingerprint: string, facturaOrdinaria?:{reclamacionId:string;grupoFacturaId:number;cargaOperacionId:number;fingerprint:string}): Promise<{
    destination: string; reserva: ReservaDocumental | null; bloqueo?: string;
  }> {
    if (!this.habilitado()) return { destination: tecnico, reserva: null };
    if(this.config.get<string>('NODE_ENV')==='development'&&!idArchivadoDevAdmitido(row.id,this.config.get<string>('R2_NAS_DEV_ACCEPTANCE_MIN_CARGA_ID')))
      throw new ConflictException('ARCHIVADO_ORIGEN_DEV_ANTERIOR');
    // Consume the period/company path already resolved by the existing domain flow.
    const parts=tecnico.split('/');
    if(parts.length!==5||parts[0]!=='documentos'||parts[3]!==row.empresa_codigo) throw new Error('ARCHIVADO_JERARQUIA_NO_COINCIDE');
    const metadata=input.metadata;
    const maestro=['OC','OS'].includes(input.tipoDocumental);
    let principal: { tipo: 'OC'|'OS'|'OP'; numero: string } | undefined;
    if(['FACTURA','RECIBO_HONORARIO','GUIA_REMISION','NOTA_INGRESO','TRANSFERENCIA','PAGO_TRANSFERENCIA','DETRACCION','PAGO_DETRACCION'].includes(input.tipoDocumental)) {
      const rows=input.origen==='REGULARIZACION_OP' ? await tx.unsafe(`SELECT d.tipo_documental,d.numero
        FROM documentos.documentos d JOIN documentos.documentos_operativos_principales p ON p.documento_id=d.id
        JOIN documentos.contenedores_operativos c ON c.id=p.contenedor_operativo_id
        WHERE d.id=$1 AND p.tipo_principal='ORDEN_PAGO' AND d.tipo_documental='ORDEN_PAGO'
          AND p.estado='activo' AND p.es_principal_activo=true AND c.estado='activo' AND d.estado='confirmado'
          AND c.empresa_codigo=$2 AND c.cliente_destino_id=$3
          AND c.expediente_v1_id IS NOT DISTINCT FROM $4::bigint`,
          [input.documentoBaseId,row.empresa_codigo,row.cliente_destino_id,input.expedienteId])
        : await tx.unsafe(`SELECT d.tipo_documental,coalesce(d.numero,d.metadata->>'numero') AS numero
        FROM documentos.documentos d WHERE d.id=$1 AND d.estado='confirmado'
        AND d.tipo_documental IN('OC','OS') AND EXISTS(SELECT 1 FROM documentos.documentos_archivos f
          WHERE f.documento_id=d.id AND f.empresa_codigo=$2 AND f.cliente_destino_id=$3 AND f.expediente_id=$4)`,
        [input.documentoBaseId,row.empresa_codigo,row.cliente_destino_id,input.expedienteId]);
      if(rows.length!==1) throw new Error('ARCHIVADO_PRINCIPAL_NO_ACREDITADO');
      principal={tipo:rows[0].tipo_documental==='ORDEN_PAGO'?'OP':rows[0].tipo_documental,numero:String(rows[0].numero??'')};
    }
    if(facturaOrdinaria){
      const proof=await tx.unsafe(`SELECT q.id FROM bbti_nm.nm_reclamaciones_documentales q
        JOIN documentos.carga_operaciones o ON o.id=q.carga_operacion_id
        WHERE q.id=$1::uuid AND q.grupo_factura_id=$2::bigint AND o.id=$3::bigint
          AND q.tipo='FACTURA' AND q.estado IN ('ACTIVA','CONSUMIDA') AND q.cancelacion_intento IS NULL
          AND q.fingerprint=$4 AND o.empresa_codigo=$5 AND o.cliente_destino_id=$6
          AND (q.contexto->>'expedienteId')::bigint=$7
          AND (q.contexto#>>'{facturaOrdinaria,cargaOperacionId}')::bigint=o.id`,
        [facturaOrdinaria.reclamacionId,facturaOrdinaria.grupoFacturaId,row.id,fingerprint,row.empresa_codigo,row.cliente_destino_id,input.expedienteId]);
      if(proof.length!==1||facturaOrdinaria.cargaOperacionId!==Number(row.id)||facturaOrdinaria.fingerprint!==fingerprint)
        throw new ConflictException('NM_FACTURA_RESERVA_SERVIDOR_NO_ACREDITADA');
    }
    const nombre=resolverNombreArchivado({empresa:row.empresa_codigo,periodo:{anio:parts[1],mes:parts[2]},
      tipo:input.tipoDocumental,numero:metadata.numero==null?undefined:String(metadata.numero),
      serie:metadata.serie==null?undefined:String(metadata.serie),
      ruc:String(metadata.ruc??metadata.rucProveedor??metadata.rucEmisor??''),principal,version:1,
      grupoFacturaId:facturaOrdinaria?.grupoFacturaId??input.recepcion?.grupoFundadorId,banco:metadata.banco,numeroOperacion:metadata.numeroOperacion,extension:extensionArchivadoDesdeMime(row.content_type)});
    if(nombre.estado==='BLOQUEADO'){
      if(maestro||input.recepcion||facturaOrdinaria)throw new ConflictException('NM_MAESTRO_NOMBRE_NO_APROBADO');
      return {destination:tecnico,reserva:null,bloqueo:nombre.motivo};
    }
    if(maestro){nombre.rutaRelativa=resolverMaestroNm({empresa:row.empresa_codigo,tipo:input.tipoDocumental,numero:String(metadata.numero??''),version:1,extension:extensionArchivadoDesdeMime(row.content_type)});nombre.regla='NM_MAESTRO_OC_OS';}
    const custodia=maestro?{anio:null,mes:null,nmContrato:true as const,nmClase:'MAESTRO_OC_OS' as const}:{anio:Number(parts[1]),mes:Number(parts[2]),...((input.recepcion||facturaOrdinaria)?{nmContrato:true as const,nmClase:'CUSTODIA_CONTABLE' as const}:{})};
    const cuenta=this.config.get<string>('R2_ACCOUNT_ID')||this.config.get<string>('CLOUDFLARE_ACCOUNT_ID');
    const endpoint=this.config.get<string>('R2_ENDPOINT')||this.config.get<string>('R2_ENDPOINT_URL')
      ||this.config.get<string>('CLOUDFLARE_R2_ENDPOINT')||(cuenta?`https://${cuenta}.r2.cloudflarestorage.com`:null);
    if(!endpoint)throw new Error('ARCHIVADO_R2_CUENTA_NO_CONFIGURADA');
    const url=new URL(endpoint),match=/^([a-z0-9]+)\.r2\.cloudflarestorage\.com$/.exec(url.hostname);
    if(url.protocol!=='https:'||url.username||url.password||!match||(cuenta&&cuenta!==match[1]))throw new Error('ARCHIVADO_R2_CUENTA_INVALIDA');
    const reservaId=reservaEstable(['R2_NAS_R1',match[1],row.storage_bucket,Number(row.id),fingerprint]);
    try { await new ArchivadoRepository(adapter(tx)).reservar({reservaId,empresa:row.empresa_codigo,
      clienteId:Number(row.cliente_destino_id),expedienteId:input.expedienteId,workspaceId:Number(row.workspace_id),
      contexto:{origen:input.origen??'COMPRAS',tempId:Number(row.id),documentoBaseId:input.documentoBaseId??null,tipo:input.tipoDocumental,
        ...(facturaOrdinaria?{grupoFacturaId:facturaOrdinaria.grupoFacturaId}:{}),
        ...(input.ordenPagoId?{ordenPagoId:Number(input.ordenPagoId)}:{})},
      regla:nombre.regla,...custodia,cuenta:match[1],bucket:row.storage_bucket,
      key:nombre.rutaRelativa,sha256:row.hash_sha256,bytes:Number(row.tamano_bytes),
      nasDestino:this.config.get<string>('R2_NAS_DESTINATION')||'SYNOLOGY_DEV',ruta:nombre.rutaRelativa,actorId:actor.actorId}); } catch (error) {
      if((maestro||input.recepcion||facturaOrdinaria) && error instanceof Error && error.message==='ARCHIVADO_COLISION_RESERVA_PERMANENTE')
        throw new ConflictException('NM_MAESTRO_DESTINO_OCUPADO');
      if (error instanceof Error && error.message==='ARCHIVADO_COLISION_RESERVA_PERMANENTE')
        return {destination:tecnico,reserva:null,bloqueo:'COLISION_NOMENCLATURA_REQUIERE_REGLA'};
      throw error;
    }
    return {destination:nombre.rutaRelativa,reserva:{reservaId,key:nombre.rutaRelativa,...(maestro?{nmContrato:true as const,nmClase:'MAESTRO_OC_OS' as const}:(input.recepcion||facturaOrdinaria)?{nmContrato:true as const,nmClase:'CUSTODIA_CONTABLE' as const}:{})}};
  }

  async confirmacionArchivada(tx:Executor,row:any,key:string):Promise<boolean>{
    const r=row.metadata?.archivadoReserva;
    if(!r || !row.promovida_en || row.metadata?.integration?.completed!==true || r.key!==key
      || row.metadata?.destinoReservado!==key || !row.archivo_id || !row.documento_id)return false;
    const matches=await tx.unsafe(`SELECT id FROM documentos.archivados_documentales
      WHERE reserva_id=$1 AND archivo_id=$2 AND documento_id=$3 AND r2_bucket=$4 AND r2_key=$5
        AND empresa_codigo=$6 AND cliente_destino_id=$7 AND sha256=$8
        AND nas_estado='VERIFICADO' AND r2_estado='ELIMINADO_ACREDITADO'`,
      [r.reservaId,row.archivo_id,row.documento_id,row.storage_bucket,key,row.empresa_codigo,row.cliente_destino_id,row.hash_sha256]);
    return matches.length===1;
  }

  async acreditarDestino(tx: Executor, row: any, key: string): Promise<boolean> {
    const r=row.metadata?.archivadoReserva;
    if(!r||!this.habilitado()||r.key!==key||row.metadata?.destinoReservado!==key)return false;
    const matches=await tx.unsafe(`SELECT id FROM documentos.archivados_documentales
      WHERE reserva_id=$1 AND r2_bucket=$2 AND r2_key=$3 AND sha256=$4 AND tamano_bytes=$5
      AND empresa_codigo=$6 AND cliente_destino_id=$7 AND contexto->>'tempId'=$8
      `,[r.reservaId,row.storage_bucket,key,row.hash_sha256,
      row.tamano_bytes,row.empresa_codigo,row.cliente_destino_id,String(row.id)]);
    return matches.length===1;
  }

  async confirmar(tx: Executor, row: any, archivoId: number, documentoId: number,efectivo?:{actorId:number;workspaceId?:number}): Promise<void> {
    const r=row.metadata?.archivadoReserva;
    if(!r)return;
    if(!this.habilitado())throw new Error('ARCHIVADO_RESERVA_REQUIERE_FEATURE');
    // The caller supplies its existing materialization/association transaction.
    let facturaNm=row.metadata?.recepcionNm??row.metadata?.facturaNm;
    let seleccionRecepcion:unknown=null;
    if(row.metadata?.recepcionNm){
      // Earlier C06 seals have claim/principal/fingerprint, but no group/load fields.
      // Complete only in memory from the already sealed input; the SQL proof below
      // still requires the consumed claim, exact selection, file and physical identity.
      const seleccion=row.metadata?.borradorDocumental?.recepcion;
      const grupo=Number(seleccion?.grupoFundadorId),carga=Number(row.id);
      if(!seleccion||seleccion.reclamacionId!==facturaNm.reclamacionId||
        !Number.isSafeInteger(grupo)||grupo<=0||!Number.isSafeInteger(carga)||carga<=0||
        !Number.isSafeInteger(Number(facturaNm.principalId))||Number(facturaNm.principalId)<=0||
        facturaNm.fingerprint!==row.metadata?.documentalFingerprint||
        (facturaNm.grupoFacturaId!=null&&Number(facturaNm.grupoFacturaId)!==grupo)||
        (facturaNm.cargaOperacionId!=null&&Number(facturaNm.cargaOperacionId)!==carga))
        throw new ConflictException('NM_CUSTODIA_RECLAMACION_NO_ACREDITADA');
      facturaNm={...facturaNm,grupoFacturaId:grupo,cargaOperacionId:carga};
      seleccionRecepcion=seleccion;
    }
    if(r.nmContrato===true&&r.nmClase==='CUSTODIA_CONTABLE'){
      if(!facturaNm?.reclamacionId||
        !Number.isSafeInteger(Number(facturaNm.grupoFacturaId))||
        Number(facturaNm.grupoFacturaId)<=0||
        Number(facturaNm.cargaOperacionId)!==Number(row.id)||
        !/^[a-f0-9]{64}$/.test(facturaNm.fingerprint??''))
        throw new ConflictException('NM_CUSTODIA_RECLAMACION_NO_ACREDITADA');

      // Recover only the same pending reservation. Never change its physical identity.
      const bound=await tx.unsafe(`UPDATE documentos.archivados_documentales a
        SET contexto=a.contexto||jsonb_build_object('grupoFacturaId',$2::bigint),
            actualizado_en=clock_timestamp(),
            evidencia=a.evidencia||jsonb_build_array(
              jsonb_build_object(
                'evento','NM_CUSTODIA_CONTEXTO_ACREDITADO',
                'fecha',clock_timestamp(),
                'grupoFacturaId',$2::bigint,
                'tempId',$3::bigint,
                'reclamacionId',$4::uuid,
                'documentoId',$6::integer,
                'archivoId',$7::integer,
                'actorId',$9::integer
              )
            )
        FROM bbti_nm.nm_reclamaciones_documentales q
        JOIN documentos.grupos_factura g ON g.id=q.grupo_factura_id
        JOIN documentos.documentos d ON d.id=g.factura_documento_id
        JOIN documentos.documentos_archivos f ON f.documento_id=d.id
        JOIN documentos.carga_operaciones o ON o.id=q.carga_operacion_id
        WHERE a.reserva_id=$1::uuid
          AND a.nm_contrato AND a.nm_clase='CUSTODIA_CONTABLE'
          AND a.confirmado_en IS NULL
          AND a.documento_id IS NULL AND a.archivo_id IS NULL
          AND a.contexto->>'tempId'=$3::text
          AND a.contexto->>'tipo'='FACTURA'
          AND (a.contexto->>'grupoFacturaId' IS NULL
            OR a.contexto->>'grupoFacturaId'=$2::text)
          AND q.id=$4::uuid AND q.grupo_factura_id=$2::bigint
          AND q.carga_operacion_id=$3::bigint
          AND q.fingerprint=$5::text
          AND q.tipo='FACTURA' AND q.estado='CONSUMIDA'
          AND ($10::bigint IS NULL OR q.principal_id=$10::bigint)
          AND ($11::jsonb IS NULL OR q.contexto->'recepcion'=$11::jsonb)
          AND q.documento_id=$6::integer
          AND d.id=$6::integer AND d.estado='confirmado'
          AND d.tipo_documental='FACTURA'
          AND f.id=$7::integer AND f.version=1
          AND f.carga_operacion_id=o.id
          AND o.documento_id=d.id AND o.archivo_id=f.id
          AND a.empresa_codigo=o.empresa_codigo
          AND a.cliente_destino_id=o.cliente_destino_id
          AND a.empresa_codigo=f.empresa_codigo
          AND a.cliente_destino_id=f.cliente_destino_id
          AND a.r2_bucket=o.storage_bucket
          AND a.r2_bucket=f.storage_bucket
          AND a.r2_key=$8::text AND a.ruta_relativa=a.r2_key
          AND f.storage_key=a.r2_key
          AND a.sha256=o.hash_sha256 AND a.sha256=f.hash_sha256
          AND a.tamano_bytes=o.tamano_bytes
          AND a.ruta_relativa=bbti_nm.nm_ruta_contable(
            d.id,g.id,f.version,substring(a.ruta_relativa FROM '[.](pdf|png|jpg)$'))
        RETURNING a.id`,[
          r.reservaId,Number(facturaNm.grupoFacturaId),String(row.id),
          facturaNm.reclamacionId,facturaNm.fingerprint,
          documentoId,archivoId,r.key,efectivo?.actorId??null,
          seleccionRecepcion?Number(facturaNm.principalId):null,
          seleccionRecepcion?JSON.stringify(seleccionRecepcion):null
        ]);
      if(bound.length!==1)
        throw new ConflictException('NM_CUSTODIA_CONTEXTO_NO_ACREDITADO');
    }
    await new ArchivadoRepository(adapter(tx)).confirmar(r.reservaId,archivoId,documentoId,1);
    if(efectivo)await new ArchivadoRepository(adapter(tx)).planificarDocumentoNm(documentoId,efectivo.actorId,efectivo.workspaceId);
    this.postcommit?.registrar(documentoId,archivoId,efectivo);
  }
  /** Final domain hook: canonical R2 materialization precedes commit; never runs NAS or OCR. */
  /** Candidate transfer happens outside the final business transaction; original NAS is never reread from R2. */
  async conVersionMaestraNm<T>(db:Executor,documentoId:number,archivoId:number,work:(plan:any)=>Promise<T>):Promise<T>{
    const rows=await db.unsafe(`SELECT f.*,d.nm_contrato,d.tipo_documental,d.numero,d.serie,d.ruc_emisor,d.nm_grupo_origen,d.estado AS estado_documental,
      d.cliente_abreviatura AS empresa_documental,
      original.expediente_id AS expediente_documental,original.cliente_destino_id AS cliente_documental,
      EXISTS(SELECT 1 FROM documentos.archivados_documentales custodia WHERE custodia.archivo_id=f.id AND custodia.confirmado_en IS NOT NULL) AS candidato_confirmado,
      coalesce(o.tamano_bytes,(f.metadata->>'tamanoBytes')::bigint,(f.metadata->>'size')::bigint) AS bytes,
      coalesce(o.content_type,f.metadata->>'contentType') AS documento_mime,
      (SELECT coalesce(max(v.version),0)+1 FROM documentos.documentos_archivos v WHERE v.documento_id=d.id AND v.id<>f.id) AS siguiente_version,
      pd.tipo_documental AS principal_tipo,pd.numero AS principal_numero
      FROM documentos.documentos d JOIN documentos.documentos_archivos f ON f.id=$2
      LEFT JOIN documentos.carga_operaciones o ON o.id=f.carga_operacion_id
      LEFT JOIN LATERAL(SELECT a.expediente_id,a.cliente_destino_id FROM documentos.archivados_documentales a
        WHERE a.documento_id=d.id AND a.nm_contrato AND a.confirmado_en IS NOT NULL ORDER BY a.version,a.id LIMIT 1) original ON true
      LEFT JOIN documentos.grupos_factura g ON g.id=d.nm_grupo_origen
      LEFT JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
      LEFT JOIN documentos.documentos pd ON pd.id=p.documento_id
      WHERE d.id=$1`,[documentoId,archivoId]);
    const f=rows[0];
    if(!f?.nm_contrato||!['OC','OS','GUIA_REMISION','NOTA_INGRESO'].includes(f.tipo_documental))return work(undefined);
    if(f.tipo_documental==='NOTA_INGRESO')throw new ConflictException('NM_NI_SIN_VERSIONES');
    if(f.estado_documental!=='confirmado')throw new ConflictException('NM_VERSION_DOCUMENTO_NO_CONFIRMADO');
    if(f.metadata?.versionado?.accion==='AGREGADO_COMO_VERSION'&&Number(f.documento_id)===documentoId)return work(undefined);
    if(f.candidato_confirmado||Number(f.documento_id)===documentoId&&f.es_version_actual===true)throw new ConflictException('NM_VERSION_ARCHIVO_NO_ES_CANDIDATO');
    if(!this.habilitado()||!this.materializacion)throw new ConflictException('NM_VERSION_MATERIALIZADOR_REQUERIDO');
    if(f.storage_provider!=='r2')throw new ConflictException('NM_VERSION_CANDIDATO_ORIGEN_NO_ACREDITADO');
    if(Number(f.documento_id)!==documentoId){
      const [original]=await db.unsafe('SELECT * FROM documentos.documentos WHERE id=$1',[documentoId]);
      const [candidate]=await db.unsafe('SELECT * FROM documentos.documentos WHERE id=$1',[f.documento_id]);
      if(!candidate)throw new ConflictException('NM_VERSION_CANDIDATO_NO_ACREDITADO');
      exigirIdentidadVersionNm(original,candidate);
    }
    const [ocr]=await db.unsafe(`SELECT tipo_propuesto,metadata FROM documentos.ocr_resultados WHERE archivo_id=$1 ORDER BY id DESC LIMIT 1`,[archivoId]);
    if(ocr){
      const [original]=await db.unsafe('SELECT * FROM documentos.documentos WHERE id=$1',[documentoId]);
      const validada=ocr.metadata?.validacionManual?.metadata??ocr.metadata?.metadata??{};
      exigirIdentidadVersionNm(original,{...validada,...(ocr.tipo_propuesto?{tipoDocumental:ocr.tipo_propuesto}:{})});
    }
    const version=Number(f.siguiente_version);
    const ruta=resolverMaestroNm({empresa:f.empresa_documental,tipo:f.tipo_documental,numero:f.numero,serie:f.serie,ruc:f.ruc_emisor,
      version,extension:extensionArchivadoDesdeMime(f.documento_mime),grupoOrigenId:Number(f.nm_grupo_origen),
      principal:{tipo:f.principal_tipo,numero:f.principal_numero}});
    if(f.expediente_id!=null&&Number(f.expediente_id)!==Number(f.expediente_documental))throw new ConflictException('NM_VERSION_CONTEXTO_NO_ACREDITADO');
    if(f.empresa_codigo!==f.empresa_documental||Number(f.cliente_destino_id)!==Number(f.cliente_documental))throw new ConflictException('NM_VERSION_CONTEXTO_NO_ACREDITADO');
    return this.materializacion.conMaestroNm({...f,documento_id:documentoId,expediente_id:f.expediente_documental,version},ruta,
      ['OC','OS'].includes(f.tipo_documental)?'MAESTRO_OC_OS':'MAESTRO_RECEPCION',work);
  }
  /** Link-only events plan from existing confirmed native custody, never adopt legacy physical files. */
  async planificarGrupoConfirmadoNm(tx:Executor,grupoId:number,actorId:number,workspaceId?:number):Promise<void>{
    if(!this.habilitado()||!Number.isSafeInteger(actorId)||actorId<=0)return;
    const [auth]=await tx.unsafe(`SELECT min(w.id)::integer AS workspace FROM auth.usuario_workspaces w
      JOIN documentos.grupos_factura g ON g.id=$1
      JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
      JOIN documentos.contenedores_operativos c ON c.id=p.contenedor_operativo_id
      JOIN core.sistemas sistema ON sistema.id=w.sistema_id AND sistema.codigo='DOCUMENTAL' AND sistema.estado='activo'
      WHERE w.usuario_id=$2 AND w.empresa_codigo=c.empresa_codigo AND w.cliente_destino_id=c.cliente_destino_id
        AND w.estado='activo' AND ($3::integer IS NULL OR w.id=$3)
        AND (w.vigencia_desde IS NULL OR w.vigencia_desde<=current_date) AND (w.vigencia_hasta IS NULL OR w.vigencia_hasta>=current_date)
        AND bbti_nm.nm_fase_efectiva(g.origen_obligacion,g.nm_fase,g.factura_documento_id)='CON_FACTURA'`,[grupoId,actorId,workspaceId??null]);
    if(!Number.isSafeInteger(Number(auth?.workspace))||Number(auth?.workspace)<=0)return;
    const ids=await new ArchivadoRepository(adapter(tx)).planificarGrupoNm(grupoId,actorId,Number(auth.workspace));
    if(!ids.length)return;
    const archivos=await tx.unsafe(`SELECT DISTINCT a.documento_id,a.archivo_id FROM documentos.archivados_documentales a
      JOIN bbti_nm.distribuciones_documentales d ON d.origen_archivado_uuid=a.reserva_id
      WHERE d.id=ANY($1::uuid[]) AND a.nm_contrato AND a.confirmado_en IS NOT NULL`,[ids]);
    for(const f of archivos)this.postcommit?.registrar(Number(f.documento_id),Number(f.archivo_id),{actorId,workspaceId:Number(auth.workspace)});
  }

  async aplicarVersionMaestraNm(tx:Executor,plan:any):Promise<void>{
    if(!this.materializacion)throw new Error('NM_VERSION_MATERIALIZADOR_REQUERIDO');
    const filled=await tx.unsafe(`UPDATE documentos.documentos_archivos SET expediente_id=coalesce(expediente_id,$2::bigint)
      WHERE id=$1 AND documento_id=$3 AND version=$4 AND (expediente_id IS NULL OR expediente_id IS NOT DISTINCT FROM $2::bigint)
      RETURNING id`,[plan.f.id,plan.f.expediente_id,plan.f.documento_id,plan.f.version]);
    if(filled.length!==1)throw new ConflictException('NM_VERSION_CONTEXTO_CAS');
    await this.materializacion.aplicarMaestroNm(tx,plan);
  }

  /** Preparation only; the final caller transaction applies the plan and invokes the ordinary hook.
   * No business transaction remains open during physical verification/copy. */
  async conMaterializacionVersionFocal<T>(proof:VersionFocal,actor:{actorId:number;workspaceId:number},
    revalidar:(tx:Executor)=>Promise<void>,work:(plan?:any)=>Promise<T>):Promise<T>{
    const f={...proof.f,expediente_id:proof.original.expediente_id};
    if(!this.habilitado()||!this.materializacion)throw new Error('ARCHIVADO_MATERIALIZADOR_REQUERIDO');
    if(this.config.get<string>('NODE_ENV')!=='production'&&[546,552,553].includes(Number(f.id)))
      throw new Error('ARCHIVADO_ARCHIVO_PROTEGIDO');
    if(Number(f.custodias_confirmadas)>1)throw new Error('ARCHIVADO_VERSION_FOCAL_P3_AMBIGUO');
    if(Number(f.custodias_confirmadas)===1)return work();
    if(this.config.get<string>('NODE_ENV')==='development'
      &&(!idArchivadoDevAdmitido(f.id,this.config.get<string>('R2_NAS_DEV_ACCEPTANCE_MIN_FILE_ID'))
        ||!idArchivadoDevAdmitido(f.carga_operacion_id,this.config.get<string>('R2_NAS_DEV_ACCEPTANCE_MIN_CARGA_ID'),true)))
      throw new Error('ARCHIVADO_ORIGEN_DEV_ANTERIOR');
    const cutoff=this.config.get<string>('R2_NAS_ACTIVATION_FROM');
    if(cutoff&&(!Number.isFinite(Date.parse(cutoff))||!Number.isFinite(new Date(f.creado_en).getTime())
      ||new Date(f.creado_en).getTime()<Date.parse(cutoff)))throw new Error('ARCHIVADO_ORIGEN_ANTERIOR');
    if(f.metadata?.archivadoReserva)return work();
    if(f.nm_contrato===true)throw new Error('NM_RECUPERACION_COORDINADOR_REQUERIDO');
    if(f.metadata?.archivadoNuevo!==true)return work();
    const original=String(proof.original.ruta_original??'');
    const parts=/^documentos\/(\d{4})\/(0[1-9]|1[0-2])\/([A-Z0-9_-]+)\//.exec(original);
    if(!parts||parts[3]!==f.empresa_codigo)throw new Error('ARCHIVADO_VERSION_ORIGINAL_NO_UNIVOCA');
    const n=resolverNombreArchivado({empresa:f.empresa_codigo,periodo:{anio:parts[1],mes:parts[2]},
      tipo:f.tipo_documental,baseOriginal:original,version:Number(f.version),extension:extensionArchivadoDesdeMime(f.documento_mime)});
    if(n.estado==='BLOQUEADO')throw new Error(n.motivo);
    if(n.rutaRelativa===f.storage_key)return work();
    if(f.storage_provider!=='r2')throw new Error('ARCHIVADO_VERSION_ORIGEN_NO_ACREDITADO');
    return this.materializacion.conVersionAceptadaFocal(f,n,{anio:Number(parts[1]),mes:Number(parts[2])},actor,revalidar,work);
  }
  async aplicarMaterializacionVersionFocal(tx:Executor,plan:any):Promise<void>{
    if(!this.materializacion)throw new Error('ARCHIVADO_MATERIALIZADOR_REQUERIDO');
    await this.materializacion.aplicarVersionAceptadaFocal(tx,plan);
  }

  async registrarDocumentoConfirmado(tx: Executor, documentoId: number, actorId: number | null,
    origen: string, archivoId?:number,workspaceId?:number,
    modalidadPlanificacion:'DOCUMENTO'|'ARCHIVO_EXACTO'=
      ['VERSION_ACEPTADA','VERSION_REPLAY'].includes(origen)?'ARCHIVO_EXACTO':'DOCUMENTO',
    modalidadDespacho:'ORDINARIO'|'ARCHIVO_EXACTO'='ORDINARIO',
    reconciliarFocal?:(
      documentoId:number,archivoId:number,version:number
    )=>Promise<string[]>,preparacionFisicaExterna=false): Promise<void> {
    if(modalidadDespacho==='ARCHIVO_EXACTO'&&
      (modalidadPlanificacion!=='ARCHIVO_EXACTO'||
       !Number.isSafeInteger(archivoId)||Number(archivoId)<=0||
       !Number.isSafeInteger(actorId)||Number(actorId)<=0||
       !Number.isSafeInteger(workspaceId)||Number(workspaceId)<=0))
      throw new Error('ARCHIVADO_DESPACHO_FOCAL_INVALIDO');
    if(modalidadDespacho==='ARCHIVO_EXACTO'){
      if(!reconciliarFocal||!this.postcommit||!this.habilitado())
        throw new Error('ARCHIVADO_RECONCILIACION_FOCAL_REQUERIDA');
    }else if(reconciliarFocal){
      throw new Error('ARCHIVADO_RECONCILIACION_FOCAL_INCOMPATIBLE');
    }

    let reconciliacionesFocales=0;

    const reconciliarArchivo=async(f:any):Promise<string[]>=>{
      if(modalidadDespacho!=='ARCHIVO_EXACTO'||!reconciliarFocal)
        throw new Error('ARCHIVADO_RECONCILIACION_FOCAL_REQUERIDA');

      if(Number(f.id)!==archivoId
        ||Number(f.documento_id)!==documentoId
        ||!Number.isSafeInteger(Number(f.version))
        ||Number(f.version)<=0)
        throw new Error('ARCHIVADO_RECONCILIACION_FOCAL_IDENTIDAD');

      if(reconciliacionesFocales!==0)
        throw new Error('ARCHIVADO_RECONCILIACION_FOCAL_DUPLICADA');

      const ids=await reconciliarFocal(
        documentoId,Number(f.id),Number(f.version)
      );

      if(!Array.isArray(ids)||!ids.length
        ||ids.some(id=>typeof id!=='string'
          ||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)))
        throw new Error('ARCHIVADO_RECONCILIACION_FOCAL_OBLIGACIONES');

      reconciliacionesFocales++;

      return [...new Set(ids.map(id=>id.toLowerCase()))].sort();
    };

    if (!this.habilitado()) return;
    const cuentaActual=this.config.get<string>('R2_ACCOUNT_ID')||this.config.get<string>('CLOUDFLARE_ACCOUNT_ID')||null;
    const files = await tx.unsafe(`SELECT f.*,d.nm_contrato,d.tipo_documental,d.numero,d.serie,d.ruc_emisor,d.fecha_emision::text AS fecha_emision_documental,d.metadata AS documento_metadata,
        coalesce(co.destino_tamano_bytes,co.tamano_bytes,CASE WHEN f.metadata->>'tamanoBytes' ~ '^[0-9]{1,15}$' THEN (f.metadata->>'tamanoBytes')::bigint END,CASE WHEN f.metadata->>'size' ~ '^[0-9]{1,15}$' THEN (f.metadata->>'size')::bigint END) AS bytes,
        coalesce(co.content_type,f.metadata->>'contentType') AS documento_mime
      FROM documentos.documentos_archivos f JOIN documentos.documentos d ON d.id=f.documento_id
      LEFT JOIN documentos.carga_operaciones co ON co.id=f.carga_operacion_id
      WHERE d.id=$1 AND d.estado='confirmado' AND f.storage_provider='r2'
        AND (${this.config.get<string>('NODE_ENV')==='production'}::boolean OR f.id NOT IN(546,552,553))
        AND (($2::integer IS NOT NULL AND f.id=$2) OR ($2::integer IS NULL AND f.es_version_actual=true))
      ORDER BY f.id FOR UPDATE OF f,d`,[documentoId,archivoId??null]);
    for (const f of files) {
      if(this.config.get<string>('NODE_ENV')!=='production'&&[546,552,553].includes(Number(f.id)))continue;
      if(this.config.get<string>('NODE_ENV')==='development'
        &&(!idArchivadoDevAdmitido(f.id,this.config.get<string>('R2_NAS_DEV_ACCEPTANCE_MIN_FILE_ID'))
        ||!idArchivadoDevAdmitido(f.carga_operacion_id,this.config.get<string>('R2_NAS_DEV_ACCEPTANCE_MIN_CARGA_ID'),true)))continue;
      const activation=this.config.get<string>('R2_NAS_ACTIVATION_FROM');
      if(activation && (!Number.isFinite(Date.parse(activation)) || !Number.isFinite(new Date(f.creado_en).getTime())
        || new Date(f.creado_en).getTime()<Date.parse(activation)))continue;
      if(!f.nm_contrato&&Number(f.version)===1&&f.metadata?.archivadoReserva&&f.origen_archivo==='TEMP_DOCUMENTAL')continue;
      // A later business association must still emit its exact postcommit even if already reserved/confirmed.
      const bound=await tx.unsafe(`SELECT id FROM documentos.archivados_documentales
        WHERE archivo_id=$1 AND documento_id=$2 AND version=$3 AND confirmado_en IS NOT NULL
          AND empresa_codigo=$4 AND cliente_destino_id=$5 AND expediente_id IS NOT DISTINCT FROM $6::bigint
          AND r2_bucket=$7 AND r2_key=$8 AND sha256=$9
          AND (NOT $10::boolean OR (nm_contrato AND r2_cuenta=$12 AND tamano_bytes=$13 AND nm_clase=CASE
            WHEN $11::text IN ('OC','OS') THEN 'MAESTRO_OC_OS' ELSE 'MAESTRO_RECEPCION' END))`,
        [f.id,f.documento_id,f.version,f.empresa_codigo,f.cliente_destino_id,f.expediente_id??null,f.storage_bucket,f.storage_key,f.hash_sha256,f.nm_contrato===true,f.tipo_documental,cuentaActual,f.bytes??null]);
      if(bound.length===1){const distribucionIds=modalidadDespacho==='ARCHIVO_EXACTO'
          ?await reconciliarArchivo(f)
          :actorId?await (modalidadPlanificacion==='ARCHIVO_EXACTO'
        ?new ArchivadoRepository(adapter(tx)).planificarDocumentoNm(documentoId,actorId,workspaceId,Number(f.id))
        :new ArchivadoRepository(adapter(tx)).planificarDocumentoNm(documentoId,actorId,workspaceId)):[];
      this.postcommit?.registrar(documentoId,Number(f.id),actorId?{
        actorId,workspaceId,
        ...(modalidadDespacho==='ARCHIVO_EXACTO'
          ?{modalidadDespacho,distribucionIds}:{})
      }:undefined);continue;}
      // A native document must reach this hook with its confirmed master custody.
      // Never reinterpret a historical reservation/technical path as native custody.
      if(f.nm_contrato===true){
        const master=f.metadata?.archivadoReserva?.reservaId;
        const custody=master?await tx.unsafe(`SELECT id FROM documentos.archivados_documentales
          WHERE reserva_id=$1::uuid AND nm_contrato AND nm_clase=CASE
            WHEN $2::text IN ('OC','OS') THEN 'MAESTRO_OC_OS' ELSE 'MAESTRO_RECEPCION' END
            AND r2_cuenta=$3 AND r2_bucket=$4 AND r2_key=$5 AND sha256=$6 AND tamano_bytes=$7
            AND empresa_codigo=$8 AND cliente_destino_id=$9 AND expediente_id IS NOT DISTINCT FROM $10::bigint
            AND (archivo_id IS NULL OR archivo_id=$11) AND (documento_id IS NULL OR documento_id=$12)
            AND (version IS NULL OR version=$13)`,
          [master,f.tipo_documental,cuentaActual,f.storage_bucket,f.storage_key,f.hash_sha256,f.bytes,
            f.empresa_codigo,f.cliente_destino_id,f.expediente_id??null,f.id,f.documento_id,f.version]):[];
        if(custody.length!==1)throw new ConflictException('NM_RECUPERACION_COORDINADOR_REQUERIDO');
      }
      if(f.metadata?.archivadoReserva){
        // TMP owns the final association commit and confirms the same reservation after V2 integration.
        if(!f.nm_contrato&&Number(f.version)===1&&f.origen_archivo==='TEMP_DOCUMENTAL')continue;
        await new ArchivadoRepository(adapter(tx)).confirmar(f.metadata.archivadoReserva.reservaId,
          Number(f.id),Number(f.documento_id),Number(f.version));
        const distribucionIds=modalidadDespacho==='ARCHIVO_EXACTO'
          ?await reconciliarArchivo(f)
          :actorId?await (modalidadPlanificacion==='ARCHIVO_EXACTO'
        ?new ArchivadoRepository(adapter(tx)).planificarDocumentoNm(documentoId,actorId,workspaceId,Number(f.id))
        :new ArchivadoRepository(adapter(tx)).planificarDocumentoNm(documentoId,actorId,workspaceId)):[];
      this.postcommit?.registrar(documentoId,Number(f.id),actorId?{
        actorId,workspaceId,
        ...(modalidadDespacho==='ARCHIVO_EXACTO'
          ?{modalidadDespacho,distribucionIds}:{})
      }:undefined);
        continue;
      }
      const bloquear = async (motivo: string) => { await tx.unsafe(`UPDATE documentos.documentos_archivos
        SET metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('archivadoBloqueo',$2::text,'archivadoIntentadoEn',clock_timestamp())
        WHERE id=$1`,[f.id,motivo]); };
      const parts = /^documentos\/(?:carga-segura\/)?(\d{4})\/(0[1-9]|1[0-2])\/([A-Z0-9_-]+)\//.exec(String(f.storage_key??''));
      if (!parts || parts[3]!==f.empresa_codigo || !f.cliente_destino_id || !/^([0-9a-f]{64})$/.test(f.hash_sha256??'') || !Number.isSafeInteger(Number(f.bytes)) || Number(f.bytes)<=0 || !f.version) {
        await bloquear('ARCHIVADO_IDENTIDAD_FISICA_O_CONTEXTO_INCOMPLETO');continue;
      }
      let baseOriginal:string|undefined;
      let periodo={anio:parts[1],mes:parts[2]};
      if(Number(f.version)>1){
        const originals=await seleccionarOriginalVersion(adapter(tx),f,modalidadDespacho!=='ARCHIVO_EXACTO');
        const original=originals.length===1?String(originals[0].ruta_original??''):'';
        const originalParts=/^documentos\/(\d{4})\/(0[1-9]|1[0-2])\/([A-Z0-9_-]+)\/(.+)$/.exec(original);
        if(!originalParts||originalParts[3]!==f.empresa_codigo){await bloquear('ARCHIVADO_VERSION_ORIGINAL_NO_UNIVOCA');continue;}
        const expedienteOriginal=originals[0].expediente_id==null?null:Number(originals[0].expediente_id);
        if(f.expediente_id!=null&&Number(f.expediente_id)!==expedienteOriginal){await bloquear('ARCHIVADO_VERSION_CONTEXTO_NO_COINCIDE');continue;}
        if(f.expediente_id==null&&expedienteOriginal!==null){
          const filled=await tx.unsafe(`UPDATE documentos.documentos_archivos SET expediente_id=$2
            WHERE id=$1 AND documento_id=$3 AND version=$4 AND empresa_codigo=$5 AND cliente_destino_id=$6
              AND expediente_id IS NULL RETURNING id`,[f.id,expedienteOriginal,f.documento_id,f.version,f.empresa_codigo,f.cliente_destino_id]);
          if(filled.length!==1)throw new Error('ARCHIVADO_VERSION_CONTEXTO_CAS');
          f.expediente_id=expedienteOriginal;
        }
        periodo={anio:originalParts[1],mes:originalParts[2]};
        if(/^(OC|OS|OP)_\d+(?:__|\.)/.test(originalParts[4]))baseOriginal=original;
      }
      let principal: {tipo:'OC'|'OS'|'OP';numero:string}|undefined;
      let ordenPagoId:number|undefined;
      let padres:any[]=[];
      if (!['OC','OS','ORDEN_PAGO'].includes(f.tipo_documental)) {
        const parents=await tx.unsafe(`SELECT DISTINCT p.id AS principal_id,d.id AS principal_documento_id,d.tipo_documental,d.numero,
            coalesce(d.fecha_emision::text,d.metadata->>'fechaEmision') AS fecha_principal,
            g.id AS grupo_id,g.factura_documento_id,coalesce(df.fecha_emision::text,df.metadata->>'fechaEmision') AS fecha_factura FROM documentos.grupos_factura g
          LEFT JOIN documentos.grupo_factura_documentos r ON r.grupo_factura_id=g.id AND r.estado='activo' AND r.documento_id=$1
          JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
          JOIN documentos.documentos d ON d.id=p.documento_id
          JOIN documentos.contenedores_operativos c ON c.id=p.contenedor_operativo_id
          LEFT JOIN documentos.documentos df ON df.id=g.factura_documento_id AND df.cliente_abreviatura=c.empresa_codigo AND df.tipo_documental='FACTURA' AND df.estado='confirmado'
          WHERE (r.documento_id=$1 OR g.factura_documento_id=$1) AND g.estado<>'anulado' AND p.estado='activo'
            AND c.empresa_codigo=$2 AND c.cliente_destino_id=$3 AND c.expediente_v1_id IS NOT DISTINCT FROM $4::bigint
            AND p.tipo_principal IN('OC','OS','ORDEN_PAGO') AND p.es_principal_activo=true
            AND c.estado='activo' AND d.tipo_documental=p.tipo_principal
            AND d.cliente_abreviatura=c.empresa_codigo AND d.estado='confirmado'`,
          [f.documento_id,f.empresa_codigo,f.cliente_destino_id,f.expediente_id??null]);
        if (parents.length!==1) {await bloquear('ARCHIVADO_ASOCIACION_NO_UNIVOCA');continue;}
        padres=parents;
        principal={tipo:parents[0].tipo_documental==='ORDEN_PAGO'?'OP':parents[0].tipo_documental,numero:String(parents[0].numero??'')};
        if(principal.tipo==='OP')ordenPagoId=Number(parents[0].principal_id);
      }
      if(Number(f.version)===1&&f.metadata?.archivadoNuevo===true){
        try{
          if(principal?.tipo==='OP')periodo=resolverFechaDocumentalR2(padres[0].fecha_principal);
          else if(['GUIA_REMISION','NOTA_INGRESO','TRANSFERENCIA','PAGO_TRANSFERENCIA','DETRACCION','PAGO_DETRACCION'].includes(f.tipo_documental)){
            periodo=resolverPeriodoDesdeRelacionesR2({workspaceId:Number(f.workspace_id),empresaCodigo:f.empresa_codigo,
              clienteDestinoId:Number(f.cliente_destino_id),expedienteId:Number(f.expediente_id)},
              {operacion:f.tipo_documental==='GUIA_REMISION'?'NUEVA_GUIA':f.tipo_documental==='NOTA_INGRESO'?'NUEVA_NI':'NUEVO_SUSTENTO',grupoFacturaId:Number(padres[0]?.grupo_id)},
              padres.map(p=>({facturaDocumentoId:Number(p.factura_documento_id),fechaEmision:p.fecha_factura,
                empresaCodigo:f.empresa_codigo,clienteDestinoId:Number(f.cliente_destino_id),expedienteId:Number(f.expediente_id)})));
          }else periodo=resolverFechaDocumentalR2(f.fecha_emision_documental??f.documento_metadata?.fechaEmision);
        }catch{await bloquear('ARCHIVADO_PERIODO_DOCUMENTAL_INCOMPLETO');continue;}
      }
      // These are persisted human-confirmed fields, never the upload filename or raw OCR candidate.
      const validated=f.documento_metadata?.validacionManual?.metadata??f.documento_metadata?.ocr?.metadata??{};
      const n=resolverNombreArchivado({empresa:f.empresa_codigo,periodo,baseOriginal,
        banco:validated.banco,numeroOperacion:validated.numeroOperacion,
        tipo:f.tipo_documental,numero:f.numero==null?undefined:String(f.numero),serie:f.serie??undefined,
        ruc:f.ruc_emisor??undefined,principal,version:Number(f.version),
        grupoFacturaId:principal?.tipo==='OC'||principal?.tipo==='OS'
          ? Number(padres[0].grupo_id)
          : undefined,
        extension:extensionArchivadoDesdeMime(f.documento_mime)});
      if(n.estado==='BLOQUEADO'){await bloquear(n.motivo);continue;}
      if(f.metadata?.archivadoNuevo===true && f.storage_key!==n.rutaRelativa){
        if(!this.materializacion)throw new Error('ARCHIVADO_MATERIALIZADOR_REQUERIDO');
        if(preparacionFisicaExterna)throw new Error('ARCHIVADO_FOCAL_PREPARACION_REQUERIDA');
        await this.materializacion.ejecutar(tx,f,n,{anio:Number(periodo.anio),mes:Number(periodo.mes)},ordenPagoId,
          actorId?{actorId,workspaceId}:undefined);
        const distribucionIds=modalidadDespacho==='ARCHIVO_EXACTO'
          ?await reconciliarArchivo(f)
          :actorId?await (modalidadPlanificacion==='ARCHIVO_EXACTO'
        ?new ArchivadoRepository(adapter(tx)).planificarDocumentoNm(documentoId,actorId,workspaceId,Number(f.id))
        :new ArchivadoRepository(adapter(tx)).planificarDocumentoNm(documentoId,actorId,workspaceId)):[];
      this.postcommit?.registrar(documentoId,Number(f.id),actorId?{
        actorId,workspaceId,
        ...(modalidadDespacho==='ARCHIVO_EXACTO'
          ?{modalidadDespacho,distribucionIds}:{})
      }:undefined);
        continue;
      }
      const tardio=f.metadata?.archivadoNuevo===true && f.storage_key!==n.rutaRelativa;
      const modo=tardio?'NUEVO_TARDIO':f.metadata?.archivadoNuevo===true?'NUEVO':'HISTORICO';
      const key=tardio?n.rutaRelativa:f.storage_key;
      const cuenta=this.config.get<string>('R2_ACCOUNT_ID')||this.config.get<string>('CLOUDFLARE_ACCOUNT_ID');
      if(!cuenta){await bloquear('ARCHIVADO_R2_CUENTA_NO_CONFIGURADA');continue;}
      const reservaId=reservaEstable(['ARCHIVO_CONFIRMADO',cuenta,f.storage_bucket,f.id,key]);
      const repo=new ArchivadoRepository(adapter(tx));
      try { await repo.reservar({reservaId,empresa:f.empresa_codigo,clienteId:Number(f.cliente_destino_id),
        expedienteId:f.expediente_id==null?null:Number(f.expediente_id),workspaceId:f.workspace_id==null?null:Number(f.workspace_id),
        contexto:{origen,archivoId:Number(f.id),documentoId:Number(f.documento_id),modo,
          ...(ordenPagoId?{ordenPagoId}:{}),
          ...(tardio?{origenFisico:{bucket:f.storage_bucket,key:f.storage_key}}:{})},regla:n.regla,anio:Number(periodo.anio),mes:Number(periodo.mes),
        cuenta,bucket:f.storage_bucket,key,sha256:f.hash_sha256,bytes:Number(f.bytes),
        nasDestino:this.config.get<string>('R2_NAS_DESTINATION')||'SYNOLOGY_DEV',ruta:n.rutaRelativa,actorId});
      } catch(error) {
        if(error instanceof Error && ['ARCHIVADO_COLISION_RESERVA_PERMANENTE','ARCHIVADO_IDENTIDAD_YA_ARCHIVADA'].includes(error.message)){
          await bloquear('COLISION_NOMENCLATURA_REQUIERE_REGLA');continue;
        }
        throw error;
      }
      await repo.confirmar(reservaId,Number(f.id),Number(f.documento_id),Number(f.version));
      const distribucionIds=modalidadDespacho==='ARCHIVO_EXACTO'
          ?await reconciliarArchivo(f)
          :actorId?await (modalidadPlanificacion==='ARCHIVO_EXACTO'
        ?new ArchivadoRepository(adapter(tx)).planificarDocumentoNm(documentoId,actorId,workspaceId,Number(f.id))
        :new ArchivadoRepository(adapter(tx)).planificarDocumentoNm(documentoId,actorId,workspaceId)):[];
      this.postcommit?.registrar(documentoId,Number(f.id),actorId?{
        actorId,workspaceId,
        ...(modalidadDespacho==='ARCHIVO_EXACTO'
          ?{modalidadDespacho,distribucionIds}:{})
      }:undefined);
    }

    if(modalidadDespacho==='ARCHIVO_EXACTO'
      &&reconciliacionesFocales!==1)
      throw new Error('ARCHIVADO_RECONCILIACION_FOCAL_INCOMPLETA');
  }

  async prepararRegularizador(tx:Executor,row:any,ordenPagoId:number,tipo:string,metadata:any,
    tecnico:string,actor:any,identity:string){
    const ops=await tx.unsafe(`SELECT p.documento_id,c.expediente_v1_id
      FROM documentos.documentos_operativos_principales p
      JOIN documentos.contenedores_operativos c ON c.id=p.contenedor_operativo_id
      WHERE p.id=$1 AND p.tipo_principal='ORDEN_PAGO' AND p.estado='activo' AND p.es_principal_activo=true
        AND c.estado='activo' AND c.empresa_codigo=$2 AND c.cliente_destino_id=$3`,
      [ordenPagoId,row.empresa_codigo,row.cliente_destino_id]);
    if(ops.length!==1)throw new Error('ARCHIVADO_OP_CONTEXTO_NO_ACREDITADO');
    return this.prepararCompras(tx,row,{tipoDocumental:tipo,origen:'REGULARIZACION_OP',
      documentoBaseId:Number(ops[0].documento_id),ordenPagoId,expedienteId:ops[0].expediente_v1_id,
      metadata},tecnico,{actorId:actor.actorId},identity);
  }

  async prepararOp(tx: Executor,row: any,ids: { documentoId:number;ordenPagoId:number },tecnico:string,actor:any,identity:string) {
    if(!this.habilitado())return{destination:tecnico,reserva:null,bloqueo:undefined};
    const rows=await tx.unsafe(`SELECT d.numero,c.expediente_v1_id FROM documentos.documentos d
      JOIN documentos.documentos_operativos_principales p ON p.documento_id=d.id
      JOIN documentos.contenedores_operativos c ON c.id=p.contenedor_operativo_id
      WHERE d.id=$1 AND p.id=$2 AND d.tipo_documental='ORDEN_PAGO' AND d.estado='confirmado'
      AND c.empresa_codigo=$3 AND c.cliente_destino_id=$4`,[ids.documentoId,ids.ordenPagoId,row.empresa_codigo,row.cliente_destino_id]);
    if(rows.length!==1)throw new Error('ARCHIVADO_OP_CONTEXTO_NO_ACREDITADO');
    return this.prepararCompras(tx,row,{tipoDocumental:'ORDEN_PAGO',origen:'FINANZAS_OP',ordenPagoId:ids.ordenPagoId,expedienteId:rows[0].expediente_v1_id,
      metadata:{numero:rows[0].numero}},tecnico,{actorId:actor.id},identity);
  }

  async conExclusion<T>(tx: Executor,row: any,key:string,work:()=>Promise<T>):Promise<T> {
    const reserva=row.metadata?.archivadoReserva;
    if(!reserva)return work();
    if(!this.habilitado()||reserva.key!==key)throw new Error('ARCHIVADO_DESTINO_NO_ACREDITADO');
    const rows=await tx.unsafe(`SELECT r2_cuenta FROM documentos.archivados_documentales
      WHERE reserva_id=$1 AND r2_bucket=$2 AND r2_key=$3 AND empresa_codigo=$4 AND cliente_destino_id=$5`,
      [reserva.reservaId,row.storage_bucket,key,row.empresa_codigo,row.cliente_destino_id]);
    if(rows.length!==1)throw new Error('ARCHIVADO_DESTINO_NO_ACREDITADO');
    return conExclusionFisica(tx,rows[0].r2_cuenta,row.storage_bucket,key,work);
  }

}
