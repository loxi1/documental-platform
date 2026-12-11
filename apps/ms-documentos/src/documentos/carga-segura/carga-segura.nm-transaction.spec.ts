jest.mock('@documental/database',()=>({sql:{reserve:jest.fn()}}));
import { sql } from '@documental/database';
import { TmpRepository } from '../tmp/tmp.repository';
describe('NM strict transaction and bounded connection custody',()=>{
 it.each(['BEGIN','COMMIT'])('does not return successful work with missing %s command',async bad=>{
  const repo=new TmpRepository();const c:any={unsafe:jest.fn(async(q:string)=>Object.assign([],{command:q===bad?'':q}))};
  await expect(repo.transaction(c,async()=>42,true)).rejects.toThrow(`P3_${bad}_NO_ACREDITADO`);
  expect(c.unsafe).toHaveBeenCalledWith('ROLLBACK');
 });
 it('retains uncertain connection and refuses new P3 work rather than returning it to the pool',async()=>{
  const repo=new TmpRepository(),release=jest.fn();
  const c:any=jest.fn(async(strings:TemplateStringsArray)=>[{[strings.join('').includes('unlock')?'released':'acquired']:true}]);
  c.release=release;c.unsafe=jest.fn(async(q:string)=>{if(q==='ROLLBACK')throw new Error('ROLLBACK_LOST');return Object.assign([],{command:q})});
  (sql.reserve as jest.Mock).mockResolvedValueOnce(c);
  await expect(repo.lockedBounded('synthetic',cx=>repo.transaction(cx,async()=>{throw new Error('QUERY_LOST')},true))).rejects.toThrow('P3_TRANSACCION_INCIERTA');
  expect(release).not.toHaveBeenCalled();await expect(repo.lockedBounded('next',async()=>42)).rejects.toThrow('P3_SESION_INCIERTA_REQUIERE_REVISION');
  expect(sql.reserve).toHaveBeenCalledTimes(1);
 });
});
