"use client";
import { documentoRecepcionVista } from "@/lib/recepcion-documento";

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { DocumentoActualPreview } from '@/components/common/DocumentoActualPreview';
import { getWorkspaceDocumentalV2, getDocumentosCandidatosGrupoFacturaV2, asociarDocumentoGrupoFacturaV2 } from '@/services/documental-v2-workspace';
import { listarPrincipalesAlmacenNm, listarCargasAlmacenNm, type PrincipalAlmacenNm } from '@/services/almacen-nm';
import { entityVista, getGruposFactura, getAdjuntosGrupo, getGrupoDocumentoPrincipalDocumentoId, getGrupoFacturaPersistidoId } from '@/components/documental-v2/workspace-v2-utils';
import { resolverGuiaNiDelGrupo } from '@/lib/almacen-guia-ni';

type Guia = {id:number;archivoId:number|null;serie:string;numero:string;proveedor:string;ruc:string;estado:string;grupos:number[];notas:string[]};
export function VincularGuiaModal({expedienteId,documentoBaseId,grupoFacturaId,destino,consultaDocumentoId,onClose,onLinked,onRecover}: {
 expedienteId:number;documentoBaseId:number;grupoFacturaId:number;consultaDocumentoId?:number|null;
 destino?: {
   orden:string;factura:string;periodo:string;
   empresa:string;proveedor:string;ruc:string;
 };
 onClose:()=>void;onLinked:()=>Promise<unknown>;onRecover:(operacionId:number,grupoId:number)=>void;
}) {
 const [texto,setTexto]=useState(''),[offset,setOffset]=useState(0),[principal,setPrincipal]=useState<PrincipalAlmacenNm|null>(null);
 const [seleccion,setSeleccion]=useState<number|null>(consultaDocumentoId??null),[confirmado,setConfirmado]=useState(false);
 const [ocupado,setOcupado]=useState(false),[error,setError]=useState<string|null>(null);
 const busqueda=useQuery({queryKey:['nm-vincular-principales',texto,offset],queryFn:()=>listarPrincipalesAlmacenNm(texto,offset)});
 const exp=principal?.expedienteId??expedienteId,base=principal?.documentoBaseId??documentoBaseId;
 const workspace=useQuery({queryKey:['nm-vincular-workspace',exp],queryFn:()=>getWorkspaceDocumentalV2(exp),staleTime:0});
 const candidatos=useQuery({queryKey:['nm-vincular-elegibles',grupoFacturaId,texto],queryFn:()=>getDocumentosCandidatosGrupoFacturaV2({grupoFacturaId,tipoDocumental:'GUIA_REMISION',texto,limite:50}),staleTime:0});
 const pendientes=useQuery({queryKey:['nm-vincular-pendientes',exp,base],queryFn:()=>listarCargasAlmacenNm({expedienteId:exp,documentoBaseId:base}),staleTime:0});
 useEffect(()=>{setSeleccion(consultaDocumentoId??null);setConfirmado(false);setError(null);},[base,grupoFacturaId,consultaDocumentoId]);
 const guias=useMemo(()=>{
   const items=new Map<number,Guia>();
   for(const grupo of getGruposFactura(workspace.data??{})) {
     if(Number(getGrupoDocumentoPrincipalDocumentoId(grupo))!==base)continue;
     const grupoId=Number(getGrupoFacturaPersistidoId(grupo));
     for(const value of getAdjuntosGrupo(grupo)) {
       const d=documentoRecepcionVista(value); if(!d)continue;
       if(!['GUIA','GUIA_REMISION'].includes(String(d.tipoDocumental??d.tipo_documental)))continue;
       const id=Number(d.documentoId??d.documento_id);if(!Number.isSafeInteger(id)||id<=0)continue;
       const ni=resolverGuiaNiDelGrupo(grupo,grupoId,id);
       const row=items.get(id)??{id,archivoId:Number(d.archivoId??d.archivo_id)||null,serie:String(d.serie??''),numero:String(d.numero??''),
         proveedor:String(d.razonSocialEmisor??d.proveedorNombre??''),ruc:String(d.rucEmisor??''),estado:String(d.estado??''),grupos:[],notas:[]};
       row.grupos.push(grupoId);
       if(ni.estado==='EXPLICITA')row.notas.push(String(ni.documento?.numero??'Nota de ingreso vinculada'));
       items.set(id,row);
     }
   }
   if (base===documentoBaseId && exp===expedienteId) for(const d of candidatos.data??[]) {
     const id=Number(d.documentoId);
     if(!items.has(id)&&Number.isSafeInteger(id)&&id>0)items.set(id,{id,archivoId:null,serie:'',numero:String(d.numeroDocumento??''),
       proveedor:String(d.proveedorNombre??''),ruc:String(d.proveedorRuc??''),estado:String(d.estado??''),grupos:[],notas:[]});
   }
   const q=texto.trim().toLocaleUpperCase();
   return [...items.values()].filter(g=>!q||[g.serie,g.numero,g.proveedor,g.ruc,`${g.serie}-${g.numero}`].join(' ').toLocaleUpperCase().includes(q));
 },[workspace.data,base,texto,candidatos.data,documentoBaseId,exp,expedienteId]);
 const guia=guias.find(g=>g.id===seleccion);
 const mismoPrincipal=exp===expedienteId&&base===documentoBaseId;
 const estado= !guia ? null : !mismoPrincipal?'Incompatible con la OC/OS destino':guia.grupos.includes(grupoFacturaId)?'Ya vinculada':
   guia.estado!=='confirmado'?'Pendiente de confirmación':candidatos.data?.some(d=>Number(d.documentoId)===guia.id)?'Disponible':'Incompatible con el grupo destino';
 async function vincular() {
   if(!guia||estado!=='Disponible'||!confirmado||ocupado)return;
   setOcupado(true);setError(null);
   try {await asociarDocumentoGrupoFacturaV2({grupoFacturaId,documentoId:guia.id,tipoRelacion:'adjunto_guia'});await onLinked();onClose();}
   catch(e){setError(e instanceof Error?e.message:'No se pudo vincular la Guía. Actualice su estado antes de reintentar.');}
   finally{setOcupado(false);}
 }
 return <Modal isOpen onClose={()=>{if(!ocupado)onClose();}} className="max-w-6xl p-4 sm:p-5">
  <div className="flex h-[78vh] min-h-0 flex-col gap-3 overflow-hidden">
   <header className="shrink-0 space-y-1 pr-10">
     <h2 className="text-base font-semibold">Consultar y vincular Guía existente</h2>
     <p className="text-xs text-muted-foreground">
       Consulte las Guías disponibles y sus asociaciones documentales.
     </p>
     <div className="rounded-lg border bg-muted/20 p-2"
       aria-label="Contexto documental destino">
       <div className="grid grid-cols-3 gap-2">
         <div className="min-w-0">
           <p className="text-[11px] text-muted-foreground">OC/OS destino</p>
           <p className="break-words text-xs font-semibold">{destino?.orden ?? "No informada"}</p>
         </div>
         <div className="min-w-0">
           <p className="text-[11px] text-muted-foreground">Factura destino</p>
           <p className="break-words text-xs font-semibold">{destino?.factura ?? "No informada"}</p>
         </div>
         <div className="min-w-0">
           <p className="text-[11px] text-muted-foreground">Periodo contable</p>
           <p className="text-xs font-semibold">{destino?.periodo ?? "No informado"}</p>
         </div>
       </div>
       <p className="mt-2 break-words border-t pt-1.5 text-xs text-muted-foreground">
         {[destino?.empresa,destino?.proveedor,destino?.ruc].filter(Boolean).join(" · ")}
       </p>
       <span className="sr-only">Grupo de Factura destino: {grupoFacturaId}</span>
     </div>
   </header>
   <Input className="shrink-0" value={texto} onChange={e=>{setTexto(e.target.value);setOffset(0);setConfirmado(false);}} placeholder="Proveedor, RUC, serie o número" aria-label="Buscar Guía o contexto OC/OS"/>
   <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3 overflow-hidden">
    <div className="flex min-h-0 min-w-0 flex-col gap-2 rounded-lg border p-2">
     <h3 className="shrink-0 px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
       Órdenes de compra / servicio
     </h3>
     <Button variant="outline" size="sm"
       className="h-auto shrink-0 whitespace-normal"
       onClick={()=>setPrincipal(null)}>
       OC/OS del grupo abierto
     </Button>
     <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
     {busqueda.data?.slice(0,20).map(p=><details key={p.principalId}
       open={p.documentoBaseId===base ? true : undefined}
       className={`rounded-lg border px-2 py-2 text-xs ${
         p.documentoBaseId===base ? 'bg-muted/50' : ''
       }`}>
       <summary className="cursor-pointer break-words font-medium">
         {p.tipo} {p.numero} · {p.empresa} · {p.codigoExpediente}
       </summary>
       <p className="mt-1 break-words text-muted-foreground">
         {p.proveedor??'Proveedor no informado'} · {p.ruc??''}
       </p>
       <Button size="sm" variant="ghost"
         className="mt-1 h-auto w-full justify-start whitespace-normal text-left text-xs"
         onClick={()=>{setPrincipal(p);setTexto('');}}>
         Consultar Guías y asociaciones
       </Button>
     </details>)}
     {busqueda.isError&&<p role="alert">No se pudieron consultar las OC/OS autorizadas.</p>}
     </div>
     <div className="flex shrink-0 justify-between gap-2"><Button size="sm" variant="outline" disabled={!offset} onClick={()=>setOffset(n=>Math.max(0,n-20))}>Anterior</Button>
       <Button size="sm" variant="outline" disabled={(busqueda.data?.length??0)<=20} onClick={()=>setOffset(n=>n+20)}>Siguiente</Button></div>
    </div>
    <div className="min-h-0 min-w-0 space-y-3 overflow-y-auto rounded-lg border p-3">
     <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
       Guías y contexto documental
     </h3>
     {(workspace.isError||candidatos.isError||pendientes.isError)&&<p role="alert">Consulta incompleta. No se habilita una vinculación sin acreditar compatibilidad.</p>}
     {guias.map(g=>{
       const estadoFila = !mismoPrincipal
         ? 'Incompatible con la OC/OS destino'
         : g.grupos.includes(grupoFacturaId)
         ? 'Ya vinculada'
         : g.estado!=='confirmado'
         ? 'Pendiente de confirmación'
         : candidatos.data?.some(d=>Number(d.documentoId)===g.id)
         ? 'Disponible'
         : 'Incompatible con el grupo destino';
       return <Button key={g.id} variant="outline"
         aria-label={`Consultar Guía ${g.serie}-${g.numero} · ${g.proveedor} · ${g.ruc}`}
         aria-pressed={seleccion===g.id}
         className={`h-auto w-full flex-col items-start gap-1 whitespace-normal p-3 text-left ${
           seleccion===g.id ? 'border-foreground bg-muted/50' : ''
         }`}
         onClick={()=>{setSeleccion(g.id);setConfirmado(false);}}>
         <span className="flex w-full flex-wrap items-center justify-between gap-2">
           <span className="font-semibold">{g.serie}-{g.numero}</span>
           <span className="rounded-md border px-2 py-0.5 text-xs font-normal">
             {estadoFila}
           </span>
         </span>
         <span className="break-words text-xs text-muted-foreground">
           {g.proveedor} · {g.ruc}
         </span>
       </Button>;
     })}
     {!workspace.isFetching&&!guias.length&&<p>No hay Guías con ese criterio en este contexto.</p>}
     {guia&&<div className="min-w-0 space-y-3 rounded-lg border p-3 text-sm">
       <p className="font-medium">{guia.serie}-{guia.numero} · {estado}</p>
       <p>{guia.proveedor} · {guia.ruc}</p>
       <p>Asociaciones documentales: {guia.grupos.length}. {guia.notas.length?`NI: ${[...new Set(guia.notas)].join(', ')}`:'Sin NI explícita acreditada.'}</p>
       <div className="min-w-0 overflow-hidden rounded-lg border">
         <DocumentoActualPreview documentoId={guia.id}/>
       </div>
       {estado==='Ya vinculada' && (
         <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
           Esta Guía ya pertenece al grupo de Factura abierto.
           Puede consultar el documento sin volver a vincularlo.
         </p>
       )}
       {estado==='Incompatible con la OC/OS destino' && (
         <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
           Disponible para consulta. No se permite vincular Guías
           de una OC/OS diferente.
         </p>
       )}
       {estado==='Disponible'&&!workspace.isError&&!candidatos.isError&&<label className="flex items-start gap-2 rounded-lg border p-3 text-sm"><input className="mt-1" type="checkbox" checked={confirmado} onChange={e=>setConfirmado(e.target.checked)}/>
         Confirmo que esta Guía corresponde a la Factura del grupo abierto.</label>}
     </div>}
     {pendientes.data?.map(p=><div key={p.operacionId} className="rounded border p-2 text-sm">
       {p.filename} · Pendiente de confirmación
       <Button size="sm" variant="outline" onClick={()=>onRecover(p.operacionId,p.grupoFacturaId)}>Recuperar registro existente</Button>
     </div>)}
    </div>
   </div>
   {error&&<p role="alert" className="shrink-0 text-sm text-destructive">{error}</p>}
   <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t pt-3">
     <p className="text-xs text-muted-foreground">
       {estado ?? 'Seleccione una Guía para consultar su estado.'}
     </p>
     <div className="flex gap-2">
     <Button variant="outline" disabled={ocupado} onClick={onClose}>Cerrar</Button>
     <Button disabled={estado!=='Disponible'||!confirmado||ocupado||workspace.isFetching||candidatos.isFetching||workspace.isError||candidatos.isError}
       onClick={()=>void vincular()}>Confirmar vinculación</Button></div></div>
  </div>
 </Modal>;
}
