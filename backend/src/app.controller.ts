import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { AppService } from './app.service';
import { PrismaService } from './prisma.service';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  // Público, para el monitor de disponibilidad externo: 503 si la base no responde.
  @Get('salud')
  async salud() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({
        estado: 'error',
        base: 'sin conexión',
      });
    }
    return { estado: 'ok', base: 'ok' };
  }
}
