import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma, Rol } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import {
  CLAVE_PERIODO_PATRON,
  etiquetaPeriodo,
  fijarPeriodoVigente,
  getCurrentAcademicPeriod,
  inicioDePeriodo,
  siguientePeriodo,
} from '../common/periodo.util';
import { formatearFechaClave } from '../clases/clases.utils';
import type { EstadoCurso, NivelDesempeno } from '../common/cierre-curso.util';
import {
  GrupoParaCierre,
  lotesDeAlumnos,
  planearCierre,
  PlanCierre,
} from './ciclo-periodo.util';

type Actor = { id: number; rol: Rol };

/** Cada cuánto se relee el periodo abierto (por si hay más de una instancia). */
const REFRESCO_MS = 60_000;

/** Cuántos cursos sin acta se listan en la vista previa. */
const MAX_PENDIENTES = 40;

type AlumnoActa = {
  alumno: { id: number; nombre: string; numeroControl: string | null };
  estado: EstadoCurso;
  final: number | null;
  nivel: NivelDesempeno | null;
};

type FotoActa = {
  docente: string | null;
  unidades: Array<{ id: number; nombre: string; orden: number }>;
  alumnos: AlumnoActa[];
};

const grupoParaCierreSelect = {
  id: true,
  nombre: true,
  semestre: true,
  seccion: true,
  carreraId: true,
  modalidad: true,
  periodo: true,
  createdAt: true,
} as const;

function fotoDe(concentrado: Prisma.JsonValue): FotoActa {
  const foto = (concentrado ?? {}) as Partial<FotoActa>;
  return {
    docente: foto.docente ?? null,
    unidades: Array.isArray(foto.unidades) ? foto.unidades : [],
    alumnos: Array.isArray(foto.alumnos) ? foto.alumnos : [],
  };
}

/** Totales del acta de un curso: cuántos acreditaron y el promedio final. */
export function resumenActa(concentrado: Prisma.JsonValue) {
  const { alumnos } = fotoDe(concentrado);
  const finales = alumnos
    .map((fila) => fila.final)
    .filter((valor): valor is number => typeof valor === 'number');
  return {
    alumnos: alumnos.length,
    acreditados: alumnos.filter((fila) => fila.estado === 'ACREDITADO').length,
    noAcreditados: alumnos.filter((fila) => fila.estado === 'NO_ACREDITADO')
      .length,
    pendientes: alumnos.filter((fila) => fila.estado === 'PENDIENTE').length,
    promedio: finales.length
      ? Math.round(
          (finales.reduce((total, valor) => total + valor, 0) /
            finales.length) *
            10,
        ) / 10
      : null,
  };
}

/**
 * Ciclo de vida del periodo escolar: administración cierra el periodo en curso
 * y abre el siguiente en un solo paso, y todos consultan los ya cerrados en
 * modo lectura. El historial (inscripciones, calificaciones, asistencias,
 * actas de cierre) ya va por `periodo` o por fecha, así que cerrar no borra
 * nada: archiva grupos y horarios y mueve a los alumnos.
 */
/**
 * Semestre que cursaba el alumno en un periodo: el de la mayoría de sus
 * grupos (las materias fuera de su grupo base no lo mueven).
 */
export function semestreDelPeriodo(
  materias: Array<{ grupo: { semestre?: number | null } | null }>,
): number | null {
  const cuenta = new Map<number, number>();
  for (const { grupo } of materias)
    if (grupo?.semestre)
      cuenta.set(grupo.semestre, (cuenta.get(grupo.semestre) ?? 0) + 1);
  let mejor: number | null = null;
  for (const [semestre, n] of cuenta)
    if (mejor == null || n > (cuenta.get(mejor) ?? 0)) mejor = semestre;
  return mejor;
}

