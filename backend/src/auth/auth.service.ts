import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma, Rol, TipoEventoAuth, TipoTokenAuth } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'crypto';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma.service';
import { UsuariosService } from '../usuarios/usuarios.service';
import { LoginDto } from './dto/login.dto';
import { PublicStudentRegisterDto } from './dto/public-student-register.dto';
import { AuthMailService } from './auth-mail.service';
import type {
  AuthenticatedUser,
  AuthRequestContext,
  PublicAuthUser,
} from './auth.types';
import {
  normalizeControlNumber,
  normalizeEmail,
} from '../common/identity-normalization';
import { hashCodigoActivacion } from '../common/activacion.util';
import {
  AUTH_SESSION_TTL_SECONDS,
  MAX_SESIONES_CONCURRENTES,
} from './auth-session.constants';
import {
  cifrarSecreto,
  codigosRecuperacion,
  descifrarSecreto,
  hashRecuperacion,
  nuevoSecreto,
  requiereDosPasos,
  uriTotp,
  verificarTotp,
} from './totp';

const DUMMY_PASSWORD_HASH =
  '$2b$12$uVYO5z6fujxGJDT3UpVGd.exDoCLdQodzlaGh/L27ja9Midx1/ete';
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const ACCOUNT_LOCK_MS = 15 * 60 * 1000;
const VERIFICATION_TOKEN_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TOKEN_MS = 30 * 60 * 1000;
const AUDIENCIA_DOS_PASOS = 'sicat-dos-pasos';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private usuarios: UsuariosService,
    private mail: AuthMailService,
    private config: ConfigService,
  ) {}

  async register(
    dto: PublicStudentRegisterDto,
    context: AuthRequestContext = {},
  ) {
    const emailEnabled = this.mail.isEmailEnabled();
    if (emailEnabled) {
      this.mail.assertAvailableForPublicRegistration();
    }
    const user = await this.usuarios.create(
      {
        ...dto,
        rol: Rol.ALUMNO,
      },
      { publicRegistration: true },
    );
    if (emailEnabled && !user.email) {
      throw new BadRequestException('El registro requiere un correo válido');
    }
    await this.audit(TipoEventoAuth.REGISTRO, context, {
      userId: user.id,
      identifier: user.numeroControl ?? user.email ?? undefined,
    });

    let delivery: Awaited<ReturnType<AuthMailService['sendVerification']>> = {
      sent: false,
    };
    if (emailEnabled && user.email) {
      const token = await this.createAuthToken(
        user.id,
        TipoTokenAuth.VERIFICACION_CORREO,
        VERIFICATION_TOKEN_MS,
        user.email,
      );
      try {
        delivery = await this.mail.sendVerification(
          user.email,
          user.nombre,
          token,
        );
      } catch (error) {
        this.logMailFailure('verificación de registro', error);
      }
    }

    return {
      message: emailEnabled
        ? 'Registro recibido. Verifica tu correo y espera la aprobación administrativa.'
        : 'Registro recibido. Espera la aprobación administrativa.',
      emailSent: delivery.sent,
      developmentVerificationUrl: delivery.developmentUrl,
    };
  }

  async login(dto: LoginDto, context: AuthRequestContext = {}) {
    const users = await this.findUsersByIdentifier(dto.identifier);
    if (users.length !== 1) {
      await bcrypt.compare(dto.password, DUMMY_PASSWORD_HASH);
      await this.audit(TipoEventoAuth.LOGIN_FALLIDO, context, {
        identifier: dto.identifier,
        metadata: {
          reason: users.length > 1 ? 'ambiguous_identifier' : 'unknown',
        },
      });
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const user = users[0];
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await this.audit(TipoEventoAuth.LOGIN_FALLIDO, context, {
        userId: user.id,
        identifier: dto.identifier,
        metadata: { reason: 'locked' },
      });
      throw new HttpException(
        'Cuenta temporalmente bloqueada. Intenta nuevamente más tarde.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Los alumnos que cargó la escuela no conocen su contraseña hasta activar.
    if (user.rol === Rol.ALUMNO && !user.activadoAt) {
      await bcrypt.compare(dto.password, DUMMY_PASSWORD_HASH);
      await this.audit(TipoEventoAuth.LOGIN_FALLIDO, context, {
        userId: user.id,
        identifier: dto.identifier,
        metadata: { reason: 'not_activated' },
      });
      throw new ForbiddenException(
        'Tu cuenta todavía no está activada. Entra a "Activar mi cuenta" con el código que te dio tu escuela.',
      );
    }

    const valid = await bcrypt.compare(dto.password, user.password);
    if (!valid) {
      await this.recordFailedLogin(
        user.id,
        dto.identifier,
        context,
        Boolean(user.lockedUntil),
      );
      throw new UnauthorizedException('Credenciales inválidas');
    }

    if (!user.activo) {
      await this.audit(TipoEventoAuth.LOGIN_FALLIDO, context, {
        userId: user.id,
        identifier: dto.identifier,
        metadata: { reason: 'inactive' },
      });
      throw new ForbiddenException('La cuenta está desactivada');
    }
    if (this.mail.isEmailEnabled() && user.email && !user.emailVerificadoAt) {
      await this.audit(TipoEventoAuth.LOGIN_FALLIDO, context, {
        userId: user.id,
        identifier: dto.identifier,
        metadata: { reason: 'email_unverified' },
      });
      throw new ForbiddenException('Debes verificar tu correo electrónico');
    }
    if (!user.registroAprobado) {
      await this.audit(TipoEventoAuth.LOGIN_FALLIDO, context, {
        userId: user.id,
        identifier: dto.identifier,
        metadata: { reason: 'approval_pending' },
      });
      throw new ForbiddenException(
        'El registro aún está pendiente de aprobación administrativa',
      );
    }

    // Admin y jefatura: la contraseña sola no abre sesión; falta el código.
    if (requiereDosPasos(user.rol)) {
      return {
        dosPasos: user.totpActivadoAt
          ? ('verificar' as const)
          : ('configurar' as const),
        desafio: this.jwt.sign(
          { sub: user.id, ver: user.tokenVersion },
          { audience: AUDIENCIA_DOS_PASOS, expiresIn: 10 * 60 },
        ),
      };
    }

    await this.prisma.usuario.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });

    const sesion = await this.crearSesion(user.id, context);

    await this.audit(TipoEventoAuth.LOGIN_EXITOSO, context, {
      userId: user.id,
      identifier: dto.identifier,
    });
    return {
      accessToken: this.signAccessToken(user, sesion.id),
      user: this.toAuthUser(user),
    };
  }

  /**
   * Crea la sesión (dispositivo) del login actual. Si el usuario ya tiene
   * MAX_SESIONES_CONCURRENTES sesiones vigentes, expulsa las más antiguas
   * para dejar sitio — no se rechaza el login, se cierra el dispositivo
   * menos reciente (como Netflix/Spotify), no el primero que abrió sesión.
   */
  private async crearSesion(usuarioId: number, context: AuthRequestContext) {
    const ahora = new Date();
    return this.prisma.$transaction(async (tx) => {
      const activas = await tx.sesion.findMany({
        where: { usuarioId, revocadaEn: null, expiraEn: { gt: ahora } },
        orderBy: { creadaEn: 'asc' },
        select: { id: true, ip: true, userAgent: true },
      });

      const excedentes = activas.length - MAX_SESIONES_CONCURRENTES + 1;
      if (excedentes > 0) {
        const expulsadas = activas.slice(0, excedentes);
        await tx.sesion.updateMany({
          where: { id: { in: expulsadas.map((sesion) => sesion.id) } },
          data: { revocadaEn: ahora },
        });
        for (const expulsada of expulsadas) {
          await tx.authAudit.create({
            data: {
              usuarioId,
              tipo: TipoEventoAuth.SESION_EXPULSADA,
              ip: context.ip,
              userAgent: context.userAgent,
              metadata: {
                sesionExpulsadaId: expulsada.id,
                sesionExpulsadaIp: expulsada.ip,
                sesionExpulsadaUserAgent: expulsada.userAgent,
              },
            },
          });
        }
      }

      return tx.sesion.create({
        data: {
          usuarioId,
          ip: context.ip,
          userAgent: context.userAgent,
          expiraEn: new Date(ahora.getTime() + AUTH_SESSION_TTL_SECONDS * 1000),
        },
      });
    });
  }

  async logout(userId: number, sid: string, context: AuthRequestContext = {}) {
    await this.prisma.$transaction(async (tx) => {
      await tx.sesion.updateMany({
        where: { id: sid, usuarioId: userId, revocadaEn: null },
        data: { revocadaEn: new Date() },
      });
      await tx.authAudit.create({
        data: {
          usuarioId: userId,
          tipo: TipoEventoAuth.LOGOUT,
          ip: context.ip,
          userAgent: context.userAgent,
        },
      });
    });
  }

  async changePassword(
    userId: number,
    sid: string,
    currentPassword: string,
    newPassword: string,
    context: AuthRequestContext = {},
  ) {
    const user = await this.prisma.usuario.findUnique({
      where: { id: userId },
    });
    if (!user) throw new UnauthorizedException('Usuario no encontrado');

    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid) {
      throw new UnauthorizedException('La contraseña actual es incorrecta');
    }
    if (await bcrypt.compare(newPassword, user.password)) {
      throw new BadRequestException(
        'La nueva contraseña debe ser diferente a la actual',
      );
    }

    const hash = await bcrypt.hash(newPassword, 12);
    const updated = await this.prisma.$transaction(async (tx) => {
      const account = await tx.usuario.update({
        where: { id: userId },
        data: {
          password: hash,
          tokenVersion: { increment: 1 },
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
        select: {
          id: true,
          nombre: true,
          email: true,
          numeroControl: true,
          username: true,
          rol: true,
          tokenVersion: true,
        },
      });
      await tx.authToken.updateMany({
        where: {
          usuarioId: userId,
          tipo: TipoTokenAuth.RECUPERACION_PASSWORD,
          usedAt: null,
        },
        data: { usedAt: new Date() },
      });
      // Cambiar la contraseña cierra el resto de dispositivos por seguridad;
      // la sesión actual (sid) se conserva para no desconectar a quien la
      // está cambiando.
      await tx.sesion.updateMany({
        where: { usuarioId: userId, id: { not: sid }, revocadaEn: null },
        data: { revocadaEn: new Date() },
      });
      await tx.authAudit.create({
        data: {
          usuarioId: userId,
          tipo: TipoEventoAuth.CAMBIO_PASSWORD,
          ip: context.ip,
          userAgent: context.userAgent,
        },
      });
      return account;
    });

    return {
      message: 'Contraseña actualizada correctamente',
      accessToken: this.signAccessToken(updated, sid),
    };
  }

  async requestEmailVerification(
    email: string,
    context: AuthRequestContext = {},
  ) {
    this.mail.assertAvailableForPublicRegistration();
    const user = await this.prisma.usuario.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, activo: true },
      select: { id: true, nombre: true, email: true, emailVerificadoAt: true },
    });
    if (!user?.email || user.emailVerificadoAt) {
      return {
        message: 'Si el correo requiere verificación, enviaremos un enlace.',
      };
    }

    const token = await this.createAuthToken(
      user.id,
      TipoTokenAuth.VERIFICACION_CORREO,
      VERIFICATION_TOKEN_MS,
      user.email,
    );
    let developmentVerificationUrl: string | undefined;
    try {
      const delivery = await this.mail.sendVerification(
        user.email,
        user.nombre,
        token,
      );
      developmentVerificationUrl = delivery.developmentUrl;
    } catch (error) {
      this.logMailFailure('reenvío de verificación', error);
    }
    await this.audit(TipoEventoAuth.REGISTRO, context, {
      userId: user.id,
      identifier: user.email,
      metadata: { action: 'verification_resent' },
    });
    return {
      message: 'Si el correo requiere verificación, enviaremos un enlace.',
      developmentVerificationUrl,
    };
  }

  async verifyEmail(token: string, context: AuthRequestContext = {}) {
    const tokenHash = this.hashToken(token);
    const record = await this.prisma.authToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        usuarioId: true,
        tipo: true,
        targetHash: true,
        expiresAt: true,
        usedAt: true,
      },
    });
    if (
      !record ||
      record.tipo !== TipoTokenAuth.VERIFICACION_CORREO ||
      record.usedAt ||
      record.expiresAt <= new Date()
    ) {
      throw new BadRequestException('El enlace es inválido o ya expiró');
    }

    const verified = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.authToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException('El enlace ya fue utilizado');
      }
      const user = await tx.usuario.findUnique({
        where: { id: record.usuarioId },
        select: { email: true, activo: true },
      });
      if (!this.tokenMatchesIdentity(record.targetHash, user)) {
        return false;
      }
      await tx.usuario.update({
        where: { id: record.usuarioId },
        data: { emailVerificadoAt: new Date(), tokenVersion: { increment: 1 } },
      });
      await tx.sesion.updateMany({
        where: { usuarioId: record.usuarioId, revocadaEn: null },
        data: { revocadaEn: new Date() },
      });
      await tx.authAudit.create({
        data: {
          usuarioId: record.usuarioId,
          tipo: TipoEventoAuth.CORREO_VERIFICADO,
          ip: context.ip,
          userAgent: context.userAgent,
        },
      });
      return true;
    });

    if (!verified) {
      throw new BadRequestException('El enlace es inválido o ya expiró');
    }

    return {
      message:
        'Correo verificado. Tu cuenta queda pendiente de aprobación administrativa.',
    };
  }

  async forgotPassword(identifier: string, context: AuthRequestContext = {}) {
    this.mail.assertAvailableForPublicRegistration();
    const users = await this.findUsersByIdentifier(identifier);
    const user = users.length === 1 ? users[0] : null;
    let developmentResetUrl: string | undefined;

    if (user?.activo && user.email && user.emailVerificadoAt) {
      const token = await this.createAuthToken(
        user.id,
        TipoTokenAuth.RECUPERACION_PASSWORD,
        PASSWORD_RESET_TOKEN_MS,
        user.email,
      );
      try {
        const delivery = await this.mail.sendPasswordReset(
          user.email,
          user.nombre,
          token,
        );
        developmentResetUrl = delivery.developmentUrl;
      } catch (error) {
        this.logMailFailure('recuperación de contraseña', error);
      }
    }

    await this.audit(TipoEventoAuth.SOLICITUD_RECUPERACION, context, {
      userId: user?.id,
      identifier,
    });
    return {
      message:
        'Si la cuenta existe y tiene un correo verificado, enviaremos un enlace.',
      developmentResetUrl,
    };
  }

  async resetPassword(
    token: string,
    newPassword: string,
    context: AuthRequestContext = {},
  ) {
    const tokenHash = this.hashToken(token);
    const record = await this.prisma.authToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        usuarioId: true,
        tipo: true,
        targetHash: true,
        expiresAt: true,
        usedAt: true,
      },
    });
    if (
      !record ||
      record.tipo !== TipoTokenAuth.RECUPERACION_PASSWORD ||
      record.usedAt ||
      record.expiresAt <= new Date()
    ) {
      throw new BadRequestException('El enlace es inválido o ya expiró');
    }

    const hash = await bcrypt.hash(newPassword, 12);
    const reset = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.authToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException('El enlace ya fue utilizado');
      }
      const user = await tx.usuario.findUnique({
        where: { id: record.usuarioId },
        select: { email: true, activo: true },
      });
      if (!this.tokenMatchesIdentity(record.targetHash, user)) {
        return false;
      }
      await tx.usuario.update({
        where: { id: record.usuarioId },
        data: {
          password: hash,
          tokenVersion: { increment: 1 },
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });
      await tx.sesion.updateMany({
        where: { usuarioId: record.usuarioId, revocadaEn: null },
        data: { revocadaEn: new Date() },
      });
      await tx.authAudit.create({
        data: {
          usuarioId: record.usuarioId,
          tipo: TipoEventoAuth.PASSWORD_RESTABLECIDA,
          ip: context.ip,
          userAgent: context.userAgent,
        },
      });
      return true;
    });

    if (!reset) {
      throw new BadRequestException('El enlace es inválido o ya expiró');
    }

    return { message: 'Contraseña restablecida correctamente' };
  }

  /** Usuario del desafío de dos pasos, si sigue vigente y aplica a su rol. */
  private async usuarioDelDesafio(desafio: string) {
    let datos: { sub?: unknown; ver?: unknown };
    try {
      datos = this.jwt.verify(desafio, { audience: AUDIENCIA_DOS_PASOS });
    } catch {
      throw new UnauthorizedException(
        'La verificación expiró. Vuelve a iniciar sesión.',
      );
    }
    const user =
      typeof datos.sub === 'number'
        ? await this.prisma.usuario.findUnique({ where: { id: datos.sub } })
        : null;
    if (
      !user ||
      !user.activo ||
      user.tokenVersion !== datos.ver ||
      !requiereDosPasos(user.rol)
    ) {
      throw new UnauthorizedException(
        'La verificación expiró. Vuelve a iniciar sesión.',
      );
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new HttpException(
        'Cuenta temporalmente bloqueada. Intenta nuevamente más tarde.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return user;
  }

  private get jwtSecret() {
    return this.config.getOrThrow<string>('JWT_SECRET');
  }

  /** Primer ingreso de Admin o jefatura: genera el secreto para la app de autenticación. */
  async configurarDosPasos(desafio: string) {
    const user = await this.usuarioDelDesafio(desafio);
    if (user.totpActivadoAt) {
      throw new BadRequestException(
        'La verificación en dos pasos ya está configurada.',
      );
    }
    const secreto = nuevoSecreto();
    await this.prisma.usuario.update({
      where: { id: user.id },
      data: { totpSecreto: cifrarSecreto(secreto, this.jwtSecret) },
    });
    const cuenta = user.username ?? user.email ?? `usuario-${user.id}`;
    return { secreto, uri: uriTotp(secreto, cuenta) };
  }

  /**
   * Segundo paso del login: código de la app (o de recuperación, ya
   * configurada). La primera vez confirma la configuración y entrega los
   * códigos de recuperación, que sólo se muestran entonces.
   */
  async verificarDosPasos(
    desafio: string,
    codigo: string,
    context: AuthRequestContext = {},
  ) {
    const user = await this.usuarioDelDesafio(desafio);
    if (!user.totpSecreto) {
      throw new BadRequestException(
        'Primero configura la verificación en dos pasos.',
      );
    }
    const identifier = user.username ?? user.email ?? String(user.id);
    const paso = verificarTotp(
      descifrarSecreto(user.totpSecreto, this.jwtSecret),
      codigo.replace(/\s/g, ''),
      user.totpUltimoPaso,
    );
    const recuperacion =
      paso == null && user.totpActivadoAt ? hashRecuperacion(codigo) : null;
    const usaRecuperacion = Boolean(
      recuperacion && user.totpRecuperacion.includes(recuperacion),
    );
    if (paso == null && !usaRecuperacion) {
      await this.recordFailedLogin(
        user.id,
        identifier,
        context,
        Boolean(user.lockedUntil),
        'dos_pasos',
      );
      throw new UnauthorizedException('El código no es correcto.');
    }

    const primeraVez = !user.totpActivadoAt;
    const nuevos = primeraVez ? codigosRecuperacion() : null;
    const restantes = usaRecuperacion
      ? user.totpRecuperacion.filter((h) => h !== recuperacion)
      : user.totpRecuperacion;
    // Condicionado al estado leído: dos envíos del mismo código no entran ambos.
    const { count } = await this.prisma.usuario.updateMany({
      where: {
        id: user.id,
        totpUltimoPaso: user.totpUltimoPaso,
        totpRecuperacion: { equals: user.totpRecuperacion },
      },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        totpUltimoPaso: paso ?? user.totpUltimoPaso,
        totpRecuperacion: nuevos ? nuevos.map(hashRecuperacion) : restantes,
        ...(primeraVez ? { totpActivadoAt: new Date() } : {}),
      },
    });
    if (!count) throw new UnauthorizedException('El código ya se usó.');

    if (primeraVez)
      await this.audit(TipoEventoAuth.DOS_PASOS_ACTIVADO, context, {
        userId: user.id,
      });
    if (usaRecuperacion)
      await this.audit(TipoEventoAuth.CODIGO_RECUPERACION_USADO, context, {
        userId: user.id,
        metadata: { restantes: restantes.length },
      });
    const sesion = await this.crearSesion(user.id, context);
    await this.audit(TipoEventoAuth.LOGIN_EXITOSO, context, {
      userId: user.id,
      identifier,
    });
    return {
      accessToken: this.signAccessToken(user, sesion.id),
      user: this.toAuthUser(user),
      codigosRecuperacion: nuevos,
      recuperacionRestantes: usaRecuperacion ? restantes.length : undefined,
    };
  }

  /** Admin: quien perdió el teléfono y sus códigos la vuelve a configurar al entrar. */
  async restablecerDosPasos(
    adminId: number,
    usuarioId: number,
    context: AuthRequestContext = {},
  ) {
    const user = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: { id: true },
    });
    if (!user) throw new BadRequestException('Usuario no encontrado');
    await this.prisma.$transaction([
      this.prisma.usuario.update({
        where: { id: usuarioId },
        data: {
          totpSecreto: null,
          totpActivadoAt: null,
          totpUltimoPaso: null,
          totpRecuperacion: [],
          tokenVersion: { increment: 1 },
        },
      }),
      this.prisma.sesion.updateMany({
        where: { usuarioId, revocadaEn: null },
        data: { revocadaEn: new Date() },
      }),
    ]);
    await this.audit(TipoEventoAuth.DOS_PASOS_RESTABLECIDO, context, {
      userId: usuarioId,
      metadata: { adminId },
    });
    return {
      message:
        'Verificación en dos pasos restablecida: la configurará al volver a entrar.',
    };
  }

  private async recordFailedLogin(
    userId: number,
    identifier: string,
    context: AuthRequestContext,
    resetExpiredLock: boolean,
    reason?: string,
  ) {
    const account = await this.prisma.usuario.update({
      where: { id: userId },
      data: {
        failedLoginAttempts: resetExpiredLock ? 1 : { increment: 1 },
        lockedUntil: null,
      },
      select: { failedLoginAttempts: true },
    });
    const attempts = account.failedLoginAttempts;
    if (attempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
      await this.prisma.usuario.update({
        where: { id: userId },
        data: { lockedUntil: new Date(Date.now() + ACCOUNT_LOCK_MS) },
      });
    }
    await this.audit(TipoEventoAuth.LOGIN_FALLIDO, context, {
      userId,
      identifier,
      metadata: reason ? { attempts, reason } : { attempts },
    });
  }

  /**
   * El alumno elige su contraseña con su número de control y el código que le
   * dio la escuela. También sirve para recuperar la cuenta sin correo: la
   * escuela le genera un código nuevo.
   */
  async activarCuenta(
    dto: {
      numeroControl: string;
      codigo: string;
      password: string;
      avisoPrivacidadVersion?: string;
    },
    context: AuthRequestContext = {},
  ) {
    const invalido = () =>
      new BadRequestException(
        'El número de control o el código no son válidos',
      );
    const usuario = await this.prisma.usuario.findFirst({
      where: {
        numeroControl: {
          equals: normalizeControlNumber(dto.numeroControl),
          mode: 'insensitive',
        },
        rol: Rol.ALUMNO,
      },
      select: { id: true, activo: true, numeroControl: true },
    });
    const token = usuario
      ? await this.prisma.authToken.findUnique({
          where: { tokenHash: hashCodigoActivacion(usuario.id, dto.codigo) },
          select: {
            id: true,
            usuarioId: true,
            tipo: true,
            usedAt: true,
            expiresAt: true,
          },
        })
      : null;
    if (
      !usuario ||
      !token ||
      token.usuarioId !== usuario.id ||
      token.tipo !== TipoTokenAuth.ACTIVACION_CUENTA ||
      token.usedAt ||
      token.expiresAt <= new Date()
    ) {
      await this.audit(TipoEventoAuth.LOGIN_FALLIDO, context, {
        userId: usuario?.id,
        identifier: dto.numeroControl,
        metadata: { reason: 'activation_code_invalid' },
      });
      throw invalido();
    }
    if (!usuario.activo) {
      throw new ForbiddenException('La cuenta está desactivada');
    }

    const hash = await bcrypt.hash(dto.password, 12);
    await this.prisma.$transaction(async (tx) => {
      const ahora = new Date();
      const claimed = await tx.authToken.updateMany({
        where: { id: token.id, usedAt: null, expiresAt: { gt: ahora } },
        data: { usedAt: ahora },
      });
      if (claimed.count !== 1) throw invalido();
      const actual = await tx.usuario.findUnique({
        where: { id: usuario.id },
        select: { activadoAt: true },
      });
      await tx.usuario.update({
        where: { id: usuario.id },
        data: {
          password: hash,
          activadoAt: actual?.activadoAt ?? ahora,
          ...(dto.avisoPrivacidadVersion && {
            avisoPrivacidadVersion: dto.avisoPrivacidadVersion,
            avisoPrivacidadAceptadoAt: ahora,
          }),
          registroAprobado: true,
          tokenVersion: { increment: 1 },
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });
      await tx.sesion.updateMany({
        where: { usuarioId: usuario.id, revocadaEn: null },
        data: { revocadaEn: ahora },
      });
      await tx.authAudit.create({
        data: {
          usuarioId: usuario.id,
          tipo: TipoEventoAuth.CUENTA_ACTIVADA,
          identifier: usuario.numeroControl,
          ip: context.ip,
          userAgent: context.userAgent,
          // Constancia de que aceptó el aviso de privacidad y de cuál versión.
          ...(dto.avisoPrivacidadVersion && {
            metadata: {
              avisoPrivacidad: {
                version: dto.avisoPrivacidadVersion,
                aceptadoEn: ahora.toISOString(),
              },
            },
          }),
        },
      });
    });
    return { activada: true, numeroControl: usuario.numeroControl };
  }

  /** Qué versión del aviso de privacidad aceptó el usuario (o ninguna). */
  async estadoAvisoPrivacidad(usuarioId: number) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: { avisoPrivacidadVersion: true, avisoPrivacidadAceptadoAt: true },
    });
    return {
      version: usuario?.avisoPrivacidadVersion ?? null,
      aceptadoEn: usuario?.avisoPrivacidadAceptadoAt ?? null,
    };
  }

  /**
   * Quien activó su cuenta antes de que existiera el aviso (o antes de que
   * cambiara) lo acepta al entrar. Queda en la cuenta y en la bitácora.
   */
  async aceptarAvisoPrivacidad(
    usuarioId: number,
    version: string,
    context: AuthRequestContext = {},
  ) {
    const ahora = new Date();
    const usuario = await this.prisma.usuario.update({
      where: { id: usuarioId },
      data: {
        avisoPrivacidadVersion: version,
        avisoPrivacidadAceptadoAt: ahora,
      },
      select: { numeroControl: true, username: true },
    });
    await this.prisma.authAudit.create({
      data: {
        usuarioId,
        tipo: TipoEventoAuth.AVISO_PRIVACIDAD_ACEPTADO,
        identifier: usuario.numeroControl ?? usuario.username,
        ip: context.ip,
        userAgent: context.userAgent,
        metadata: {
          avisoPrivacidad: { version, aceptadoEn: ahora.toISOString() },
        },
      },
    });
    return { version, aceptadoEn: ahora };
  }

  private findUsersByIdentifier(identifier: string) {
    const normalized = identifier.trim();
    const identityFilters: Prisma.UsuarioWhereInput[] = [
      { numeroControl: { equals: normalized, mode: 'insensitive' } },
      { username: { equals: normalized, mode: 'insensitive' } },
    ];
    if (this.mail.isEmailEnabled()) {
      identityFilters.push({
        email: { equals: normalized, mode: 'insensitive' },
      });
    }
    return this.prisma.usuario.findMany({
      where: {
        OR: identityFilters,
      },
      take: 2,
    });
  }

  private async createAuthToken(
    userId: number,
    type: TipoTokenAuth,
    ttlMs: number,
    target: string,
  ) {
    const token = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(token);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.authToken.updateMany({
        where: { usuarioId: userId, tipo: type, usedAt: null },
        data: { usedAt: now },
      }),
      this.prisma.authToken.create({
        data: {
          usuarioId: userId,
          tipo: type,
          tokenHash,
          targetHash: this.hashIdentity(target),
          expiresAt: new Date(now.getTime() + ttlMs),
        },
      }),
    ]);
    return token;
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private hashIdentity(identity: string) {
    return createHash('sha256').update(normalizeEmail(identity)).digest('hex');
  }

  private tokenMatchesIdentity(
    targetHash: string | null,
    user: { email: string | null; activo: boolean } | null,
  ) {
    return Boolean(
      targetHash &&
      user?.activo &&
      user.email &&
      targetHash === this.hashIdentity(user.email),
    );
  }

  private signAccessToken(
    user: { id: number; tokenVersion: number },
    sid: string,
  ) {
    return this.jwt.sign({ sub: user.id, ver: user.tokenVersion, sid });
  }

  private toAuthUser(user: {
    id: number;
    nombre: string;
    email: string | null;
    numeroControl: string | null;
    username: string | null;
    rol: AuthenticatedUser['rol'];
    avatar: string | null;
    tokenVersion: number;
  }): PublicAuthUser {
    return {
      id: user.id,
      nombre: user.nombre,
      email: user.email,
      numeroControl: user.numeroControl,
      username: user.username,
      rol: user.rol,
      avatar: user.avatar,
      tokenVersion: user.tokenVersion,
    };
  }

  private async audit(
    type: TipoEventoAuth,
    context: AuthRequestContext,
    data: {
      userId?: number;
      identifier?: string;
      metadata?: Prisma.InputJsonValue;
    } = {},
  ) {
    try {
      await this.prisma.authAudit.create({
        data: {
          usuarioId: data.userId,
          tipo: type,
          identifier: data.identifier,
          ip: context.ip,
          userAgent: context.userAgent,
          metadata: data.metadata,
        },
      });
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : 'error desconocido';
      this.logger.warn(
        `No se pudo escribir la bitácora de autenticación: ${detail}`,
      );
    }
  }

  private logMailFailure(action: string, error: unknown) {
    const detail = error instanceof Error ? error.message : 'error desconocido';
    this.logger.error(`Falló el correo de ${action}: ${detail}`);
  }
}
