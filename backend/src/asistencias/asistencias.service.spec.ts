import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { AsistenciasService } from './asistencias.service';
import { PeriodosService } from '../periodos/periodos.service';

describe('AsistenciasService filtros de historial', () => {
  const materiaFindMany = jest.fn();
  const materiaFindUnique = jest.fn();
  const grupoFindMany = jest.fn();
  const reticulaMateriaFindMany = jest.fn();
  const claseSesionFindMany = jest.fn();
  const horarioFindMany = jest.fn();
  const listarSuspensionesDeDocentes = jest.fn();
  const prisma = {
    materia: {
      findMany: materiaFindMany,
      findUnique: materiaFindUnique,
    },
    grupo: { findMany: grupoFindMany },
    reticulaMateria: { findMany: reticulaMateriaFindMany },
    claseSesion: { findMany: claseSesionFindMany },
    horarioMateria: { findMany: horarioFindMany },
  } as unknown as PrismaService;
  const notificaciones = {} as unknown as NotificacionesService;
  const periodos = {
    listarSuspensionesDeDocentes,
    clasesJustificadas: jest.fn().mockResolvedValue([]),
  } as unknown as PeriodosService;
  const service = new AsistenciasService(prisma, notificaciones, periodos);

  const materia = {
    id: 12,
    nombre: 'Programación Web',
    clave: 'SCC-1010',
  };
  const gruposCandidatos = [
    {
      id: 4,
      nombre: 'ISC-3A',
      semestre: 3,
      carreraId: 1,
      periodo: '2026-B',
    },
    {
      id: 7,
      nombre: 'ISC-5A',
      semestre: 5,
      carreraId: 1,
      periodo: '2026-B',
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    materiaFindMany.mockResolvedValue([materia]);
    materiaFindUnique.mockResolvedValue({
      id: materia.id,
      clave: materia.clave,
      unidades: [{ id: 2, nombre: 'Unidad 1', orden: 1 }],
    });
    grupoFindMany.mockResolvedValue(gruposCandidatos);
    reticulaMateriaFindMany.mockResolvedValue([{ carreraId: 1, semestre: 3 }]);
    claseSesionFindMany.mockResolvedValue([
      { fecha: new Date(2026, 8, 2, 8, 0) },
      { fecha: new Date(2026, 8, 2, 9, 0) },
      { fecha: new Date(2026, 8, 4, 8, 0) },
    ]);
    horarioFindMany.mockResolvedValue([]);
    listarSuspensionesDeDocentes.mockResolvedValue([]);
  });

  it('ofrece sólo grupos del semestre de retícula impartidos por el docente', async () => {
    const result = await service.obtenerFiltrosDisponibles(
      { id: 31, rol: 'DOCENTE' },
      { materiaId: materia.id },
    );

    expect(grupoFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          activo: true,
          materias: { some: { id: materia.id } },
          horarios: {
            some: {
              materiaId: materia.id,
              activo: true,
              docenteId: 31,
            },
          },
        },
      }),
    );
    expect(reticulaMateriaFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          clave: materia.clave,
          activo: true,
        }) as Record<string, unknown>,
      }),
    );
    expect(result.grupos).toEqual([gruposCandidatos[0]]);
  });

  it('marca una sola vez cada día en que el docente impartió la materia', async () => {
    const result = await service.obtenerFiltrosDisponibles(
      { id: 31, rol: 'DOCENTE' },
      { materiaId: materia.id },
    );

    expect(claseSesionFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { materiaId: materia.id, docenteId: 31 },
      }),
    );
    expect(result.fechasClase).toEqual(['2026-09-02', '2026-09-04']);
  });

  it('rechaza un grupo que no sea compatible con materia, retícula y docente', async () => {
    await expect(
      service.obtenerFiltrosDisponibles(
        { id: 31, rol: 'DOCENTE' },
        { materiaId: materia.id, grupoId: 7 },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(claseSesionFindMany).not.toHaveBeenCalled();
  });
});

