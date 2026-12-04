import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { SupervisionService } from '../jefes-carrera/supervision.service';
import { PrismaService } from '../prisma.service';
import { TutoriasService } from './tutorias.service';

describe('TutoriasService', () => {
  const grupo = {
    id: 3,
    nombre: '5A',
    periodo: '2026-B',
    carreraId: 1,
    tutorId: 9,
    carrera: { nombre: 'Sistemas' },
    tutor: { id: 9, nombre: 'Mtra. Ruiz' },
  };
  const grupoUpdate = jest.fn();
  const sesionCreate = jest.fn();
  const sesionDeleteMany = jest.fn();
  const usuarioCount = jest.fn();
  const usuarioFindMany = jest.fn();
  const asignacionCount = jest.fn();
  const prisma = {
    grupo: {
      findUnique: jest.fn().mockResolvedValue(grupo),
      update: grupoUpdate,
    },
    usuario: { count: usuarioCount, findMany: usuarioFindMany },
    jefeCarreraAsignacion: { count: asignacionCount },
    sesionTutoria: {
      create: sesionCreate,
      deleteMany: sesionDeleteMany,
      findMany: jest.fn().mockResolvedValue([]),
    },
    horarioMateria: {
      findMany: jest
        .fn()
        .mockResolvedValue([{ materiaId: 12 }, { materiaId: 13 }]),
    },
  } as unknown as PrismaService;
  const reporte = jest.fn();
  const service = new TutoriasService(prisma, {
    reporte,
  } as unknown as SupervisionService);

  beforeEach(() => jest.clearAllMocks());

  it('la jefatura de la carrera asigna al tutor; un docente u otra jefatura no', async () => {
    usuarioCount.mockResolvedValue(1);
    asignacionCount.mockResolvedValue(1);
    await service.asignarTutor({ id: 2, rol: 'JEFE_CARRERA' }, 3, 10);
    expect(grupoUpdate).toHaveBeenCalledWith({
      where: { id: 3 },
      data: { tutorId: 10 },
    });
    await expect(
      service.asignarTutor({ id: 9, rol: 'DOCENTE' }, 3, 10),
    ).rejects.toBeInstanceOf(ForbiddenException);
    asignacionCount.mockResolvedValue(0);
    await expect(
      service.asignarTutor({ id: 5, rol: 'JEFE_CARRERA' }, 3, 10),
    ).rejects.toBeInstanceOf(ForbiddenException);
    usuarioCount.mockResolvedValue(0);
    await expect(
      service.asignarTutor({ id: 1, rol: 'ADMIN' }, 3, 77),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('sólo el tutor registra sesiones, con alumnos que existen', async () => {
    await expect(
      service.registrarSesion(10, 3, { fecha: '2026-11-20', tema: 'Hábitos' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    usuarioFindMany.mockResolvedValue([{ id: 50 }]);
    await expect(
      service.registrarSesion(9, 3, {
        fecha: '2026-11-20',
        tema: 'Hábitos',
        alumnoIds: [50, 51],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await service.registrarSesion(9, 3, {
      fecha: '2026-11-20',
      tema: ' Hábitos de estudio ',
      notas: '',
      alumnoIds: [50, 50],
    });
    expect(sesionCreate).toHaveBeenCalledWith({
      data: {
        grupoId: 3,
        tutorId: 9,
        fecha: new Date('2026-11-20T00:00:00Z'),
        tema: 'Hábitos de estudio',
        notas: null,
        alumnoIds: [50],
      },
    });
  });

  it('el tutor sólo borra sus propias sesiones', async () => {
    sesionDeleteMany.mockResolvedValue({ count: 0 });
    await expect(service.borrarSesion(9, 4)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(sesionDeleteMany).toHaveBeenCalledWith({
      where: { id: 4, tutorId: 9 },
    });
  });

  it('el riesgo junta los motivos de cada materia del grupo', async () => {
    const fila = (id: number, motivos: string[]) => ({
      alumno: { id, nombre: id === 50 ? 'Ana' : 'Beto' },
      motivos,
    });
    reporte
      .mockResolvedValueOnce({
        materia: { nombre: 'Redes' },
        rows: [fila(50, ['FALTAS']), fila(51, [])],
      })
      .mockResolvedValueOnce({
        materia: { nombre: 'Cálculo' },
        rows: [fila(50, ['CALIFICACION_BAJA', 'FALTAS'])],
      });
    await expect(service.riesgo({ id: 9, rol: 'DOCENTE' }, 3)).resolves.toEqual(
      [
        {
          id: 50,
          nombre: 'Ana',
          motivos: ['FALTAS', 'CALIFICACION_BAJA'],
          materias: ['Redes', 'Cálculo'],
        },
      ],
    );
    expect(reporte).toHaveBeenCalledWith(
      9,
      expect.objectContaining({ carreraId: 1 }),
      12,
      3,
    );
  });
});
