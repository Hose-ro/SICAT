import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { HorariosService } from '../horarios/horarios.service';
import { UsuariosService } from '../usuarios/usuarios.service';
import { GruposService, seccionDelNombre } from './grupos.service';
import { CorreoCodigosService } from '../common/correo-codigos.service';
import {
  inscribirAlumnosDelGrupo,
  quitarInscripcionesDelGrupo,
} from '../common/inscripciones-grupo';

jest.mock('../common/inscripciones-grupo', () => ({
  inscribirAlumnosDelGrupo: jest
    .fn()
    .mockResolvedValue({ creadas: 0, reactivadas: 0 }),
  quitarInscripcionesDelGrupo: jest.fn().mockResolvedValue(0),
}));

describe('GruposService', () => {
  const grupoFindUnique = jest.fn();
  const grupoFindFirst = jest.fn();
  const grupoUpdate = jest.fn();
  const grupoFindMany = jest.fn();
  const usuarioGroupBy = jest.fn();
  const usuarioFindFirst = jest.fn();
  const usuarioFindUnique = jest.fn();
  const usuarioUpdate = jest.fn();
  const usuarioCreate = jest.fn();
  const usuarioFindMany = jest.fn();
  const usuarioUpdateMany = jest.fn();
  const tokenUpdateMany = jest.fn();
  const tokenCreateMany = jest.fn();
  const transaction = jest.fn();
  const horarioFindMany = jest.fn();
  const inscripcionFindMany = jest.fn();
  const inscripcionDeleteMany = jest.fn();
  const prisma = {
    grupo: {
      findUnique: grupoFindUnique,
      findFirst: grupoFindFirst,
      update: grupoUpdate,
      findMany: grupoFindMany,
    },
    usuario: {
      groupBy: usuarioGroupBy,
      findFirst: usuarioFindFirst,
      findUnique: usuarioFindUnique,
      update: usuarioUpdate,
      create: usuarioCreate,
      findMany: usuarioFindMany,
      updateMany: usuarioUpdateMany,
    },
    authToken: { updateMany: tokenUpdateMany, createMany: tokenCreateMany },
    horarioMateria: { findMany: horarioFindMany },
    inscripcion: {
      findMany: inscripcionFindMany,
      deleteMany: inscripcionDeleteMany,
    },
    $transaction: transaction,
  } as unknown as PrismaService;
  const horarios = {} as unknown as HorariosService;
  const usuariosCreate = jest.fn();
  const usuarios = { create: usuariosCreate } as unknown as UsuariosService;
  const service = new GruposService(prisma, horarios, usuarios);

  beforeEach(() => {
    jest.clearAllMocks();
    grupoFindUnique.mockResolvedValue({ id: 4, nombre: 'ISC-1A' });
    grupoFindFirst.mockResolvedValue(null);
    usuarioFindMany.mockResolvedValue([]);
  });

  const grupoExistente = {
    id: 4,
    nombre: '103A',
    semestre: 1,
    seccion: 'A',
    carreraId: 1,
    periodo: '2026-A',
    modalidad: 'ESCOLARIZADO' as const,
    carrera: { id: 1, nombre: 'ISC', codigo: '06' },
  };

  it('lee la sección del nombre según la convención de cada modalidad', () => {
    expect(seccionDelNombre('103A', 'ESCOLARIZADO')).toBe('A');
    expect(seccionDelNombre('103-A', 'ESCOLARIZADO')).toBe('A');
    expect(seccionDelNombre('103-SB', 'MIXTO')).toBe('B');
    expect(seccionDelNombre('103SB', 'MIXTO')).toBe('B');
    expect(seccionDelNombre('103-B', 'MIXTO')).toBe('B');
    expect(seccionDelNombre('GRUPO NUEVO', 'ESCOLARIZADO')).toBeUndefined();
  });

  it('cambiar la modalidad revisa que la sección esté libre en la nueva', async () => {
    grupoFindUnique.mockResolvedValue(grupoExistente);
    grupoFindFirst.mockResolvedValue({ id: 9, nombre: '103-SA' });

    await expect(
      service.editarGrupo(4, { modalidad: 'MIXTO' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(grupoFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          seccion: 'A',
          modalidad: 'MIXTO',
          id: { not: 4 },
        }),
      }),
    );
    expect(grupoUpdate).not.toHaveBeenCalled();
  });

  it('renombra el grupo con el nombre que escribe el administrador', async () => {
    grupoFindUnique.mockResolvedValue(grupoExistente);
    grupoUpdate.mockResolvedValue({ id: 4, nombre: 'ISC-1A' });

    await service.editarGrupo(4, { nombre: '  isc-1a  ' });

    expect(grupoUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 4 },
        data: { nombre: 'ISC-1A' },
      }),
    );
  });

  it('el periodo es texto libre: se guarda limpio, sin forzar formato', async () => {
    grupoFindUnique.mockResolvedValue(grupoExistente);
    grupoUpdate.mockResolvedValue({ id: 4 });

    await service.editarGrupo(4, { periodo: '  Agosto -  Diciembre 2026 ' });

    expect(grupoUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { periodo: 'Agosto - Diciembre 2026' },
      }),
    );
  });

  it('rechaza un nombre que ya usa otro grupo del mismo periodo', async () => {
    grupoFindUnique.mockResolvedValue(grupoExistente);
    grupoFindFirst.mockResolvedValue({ id: 9, nombre: 'ISC-1A' });

    await expect(
      service.editarGrupo(4, { nombre: 'ISC-1A' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(grupoUpdate).not.toHaveBeenCalled();
  });

  it('borra el grupo con su horario y libera todo lo demás', async () => {
    const contador = (count: number) => jest.fn().mockResolvedValue({ count });
    const tx = {
      usuario: { updateMany: contador(12) },
      horarioMateria: { deleteMany: contador(7) },
      claseSesion: { updateMany: contador(30) },
      tarea: { updateMany: contador(5) },
      calificacionUnidad: { updateMany: contador(60) },
      importacionHorario: { updateMany: contador(2) },
      grupo: {
        delete: jest.fn().mockResolvedValue({ id: 4, nombre: 'ISC-1A' }),
      },
    };
    transaction.mockImplementation((callback: (client: typeof tx) => unknown) =>
      Promise.resolve(callback(tx)),
    );

    await expect(service.eliminarGrupoDefinitivo(4)).resolves.toEqual({
      id: 4,
      nombre: 'ISC-1A',
      horariosEliminados: 7,
      liberados: {
        alumnos: 12,
        sesiones: 30,
        tareas: 5,
        calificaciones: 60,
        importaciones: 2,
      },
    });
    expect(tx.usuario.updateMany).toHaveBeenCalledWith({
      where: { grupoId: 4 },
      data: { grupoId: null },
    });
    expect(tx.horarioMateria.deleteMany).toHaveBeenCalledWith({
      where: { grupoId: 4 },
    });
    // Las calificaciones no se borran: sólo dejan de apuntar al grupo.
    expect(tx.calificacionUnidad.updateMany).toHaveBeenCalledWith({
      where: { grupoId: 4 },
      data: { grupoId: null },
    });
    expect(tx.grupo.delete).toHaveBeenCalledWith({ where: { id: 4 } });
  });

  // ─── Mis grupos (docente) ─────────────────────────────────────────────────

  const grupoDelDocente = { id: 4, nombre: '106A', carreraId: 1, semestre: 1 };

  it('importa la lista al grupo: vincula, crea y reporta a quien ya tiene grupo', async () => {
    grupoFindFirst.mockResolvedValue(grupoDelDocente);
    usuarioFindFirst
      .mockResolvedValueOnce({
        id: 11,
        rol: 'ALUMNO',
        grupoId: null,
        carreraId: 1,
        grupo: null,
      })
      .mockResolvedValueOnce({
        id: 12,
        rol: 'ALUMNO',
        grupoId: 9,
        carreraId: 1,
        grupo: { nombre: '806A' },
      });
    usuarioCreate.mockResolvedValue({ id: 13 });

    const resultado = await service.importarAlumnosAMiGrupo(4, 37, {
      alumnos: [
        { nombre: ' Ana López ', numeroControl: '225q0103' },
        { nombre: 'Beto Ruiz', numeroControl: '225Q0104' },
        { nombre: 'Carla Díaz' },
      ],
    });

    expect(resultado).toEqual({
      creados: 1,
      vinculados: 1,
      yaEnGrupo: 0,
      nombresActualizados: 0,
      quitados: 0,
      errores: [{ nombre: 'Beto Ruiz', motivo: 'Ya está en el grupo 806A' }],
    });
    expect(usuarioUpdate).toHaveBeenCalledWith({
      where: { id: 11 },
      data: { grupoId: 4 },
    });
    // El alumno nuevo hereda carrera y semestre del grupo.
    expect(usuarioCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          nombre: 'Carla Díaz',
          carreraId: 1,
          semestre: 1,
          grupoId: 4,
        }),
      }),
    );
    // Quien entra al grupo queda inscrito en sus materias; el rechazado no.
    expect(inscribirAlumnosDelGrupo).toHaveBeenCalledWith(prisma, 4, {
      alumnoIds: [11, 13],
    });
  });

  it('al quitar a un alumno del grupo también lo saca de sus clases', async () => {
    grupoFindFirst.mockResolvedValue(grupoDelDocente);
    usuarioFindUnique.mockResolvedValue({ id: 11, grupoId: 4 });

    await expect(service.quitarAlumnoDeMiGrupo(4, 37, 11)).resolves.toEqual({
      ok: true,
    });
    expect(usuarioUpdate).toHaveBeenCalledWith({
      where: { id: 11 },
      data: { grupoId: null },
    });
    expect(quitarInscripcionesDelGrupo).toHaveBeenCalledWith(prisma, 4, [11]);
  });

  it('no deja tocar un grupo que no es del docente', async () => {
    grupoFindFirst.mockResolvedValue(null);

    await expect(
      service.agregarAlumnosAMiGrupo(4, 37, [11]),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  describe('alumno externo agregado por el docente', () => {
    const ana = {
      id: 11,
      nombre: 'Ana',
      numeroControl: '225Q0103',
      email: null,
      telefono: null,
      sexo: null,
    };

    beforeEach(() => {
      grupoFindFirst.mockResolvedValue(grupoDelDocente);
      // El docente imparte las materias 7 y 8 en el grupo.
      horarioFindMany.mockResolvedValue([
        { materiaId: 7 },
        { materiaId: 7 },
        { materiaId: 8 },
      ]);
    });

    it('lo inscribe sólo en la materia elegida, sin meterlo al grupo', async () => {
      usuarioFindMany.mockResolvedValue([{ id: 11 }]);
      inscripcionFindMany.mockResolvedValue([]);
      grupoFindFirst
        .mockResolvedValueOnce(grupoDelDocente)
        .mockResolvedValueOnce({
          ...grupoDelDocente,
          docentes: [],
          horarios: [],
          alumnos: [],
        });

      await service.agregarAlumnosAMiGrupo(4, 37, [11], [7]);

      expect(usuarioUpdate).not.toHaveBeenCalled();
      expect(inscribirAlumnosDelGrupo).toHaveBeenCalledWith(prisma, 4, {
        alumnoIds: [11],
        materiaIds: [7],
      });
    });

    it('sin materia elegida usa sólo las del docente, no las de todo el grupo', async () => {
      usuarioFindMany.mockResolvedValue([{ id: 11 }]);
      inscripcionFindMany.mockResolvedValue([]);
      grupoFindFirst
        .mockResolvedValueOnce(grupoDelDocente)
        .mockResolvedValueOnce({
          ...grupoDelDocente,
          docentes: [],
          horarios: [],
          alumnos: [],
        });

      await service.agregarAlumnosAMiGrupo(4, 37, [11]);

      expect(horarioFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { grupoId: 4, docenteId: 37, activo: true },
        }),
      );
      expect(inscribirAlumnosDelGrupo).toHaveBeenCalledWith(prisma, 4, {
        alumnoIds: [11],
        materiaIds: [7, 8],
      });
    });

    it('no deja agregarlo a una materia de otro docente', async () => {
      await expect(
        service.agregarAlumnosAMiGrupo(4, 37, [11], [99]),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(inscribirAlumnosDelGrupo).not.toHaveBeenCalled();
    });

    it('al quitarlo sólo borra sus inscripciones en las materias del docente', async () => {
      usuarioFindUnique.mockResolvedValue({ id: 11, grupoId: 2 });
      inscripcionFindMany.mockResolvedValue([
        { alumno: ana, materia: { id: 7, nombre: 'Cálculo' } },
      ]);

      await expect(service.quitarAlumnoDeMiGrupo(4, 37, 11)).resolves.toEqual({
        ok: true,
      });
      expect(inscripcionDeleteMany).toHaveBeenCalledWith({
        where: expect.objectContaining({
          grupoId: 4,
          materiaId: { in: [7, 8] },
          alumnoId: { in: [11] },
        }) as unknown,
      });
      // Su grupo de origen no se toca.
      expect(usuarioUpdate).not.toHaveBeenCalled();
      expect(quitarInscripcionesDelGrupo).not.toHaveBeenCalled();
    });
  });

  it('no elimina un grupo inexistente', async () => {
    grupoFindUnique.mockResolvedValue(null);

    await expect(service.eliminarGrupoDefinitivo(99)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(transaction).not.toHaveBeenCalled();
  });

  describe('padrón cargado por el admin', () => {
    it('el admin importa a cualquier grupo con la misma regla que el docente', async () => {
      grupoFindUnique.mockResolvedValue({ ...grupoExistente });
      usuarioFindFirst.mockResolvedValue(null);
      usuarioCreate.mockResolvedValue({ id: 21 });

      await expect(
        service.importarAlumnosAGrupo(4, {
          alumnos: [{ nombre: 'Dana Ruiz', numeroControl: '225Q0200' }],
        }),
      ).resolves.toEqual(expect.objectContaining({ creados: 1 }));
      expect(grupoFindFirst).not.toHaveBeenCalled();
      // La cuenta nace sin activar: no trae activadoAt.
      expect(usuarioCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.not.objectContaining({
            activadoAt: expect.anything() as unknown,
          }) as unknown,
        }),
      );
    });

    it('genera un código por alumno pendiente de activar, sin guardar el código en claro', async () => {
      transaction.mockImplementation((fn: (tx: unknown) => unknown) =>
        fn(prisma),
      );
      usuarioFindMany.mockResolvedValue([
        { id: 11, nombre: 'Ana', numeroControl: '225Q0103' },
        { id: 12, nombre: 'Beto', numeroControl: '225Q0104' },
      ]);

      const resultado = await service.generarCodigosActivacion(4);

      expect(usuarioFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { grupoId: 4, rol: 'ALUMNO', activo: true, activadoAt: null },
        }),
      );
      expect(resultado.alumnos.map((a) => a.codigo)).toEqual([
        expect.stringMatching(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/),
        expect.stringMatching(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/),
      ]);
      const guardados = JSON.stringify(tokenCreateMany.mock.calls);
      for (const { codigo } of resultado.alumnos) {
        expect(guardados).not.toContain(codigo);
      }
      // Los códigos anteriores de esos alumnos dejan de servir.
      expect(tokenUpdateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            usuarioId: { in: [11, 12] },
          }) as unknown,
        }),
      );
    });

    it('con "todos" también incluye a quienes ya activaron', async () => {
      transaction.mockImplementation((fn: (tx: unknown) => unknown) =>
        fn(prisma),
      );
      usuarioFindMany.mockResolvedValue([]);
      await service.generarCodigosActivacion(4, true);
      expect(usuarioFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { grupoId: 4, rol: 'ALUMNO', activo: true },
        }),
      );
    });
  });

  describe('comparar la lista al reimportar', () => {
    const miembros = [
      { id: 11, nombre: 'Ana María Pérez López', numeroControl: '22560001' },
      { id: 12, nombre: 'Beto Cruz', numeroControl: '22560002' },
      { id: 13, nombre: 'Caro Díaz', numeroControl: null },
      { id: 14, nombre: 'Dani Paz', numeroControl: '22560004' },
    ];
    const lista = [
      // Mismo alumno con otro orden y sin acentos: no es un cambio.
      { nombre: 'PEREZ LOPEZ ANA MARIA', numeroControl: '22560001' },
      // Mismo número de control con otro nombre: sí cambió.
      { nombre: 'Alberto Cruz Soto', numeroControl: '22560002' },
      // Sin número de control: se reconoce por el nombre dentro del grupo.
      { nombre: 'DÍAZ CARO' },
      { nombre: 'Eva Ríos', numeroControl: '22560005' },
      { nombre: 'Eva Ríos', numeroControl: '22560005' },
    ];

    beforeEach(() => {
      grupoFindFirst.mockResolvedValue({
        id: 4,
        nombre: 'ISC-1A',
        carreraId: 1,
        semestre: 3,
      });
      usuarioFindMany.mockResolvedValue(miembros);
      usuarioFindFirst.mockImplementation(
        ({
          where,
        }: {
          where: { OR: { numeroControl?: { equals: string } }[] };
        }) => {
          const control = where.OR[0]?.numeroControl?.equals;
          const miembro = miembros.find((m) => m.numeroControl === control);
          return Promise.resolve(
            miembro
              ? { ...miembro, rol: 'ALUMNO', grupoId: 4, carreraId: 1 }
              : null,
          );
        },
      );
    });

    it('dice quién es nuevo, a quién le cambió el nombre y quién ya no viene, sin modificar nada', async () => {
      const comparacion = await service.compararImportacionMiGrupo(4, 7, {
        alumnos: lista,
      });

      expect(comparacion.nuevos).toEqual([
        { nombre: 'Eva Ríos', numeroControl: '22560005' },
      ]);
      expect(comparacion.sinCambios).toBe(2);
      expect(comparacion.cambios).toEqual([
        {
          alumnoId: 12,
          numeroControl: '22560002',
          nombreActual: 'Beto Cruz',
          nombreLista: 'Alberto Cruz Soto',
        },
      ]);
      expect(comparacion.ausentes.map((a) => a.id)).toEqual([14]);
      expect(comparacion.errores).toEqual([
        { nombre: 'Eva Ríos', motivo: 'Repetido en la lista' },
      ]);
      expect(usuarioCreate).not.toHaveBeenCalled();
      expect(usuarioUpdate).not.toHaveBeenCalled();
      expect(usuarioUpdateMany).not.toHaveBeenCalled();
    });

    it('al importar sólo quita a los ausentes y corrige nombres si se pide', async () => {
      usuarioCreate.mockResolvedValue({ id: 30 });

      const sinOpciones = await service.importarAlumnosAMiGrupo(4, 7, {
        alumnos: lista,
      });
      expect(sinOpciones).toEqual(
        expect.objectContaining({ creados: 1, yaEnGrupo: 3, quitados: 0 }),
      );
      expect(usuarioUpdateMany).not.toHaveBeenCalled();
      expect(usuarioUpdate).not.toHaveBeenCalled();

      jest.clearAllMocks();
      usuarioFindMany.mockResolvedValue(miembros);
      usuarioCreate.mockResolvedValue({ id: 30 });
      grupoFindFirst.mockResolvedValue({
        id: 4,
        nombre: 'ISC-1A',
        carreraId: 1,
        semestre: 3,
      });
      const conOpciones = await service.importarAlumnosAMiGrupo(4, 7, {
        alumnos: lista,
        quitarAusentes: true,
        actualizarNombres: true,
      });
      expect(conOpciones).toEqual(
        expect.objectContaining({ quitados: 1, nombresActualizados: 1 }),
      );
      expect(usuarioUpdate).toHaveBeenCalledWith({
        where: { id: 12 },
        data: { nombre: 'Alberto Cruz Soto' },
      });
      expect(usuarioUpdateMany).toHaveBeenCalledWith({
        where: { id: { in: [14] }, grupoId: 4 },
        data: { grupoId: null },
      });
      expect(quitarInscripcionesDelGrupo).toHaveBeenCalledWith(prisma, 4, [14]);
    });
  });

  describe('entrega de códigos', () => {
    const correo = {
      disponible: jest.fn(),
      destinoValido: jest.fn(),
      enviarCodigo: jest.fn(),
      dominio: 'itsco.edu.mx',
    };
    const conCorreo = new GruposService(
      prisma,
      horarios,
      usuarios,
      correo as unknown as CorreoCodigosService,
    );

    beforeEach(() => {
      transaction.mockImplementation((fn: (tx: unknown) => unknown) =>
        fn(prisma),
      );
      correo.disponible.mockReturnValue(true);
      correo.destinoValido.mockImplementation((email?: string | null) =>
        email?.endsWith('@itsco.edu.mx') ? email : null,
      );
      correo.enviarCodigo.mockResolvedValue(true);
    });

    it('el docente sólo genera códigos de su grupo y sólo a quienes no han activado', async () => {
      grupoFindFirst.mockResolvedValue({
        id: 4,
        nombre: 'ISC-1A',
        carreraId: 1,
        semestre: 1,
      });
      usuarioFindMany.mockResolvedValue([
        { id: 11, nombre: 'Ana', numeroControl: '225Q0103', email: null },
      ]);

      const resultado = await conCorreo.generarCodigosDeMiGrupo(4, 7);

      expect(grupoFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 4 }) as unknown,
        }),
      );
      expect(usuarioFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { grupoId: 4, rol: 'ALUMNO', activo: true, activadoAt: null },
        }),
      );
      expect(resultado.entrega).toBe('PERSONA');
      expect(resultado.alumnos[0].codigo).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      expect(correo.enviarCodigo).not.toHaveBeenCalled();
    });

    it('el alumno que crea el docente nace sin activar y con su código, sin contraseña conocida', async () => {
      grupoFindFirst.mockResolvedValue({
        id: 4,
        nombre: 'ISC-1A',
        carreraId: 1,
        semestre: 3,
      });
      usuariosCreate.mockResolvedValue({
        id: 30,
        nombre: 'Eva Ríos',
        numeroControl: '22560030',
        email: 'eva@itsco.edu.mx',
      });

      const resultado = await conCorreo.crearAlumnoEnMiGrupo(4, 7, {
        nombre: 'Eva Ríos',
        numeroControl: '22560030',
        email: 'eva@itsco.edu.mx',
      });

      const [datos] = usuariosCreate.mock.calls[0] as [
        { password: string; carreraId: number; semestre: number },
      ];
      expect(datos.password).toMatch(/^[0-9a-f]{48}$/);
      expect(datos).toEqual(
        expect.objectContaining({ carreraId: 1, semestre: 3 }),
      );
      expect(usuarioUpdate).toHaveBeenCalledWith({
        where: { id: 30 },
        data: { grupoId: 4, activadoAt: null },
      });
      expect(resultado.entrega).toBe('PERSONA');
      expect(resultado.alumnos).toEqual([
        expect.objectContaining({
          id: 30,
          codigo: expect.stringMatching(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/) as unknown,
        }),
      ]);
      expect(correo.enviarCodigo).not.toHaveBeenCalled();
    });

    it('si el docente lo pide, el código del alumno nuevo se va a su correo', async () => {
      grupoFindFirst.mockResolvedValue({
        id: 4,
        nombre: 'ISC-1A',
        carreraId: 1,
        semestre: 3,
      });
      usuariosCreate.mockResolvedValue({
        id: 30,
        nombre: 'Eva Ríos',
        numeroControl: '22560030',
        email: 'eva@itsco.edu.mx',
      });

      const resultado = await conCorreo.crearAlumnoEnMiGrupo(4, 7, {
        nombre: 'Eva Ríos',
        numeroControl: '22560030',
        email: 'eva@itsco.edu.mx',
        entrega: 'CORREO',
      });

      expect(correo.enviarCodigo).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'eva@itsco.edu.mx' }),
      );
      expect(resultado).toEqual(
        expect.objectContaining({
          entrega: 'CORREO',
          enviados: 1,
          alumnos: [],
        }),
      );
    });

    it('por correo sin configurar no crea la cuenta', async () => {
      grupoFindFirst.mockResolvedValue({
        id: 4,
        nombre: 'ISC-1A',
        carreraId: 1,
        semestre: 3,
      });
      correo.disponible.mockReturnValue(false);
      await expect(
        conCorreo.crearAlumnoEnMiGrupo(4, 7, {
          nombre: 'Eva Ríos',
          numeroControl: '22560030',
          entrega: 'CORREO',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(usuariosCreate).not.toHaveBeenCalled();
    });

    it('rechaza el grupo que no es del docente', async () => {
      grupoFindFirst.mockResolvedValue(null);
      await expect(conCorreo.generarCodigosDeMiGrupo(4, 7)).rejects.toThrow(
        NotFoundException,
      );
      expect(tokenCreateMany).not.toHaveBeenCalled();
    });

    it('por correo envía a quien tiene correo institucional y devuelve sólo los que van en persona', async () => {
      usuarioFindMany.mockResolvedValue([
        {
          id: 11,
          nombre: 'Ana',
          numeroControl: 'A1',
          email: 'ana@itsco.edu.mx',
        },
        {
          id: 12,
          nombre: 'Beto',
          numeroControl: 'B2',
          email: 'beto@gmail.com',
        },
        {
          id: 13,
          nombre: 'Caro',
          numeroControl: 'C3',
          email: 'caro@itsco.edu.mx',
        },
      ]);
      correo.enviarCodigo.mockImplementation(({ email }: { email: string }) =>
        Promise.resolve(email !== 'caro@itsco.edu.mx'),
      );

      const resultado = await conCorreo.generarCodigosActivacion(
        4,
        false,
        'CORREO',
      );

      expect(correo.enviarCodigo).toHaveBeenCalledTimes(2);
      expect(correo.enviarCodigo).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'ana@itsco.edu.mx',
          numeroControl: 'A1',
          codigo: expect.stringMatching(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/) as unknown,
        }),
      );
      expect(resultado.entrega).toBe('CORREO');
      expect(resultado.enviados).toBe(1);
      expect(resultado.alumnos.map((a) => [a.id, a.motivo])).toEqual([
        [12, 'SIN_CORREO'],
        [13, 'ENVIO_FALLIDO'],
      ]);
      expect(resultado.alumnos.every((a) => a.codigo)).toBe(true);
    });

    it('sin correo configurado no genera nada y pide entregarlos en persona', async () => {
      correo.disponible.mockReturnValue(false);
      await expect(
        conCorreo.generarCodigosActivacion(4, false, 'CORREO'),
      ).rejects.toThrow(BadRequestException);
      expect(tokenCreateMany).not.toHaveBeenCalled();
      expect(conCorreo.opcionesEntregaCodigos()).toEqual({
        correo: false,
        dominio: 'itsco.edu.mx',
      });
      expect(service.opcionesEntregaCodigos()).toEqual({
        correo: false,
        dominio: null,
      });
    });
  });

  it('dice cuántos alumnos de cada grupo faltan por activar su cuenta', async () => {
    grupoFindMany.mockResolvedValue([
      { id: 4, nombre: '806A', _count: { alumnos: 3, materias: 5 } },
      { id: 5, nombre: '806B', _count: { alumnos: 2, materias: 5 } },
    ]);
    usuarioGroupBy.mockResolvedValue([{ grupoId: 4, _count: { _all: 2 } }]);

    const grupos = await service.listarGrupos({});

    expect(usuarioGroupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        by: ['grupoId'],
        where: expect.objectContaining({
          grupoId: { in: [4, 5] },
          activadoAt: null,
          activo: true,
        }) as unknown,
      }),
    );
    expect(grupos.map((grupo) => grupo.alumnosSinActivar)).toEqual([2, 0]);
  });

  it('no consulta activaciones si no hay grupos', async () => {
    grupoFindMany.mockResolvedValue([]);

    await expect(service.listarGrupos({})).resolves.toEqual([]);
    expect(usuarioGroupBy).not.toHaveBeenCalled();
  });
});
