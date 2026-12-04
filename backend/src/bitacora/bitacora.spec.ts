import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AsistenciasService } from '../asistencias/asistencias.service';
import { ClasesService } from '../clases/clases.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { PeriodosService } from '../periodos/periodos.service';
import { PrismaService } from '../prisma.service';
import {
  cambios,
  contextoUnidad,
  fotoAjustes,
  registrarAjustes,
} from './bitacora';
import { BitacoraService } from './bitacora.service';

describe('bitácora: cambios()', () => {
  const base = { entidad: 'CALIFICACION' as const, alumnoId: 1 };
  const campos = ['calificacionManual', 'puntosExtra', 'segundaNoPresento'];

  it('alta: sólo los campos con valor', () => {
    expect(
      cambios(
        base,
        null,
        { calificacionManual: 90, puntosExtra: null, segundaNoPresento: false },
        campos,
      ),
    ).toEqual([
      { ...base, campo: 'calificacionManual', antes: null, despues: '90' },
    ]);
  });

  it('cambio: sólo lo que cambió; undefined es que no se tocó', () => {
    expect(
      cambios(
        base,
        { calificacionManual: 90, puntosExtra: 5, segundaNoPresento: false },
        {
          calificacionManual: 90,
          puntosExtra: undefined,
          segundaNoPresento: true,
        },
        campos,
      ),
    ).toEqual([
      { ...base, campo: 'segundaNoPresento', antes: null, despues: 'true' },
    ]);
  });

  it('borrado: los valores que se pierden', () => {
    expect(
      cambios(base, { calificacionManual: 70, puntosExtra: 3 }, null, campos),
    ).toEqual([
      { ...base, campo: 'calificacionManual', antes: '70', despues: null },
      { ...base, campo: 'puntosExtra', antes: '3', despues: null },
    ]);
  });

  it('contexto de la unidad sin repetir "Unidad n"', () => {
    expect(contextoUnidad({ orden: 2, nombre: 'Modelado' })).toBe(
      'Unidad 2: Modelado',
    );
    expect(contextoUnidad({ orden: 1, nombre: 'Unidad 1' })).toBe('Unidad 1');
    expect(contextoUnidad({ orden: 3, nombre: 'Unidad 3. Grafos' })).toBe(
      'Unidad 3. Grafos',
    );
  });
});

describe('bitácora: ajustes por unidad', () => {
  it('deja un renglón por porcentaje o meta que cambió, entró o salió', async () => {
    const fila = (unidad: string, criterio: string, peso: number) => ({
      peso,
      meta: null,
      unidad: { orden: 1, nombre: unidad },
      categoria: { nombre: criterio },
    });
    const findMany = jest
      .fn()
      .mockResolvedValueOnce([
        fila('Unidad 1', 'Tareas', 60),
        fila('Unidad 1', 'Examen', 40),
      ])
      .mockResolvedValueOnce([
        fila('Unidad 1', 'Tareas', 50),
        fila('Unidad 1', 'Proyecto', 50),
      ]);
    const createMany = jest.fn();
    const tx = {
      categoriaPesoUnidad: { findMany },
      bitacoraCambio: { createMany },
    } as unknown as Prisma.TransactionClient;

    const antes = await fotoAjustes(tx, 12, 3);
    await registrarAjustes(tx, antes, {
      materiaId: 12,
      grupoId: 3,
      usuarioId: 9,
    });

    const base = {
      entidad: 'AJUSTE_UNIDAD',
      materiaId: 12,
      grupoId: 3,
      usuarioId: 9,
      campo: 'peso',
    };
    expect(createMany).toHaveBeenCalledWith({
      data: [
        { ...base, contexto: 'Unidad 1 · Tareas', antes: '60', despues: '50' },
        { ...base, contexto: 'Unidad 1 · Examen', antes: '40', despues: null },
        {
          ...base,
          contexto: 'Unidad 1 · Proyecto',
          antes: null,
          despues: '50',
        },
      ],
    });
  });
});

