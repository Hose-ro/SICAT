import * as webpush from 'web-push';
import { PushService } from './push.service';
import type { PrismaService } from '../prisma.service';

jest.mock('web-push', () => ({
  setVapidDetails: jest.fn(),
  sendNotification: jest.fn(),
}));

const enviar = webpush.sendNotification as jest.Mock;
const esperar = () => new Promise((r) => setImmediate(r));

describe('PushService', () => {
  const subs = [
    {
      id: 1,
      usuarioId: 7,
      endpoint: 'https://push.example/a',
      p256dh: 'p',
      auth: 'a',
    },
    {
      id: 2,
      usuarioId: 7,
      endpoint: 'https://push.example/b',
      p256dh: 'p',
      auth: 'a',
    },
    {
      id: 3,
      usuarioId: 8,
      endpoint: 'https://push.example/c',
      p256dh: 'p',
      auth: 'a',
    },
  ];
  const prisma = {
    pushSuscripcion: {
      findMany: jest.fn(({ where }) =>
        subs.filter((s) => where.usuarioId.in.includes(s.usuarioId)),
      ),
      deleteMany: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.VAPID_PUBLIC_KEY = 'pub';
    process.env.VAPID_PRIVATE_KEY = 'priv';
  });

  it('sin claves VAPID no envía nada', async () => {
    delete process.env.VAPID_PRIVATE_KEY;
    const push = new PushService(prisma as unknown as PrismaService);
    push.enviar([{ usuarioId: 7, titulo: 't', mensaje: 'm' }]);
    await esperar();
    expect(push.clavePublica()).toEqual({ clave: null });
    expect(enviar).not.toHaveBeenCalled();
  });

  it('envía a cada dispositivo del usuario y borra los que el navegador dio de baja', async () => {
    enviar.mockImplementation((sub: { endpoint: string }) =>
      sub.endpoint.endsWith('/b')
        ? Promise.reject(Object.assign(new Error('gone'), { statusCode: 410 }))
        : Promise.resolve(),
    );
    const push = new PushService(prisma as unknown as PrismaService);
    push.enviar([{ usuarioId: 7, titulo: 'Tarea nueva', mensaje: 'Cálculo' }]);
    await esperar();
    await esperar();

    expect(enviar).toHaveBeenCalledTimes(2);
    expect(JSON.parse(enviar.mock.calls[0][1])).toEqual({
      titulo: 'Tarea nueva',
      mensaje: 'Cálculo',
      url: '/notificaciones',
    });
    expect(prisma.pushSuscripcion.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [2] } },
    });
  });
});
