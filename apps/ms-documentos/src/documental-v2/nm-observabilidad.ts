/** Only bounded identifiers cross this logging boundary. Never persist driver SQL/args/where. */
export function observarConflictoNm(error:any,logger:{warn:(value:any)=>void},source:'documental-v2'|'recuperacion-almacen',requestId?:string){
  const response=typeof error?.getResponse==='function'?error.getResponse():null;
  const message=String(response?.code??error?.message??'');
  const code=String(error?.code??'');
  const nmCode=message.match(/^NM_[A-Z0-9_]+$/)?.[0];
  const sqlstate=/^[0-9A-Z]{5}$/.test(code)?code:undefined;
  const recovery=['23514','23505','55P03','40001','40P01'].includes(code)||!!nmCode||message==='P3_MUTEX_BUSY';
  logger.warn({event:'NM_OPERATION_REJECTED',source,
    requestId:/^[A-Za-z0-9_-]{1,128}$/.test(requestId??'')?requestId:undefined,
    sqlstate,nmCode,recovery:recovery?'REOPEN_REQUIRED':'INTERNAL_FAILURE'});
  return {nmCode,sqlstate,recovery};
}
