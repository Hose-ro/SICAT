import { registrarBorrados } from '../bitacora/bitacora';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, TipoNotificacion } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import {
  ActorMateria,
  asegurarAccesoMateria,
  asegurarCarreraDeJefe,
  esDocenteDeMateria,
  gruposPropios,
  materiasActivasDelDocenteWhere,
  materiasDelDocenteWhere,
} from '../common/materia-ownership';
import { estadoSegunFechas, unidadesIniciales } from '../common/unidades.util';
import { docenteVigente, usuarioActivo } from '../common/usuarios-activos';
import { ActualizarUnidadesDto } from './dto/actualizar-unidades.dto';
import { CreateMateriaDto } from './dto/create-materia.dto';
import { UpdateMateriaDto } from './dto/update-materia.dto';
import { NotificacionesService } from '../notificaciones/notificaciones.service';

/** Un docente desactivado no figura como titular: la materia queda sin docente. */
function conTitularVigente<T extends { docente: { activo: boolean } | null }>(
  materia: T,
) {
  return { ...materia, docente: docenteVigente(materia.docente) };
}

@Injectable()
export class MateriasService {
  constructor(
    private prisma: PrismaService,
    private notificaciones: NotificacionesService,
  ) {}

  async create(
    dto: CreateMateriaDto,
    actor?: { id: number; rol: string },
    docenteId?: number | null,
  ) {
    if (actor?.rol === 'JEFE_CARRERA') {
      await asegurarCarreraDeJefe(this.prisma, actor.id, dto.carreraId);
      const existente = await this.prisma.materia.count({
        where: {
          clave: dto.clave.trim().toUpperCase(),
          carreraId: dto.carreraId,
        },
      });
      if (existente) {
        throw new ConflictException(
          'Ya existe una materia con esa clave en la carrera',
        );
      }
    }
    const materia = await this.prisma.materia.create({
      data: {
        nombre: dto.nombre,
        clave:
          actor?.rol === 'JEFE_CARRERA'
            ? dto.clave.trim().toUpperCase()
            : dto.clave,
        descripcion: dto.descripcion,
        horaInicio: dto.horaInicio ?? '',
        horaFin: dto.horaFin ?? '',
        dias: dto.dias ?? '',
        numUnidades: dto.numUnidades,
        docenteId: docenteId ?? null,
        carreraId: dto.carreraId ?? null,
        semestre: dto.semestre ?? null,
        unidades: { create: unidadesIniciales(dto.numUnidades) },
      },
    });

    if (actor?.rol === 'DOCENTE') {
      await this.notificaciones.crearParaAdmins({
        tipo: TipoNotificacion.MATERIA_CREADA,
        titulo: 'Nueva materia creada',
        mensaje: `Se creó la materia ${materia.nombre}.`,
        referenciaId: materia.id,
        referenciaTipo: 'Materia',
      });
    }

    return this.findOne(materia.id);
  }

  async findAll(carreraId?: number, semestre?: number, docenteId?: number) {
    const materias = await this.prisma.materia.findMany({
      where: {
        ...(carreraId && { carreraId }),
        ...(semestre && { semestre }),
        // Un docente imparte la materia por asignación directa o porque tiene
        // un horario activo en ella (una misma materia puede repartirse entre
        // varios docentes por grupo).
        ...(docenteId ? materiasDelDocenteWhere(docenteId) : {}),
      },
      include: {
        docente: {
          select: {
            id: true,
            activo: true,
            nombre: true,
            email: true,
            academias: { select: { id: true, nombre: true } },
          },
        },
        carrera: { select: { id: true, nombre: true } },
        grupos: {
          select: {
            id: true,
            nombre: true,
            semestre: true,
            seccion: true,
            periodo: true,
          },
        },
        _count: { select: { inscripciones: true } },
      },
      orderBy: { nombre: 'asc' },
    });
    return materias.map(conTitularVigente);
  }

