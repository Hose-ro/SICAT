import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import {
  fijarPeriodoVigente,
  getCurrentAcademicPeriod,
} from '../common/periodo.util';
import { CicloPeriodoService, resumenActa } from './ciclo-periodo.service';

const ADMIN = { id: 1, rol: 'ADMIN' as const };
const DOCENTE = { id: 5, rol: 'DOCENTE' as const };
const JEFE = { id: 8, rol: 'JEFE_CARRERA' as const };
const ALUMNO = { id: 10, rol: 'ALUMNO' as const };

const grupoBase = {
  seccion: 'A',
  carreraId: 1,
  modalidad: 'ESCOLARIZADO',
  periodo: '2026-B',
  createdAt: new Date(2026, 7, 1),
};

function crearPrisma() {
  const prisma = {
    periodoEscolar: {
      findFirst: jest.fn().mockResolvedValue({ clave: '2026-B' }),
      findUnique: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      upsert: jest.fn().mockResolvedValue({}),
    },
    grupo: {
      findMany: jest.fn().mockResolvedValue([
        { id: 1, nombre: '306A', semestre: 3, ...grupoBase },
        { id: 2, nombre: '1206A', semestre: 12, ...grupoBase },
      ]),
      updateMany: jest.fn().mockResolvedValue({ count: 2 }),
      create: jest.fn().mockResolvedValue({ id: 50 }),
    },
    usuario: {
      findMany: jest.fn().mockResolvedValue([
        { id: 10, semestre: 3, grupoId: 1 },
        { id: 11, semestre: 3, grupoId: 1 },
        { id: 12, semestre: 12, grupoId: 2 },
        { id: 13, semestre: 6, grupoId: null },
      ]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    horarioMateria: {
      findMany: jest.fn().mockResolvedValue([
        { id: 100, grupoId: 1, materiaId: 30, docenteId: 5 },
        { id: 101, grupoId: null, materiaId: 31, docenteId: 6 },
      ]),
      updateMany: jest.fn().mockResolvedValue({ count: 2 }),
      count: jest.fn().mockResolvedValue(0),
    },
    materia: {
      findMany: jest.fn().mockResolvedValue([
        { id: 30, docenteId: 5 },
        { id: 32, docenteId: 7 },
      ]),
      updateMany: jest.fn().mockResolvedValue({ count: 2 }),
      update: jest.fn(),
      count: jest.fn().mockResolvedValue(2),
    },
    inscripcion: {
      findMany: jest.fn().mockResolvedValue([]),
      groupBy: jest.fn().mockResolvedValue([]),
    },
    cierreCurso: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn(),
    },
    asistencia: { findMany: jest.fn().mockResolvedValue([]) },
    periodoAcademico: { findMany: jest.fn().mockResolvedValue([]) },
    jefeCarreraAsignacion: {
      findMany: jest.fn().mockResolvedValue([{ carreraId: 1 }]),
    },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) =>
    fn(prisma),
  );
  return prisma;
}

