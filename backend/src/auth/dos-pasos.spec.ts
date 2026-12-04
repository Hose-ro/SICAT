import { HttpException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma.service';
import { AuthService } from './auth.service';
import {
  cifrarSecreto,
  codigoTotp,
  hashRecuperacion,
  pasoActual,
} from './totp';

const JWT_SECRET = 'secreto-de-prueba';
const SECRETO = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

describe('AuthService: verificación en dos pasos', () => {
  let usuario: Record<string, unknown>;
  const updateMany = jest.fn();
  const update = jest.fn();
  const audit = jest.fn();
  const crearSesion = jest.fn().mockResolvedValue({ id: 'sesion-1' });
  const prisma = {
    usuario: {
      findMany: jest.fn(() => Promise.resolve([usuario])),
      findUnique: jest.fn(() => Promise.resolve(usuario)),
      update,
      updateMany,
    },
    authAudit: { create: audit },
    sesion: {
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn(),
      create: crearSesion,
    },
    $transaction: (op: unknown) =>
      typeof op === 'function'
        ? (op as (tx: unknown) => unknown)(prisma)
        : Promise.all(op as unknown[]),
  } as unknown as PrismaService;
  const jwt = new JwtService({ secret: JWT_SECRET });
  const service = new AuthService(
    prisma,
    jwt,
    {} as never,
    { isEmailEnabled: () => false } as never,
    { getOrThrow: () => JWT_SECRET } as never,
  );

  const entrar = () =>
    service.login({ identifier: 'jefa', password: 'Clave-segura-1' });

  beforeEach(async () => {
    jest.clearAllMocks();
    updateMany.mockResolvedValue({ count: 1 });
    usuario = {
      id: 4,
      nombre: 'Jefa',
      username: 'jefa',
      email: null,
      numeroControl: null,
      avatar: null,
      rol: 'JEFE_CARRERA',
      activo: true,
      registroAprobado: true,
      activadoAt: new Date(),
      tokenVersion: 2,
      password: await bcrypt.hash('Clave-segura-1', 4),
      lockedUntil: null,
      totpSecreto: null,
      totpActivadoAt: null,
      totpUltimoPaso: null,
      totpRecuperacion: [],
    };
  });

  it('la contraseña sola no abre sesión: pide configurar y luego confirmar', async () => {
    const login = await entrar();
    expect(login).toEqual({
      dosPasos: 'configurar',
      desafio: expect.any(String) as string,
    });
    expect(crearSesion).not.toHaveBeenCalled();
    // El desafío no sirve como sesión: otra audiencia y sin sesión (sid).
    const desafio = (login as { desafio: string }).desafio;
    expect(() => {
      jwt.verify(desafio, { audience: 'sicat-web' });
    }).toThrow();
    expect(jwt.decode<Record<string, unknown>>(desafio)).not.toHaveProperty(
      'sid',
    );

    const { secreto, uri } = await service.configurarDosPasos(
      (login as { desafio: string }).desafio,
    );
    expect(uri).toContain(`secret=${secreto}`);
    const guardado = (
      (update.mock.calls as unknown[][])[0][0] as {
        data: { totpSecreto: string };
      }
    ).data.totpSecreto;
    expect(guardado).not.toContain(secreto);

    usuario.totpSecreto = guardado;
    const resultado = await service.verificarDosPasos(
      (login as { desafio: string }).desafio,
      codigoTotp(secreto, pasoActual()),
    );
    expect(resultado.accessToken).toEqual(expect.any(String));
    expect(resultado.codigosRecuperacion).toHaveLength(10);
    const datos = (
      (updateMany.mock.calls as unknown[][])[0][0] as {
        data: Record<string, unknown>;
      }
    ).data;
    expect(datos.totpActivadoAt).toBeInstanceOf(Date);
    expect(datos.totpRecuperacion).toEqual(
      resultado.codigosRecuperacion!.map(hashRecuperacion),
    );
  });

  it('un código incorrecto cuenta como intento fallido y no abre sesión', async () => {
    usuario.totpSecreto = cifrarSecreto(SECRETO, JWT_SECRET);
    usuario.totpActivadoAt = new Date();
    update.mockResolvedValue({ failedLoginAttempts: 1 });
    const { desafio } = (await entrar()) as { desafio: string };
    const malo = codigoTotp(SECRETO, pasoActual() + 5);
    await expect(
      service.verificarDosPasos(desafio, malo),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          failedLoginAttempts: { increment: 1 },
        }) as unknown,
      }),
    );
    expect(crearSesion).not.toHaveBeenCalled();
  });

  it('un código de recuperación entra una sola vez', async () => {
    usuario.totpSecreto = cifrarSecreto(SECRETO, JWT_SECRET);
    usuario.totpActivadoAt = new Date();
    usuario.totpRecuperacion = [hashRecuperacion('ABCD-EFGH'), 'otro'];
    const { desafio } = (await entrar()) as { desafio: string };
    const resultado = await service.verificarDosPasos(desafio, 'abcd efgh');
    expect(resultado.recuperacionRestantes).toBe(1);
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          totpRecuperacion: ['otro'],
        }) as unknown,
      }),
    );
  });

  it('el desafío caduca si cambia la versión del token o la cuenta se bloquea', async () => {
    const { desafio } = (await entrar()) as { desafio: string };
    usuario.tokenVersion = 3;
    await expect(service.configurarDosPasos(desafio)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    usuario.tokenVersion = 2;
    usuario.lockedUntil = new Date(Date.now() + 60_000);
    await expect(service.configurarDosPasos(desafio)).rejects.toBeInstanceOf(
      HttpException,
    );
  });

  it('docentes y alumnos entran sin segundo paso', async () => {
    usuario.rol = 'DOCENTE';
    await expect(entrar()).resolves.toHaveProperty('accessToken');
  });
});
