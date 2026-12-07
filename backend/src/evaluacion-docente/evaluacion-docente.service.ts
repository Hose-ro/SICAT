import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { asegurarCarreraDeJefe } from '../common/materia-ownership';
import { getCurrentAcademicPeriod } from '../common/periodo.util';
import { horarioVigente } from '../common/usuarios-activos';
import { rangoDiaEnZona } from '../common/zona-horaria.util';
import { PeriodosService } from '../periodos/periodos.service';
import { PrismaService } from '../prisma.service';
import {
  crearPdfInstitucional,
  observaciones,
  tabla,
  tablaDatos,
} from '../reportes/formato-institucional';

/** Escala 1 (totalmente en desacuerdo) a 5 (totalmente de acuerdo). */
export const PREGUNTAS_EVALUACION = [
  'Explica los temas con claridad.',
  'Domina los contenidos de la materia.',
  'Llega a tiempo y aprovecha el tiempo de clase.',
  'Dio a conocer desde el inicio cómo se evalúa.',
  'Entrega calificaciones y comentarios a tiempo.',
  'Trata con respeto a todo el grupo.',
  'Resuelve las dudas que le planteamos.',
  'En general, recomendaría su clase.',
] as const;

/** Con menos respuestas no se muestra el promedio: se podría adivinar quién respondió. */
export const MINIMO_RESPUESTAS = 3;

const promedio = (valores: number[]) =>
  valores.length
    ? Number((valores.reduce((a, b) => a + b, 0) / valores.length).toFixed(2))
    : null;

function resumir(filas: { respuestas: number[] }[]) {
  if (filas.length < MINIMO_RESPUESTAS)
    return { respuestas: filas.length, promedio: null, porPregunta: null };
  const porPregunta = PREGUNTAS_EVALUACION.map((_, i) =>
    promedio(filas.map((f) => f.respuestas[i])),
  );
  return {
    respuestas: filas.length,
    promedio: promedio(filas.flatMap((f) => f.respuestas)),
    porPregunta,
  };
}

export type ResultadosEvaluacion = Awaited<
  ReturnType<EvaluacionDocenteService['resultados']>
>;

@Injectable()
export class EvaluacionDocenteService {
  constructor(
    private prisma: PrismaService,
    private periodos: PeriodosService,
  ) {}

  /** Abierta sólo si la jefatura de la carrera del alumno la activó y hoy cae en sus fechas. */
  private async ventana(alumnoId: number, ahora = new Date()) {
    const alumno = await this.prisma.usuario.findUnique({
      where: { id: alumnoId },
      select: {
        carreraId: true,
        grupoId: true,
        grupo: { select: { modalidad: true, carreraId: true } },
      },
    });
    const rango = await this.periodos.obtenerRangoActual(
      ahora,
      alumno?.grupo?.modalidad ?? 'ESCOLARIZADO',
    );
    const carreraId = alumno?.carreraId ?? alumno?.grupo?.carreraId;
    const aplicacion = carreraId
      ? await this.prisma.evaluacionDocenteAplicacion.findUnique({
          where: { carreraId_periodo: { carreraId, periodo: rango.clave } },
        })
      : null;
    return {
      periodo: rango.clave,
      cierra: aplicacion?.cierra ?? null,
      abierta:
        !!aplicacion && ahora >= aplicacion.abre && ahora <= aplicacion.cierra,
      grupoBase: alumno?.grupoId ?? null,
    };
  }

  async aplicacion(jefeId: number, carreraId: number, periodo: string) {
    await asegurarCarreraDeJefe(this.prisma, jefeId, carreraId);
    return this.prisma.evaluacionDocenteAplicacion.findUnique({
      where: { carreraId_periodo: { carreraId, periodo } },
      select: { abre: true, cierra: true },
    });
  }

  async aplicar(
    jefeId: number,
    dto: { carreraId: number; periodo: string; abre: string; cierra: string },
  ) {
    await asegurarCarreraDeJefe(this.prisma, jefeId, dto.carreraId);
    const abre = rangoDiaEnZona(dto.abre)?.inicio;
    const cierra = rangoDiaEnZona(dto.cierra)?.fin;
    if (!abre || !cierra || abre > cierra)
      throw new BadRequestException(
        'Revisa las fechas: el cierre no puede ser antes de la apertura.',
      );
    const llave = { carreraId: dto.carreraId, periodo: dto.periodo };
    return this.prisma.evaluacionDocenteAplicacion.upsert({
      where: { carreraId_periodo: llave },
      create: { ...llave, abre, cierra },
      update: { abre, cierra },
      select: { abre: true, cierra: true },
    });
  }