describe('CicloPeriodoService', () => {
  let prisma: ReturnType<typeof crearPrisma>;
  let service: CicloPeriodoService;

  beforeEach(() => {
    prisma = crearPrisma();
    service = new CicloPeriodoService(prisma as never);
  });

  afterEach(() => fijarPeriodoVigente(null));

  it('toma el periodo abierto de la base como el periodo en curso', async () => {
    prisma.periodoEscolar.findFirst.mockResolvedValue({ clave: '2025-B' });

    await expect(service.cargarVigente()).resolves.toBe('2025-B');
    expect(getCurrentAcademicPeriod(new Date(2026, 9, 1))).toBe('2025-B');
  });

  describe('cerrar', () => {
    it('no cierra un periodo que no es el que está en curso', async () => {
      await expect(
        service.cerrar(ADMIN, { clave: '2026-A', copiarGrupos: true }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('no cierra dos veces el mismo periodo', async () => {
      prisma.periodoEscolar.findUnique.mockResolvedValue({ estado: 'CERRADO' });

      await expect(
        service.cerrar(ADMIN, { clave: '2026-B', copiarGrupos: true }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.grupo.updateMany).not.toHaveBeenCalled();
    });

    it('archiva, copia, promueve y abre el siguiente', async () => {
      const resultado = await service.cerrar(ADMIN, {
        clave: '2026-B',
        copiarGrupos: true,
      });

      // Grupos y horarios archivados, sin borrar nada.
      expect(prisma.grupo.updateMany).toHaveBeenCalledWith({
        where: { id: { in: [1, 2] } },
        data: { activo: false },
      });
      expect(prisma.horarioMateria.updateMany).toHaveBeenCalledWith({
        where: { id: { in: [100, 101] } },
        data: { activo: false, periodoArchivado: '2026-B' },
      });
      // Sin horarios vivos, las materias se quedan sin titular.
      expect(prisma.materia.updateMany).toHaveBeenCalledWith({
        where: { id: { in: [30, 32] } },
        data: { docenteId: null },
      });
      // 3°A se copia como 4°A del nuevo periodo; 12° no se copia.
      expect(prisma.grupo.create).toHaveBeenCalledTimes(1);
      expect(prisma.grupo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            nombre: '406A',
            semestre: 4,
            seccion: 'A',
            periodo: '2027-A',
          }),
        }),
      );
      // Los de 3°A pasan juntos a la copia; el de 12° queda sin grupo.
      expect(prisma.usuario.updateMany).toHaveBeenCalledWith({
        where: { id: { in: [10, 11] } },
        data: { semestre: 4, grupoId: 50 },
      });
      expect(prisma.usuario.updateMany).toHaveBeenCalledWith({
        where: { id: { in: [12] } },
        data: { semestre: 12, grupoId: null },
      });
      expect(prisma.usuario.updateMany).toHaveBeenCalledWith({
        where: { id: { in: [13] } },
        data: { semestre: 7 },
      });
      expect(prisma.periodoEscolar.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { clave: '2026-B' },
          create: expect.objectContaining({
            estado: 'CERRADO',
            cerradoPorId: 1,
          }),
        }),
      );
      expect(prisma.periodoEscolar.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { clave: '2027-A' },
          create: expect.objectContaining({ estado: 'ABIERTO' }),
        }),
      );
      expect(resultado).toMatchObject({
        cerrado: '2026-B',
        abierto: '2027-A',
        gruposArchivados: 2,
        gruposCopiados: 1,
        horariosArchivados: 2,
        materiasSinTitular: 2,
      });
      expect(getCurrentAcademicPeriod()).toBe('2027-A');
    });

    it('sin copias todos los alumnos quedan sin grupo', async () => {
      await service.cerrar(ADMIN, { clave: '2026-B', copiarGrupos: false });

      expect(prisma.grupo.create).not.toHaveBeenCalled();
      expect(prisma.usuario.updateMany).toHaveBeenCalledWith({
        where: { id: { in: [10, 11] } },
        data: { semestre: 4, grupoId: null },
      });
    });

    it('conserva los horarios de grupos ya creados para el siguiente', async () => {
      prisma.grupo.findMany.mockResolvedValue([
        { id: 1, nombre: '306A', semestre: 3, ...grupoBase },
        {
          id: 9,
          nombre: '406A',
          semestre: 4,
          ...grupoBase,
          periodo: '2027-A',
        },
      ]);
      prisma.horarioMateria.findMany.mockResolvedValue([
        { id: 100, grupoId: 1, materiaId: 30, docenteId: 5 },
        { id: 200, grupoId: 9, materiaId: 32, docenteId: 9 },
      ]);

      await service.cerrar(ADMIN, { clave: '2026-B', copiarGrupos: true });

      expect(prisma.horarioMateria.updateMany).toHaveBeenCalledWith({
        where: { id: { in: [100] } },
        data: { activo: false, periodoArchivado: '2026-B' },
      });
      // El 4°A ya existía: se reutiliza en lugar de duplicarlo.
      expect(prisma.grupo.create).not.toHaveBeenCalled();
      expect(prisma.usuario.updateMany).toHaveBeenCalledWith({
        where: { id: { in: [10, 11] } },
        data: { semestre: 4, grupoId: 9 },
      });
      // La materia 32 sigue con horario vivo: su titular es ese docente.
      expect(prisma.materia.update).toHaveBeenCalledWith({
        where: { id: 32 },
        data: { docenteId: 9 },
      });
    });
  });

  describe('vistaPrevia', () => {
    it('cuenta lo que cambia y avisa de los cursos sin acta', async () => {
      prisma.inscripcion.groupBy.mockResolvedValue([
        { materiaId: 30, grupoId: 1, _count: { _all: 25 } },
        { materiaId: 31, grupoId: 1, _count: { _all: 25 } },
      ]);
      prisma.cierreCurso.findMany.mockImplementation(
        (args: { select: Record<string, unknown> }) =>
          Promise.resolve(
            args.select.concentrado
              ? [
                  {
                    concentrado: {
                      alumnos: [
                        { alumno: { id: 10 }, estado: 'NO_ACREDITADO' },
                        { alumno: { id: 11 }, estado: 'ACREDITADO' },
                      ],
                    },
                  },
                ]
              : [{ materiaId: 30, grupoId: 1 }],
          ),
      );
      prisma.materia.findMany.mockResolvedValue([{ id: 31, nombre: 'Redes' }]);
      prisma.grupo.findMany
        .mockResolvedValueOnce([
          {
            id: 1,
            nombre: '306A',
            semestre: 3,
            ...grupoBase,
            carrera: { nombre: 'Sistemas', codigo: 'ISC' },
          },
        ])
        .mockResolvedValueOnce([{ id: 1, nombre: '306A' }]);

      const vista = await service.vistaPrevia(new Date(2026, 10, 11));

      expect(vista).toMatchObject({
        clave: '2026-B',
        siguiente: '2027-A',
        etiquetaSiguiente: 'Enero–junio 2027',
        grupos: [
          {
            id: 1,
            alumnos: 2,
            copia: { nombre: '406A', semestre: 4, existente: false },
          },
        ],
        horarios: { archivar: 2, conservar: 0 },
        alumnos: { conNoAcreditadas: 1, sinGrupo: 1 },
        cursos: {
          total: 2,
          sinActa: 1,
          pendientes: [{ materia: 'Redes', grupo: '306A', alumnos: 25 }],
        },
      });
    });
  });

  describe('consulta de periodos anteriores', () => {
    beforeEach(() => {
      fijarPeriodoVigente('2027-A');
      prisma.horarioMateria.findMany.mockResolvedValue([]);
    });

    it('no sirve para el periodo en curso ni claves inválidas', async () => {
      await expect(service.detalle(ALUMNO, '2027-A')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(service.detalle(ALUMNO, 'otoño')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('al alumno le da su resultado del acta y su asistencia', async () => {
      prisma.inscripcion.findMany.mockResolvedValue([
        {
          materia: { id: 30, nombre: 'Cálculo', clave: 'ACF-0901' },
          grupo: { id: 1, nombre: '306A' },
        },
      ]);
      prisma.cierreCurso.findMany.mockResolvedValue([
        {
          materiaId: 30,
          grupoId: 1,
          grupo: { nombre: '306A' },
          concentrado: {
            docente: 'Ana Pérez',
            alumnos: [
              {
                alumno: { id: 10 },
                estado: 'ACREDITADO',
                final: 88,
                nivel: 'NOTABLE',
              },
            ],
          },
        },
      ]);
      prisma.asistencia.findMany.mockResolvedValue([
        { estado: 'ASISTENCIA', claseSesion: { materiaId: 30 } },
        { estado: 'RETARDO', claseSesion: { materiaId: 30 } },
        { estado: 'FALTA', claseSesion: { materiaId: 30 } },
        { estado: 'JUSTIFICADA', claseSesion: { materiaId: 30 } },
      ]);

      const detalle = await service.detalle(ALUMNO, '2026-b');

      expect(detalle).toMatchObject({
        clave: '2026-B',
        materias: [
          {
            materia: { nombre: 'Cálculo' },
            docente: 'Ana Pérez',
            resultado: { estado: 'ACREDITADO', final: 88, nivel: 'NOTABLE' },
            asistencia: { clases: 4, faltas: 1, porcentaje: 75 },
          },
        ],
      });
    });

    it('al docente sólo le muestra sus cursos', async () => {
      await service.detalle(DOCENTE, '2026-B');

      expect(prisma.horarioMateria.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            periodoArchivado: '2026-B',
            docenteId: 5,
          }),
        }),
      );
    });

    it('a la jefatura la acota a sus carreras', async () => {
      await service.detalle(JEFE, '2026-B');

      expect(prisma.horarioMateria.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            grupo: { carreraId: { in: [1] } },
          }),
        }),
      );
    });

    it('un docente no abre el acta de un curso que no dio', async () => {
      prisma.cierreCurso.findUnique.mockResolvedValue({
        docenteId: 99,
        concentrado: {},
        grupo: { carreraId: 1 },
      });

      await expect(
        service.acta(DOCENTE, '2026-B', 30, 1),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('la jefatura no abre actas de otra carrera', async () => {
      prisma.cierreCurso.findUnique.mockResolvedValue({
        docenteId: 5,
        concentrado: {},
        grupo: { carreraId: 4 },
      });

      await expect(service.acta(JEFE, '2026-B', 30, 1)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  it('resume el acta con acreditados y promedio', () => {
    expect(
      resumenActa({
        alumnos: [
          { estado: 'ACREDITADO', final: 90 },
          { estado: 'ACREDITADO', final: 75 },
          { estado: 'NO_ACREDITADO', final: null },
        ],
      }),
    ).toEqual({
      alumnos: 3,
      acreditados: 2,
      noAcreditados: 1,
      pendientes: 0,
      promedio: 82.5,
    });
  });
});
