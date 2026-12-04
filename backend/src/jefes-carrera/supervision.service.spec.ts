import { getCurrentAcademicPeriod } from '../common/periodo.util';
import { SupervisionService } from './supervision.service';

describe('SupervisionService - catálogos de jefatura', () => {
  const materia = {
    id: 10,
    nombre: 'Redes',
    clave: 'ISC-10',
    semestre: 7,
    docente: { id: 4, nombre: 'Docente', email: null, activo: true },
    unidades: [],
    grupos: [
      {
        id: 20,
        nombre: '706-A',
        semestre: 7,
        modalidad: 'ESCOLARIZADO',
        periodo: '2026-A',
        carreraId: 1,
      },
    ],
    horarios: [
      {
        id: 30,
        grupoId: 20,
        docenteId: 4,
        docente: { id: 4, nombre: 'Docente', email: null },
      },
    ],
    _count: { horarios: 1 },
  };

  function crearServicio() {
    const prisma = {
      carrera: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 1, nombre: 'Sistemas', codigo: 'ISC' }]),
      },
      materia: { findMany: jest.fn().mockResolvedValue([materia]) },
      grupo: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 20,
            periodo: 'Agosto-Diciembre 2026',
            createdAt: new Date('2026-08-01T12:00:00Z'),
          },
        ]),
      },
      periodoEscolar: {
        findMany: jest.fn().mockResolvedValue([{ clave: '2025-B' }]),
      },
      horarioMateria: { count: jest.fn().mockResolvedValue(0) },
    };
    return {
      prisma,
      service: new SupervisionService(prisma as never, {} as never),
    };
  }

  it('consulta todos los grupos activos de la carrera para el catálogo', async () => {
    const { prisma, service } = crearServicio();

    const ofertas = await (service as any).ofertas(1);

    expect(prisma.materia.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          carreraId: 1,
          grupos: { some: { carreraId: 1, activo: true } },
        },
        include: expect.objectContaining({
          grupos: expect.objectContaining({
            where: { carreraId: 1, activo: true },
          }),
          horarios: expect.objectContaining({
            where: {
              activo: true,
              docente: { activo: true },
              grupo: { carreraId: 1, activo: true },
            },
          }),
        }),
      }),
    );
    expect(ofertas).toHaveLength(1);
    expect(ofertas[0].docentes).toEqual([
      expect.objectContaining({ id: 4, nombre: 'Docente' }),
    ]);
  });

  it('un titular desactivado deja la oferta sin docente', async () => {
    const { prisma, service } = crearServicio();
    prisma.materia.findMany.mockResolvedValue([
      {
        ...materia,
        docente: { ...materia.docente, id: 5, activo: false },
        horarios: [],
        _count: { horarios: 0 },
      },
    ]);

    const ofertas = await (service as any).ofertas(1);

    expect(ofertas[0].docentes).toEqual([]);
  });

  it('el titular no se asigna a grupos de la materia donde no tiene horario', async () => {
    const { prisma, service } = crearServicio();
    const mixto = {
      ...materia.grupos[0],
      id: 21,
      nombre: '706-SA',
      modalidad: 'MIXTO',
    };
    prisma.materia.findMany.mockResolvedValue([
      { ...materia, grupos: [...materia.grupos, mixto] },
    ]);

    const ofertas = await (service as any).ofertas(1);

    expect(ofertas.find((o: any) => o.grupo.id === 20).docentes).toEqual([
      expect.objectContaining({ id: 4 }),
    ]);
    expect(ofertas.find((o: any) => o.grupo.id === 21).docentes).toEqual([]);
  });

  it('sin horarios, el titular cubre todos los grupos de la materia', async () => {
    const { prisma, service } = crearServicio();
    const mixto = {
      ...materia.grupos[0],
      id: 21,
      nombre: '706-SA',
      modalidad: 'MIXTO',
    };
    prisma.materia.findMany.mockResolvedValue([
      {
        ...materia,
        grupos: [...materia.grupos, mixto],
        horarios: [],
        _count: { horarios: 0 },
      },
    ]);

    const ofertas = await (service as any).ofertas(1);

    expect(ofertas.map((o: any) => o.docentes.map((d: any) => d.id))).toEqual([
      [4],
      [4],
    ]);
  });

  it('incluye etiquetas institucionales equivalentes en el periodo de supervisión', async () => {
    const { prisma, service } = crearServicio();

    const grupos = await (service as any).gruposDelPeriodo(1, '2026-B');
    await (service as any).ofertas(
      1,
      grupos.map((grupo: { id: number }) => grupo.id),
    );

    expect(prisma.materia.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          carreraId: 1,
          grupos: {
            // Los ids ya vienen filtrados por vigencia del periodo.
            some: { carreraId: 1, id: { in: [20] } },
          },
        },
      }),
    );
  });

  it('un ciclo anterior incluye grupos dados de baja después', async () => {
    const { prisma, service } = crearServicio();
    const privado = service as unknown as {
      gruposDelPeriodo: (
        carreraId: number,
        periodo: string,
      ) => Promise<unknown>;
    };

    await privado.gruposDelPeriodo(1, '2020-A');
    expect(prisma.grupo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { carreraId: 1 } }),
    );

    await privado.gruposDelPeriodo(1, getCurrentAcademicPeriod());
    expect(prisma.grupo.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { carreraId: 1, activo: true } }),
    );
  });

  it('ofrece en el selector los ciclos detectados desde etiquetas libres', async () => {
    const { service } = crearServicio();

    const contexto = await service.contexto(9);

    expect(contexto.periodos).toContain('2026-B');
    expect(contexto.periodos).not.toContain('Agosto-Diciembre 2026');
  });

  it('ofrece también los periodos que cerró administración', async () => {
    const { service } = crearServicio();

    const contexto = await service.contexto(9);

    expect(contexto.periodos).toContain('2025-B');
  });

  it('en un periodo sin «Cierre de periodo» cuenta los horarios activos y archivados', async () => {
    const { prisma, service } = crearServicio();

    await (service as any).ofertas(1, [20], '2020-A');

    const consulta = prisma.materia.findMany.mock.calls[0][0];
    expect(consulta.include.horarios.where).toMatchObject({
      OR: [{ activo: true }, { periodoArchivado: '2020-A' }],
    });
  });

  it('en un periodo cerrado con «Cierre de periodo» sólo cuenta sus horarios archivados', async () => {
    const { prisma, service } = crearServicio();
    prisma.horarioMateria.count.mockResolvedValue(3);

    await (
      service as unknown as { ofertas: (...a: unknown[]) => Promise<unknown> }
    ).ofertas(1, [20], '2020-A');

    const [[consulta]] = prisma.materia.findMany.mock.calls as [
      [{ include: { horarios: { where: object } } }],
    ];
    const where = consulta.include.horarios.where;
    expect(where).toMatchObject({ periodoArchivado: '2020-A' });
    expect(where).not.toHaveProperty('OR');
  });

  it('la búsqueda encuentra alumnos de otra carrera inscritos en sus materias, con su grupo', async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        id: 7,
        nombre: 'Luis',
        grupo: { id: 90, nombre: 'IGE-3A' },
        inscripcionesAlumno: [
          {
            estado: 'ACEPTADA',
            grupoId: 20,
            grupo: { id: 20, nombre: 'ISC-3A' },
          },
        ],
      },
    ]);
    const prisma = {
      jefeCarreraAsignacion: {
        findFirst: jest.fn().mockResolvedValue({ id: 1 }),
      },
      usuario: { findMany },
    };
    const service = new SupervisionService(prisma as never, {} as never);

    const [alumno] = await service.buscarAlumnos(
      9,
      { carreraId: 1, periodo: '2026-B' } as never,
      'Lu',
    );

    const [[consulta]] = findMany.mock.calls as [[{ where: { OR: unknown } }]];
    expect(consulta.where.OR).toEqual([
      { carreraId: 1 },
      {
        inscripcionesAlumno: {
          some: expect.objectContaining({
            materia: { carreraId: 1 },
          }) as unknown,
        },
      },
    ]);
    expect(alumno).toMatchObject({
      grupoInscrito: { id: 20, nombre: 'ISC-3A' },
      inscripcionMateria: null,
    });
  });
});