  async findForAlumno(alumnoId: number) {
    const alumno = await this.prisma.usuario.findUnique({
      where: { id: alumnoId },
      select: { carreraId: true, semestre: true, grupoId: true },
    });

    // If alumno is assigned to a grupo, return that grupo's materias
    if (alumno?.grupoId) {
      const grupo = await this.prisma.grupo.findUnique({
        where: { id: alumno.grupoId },
        include: {
          materias: {
            include: {
              docente: {
                select: {
                  id: true,
                  activo: true,
                  nombre: true,
                  email: true,
                  academias: { select: { id: true, nombre: true } },
                },
              },
              carrera: { select: { id: true, nombre: true } },
              grupos: {
                select: {
                  id: true,
                  nombre: true,
                  semestre: true,
                  seccion: true,
                  periodo: true,
                },
              },
              _count: { select: { inscripciones: true } },
            },
            orderBy: { nombre: 'asc' },
          },
        },
      });
      return (grupo?.materias ?? []).map(conTitularVigente);
    }

    // Fallback: filter by carrera+semestre from profile
    const where: Prisma.MateriaWhereInput = {};
    if (alumno?.carreraId) where.carreraId = alumno.carreraId;
    if (alumno?.semestre) where.semestre = alumno.semestre;

    const materias = await this.prisma.materia.findMany({
      where: Object.keys(where).length > 0 ? where : undefined,
      include: {
        docente: {
          select: {
            id: true,
            activo: true,
            nombre: true,
            email: true,
            academias: { select: { id: true, nombre: true } },
          },
        },
        carrera: { select: { id: true, nombre: true } },
        grupos: {
          select: {
            id: true,
            nombre: true,
            semestre: true,
            seccion: true,
            periodo: true,
          },
        },
        _count: { select: { inscripciones: true } },
      },
      orderBy: { nombre: 'asc' },
    });
    return materias.map(conTitularVigente);
  }

