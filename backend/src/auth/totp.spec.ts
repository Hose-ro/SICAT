import {
  base32,
  cifrarSecreto,
  codigoTotp,
  codigosRecuperacion,
  descifrarSecreto,
  hashRecuperacion,
  pasoActual,
  verificarTotp,
} from './totp';

// Vectores de la RFC 6238 (SHA1, secreto ASCII "12345678901234567890", 8 dígitos).
const SECRETO_RFC = base32(Buffer.from('12345678901234567890'));

describe('TOTP', () => {
  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
  ])('a los %i s da %s', (segundos, esperado) => {
    expect(codigoTotp(SECRETO_RFC, Math.floor(segundos / 30), 8)).toBe(
      esperado,
    );
  });

  it('acepta ±1 paso y no deja reusar un código', () => {
    const ahora = 1_700_000_000_000;
    const paso = pasoActual(ahora);
    const codigo = codigoTotp(SECRETO_RFC, paso - 1);
    expect(verificarTotp(SECRETO_RFC, codigo, null, ahora)).toBe(paso - 1);
    expect(verificarTotp(SECRETO_RFC, codigo, paso - 1, ahora)).toBeNull();
    expect(
      verificarTotp(
        SECRETO_RFC,
        codigoTotp(SECRETO_RFC, paso - 2),
        null,
        ahora,
      ),
    ).toBeNull();
    expect(verificarTotp(SECRETO_RFC, '12a456', null, ahora)).toBeNull();
  });

  it('el secreto cifrado sólo se lee con la misma clave', () => {
    const guardado = cifrarSecreto('JBSWY3DPEHPK3PXP', 'clave-uno');
    expect(guardado).not.toContain('JBSWY3DPEHPK3PXP');
    expect(descifrarSecreto(guardado, 'clave-uno')).toBe('JBSWY3DPEHPK3PXP');
    expect(() => descifrarSecreto(guardado, 'clave-dos')).toThrow();
  });

  it('códigos de recuperación distintos, legibles y comparables sin guion', () => {
    const codigos = codigosRecuperacion();
    expect(new Set(codigos).size).toBe(10);
    expect(codigos[0]).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(hashRecuperacion(codigos[0].toLowerCase().replace('-', ' '))).toBe(
      hashRecuperacion(codigos[0]),
    );
  });
});
