/** Explicit opt-in DEV physical witnesses; no cleanup, no historical replay, no alternate archiver. */
import { readFileSync,appendFileSync,mkdirSync,statSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { createRequire } from 'node:module';
import { randomUUID,createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
let mockDevSql:any;
jest.mock('@documental/database',()=>({get sql(){return mockDevSql;}}));
jest.mock('@documental/shared',()=>({NatsSubjects:{AuthValidateToken:'auth.validate-token'},REQUEST_ID_HEADER:'x-request-id'}));
import { R2CargaSeguraStorage } from '../carga-segura/carga-segura.storage';
import { TmpRepository } from '../tmp/tmp.repository';
import { TmpService } from '../tmp/tmp.service';
import { ArchivadoPostcommit } from './archivado-postcommit';
import { ArchivadoDocumentalService } from './archivado-documental.service';
import { ArchivadoMaterializacionService } from './archivado-materializacion.service';
import { ArchivadoRuntimeService } from './archivado-runtime.service';
import { ArchivadoPreviewToken } from './archivado-preview-token';
import { DocumentosRepository } from '../documentos.repository';
import { OrdenPagoService } from '../../documental-v2/finanzas/orden-pago.service';
import { OrdenPagoArchivoService } from '../orden-pago/orden-pago-archivo.service';
import { OrdenPagoArchivoRepository } from '../orden-pago/orden-pago-archivo.repository';
import { CatalogoConceptosObligacionRepository } from '../../documental-v2/catalogo-conceptos-obligacion.repository';
import { ConfigProveedoresConceptoOpRepository } from '../../documental-v2/config-proveedores-concepto-op.repository';
import { ConfigBeneficiariosRendicionOpRepository } from '../../documental-v2/config-beneficiarios-rendicion-op.repository';
import { AuditoriaOperativaV2Repository } from '../../documental-v2/auditoria-operativa-v2.repository';
import { ObligacionesSnapshotRepository } from '../../documental-v2/obligaciones-snapshot.repository';
import { RegularizadoresObligacionRepository } from '../../documental-v2/regularizadores-obligacion.repository';
import { ContenedorOperativoRepository } from '../../documental-v2/contenedor-operativo.repository';
import { DocumentoOperativoPrincipalRepository } from '../../documental-v2/documento-operativo-principal.repository';
import { GrupoFacturaRepository } from '../../documental-v2/grupo-factura.repository';
import { GrupoFacturaDocumentoRepository } from '../../documental-v2/grupo-factura-documento.repository';
import { DocumentoExistenteReadonlyRepository } from '../../documental-v2/documento-existente-readonly.repository';
import { AsociarDocumentoGrupoFacturaV2UseCase } from '../../documental-v2/use-cases/asociar-documento-grupo-factura-v2.usecase';
import { RegularizarObligacionOpReciboHonorarioUseCase } from '../../documental-v2/use-cases/regularizar-obligacion-op-recibo-honorario.usecase';
import { RegularizarObligacionOpFacturaUseCase } from '../../documental-v2/use-cases/regularizar-obligacion-op-factura.usecase';
import { ReciboHonorarioTempMaterializationRepository } from '../recibo-honorario-temp/recibo-honorario-temp-materialization.repository';
import { ReciboHonorarioTempMaterializationService } from '../recibo-honorario-temp/recibo-honorario-temp-materialization.service';
import { FacturaTempMaterializationRepository } from '../factura-temp/factura-temp-materialization.repository';
import { FacturaTempMaterializationService } from '../factura-temp/factura-temp-materialization.service';
import { HeadObjectCommand } from '@aws-sdk/client-s3';

const run=process.env.BBTI_OP_PHYSICAL_DEV==='YES'?describe:describe.skip;
run('OP subtypes institutional DEV physical circuit (witnesses preserved)',()=>{
 let env:Record<string,string>,config:any,storage:R2CargaSeguraStorage,tmp:TmpService,temps:TmpRepository;
 let archive:ArchivadoDocumentalService,runtime:ArchivadoRuntimeService,op:OrdenPagoService,opFiles:OrdenPagoArchivoService;
 let actor:any,provider:any,snapshot:ObligacionesSnapshotRepository,regularizers:RegularizadoresObligacionRepository,audit:AuditoriaOperativaV2Repository,associate:AsociarDocumentoGrupoFacturaV2UseCase;
 let directory:string,marker:string;
 const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
 function record(event:string,data:any){appendFileSync(resolve(directory,'receipts.jsonl'),JSON.stringify({at:new Date().toISOString(),marker,event,...data})+'\n',{mode:0o600});}
 function pdf(label:string){
  const text=`BT /F1 12 Tf 50 750 Td (${label.replace(/[^A-Za-z0-9 _-]/g,'_')}) Tj ET`;
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`];
  let body='%PDF-1.4\n';const offsets=[0];objects.forEach((o,i)=>{offsets.push(Buffer.byteLength(body));body+=`${i+1} 0 obj\n${o}\nendobj\n`;});const start=Buffer.byteLength(body);body+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;return Buffer.from(body);
 }
 beforeAll(async()=>{
  const root=resolve(__dirname,'../../../../..');env={};for(const [key,value] of Object.entries(parseEnv(readFileSync(resolve(root,'.env'),'utf8')))){if(typeof value==='string')env[key]=value;}const url=new URL(env.DATABASE_URL);
  expect(url.hostname).toBe('172.29.0.2');expect(url.pathname).toBe('/gestion_documental_g2_prodclone_20261028');expect(decodeURIComponent(url.username)).toBe('bbti_lab3005_app');
  expect(env.R2_NAS_DESTINATION).toBe('SYNOLOGY_DEV');expect(env.R2_NAS_SMB_HOST).toBe('192.168.0.198');expect(env.R2_NAS_SMB_ROOT).toBe('_DEV_DOCUMENTAL_PLATFORM');
  expect(env.R2_NAS_ARCHIVE_ENABLED).toBe('true');expect(env.R2_NAS_AUTO_ENABLED).toBe('true');
  const require=createRequire(resolve(root,'packages/database/package.json'));
  mockDevSql=require('postgres')(env.DATABASE_URL,{max:10,connect_timeout:5,connection:{application_name:'BBTI_OP_G2_PHYSICAL_WITNESS',statement_timeout:'20s',lock_timeout:'5s'}});
  require('drizzle-orm/postgres-js').drizzle(mockDevSql); // Exact institutional database serializer initialization.
  const [identity]=await mockDevSql`SELECT current_database() AS db,current_user AS role,system_identifier::text AS system FROM pg_control_system()`;
  expect(identity.system).toBe('7702168220065140785');expect(identity.db).toBe('gestion_documental_g2_prodclone_20261028');expect(identity.role).toBe('bbti_lab3005_app');
  directory=process.env.BBTI_OP_PHYSICAL_EVIDENCE_DIR!;expect(directory).toMatch(/^\/home\/loxi1\/bbti-evidence\/op-subtypes-r1\//);mkdirSync(directory,{recursive:true,mode:0o700});marker='BBTI_OP_G2_'+randomUUID();record('PREFLIGHT_DATABASE',{identity});
  process.env.DATABASE_URL=env.DATABASE_URL; // Same process-only DEV target for institutional dynamic imports.
  config={get:(key:string)=>key==='NODE_ENV'?'development':env[key]};
  storage=new R2CargaSeguraStorage(config);const endpoint=await storage.getArchivadoClient().config.endpoint!();
  expect(endpoint.hostname).toBe('45c5e83f071c47dc00ea3b924b98828e.r2.cloudflarestorage.com');
  const auth=statSync(env.R2_NAS_SMB_AUTH_FILE);expect(auth.mode&0o077).toBe(0);expect(auth.uid).toBe(process.getuid!());
  execFileSync('smbclient',[`//${env.R2_NAS_SMB_HOST}/${env.R2_NAS_SMB_SHARE}`,'-A',env.R2_NAS_SMB_AUTH_FILE,'-m','SMB3','-c','cd "_DEV_DOCUMENTAL_PLATFORM"; ls'],{timeout:15000,stdio:['ignore','pipe','pipe']});
  for(const port of [3000,3001,3002]){const response=await fetch(`http://localhost:${port}/api/v1/ready`,{signal:AbortSignal.timeout(10000)});expect(response.status).toBe(200);}
  record('PREFLIGHT_STORAGE',{r2Endpoint:endpoint.hostname,bucket:env.R2_BUCKET||env.R2_BUCKET_NAME||env.STORAGE_R2_BUCKET,nasRoot:env.R2_NAS_SMB_ROOT,nasAccess:'READ_ONLY_PASS',configurationChanged:false});
  const [w]=await mockDevSql`SELECT id,usuario_id FROM auth.usuario_workspaces WHERE id=10 AND empresa_codigo='BBTEC' AND cliente_destino_id=1`;expect(w).toBeDefined();
  actor={id:Number(w.usuario_id),workspaceId:Number(w.id),empresaCodigo:'BBTEC',clienteDestinoId:1,requestId:randomUUID(),correlationId:randomUUID()};
  const [p]=await mockDevSql`SELECT id,ruc,razon_social FROM core.proveedores WHERE ruc ~ '^[0-9]{11}$' ORDER BY id LIMIT 1`;provider=p;
  const post=new ArchivadoPostcommit();const material=new ArchivadoMaterializacionService(config,storage);archive=new ArchivadoDocumentalService(config,post,material);runtime=new ArchivadoRuntimeService(config,storage,undefined as any,archive,post);runtime.onModuleInit();
  temps=new TmpRepository();const docs=new DocumentosRepository(archive);tmp=new TmpService(temps,config,storage,undefined as any,undefined as any,docs,undefined,archive,runtime);
  audit=new AuditoriaOperativaV2Repository();snapshot=new ObligacionesSnapshotRepository();regularizers=new RegularizadoresObligacionRepository();
  op=new OrdenPagoService(audit,new CatalogoConceptosObligacionRepository(),snapshot,regularizers,new ConfigProveedoresConceptoOpRepository(),new ConfigBeneficiariosRendicionOpRepository(),undefined as any);
  opFiles=new OrdenPagoArchivoService(op,new OrdenPagoArchivoRepository(audit,archive),temps,tmp,docs,audit,archive);
  associate=new AsociarDocumentoGrupoFacturaV2UseCase(new ContenedorOperativoRepository(),new DocumentoOperativoPrincipalRepository(),new GrupoFacturaRepository(),new GrupoFacturaDocumentoRepository(),new DocumentoExistenteReadonlyRepository(),audit);
 },40000);
 afterAll(async()=>{
  try { if(process.env.DATABASE_URL){const actual=await import('@documental/database');
    if(actual.sql!==mockDevSql){const [i]=await actual.sql`SELECT current_database() AS db,system_identifier::text AS system FROM pg_control_system()`;
      expect(i.db).toBe('gestion_documental_g2_prodclone_20261028');expect(i.system).toBe('7702168220065140785');await actual.sql.end({timeout:3});}}
  } finally {if(mockDevSql)await mockDevSql.end({timeout:3});storage?.getArchivadoClient().destroy();}
 },15000);
 function input(conceptoCodigo:string){return {contenedorOperativoId:37,fechaEmision:'2026-11-20',monto:'1.00',moneda:'PEN',conceptoCodigo,observacion:marker,
  ...(conceptoCodigo==='RECIBO_HONORARIOS'?{beneficiarioNombreLibre:marker}:conceptoCodigo==='ENERGIA_ELECTRICA'?{proveedorId:Number(provider.id)}:{})};}
 function tmpActor(){return {actorId:actor.id,workspaceId:actor.workspaceId,empresaCodigo:actor.empresaCodigo,clienteDestinoId:actor.clienteDestinoId,idempotencyKey:randomUUID(),requestId:actor.requestId,correlationId:actor.correlationId};}
 async function proof(archivoId:number,bytes:Buffer,label:string){
  const rows=await mockDevSql`SELECT * FROM documentos.archivados_documentales WHERE archivo_id=${archivoId}`;expect(rows).toHaveLength(1);const row=rows[0];
  record('ARCHIVE_STATE',{label,archivoId,reservaId:Number(row.id),reservaUuid:row.reserva_id,documentoId:Number(row.documento_id),storageKey:row.r2_key,rutaRelativa:row.ruta_relativa,nasEstado:row.nas_estado,r2Estado:row.r2_estado,trabajoEstado:row.trabajo_estado,bytes:Number(row.tamano_bytes),sha256:row.sha256,error:row.ultimo_error_codigo??null});
  expect(row.nas_estado).toBe('VERIFICADO');expect(row.r2_key).toBe(row.ruta_relativa);expect(row.sha256).toBe(sha(bytes));expect(Number(row.tamano_bytes)).toBe(bytes.length);
  const nas=(runtime as any).nas();const independent=await nas.leerParaVisor(row);expect(sha(independent)).toBe(sha(bytes));
  const ticket=new ArchivadoPreviewToken(env.R2_NAS_PREVIEW_SECRET).emitir({archivoId,reservaId:row.reserva_id,empresa:'BBTEC',clienteId:1,sha256:row.sha256},Date.now());
  const viewed=await runtime.leerPreview(archivoId,ticket);expect(sha(viewed)).toBe(sha(bytes));
  const http=await fetch(`http://localhost:3000/api/v1/documentos/archivado/preview/${archivoId}?ticket=${encodeURIComponent(ticket)}`,{signal:AbortSignal.timeout(15000)});expect(http.status).toBe(200);const downloaded=Buffer.from(await http.arrayBuffer());expect(sha(downloaded)).toBe(sha(bytes));
  let head:number;try{const h=await storage.getArchivadoClient().send(new HeadObjectCommand({Bucket:row.r2_bucket,Key:row.r2_key}));head=h.$metadata.httpStatusCode!;}catch(e:any){head=e.$metadata?.httpStatusCode;}
  if(row.r2_estado==='ELIMINADO_ACREDITADO')expect(head).toBe(404);else expect(head).toBe(200);
  record('INDEPENDENT_VERIFICATION',{label,archivoId,nasReadSha256:sha(independent),viewerHttp:http.status,downloadSha256:sha(downloaded),bytes:bytes.length,r2Head:head,deletePerformedOnlyByInstitutionalPolicy:row.r2_estado==='ELIMINADO_ACREDITADO'});
  return row;
 }
 it.each([['application/pdf','pdf'],['image/png','png'],['image/jpeg','jpg']])('OP initial %s uses normal native writer and archive',async(mime,ext)=>{
  const a=tmpActor();const bytes=ext==='pdf'?pdf(marker+' OP'):readFileSync(`/tmp/bbti-op-subtypes-r1/fixtures/synthetic.${ext}`);
  const upload=await tmp.reserve(a,{originalname:`${marker}.${ext}`,mimetype:mime,buffer:bytes});record('TEMP_CREATED',{label:'OP_'+ext,tempId:upload.tempId,sha256:sha(bytes),bytes:bytes.length});
  const ids:any=await opFiles.crear({...input('PLAME'),tempId:upload.tempId},randomUUID(),actor);record('OP_CREATED',{label:'OP_'+ext,...ids});
  const row=await proof(ids.archivoInicial.archivoId,bytes,'OP_'+ext);expect(row.r2_key).toMatch(new RegExp('^documentos/2026/11/BBTEC/OP_\\d+\\.'+ext+'$'));
 },120000);
 async function regularizeWitness(ids:any,tipo:string){
  const a=tmpActor(),bytes=pdf(marker+' '+tipo+' '+ids.ordenPagoId);const upload=await tmp.reserve(a,{originalname:marker+'_'+tipo+'.pdf',mimetype:'application/pdf',buffer:bytes});record('TEMP_CREATED',{label:tipo,tempId:upload.tempId,sha256:sha(bytes),bytes:bytes.length});
  await tmp.bindRegularizacionOp(upload.tempId,a,ids.ordenPagoId,tipo);
  const service:any=tipo==='FACTURA'?new FacturaTempMaterializationService(new FacturaTempMaterializationRepository(),temps,tmp,archive):new ReciboHonorarioTempMaterializationService(new ReciboHonorarioTempMaterializationRepository(),temps,tmp,archive);
  const valid={fechaEmision:'2026-12-01',serie:tipo==='FACTURA'?'G201':'G202',numero:String(upload.tempId),rucEmisor:provider.ruc,razonSocialEmisor:provider.razon_social,proveedor:provider.razon_social,moneda:'PEN',montoTotal:'1.00'};
  await expect(service.materializar(upload.tempId,randomUUID(),actor,{...valid,rucEmisor:'1042685765'})).rejects.toMatchObject({response:{code:'REGULARIZADOR_OP_IDENTIDAD_FISCAL_INVALIDA'}});
  const [before]=await mockDevSql`SELECT documento_id,archivo_id,promovida_en FROM documentos.carga_operaciones WHERE id=${upload.tempId}`;expect(before.documento_id).toBeNull();expect(before.archivo_id).toBeNull();expect(before.promovida_en).toBeNull();
  record('INVALID_REJECTED_WITH_TEMP_RECOVERABLE',{label:tipo,tempId:upload.tempId,...before});
  const key=randomUUID();const result:any=await service.materializar(upload.tempId,key,actor,valid);record('MATERIALIZED',{label:tipo,tempId:upload.tempId,...result});
  const usecase:any=tipo==='FACTURA'?new RegularizarObligacionOpFacturaUseCase(snapshot,regularizers,new GrupoFacturaDocumentoRepository(),associate,audit,archive):new RegularizarObligacionOpReciboHonorarioUseCase(snapshot,regularizers,new GrupoFacturaDocumentoRepository(),associate,audit,archive);
  const confirmed=await usecase.execute({grupoFacturaId:ids.grupoFacturaId,documentoId:result.documentoId,usuario:actor});record('FINANCIAL_CONFIRMED',{label:tipo,...confirmed});
  const replay=await usecase.execute({grupoFacturaId:ids.grupoFacturaId,documentoId:result.documentoId,usuario:actor});expect(replay.idempotente).toBe(true);
  const [file]=await mockDevSql`SELECT expediente_id,storage_key FROM documentos.documentos_archivos WHERE id=${result.archivoId}`;expect(Number(file.expediente_id)).toBe(6);
  expect(file.storage_key).toMatch(new RegExp('^documentos/2026/11/BBTEC/OP_\\d+__'+(tipo==='FACTURA'?'FACTURA':'RH')+'_G20[12]-'+upload.tempId+'_'+provider.ruc+'\\.pdf$'));
  await proof(result.archivoId,bytes,tipo);
 }
 it.each(['RECIBO_HONORARIO','FACTURA'])('regularizer %s rejects invalid fiscal identity then recovers same TEMP',async tipo=>{
  const ids:any=await op.crear(input(tipo==='FACTURA'?'ENERGIA_ELECTRICA':'RECIBO_HONORARIOS'),randomUUID(),actor);record('OP_CREATED',{label:tipo,...ids});
  await regularizeWitness(ids,tipo);
 },120000);
 const concepts=['ENERGIA_ELECTRICA','AGUA','INTERNET','TELEFONIA','RECIBO_HONORARIOS','ONP','ESSALUD','AFP','SENATI','IGV','ITAN','RENTA_3RA','RENTA_4TA','RENTA_5TA','SEGUROS','PASAJES','CAPACITACION','EXAMEN_MEDICO','INGRESO_A_EMPRESA','TRANSFERENCIA_A_CONSORCIO','RENDICION','GASTO_BANCARIO','VARIOS'];
 it.each(concepts)('active OP concept %s: same institutional financial and physical contracts',async code=>{
  const concept=await new CatalogoConceptosObligacionRepository().buscarPorCodigo(code,mockDevSql);expect(concept?.activo).toBe(true);
  const payload:any={contenedorOperativoId:37,fechaEmision:'2026-11-20',monto:'1.00',moneda:'PEN',conceptoCodigo:code,observacion:marker};
  if(concept!.usoCodigoPago==='REQUERIDO')payload.codigoPago='G2-'+randomUUID().slice(0,8);
  if(concept!.tipoBeneficiario==='NOMBRE_LIBRE')payload.beneficiarioNombreLibre=marker;
  if(concept!.tipoBeneficiario==='PROVEEDOR'&&concept!.modoSeleccionBeneficiario==='AUTOCOMPLETE')payload.proveedorId=Number(provider.id);
  else if(!['NO_APLICA','NOMBRE_LIBRE'].includes(concept!.tipoBeneficiario)){
    const options:any=await op.beneficiariosElegibles(actor,{contenedorOperativoId:'37',conceptoCodigo:code});
    if(!options.items.length)record('NOT_ACCREDITED',{concept:code,reason:'NO_BENEFICIARIO_INSTITUCIONAL_CONFIGURADO'});
    expect(options.items.length).toBeGreaterThan(0);
    const field=concept!.tipoBeneficiario==='PROVEEDOR'?'proveedorId':concept!.tipoBeneficiario==='USUARIO'?'beneficiarioUsuarioId':'beneficiarioClienteDestinoId';
    payload[field]=Number(options.items[0].id);
  }
  const bytes=pdf(marker+' '+code),a=tmpActor();const upload=await tmp.reserve(a,{originalname:marker+'_'+code+'.pdf',mimetype:'application/pdf',buffer:bytes});record('TEMP_CREATED',{label:code,tempId:upload.tempId,sha256:sha(bytes),bytes:bytes.length});
  const ids:any=await opFiles.crear({...payload,tempId:upload.tempId},randomUUID(),actor);record('OP_CREATED',{label:code,...ids});
  await proof(ids.archivoInicial.archivoId,bytes,code);
  const allowed=await regularizers.listarCongeladosPorGrupoFacturaId(ids.grupoFacturaId,mockDevSql);
  record('FROZEN_FINANCIAL_CONTRACT',{concept:code,grupoFacturaId:ids.grupoFacturaId,regularizadores:allowed});
  for(const tipo of allowed){expect(['FACTURA','RECIBO_HONORARIO']).toContain(tipo);await regularizeWitness(ids,tipo);}
 },180000);
});