  /** Las respuestas ya recibidas se conservan. */
  async desactivar(jefeId: number, carreraId: number, periodo: string) {
    await asegurarCarreraDeJefe(this.prisma, jefeId, carreraId);
    await this.prisma.evaluacionDocenteAplicacion.deleteMany({
      where: { carreraId, periodo },
    });
    return { message: 'Evaluación docente desactivada.' };
  }

  /** Materias inscritas del periodo con su docente, para evaluarlas una vez. */
  private async materiasDelAlumno(
    alumnoId: number,
    periodo: string,
    grupoBase: number | null,
    materiaId?: number,
  ) {
    const inscripciones = await this.prisma.inscripcion.findMany({
      where: {
        alumnoId,
        periodo,
        estado: 'ACEPTADA',
        ...(materiaId ? { materiaId } : {}),
      },
      select: {
        materiaId: true,
        grupoId: true,
        materia: { select: { nombre: true } },
      },
    });
    const materias = await Promise.all(
      inscripciones.map(async (i) => {
        const grupoId = i.grupoId ?? grupoBase;
        const horario = grupoId
          ? await this.prisma.horarioMateria.findFirst({
              where: { materiaId: i.materiaId, grupoId, ...horarioVigente },
              select: {
                docente: { select: { id: true, nombre: true } },
                grupo: { select: { nombre: true } },
              },
            })
          : null;
        return horario && grupoId
          ? {
              materiaId: i.materiaId,
              materia: i.materia.nombre,
              grupoId,
              grupo: horario.grupo?.nombre ?? null,
              docente: horario.docente,
            }
          : null;
      }),
    );
    return materias.filter((m) => m !== null);
  }

  async pendientes(alumnoId: number) {
    const v = await this.ventana(alumnoId);
    const [materias, hechas] = await Promise.all([
      v.abierta
        ? this.materiasDelAlumno(alumnoId, v.periodo, v.grupoBase)
        : Promise.resolve([]),
      this.prisma.evaluacionParticipacion.findMany({
        where: { alumnoId, periodo: v.periodo },
        select: { materiaId: true },
      }),
    ]);
    const respondidas = new Set(hechas.map((h) => h.materiaId));
    // Cerrada o sin activar no se manda ninguna fecha: no hay nada que anunciar.
    return {
      abierta: v.abierta,
      cierra: v.abierta ? v.cierra : null,
      preguntas: PREGUNTAS_EVALUACION,
      materias: materias.map((m) => ({
        materiaId: m.materiaId,
        materia: m.materia,
        grupo: m.grupo,
        docente: m.docente,
        respondida: respondidas.has(m.materiaId),
      })),
    };
  }

  async responder(alumnoId: number, materiaId: number, respuestas: number[]) {
    if (
      respuestas.length !== PREGUNTAS_EVALUACION.length ||
      respuestas.some((r) => !Number.isInteger(r) || r < 1 || r > 5)
    )
      throw new BadRequestException('Responde todas las preguntas del 1 al 5.');
    const v = await this.ventana(alumnoId);
    if (!v.abierta)
      throw new BadRequestException('La evaluación docente no está abierta.');
    const [materia] = await this.materiasDelAlumno(
      alumnoId,
      v.periodo,
      v.grupoBase,
      materiaId,
    );
    if (!materia)
      throw new BadRequestException(
        'No tienes esta materia con docente en el periodo.',
      );
    try {
      // Sin alumno en la respuesta y sin fecha en ninguna de las dos tablas.
      await this.prisma.$transaction([
        this.prisma.evaluacionParticipacion.create({
          data: { alumnoId, periodo: v.periodo, materiaId },
        }),
        this.prisma.evaluacionDocente.create({
          data: {
            periodo: v.periodo,
            docenteId: materia.docente.id,
            materiaId,
            grupoId: materia.grupoId,
            respuestas,
          },
        }),
      ]);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('Ya evaluaste esta materia.');
      throw error;
    }
    return { message: 'Gracias. Tu evaluación es anónima.' };
  }