describe('AsistenciasService.obtenerAsistenciasAlumno (IDOR)', () => {
  const usuarioFindUnique = jest.fn();
  const materiaCount = jest.fn();
  const horarioMateriaCount = jest.fn();
  const horarioMateriaFindMany = jest.fn();
  const listarSuspensionesDeDocentes = jest.fn();
  const claseSesionFindMany = jest.fn();
  const asistenciaFindMany = jest.fn();
  const prisma = {
    usuario: { findUnique: usuarioFindUnique },
    materia: { count: materiaCount },
    horarioMateria: {
      count: horarioMateriaCount,
      findMany: horarioMateriaFindMany,
    },
    claseSesion: { findMany: claseSesionFindMany },
    asistencia: { findMany: asistenciaFindMany },
  } as unknown as PrismaService;
  const notificaciones = {} as unknown as NotificacionesService;
  const periodos = {
    listarSuspensionesDeDocentes,
    clasesJustificadas: jest.fn().mockResolvedValue([]),
  } as unknown as PeriodosService;
  const service = new AsistenciasService(prisma, notificaciones, periodos);

  const alumnoId = 50;
  const materiaId = 12;
  const docenteId = 31;

  beforeEach(() => {
    jest.clearAllMocks();
    usuarioFindUnique.mockResolvedValue({ grupoId: 4 });
    claseSesionFindMany.mockResolvedValue([]);
    asistenciaFindMany.mockResolvedValue([]);
    horarioMateriaFindMany.mockResolvedValue([]);
    listarSuspensionesDeDocentes.mockResolvedValue([]);
  });

  it('rechaza a un DOCENTE que no imparte la materia del alumno', async () => {
    materiaCount.mockResolvedValue(0);
    horarioMateriaCount.mockResolvedValue(0);

    await expect(
      service.obtenerAsistenciasAlumno(alumnoId, materiaId, {
        id: docenteId,
        rol: 'DOCENTE',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(claseSesionFindMany).not.toHaveBeenCalled();
    expect(asistenciaFindMany).not.toHaveBeenCalled();
  });

  it('permite a un DOCENTE que sí imparte la materia (asignación directa)', async () => {
    materiaCount.mockResolvedValue(1);
    horarioMateriaCount.mockResolvedValue(0);

    await expect(
      service.obtenerAsistenciasAlumno(alumnoId, materiaId, {
        id: docenteId,
        rol: 'DOCENTE',
      }),
    ).resolves.not.toThrow();

    expect(claseSesionFindMany).toHaveBeenCalled();
  });

  it('permite a un DOCENTE que imparte la materia sólo por horario activo', async () => {
    materiaCount.mockResolvedValue(0);
    horarioMateriaCount.mockResolvedValue(1);

    await expect(
      service.obtenerAsistenciasAlumno(alumnoId, materiaId, {
        id: docenteId,
        rol: 'DOCENTE',
      }),
    ).resolves.not.toThrow();

    expect(claseSesionFindMany).toHaveBeenCalled();
  });

  it('no restringe a un ADMIN aunque no imparta la materia', async () => {
    await expect(
      service.obtenerAsistenciasAlumno(alumnoId, materiaId, {
        id: 1,
        rol: 'ADMIN',
      }),
    ).resolves.not.toThrow();

    expect(materiaCount).not.toHaveBeenCalled();
    expect(claseSesionFindMany).toHaveBeenCalled();
  });

  it('no restringe la consulta de un ALUMNO sobre sus propias asistencias', async () => {
    await expect(
      service.obtenerAsistenciasAlumno(alumnoId, materiaId, {
        id: alumnoId,
        rol: 'ALUMNO',
      }),
    ).resolves.not.toThrow();

    expect(materiaCount).not.toHaveBeenCalled();
    expect(claseSesionFindMany).toHaveBeenCalled();
  });

  it('muestra al alumno el motivo del día sin clases sin asignarle una falta', async () => {
    horarioMateriaFindMany.mockResolvedValue([
      {
        docenteId: 31,
        dias: 'viernes',
        grupo: { id: 4, nombre: '103A', periodo: '2026-A' },
      },
    ]);
    listarSuspensionesDeDocentes.mockResolvedValue([
      {
        id: 'institucional-1',
        docenteId: 31,
        fecha: '2026-09-18',
        motivo: 'Día festivo',
        institucional: true,
      },
    ]);

    const items = await service.obtenerAsistenciasAlumno(alumnoId, materiaId, {
      id: alumnoId,
      rol: 'ALUMNO',
    });
    expect(items).toEqual([
      expect.objectContaining({
        suspendida: true,
        suspensionMotivo: 'Día festivo',
        estado: null,
      }),
    ]);
  });
});

describe('AsistenciasService rangos de día, semana y mes', () => {
  const claseSesionFindMany = jest.fn();
  const asistenciaFindMany = jest.fn();
  const horarioFindMany = jest.fn();
  const listarSuspensionesDeDocentes = jest.fn();
  const prisma = {
    claseSesion: { findMany: claseSesionFindMany },
    asistencia: { findMany: asistenciaFindMany },
    horarioMateria: { findMany: horarioFindMany },
  } as unknown as PrismaService;
  const service = new AsistenciasService(
    prisma,
    {} as unknown as NotificacionesService,
    {
      listarSuspensionesDeDocentes,
      clasesJustificadas: jest.fn().mockResolvedValue([]),
    } as unknown as PeriodosService,
  );
  const docente = { id: 9, rol: 'DOCENTE' } as never;

  const whereDeLaConsulta = () =>
    (claseSesionFindMany.mock.calls[0][0] as { where: Record<string, never> })
      .where;

  beforeEach(() => {
    jest.clearAllMocks();
    claseSesionFindMany.mockResolvedValue([]);
    asistenciaFindMany.mockResolvedValue([]);
    horarioFindMany.mockResolvedValue([]);
    listarSuspensionesDeDocentes.mockResolvedValue([]);
  });

  it('acota el día en hora local, sin correrse al día anterior', async () => {
    await service.obtenerHistorial(docente, { fecha: '2026-09-08' });

    const { fecha } = whereDeLaConsulta() as unknown as {
      fecha: { gte: Date; lte: Date };
    };
    expect(fecha.gte).toEqual(new Date(2026, 8, 8, 0, 0, 0, 0));
    expect(fecha.lte).toEqual(new Date(2026, 8, 8, 23, 59, 59, 999));
  });

  it('resuelve la semana del lunes elegido, no la anterior', async () => {
    await service.obtenerHistorial(docente, { semana: '2026-09-07' });

    expect(whereDeLaConsulta()).toMatchObject({ semanaClave: '2026-09-07' });
  });

  it('acota el mes completo', async () => {
    await service.obtenerHistorial(docente, { mes: '2026-09' });

    const { fecha } = whereDeLaConsulta() as unknown as {
      fecha: { gte: Date; lte: Date };
    };
    expect(fecha.gte).toEqual(new Date(2026, 8, 1, 0, 0, 0, 0));
    expect(fecha.lte).toEqual(new Date(2026, 8, 30, 23, 59, 59, 999));
  });

  it('acota febrero de un año bisiesto hasta el día 29', async () => {
    await service.obtenerHistorial(docente, { mes: '2028-02' });

    const { fecha } = whereDeLaConsulta() as unknown as {
      fecha: { gte: Date; lte: Date };
    };
    expect(fecha.lte).toEqual(new Date(2028, 1, 29, 23, 59, 59, 999));
  });

  it('da prioridad al día sobre la semana y el mes', async () => {
    await service.obtenerHistorial(docente, {
      fecha: '2026-09-08',
      semana: '2026-09-07',
      mes: '2026-09',
    });

    expect(whereDeLaConsulta()).not.toHaveProperty('semanaClave');
    const { fecha } = whereDeLaConsulta() as unknown as {
      fecha: { gte: Date; lte: Date };
    };
    expect(fecha.gte).toEqual(new Date(2026, 8, 8, 0, 0, 0, 0));
  });

  it('rechaza un mes con formato inválido', async () => {
    await expect(
      service.obtenerHistorial(docente, { mes: '2026-13' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.obtenerHistorial(docente, { mes: 'septiembre' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('sin filtros de fecha no acota el rango', async () => {
    await service.obtenerHistorial(docente, { materiaId: 12 });

    const where = whereDeLaConsulta();
    expect(where).not.toHaveProperty('fecha');
    expect(where).not.toHaveProperty('semanaClave');
  });
});

describe('AsistenciasService días sin clases', () => {
  const claseSesionFindMany = jest.fn();
  const claseSesionFindUnique = jest.fn();
  const listarSuspensionesDeDocentes = jest.fn();
  const obtenerSuspension = jest.fn();
  const horarioFindMany = jest.fn();
  const prisma = {
    claseSesion: {
      findMany: claseSesionFindMany,
      findUnique: claseSesionFindUnique,
    },
    horarioMateria: { findMany: horarioFindMany },
  } as unknown as PrismaService;
  const periodos = {
    listarSuspensionesDeDocentes,
    clasesJustificadas: jest.fn().mockResolvedValue([]),
    obtenerSuspension,
  } as unknown as PeriodosService;
  const service = new AsistenciasService(
    prisma,
    {} as NotificacionesService,
    periodos,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    claseSesionFindMany.mockResolvedValue([]);
    listarSuspensionesDeDocentes.mockResolvedValue([
      {
        id: 'docente-4',
        docenteId: 9,
        fecha: '2026-09-18',
        motivo: 'Día festivo',
        institucional: false,
      },
    ]);
    horarioFindMany.mockResolvedValue([
      {
        id: 5,
        docenteId: 9,
        materiaId: 12,
        grupoId: 3,
        dias: 'viernes',
        materia: { id: 12, nombre: 'Matemáticas', clave: 'MAT' },
        grupo: { id: 3, nombre: '103A', periodo: '2026-A' },
        docente: { id: 9, nombre: 'Docente' },
        aula: { id: 2, nombre: 'A1' },
      },
    ]);
    claseSesionFindUnique.mockResolvedValue({
      id: 10,
      docenteId: 9,
      fecha: new Date(2026, 8, 18, 8),
      grupo: { id: 3, nombre: '103A' },
    });
    obtenerSuspension.mockResolvedValue({
      id: 4,
      fecha: '2026-09-18',
      motivo: 'Día festivo',
      institucional: false,
    });
  });

  it('muestra el motivo en el historial sin contar faltas ni asistencias', async () => {
    const historial = await service.obtenerHistorial(
      { id: 9, rol: 'DOCENTE' },
      {},
    );
    expect(historial.items).toEqual([
      expect.objectContaining({
        suspendida: true,
        suspensionMotivo: 'Día festivo',
        materia: expect.objectContaining({ id: 12 }),
      }),
    ]);
    expect(historial.estadisticas.faltas).toBe(0);
    // Mediodía del plantel: con el servidor en UTC, la medianoche se veía en
    // el navegador de México como el día anterior.
    expect(historial.items[0].fecha.toISOString()).toBe(
      '2026-09-18T18:00:00.000Z',
    );
  });

  it('impide pasar lista en una sesión de un día suspendido', async () => {
    await expect(
      service.pasarLista(
        { id: 9, rol: 'DOCENTE' },
        {
          claseSesionId: 10,
          registros: [],
        },
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('AsistenciasService clase justificada por reunión con sesión', () => {
  const claseSesionFindMany = jest.fn();
  const claseSesionFindUnique = jest.fn();
  const horarioFindMany = jest.fn();
  const usuarioFindUnique = jest.fn();
  const usuarioFindMany = jest.fn();
  const inscripcionFindMany = jest.fn();
  const asistenciaFindMany = jest.fn();
  const asistenciaUpsert = jest.fn();
  const asistenciaCreate = jest.fn();
  const obtenerSuspension = jest.fn();
  const obtenerSuspensionDeClase = jest.fn();
  const clasesJustificadas = jest.fn();
  const bitacora = jest.fn();
  const prisma = {
    bitacoraCambio: { createMany: bitacora },
    $transaction: (ops: unknown[]) => Promise.all(ops),
    claseSesion: {
      findMany: claseSesionFindMany,
      findUnique: claseSesionFindUnique,
    },
    horarioMateria: { findMany: horarioFindMany },
    usuario: { findUnique: usuarioFindUnique, findMany: usuarioFindMany },
    inscripcion: { findMany: inscripcionFindMany },
    asistencia: {
      findMany: asistenciaFindMany,
      upsert: asistenciaUpsert,
      create: asistenciaCreate,
    },
  } as unknown as PrismaService;
  const periodos = {
    listarSuspensionesDeDocentes: jest.fn().mockResolvedValue([]),
    clasesJustificadas,
    obtenerSuspension,
    obtenerSuspensionDeClase,
  } as unknown as PeriodosService;
  const service = new AsistenciasService(
    prisma,
    {} as NotificacionesService,
    periodos,
  );

  const sesion = {
    id: 10,
    docenteId: 9,
    materiaId: 12,
    grupoId: 3,
    horarioMateriaId: 5,
    activa: false,
    fueFueraDeHorario: false,
    registroAtrasado: true,
    fecha: new Date(2026, 8, 18, 8),
    semanaClave: '2026-09-14',
    unidad: 1,
    unidadId: 7,
    grupo: { id: 3, nombre: '103A' },
    unidadRef: { id: 7, nombre: 'Unidad 1', orden: 1 },
    materia: { id: 12, nombre: 'Matemáticas', clave: 'MAT' },
    docente: { id: 9, nombre: 'Docente' },
    horarioMateria: null,
    asistencias: [],
  };
  const horario = {
    id: 5,
    docenteId: 9,
    materiaId: 12,
    grupoId: 3,
    dias: 'viernes',
    materia: { id: 12, nombre: 'Matemáticas', clave: 'MAT' },
    grupo: { id: 3, nombre: '103A', periodo: '2026-A' },
    docente: { id: 9, nombre: 'Docente' },
    aula: { id: 2, nombre: 'A1' },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    claseSesionFindUnique.mockResolvedValue(sesion);
    claseSesionFindMany.mockResolvedValue([sesion]);
    horarioFindMany.mockResolvedValue([horario]);
    usuarioFindUnique.mockResolvedValue({ grupoId: 3 });
    usuarioFindMany.mockResolvedValue([{ id: 50 }]);
    inscripcionFindMany.mockResolvedValue([]);
    asistenciaFindMany.mockResolvedValue([]);
    asistenciaUpsert.mockResolvedValue({});
    clasesJustificadas.mockResolvedValue([
      {
        id: 1,
        docenteId: 9,
        horarioId: 5,
        reunionId: 40,
        fecha: '2026-09-18',
        motivo: 'Reunión de academia',
      },
    ]);
    obtenerSuspension.mockResolvedValue(null);
    obtenerSuspensionDeClase.mockResolvedValue({
      id: 1,
      fecha: '2026-09-18',
      motivo: 'Reunión de academia',
      institucional: false,
    });
  });

  it('permite pasar lista cuando la sesión ya existe', async () => {
    const resultado = await service.pasarLista(
      { id: 9, rol: 'DOCENTE' },
      {
        claseSesionId: 10,
        registros: [{ alumnoId: 50, estado: 'ASISTENCIA' as never }],
      },
    );

    expect(resultado.asistencias).toBe(1);
    expect(asistenciaUpsert).toHaveBeenCalledTimes(1);
  });

  it('la falta por omisión no pisa la marca que el alumno hizo con código', async () => {
    usuarioFindMany.mockResolvedValue([{ id: 50 }, { id: 51 }]);
    asistenciaFindMany.mockResolvedValue([
      { alumnoId: 50, estado: 'ASISTENCIA', observacion: null },
    ]);

    const resultado = await service.pasarLista(
      { id: 9, rol: 'DOCENTE' },
      {
        claseSesionId: 10,
        registros: [
          { alumnoId: 50, estado: 'FALTA', siNoHayMarca: true },
          { alumnoId: 51, estado: 'FALTA', siNoHayMarca: true },
        ],
      },
    );

    expect(resultado.registros).toEqual([
      { alumnoId: 50, estado: 'ASISTENCIA' },
      { alumnoId: 51, estado: 'FALTA' },
    ]);
    expect(asistenciaCreate).toHaveBeenCalledTimes(1);
    expect(asistenciaUpsert).not.toHaveBeenCalled();
    // Sólo la falta nueva deja renglón; la marca del alumno no cambió.
    expect(bitacora).toHaveBeenCalledTimes(1);
    expect(bitacora).toHaveBeenCalledWith({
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
        }),
      ],
    });
  });

  it('la corrección explícita del docente sí reemplaza la marca; sin cambio no reescribe', async () => {
    usuarioFindMany.mockResolvedValue([{ id: 50 }, { id: 51 }]);
    asistenciaFindMany.mockResolvedValue([
      { id: 80, alumnoId: 50, estado: 'ASISTENCIA', observacion: null },
      { id: 81, alumnoId: 51, estado: 'ASISTENCIA', observacion: null },
    ]);

    const resultado = await service.pasarLista(
      { id: 9, rol: 'DOCENTE' },
      {
        claseSesionId: 10,
        registros: [
          { alumnoId: 50, estado: 'RETARDO' },
          { alumnoId: 51, estado: 'ASISTENCIA' },
        ],
      },
    );

    expect(resultado.retardos).toBe(1);
    expect(asistenciaUpsert).toHaveBeenCalledTimes(1);
    expect(asistenciaUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({ estado: 'RETARDO' }),
      }),
    );
    expect(bitacora).toHaveBeenCalledTimes(1);
    expect(bitacora).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          entidad: 'ASISTENCIA',
          registroId: 80,
          alumnoId: 50,
          antes: 'ASISTENCIA',
          despues: 'RETARDO',
        }),
      ],
    });
  });

  it('un festivo sigue bloqueando aunque la sesión exista', async () => {
    obtenerSuspension.mockResolvedValue({
      id: 2,
      fecha: '2026-09-18',
      motivo: 'Día festivo',
      institucional: true,
    });

    await expect(
      service.pasarLista(
        { id: 9, rol: 'DOCENTE' },
        { claseSesionId: 10, registros: [] },
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('el historial muestra la sesión y no el "sin clases"', async () => {
    const historial = await service.obtenerHistorial(
      { id: 9, rol: 'DOCENTE' },
      {},
    );

    expect(historial.items).toEqual([
      expect.objectContaining({ id: 10, registroAtrasado: true }),
    ]);
    expect(historial.items.some((item) => item.suspendida)).toBe(false);
  });

  it('el alumno ve la sesión y no el día sin clases', async () => {
    const items = await service.obtenerAsistenciasAlumno(50, 12, {
      id: 50,
      rol: 'ALUMNO',
    });

    expect(items).toEqual([expect.objectContaining({ sesionId: 10 })]);
    expect(items.some((item) => item.suspendida)).toBe(false);
  });

  it('sin sesión, la clase justificada sigue apareciendo sin clases', async () => {
    claseSesionFindMany.mockResolvedValue([]);

    const historial = await service.obtenerHistorial(
      { id: 9, rol: 'DOCENTE' },
      {},
    );

    expect(historial.items).toEqual([
      expect.objectContaining({
        suspendida: true,
        suspensionMotivo: 'Reunión de academia',
      }),
    ]);
  });
});
