import { HttpException } from '@nestjs/common';
import { throwSecureUploadError } from './carga-segura.mapper';

describe('Carga segura - conflictos NM', () => {
  function verificar(status: number, code: string, expected: number) {
    try {
      throwSecureUploadError({
        isAxiosError: true,
        response: {
          status,
          data: {
            error: {
              code,
              message: 'INTERNAL_SQL_DETAIL',
              details: { private: true },
            },
          },
        },
      });
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      const exception = error as HttpException;
      expect(exception.getStatus()).toBe(expected);
      expect(JSON.stringify(exception.getResponse()))
        .not.toContain('INTERNAL_SQL_DETAIL');
      expect(JSON.stringify(exception.getResponse()))
        .not.toContain('private');

      if (expected === 409) {
        expect(exception.getResponse()).toMatchObject({
          code: 'NM_CONFLICTO_RECUPERABLE',
          details: null,
        });
      }
      return;
    }
    throw new Error('Se esperaba una excepción HTTP');
  }

  it('preserva conflicto NM como HTTP409 sanitizado', () => {
    verificar(409, 'NM_GUIA_YA_TIENE_NI_ACTIVA', 409);
  });

  it('preserva conflicto recuperable', () => {
    verificar(409, 'NM_CONFLICTO_RECUPERABLE', 409);
  });

  it('no convierte errores internos desconocidos en conflictos NM', () => {
    verificar(500, 'NM_ERROR_INTERNO_DESCONOCIDO', 500);
  });

  it('no convierte HTTP500 en409 aunque el código NM sea reconocido', () => {
    verificar(500, 'NM_CONFLICTO_RECUPERABLE', 500);
  });

  it('no publica códigos desconocidos', () => {
    verificar(409, 'SQL_INTERNAL_UNKNOWN', 500);
  });
});
