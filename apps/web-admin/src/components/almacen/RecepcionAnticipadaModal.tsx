"use client";
import { useRef,useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { PreviewDocumento } from '@/components/common/PreviewDocumento';
import { OcrValidationModal,type OcrValidationFormState } from '@/components/ocr/OcrValidationModal';
import { procesarArchivoOcr,type ProcesarOcrResultado } from '@/services/ocr-procesamiento';
import { listarPrincipalesAlmacenNm,listarCargasAlmacenNm,cargarDocumentoAlmacenNm,recuperarCargaAlmacenNm,
 prepararRecuperacionAlmacenNm,confirmarCargaAlmacenNm,type PrincipalAlmacenNm,type ConfirmacionCargaAlmacenNm } from '@/services/almacen-nm';

export function RecepcionAnticipadaModal({onClose,onConfirmed}:{onClose:()=>void;onConfirmed:(expedienteId:number,grupoId:number)=>void}) {
 const [texto,setTexto]=useState(''),[offset,setOffset]=useState(0),[principal,setPrincipal]=useState<PrincipalAlmacenNm|null>(null);
 const [ocupado,setOcupado]=useState(false),[error,setError]=useState<string|null>(null),[ver,setVer]=useState(false);
 const [validacion,setValidacion]=useState<{resultado:ProcesarOcrResultado;operacionId:number;grupoId:number;revision:number;ocrId:number|null;confirmacionId:string}|null>(null);
 const reserva=useRef<{fingerprint:string;apertura:string;key:string}|null>(null),sello=useRef<ConfirmacionCargaAlmacenNm|null>(null);
 const opciones=useQuery({queryKey:['nm-anticipada-principales',texto,offset],queryFn:()=>listarPrincipalesAlmacenNm(texto,offset)});
 const pendientes=useQuery({queryKey:['nm-anticipada-pendientes',principal?.principalId],enabled:!!principal,
  queryFn:()=>listarCargasAlmacenNm({expedienteId:principal!.expedienteId,documentoBaseId:principal!.documentoBaseId})});
 async function recuperar(operacionId:number) {
  if(!principal)throw new Error('Seleccione una OC/OS.');
  const r=await recuperarCargaAlmacenNm(operacionId),inicial=prepararRecuperacionAlmacenNm(r,principal);
  if(r.contexto.tipoDocumental!=='GUIA_REMISION')throw new Error('La operación no corresponde a una Guía.');
  const confirmacionId=inicial.confirmacionId??crypto.randomUUID();
  sello.current=inicial.sellada?{revision:r.revision,confirmacionId,ocrResultadoId:inicial.ocrResultadoId,metadata:inicial.metadata}:null;
  setValidacion({operacionId,grupoId:Number(r.contexto.grupoOrigenId),revision:r.revision,ocrId:inicial.ocrResultadoId,confirmacionId,
   resultado:{archivoId:r.archivoId,documentoId:r.documentoId,tipoDocumental:'GUIA_REMISION',metadata:inicial.metadata} as unknown as ProcesarOcrResultado});
 }
 async function cargar(file:File) {
  if(!principal||ocupado)return;
  setOcupado(true);setError(null);
  try {
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('');
   const fingerprint=JSON.stringify([principal.principalId,hash,file.type,file.size,file.name]);
   reserva.current=reserva.current?.fingerprint===fingerprint?reserva.current:{fingerprint,apertura:crypto.randomUUID(),key:crypto.randomUUID()};
   const adm=await cargarDocumentoAlmacenNm({expedienteId:principal.expedienteId,documentoBaseId:principal.documentoBaseId,
    grupoFacturaId:null,guiaDocumentoId:null,tipoDocumental:'GUIA_REMISION',recepcionIntencion:'OTRA_RECEPCION',aperturaClave:reserva.current.apertura},file,reserva.current.key);
   if(adm.requiereReconciliacion||['CANCELADA','CONCILIAR_SIN_PUT'].includes(adm.accion))throw new Error('La carga requiere recuperar o conciliar su estado; no vuelva a adjuntar el archivo.');
   if(['CONSULTAR_VINCULAR','RECUPERAR_DOCUMENTO'].includes(adm.accion)){
    onConfirmed(principal.expedienteId,adm.grupoFacturaId);return;
   }
   if(adm.nuevoDocumento&&adm.archivoId) {
    try{await procesarArchivoOcr(String(adm.archivoId),{tipoEsperado:'GUIA_REMISION',areaOrigen:'ALMACEN',clienteAbreviatura:principal.empresa,
      expedienteId:principal.expedienteId,documentoBaseId:principal.documentoBaseId,tipoRelacionSugerida:'adjunto_guia',canalIngreso:'ALMACEN_LEGACY_UPLOAD_GUIA',reprocesar:false});}
    catch{/* Un resultado fallido o tardío se recupera; no se repite OCR al abrir pendientes. */}
   }
   await recuperar(adm.operacionId);
  }catch(e){setError(e instanceof Error?e.message:'No se pudo completar la carga.');await pendientes.refetch();}
  finally{setOcupado(false);}
 }
 async function confirmar(form:OcrValidationFormState) {
  if(!principal||!validacion)throw new Error('No hay una carga recuperada.');
  sello.current??={revision:validacion.revision,confirmacionId:validacion.confirmacionId,ocrResultadoId:validacion.ocrId,
   metadata:{tipoDocumental:'GUIA_REMISION',numero:form.numero,serie:form.serie,fechaEmision:form.fechaEmision,
    rucEmisor:form.rucEmisor||form.rucProveedor,rucProveedor:form.rucEmisor||form.rucProveedor,
    razonSocial:form.razonSocial,proveedor:form.proveedor||form.razonSocial,rucComprador:form.rucComprador}};
  await confirmarCargaAlmacenNm(validacion.operacionId,sello.current);
  onConfirmed(principal.expedienteId,validacion.grupoId);
 }
 return <>
  <Modal isOpen={!validacion} onClose={()=>{if(!ocupado)onClose();}} className="max-w-4xl p-5">
   <div className="max-h-[85vh] overflow-auto space-y-3">
    <h2 className="text-lg font-semibold">Adjuntar Guía sin Factura</h2>
    <p className="text-sm text-muted-foreground">Seleccione una OC/OS confirmada. La recepción no crea una obligación ni un periodo contable.</p>
    <Input aria-label="Buscar OC/OS confirmada" placeholder="OC/OS, proveedor, RUC o centro de costo" value={texto} disabled={ocupado}
     onChange={e=>{setTexto(e.target.value);setOffset(0);}}/>
    {opciones.isError&&<p role="alert">No se pudieron consultar las OC/OS autorizadas.</p>}
    <div className="max-h-52 overflow-auto space-y-1">{opciones.data?.slice(0,20).map(p=><button type="button" key={p.principalId} disabled={ocupado}
      className={`w-full rounded border p-2 text-left text-sm ${principal?.principalId===p.principalId?'border-primary bg-muted':''}`}
      onClick={()=>{if(principal?.principalId!==p.principalId){reserva.current=null;sello.current=null;}setPrincipal(p);setVer(false);setError(null);}}>
      {p.tipo} {p.numero} · {p.empresa} · {p.codigoExpediente}<br/>{p.proveedor??'Proveedor no informado'} · {p.ruc??''}
    </button>)}</div>
    <div className="flex gap-2"><Button size="sm" variant="outline" disabled={!offset||ocupado} onClick={()=>setOffset(n=>Math.max(0,n-20))}>Anterior</Button>
      <Button size="sm" variant="outline" disabled={(opciones.data?.length??0)<=20||ocupado} onClick={()=>setOffset(n=>n+20)}>Siguiente</Button></div>
    {principal&&<section className="space-y-2 rounded border p-3">
      <p className="font-medium">{principal.tipo} {principal.numero} · {principal.empresa} · {principal.proveedor}</p>
      {principal.archivoId&&<Button size="sm" variant="outline" onClick={()=>setVer(v=>!v)}>Consultar OC/OS</Button>}
      {ver&&principal.archivoId&&<PreviewDocumento archivoId={principal.archivoId}/>}
      {pendientes.data?.map(p=><div key={p.operacionId} className="text-sm">{p.filename} · Pendiente
       <Button size="sm" variant="outline" disabled={ocupado} onClick={()=>{setOcupado(true);void recuperar(p.operacionId).catch(e=>setError(String(e.message))).finally(()=>setOcupado(false));}}>Recuperar</Button></div>)}
      {pendientes.isError&&<p role="alert">No se pudieron consultar las cargas pendientes.</p>}
      <label className="block text-sm">Adjuntar Guía<input type="file" accept="application/pdf,image/png,image/jpeg" disabled={ocupado}
       onChange={e=>{const file=e.target.files?.[0];if(file)void cargar(file);e.target.value='';}}/></label>
    </section>}
    {ocupado&&<p>Conservando la carga y recuperando los datos disponibles...</p>}
    {error&&<p role="alert">{error}</p>}
    <div className="flex justify-end"><Button variant="outline" disabled={ocupado} onClick={onClose}>Cerrar</Button></div>
   </div>
  </Modal>
  {validacion&&principal&&<OcrValidationModal open resultado={validacion.resultado} formularioContexto="ALMACEN"
   modo={validacion.ocrId?'ocr':'pendiente_manual_almacen'} fallbackArchivoId={(validacion.resultado as any).archivoId}
   tiposDocumentalesPermitidos={['GUIA']} tipoDocumentalInicial="GUIA_REMISION" tipoDocumentalBloqueado
   expedienteContexto={{id:principal.expedienteId,codigo:principal.codigoExpediente,empresa:principal.empresa}}
   onConfirm={confirmar} onClose={()=>{setValidacion(null);void pendientes.refetch();}}/>}
 </>;
}