describe('bitácora: asistencias fuera de pasar lista', () => {
  const createMany = jest.fn();
  const fecha = new Date('2026-12-03T16:00:00Z');

  beforeEach(() => jest.clearAllMocks());

  it('la falta automática al finalizar la clase deja su renglón', async () => {
    const asistenciaCreateMany = jest.fn();
    const prisma = {
      claseSesion: {
        findUnique: jest.fn().mockResolvedValue({
          id: 10,
          docenteId: 9,
          materiaId: 12,
          grupoId: 3,
          activa: true,
          fecha,
        }),
        update: jest.fn().mockResolvedValue({
          fueFueraDeHorario: true,
          materia: { id: 12, nombre: 'Redes' },
        }),
      },
      asistencia: {
        findMany: jest.fn().mockResolvedValue([{ alumnoId: 50 }]),
        createMany: asistenciaCreateMany,
      },
      bitacoraCambio: { createMany },
      $transaction: (ops: unknown[]) => Promise.all(ops),
    } as unknown as PrismaService;
    const service = new ClasesService(
      prisma,
      {} as NotificacionesService,
      {} as PeriodosService,
    );
    jest
      .spyOn(service as never, 'obtenerAlumnoIdsFormales')
      .mockResolvedValue([50, 51] as never);

    await service.finalizar(10, 9);

    expect(asistenciaCreateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [expect.objectContaining({ alumnoId: 51, estado: 'FALTA' })],
      }),
    );
    expect(createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          entidad: 'ASISTENCIA',
          alumnoId: 51,
          materiaId: 12,
          grupoId: 3,
          usuarioId: 9,
          campo: 'estado',
          antes: null,
          despues: 'FALTA',
          motivo: 'Falta automática al finalizar la clase',
        }),
      ],
    });
  });

  it('la corrección de una asistencia guarda el antes y el después', async () => {
    const update = jest.fn().mockResolvedValue({ id: 70 });
    const prisma = {
      asistencia: {
        findUnique: jest.fn().mockResolvedValue({
          id: 70,
          alumnoId: 50,
          estado: 'FALTA',
          observacion: null,
          claseSesion: {
            id: 10,
            docenteId: 9,
            fecha,
            horarioMateriaId: null,
            materiaId: 12,
            grupoId: 3,
          },
        }),
        update,
      },
      bitacoraCambio: { createMany },
      $transaction: (ops: unknown[]) => Promise.all(ops),
    } as unknown as PrismaService;
    const service = new AsistenciasService(
      prisma,
      {} as NotificacionesService,
      {} as PeriodosService,
    );
    jest
      .spyOn(service as never, 'validarNoSuspendida')
      .mockResolvedValue(undefined as never);

    await expect(
      service.actualizarAsistencia(70, { id: 9, rol: 'DOCENTE' }, {
        estado: 'RETARDO',
        observacion: 'Llegó tarde',
      } as never),
    ).resolves.toEqual({ id: 70 });

    const base = {
      entidad: 'ASISTENCIA',
      registroId: 70,
      alumnoId: 50,
      materiaId: 12,
      grupoId: 3,
      usuarioId: 9,
    };
    expect(createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          ...base,
          campo: 'estado',
          antes: 'FALTA',
          despues: 'RETARDO',
        }),
        expect.objectContaining({
          ...base,
          campo: 'observacion',
          antes: null,
          despues: 'Llegó tarde',
        }),
      ],
    });
  });
});

describe('BitacoraService.historialAlumno', () => {
  const findMany = jest.fn();
  const materiaCount = jest.fn();
  const horarioCount = jest.fn();
  const asignacionCount = jest.fn();
  const prisma = {
    usuario: {
      findFirst: jest.fn().mockResolvedValue({
        id: 50,
        nombre: 'Ana',
        numeroControl: '23Q0104',
        carreraId: 2,
      }),
      findMany: jest.fn().mockResolvedValue([{ id: 9, nombre: 'Mtra. Ruiz' }]),
    },
    materia: {
      findUnique: jest.fn().mockResolvedValue({ carreraId: 2 }),
      findMany: jest.fn().mockResolvedValue([{ id: 12, nombre: 'Redes' }]),
      count: materiaCount,
    },
    horarioMateria: { count: horarioCount },
    jefeCarreraAsignacion: { count: asignacionCount },
    bitacoraCambio: { findMany },
  } as unknown as PrismaService;
  const service = new BitacoraService(prisma);

  beforeEach(() => {
    jest.clearAllMocks();
    // asegurarAccesoMateria: existe (sin docenteId) / asignación directa (con docenteId)
    materiaCount.mockImplementation(
      ({ where }: { where: { docenteId?: number } }) =>
        Promise.resolve('docenteId' in where ? 0 : 1),
    );
    findMany.mockResolvedValue([
      {
        id: 1,
        fecha: new Date(),
        entidad: 'ASISTENCIA',
        materiaId: 12,
        contexto: 'Clase del 03/12/2026',
        campo: 'estado',
        antes: 'FALTA',
        despues: 'JUSTIFICADA',
        usuarioId: 9,
        motivo: 'Justificante aceptado',
      },
    ]);
  });

  it('el docente necesita la materia y que la imparta', async () => {
    await expect(
      service.historialAlumno({ id: 9, rol: 'DOCENTE' }, 50),
    ).rejects.toBeInstanceOf(BadRequestException);
    horarioCount.mockResolvedValue(0);
    await expect(
      service.historialAlumno({ id: 9, rol: 'DOCENTE' }, 50, {
        materiaId: 12,
        grupoId: 3,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('el docente ve los cambios del alumno y los ajustes de su grupo, con textos', async () => {
    horarioCount.mockResolvedValue(1);
    const historial = await service.historialAlumno(
      { id: 9, rol: 'DOCENTE' },
      50,
      { materiaId: 12, grupoId: 3 },
    );
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { alumnoId: 50, materiaId: 12 },
            {
              alumnoId: null,
              entidad: 'AJUSTE_UNIDAD',
              materiaId: 12,
              grupoId: 3,
            },
          ],
        },
      }),
    );
    expect(historial.cambios[0]).toMatchObject({
      accion: 'Cambio',
      campo: 'Asistencia',
      antes: 'Falta',
      despues: 'Justificada',
      usuario: 'Mtra. Ruiz',
      materia: 'Redes',
    });
  });

  it('la jefatura sólo ve alumnos de sus carreras; el alumno, nada', async () => {
    asignacionCount.mockResolvedValue(0);
    await expect(
      service.historialAlumno({ id: 3, rol: 'JEFE_CARRERA' }, 50),
    ).rejects.toBeInstanceOf(ForbiddenException);
    asignacionCount.mockResolvedValue(1);
    await expect(
      service.historialAlumno({ id: 3, rol: 'JEFE_CARRERA' }, 50),
    ).resolves.toMatchObject({ alumno: { id: 50 } });
    await expect(
      service.historialAlumno({ id: 50, rol: 'ALUMNO' }, 50),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
