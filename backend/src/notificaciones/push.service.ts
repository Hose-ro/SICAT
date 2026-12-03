import { Injectable, Logger } from '@nestjs/common';
import * as webpush from 'web-push';
import { PrismaService } from '../prisma.service';

export type AvisoPush = {
  usuarioId: number;
  titulo: string;
  mensaje: string;
};

/**
 * Avisos push (Web Push) a los navegadores y teléfonos donde el usuario los
 * aceptó. Sin VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY queda apagado y SICAT
 * sigue con las notificaciones dentro de la app.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly clave = process.env.VAPID_PUBLIC_KEY || null;
  readonly activo: boolean;

  constructor(private prisma: PrismaService) {
    this.activo = Boolean(this.clave && process.env.VAPID_PRIVATE_KEY);
    if (this.activo)
      webpush.setVapidDetails(
        process.env.VAPID_SUBJECT || 'mailto:soporte@sicatapp.com',
        this.clave!,
        process.env.VAPID_PRIVATE_KEY!,
      );
  }

  clavePublica() {
    return { clave: this.activo ? this.clave : null };
  }

  /** Un endpoint es de un solo dispositivo: si otro usuario entra ahí, pasa a él. */
  suscribir(
    usuarioId: number,
    sub: { endpoint: string; p256dh: string; auth: string },
  ) {
    return this.prisma.pushSuscripcion.upsert({
      where: { endpoint: sub.endpoint },
      create: { usuarioId, ...sub },
      update: { usuarioId, p256dh: sub.p256dh, auth: sub.auth },
      select: { id: true },
    });
  }

  async quitar(usuarioId: number, endpoint: string) {
    await this.prisma.pushSuscripcion.deleteMany({
      where: { usuarioId, endpoint },
    });
    return { ok: true };
  }

  /** No espera ni falla: un push perdido no debe tumbar lo que lo provocó. */
  enviar(avisos: AvisoPush[]) {
    if (!this.activo || !avisos.length) return;
    void this.entregar(avisos).catch((error: unknown) =>
      this.logger.warn(`No se pudieron enviar avisos push: ${String(error)}`),
    );
  }

  private async entregar(avisos: AvisoPush[]) {
    const subs = await this.prisma.pushSuscripcion.findMany({
      where: {
        usuarioId: { in: [...new Set(avisos.map((a) => a.usuarioId))] },
      },
    });
    const vencidas: number[] = [];
    await Promise.all(
      avisos.flatMap((aviso) =>
        subs
          .filter((sub) => sub.usuarioId === aviso.usuarioId)
          .map((sub) =>
            webpush
              .sendNotification(
                {
                  endpoint: sub.endpoint,
                  keys: { p256dh: sub.p256dh, auth: sub.auth },
                },
                JSON.stringify({
                  titulo: aviso.titulo,
                  mensaje: aviso.mensaje,
                  url: '/notificaciones',
                }),
                { TTL: 24 * 60 * 60 },
              )
              .catch((error: { statusCode?: number }) => {
                // 404/410: el navegador dio de baja la suscripción.
                if (error.statusCode === 404 || error.statusCode === 410)
                  vencidas.push(sub.id);
              }),
          ),
      ),
    );
    if (vencidas.length)
      await this.prisma.pushSuscripcion.deleteMany({
        where: { id: { in: vencidas } },
      });
  }
}