  /** Sólo agregados y sólo con al menos MINIMO_RESPUESTAS por renglón. */
  async resultados(jefeId: number, carreraId: number, periodo?: string) {
    await asegurarCarreraDeJefe(this.prisma, jefeId, carreraId);
    const clave = periodo || getCurrentAcademicPeriod();
    const [carrera, materias] = await Promise.all([
      this.prisma.carrera.findUnique({
        where: { id: carreraId },
        select: { nombre: true },
      }),
      this.prisma.materia.findMany({
        where: { carreraId },
        select: { id: true, nombre: true },
      }),
    ]);
    const filas = await this.prisma.evaluacionDocente.findMany({
      where: { periodo: clave, materiaId: { in: materias.map((m) => m.id) } },
      select: {
        docenteId: true,
        materiaId: true,
        grupoId: true,
        respuestas: true,
      },
    });
    const ids = (k: 'docenteId' | 'grupoId') => [
      ...new Set(filas.map((f) => f[k])),
    ];
    const [docentes, grupos] = await Promise.all([
      this.prisma.usuario.findMany({
        where: { id: { in: ids('docenteId') } },
        select: { id: true, nombre: true },
      }),
      this.prisma.grupo.findMany({
        where: { id: { in: ids('grupoId') } },
        select: { id: true, nombre: true },
      }),
    ]);
    const nombre = (lista: { id: number; nombre: string }[], id: number) =>
      lista.find((x) => x.id === id)?.nombre ?? 'Cuenta eliminada';
    return {
      periodo: clave,
      carrera: carrera?.nombre ?? '',
      minimo: MINIMO_RESPUESTAS,
      preguntas: PREGUNTAS_EVALUACION,
      docentes: ids('docenteId')
        .map((docenteId) => {
          const propias = filas.filter((f) => f.docenteId === docenteId);
          const claves = [
            ...new Set(propias.map((f) => `${f.materiaId}-${f.grupoId}`)),
          ];
          return {
            docente: { id: docenteId, nombre: nombre(docentes, docenteId) },
            ...resumir(propias),
            grupos: claves.map((c) => {
              const [materiaId, grupoId] = c.split('-').map(Number);
              return {
                materia: nombre(materias, materiaId),
                grupo: nombre(grupos, grupoId),
                ...resumir(
                  propias.filter(
                    (f) => f.materiaId === materiaId && f.grupoId === grupoId,
                  ),
                ),
              };
            }),
          };
        })
        .sort((a, b) => a.docente.nombre.localeCompare(b.docente.nombre)),
    };
  }
}

const valor = (n: number | null) => (n == null ? '—' : n.toFixed(2));

export function pdfEvaluacionDocente(r: ResultadosEvaluacion) {
  const { doc, terminar } = crearPdfInstitucional(
    { titulo: 'RESULTADOS DE LA EVALUACIÓN DOCENTE', subtitulo: r.carrera },
    { layout: 'landscape' },
  );
  tablaDatos(doc, [
    ['Periodo', r.periodo],
    ['Docentes evaluados', String(r.docentes.length)],
  ]);
  const preguntas = r.preguntas.map((_, i) => `P${i + 1}`);
  tabla(doc, {
    columnas: ['Docente', 'Materia y grupo', 'Resp.', ...preguntas, 'General'],
    anchos: [130, 150, 36, ...preguntas.map(() => 40), 52],
    tamano: 8,
    filas: r.docentes.flatMap((d) => [
      [
        d.docente.nombre,
        'Todas',
        String(d.respuestas),
        ...(d.porPregunta ?? preguntas.map(() => null)).map(valor),
        valor(d.promedio),
      ],
      ...d.grupos.map((g) => [
        '',
        `${g.materia} · ${g.grupo}`,
        String(g.respuestas),
        ...(g.porPregunta ?? preguntas.map(() => null)).map(valor),
        valor(g.promedio),
      ]),
    ]),
    vacio: 'Sin respuestas en el periodo.',
  });
  observaciones(doc, [
    'Escala de 1 (totalmente en desacuerdo) a 5 (totalmente de acuerdo). Las respuestas son anónimas.',
    `Con menos de ${r.minimo} respuestas no se muestran promedios («—»).`,
    ...r.preguntas.map((p, i) => `P${i + 1}. ${p}`),
  ]);
  return terminar();
}