@Injectable()
export class CicloPeriodoService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CicloPeriodoService.name);
  private refresco?: ReturnType<typeof setInterval>;

  constructor(private prisma: PrismaService) {}

  async onModuleInit() {
    await this.cargarVigente().catch((error: unknown) =>
      this.logger.warn(`No se pudo leer el periodo abierto: ${String(error)}`),
    );
    this.refresco = setInterval(() => {
      void this.cargarVigente().catch(() => undefined);
    }, REFRESCO_MS);
    this.refresco.unref?.();
  }

  onModuleDestroy() {
    if (this.refresco) clearInterval(this.refresco);
  }

  /** Relee el periodo abierto y lo deja como el periodo en curso de la app. */
  async cargarVigente(): Promise<string> {
    const abierto = await this.prisma.periodoEscolar.findFirst({
      where: { estado: 'ABIERTO' },
      orderBy: { clave: 'desc' },
      select: { clave: true },
    });
    fijarPeriodoVigente(abierto?.clave ?? null);
    return getCurrentAcademicPeriod();
  }

  // ─── Vista previa ──────────────────────────────────────────────────────────

  /**
   * Lo que pasaría al cerrar el periodo en curso, con los grupos copiados
   * (la opción por omisión). La pantalla recalcula en el navegador qué
   * alumnos quedan sin grupo si se desmarca alguno.
   */
  async vistaPrevia(referencia = new Date()) {
    const clave = await this.cargarVigente();
    const siguiente = siguientePeriodo(clave);
    const [grupos, alumnos, horarios, titulares, fechas, historial] =
      await Promise.all([
        this.prisma.grupo.findMany({
          where: { activo: true },
          select: {
            ...grupoParaCierreSelect,
            carrera: { select: { nombre: true, codigo: true } },
          },
          orderBy: [
            { carreraId: 'asc' },
            { semestre: 'asc' },
            { nombre: 'asc' },
          ],
        }),
        this.prisma.usuario.findMany({
          where: { rol: 'ALUMNO', activo: true },
          select: { id: true, semestre: true, grupoId: true },
        }),
        this.prisma.horarioMateria.findMany({
          where: { activo: true },
          select: { id: true, grupoId: true },
        }),
        this.prisma.materia.count({ where: { docenteId: { not: null } } }),
        this.prisma.periodoAcademico.findMany({
          where: { clave },
          select: { modalidad: true, fechaFin: true },
        }),
        this.historialPeriodos(),
      ]);

    const plan = planearCierre({
      clave,
      siguiente,
      grupos,
      alumnos,
      copiarGrupos: true,
    });
    const archivados = new Set(plan.archivar);
    const copias = new Map(plan.copias.map((copia) => [copia.origenId, copia]));
    const motivos = new Map(
      plan.sinCopia.map((item) => [item.origenId, item.motivo]),
    );
    const alumnosPorGrupo = new Map<number, number>();
    for (const alumno of alumnos) {
      if (alumno.grupoId == null) continue;
      alumnosPorGrupo.set(
        alumno.grupoId,
        (alumnosPorGrupo.get(alumno.grupoId) ?? 0) + 1,
      );
    }

    const cursos = await this.cursosSinActa(clave);
    const conNoAcreditadas = await this.alumnosConNoAcreditadas(clave);
    const hoy = formatearFechaClave(referencia);
    const fin = fechas.length
      ? formatearFechaClave(
          new Date(Math.max(...fechas.map((item) => item.fechaFin.getTime()))),
        )
      : null;

    return {
      clave,
      etiqueta: etiquetaPeriodo(clave),
      siguiente,
      etiquetaSiguiente: etiquetaPeriodo(siguiente),
      fechaFin: fin,
      /** Sin fechas capturadas no se sabe; con ellas, si ya terminó. */
      terminado: fin ? fin < hoy : null,
      grupos: grupos
        .filter((grupo) => archivados.has(grupo.id))
        .map((grupo) => {
          const copia = copias.get(grupo.id);
          return {
            id: grupo.id,
            nombre: grupo.nombre,
            semestre: grupo.semestre,
            modalidad: grupo.modalidad,
            carrera: grupo.carrera,
            alumnos: alumnosPorGrupo.get(grupo.id) ?? 0,
            copia: copia
              ? {
                  nombre: copia.nombre,
                  semestre: copia.semestre,
                  existente: copia.existenteId != null,
                }
              : null,
            motivoSinCopia: motivos.get(grupo.id) ?? null,
          };
        }),
      gruposDelSiguiente: plan.conservar.length,
      horarios: {
        archivar: horarios.filter(
          (horario) =>
            horario.grupoId == null || archivados.has(horario.grupoId),
        ).length,
        conservar: horarios.filter(
          (horario) =>
            horario.grupoId != null && !archivados.has(horario.grupoId),
        ).length,
      },
      materiasConTitular: titulares,
      alumnos: {
        ...plan.conteos,
        /** Suben igual: reprobar una materia no detiene la promoción. */
        conNoAcreditadas,
        sinGrupo: alumnos.filter((alumno) => alumno.grupoId == null).length,
      },
      cursos,
      historial,
    };
  }

  /**
   * Cursos (materia y grupo con alumnos inscritos en el periodo) que no
   * tienen acta de cierre. Cerrar el periodo no lo impide: es un aviso.
   */
  private async cursosSinActa(clave: string) {
    const [cursos, actas] = await Promise.all([
      this.prisma.inscripcion.groupBy({
        by: ['materiaId', 'grupoId'],
        where: { periodo: clave, estado: 'ACEPTADA', grupoId: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.cierreCurso.findMany({
        where: { periodo: clave },
        select: { materiaId: true, grupoId: true },
      }),
    ]);
    const conActa = new Set(
      actas.map((acta) => `${acta.materiaId}:${acta.grupoId}`),
    );
    const faltantes = cursos.filter(
      (curso) => !conActa.has(`${curso.materiaId}:${curso.grupoId}`),
    );
    const muestra = faltantes.slice(0, MAX_PENDIENTES);
    const [materias, grupos] = await Promise.all([
      this.prisma.materia.findMany({
        where: { id: { in: [...new Set(muestra.map((c) => c.materiaId))] } },
        select: { id: true, nombre: true },
      }),
      this.prisma.grupo.findMany({
        where: {
          id: { in: [...new Set(muestra.map((c) => c.grupoId as number))] },
        },
        select: { id: true, nombre: true },
      }),
    ]);
    const materia = new Map(materias.map((item) => [item.id, item.nombre]));
    const grupo = new Map(grupos.map((item) => [item.id, item.nombre]));
    return {
      total: cursos.length,
      sinActa: faltantes.length,
      pendientes: muestra.map((curso) => ({
        materia: materia.get(curso.materiaId) ?? 'Materia',
        grupo: grupo.get(curso.grupoId as number) ?? 'Grupo',
        alumnos: curso._count._all,
      })),
    };
  }

  private async alumnosConNoAcreditadas(clave: string) {
    const actas = await this.prisma.cierreCurso.findMany({
      where: { periodo: clave },
      select: { concentrado: true },
    });
    const ids = new Set<number>();
    for (const acta of actas) {
      for (const fila of fotoDe(acta.concentrado).alumnos) {
        if (fila.estado === 'NO_ACREDITADO') ids.add(fila.alumno.id);
      }
    }
    return ids.size;
  }

  // ─── Cierre ────────────────────────────────────────────────────────────────

  /**
   * Cierra el periodo en curso y abre el siguiente, todo o nada:
   *  1. archiva los grupos del periodo (activo = false) y sus horarios
   *     (activo = false, `periodoArchivado`), sin borrar historia;
   *  2. quita el titular de las materias, que sólo refleja el horario: si no,
   *     cada docente seguiría "impartiendo" todas sus materias viejas;
   *  3. copia los grupos un semestre arriba (opcional) y pasa ahí a sus
   *     alumnos; los demás quedan sin grupo;
   *  4. sube de semestre a todos los alumnos activos (tope 12°);
   *  5. marca el periodo CERRADO y abre el siguiente.
   */
  async cerrar(
    actor: Actor,
    dto: { clave: string; copiarGrupos: boolean; gruposSinCopiar?: number[] },
  ) {
    const clave = await this.cargarVigente();
    if (dto.clave !== clave) {
      throw new ConflictException(
        `El periodo en curso es ${clave}, no ${dto.clave}. Recarga la página.`,
      );
    }
    const siguiente = siguientePeriodo(clave);

    const resultado = await this.prisma.$transaction(
      async (tx) => {
        const registrado = await tx.periodoEscolar.findUnique({
          where: { clave },
          select: { estado: true },
        });
        if (registrado?.estado === 'CERRADO') {
          throw new ConflictException(`El periodo ${clave} ya está cerrado`);
        }

        const [grupos, alumnos, horarios, materiasConTitular] =
          await Promise.all([
            tx.grupo.findMany({
              where: { activo: true },
              select: grupoParaCierreSelect,
            }),
            tx.usuario.findMany({
              where: { rol: 'ALUMNO', activo: true },
              select: { id: true, semestre: true, grupoId: true },
            }),
            tx.horarioMateria.findMany({
              where: { activo: true },
              select: {
                id: true,
                grupoId: true,
                materiaId: true,
                docenteId: true,
              },
              orderBy: { id: 'asc' },
            }),
            tx.materia.findMany({
              where: { docenteId: { not: null } },
              select: { id: true, docenteId: true },
            }),
          ]);

        const plan = planearCierre({
          clave,
          siguiente,
          grupos: grupos as GrupoParaCierre[],
          alumnos,
          copiarGrupos: dto.copiarGrupos,
          gruposSinCopiar: dto.gruposSinCopiar,
        });
        const archivados = new Set(plan.archivar);
        const horariosArchivados = horarios.filter(
          (h) => h.grupoId == null || archivados.has(h.grupoId),
        );
        const horariosConservados = horarios.filter(
          (h) => h.grupoId != null && !archivados.has(h.grupoId),
        );

        // 1. Grupos y horarios del periodo.
        if (plan.archivar.length) {
          await tx.grupo.updateMany({
            where: { id: { in: plan.archivar } },
            data: { activo: false },
          });
        }
        if (horariosArchivados.length) {
          await tx.horarioMateria.updateMany({
            where: { id: { in: horariosArchivados.map((h) => h.id) } },
            data: { activo: false, periodoArchivado: clave },
          });
        }

        // 2. Titulares: el espejo del primer horario que sigue vivo, o nadie.
        const titularNuevo = new Map<number, number>();
        for (const horario of horariosConservados) {
          if (!titularNuevo.has(horario.materiaId))
            titularNuevo.set(horario.materiaId, horario.docenteId);
        }
        const titularesLimpios = materiasConTitular.filter(
          (materia) => titularNuevo.get(materia.id) !== materia.docenteId,
        );
        const sinTitular = titularesLimpios.filter(
          (materia) => !titularNuevo.has(materia.id),
        );
        if (sinTitular.length) {
          await tx.materia.updateMany({
            where: { id: { in: sinTitular.map((m) => m.id) } },
            data: { docenteId: null },
          });
        }
        for (const materia of titularesLimpios) {
          const docenteId = titularNuevo.get(materia.id);
          if (docenteId == null) continue;
          await tx.materia.update({
            where: { id: materia.id },
            data: { docenteId },
          });
        }

        // 3. Copias de los grupos.
        const grupoDeCopia = new Map<number, number>();
        for (const copia of plan.copias) {
          if (copia.existenteId != null) {
            grupoDeCopia.set(copia.origenId, copia.existenteId);
            continue;
          }
          const creado = await tx.grupo.create({
            data: {
              nombre: copia.nombre,
              semestre: copia.semestre,
              seccion: copia.seccion,
              carreraId: copia.carreraId,
              modalidad: copia.modalidad,
              periodo: siguiente,
            },
            select: { id: true },
          });
          grupoDeCopia.set(copia.origenId, creado.id);
        }

        // 4. Alumnos: semestre y grupo.
        for (const lote of lotesDeAlumnos(plan.alumnos, grupoDeCopia)) {
          await tx.usuario.updateMany({
            where: { id: { in: lote.ids } },
            data: {
              semestre: lote.semestre,
              ...(lote.grupoId === undefined ? {} : { grupoId: lote.grupoId }),
            },
          });
        }

        // 5. Cerrar y abrir.
        const resumen = {
          gruposArchivados: plan.archivar.length,
          gruposCopiados: plan.copias.length,
          gruposConservados: plan.conservar.length,
          horariosArchivados: horariosArchivados.length,
          titularesLimpios: titularesLimpios.length,
          alumnos: plan.conteos,
          copias: plan.copias.map((copia) => ({
            origenId: copia.origenId,
            grupoId: grupoDeCopia.get(copia.origenId) ?? null,
          })),
          // Quién era titular de cada materia, para la consulta histórica.
          titulares: titularesLimpios.map((materia) => ({
            materiaId: materia.id,
            docenteId: materia.docenteId,
          })),
        };
        const ahora = new Date();
        await tx.periodoEscolar.upsert({
          where: { clave },
          create: {
            clave,
            estado: 'CERRADO',
            cerradoEn: ahora,
            cerradoPorId: actor.id,
            resumen,
          },
          update: {
            estado: 'CERRADO',
            cerradoEn: ahora,
            cerradoPorId: actor.id,
            resumen,
          },
        });
        await tx.periodoEscolar.upsert({
          where: { clave: siguiente },
          create: {
            clave: siguiente,
            estado: 'ABIERTO',
            abiertoEn: ahora,
            abiertoPorId: actor.id,
          },
          update: {
            estado: 'ABIERTO',
            abiertoEn: ahora,
            abiertoPorId: actor.id,
            cerradoEn: null,
            cerradoPorId: null,
          },
        });
        return { plan, resumen };
      },
      { maxWait: 10_000, timeout: 120_000 },
    );

    fijarPeriodoVigente(siguiente);
    return {
      cerrado: clave,
      abierto: siguiente,
      etiquetaAbierto: etiquetaPeriodo(siguiente),
      ...this.resumenPublico(resultado.plan, resultado.resumen),
    };
  }

  private resumenPublico(
    plan: PlanCierre,
    resumen: {
      gruposArchivados: number;
      gruposCopiados: number;
      horariosArchivados: number;
      titularesLimpios: number;
    },
  ) {
    return {
      gruposArchivados: resumen.gruposArchivados,
      gruposCopiados: resumen.gruposCopiados,
      horariosArchivados: resumen.horariosArchivados,
      materiasSinTitular: resumen.titularesLimpios,
      alumnos: plan.conteos,
    };
  }

  // ─── Consulta de periodos anteriores ───────────────────────────────────────

  async historialPeriodos() {
    const cerrados = await this.prisma.periodoEscolar.findMany({
      where: { estado: 'CERRADO' },
      select: { clave: true, cerradoEn: true },
      orderBy: { clave: 'desc' },
    });
    return cerrados.map((periodo) => ({
      clave: periodo.clave,
      etiqueta: etiquetaPeriodo(periodo.clave),
      cerradoEn: periodo.cerradoEn,
    }));
  }

  private validarClave(clave: string) {
    const normalizada = clave?.trim().toUpperCase();
    if (!CLAVE_PERIODO_PATRON.test(normalizada ?? ''))
      throw new BadRequestException('Periodo inválido; usa AAAA-A o AAAA-B');
    if (normalizada === getCurrentAcademicPeriod())
      throw new BadRequestException(
        'Ese es el periodo en curso; consúltalo en las pantallas de siempre',
      );
    return normalizada;
  }

  /**
   * Días que abarcó un periodo cerrado: desde que se cerró el anterior (o el
   * inicio del calendario) hasta que se cerró él. Las clases no guardan el
   * periodo, así que la asistencia se cuenta por fecha.
   */
  async rangoHistorico(clave: string) {
    const [este, anteriores] = await Promise.all([
      this.prisma.periodoEscolar.findUnique({
        where: { clave },
        select: { cerradoEn: true },
      }),
      this.prisma.periodoEscolar.findMany({
        where: { clave: { lt: clave }, cerradoEn: { not: null } },
        select: { cerradoEn: true },
        orderBy: { clave: 'desc' },
        take: 1,
      }),
    ]);
    const inicioCalendario = inicioDePeriodo(clave);
    const cierreAnterior = anteriores[0]?.cerradoEn ?? null;
    return {
      inicio:
        cierreAnterior && cierreAnterior > inicioCalendario
          ? cierreAnterior
          : inicioCalendario,
      fin: este?.cerradoEn ?? inicioDePeriodo(siguientePeriodo(clave)),
    };
  }

  /** Lo que cada rol ve de un periodo cerrado. */
  async detalle(actor: Actor, claveConsulta: string) {
    const clave = this.validarClave(claveConsulta);
    const base = { clave, etiqueta: etiquetaPeriodo(clave) };
    if (actor.rol === 'ALUMNO')
      return {
        ...base,
        materias: await this.materiasDelAlumno(actor.id, clave),
      };
    return { ...base, cursos: await this.cursosVisibles(actor, clave) };
  }

  /**
   * Historial académico: todas las materias del alumno en los periodos cerrados, con su
   * resultado del acta. El alumno ve el suyo; la jefatura, los de sus
   * carreras; administración, cualquiera.
   */
  async kardex(actor: Actor, alumnoId: number) {
    if (actor.rol === 'ALUMNO' && actor.id !== alumnoId)
      throw new ForbiddenException(
        'Sólo puedes ver tu propio historial académico',
      );
    if (actor.rol === 'DOCENTE')
      throw new ForbiddenException('No tienes acceso a esta consulta');
    const alumno = await this.prisma.usuario.findFirst({
      where: { id: alumnoId, rol: 'ALUMNO' },
      select: {
        id: true,
        nombre: true,
        numeroControl: true,
        semestre: true,
        carreraId: true,
        carrera: { select: { nombre: true } },
      },
    });
    if (!alumno) throw new NotFoundException('Alumno no encontrado');
    if (
      actor.rol === 'JEFE_CARRERA' &&
      !(await this.carrerasDelJefe(actor.id)).includes(alumno.carreraId ?? -1)
    )
      throw new ForbiddenException('El alumno no es de tus carreras');

    const periodos = (
      await Promise.all(
        (await this.historialPeriodos()).map(async ({ clave, etiqueta }) => ({
          clave,
          etiqueta,
          materias: await this.materiasDelAlumno(alumno.id, clave),
        })),
      )
    )
      .filter((periodo) => periodo.materias.length)
      .map((periodo) => ({
        ...periodo,
        semestre: semestreDelPeriodo(periodo.materias),
      }));
    const jefe = alumno.carreraId
      ? await this.prisma.jefeCarreraAsignacion.findFirst({
          where: {
            carreraId: alumno.carreraId,
            activa: true,
            usuario: { activo: true },
          },
          select: { usuario: { select: { nombre: true } } },
          orderBy: { createdAt: 'asc' },
        })
      : null;
    const resultados = periodos.flatMap((p) =>
      p.materias.map((m) => m.resultado),
    );
    const finales = resultados
      .filter((r) => r?.estado === 'ACREDITADO' && typeof r.final === 'number')
      .map((r) => r!.final as number);
    return {
      alumno: {
        id: alumno.id,
        nombre: alumno.nombre,
        numeroControl: alumno.numeroControl,
        semestre: alumno.semestre,
        carrera: alumno.carrera?.nombre ?? null,
      },
      jefeCarrera: jefe?.usuario.nombre ?? null,
      periodos,
      resumen: {
        cursadas: resultados.length,
        acreditadas: finales.length,
        noAcreditadas: resultados.filter((r) => r?.estado === 'NO_ACREDITADO')
          .length,
        // Promedio de las acreditadas, como el kárdex institucional.
        promedio: finales.length
          ? Math.round(
              (finales.reduce((t, v) => t + v, 0) / finales.length) * 10,
            ) / 10
          : null,
      },
    };
  }

  private async carrerasDelJefe(usuarioId: number) {
    const asignaciones = await this.prisma.jefeCarreraAsignacion.findMany({
      where: { usuarioId, activa: true },
      select: { carreraId: true },
    });
    return asignaciones.map((item) => item.carreraId);
  }

  /** Materias que cursó el alumno en el periodo, con su resultado y asistencia. */
  private async materiasDelAlumno(alumnoId: number, clave: string) {
    const inscripciones = await this.prisma.inscripcion.findMany({
      where: { alumnoId, periodo: clave, estado: 'ACEPTADA' },
      select: {
        materia: { select: { id: true, nombre: true, clave: true } },
        grupo: { select: { id: true, nombre: true, semestre: true } },
      },
      orderBy: { materia: { nombre: 'asc' } },
    });
    if (!inscripciones.length) return [];
    const materiaIds = inscripciones.map((item) => item.materia.id);
    const rango = await this.rangoHistorico(clave);
    const [actas, asistencias, horarios] = await Promise.all([
      this.prisma.cierreCurso.findMany({
        where: { periodo: clave, materiaId: { in: materiaIds } },
        select: {
          materiaId: true,
          grupoId: true,
          concentrado: true,
          grupo: { select: { nombre: true, semestre: true } },
        },
      }),
      this.prisma.asistencia.findMany({
        where: {
          alumnoId,
          claseSesion: {
            materiaId: { in: materiaIds },
            fecha: { gte: rango.inicio, lt: rango.fin },
          },
        },
        select: { estado: true, claseSesion: { select: { materiaId: true } } },
      }),
      this.prisma.horarioMateria.findMany({
        where: { periodoArchivado: clave, materiaId: { in: materiaIds } },
        select: {
          materiaId: true,
          grupoId: true,
          docente: { select: { nombre: true } },
        },
      }),
    ]);

    return inscripciones.map(({ materia, grupo }) => {
      // El acta del grupo con que se inscribió o, si se inscribió sólo a la
      // materia, la que lo incluya.
      const candidatas = actas.filter((acta) => acta.materiaId === materia.id);
      let fila: AlumnoActa | undefined;
      let acta: (typeof actas)[number] | undefined;
      for (const opcion of [
        ...candidatas.filter((a) => a.grupoId === grupo?.id),
        ...candidatas.filter((a) => a.grupoId !== grupo?.id),
      ]) {
        fila = fotoDe(opcion.concentrado).alumnos.find(
          (item) => item.alumno.id === alumnoId,
        );
        if (fila) {
          acta = opcion;
          break;
        }
      }
      const grupoId = acta?.grupoId ?? grupo?.id ?? null;
      const docente =
        (acta ? fotoDe(acta.concentrado).docente : null) ??
        horarios.find(
          (h) =>
            h.materiaId === materia.id &&
            (grupoId == null || h.grupoId === grupoId),
        )?.docente.nombre ??
        null;
      const propias = asistencias.filter(
        (item) => item.claseSesion.materiaId === materia.id,
      );
      const cuenta = (estado: string) =>
        propias.filter((item) => item.estado === estado).length;
      const presentes =
        cuenta('ASISTENCIA') + cuenta('RETARDO') + cuenta('JUSTIFICADA');
      return {
        materia,
        grupo: acta
          ? {
              id: acta.grupoId,
              nombre: acta.grupo.nombre,
              semestre: acta.grupo.semestre,
            }
          : grupo,
        docente,
        resultado: fila
          ? { estado: fila.estado, final: fila.final, nivel: fila.nivel }
          : null,
        asistencia: {
          clases: propias.length,
          asistencias: cuenta('ASISTENCIA'),
          retardos: cuenta('RETARDO'),
          justificadas: cuenta('JUSTIFICADA'),
          faltas: cuenta('FALTA'),
          porcentaje: propias.length
            ? Math.round((presentes / propias.length) * 100)
            : null,
        },
      };
    });
  }

  /**
   * Cursos de un periodo cerrado: los de sus horarios archivados más los que
   * tienen acta. El docente ve los suyos; la jefatura, los de sus carreras;
   * administración, todos.
   */
  private async cursosVisibles(actor: Actor, clave: string) {
    let alcanceGrupo: Prisma.GrupoWhereInput = {};
    if (actor.rol === 'JEFE_CARRERA') {
      alcanceGrupo = {
        carreraId: { in: await this.carrerasDelJefe(actor.id) },
      };
    } else if (actor.rol !== 'ADMIN' && actor.rol !== 'DOCENTE') {
      throw new ForbiddenException('No tienes acceso a esta consulta');
    }
    const esDocente = actor.rol === 'DOCENTE';

    const horarios = await this.prisma.horarioMateria.findMany({
      where: {
        periodoArchivado: clave,
        grupoId: { not: null },
        ...(esDocente ? { docenteId: actor.id } : {}),
        grupo: alcanceGrupo,
      },
      select: {
        materiaId: true,
        grupoId: true,
        docente: { select: { id: true, nombre: true } },
      },
    });
    const parejasDocente = horarios.map((h) => ({
      materiaId: h.materiaId,
      grupoId: h.grupoId as number,
    }));
    const actas = await this.prisma.cierreCurso.findMany({
      where: {
        periodo: clave,
        grupo: alcanceGrupo,
        ...(esDocente
          ? { OR: [{ docenteId: actor.id }, ...parejasDocente] }
          : {}),
      },
      select: {
        materiaId: true,
        grupoId: true,
        cerradoEn: true,
        concentrado: true,
      },
    });

    const llave = (materiaId: number, grupoId: number) =>
      `${materiaId}:${grupoId}`;
    const cursos = new Map<
      string,
      {
        materiaId: number;
        grupoId: number;
        docentes: Map<number | string, string>;
        acta: (typeof actas)[number] | null;
      }
    >();
    const curso = (materiaId: number, grupoId: number) => {
      const id = llave(materiaId, grupoId);
      const actual = cursos.get(id) ?? {
        materiaId,
        grupoId,
        docentes: new Map<number | string, string>(),
        acta: null,
      };
      cursos.set(id, actual);
      return actual;
    };
    for (const horario of horarios) {
      curso(horario.materiaId, horario.grupoId as number).docentes.set(
        horario.docente.id,
        horario.docente.nombre,
      );
    }
    for (const acta of actas) {
      const actual = curso(acta.materiaId, acta.grupoId);
      actual.acta = acta;
      const docente = fotoDe(acta.concentrado).docente;
      if (docente && !actual.docentes.size)
        actual.docentes.set(docente, docente);
    }
    if (!cursos.size) return [];

    const lista = [...cursos.values()];
    const [materias, grupos, inscritos] = await Promise.all([
      this.prisma.materia.findMany({
        where: { id: { in: [...new Set(lista.map((c) => c.materiaId))] } },
        select: { id: true, nombre: true, clave: true },
      }),
      this.prisma.grupo.findMany({
        where: { id: { in: [...new Set(lista.map((c) => c.grupoId))] } },
        select: {
          id: true,
          nombre: true,
          semestre: true,
          modalidad: true,
          carrera: { select: { nombre: true, codigo: true } },
        },
      }),
      this.prisma.inscripcion.groupBy({
        by: ['materiaId', 'grupoId'],
        where: {
          periodo: clave,
          estado: 'ACEPTADA',
          materiaId: { in: [...new Set(lista.map((c) => c.materiaId))] },
          grupoId: { in: [...new Set(lista.map((c) => c.grupoId))] },
        },
        _count: { _all: true },
      }),
    ]);
    const materia = new Map(materias.map((item) => [item.id, item]));
    const grupo = new Map(grupos.map((item) => [item.id, item]));
    const inscritosPor = new Map(
      inscritos.map((item) => [
        llave(item.materiaId, item.grupoId as number),
        item._count._all,
      ]),
    );

    return lista
      .filter((c) => materia.has(c.materiaId) && grupo.has(c.grupoId))
      .map((c) => ({
        materia: materia.get(c.materiaId)!,
        grupo: grupo.get(c.grupoId)!,
        docentes: [...c.docentes.values()],
        inscritos: inscritosPor.get(llave(c.materiaId, c.grupoId)) ?? 0,
        acta: c.acta
          ? { cerradoEn: c.acta.cerradoEn, ...resumenActa(c.acta.concentrado) }
          : null,
      }))
      .sort(
        (a, b) =>
          a.grupo.semestre - b.grupo.semestre ||
          a.grupo.nombre.localeCompare(b.grupo.nombre) ||
          a.materia.nombre.localeCompare(b.materia.nombre),
      );
  }

  /** El acta de cierre de un curso de un periodo cerrado, sólo lectura. */
  async acta(
    actor: Actor,
    claveConsulta: string,
    materiaId: number,
    grupoId: number,
  ) {
    const clave = this.validarClave(claveConsulta);
    const acta = await this.prisma.cierreCurso.findUnique({
      where: {
        materiaId_grupoId_periodo: { materiaId, grupoId, periodo: clave },
      },
      select: {
        docenteId: true,
        cerradoEn: true,
        concentrado: true,
        materia: { select: { id: true, nombre: true, clave: true } },
        grupo: {
          select: {
            id: true,
            nombre: true,
            semestre: true,
            carreraId: true,
            carrera: { select: { nombre: true } },
          },
        },
      },
    });
    if (!acta) throw new NotFoundException('Ese curso no tiene acta de cierre');

    if (actor.rol === 'JEFE_CARRERA') {
      const carreras = await this.carrerasDelJefe(actor.id);
      if (!carreras.includes(acta.grupo.carreraId))
        throw new ForbiddenException('Carrera fuera de tu alcance');
    } else if (actor.rol === 'DOCENTE') {
      const impartio =
        acta.docenteId === actor.id ||
        (await this.prisma.horarioMateria.count({
          where: {
            periodoArchivado: clave,
            materiaId,
            grupoId,
            docenteId: actor.id,
          },
        })) > 0;
      if (!impartio) throw new ForbiddenException('No impartiste ese curso');
    } else if (actor.rol !== 'ADMIN') {
      throw new ForbiddenException('No tienes acceso a esta consulta');
    }

    const foto = fotoDe(acta.concentrado);
    return {
      clave,
      etiqueta: etiquetaPeriodo(clave),
      materia: acta.materia,
      grupo: {
        id: acta.grupo.id,
        nombre: acta.grupo.nombre,
        semestre: acta.grupo.semestre,
        carrera: acta.grupo.carrera.nombre,
      },
      cerradoEn: acta.cerradoEn,
      docente: foto.docente,
      unidades: foto.unidades,
      alumnos: foto.alumnos,
      resumen: resumenActa(acta.concentrado),
    };
  }
}
