/** One explicit invoice identity; never falls back to the first/last invoice. */
export function seleccionarFacturaContable<T>(documentos:T[],id:unknown,
  identidad:(documento:T)=>unknown,tipo:(documento:T)=>string,estado:(documento:T)=>unknown):T|undefined {
  if(!['string','number'].includes(typeof id)||!Number.isSafeInteger(Number(id))||Number(id)<=0)return undefined;
  const matching=documentos.filter(d=>String(identidad(d))===String(id)&&tipo(d).toUpperCase()==='FACTURA'&&String(estado(d)).toLowerCase()==='confirmado');
  return matching.length===1?matching[0]:undefined;
}
