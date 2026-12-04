import { ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaService } from './prisma.service';
import { limpiarEvento } from './instrument';

describe('AppController', () => {
  let appController: AppController;
  const prisma = { $queryRaw: jest.fn() };

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });

  describe('salud', () => {
    it('responde ok cuando la base contesta', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);
      await expect(appController.salud()).resolves.toEqual({
        estado: 'ok',
        base: 'ok',
      });
    });

    it('responde 503 cuando la base no contesta', async () => {
      prisma.$queryRaw.mockRejectedValueOnce(new Error('P1001'));
      await expect(appController.salud()).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });
  });
});

describe('limpiarEvento (Sentry)', () => {
  it('quita cuerpo, cookies, encabezados, query y usuario', () => {
    const evento = limpiarEvento({
      type: undefined,
      request: {
        url: 'https://api/x/restablecer?token=secreto',
        data: { password: 'x' },
        cookies: { sicat: 'jwt' },
        headers: { authorization: 'Bearer y' },
        query_string: 'token=secreto',
      },
      user: { email: 'a@b.c' },
    });
    expect(evento.request).toEqual({ url: 'https://api/x/restablecer' });
    expect(evento.user).toBeUndefined();
  });
});
