import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ActivarCuentaDto } from './activar-cuenta.dto';

describe('ActivarCuentaDto', () => {
  const base = {
    numeroControl: '225Q0104',
    codigo: 'K7P2-M9QX',
    password: 'mi-clave-nueva',
    avisoPrivacidadVersion: '2026-11-05',
  };

  it('acepta la activación cuando el alumno aceptó el aviso de privacidad', async () => {
    const errores = await validate(
      plainToInstance(ActivarCuentaDto, {
        ...base,
        aceptaAvisoPrivacidad: true,
      }),
    );
    expect(errores).toHaveLength(0);
  });

  it.each([undefined, false, 'true'])(
    'rechaza la activación si aceptaAvisoPrivacidad es %p',
    async (aceptaAvisoPrivacidad) => {
      const errores = await validate(
        plainToInstance(ActivarCuentaDto, { ...base, aceptaAvisoPrivacidad }),
      );
      expect(errores.map((error) => error.property)).toEqual([
        'aceptaAvisoPrivacidad',
      ]);
      expect(Object.values(errores[0].constraints ?? {})).toContain(
        'Debes aceptar el aviso de privacidad',
      );
    },
  );

  it('pide la versión del aviso que se aceptó', async () => {
    const errores = await validate(
      plainToInstance(ActivarCuentaDto, {
        ...base,
        avisoPrivacidadVersion: undefined,
        aceptaAvisoPrivacidad: true,
      }),
    );
    expect(errores.map((error) => error.property)).toEqual([
      'avisoPrivacidadVersion',
    ]);
  });
});
