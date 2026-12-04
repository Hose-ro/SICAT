import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  HttpException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { PeriodosService } from '../periodos/periodos.service';
import { MAX_INTENTOS_PASE, PaseListaService } from './pase-lista.service';

describe('PaseListaService', () => {
  const claseSesionFindUnique = jest.fn();
  const claseSesionUpdate = jest.fn();
  const claseSesionUpdateMany = jest.fn();
  const inscripcionCount = jest.fn();
  const inscripcionFindMany = jest.fn();
  const asistenciaFindUnique = jest.fn();
  const asistenciaFindMany = jest.fn();
  const queryRaw = jest.fn();
  const prisma = {
    claseSesion: {
      findUnique: claseSesionFindUnique,
      update: claseSesionUpdate,
      updateMany: claseSesionUpdateMany,
    },
    inscripcion: { count: inscripcionCount, findMany: inscripcionFindMany },
    asistencia: {
      findUnique: asistenciaFindUnique,
      findMany: asistenciaFindMany,
    },
    intentoPase: { deleteMany: jest.fn() },
    $queryRaw: queryRaw,
    $transaction: jest.fn((ops: unknown[]) => Promise.all(ops)),
  } as unknown as PrismaService;
  const obtenerSuspension = jest.fn();
  const service = new PaseListaService(prisma, {
    obtenerSuspension,
  } as unknown as PeriodosService);

  const enUnMinuto = () => new Date(Date.now() + 60_000);
  const sesion = (extra = {}) => ({
    id: 10,
    docenteId: 9,
    materiaId: 12,
    grupoId: 3,
    fecha: new Date(),
    activa: true,
    registroAtrasado: false,
    paseCodigo: '0427',
    paseExpiraEn: enUnMinuto(),
    materia: { id: 12, nombre: 'Matemáticas', clave: 'MAT' },
    grupo: { id: 3, nombre: '103A' },
    ...extra,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    claseSesionFindUnique.mockResolvedValue(sesion());
    inscripcionCount.mockResolvedValue(1);
    inscripcionFindMany.mockResolvedValue([{ alumnoId: 50 }, { alumnoId: 51 }]);
    asistenciaFindUnique.mockResolvedValue(null);
    asistenciaFindMany.mockResolvedValue([]);
    obtenerSuspension.mockResolvedValue(null);
  });

  it('sólo el docente de la sesión abre el pase', async () => {
    await expect(
      service.abrir(10, { id: 77, rol: 'DOCENTE' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('no abre pase en una clase cerrada o capturada después', async () => {
    claseSesionFindUnique.mockResolvedValue(sesion({ activa: false }));
    await expect(
      service.abrir(10, { id: 9, rol: 'DOCENTE' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('genera un código de cuatro dígitos que vence en dos minutos', async () => {
    await service.abrir(10, { id: 9, rol: 'DOCENTE' });
    const [[{ data }]] = claseSesionUpdate.mock.calls as [
      [{ data: { paseCodigo: string; paseExpiraEn: Date } }],
    ];
    expect(data.paseCodigo).toMatch(/^\d{4}$/);
    const restante = data.paseExpiraEn.getTime() - Date.now();
    expect(restante).toBeGreaterThan(115_000);
    expect(restante).toBeLessThanOrEqual(120_000);
  });

  it('el estado no muestra el código vencido y cuenta sólo al padrón presente', async () => {
    claseSesionFindUnique.mockResolvedValue(
      sesion({ paseExpiraEn: new Date(Date.now() - 1000) }),
    );
    asistenciaFindMany.mockResolvedValue([
      {
        alumnoId: 50,
        estado: 'ASISTENCIA',
        createdAt: new Date(),
        editadaPorId: 50,
      },
      { alumnoId: 51, estado: 'FALTA', createdAt: new Date(), editadaPorId: 9 },
      {
        alumnoId: 99,
        estado: 'ASISTENCIA',
        createdAt: new Date(),
        editadaPorId: 9,
      },
    ]);
    const estado = await service.estado(10, { id: 9, rol: 'DOCENTE' });
    expect(estado).toMatchObject({
      activo: false,
      codigo: null,
      padron: 2,
      registrados: 1,
    });
    expect(estado.marcas[0].porCodigo).toBe(true);
    expect(estado.marcas[1].porCodigo).toBe(false);
  });

  it('rechaza a quien no está en el padrón vigente', async () => {
    inscripcionCount.mockResolvedValue(0);
    await expect(service.registrar(10, 80, '0427')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('un reintento devuelve la marca vigente sin escribir', async () => {
    const hora = new Date('2026-12-03T15:00:00Z');
    asistenciaFindUnique.mockResolvedValue({
      estado: 'ASISTENCIA',
      createdAt: hora,
    });
    const marca = await service.registrar(10, 50, '9999');
    expect(marca).toMatchObject({
      estado: 'ASISTENCIA',
      hora,
      yaRegistrada: true,
    });
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('con el pase vencido responde 410 sin contar intento', async () => {
    claseSesionFindUnique.mockResolvedValue(
      sesion({ paseExpiraEn: new Date(Date.now() - 1000) }),
    );
    await expect(service.registrar(10, 50, '0427')).rejects.toBeInstanceOf(
      GoneException,
    );
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('registra con el código correcto', async () => {
    const hora = new Date();
    queryRaw
      .mockResolvedValueOnce([{ intentos: 1 }])
      .mockResolvedValueOnce([{ estado: 'ASISTENCIA', createdAt: hora }]);
    const marca = await service.registrar(10, 50, '0427');
    expect(marca).toMatchObject({
      estado: 'ASISTENCIA',
      hora,
      yaRegistrada: false,
      materia: { nombre: 'Matemáticas' },
    });
    // La bitácora entra en la misma sentencia que la marca.
    const [partes, ...valores] = queryRaw.mock.calls[1] as [
      string[],
      ...unknown[],
    ];
    const sql = partes.join('?');
    expect(sql).toContain('INSERT INTO "BitacoraCambio"');
    expect(sql).toContain("'Pase con código'");
    expect(sql).toContain('FROM nueva');
    expect(valores).toContain(50);
  });

  it('si el docente lo marcó a la vez, devuelve la marca del docente', async () => {
    queryRaw.mockResolvedValueOnce([{ intentos: 1 }]).mockResolvedValueOnce([]);
    asistenciaFindUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ estado: 'RETARDO', createdAt: new Date() });
    const marca = await service.registrar(10, 50, '0427');
    expect(marca).toMatchObject({ estado: 'RETARDO', yaRegistrada: true });
  });

  it('código incorrecto dice cuántos intentos quedan', async () => {
    queryRaw.mockResolvedValueOnce([{ intentos: 2 }]).mockResolvedValueOnce([]);
    await expect(service.registrar(10, 50, '1111')).rejects.toThrow(
      'Te quedan 3 intentos',
    );
  });

  it('pasado el límite responde 429 sin comparar el código', async () => {
    queryRaw.mockResolvedValueOnce([{ intentos: MAX_INTENTOS_PASE + 1 }]);
    const error = await service
      .registrar(10, 50, '0427')
      .catch((e: unknown) => e as HttpException);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(429);
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it('si el pase cerró mientras escribía, responde 410 y no "código incorrecto"', async () => {
    queryRaw.mockResolvedValueOnce([{ intentos: 1 }]).mockResolvedValueOnce([]);
    claseSesionFindUnique
      .mockResolvedValueOnce(sesion())
      .mockResolvedValueOnce({
        activa: true,
        paseExpiraEn: new Date(Date.now() - 1),
      });
    const error = await service
      .registrar(10, 50, '0427')
      .catch((e: unknown) => e as HttpException);
    expect(error).toBeInstanceOf(GoneException);
    expect(error).not.toBeInstanceOf(BadRequestException);
  });
});
