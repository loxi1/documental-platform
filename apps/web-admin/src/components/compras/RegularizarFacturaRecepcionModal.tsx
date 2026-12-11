"use client";
import { documentoRecepcionVista } from "@/lib/recepcion-documento";

import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { DocumentoActualPreview } from '@/components/common/DocumentoActualPreview';
import { listarFacturasRegularizablesNm, vincularFacturaRegularizacionNm, type FacturaRecepcionCandidata, getWorkspaceDocumentalV2 } from '@/services/documental-v2-workspace';
import { entityVista, getAdjuntosGrupo, getDocumentoId, getGrupoDocumentoPrincipalDocumentoId,
  getGrupoFacturaPersistidoId, getGrupoNmFase, getGruposFactura } from '@/components/documental-v2/workspace-v2-utils';
import { resolverGuiaNiDelGrupo } from '@/lib/almacen-guia-ni';
import type { RecepcionFacturaCompras } from '@/services/carga-segura';

export function RegularizarFacturaRecepcionModal({ expedienteId, documentoBaseId, onClose, onSelected, onExistingLinked }: {
  expedienteId: number; documentoBaseId: number; onClose: () => void;
  onSelected: (recepcion: RecepcionFacturaCompras) => void; onExistingLinked?:()=>Promise<unknown>;
}) {
  const [fundador, setFundador] = useState<number | null>(null);
  const [seleccion, setSeleccion] = useState<Array<{grupoFacturaId:number;documentoId:number}>>([]);
  const [verExistentes,setVerExistentes]=useState(false),[textoFactura,setTextoFactura]=useState('');
  const [facturaExistente,setFacturaExistente]=useState<FacturaRecepcionCandidata|null>(null),[ocupado,setOcupado]=useState(false),[error,setError]=useState<string|null>(null);
  const intentoExistente=useRef<Parameters<typeof vincularFacturaRegularizacionNm>[0]|null>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const workspace = useQuery({queryKey:['compras-c06-recepciones',expedienteId,documentoBaseId],
    queryFn:()=>getWorkspaceDocumentalV2(expedienteId), staleTime:0});
  const grupos = getGruposFactura(workspace.data ?? {}).filter(g => getGrupoNmFase(g)==='SIN_FACTURA' &&
    Number(getGrupoDocumentoPrincipalDocumentoId(g))===documentoBaseId);
  const identidad = (g: typeof grupos[number]) => Number(getGrupoFacturaPersistidoId(g));
  const grupoFundador=grupos.find(g=>identidad(g)===fundador);
  const principalId=Number((grupoFundador as any)?.persistido?.documentoOperativoPrincipalId);
  const existentes=useQuery({queryKey:['compras-c06-facturas-elegibles',principalId,fundador,textoFactura],
    enabled:verExistentes&&!!fundador&&Number.isSafeInteger(principalId)&&principalId>0,
    queryFn:()=>listarFacturasRegularizablesNm(principalId,fundador!,textoFactura)});
  async function vincularExistente() {
    if(!fundador||!facturaExistente||!seleccionEfectiva.length||ocupado)return;
    intentoExistente.current??={documentoOperativoPrincipalId:principalId,facturaDocumentoId:Number(facturaExistente.documentoId),
      recepcion:{grupoFundadorId:fundador,reclamacionId:crypto.randomUUID(),guias:seleccionEfectiva}};
    setOcupado(true);setError(null);
    try{await vincularFacturaRegularizacionNm(intentoExistente.current);await onExistingLinked?.();onClose();}
    catch(e){setError(e instanceof Error?e.message:'No se pudo recuperar el resultado. Reintente la misma selección.');}
    finally{setOcupado(false);}
  }
  const guias = (g: typeof grupos[number]) => getAdjuntosGrupo(g).map(documentoRecepcionVista).filter((d): d is Record<string,any> => d!==null)
    .filter(d=>['GUIA','GUIA_REMISION'].includes(String(d.tipoDocumental??d.tipo_documental)) && d.estado==='confirmado');

  const seleccionEfectiva = [
    ...(grupoFundador ? guias(grupoFundador).map(d => ({grupoFacturaId:fundador!,documentoId:Number(d.documentoId)})) : []),
    ...seleccion.filter(g => g.grupoFacturaId !== fundador),
  ];

  return <Modal isOpen onClose={()=>{if(!ocupado)onClose();}} className="max-w-5xl p-5">
    <div className="max-h-[85vh] overflow-auto space-y-4">
      <h2 className="text-lg font-semibold">Regularizar Factura de recepciones pendientes</h2>
      <p className="text-sm text-muted-foreground">El fundador conserva todas sus Guías. Seleccione individualmente las Guías donantes que corresponden a esta Factura; las demás conservarán sus recepciones y cada NI acompaña a su Guía.</p>
      {workspace.isLoading && <p>Consultando recepciones...</p>}
      {workspace.isError && <p role="alert">No se pudieron consultar las recepciones.</p>}
      {!workspace.isLoading && !workspace.isError && !grupos.length && <p>No hay recepciones pendientes para esta OC/OS.</p>}
      {grupos.map((g,index)=>{
        const grupoId=identidad(g); if(!Number.isSafeInteger(grupoId)||grupoId<=0)return null;
        const documentos=guias(g);
        return <section key={grupoId} className="rounded-lg border p-3 space-y-2">
          <label className="flex items-center gap-2 font-medium"><input type="radio" name="recepcion-fundadora"
            disabled={ocupado||!!intentoExistente.current} checked={fundador===grupoId} onChange={()=>{setFundador(grupoId);setFacturaExistente(null);setPreview(null);}}/>Recepción {index+1} · Sin Factura</label>
          {documentos.map(d=>{
            const documentoId=Number(getDocumentoId(d)),ni=resolverGuiaNiDelGrupo(g,grupoId,documentoId);
            const propia=grupoId===fundador;
            const marcada=propia||seleccion.some(x=>x.documentoId===documentoId);
            return <div key={documentoId} className="flex flex-wrap items-center gap-3 pl-4 text-sm">
              <label className="flex gap-2"><input type="checkbox" disabled={propia||ocupado||!!intentoExistente.current} checked={marcada} onChange={()=>setSeleccion(old=>marcada?
                old.filter(x=>x.documentoId!==documentoId):[...old,{grupoFacturaId:grupoId,documentoId}])}/>
                Guía {d.serie} {d.numero} · {d.razonSocialEmisor??d.proveedorNombre??''}</label>
              {ni.estado==='EXPLICITA' && <span>NI {String(ni.documento?.numero??'')}</span>}
              {ni.estado==='INCONSISTENTE' && <span>Relación NI requiere consulta</span>}
              <Button size="sm" variant="ghost" onClick={()=>setPreview(documentoId)}>Ver</Button>
            </div>;
          })}
        </section>;
      })}
      {fundador && Number.isSafeInteger(principalId) && principalId>0 && <section className="space-y-2">
        <Button variant="outline" disabled={ocupado} onClick={()=>setVerExistentes(v=>!v)}>Consultar Factura existente elegible</Button>
        {verExistentes&&<><input aria-label="Buscar Factura existente" className="w-full rounded border p-2" value={textoFactura}
          disabled={ocupado||!!intentoExistente.current} onChange={e=>setTextoFactura(e.target.value)} placeholder="Serie, número, proveedor o RUC"/>
          {existentes.isError&&<p role="alert">No se pudo acreditar elegibilidad de Facturas.</p>}
          {existentes.data?.filter(f=>!f.yaTieneGrupoFacturaV2).map(f=><Button key={f.documentoId} variant="outline" disabled={ocupado||!!intentoExistente.current}
            onClick={()=>{setFacturaExistente(f);setPreview(Number(f.documentoId));}}>{f.numeroDocumento} · {f.proveedorNombre} · {f.proveedorRuc}</Button>)}
          {facturaExistente&&<Button disabled={ocupado||!seleccionEfectiva.length||existentes.isFetching||existentes.isError} onClick={()=>void vincularExistente()}>
            Confirmar vinculación de Factura seleccionada</Button>}
        </>}
      </section>}
      {error&&<p role="alert">{error}</p>}
      {preview && <DocumentoActualPreview documentoId={preview}/>}
      <div className="flex justify-end gap-2"><Button variant="outline" disabled={ocupado} onClick={onClose}>Cancelar</Button>
        <Button disabled={!fundador||!seleccionEfectiva.length||workspace.isFetching||workspace.isError||ocupado||!!intentoExistente.current}
          onClick={()=>{if(fundador && grupos.some(g=>identidad(g)===fundador))
            onSelected({grupoFundadorId:fundador,reclamacionId:crypto.randomUUID(),guias:seleccionEfectiva});}}>Adjuntar Factura para regularizar</Button>
      </div>
    </div>
  </Modal>;
}
