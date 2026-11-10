import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';

/**
 * Envío opcional del código de activación al correo institucional del alumno.
 * Va aparte del correo de autenticación (AUTH_EMAIL_ENABLED): aquel abre el
 * registro público y la recuperación por correo, y aquí sólo se manda el
 * código que de otro modo el docente entregaría en persona.
 *
 * Se enciende con CODIGOS_POR_CORREO_ENABLED=true y el mismo SMTP (MAIL_*).
 * Con CORREO_INSTITUCIONAL_DOMINIO (p. ej. itsco.edu.mx) sólo se envía a
 * correos de ese dominio; los demás alumnos reciben su código en persona.
 */
@Injectable()
export class CorreoCodigosService {
  private readonly logger = new Logger(CorreoCodigosService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string | undefined;
  private readonly frontendUrl: string;
  readonly dominio: string | null;

  constructor(config: ConfigService) {
    const host = config.get<string>('MAIL_HOST');
    this.from = config.get<string>('MAIL_FROM');
    this.frontendUrl = config
      .get<string>('FRONTEND_URL', 'http://localhost:5173')
      .replace(/\/+$/, '');
    const dominio = config
      .get<string>('CORREO_INSTITUCIONAL_DOMINIO', '')
      .trim()
      .replace(/^@/, '')
      .toLowerCase();
    this.dominio = dominio || null;

    this.transporter =
      config.get('CODIGOS_POR_CORREO_ENABLED') === 'true' && host && this.from
        ? nodemailer.createTransport({
            host,
            port: Number(config.get('MAIL_PORT', 587)),
            secure: config.get('MAIL_SECURE') === 'true',
            auth: config.get('MAIL_USER')
              ? {
                  user: config.getOrThrow<string>('MAIL_USER'),
                  pass: config.getOrThrow<string>('MAIL_PASSWORD'),
                }
              : undefined,
          })
        : null;
  }

  disponible() {
    return this.transporter !== null;
  }

  /** El correo al que sí se le puede mandar el código, o null. */
  destinoValido(email: string | null | undefined) {
    const limpio = email?.trim().toLowerCase();
    if (!limpio) return null;
    if (this.dominio && !limpio.endsWith(`@${this.dominio}`)) return null;
    return limpio;
  }

  /** true si el servidor de correo aceptó el mensaje. */
  async enviarCodigo(datos: {
    email: string;
    nombre: string;
    numeroControl: string | null;
    codigo: string;
    vence: Date;
  }) {
    if (!this.transporter || !this.from) return false;
    const vence = datos.vence.toLocaleDateString('es-MX', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'America/Mexico_City',
    });
    const texto = [
      `Hola ${datos.nombre}.`,
      '',
      'Este es tu código para activar tu cuenta de SICAT:',
      '',
      `    ${datos.codigo}`,
      '',
      `1. Entra a ${this.frontendUrl}/activar`,
      `2. Escribe tu número de control${datos.numeroControl ? ` (${datos.numeroControl})` : ''} y este código.`,
      '3. Elige tu contraseña.',
      '',
      `El código sirve una sola vez y vence el ${vence}.`,
      'Si no esperabas este mensaje, avisa a tu docente.',
    ].join('\n');
    try {
      await this.transporter.sendMail({
        from: this.from,
        to: datos.email,
        subject: 'Tu código para activar SICAT',
        text: texto,
      });
      return true;
    } catch (error) {
      this.logger.warn(
        `No se pudo enviar un código de activación: ${(error as Error).message}`,
      );
      return false;
    }
  }
}
