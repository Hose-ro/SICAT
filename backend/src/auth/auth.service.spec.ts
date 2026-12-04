import { JwtService } from '@nestjs/jwt';
import { Rol, TipoEventoAuth, TipoTokenAuth } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma.service';
import { UsuariosService } from '../usuarios/usuarios.service';
import { AuthMailService } from './auth-mail.service';
import { AuthService } from './auth.service';
import { hashCodigoActivacion } from '../common/activacion.util';

describe('AuthService', () => {
  const usuarioFindMany = jest.fn();
  const usuarioFindUnique = jest.fn();
  const usuarioFindFirst = jest.fn();
  const usuarioUpdate = jest.fn();
  const authTokenFindUnique = jest.fn();
  const authTokenUpdateMany = jest.fn();
  const authTokenCreate = jest.fn();
  const authAuditCreate = jest.fn();
  const sesionFindMany = jest.fn();
  const sesionUpdateMany = jest.fn();
  const sesionCreate = jest.fn();
  const transaction = jest.fn();
  const prisma = {
    usuario: {
      findMany: usuarioFindMany,
      findUnique: usuarioFindUnique,
      findFirst: usuarioFindFirst,
      update: usuarioUpdate,
    },
    authToken: {
      findUnique: authTokenFindUnique,
      updateMany: authTokenUpdateMany,
      create: authTokenCreate,
    },
    authAudit: { create: authAuditCreate },
    sesion: {
      findMany: sesionFindMany,
      updateMany: sesionUpdateMany,
      create: sesionCreate,
    },
    $transaction: transaction,
  } as unknown as PrismaService;

  const sign = jest.fn();
  const jwt = { sign } as unknown as JwtService;
  const createUser = jest.fn();
  const usuarios = { create: createUser } as unknown as UsuariosService;
  const assertAvailableForPublicRegistration = jest.fn();
  const isEmailEnabled = jest.fn().mockReturnValue(true);
  const sendVerification = jest.fn();
  const mail = {
    assertAvailableForPublicRegistration,
    isEmailEnabled,
    sendVerification,
  } as unknown as AuthMailService;
  const service = new AuthService(prisma, jwt, usuarios, mail, {
    getOrThrow: () => 'secreto-de-prueba',
  } as never);

  beforeEach(() => {
    jest.clearAllMocks();
    isEmailEnabled.mockReturnValue(true);
    authTokenUpdateMany.mockResolvedValue({ count: 0 });
    authTokenCreate.mockResolvedValue({ id: 1 });
    authAuditCreate.mockResolvedValue({ id: 1 });
    // Por defecto, sin sesiones previas: crearSesion() (usada por login) no
    // expulsa a nadie y crea una sesión nueva con este id fijo.
    sesionFindMany.mockResolvedValue([]);
    sesionUpdateMany.mockResolvedValue({ count: 0 });
    sesionCreate.mockResolvedValue({ id: 'sid-nueva' });
    // Soporta tanto $transaction([...]) (createAuthToken) como
    // $transaction(async (tx) => ...) (crearSesion y el resto de flujos que
    // no definen su propio `tx` de prueba más abajo).
    transaction.mockImplementation(async (input: unknown) => {
      if (Array.isArray(input)) return Promise.all(input);
      if (typeof input === 'function') {
        return (input as (client: typeof prisma) => unknown)(prisma);
      }
      throw new Error('Transacción no reconocida en esta prueba');
    });
  });

  it('fuerza ALUMNO y estado pendiente en el registro público', async () => {
    createUser.mockResolvedValue({
      id: 20,
      nombre: 'Ana López',
      email: 'ana@example.com',
      numeroControl: '225Q0325',
    });
    sendVerification.mockResolvedValue({
      sent: false,
      developmentUrl: 'http://localhost:5173/verificar-correo?token=test',
    });

    const result = await service.register({
      nombre: 'Ana López',
      email: 'ana@example.com',
      numeroControl: '225Q0325',
      password: 'password-seguro',
      carreraId: 2,
      semestre: 4,
    });

    expect(createUser).toHaveBeenCalledWith(
      expect.objectContaining({ rol: Rol.ALUMNO }),
      { publicRegistration: true },
    );
    expect(sendVerification).toHaveBeenCalledWith(
      'ana@example.com',
      'Ana López',
      expect.any(String),
    );
    const tokenCreateCall = authTokenCreate.mock.calls[0] as unknown as [
      { data: { targetHash: string } },
    ];
    expect(tokenCreateCall[0].data.targetHash).toBe(
      createHash('sha256').update('ana@example.com').digest('hex'),
    );
    expect(result.developmentVerificationUrl).toContain('/verificar-correo');
  });

  it('registra por número de control sin correo cuando el correo está desactivado', async () => {
    isEmailEnabled.mockReturnValue(false);
    createUser.mockResolvedValue({
      id: 21,
      nombre: 'Luis Pérez',
      email: null,
      numeroControl: '225Q0326',
    });

    const result = await service.register({
      nombre: 'Luis Pérez',
      numeroControl: '225Q0326',
      password: 'password-seguro',
      carreraId: 2,
      semestre: 4,
    });

    expect(assertAvailableForPublicRegistration).not.toHaveBeenCalled();
    expect(authTokenCreate).not.toHaveBeenCalled();
    expect(sendVerification).not.toHaveBeenCalled();
    expect(result).toEqual(
      expect.objectContaining({
        message: 'Registro recibido. Espera la aprobación administrativa.',
        emailSent: false,
      }),
    );
  });

  it('verifica el correo sólo cuando el token pertenece a la identidad vigente', async () => {
    const targetHash = createHash('sha256')
      .update('ana@example.com')
      .digest('hex');
    authTokenFindUnique.mockResolvedValue({
      id: 5,
      usuarioId: 20,
      tipo: TipoTokenAuth.VERIFICACION_CORREO,
      targetHash,
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    });
    const tx = {
      authToken: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      usuario: {
        findUnique: jest.fn().mockResolvedValue({
          email: 'ANA@example.com',
          activo: true,
        }),
        update: jest.fn().mockResolvedValue({ id: 20 }),
      },
      sesion: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      authAudit: { create: jest.fn().mockResolvedValue({ id: 1 }) },
    };
    transaction.mockImplementation((callback: (client: typeof tx) => unknown) =>
      Promise.resolve(callback(tx)),
    );

    await expect(service.verifyEmail('token-válido')).resolves.toEqual({
      message:
        'Correo verificado. Tu cuenta queda pendiente de aprobación administrativa.',
    });
    expect(tx.usuario.update).toHaveBeenCalledWith({
      where: { id: 20 },
      data: {
        emailVerificadoAt: expect.any(Date) as Date,
        tokenVersion: { increment: 1 },
      },
    });
    expect(tx.sesion.updateMany).toHaveBeenCalledWith({
      where: { usuarioId: 20, revocadaEn: null },
      data: { revocadaEn: expect.any(Date) as Date },
    });
  });

  it('consume y rechaza un token enviado a un correo anterior', async () => {
    authTokenFindUnique.mockResolvedValue({
      id: 5,
      usuarioId: 20,
      tipo: TipoTokenAuth.VERIFICACION_CORREO,
      targetHash: createHash('sha256')
        .update('anterior@example.com')
        .digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    });
    const tx = {
      authToken: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      usuario: {
        findUnique: jest.fn().mockResolvedValue({
          email: 'nuevo@example.com',
          activo: true,
        }),
        update: jest.fn(),
      },
      authAudit: { create: jest.fn() },
    };
    transaction.mockImplementation((callback: (client: typeof tx) => unknown) =>
      Promise.resolve(callback(tx)),
    );

    await expect(service.verifyEmail('token-anterior')).rejects.toThrow(
      'El enlace es inválido o ya expiró',
    );
    expect(tx.authToken.updateMany).toHaveBeenCalled();
    expect(tx.usuario.update).not.toHaveBeenCalled();
    expect(tx.authAudit.create).not.toHaveBeenCalled();
  });

  it('firma un JWT mínimo y nunca devuelve el hash de contraseña', async () => {
    const password = 'password-seguro';
    const passwordHash = await bcrypt.hash(password, 4);
    usuarioFindMany.mockResolvedValue([
      {
        id: 20,
        nombre: 'Ana López',
        email: 'ana@example.com',
        numeroControl: '225Q0325',
        username: null,
        password: passwordHash,
        rol: Rol.ALUMNO,
        activo: true,
        registroAprobado: true,
        activadoAt: new Date(),
        emailVerificadoAt: new Date(),
        lockedUntil: null,
        tokenVersion: 7,
      },
    ]);
    usuarioUpdate.mockResolvedValue({});
    sign.mockReturnValue('signed-token');

    const result = await service.login({ identifier: '225Q0325', password });

    expect(sign).toHaveBeenCalledWith({ sub: 20, ver: 7, sid: 'sid-nueva' });
    expect(result.user).not.toHaveProperty('password');
    expect(result.user).not.toHaveProperty('sid');
    expect(result).toEqual(
      expect.objectContaining({ accessToken: 'signed-token' }),
    );
  });

  it('permite iniciar sesión por número de control sin verificar correo cuando el correo está desactivado', async () => {
    const password = 'password-seguro';
    isEmailEnabled.mockReturnValue(false);
    usuarioFindMany.mockResolvedValue([
      {
        id: 20,
        nombre: 'Ana López',
        email: 'ana@example.com',
        numeroControl: '225Q0325',
        username: null,
        password: await bcrypt.hash(password, 4),
        rol: Rol.ALUMNO,
        activo: true,
        registroAprobado: true,
        activadoAt: new Date(),
        emailVerificadoAt: null,
        lockedUntil: null,
        tokenVersion: 0,
      },
    ]);
    usuarioUpdate.mockResolvedValue({});
    sign.mockReturnValue('signed-token');

    await expect(
      service.login({ identifier: '225Q0325', password }),
    ).resolves.toEqual(
      expect.objectContaining({ accessToken: 'signed-token' }),
    );
    expect(usuarioFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            {
              numeroControl: {
                equals: '225Q0325',
                mode: 'insensitive',
              },
            },
            {
              username: { equals: '225Q0325', mode: 'insensitive' },
            },
          ],
        },
      }),
    );
  });

  it('bloquea la cuenta al alcanzar cinco intentos fallidos', async () => {
    const passwordHash = await bcrypt.hash('password-correcto', 4);
    usuarioFindMany.mockResolvedValue([
      {
        id: 20,
        password: passwordHash,
        activo: true,
        email: null,
        emailVerificadoAt: null,
        registroAprobado: true,
        activadoAt: new Date(),
        lockedUntil: null,
      },
    ]);
    usuarioUpdate
      .mockResolvedValueOnce({ failedLoginAttempts: 5 })
      .mockResolvedValueOnce({});

    await expect(
      service.login({ identifier: '225Q0325', password: 'incorrecta' }),
    ).rejects.toThrow('Credenciales inválidas');

    const lockCall = usuarioUpdate.mock.calls[1] as unknown as [
      { data: { lockedUntil: Date } },
    ];
    expect(lockCall[0].data.lockedUntil).toBeInstanceOf(Date);
  });

  it('cambiar contraseña incrementa la versión y revoca tokens de recuperación', async () => {
    const currentPassword = 'password-anterior';
    usuarioFindUnique.mockResolvedValue({
      id: 20,
      password: await bcrypt.hash(currentPassword, 4),
    });
    const tx = {
      usuario: {
        update: jest.fn().mockResolvedValue({
          id: 20,
          nombre: 'Ana López',
          email: 'ana@example.com',
          numeroControl: '225Q0325',
          username: null,
          rol: Rol.ALUMNO,
          tokenVersion: 8,
        }),
      },
      authToken: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      sesion: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      authAudit: { create: jest.fn().mockResolvedValue({ id: 1 }) },
    };
    transaction.mockImplementation((callback: (client: typeof tx) => unknown) =>
      Promise.resolve(callback(tx)),
    );
    sign.mockReturnValue('fresh-token');

    const result = await service.changePassword(
      20,
      'sid-actual',
      currentPassword,
      'password-nuevo',
    );

    const updateCall = tx.usuario.update.mock.calls[0] as unknown as [
      { data: { tokenVersion: { increment: number } } },
    ];
    expect(updateCall[0].data.tokenVersion).toEqual({ increment: 1 });

    expect(tx.sesion.updateMany).toHaveBeenCalledWith({
      where: { usuarioId: 20, id: { not: 'sid-actual' }, revocadaEn: null },
      data: { revocadaEn: expect.any(Date) as Date },
    });
    expect(sign).toHaveBeenCalledWith(
      expect.objectContaining({ sid: 'sid-actual' }),
    );

    const revokeCall = tx.authToken.updateMany.mock.calls[0] as unknown as [
      {
        where: {
          usuarioId: number;
          tipo: TipoTokenAuth;
          usedAt: null;
        };
        data: { usedAt: Date };
      },
    ];
    expect(revokeCall[0].where).toEqual({
      usuarioId: 20,
      tipo: TipoTokenAuth.RECUPERACION_PASSWORD,
      usedAt: null,
    });
    expect(revokeCall[0].data.usedAt).toBeInstanceOf(Date);

    const auditCall = tx.authAudit.create.mock.calls[0] as unknown as [
      { data: { tipo: TipoEventoAuth } },
    ];
    expect(auditCall[0].data.tipo).toBe(TipoEventoAuth.CAMBIO_PASSWORD);
    expect(result.accessToken).toBe('fresh-token');
  });

  it('cerrar sesión revoca sólo el dispositivo actual y registra el evento', async () => {
    const tx = {
      sesion: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      authAudit: { create: jest.fn().mockResolvedValue({ id: 1 }) },
    };
    transaction.mockImplementation((callback: (client: typeof tx) => unknown) =>
      Promise.resolve(callback(tx)),
    );

    await service.logout(20, 'sid-actual', {
      ip: '127.0.0.1',
      userAgent: 'jest',
    });

    expect(tx.sesion.updateMany).toHaveBeenCalledWith({
      where: { id: 'sid-actual', usuarioId: 20, revocadaEn: null },
      data: { revocadaEn: expect.any(Date) as Date },
    });
    expect(tx.authAudit.create).toHaveBeenCalledWith({
      data: {
        usuarioId: 20,
        tipo: TipoEventoAuth.LOGOUT,
        ip: '127.0.0.1',
        userAgent: 'jest',
      },
    });
  });

  describe('crearSesion (límite de dispositivos concurrentes)', () => {
    beforeEach(() => {
      usuarioFindMany.mockResolvedValue([
        {
          id: 20,
          nombre: 'Ana López',
          email: 'ana@example.com',
          numeroControl: '225Q0325',
          username: null,
          password: undefined,
          rol: Rol.ALUMNO,
          activo: true,
          registroAprobado: true,
          activadoAt: new Date(),
          emailVerificadoAt: new Date(),
          lockedUntil: null,
          tokenVersion: 0,
        },
      ]);
      usuarioUpdate.mockResolvedValue({});
      sign.mockReturnValue('signed-token');
    });

    async function login(password: string, hash: string) {
      usuarioFindMany.mockResolvedValueOnce([
        {
          id: 20,
          nombre: 'Ana López',
          email: 'ana@example.com',
          numeroControl: '225Q0325',
          username: null,
          password: hash,
          rol: Rol.ALUMNO,
          activo: true,
          registroAprobado: true,
          activadoAt: new Date(),
          emailVerificadoAt: new Date(),
          lockedUntil: null,
          tokenVersion: 0,
        },
      ]);
      return service.login({ identifier: '225Q0325', password });
    }

    it('no expulsa a nadie cuando hay menos de 2 sesiones activas', async () => {
      const hash = await bcrypt.hash('password-seguro', 4);
      sesionFindMany.mockResolvedValue([
        { id: 'sid-1', ip: null, userAgent: null },
      ]);
      sesionCreate.mockResolvedValue({ id: 'sid-nueva' });

      await login('password-seguro', hash);

      expect(sesionUpdateMany).not.toHaveBeenCalled();
      const createCall = sesionCreate.mock.calls[0] as unknown as [
        { data: { usuarioId: number } },
      ];
      expect(createCall[0].data.usuarioId).toBe(20);
    });

    it('expulsa únicamente la sesión más antigua al llegar a un 3er dispositivo', async () => {
      const hash = await bcrypt.hash('password-seguro', 4);
      sesionFindMany.mockResolvedValue([
        { id: 'sid-vieja', ip: '1.1.1.1', userAgent: 'viejo' },
        { id: 'sid-reciente', ip: '2.2.2.2', userAgent: 'reciente' },
      ]);
      sesionCreate.mockResolvedValue({ id: 'sid-nueva' });

      await login('password-seguro', hash);

      expect(sesionUpdateMany).toHaveBeenCalledWith({
        where: { id: { in: ['sid-vieja'] } },
        data: { revocadaEn: expect.any(Date) as Date },
      });

      const auditCall = authAuditCreate.mock.calls[0] as unknown as [
        {
          data: {
            usuarioId: number;
            tipo: TipoEventoAuth;
            metadata: { sesionExpulsadaId: string };
          };
        },
      ];
      expect(auditCall[0].data.usuarioId).toBe(20);
      expect(auditCall[0].data.tipo).toBe(TipoEventoAuth.SESION_EXPULSADA);
      expect(auditCall[0].data.metadata.sesionExpulsadaId).toBe('sid-vieja');
    });
  });

  describe('activación de cuentas cargadas por la escuela', () => {
    const alumnoSinActivar = {
      id: 31,
      nombre: 'Luis Prueba',
      email: null,
      numeroControl: '225Q0104',
      username: null,
      password: 'hash-aleatorio',
      rol: Rol.ALUMNO,
      activo: true,
      registroAprobado: true,
      activadoAt: null,
      emailVerificadoAt: null,
      lockedUntil: null,
      tokenVersion: 0,
    };

    it('el login pide activar la cuenta en vez de decir "credenciales inválidas"', async () => {
      usuarioFindMany.mockResolvedValue([alumnoSinActivar]);

      await expect(
        service.login({ identifier: '225Q0104', password: 'lo-que-sea' }),
      ).rejects.toThrow(/todavía no está activada/);
      expect(sign).not.toHaveBeenCalled();
    });

    it('con número de control y código válidos guarda la contraseña y marca la cuenta como activada', async () => {
      usuarioFindFirst.mockResolvedValue({
        id: 31,
        activo: true,
        numeroControl: '225Q0104',
      });
      authTokenFindUnique.mockResolvedValue({
        id: 9,
        usuarioId: 31,
        tipo: TipoTokenAuth.ACTIVACION_CUENTA,
        usedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      });
      authTokenUpdateMany.mockResolvedValue({ count: 1 });
      usuarioFindUnique.mockResolvedValue({ activadoAt: null });
      usuarioUpdate.mockResolvedValue({});

      await expect(
        service.activarCuenta({
          numeroControl: ' 225q0104 ',
          codigo: 'k7p2 m9qx',
          password: 'mi-clave-nueva',
          avisoPrivacidadVersion: '2026-11-05',
        }),
      ).resolves.toEqual({ activada: true, numeroControl: '225Q0104' });

      // El código se busca ligado a ese alumno y sin importar guion ni mayúsculas.
      expect(authTokenFindUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tokenHash: hashCodigoActivacion(31, 'K7P2-M9QX') },
        }),
      );
      const [[{ data }]] = usuarioUpdate.mock.calls as [
        [
          {
            data: { password: string; activadoAt: Date; tokenVersion: unknown };
          },
        ],
      ];
      expect(await bcrypt.compare('mi-clave-nueva', data.password)).toBe(true);
      expect(data.activadoAt).toBeInstanceOf(Date);
      expect(data.tokenVersion).toEqual({ increment: 1 });
      // La aceptación también queda en la cuenta, para no volver a pedirla.
      expect(data).toEqual(
        expect.objectContaining({
          avisoPrivacidadVersion: '2026-11-05',
          avisoPrivacidadAceptadoAt: expect.any(Date) as unknown,
        }),
      );
      expect(authAuditCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tipo: TipoEventoAuth.CUENTA_ACTIVADA,
            metadata: {
              avisoPrivacidad: {
                version: '2026-11-05',
                aceptadoEn: expect.any(String) as unknown,
              },
            },
          }) as unknown,
        }),
      );
    });

    it('quien activó antes del aviso lo acepta al entrar y queda en la cuenta y en la bitácora', async () => {
      usuarioFindUnique.mockResolvedValueOnce({
        avisoPrivacidadVersion: null,
        avisoPrivacidadAceptadoAt: null,
      });
      await expect(service.estadoAvisoPrivacidad(31)).resolves.toEqual({
        version: null,
        aceptadoEn: null,
      });

      usuarioUpdate.mockResolvedValue({
        numeroControl: '225Q0104',
        username: null,
      });
      const resultado = await service.aceptarAvisoPrivacidad(31, '2026-11-05', {
        ip: '10.0.0.1',
      });

      expect(resultado.version).toBe('2026-11-05');
      expect(usuarioUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 31 },
          data: {
            avisoPrivacidadVersion: '2026-11-05',
            avisoPrivacidadAceptadoAt: expect.any(Date) as unknown,
          },
        }),
      );
      expect(authAuditCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          usuarioId: 31,
          tipo: TipoEventoAuth.AVISO_PRIVACIDAD_ACEPTADO,
          identifier: '225Q0104',
          ip: '10.0.0.1',
        }) as unknown,
      });
    });

    it('rechaza un código usado, vencido o de otro alumno sin decir cuál falló', async () => {
      usuarioFindFirst.mockResolvedValue({
        id: 31,
        activo: true,
        numeroControl: '225Q0104',
      });
      const casos = [
        {
          usuarioId: 31,
          usedAt: new Date(),
          expiresAt: new Date(Date.now() + 60_000),
        },
        { usuarioId: 31, usedAt: null, expiresAt: new Date(Date.now() - 1) },
        {
          usuarioId: 99,
          usedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
        },
        null,
      ];
      for (const caso of casos) {
        authTokenFindUnique.mockResolvedValueOnce(
          caso && { id: 9, tipo: TipoTokenAuth.ACTIVACION_CUENTA, ...caso },
        );
        await expect(
          service.activarCuenta({
            numeroControl: '225Q0104',
            codigo: 'K7P2-M9QX',
            password: 'mi-clave-nueva',
          }),
        ).rejects.toThrow('El número de control o el código no son válidos');
      }
      expect(usuarioUpdate).not.toHaveBeenCalled();
    });
  });
});
