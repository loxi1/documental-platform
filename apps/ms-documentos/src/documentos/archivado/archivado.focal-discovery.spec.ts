import {ArchivadoRepository} from './archivado.repository';

describe('Durable exact P5 discovery',()=>{

 const p5a='af655bf0-dec2-43f2-b10d-dae1dbd907ed';
 const p5b='5c3def98-d8d9-4503-82ed-3a2bd69e88d8';

 const args=[
  924,885,1,'BBTEC',1,883
 ] as const;

 function fixture(){
  const query=jest.fn().mockResolvedValue([]);
  const repo=new ArchivadoRepository({query});
  return{query,repo};
 }

 function row(id:string,identidad=true){
  return{id,identidad_acreditada:identidad};
 }

 it('discovers persisted obligations with exact identity parameters',
 async()=>{
  const h=fixture();

  h.query.mockResolvedValue([row(p5a),row(p5b)]);

  expect(await h.repo.descubrirDistribucionesFocales(
   ...args
  )).toEqual([p5a,p5b]);

  expect(h.query).toHaveBeenCalledTimes(1);

  const [q,values]=h.query.mock.calls[0];

  expect(values).toEqual([...args]);

  expect(q).toContain('d.documento_id=$1::integer');
  expect(q).toContain('d.archivo_id=$2::integer');
  expect(q).toContain('d.version=$3::integer');
  expect(q).toContain('d.empresa_codigo=$4::text');
  expect(q).toContain('d.cliente_destino_id=$5::integer');
  expect(q).toContain('d.expediente_id=$6::bigint');
  expect(q).toContain('IS TRUE AS identidad_acreditada');

  expect(q).not.toMatch(
   /\bnm_contrato\b|\bdeseada\b|\btrabajo_estado\b|\bnas_estado\b/i
  );

  expect(q).not.toMatch(
   /\bstorage_provider\b|\bstorage_key\b|\br2_estado\b|\bmetadata\b/i
  );

  expect(q).not.toMatch(
   /\bINSERT\b|\bUPDATE\b|\bDELETE\b|\bnm_crear_distribucion\b/i
  );
 });

 it('returns empty discovery without creating obligations',
 async()=>{
  const h=fixture();

  expect(await h.repo.descubrirDistribucionesFocales(
   ...args
  )).toEqual([]);

  expect(h.query).toHaveBeenCalledTimes(1);
 });

 it('normalizes and deduplicates durable UUIDs',
 async()=>{
  const h=fixture();

  h.query.mockResolvedValue([
   row(p5a.toUpperCase()),row(p5a),row(p5b)
  ]);

  expect(await h.repo.descubrirDistribucionesFocales(
   ...args
  )).toEqual([p5a,p5b]);
 });

 it('rejects the complete discovery on incompatible identity',
 async()=>{
  const h=fixture();

  h.query.mockResolvedValue([
   row(p5a),row(p5b,false)
  ]);

  await expect(
   h.repo.descubrirDistribucionesFocales(...args)
  ).rejects.toThrow(
   'NM_DESCUBRIMIENTO_FOCAL_IDENTIDAD_INCOMPATIBLE'
  );
 });

 it('rejects an unaccredited null identity',async()=>{
  const h=fixture();

  h.query.mockResolvedValue([
   {id:p5a,identidad_acreditada:null}
  ]);

  await expect(
   h.repo.descubrirDistribucionesFocales(...args)
  ).rejects.toThrow(
   'NM_DESCUBRIMIENTO_FOCAL_IDENTIDAD_INCOMPATIBLE'
  );
 });

 it('rejects a malformed persisted UUID',async()=>{
  const h=fixture();

  h.query.mockResolvedValue([row('invalid-uuid')]);

  await expect(
   h.repo.descubrirDistribucionesFocales(...args)
  ).rejects.toThrow(
   'NM_DESCUBRIMIENTO_FOCAL_IDENTIDAD_INCOMPATIBLE'
  );
 });

 it.each([
  [0,885,1,'BBTEC',1,883],
  [924,-1,1,'BBTEC',1,883],
  [924,885,0,'BBTEC',1,883],
  [924,885,1,'',1,883],
  [924,885,1,'BBTEC',0,883],
  [924,885,1,'BBTEC',1,Number.MAX_SAFE_INTEGER+1]
 ] as Array<[number,number,number,string,number,number]>)
 ('rejects invalid identity before SQL: %j',
 async(...invalid)=>{
  const h=fixture();

  await expect(
   h.repo.descubrirDistribucionesFocales(...invalid)
  ).rejects.toThrow(
   'NM_DESCUBRIMIENTO_FOCAL_CONTEXTO_INVALIDO'
  );

  expect(h.query).not.toHaveBeenCalled();
 });

});
