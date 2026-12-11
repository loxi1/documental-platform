import { ConflictException } from '@nestjs/common';
import type { SqlExecutor } from '../sql-executor';

export function requiereAdmisionEconomica(tipo?: string | null, relacion?: string | null): boolean {
  return ['TRANSFERENCIA','PAGO_TRANSFERENCIA','DETRACCION','PAGO_DETRACCION'].includes(String(tipo ?? '').toUpperCase()) ||
    ['adjunto_transferencia','adjunto_detraccion','adjunto_pago','sustento_pago'].includes(String(relacion ?? '').toLowerCase());
}

/** D9: read access is independent. Call before storage and again in the association transaction.
 * The group lock serializes admission with changes of the obligation; it is never held across I/O.
 */
export async function exigirAdmisionEconomica(tx: SqlExecutor, input: {
  grupoFacturaId?: number | null; tipoDocumental?: string | null; tipoRelacion?: string | null;
}): Promise<void> {
  if (!requiereAdmisionEconomica(input.tipoDocumental,input.tipoRelacion)) return;
  if (!Number.isSafeInteger(input.grupoFacturaId) || Number(input.grupoFacturaId)<=0)
    throw new ConflictException({code:'OBLIGACION_ECONOMICA_NO_ACREDITADA',message:'El sustento requiere una obligación económica acreditada.'});
  const rows=await tx`
    SELECT g.id FROM documentos.grupos_factura g
    JOIN documentos.documentos_operativos_principales p ON p.id=g.documento_operativo_principal_id
    JOIN documentos.obligaciones_snapshot s ON s.grupo_factura_id=g.id
    JOIN documentos.documentos d ON d.id=CASE WHEN g.origen_obligacion='ORDEN_PAGO' THEN p.documento_id ELSE g.factura_documento_id END
    WHERE g.id=${Number(input.grupoFacturaId)}::bigint AND g.estado<>'anulado'
      AND p.estado='activo' AND p.es_principal_activo
      AND d.estado='confirmado'
      AND ((g.origen_obligacion='FACTURA' AND p.tipo_principal IN ('OC','OS')
        AND d.tipo_documental='FACTURA'
        AND (g.nm_fase IS NULL OR g.nm_fase='CON_FACTURA'))
        OR (g.origen_obligacion='ORDEN_PAGO' AND p.tipo_principal='ORDEN_PAGO'
          AND g.factura_documento_id IS NULL AND d.tipo_documental='ORDEN_PAGO'))
    FOR UPDATE OF g FOR SHARE OF p,s,d
  `;
  if(rows.length!==1)throw new ConflictException({code:'OBLIGACION_ECONOMICA_NO_ACREDITADA',message:'No se admiten nuevos pagos sin obligación acreditada; la consulta documental permanece disponible.'});
}

/** Versions/corrections of existing financial documents resolve the group from durable membership. */
export async function exigirAdmisionDocumentoFinanciero(tx:SqlExecutor,documentoId:number,tipo:string):Promise<void>{
  if(!requiereAdmisionEconomica(tipo))return;
  const grupos=await tx`SELECT grupo_factura_id FROM documentos.grupo_factura_documentos
    WHERE documento_id=${documentoId}::integer AND estado='activo'
      AND tipo_relacion IN ('adjunto_transferencia','adjunto_detraccion')`;
  if(grupos.length!==1)throw new ConflictException({code:'OBLIGACION_ECONOMICA_NO_ACREDITADA',message:'La escritura financiera requiere una asociación económica exacta.'});
  await exigirAdmisionEconomica(tx,{grupoFacturaId:Number(grupos[0].grupo_factura_id),tipoDocumental:tipo});
}
