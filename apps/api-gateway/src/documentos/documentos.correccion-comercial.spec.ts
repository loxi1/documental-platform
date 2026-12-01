jest.mock('@documental/shared', () => ({ NatsSubjects: { AuthValidateToken: 'auth.validate-token' }, REQUEST_ID_HEADER: 'x-request-id' }), { virtual: true });
import { of } from 'rxjs';
import axios from 'axios';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import * as ts from 'typescript';
import { DocumentosGatewayController } from './documentos.controller';

const code = 'CORRECCION_COMERCIAL_FACTURAS_INCOMPATIBLES';
const message = 'El proveedor solicitado no coincide con las facturas vinculadas.';
describe('Corrección comercial: cadena de HTTP409', () => {
  afterEach(() => jest.restoreAllMocks());
  it('Gateway conserva código, estado y mensaje del writer', async () => {
    const c: any = new DocumentosGatewayController({ get: () => 'http://lab/api/v1' } as any,
      { send: () => of({ valid: true, payload: { sub: 1 } }) } as any);
    jest.spyOn(c, 'assertAnyActionPermitida').mockImplementation(() => undefined);
    jest.spyOn(c, 'assertDocumentoPermitido').mockResolvedValue(undefined);
    jest.spyOn(axios, 'request').mockRejectedValue({ isAxiosError: true, response: { status: 409,
      data: { success: false, error: { code, message } } } });
    await expect(c.actualizarDocumentoManual('Bearer synthetic','request','10',{})).rejects.toMatchObject({
      status: 409, response: { code, message } });
  });
  it.each([{ error: { message } }, { message }])('Web expone mensaje funcional sin perder código/HTTP', async body => {
    // Execute the actual endpoint function; no browser, request or parallel error handler.
    const source = ts.createSourceFile('documentos.ts',readFileSync(resolve(__dirname,
      '../../../web-admin/src/services/documentos.ts'),'utf8'),ts.ScriptTarget.Latest,true);
    const declaration = source.statements.filter(ts.isFunctionDeclaration).find(n => n.name?.text === 'actualizarDocumentoManual')!;
    const compiled = ts.transpileModule(declaration.getText(source).replace(/^export /,''),{
      compilerOptions: { target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const error = { isAxiosError: true, message: 'Request failed with status code 409',
      response: { status: 409, data: { ...body, code } } };
    const patch = jest.fn().mockRejectedValue(error);
    const invoke = new Function('api','isAxiosError','unwrap',`${compiled}; return actualizarDocumentoManual;`)
      ({ patch },axios.isAxiosError,(x: unknown) => x);
    await expect(invoke(10,{})).rejects.toBe(error);
    expect(error.message).toBe(message);
    expect(error.response.status).toBe(409);
    expect(error.response.data.code).toBe(code);
    expect(patch).toHaveBeenCalledWith('/documentos/10/editar',{});
  });
});
