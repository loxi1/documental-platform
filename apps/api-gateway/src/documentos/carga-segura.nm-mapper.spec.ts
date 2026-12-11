import { validateSecureUploadBody } from './carga-segura.validation';
import { mapSecureUploadSuccess } from './carga-segura.mapper';

describe('NM P3 HTTP outcomes',()=>{
 const base={kind:'NM_ALMACEN',operacionId:50,documentoId:null,archivoId:null,grupoFacturaId:20,guiaDocumentoId:null,actorOriginalId:4,revision:0,estadoTransporte:'iniciada',requiereReconciliacion:false,nuevoDocumento:false};
 it.each(['RECUPERAR','CANCELADA','CONSULTAR_VINCULAR','RECUPERAR_DOCUMENTO','CONCILIAR_SIN_PUT','CONTINUAR_MISMA_OPERACION'])('preserves %s without fabricated CREATED or leaked protocol',accion=>{
  const r=mapSecureUploadSuccess({...base,accion,storageKey:'private',fencingToken:'private',metadata:{private:true}});
  expect(r.status).toBe(200);expect(r.data).toMatchObject({kind:'NM_ALMACEN',accion,documentoId:null,archivoId:null,cargaOperacionId:50});
  expect(r.data).not.toHaveProperty('metadata');expect(r.data).not.toHaveProperty('storageKey');expect(r.data).not.toHaveProperty('fencingToken');
 });
 it('201 only when both persistent identities exist and the caller reports actual creation',()=>{
  expect(mapSecureUploadSuccess({...base,accion:'CONTINUAR_MISMA_OPERACION',documentoId:701,archivoId:702,nuevoDocumento:true}).status).toBe(201);
 });
 it.each([{accion:'UNKNOWN'},{revision:-1},{revision:0.1},{grupoFacturaId:0},{documentoId:701},{nuevoDocumento:true}])('rejects contradictory result %j',change=>{
  expect(()=>mapSecureUploadSuccess({...base,accion:'RECUPERAR',...change})).toThrow();
 });
});

describe('NM external multipart boundary',()=>{
 const base={expedienteId:'6',documentoBaseId:'18',grupoFacturaId:'20',tipoDocumental:'NOTA_INGRESO',tipoRelacion:'adjunto_nota_ingreso',esPrincipal:'false',canalIngreso:'ALMACEN_LEGACY_UPLOAD_NOTA_INGRESO',recepcionIntencion:'RECUPERAR_O_CREAR',guiaDocumentoId:'222',aperturaClave:'f817e22b-e396-47ab-914f-d7cce9b6b7a1'};
 it('parses explicit guide and stable aperture only for Almacen',()=>{expect(validateSecureUploadBody(base)).toMatchObject({guiaDocumentoId:222,recepcionIntencion:'RECUPERAR_O_CREAR',aperturaClave:base.aperturaClave});});
 it.each([{canalIngreso:'WEB_ADMIN_CARGA_SEGURA'},{recepcionIntencion:'FORCE'},{aperturaClave:'bad'},{guiaDocumentoId:'0'},{metadata:{contexto:{nmReclamacionId:'forged'}}}])('rejects %j',change=>{expect(()=>validateSecureUploadBody({...base,...change})).toThrow();});
});
