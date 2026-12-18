import { sdkHeadDiagnostics } from './sdk-head-diagnostics';
describe('SDK HEAD diagnostic allowlist',()=>{
 it('records success and distinguishes missing from zero metadata',()=>{
  expect(sdkHeadDiagnostics({$metadata:{httpStatusCode:200,attempts:1,totalRetryDelay:0}},false)).toEqual({sdkResult:'PRESENT',httpStatusCode:200,sdkAttempts:1,sdkTotalRetryDelayMs:0});
  expect(sdkHeadDiagnostics({},false)).toEqual({sdkResult:'PRESENT'});
 });
 it.each([
  [{name:'NotFound',$metadata:{httpStatusCode:404}},'ABSENT_HTTP404'],
  [{name:'NoSuchKey'},'ABSENT_CLASSIFIED_WITHOUT_ACCREDITED_HTTP404'],
  [{Code:'NotFound'},'ABSENT_CLASSIFIED_WITHOUT_ACCREDITED_HTTP404'],
  [{code:'NotFound'},'ERROR'],
  [{name:'TimeoutError',$metadata:{attempts:3,totalRetryDelay:43}},'ERROR'],
 ])('uses diagnostic categories without broadening absence classification', (value,expected)=>expect(sdkHeadDiagnostics(value,true).sdkResult).toBe(expected));
 it('does not expose arbitrary messages, keys, headers, URLs or invalid numbers',()=>{
  const result=sdkHeadDiagnostics({name:'https://secret',code:'bad code',message:'secret',Key:'secret',headers:{authorization:'secret'},$metadata:{attempts:0,totalRetryDelay:-1,httpStatusCode:NaN}},true);
  expect(result).toEqual({sdkResult:'ERROR'});expect(JSON.stringify(result)).not.toContain('secret');
 });
 it('survives a throwing diagnostic getter',()=>{
  expect(()=>sdkHeadDiagnostics(Object.defineProperty({},'$metadata',{get(){throw Error('private');}}),true)).not.toThrow();
 });
});