  /**
   * Materias que puede cursar un grupo: las de su carrera cuyo semestre
   * coincide con el que cursa el grupo. El semestre de la materia se toma de
   * la retícula cuando la sección no lo tiene capturado, que es el mismo
   * criterio con el que HorariosService valida al guardar la clase.
   */
  async findForGrupo(grupoId: number) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id: grupoId },
      select: { id: true, semestre: true, carreraId: true },
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');

    const [materias, reticula] = await Promise.all([
      this.prisma.materia.findMany({
        where: { carreraId: grupo.carreraId },
        select: {
          id: true,
          nombre: true,
          clave: true,
          semestre: true,
          carreraId: true,
          docente: { select: { id: true, nombre: true, activo: true } },
        },
        orderBy: { nombre: 'asc' },
      }),
      this.prisma.reticulaMateria.findMany({
        where: { carreraId: grupo.carreraId, activo: true },
        select: { clave: true, semestre: true },
      }),
    ]);

    const semestrePorClave = new Map(
      reticula.map((materia) => [materia.clave, materia.semestre]),
    );

    return materias
      .filter((materia) => {
        const semestre =
          materia.semestre ?? semestrePorClave.get(materia.clave);
        return semestre === grupo.semestre;
      })
      .map(conTitularVigente);
  }

  /**
   * Materias del docente para su trabajo diario: sin las que pausó. Con
   * `incluirPausadas` (página Materias) vienen todas, marcadas con `pausada`.
   */
  async findByDocente(docenteId?: number, incluirPausadas = false) {
    const where = !docenteId
      ? undefined
      : incluirPausadas
        ? materiasDelDocenteWhere(docenteId)
        : materiasActivasDelDocenteWhere(docenteId);
    const materias = await this.prisma.materia.findMany({
      where,
      include: {
        unidades: { orderBy: { orden: 'asc' } },
        carrera: { select: { id: true, nombre: true } },
        grupos: {
          select: {
            id: true,
            nombre: true,
            semestre: true,
            seccion: true,
            periodo: true,
            modalidad: true,
          },
        },
        horarios: {
          where: { activo: true },
          select: { docenteId: true, grupoId: true },
        },
        _count: { select: { inscripciones: true } },
        ...(docenteId && incluirPausadas
          ? { pausas: { where: { docenteId }, select: { docenteId: true } } }
          : {}),
      },
    });
    // Una materia se comparte entre grupos con distinto docente: cada quien
    // sólo ve los grupos en los que da clase.
    const propias = materias.map(({ horarios, ...materia }) => ({
      ...materia,
      grupos: docenteId
        ? gruposPropios({ ...materia, horarios }, docenteId)
        : materia.grupos,
    }));
    if (!docenteId || !incluirPausadas) return propias;
    return propias.map(({ pausas, ...materia }) => ({
      ...materia,
      pausada: pausas.length > 0,
    }));
  }

  /** Pausa o reanuda la materia sólo para este docente; no borra nada. */
  async cambiarPausa(materiaId: number, actor: ActorMateria, pausar: boolean) {
    await asegurarAccesoMateria(this.prisma, actor, materiaId);
    const id = { docenteId: actor.id, materiaId };
    if (pausar) {
      await this.prisma.materiaPausada.upsert({
        where: { docenteId_materiaId: id },
        create: id,
        update: {},
      });
    } else {
      await this.prisma.materiaPausada.deleteMany({ where: id });
    }
    return { materiaId, pausada: pausar };
  }

  async findOne(id: number, actor?: { id: number; rol: string }) {
    const materia = await this.prisma.materia.findUnique({
      where: { id },
      include: {
        docente: {
          select: {
            id: true,
            activo: true,
            nombre: true,
            email: true,
            academias: { select: { id: true, nombre: true } },
          },
        },
        carrera: { select: { id: true, nombre: true } },
        grupos: {
          select: {
            id: true,
            nombre: true,
            semestre: true,
            seccion: true,
            periodo: true,
          },
        },
        unidades: {
          orderBy: { orden: 'asc' },
        },
        claseSesiones: {
          orderBy: { fecha: 'desc' },
        },
        inscripciones: {
          where: { estado: 'ACEPTADA', alumno: usuarioActivo },
          include: {
            alumno: {
              select: {
                id: true,
                nombre: true,
                email: true,
                numeroControl: true,
                telefono: true,
                sexo: true,
              },
            },
          },
        },
      },
    });
    if (!materia) throw new NotFoundException('Materia no encontrada');
    if (actor?.rol === 'DOCENTE') {
      // La asignación puede venir del horario, no sólo de Materia.docenteId.
      const imparte = await esDocenteDeMateria(this.prisma, id, actor.id);
      if (!imparte) {
        throw new ForbiddenException('No puedes consultar esta materia');
      }
    }
    // El detalle de la materia muestra el estado de cada unidad: se deriva de
    // sus fechas, igual que en UnidadesService, para que nunca se contradigan.
    return {
      ...conTitularVigente(materia),
      unidades: materia.unidades?.map((unidad) => ({
        ...unidad,
        status: estadoSegunFechas(unidad.fechaInicio, unidad.fechaFin),
      })),
    };
  }

  async findByClave(clave: string) {
    const materia = await this.prisma.materia.findFirst({
      where: { clave },
      include: {
        docente: {
          select: {
            id: true,
            activo: true,
            nombre: true,
            academias: { select: { id: true, nombre: true } },
          },
        },
        carrera: { select: { id: true, nombre: true } },
        grupos: {
          select: {
            id: true,
            nombre: true,
            semestre: true,
            seccion: true,
            periodo: true,
          },
        },
        _count: { select: { inscripciones: true } },
      },
    });
    if (!materia)
      throw new NotFoundException('Materia no encontrada con esa clave');
    return conTitularVigente(materia);
  }

  async update(id: number, dto: UpdateMateriaDto, actor?: ActorMateria) {
    // Un docente sólo edita las materias que imparte; el admin, cualquiera.
    await asegurarAccesoMateria(this.prisma, actor, id);

    const materia = await this.prisma.materia.findUnique({ where: { id } });
    if (!materia) throw new NotFoundException('Materia no encontrada');

    const nombre = dto.nombre?.trim();
    const clave = dto.clave?.trim().toUpperCase();
    if (dto.nombre !== undefined && !nombre) {
      throw new BadRequestException('El nombre de la materia es obligatorio');
    }
    if (dto.clave !== undefined && !clave) {
      throw new BadRequestException('La clave de la materia es obligatoria');
    }

    const carreraId =
      dto.carreraId === undefined ? materia.carreraId : dto.carreraId;
    const claveFinal = clave ?? materia.clave;

    // La clave solo es unica dentro de la carrera, asi que tambien hay que
    // revisar el duplicado cuando la materia cambia de carrera.
    if (claveFinal !== materia.clave || carreraId !== materia.carreraId) {
      const existente = await this.prisma.materia.findFirst({
        where: { clave: claveFinal, carreraId },
        select: { id: true },
      });
      if (existente && existente.id !== id) {
        throw new ConflictException(
          'Ya existe una materia con esa clave en la carrera',
        );
      }
    }

    // Mover la materia a otra carrera también tiene que quedar en su alcance.
    if (actor?.rol === 'JEFE_CARRERA' && dto.carreraId !== undefined) {
      await asegurarCarreraDeJefe(this.prisma, actor.id, dto.carreraId);
    }

    if (dto.carreraId !== undefined && dto.carreraId !== null) {
      const carrera = await this.prisma.carrera.findUnique({
        where: { id: dto.carreraId },
        select: { id: true },
      });
      if (!carrera) throw new NotFoundException('Carrera no encontrada');
    }

    const data: Prisma.MateriaUncheckedUpdateInput = {
      nombre,
      clave,
      descripcion:
        dto.descripcion === undefined
          ? undefined
          : dto.descripcion.trim() || null,
      carreraId: dto.carreraId,
      semestre: dto.semestre,
    };

    // Unidades y datos generales se guardan juntos: si la reducción requiere
    // confirmación (409) o algo falla, la materia queda como estaba.
    const plan =
      dto.numUnidades === undefined || dto.numUnidades === materia.numUnidades
        ? null
        : await this.planUnidades(id, dto.numUnidades, dto.forzar);

    if (!plan) {
      await this.prisma.materia.update({ where: { id }, data });
      return this.findOne(id);
    }
    await this.prisma.$transaction(
      async (tx) => {
        await tx.materia.update({ where: { id }, data });
        await this.aplicarUnidades(tx, id, plan, actor?.id);
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
    return this.findOne(id);
  }

  /**
   * Aplica el mismo cambio de carrera y/o semestre a varias materias. Cada una
   * se procesa por separado para que un fallo (clave duplicada en la carrera
   * destino, materia ajena) no frene a las demás; se devuelve el detalle.
   */
  async updateMany(
    ids: number[],
    cambios: Pick<UpdateMateriaDto, 'carreraId' | 'semestre'>,
    actor?: ActorMateria,
  ) {
    if (cambios.carreraId === undefined && cambios.semestre === undefined) {
      throw new BadRequestException(
        'Indica la carrera o el semestre a cambiar',
      );
    }
    const errores: { id: number; motivo: string }[] = [];
    let actualizadas = 0;
    for (const id of [...new Set(ids)]) {
      try {
        await this.update(id, cambios, actor);
        actualizadas += 1;
      } catch (error) {
        errores.push({
          id,
          motivo: describirError(error, 'No se pudo editar'),
        });
      }
    }
    return { actualizadas, errores };
  }

  /**
   * Define cuántas unidades tiene la materia. Crecer sólo agrega unidades;
   * reducir borra las sobrantes con lo que tengan registrado, y por eso exige
   * confirmación explícita (`forzar`) cuando hay algo que perder.
   *
   * Las unidades cuelgan de la materia, no del grupo: el cambio lo ven todos
   * los grupos que la llevan.
   */
  async actualizarUnidades(
    id: number,
    dto: ActualizarUnidadesDto,
    actor?: ActorMateria,
  ) {
    await asegurarAccesoMateria(this.prisma, actor, id);

    const materia = await this.prisma.materia.findUnique({
      where: { id },
      select: { id: true, nombre: true, numUnidades: true },
    });
    if (!materia) throw new NotFoundException('Materia no encontrada');

    const plan = await this.planUnidades(id, dto.numUnidades, dto.forzar);
    await this.prisma.$transaction(
      (tx) => this.aplicarUnidades(tx, id, plan, actor?.id),
      {
        maxWait: 10_000,
        timeout: 30_000,
      },
    );

    return this.findOne(id, actor);
  }

  /**
   * Calcula el cambio de unidades sin escribir nada. Si reducir borraría
   * registros y no se confirmó, responde 409 con el detalle de lo que se pierde.
   */
  private async planUnidades(id: number, objetivo: number, forzar?: boolean) {
    const unidades = await this.prisma.unidad.findMany({
      where: { materiaId: id },
      orderBy: { orden: 'asc' },
      select: { id: true, orden: true, nombre: true },
    });
    const sobrantes = unidades.filter((unidad) => unidad.orden > objetivo);

    if (sobrantes.length) {
      const resumen = await this.contarDatosDeUnidades(id, sobrantes);
      const total = resumen.calificaciones + resumen.tareas + resumen.sesiones;
      if (total > 0 && !forzar) {
        throw new ConflictException({
          requiereConfirmacion: true,
          message: `Reducir a ${objetivo} unidades borrará ${this.describirResumen(resumen)} de ${sobrantes.map((u) => u.nombre).join(', ')}.`,
          resumen,
          unidades: sobrantes.map((u) => u.nombre),
        });
      }
    }
    return { objetivo, unidades, sobrantes };
  }

  private async aplicarUnidades(
    tx: Prisma.TransactionClient,
    id: number,
    {
      objetivo,
      unidades,
      sobrantes,
    }: Awaited<ReturnType<MateriasService['planUnidades']>>,
    usuarioId?: number,
  ) {
    if (sobrantes.length) {
      await this.borrarUnidades(tx, id, sobrantes, usuarioId);
    }

    // Se completan los órdenes que falten hasta el objetivo, por si la
    // materia tenía huecos o ninguna unidad.
    const conservadas = new Set(
      unidades
        .filter((unidad) => unidad.orden <= objetivo)
        .map((unidad) => unidad.orden),
    );
    const faltantes: Prisma.UnidadCreateManyInput[] = [];
    for (let orden = 1; orden <= objetivo; orden++) {
      if (conservadas.has(orden)) continue;
      faltantes.push({
        nombre: `Unidad ${orden}`,
        orden,
        materiaId: id,
      });
    }
    if (faltantes.length) {
      await tx.unidad.createMany({ data: faltantes });
    }

    // numUnidades es sólo un contador: se recalcula de las filas reales.
    const total = await tx.unidad.count({ where: { materiaId: id } });
    await tx.materia.update({
      where: { id },
      data: { numUnidades: total },
    });
  }

  private describirResumen(resumen: {
    calificaciones: number;
    tareas: number;
    sesiones: number;
  }) {
    const partes: string[] = [];
    if (resumen.calificaciones)
      partes.push(`${resumen.calificaciones} calificación(es)`);
    if (resumen.tareas) partes.push(`${resumen.tareas} tarea(s)`);
    if (resumen.sesiones)
      partes.push(`${resumen.sesiones} sesión(es) de clase`);
    return partes.join(', ');
  }

  /**
   * Tareas y sesiones guardan la unidad por relación y también por el número
   * de orden heredado, así que se cuentan las dos formas.
   */
  private async contarDatosDeUnidades(
    materiaId: number,
    unidades: { id: number; orden: number }[],
  ) {
    const ids = unidades.map((unidad) => unidad.id);
    const ordenes = unidades.map((unidad) => unidad.orden);
    const porUnidad = {
      OR: [{ unidadId: { in: ids } }, { materiaId, unidad: { in: ordenes } }],
    };

    const [calificaciones, tareas, sesiones] = await Promise.all([
      this.prisma.calificacionUnidad.count({
        where: { unidadId: { in: ids } },
      }),
      this.prisma.tarea.count({ where: porUnidad }),
      this.prisma.claseSesion.count({ where: porUnidad }),
    ]);
    return { calificaciones, tareas, sesiones };
  }

  private async borrarUnidades(
    tx: Prisma.TransactionClient,
    materiaId: number,
    unidades: { id: number; orden: number }[],
    usuarioId?: number,
  ) {
    const ids = unidades.map((unidad) => unidad.id);
    const ordenes = unidades.map((unidad) => unidad.orden);
    const porUnidad = {
      OR: [{ unidadId: { in: ids } }, { materiaId, unidad: { in: ordenes } }],
    };

    await registrarBorrados(
      tx,
      {
        asistencias: { claseSesion: porUnidad },
        calificaciones: { unidadId: { in: ids } },
      },
      usuarioId,
      'Se quitó la unidad de la materia',
    );
    await tx.asistencia.deleteMany({ where: { claseSesion: porUnidad } });
    await tx.claseSesion.deleteMany({ where: porUnidad });
    await tx.entregaTarea.deleteMany({ where: { tarea: porUnidad } });
    await tx.tarea.deleteMany({ where: porUnidad });
    await tx.calificacionUnidad.deleteMany({
      where: { unidadId: { in: ids } },
    });
    await tx.unidad.deleteMany({ where: { id: { in: ids } } });
  }

  /**
   * La jefatura sólo elimina materias recién dadas de alta o capturadas por
   * error: en cuanto se imparten en un grupo o tienen registros, el borrado
   * le corresponde a coordinación.
   */
  private async asegurarSinHistorial(id: number) {
    const [grupos, inscripciones, calificaciones, tareas, sesiones] =
      await Promise.all([
        this.prisma.grupo.count({ where: { materias: { some: { id } } } }),
        this.prisma.inscripcion.count({ where: { materiaId: id } }),
        this.prisma.calificacionUnidad.count({ where: { materiaId: id } }),
        this.prisma.tarea.count({ where: { materiaId: id } }),
        this.prisma.claseSesion.count({ where: { materiaId: id } }),
      ]);
    if (grupos + inscripciones + calificaciones + tareas + sesiones > 0) {
      throw new ConflictException(
        'La materia ya se imparte o tiene registros; quítala de sus grupos o pide a coordinación que la elimine',
      );
    }
  }

  /**
   * Borrado definitivo. Se lleva lo que cuelga de la materia: horarios,
   * sesiones de clase con sus asistencias, tareas con sus entregas,
   * inscripciones, calificaciones y unidades. Los grupos y las academias
   * conservan sus registros, sólo dejan de tenerla asignada.
   */
  async remove(id: number, actor?: ActorMateria) {
    await asegurarAccesoMateria(this.prisma, actor, id);
    await this.findOne(id);
    if (actor?.rol === 'JEFE_CARRERA') await this.asegurarSinHistorial(id);

    return this.prisma.$transaction(
      async (tx) => {
        await registrarBorrados(
          tx,
          {
            asistencias: { claseSesion: { materiaId: id } },
            calificaciones: { materiaId: id },
          },
          actor?.id,
          'Se eliminó la materia',
        );
        const asistencias = await tx.asistencia.deleteMany({
          where: { claseSesion: { materiaId: id } },
        });
        const entregas = await tx.entregaTarea.deleteMany({
          where: { tarea: { materiaId: id } },
        });
        const tareas = await tx.tarea.deleteMany({ where: { materiaId: id } });
        const sesiones = await tx.claseSesion.deleteMany({
          where: { materiaId: id },
        });
        const inscripciones = await tx.inscripcion.deleteMany({
          where: { materiaId: id },
        });
        const calificaciones = await tx.calificacionUnidad.deleteMany({
          where: { materiaId: id },
        });
        const horarios = await tx.horarioMateria.deleteMany({
          where: { materiaId: id },
        });
        const unidades = await tx.unidad.deleteMany({
          where: { materiaId: id },
        });

        const eliminada = await tx.materia.delete({
          where: { id },
          select: { id: true, nombre: true, clave: true },
        });

        return {
          ...eliminada,
          eliminados: {
            asistencias: asistencias.count,
            entregas: entregas.count,
            tareas: tareas.count,
            sesiones: sesiones.count,
            inscripciones: inscripciones.count,
            calificaciones: calificaciones.count,
            horarios: horarios.count,
            unidades: unidades.count,
          },
        };
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  }

  /** Borra varias materias una por una y reporta cuáles no se pudieron. */
  async removeMany(ids: number[], actor?: ActorMateria) {
    const errores: { id: number; motivo: string }[] = [];
    let eliminadas = 0;
    for (const id of [...new Set(ids)]) {
      try {
        await this.remove(id, actor);
        eliminadas += 1;
      } catch (error) {
        errores.push({
          id,
          motivo: describirError(error, 'No se pudo eliminar'),
        });
      }
    }
    return { eliminadas, errores };
  }
}

/** Mensaje legible de un error de Nest o de Prisma para el resumen por lote. */
function describirError(error: unknown, fallback: string): string {
  if (error instanceof HttpException) {
    const respuesta = error.getResponse();
    if (typeof respuesta === 'string') return respuesta;
    const message = (respuesta as { message?: string | string[] }).message;
    if (Array.isArray(message)) return message.join('. ');
    if (typeof message === 'string') return message;
  }
  return error instanceof Error ? error.message : fallback;
}
