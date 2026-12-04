import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import {
  ActorMateria,
  asegurarAccesoMateria,
  asegurarCarreraDeJefe,
} from '../common/materia-ownership';
import { PrismaService } from '../prisma.service';
import { fechaHora } from '../reportes/concentrado-cierre';
import {
  bordesExcel,
  cabeceraExcel,
  crearPdfInstitucional,
  encabezadoExcel,
  observaciones,
  tabla,
  tablaDatos,
} from '../reportes/formato-institucional';

const CAMPO: Record<string, string> = {
  calificacionManual: 'Calificación',
  puntosExtra: 'Puntos extra',
  observacion: 'Observación',
  calificacionSegunda: 'Segunda oportunidad',
  segundaNoPresento: 'Reprobada en segunda (sin calificación)',
  peso: 'Porcentaje del criterio',
  meta: 'Meta de participación',
};
const ENTIDAD: Record<string, string> = {
  CALIFICACION: 'Calificación',
  ASISTENCIA: 'Asistencia',
  JUSTIFICANTE: 'Justificante',
  AJUSTE_UNIDAD: 'Ajuste por unidad',
};
const VALOR: Record<string, string> = {
  ASISTENCIA: 'Asistencia',
  FALTA: 'Falta',
  RETARDO: 'Retardo',
  JUSTIFICADA: 'Justificada',
  PENDIENTE: 'En revisión',
  ACEPTADO: 'Aceptado',
  RECHAZADO: 'Rechazado',
  true: 'Sí',
};

const valor = (campo: string, v: string | null) =>
  v == null ? '—' : campo === 'peso' ? `${v} %` : (VALOR[v] ?? v);

export type HistorialCambios = Awaited<
  ReturnType<BitacoraService['historialAlumno']>
>;

@Injectable()
export class BitacoraService {
  constructor(private prisma: PrismaService) {}

  /**
   * Cambios de un alumno, del más reciente al más antiguo. El docente sólo ve
   * los de una materia que imparte (con los ajustes por unidad de su grupo);
   * la jefatura, los de alumnos de sus carreras; el alumno, ninguno.
   */
  async historialAlumno(
    actor: ActorMateria,
    alumnoId: number,
    filtros: { materiaId?: number; grupoId?: number } = {},
  ) {
    const alumno = await this.prisma.usuario.findFirst({
      where: { id: alumnoId, rol: 'ALUMNO' },
      select: { id: true, nombre: true, numeroControl: true, carreraId: true },
    });
    if (!alumno) throw new NotFoundException('Alumno no encontrado');
    if (actor.rol === 'DOCENTE') {
      if (!filtros.materiaId) throw new BadRequestException('Elige la materia');
      await asegurarAccesoMateria(
        this.prisma,
        actor,
        filtros.materiaId,
        filtros.grupoId,
      );
    } else if (actor.rol === 'JEFE_CARRERA') {
      await asegurarCarreraDeJefe(this.prisma, actor.id, alumno.carreraId);
    } else if (actor.rol !== 'ADMIN') {
      throw new ForbiddenException('No tienes acceso a esta consulta');
    }

    const { materiaId, grupoId } = filtros;
    const where: Prisma.BitacoraCambioWhereInput = {
      OR: [
        { alumnoId, ...(materiaId ? { materiaId } : {}) },
        ...(materiaId
          ? [
              {
                alumnoId: null,
                entidad: 'AJUSTE_UNIDAD' as const,
                materiaId,
                ...(grupoId ? { grupoId } : {}),
              },
            ]
          : []),
      ],
    };
    const filas = await this.prisma.bitacoraCambio.findMany({
      where,
      orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
      take: 1000,
    });
    const ids = <K extends 'usuarioId' | 'materiaId'>(k: K) => [
      ...new Set(filas.map((f) => f[k]).filter((v): v is number => v != null)),
    ];
    const [usuarios, materias] = await Promise.all([
      this.prisma.usuario.findMany({
        where: { id: { in: ids('usuarioId') } },
        select: { id: true, nombre: true },
      }),
      this.prisma.materia.findMany({
        where: { id: { in: ids('materiaId') } },
        select: { id: true, nombre: true },
      }),
    ]);
    const nombre = (
      lista: { id: number; nombre: string }[],
      id: number | null,
    ) => lista.find((x) => x.id === id)?.nombre ?? null;

    return {
      alumno: {
        id: alumno.id,
        nombre: alumno.nombre,
        numeroControl: alumno.numeroControl,
      },
      materia: materiaId ? nombre(materias, materiaId) : null,
      cambios: filas.map((f) => ({
        id: f.id,
        fecha: f.fecha,
        entidad: f.entidad,
        tipo: ENTIDAD[f.entidad],
        materia: nombre(materias, f.materiaId),
        contexto: f.contexto,
        campo:
          f.entidad === 'ASISTENCIA' || f.entidad === 'JUSTIFICANTE'
            ? f.campo === 'observacion'
              ? 'Observación'
              : ENTIDAD[f.entidad]
            : (CAMPO[f.campo] ?? f.campo),
        accion:
          f.antes == null ? 'Alta' : f.despues == null ? 'Borrado' : 'Cambio',
        antes: valor(f.campo, f.antes),
        despues: valor(f.campo, f.despues),
        usuario:
          f.usuarioId === alumno.id
            ? `${alumno.nombre} (alumno)`
            : (nombre(usuarios, f.usuarioId) ??
              (f.usuarioId ? 'Cuenta eliminada' : 'Sistema')),
        motivo: f.motivo,
      })),
    };
  }
}

