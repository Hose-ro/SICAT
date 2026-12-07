import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PeriodosService } from '../periodos/periodos.service';
import { PrismaService } from '../prisma.service';
import {
  EvaluacionDocenteService,
  PREGUNTAS_EVALUACION,
  pdfEvaluacionDocente,
} from './evaluacion-docente.service';

const DIA = 86_400_000;
const cinco = PREGUNTAS_EVALUACION.map(() => 5);

describe('EvaluacionDocenteService', () => {
  const participacionCreate = jest.fn();
  const evaluacionCreate = jest.fn();
  const evaluacionFindMany = jest.fn();
  const asignacionCount = jest.fn();
  const aplicacionUpsert = jest.fn();
  const evaluacionCount = jest.fn();
  type Aplicacion = {
    abre: Date;
    cierra: Date;
    activa: boolean;
    preguntas: string[];
  };
  let aplicacion: Aplicacion | null = null;
  const activa = (): Aplicacion => ({
    abre: new Date(Date.now() - DIA),
    cierra: new Date(Date.now() + 10 * DIA),
    activa: true,
    preguntas: [],
  });
  const prisma = {
    usuario: {
      findUnique: jest.fn().mockResolvedValue({
        carreraId: 1,
        grupoId: 3,
        grupo: { modalidad: 'ESCOLARIZADO', carreraId: 1 },
      }),
      findMany: jest.fn().mockResolvedValue([
        { id: 9, nombre: 'Mtra. Ruiz' },
        { id: 10, nombre: 'Mtro. Lara' },
      ]),
    },
    inscripcion: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { materiaId: 12, grupoId: null, materia: { nombre: 'Redes' } },
        ]),
    },
    horarioMateria: {
      findFirst: jest.fn().mockResolvedValue({
        docente: { id: 9, nombre: 'Mtra. Ruiz' },
        grupo: { nombre: '5A' },
      }),
    },
    evaluacionParticipacion: {
      create: participacionCreate,
      findMany: jest.fn().mockResolvedValue([]),
    },
    evaluacionDocente: {
      create: evaluacionCreate,
      findMany: evaluacionFindMany,
      count: evaluacionCount,
    },
    jefeCarreraAsignacion: { count: asignacionCount },
    evaluacionDocenteAplicacion: {
      findUnique: jest.fn(() => Promise.resolve(aplicacion)),
      upsert: aplicacionUpsert,
      updateMany: jest.fn(),
    },
    carrera: {
      findUnique: jest.fn().mockResolvedValue({ nombre: 'Sistemas' }),
    },
    materia: {
      findMany: jest.fn().mockResolvedValue([{ id: 12, nombre: 'Redes' }]),
    },
    grupo: {
      findMany: jest.fn().mockResolvedValue([
        { id: 3, nombre: '5A' },
        { id: 4, nombre: '5B' },
      ]),
    },
    $transaction: (ops: unknown[]) => Promise.all(ops),
  } as unknown as PrismaService;
  const periodos = {
    obtenerRangoActual: jest.fn(() =>
      Promise.resolve({
        clave: '2026-B',
        fin: new Date(),
        inicio: new Date(0),
      }),
    ),
  } as unknown as PeriodosService;
  const service = new EvaluacionDocenteService(prisma, periodos);

  beforeEach(() => {
    jest.clearAllMocks();
    aplicacion = activa();
  });

  it('sólo abre si la jefatura la activó y hoy cae en sus fechas', async () => {
    await expect(service.pendientes(50)).resolves.toMatchObject({
      abierta: true,
      materias: [
        {
          materiaId: 12,
          materia: 'Redes',
          grupo: '5A',
          docente: { id: 9 },
          respondida: false,
        },
      ],
    });
    for (const sinAbrir of [
      null,
      { ...activa(), activa: false },
      {
        ...activa(),
        abre: new Date(Date.now() + DIA),
        cierra: new Date(Date.now() + 9 * DIA),
      },
    ]) {
      aplicacion = sinAbrir;
      await expect(service.pendientes(50)).resolves.toMatchObject({
        abierta: false,
        cierra: null,
        materias: [],
      });
    }
  });

  it('guarda la respuesta sin alumno y la participación sin respuestas', async () => {
    await service.responder(50, 12, cinco);
    const respuesta = (evaluacionCreate.mock.calls[0] as [{ data: object }])[0]
      .data;
    expect(respuesta).toEqual({
      periodo: '2026-B',
      docenteId: 9,
      materiaId: 12,
      grupoId: 3,
      carreraId: 1,
      respuestas: cinco,
    });
    expect(participacionCreate).toHaveBeenCalledWith({
      data: { alumnoId: 50, periodo: '2026-B', materiaId: 12 },
    });
  });

  it('no deja evaluar dos veces, fuera de fecha ni con respuestas incompletas', async () => {
    participacionCreate.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'x',
      }),
    );
    await expect(service.responder(50, 12, cinco)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(service.responder(50, 12, [5, 5])).rejects.toBeInstanceOf(
      BadRequestException,
    );
    aplicacion = null;
    await expect(service.responder(50, 12, cinco)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('la jefatura sólo ve promedios con al menos 3 respuestas', async () => {
    asignacionCount.mockResolvedValue(0);
    await expect(service.resultados(7, 1)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    asignacionCount.mockResolvedValue(1);
    const fila = (grupoId: number, valor: number) => ({
      docenteId: 9,
      materiaId: 12,
      grupoId,
      respuestas: PREGUNTAS_EVALUACION.map(() => valor),
    });
    evaluacionFindMany.mockResolvedValue([
      fila(3, 5),
      fila(3, 4),
      fila(3, 3),
      fila(4, 1),
    ]);
    const r = await service.resultados(7, 1, '2026-B');
    expect(r.docentes[0]).toMatchObject({
      docente: { nombre: 'Mtra. Ruiz' },
      respuestas: 4,
      promedio: 3.25,
      grupos: [
        { grupo: '5A', respuestas: 3, promedio: 4 },
        { grupo: '5B', respuestas: 1, promedio: null, porPregunta: null },
      ],
    });
    await expect(pdfEvaluacionDocente(r)).resolves.toBeInstanceOf(Buffer);
  });

  it('la jefatura activa con fechas de su carrera, en días completos', async () => {
    asignacionCount.mockResolvedValue(0);
    const dto = {
      carreraId: 1,
      periodo: '2026-B',
      abre: '2026-11-23',
      cierra: '2026-12-11',
    };
    await expect(service.aplicar(7, dto)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    asignacionCount.mockResolvedValue(1);
    await expect(
      service.aplicar(7, { ...dto, abre: '2026-12-12' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await service.aplicar(7, dto);
    const { create } = (
      aplicacionUpsert.mock.calls[0] as [
        { create: { abre: Date; cierra: Date } },
      ]
    )[0];
    // Ciudad de México: UTC-6 todo el año.
    expect(create.abre.toISOString()).toBe('2026-11-23T06:00:00.000Z');
    expect(create.cierra.toISOString()).toBe('2026-12-12T05:59:59.999Z');
  });

  it('el alumno contesta las preguntas que eligió su jefatura', async () => {
    aplicacion = { ...activa(), preguntas: ['¿Explica bien?', '¿Es puntual?'] };
    await expect(service.pendientes(50)).resolves.toMatchObject({
      preguntas: ['¿Explica bien?', '¿Es puntual?'],
    });
    await expect(service.responder(50, 12, cinco)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await service.responder(50, 12, [4, 5]);
    expect(evaluacionCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ respuestas: [4, 5] }) as unknown,
    });
  });

  it('la jefatura edita las preguntas hasta que llega la primera respuesta', async () => {
    asignacionCount.mockResolvedValue(1);
    aplicacion = null;
    evaluacionCount.mockResolvedValue(0);
    const dto = {
      carreraId: 1,
      periodo: '2026-B',
      abre: '2026-11-23',
      cierra: '2026-12-11',
    };
    await expect(
      service.aplicar(7, { ...dto, preguntas: ['Uno', ' uno '] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.aplicar(7, { ...dto, preguntas: ['  '] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.aplicar(7, {
        ...dto,
        preguntas: [' ¿Explica  bien? ', 'Es puntual'],
      }),
    ).resolves.toMatchObject({ preguntas: ['¿Explica bien?', 'Es puntual'] });

    aplicacion = { ...activa(), preguntas: ['¿Explica bien?', 'Es puntual'] };
    evaluacionCount.mockResolvedValue(4);
    await expect(
      service.aplicar(7, { ...dto, preguntas: ['Otra'] }),
    ).rejects.toBeInstanceOf(ConflictException);
    // Con respuestas sí se pueden mover las fechas.
    await expect(service.aplicar(7, dto)).resolves.toMatchObject({
      preguntas: ['¿Explica bien?', 'Es puntual'],
      conRespuestas: true,
    });
  });

  it('los resultados usan las preguntas de la carrera', async () => {
    asignacionCount.mockResolvedValue(1);
    aplicacion = { ...activa(), preguntas: ['A', 'B'] };
    evaluacionFindMany.mockResolvedValue(
      [
        [5, 3],
        [4, 4],
        [3, 5],
      ].map((respuestas) => ({
        docenteId: 9,
        materiaId: 12,
        grupoId: 3,
        respuestas,
      })),
    );
    const r = await service.resultados(7, 1, '2026-B');
    expect(evaluacionFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { periodo: '2026-B', carreraId: 1 } }),
    );
    expect(r.preguntas).toEqual(['A', 'B']);
    expect(r.docentes[0].porPregunta).toEqual([4, 4]);
    await expect(pdfEvaluacionDocente(r)).resolves.toBeInstanceOf(Buffer);
  });
});
