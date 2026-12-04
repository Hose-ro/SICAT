import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { asegurarCarreraDeJefe } from '../common/materia-ownership';
import { getCurrentAcademicPeriod } from '../common/periodo.util';
import { horarioVigente } from '../common/usuarios-activos';
import { SupervisionService } from '../jefes-carrera/supervision.service';
import { PrismaService } from '../prisma.service';

type Actor = { id: number; rol: string };

const persona = { id: true, nombre: true, numeroControl: true } as const;

@Injectable()
export class TutoriasService {
  constructor(
    private prisma: PrismaService,
    private supervision: SupervisionService,
  ) {}

  /** Tutor del grupo, jefatura de su carrera o Admin. */
  private async grupoVisible(actor: Actor, grupoId: number) {
    const grupo = await this.prisma.grupo.findUnique({
      where: { id: grupoId },
      select: {
        id: true,
        nombre: true,
        periodo: true,
        carreraId: true,
        tutorId: true,
        carrera: { select: { nombre: true } },
        tutor: { select: { id: true, nombre: true } },
      },
    });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    if (actor.rol === 'JEFE_CARRERA')
      await asegurarCarreraDeJefe(this.prisma, actor.id, grupo.carreraId);
    else if (actor.rol !== 'ADMIN' && grupo.tutorId !== actor.id)
      throw new ForbiddenException('No eres tutor de este grupo');
    return grupo;
  }

  misGrupos(tutorId: number) {
    return this.prisma.grupo.findMany({
      where: { tutorId, activo: true },
      select: {
        id: true,
        nombre: true,
        periodo: true,
        carrera: { select: { nombre: true } },
        _count: {
          select: {
            alumnos: { where: { activo: true } },
            sesionesTutoria: true,
          },
        },
      },
      orderBy: [{ periodo: 'desc' }, { nombre: 'asc' }],
    });
  }

  /** Grupo, tutor, alumnos y bitácora; la jefatura recibe además los docentes elegibles. */
  async detalle(actor: Actor, grupoId: number) {
    const grupo = await this.grupoVisible(actor, grupoId);
    const [alumnos, sesiones, candidatos] = await Promise.all([
      this.prisma.usuario.findMany({
        where: { rol: 'ALUMNO', activo: true, grupoId },
        select: persona,
        orderBy: { nombre: 'asc' },
      }),
      this.prisma.sesionTutoria.findMany({
        where: { grupoId },
        orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
      }),
      actor.rol === 'DOCENTE'
        ? Promise.resolve([])
        : this.prisma.usuario.findMany({
            where: {
              rol: 'DOCENTE',
              activo: true,
              horariosDocente: {
                some: {
                  grupo: { carreraId: grupo.carreraId },
                  ...horarioVigente,
                },
              },
            },
            select: { id: true, nombre: true },
            orderBy: { nombre: 'asc' },
          }),
    ]);
    const ids = [
      ...new Set(sesiones.flatMap((s) => [...s.alumnoIds, s.tutorId ?? 0])),
    ];
    const nombres = await this.prisma.usuario.findMany({
      where: { id: { in: ids } },
      select: { id: true, nombre: true },
    });
    const nombre = (id: number) =>
      nombres.find((n) => n.id === id)?.nombre ?? 'Cuenta eliminada';
    return {
      grupo: {
        id: grupo.id,
        nombre: grupo.nombre,
        periodo: grupo.periodo,
        carrera: grupo.carrera.nombre,
      },
      tutor: grupo.tutor,
      alumnos,
      candidatos,
      sesiones: sesiones.map((s) => ({
        id: s.id,
        fecha: s.fecha.toISOString().slice(0, 10),
        tema: s.tema,
        notas: s.notas,
        tutor: s.tutorId ? nombre(s.tutorId) : null,
        propia: s.tutorId === actor.id,
        alumnos: s.alumnoIds.map((id) => ({ id, nombre: nombre(id) })),
      })),
    };
  }

  async asignarTutor(actor: Actor, grupoId: number, tutorId: number | null) {
    const grupo = await this.grupoVisible(actor, grupoId);
    if (actor.rol === 'DOCENTE')
      throw new ForbiddenException('La jefatura asigna al tutor');
    if (tutorId != null) {
      const docente = await this.prisma.usuario.count({
        where: { id: tutorId, rol: 'DOCENTE', activo: true },
      });
      if (!docente) throw new BadRequestException('Elige un docente activo');
    }
    await this.prisma.grupo.update({
      where: { id: grupo.id },
      data: { tutorId },
    });
    return { tutorId };
  }

  /**
   * Alumnos del grupo en riesgo con el mismo criterio que el mapa de riesgo de
   * la jefatura (calificación reprobatoria, faltas o entregas), materia por materia.
   */
  async riesgo(actor: Actor, grupoId: number) {
    const grupo = await this.grupoVisible(actor, grupoId);
    const ofertas = await this.prisma.horarioMateria.findMany({
      where: {
        grupoId,
        ...horarioVigente,
        materia: { carreraId: grupo.carreraId },
      },
      select: { materiaId: true },
      distinct: ['materiaId'],
    });
    const consulta = {
      carreraId: grupo.carreraId,
      periodo: getCurrentAcademicPeriod(),
    };
    const alumnos = new Map<
      number,
      {
        id: number;
        nombre: string;
        motivos: Set<string>;
        materias: Set<string>;
      }
    >();
    for (const { materiaId } of ofertas) {
      const reporte = await this.supervision.reporte(
        actor.id,
        consulta as never,
        materiaId,
        grupoId,
      );
      const filas = reporte.rows as {
        alumno: { id: number; nombre: string };
        motivos: string[];
      }[];
      for (const row of filas) {
        if (!row.motivos.length) continue;
        const a = alumnos.get(row.alumno.id) ?? {
          id: row.alumno.id,
          nombre: row.alumno.nombre,
          motivos: new Set<string>(),
          materias: new Set<string>(),
        };
        row.motivos.forEach((m) => a.motivos.add(m));
        a.materias.add(reporte.materia.nombre);
        alumnos.set(a.id, a);
      }
    }
    return [...alumnos.values()]
      .map((a) => ({
        ...a,
        motivos: [...a.motivos],
        materias: [...a.materias],
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  }

  async registrarSesion(
    tutorId: number,
    grupoId: number,
    datos: {
      fecha: string;
      tema: string;
      notas?: string;
      alumnoIds?: number[];
    },
  ) {
    const grupo = await this.grupoVisible(
      { id: tutorId, rol: 'DOCENTE' },
      grupoId,
    );
    const pedidos = [...new Set(datos.alumnoIds ?? [])];
    const validos = pedidos.length
      ? await this.prisma.usuario.findMany({
          where: { id: { in: pedidos }, rol: 'ALUMNO' },
          select: { id: true },
        })
      : [];
    if (validos.length !== pedidos.length)
      throw new BadRequestException('Algún alumno no existe');
    return this.prisma.sesionTutoria.create({
      data: {
        grupoId: grupo.id,
        tutorId,
        fecha: new Date(`${datos.fecha}T00:00:00Z`),
        tema: datos.tema.trim(),
        notas: datos.notas?.trim() || null,
        alumnoIds: pedidos,
      },
    });
  }

  async borrarSesion(tutorId: number, id: number) {
    const { count } = await this.prisma.sesionTutoria.deleteMany({
      where: { id, tutorId },
    });
    if (!count) throw new NotFoundException('Sesión no encontrada');
    return { id };
  }
}