const COLUMNAS = [
  'Fecha',
  'Materia',
  'Concepto',
  'Dato',
  'Antes',
  'Después',
  'Hizo el cambio',
  'Motivo',
];
const fila = (c: HistorialCambios['cambios'][number]) => [
  fechaHora(c.fecha),
  c.materia ?? '—',
  [c.tipo, c.contexto].filter(Boolean).join(' · '),
  c.campo,
  c.antes,
  c.despues,
  c.usuario,
  c.motivo ?? '',
];
const NOTA =
  'Bitácora generada por SICAT: cada alta, cambio o borrado de calificaciones, asistencias, justificantes y ajustes por unidad, con quién lo hizo.';

export function pdfHistorialCambios(h: HistorialCambios): Promise<Buffer> {
  const { doc, terminar } = crearPdfInstitucional(
    {
      titulo: 'HISTORIAL DE CAMBIOS DE CALIFICACIONES Y ASISTENCIAS',
      subtitulo: h.materia ?? undefined,
    },
    { layout: 'landscape' },
  );
  tablaDatos(doc, [
    ['Alumno', h.alumno.nombre],
    ['Número de control', h.alumno.numeroControl ?? '—'],
    ['Fecha de emisión', fechaHora(new Date())],
  ]);
  tabla(doc, {
    columnas: COLUMNAS,
    anchos: [74, 90, 120, 74, 56, 56, 90, 110],
    tamano: 8,
    filas: h.cambios.map(fila),
    vacio: 'Sin cambios registrados.',
  });
  observaciones(doc, [NOTA]);
  return terminar();
}

export async function excelHistorialCambios(
  h: HistorialCambios,
): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Historial de cambios');
  hoja.columns = [20, 26, 34, 18, 14, 14, 26, 34].map((width) => ({ width }));
  encabezadoExcel(
    libro,
    hoja,
    {
      titulo: 'Historial de cambios de calificaciones y asistencias',
      subtitulo: [h.alumno.nombre, h.alumno.numeroControl, h.materia]
        .filter(Boolean)
        .join(' · '),
    },
    COLUMNAS.length,
  );
  cabeceraExcel(hoja.addRow(COLUMNAS));
  for (const c of h.cambios) bordesExcel(hoja.addRow(fila(c)), COLUMNAS.length);
  hoja.addRow([]);
  hoja.addRow([NOTA]);
  return Buffer.from(await libro.xlsx.writeBuffer());
}
