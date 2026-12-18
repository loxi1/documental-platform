jest.mock('@documental/shared',()=>({NatsSubjects:{AuthValidateToken:'auth.validate'}}));
jest.mock('@documental/database',()=>({sql:Object.assign(jest.fn(),{reserve:jest.fn(),begin:jest.fn()})}));
import {of} from 'rxjs';
import {sql} from '@documental/database';
import {ArchivadoRuntimeService} from './archivado-runtime.service';
import {ArchivadoDocumentalService} from './archivado-documental.service';
import {ArchivadoMaterializacionService} from './archivado-materializacion.service';
import {ArchivadoPostcommit} from './archivado-postcommit';
import {ArchivadoRepository} from './archivado.repository';

const p5='af655bf0-dec2-43f2-b10d-dae1dbd907ed';
const original='documentos/2026/12/BBTEC/OC_001_4__FACTURA_F001-9_20100246172.pdf';
const destination=original.replace('.pdf','__V2.pdf');
 export function focalFlowFixture(options:{representative?:boolean;nas?:boolean;existingP5?:boolean;residual?:boolean;emptyP5?:boolean;anchorConflict?:boolean;concurrentCustody?:boolean}={}){
  jest.clearAllMocks();
  const docId=options.representative?924:91001,fileId=options.representative?887:91002,expId=options.representative?883:33;
  const events:string[]=[],destinations=new Set<string>();
  const h={failReconcile:false,failCommit:false,uncertainCommit:false,unlock:true,a:false,b:false,aCount:0,p3:!!options.nas,p5:!!options.existingP5,durable:false};
  let file:any={id:fileId,documento_id:docId,version:2,estado:'activo',estado_documental:'confirmado',empresa_documental:'BBTEC',
   empresa_codigo:'BBTEC',cliente_destino_id:1,expediente_id:null,workspace_id:999,creado_por:4,nm_contrato:false,tipo_documental:'FACTURA',
   storage_provider:'r2',storage_bucket:'synthetic',storage_key:`documentos/2026/12/BBTEC/${fileId}__candidate.pdf`,bytes:726,
   hash_sha256:'a'.repeat(64),documento_mime:'application/pdf',numero:'9',serie:'F001',ruc_emisor:'20100246172',origen_archivo:options.representative?'AGREGADO_COMO_VERSION':'upload_version_candidata',
   metadata:{archivadoNuevo:true,versionado:{accion:'AGREGADO_COMO_VERSION',documentoIdDestino:docId,archivoId:fileId,version:2}}};
  if(options.nas){file.storage_provider='nas';file.storage_bucket=null;file.storage_key=destination;file.metadata={versionado:file.metadata.versionado};}
  const query=async(q:string,v:any[],channel:'A'|'B')=>{
   if(q==='SET LOCAL jit=off')return [];
   if(q.startsWith('SELECT id FROM documentos.documentos WHERE')){events.push('DOC_LOCK_'+channel);return [{id:docId}];}
   if(q.includes('nm_adquirir_anclas')){events.push('ANCHORS_'+channel);if(options.anchorConflict)throw Object.assign(new Error('NM_CONTEXTO_OCUPADO'),{code:'55P03'});return [];}
   if(q.includes('SELECT DISTINCT p.id'))return [{principal_id:44}];
   if(q.startsWith('SELECT bbti_nm.nm_actor_contexto')){events.push('AUTH_'+channel);expect(v).toEqual([5,10,44]);return [{contexto:{empresa:'BBTEC',clienteId:1,expedienteId:expId,principalId:44}}];}
   if(q.startsWith('SELECT f.*')){if(options.concurrentCustody&&channel==='B')h.p3=true;events.push('FILE_LOCK_'+channel);return [{...file,metadata:structuredClone(file.metadata),custodias_confirmadas:h.p3?1:0}];}
   if(q.includes('SELECT coalesce(a.ruta_relativa')){events.push('ORIGINAL_LOCK_'+channel);return [{expediente_id:expId,ruta_original:original}];}
   if(q.includes('nm_documento_en_principal'))return [{autorizado:true}];
   if(q.includes('SELECT d.id,d.nm_contrato'))return [{id:docId,nm_contrato:false}];
   if(q.includes('SELECT a.reserva_id,a.contexto'))return [{reserva_id:'original-custody',grupo_id:'4'}];
   if(q.includes('SELECT g.id FROM documentos.grupos_factura'))return [{id:4}];
   if(q.includes('SELECT a.reserva_id FROM documentos.archivados_documentales'))return options.residual?[{reserva_id:'same-owned-residual'}]:[];
   if(q.includes('SELECT id FROM documentos.archivados_documentales'))return h.p3?[{id:'245'}]:[];
   if(q.startsWith('UPDATE documentos.documentos_archivos')){
    expect(channel).toBe('A');expect(h.aCount).toBe(2);
    if(q.includes('SET expediente_id')){events.push('CAS');file.expediente_id=expId;return [{id:file.id}];}
    events.push('POINTERS');file.storage_key=v[1];file.metadata.archivadoReserva=JSON.parse(v[2]);return [{id:file.id}];
   }
   if(q.startsWith('UPDATE documentos.ocr_resultados')||q.startsWith('UPDATE documentos.carga_operaciones')){expect(channel).toBe('A');return [];}
   if(q.includes('SELECT a.id')&&q.includes('destinos_fisicos_documentales')){expect(channel).toBe('A');return h.p3?[{id:'245'}]:[];}
   if(q==='ASSERT_CALLER_TX'){expect(channel).toBe('A');expect(h.a).toBe(true);return [];}
   throw new Error('UNEXPECTED_'+channel+'_QUERY:'+q);
  };
  const session={release:jest.fn(()=>events.push('RELEASE')),unsafe:jest.fn(async(q:string,v:any[]=[])=>{
   if(q==='BEGIN'){expect(h.a||h.b).toBe(false);h.b=true;events.push('B_BEGIN');return Object.assign([],{command:q});}
   if(q==='COMMIT'||q==='ROLLBACK'){h.b=false;events.push('B_'+q);return Object.assign([],{command:q});}
   if(q.includes('pg_try_advisory_lock')){expect(h.a||h.b).toBe(false);events.push('LOCK');return [{locked:true}];}
   if(q.includes('pg_advisory_unlock')){expect(h.a||h.b).toBe(false);events.push('UNLOCK');return [{pg_advisory_unlock:h.unlock}];}
   expect(h.b).toBe(true);return query(q,v,'B');
  })};
  (sql.reserve as jest.Mock).mockResolvedValue(session);
  (sql as unknown as jest.Mock).mockResolvedValue([{id:33}]);
  (sql.begin as jest.Mock).mockImplementation(async work=>{
   expect(h.a||h.b).toBe(false);h.a=true;h.aCount++;events.push('A_BEGIN'+h.aCount);
   const before=structuredClone(file),p3=h.p3,pending=h.p5;
   try{
    const result=await work({unsafe:async(q:string,v:any[]=[])=>query(q,v,'A')});
    if(h.aCount===2&&(h.failCommit||h.uncertainCommit))throw new Error('COMMIT_UNCERTAIN');events.push('A_COMMIT'+h.aCount);return result;
   }catch(e){if(h.uncertainCommit&&h.aCount===2){events.push('A_OUTCOME_UNKNOWN');}else{file=before;h.p3=p3;h.p5=pending;events.push('A_ROLLBACK'+h.aCount);}throw e;}finally{h.a=false;}
  });
  const storage={statObject:jest.fn(async()=>{expect(h.a||h.b).toBe(false);return {exists:destinations.has(destination)};}),
   copyObject:jest.fn(async()=>{expect(h.a||h.b).toBe(false);events.push('COPY');destinations.add(destination);}),
   verifyExistingObject:jest.fn(async()=>{expect(h.a||h.b).toBe(false);events.push('VERIFY');})};
  const config={get:(k:string)=>({R2_NAS_ARCHIVE_ENABLED:'true',R2_ACCOUNT_ID:'synthetic-account',R2_NAS_DESTINATION:'SYNOLOGY_DEV'}[k])};
  const boundary=new ArchivadoPostcommit();const dispatch=jest.fn(async()=>{expect(h.a||h.b).toBe(false);events.push('DISPATCH');});boundary.conectar(dispatch);
  const material=new ArchivadoMaterializacionService(config as any,storage as any);
  const documental=new ArchivadoDocumentalService(config as any,boundary,material);
  const nats={send:()=>of({valid:true,payload:{sub:5,workspaceId:10,sistema:'DOCUMENTAL',empresa:'BBTEC',clienteDestinoId:1,permisos:{actions:['ocr.confirmar']}}})};
  const runtime:any=new ArchivadoRuntimeService(config as any,storage as any,nats as any,documental,boundary);
  const reserve=jest.spyOn(ArchivadoRepository.prototype,'reservar').mockImplementation(async()=>{expect(h.b).toBe(true);h.durable=true;events.push('DURABLE');return 'RESERVADO';});
  jest.spyOn(ArchivadoRepository.prototype,'confirmar').mockImplementation(async function(this:any){await this.db.query('ASSERT_CALLER_TX',[]);events.push('P3_CONFIRM');h.p3=true;});
  jest.spyOn(ArchivadoRepository.prototype,'descubrirDistribucionesFocales').mockImplementation(async function(this:any){await this.db.query('ASSERT_CALLER_TX',[]);return h.p5?[p5]:[];});
  jest.spyOn(ArchivadoRepository.prototype,'planificarDocumentoNm').mockImplementation(async function(this:any){await this.db.query('ASSERT_CALLER_TX',[]);
   if(h.failReconcile)throw new Error('P5_RECONCILIATION_FAILED');if(options.emptyP5)return [];h.p5=true;events.push('P5_PLAN');return [p5];});
  jest.spyOn(runtime,'autorizarDistribucionesFocales').mockImplementation(async(_actors:any,repo:any)=>{
   await repo.db.query('ASSERT_CALLER_TX',[]);return [{id:p5,origen:{id:245,version:2,empresa_codigo:'BBTEC',cliente_destino_id:1,expediente_id:expId}}];
  });
  return {h,events,storage,destinations,dispatch,session,reserve,run:()=>runtime.confirmarVersionAceptadaFocal(expId,docId,fileId,2,'Bearer synthetic'),file:()=>file};
 }
