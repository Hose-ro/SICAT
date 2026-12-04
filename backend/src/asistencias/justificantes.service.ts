import { cambios, contextoClase, opsBitacora } from '../bitacora/bitacora';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { extname } from 'node:path';
import type { Options } from 'multer';
import { Prisma, Rol, TipoNotificacion } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { validatedUploadStorage } from '../common/uploads/validated-upload';
import { zonaHoraria } from '../common/zona-horaria.util';

type Actor = { id: number; rol: Rol };

/** El comprobante va en la BD (como el acta firmada): foto o PDF, 5 MB. */
export const MAX_COMPROBANTE = 5 * 1024 * 1024;
const EXTENSIONES_COMPROBANTE = new Set([
  '.pdf',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
]);

export const comprobanteUploadOptions: Options = {
  storage: validatedUploadStorage({ maxBytes: MAX_COMPROBANTE }),
  fileFilter: (_request, file, callback) => {
    if (
      !EXTENSIONES_COMPROBANTE.has(extname(file.originalname).toLowerCase())
    ) {
      const error = new BadRequestException(
        'El comprobante debe ser una foto (JPG, PNG) o un PDF',
      ) as unknown as Error;
      callback(error);
      return;
    }
    callback(null, true);
  },
  limits: { files: 1, fileSize: MAX_COMPROBANTE },
};

/** Todo menos el archivo: la lista nunca carga los bytes. */
const RESUMEN = {
  id: true,
  motivo: true,
  estado: true,
  archivoNombre: true,
  archivoMime: true,
  archivoTamano: true,
  respuesta: true,
  revisadoEn: true,
  createdAt: true,
} satisfies Prisma.JustificanteSelect;

const DETALLE = {
  ...RESUMEN,
  asistencia: {
    select: {
      id: true,
      estado: true,
      alumno: { select: { id: true, nombre: true, numeroControl: true } },
      claseSesion: {
        select: {
          id: true,
          fecha: true,
          docenteId: true,
          unidadRef: { select: { nombre: true } },
          unidad: true,
          materia: { select: { id: true, nombre: true } },
          grupo: { select: { id: true, nombre: true } },
        },
      },
    },
  },
} satisfies Prisma.JustificanteSelect;

type Detalle = Prisma.JustificanteGetPayload<{ select: typeof DETALLE }>;

function fechaCorta(fecha: Date) {
  return fecha.toLocaleDateString('es-MX', {
    timeZone: zonaHoraria(),
    day: 'numeric',
    month: 'long',
  });
}

function aSalida({ asistencia, ...justificante }: Detalle) {
  const sesion = asistencia.claseSesion;
  return {
    ...justificante,
    alumno: asistencia.alumno,
    sesion: {
      id: sesion.id,
      fecha: sesion.fecha,
      unidad: sesion.unidadRef?.nombre ?? `Unidad ${sesion.unidad}`,
      materia: sesion.materia,
      grupo: sesion.grupo,
    },
  };
}

@Injectable()
export class JustificantesService {
  constructor(
    private prisma: PrismaService,
    private notificaciones: NotificacionesService,
  ) {}

  /**
   * El alumno manda el motivo (y si quiere, un comprobante). La falta sigue
   * siendo falta hasta que el docente que pasó lista lo acepte. Si se lo
   * rechazaron, puede volver a mandarlo.
   */
  async solicitar(
    alumnoId: number,
    asistenciaId: number,
    motivo: string,
    archivo?: { originalname: string; buffer?: Buffer; mimetype?: string },
  ) {
    const asistencia = await this.prisma.asistencia.findUnique({
      where: { id: asistenciaId },
      include: {
        justificante: { select: { estado: true } },
        claseSesion: {
          select: {
            docenteId: true,
            fecha: true,
            materiaId: true,
            grupoId: true,
            materia: { select: { nombre: true } },
          },
        },
        alumno: { select: { nombre: true } },
      },
    });
    if (!asistencia) throw new NotFoundException('Asistencia no encontrada');
    if (asistencia.alumnoId !== alumnoId) throw new ForbiddenException();
    if (asistencia.estado !== 'FALTA') {
      throw new ConflictException('Sólo se pueden justificar faltas');
    }
    if (asistencia.justificante?.estado === 'PENDIENTE') {
      throw new ConflictException('Tu justificante ya está en revisión');
    }

    const datos = {
      motivo: motivo.trim().slice(0, 1000),
      estado: 'PENDIENTE' as const,
      respuesta: null,
      revisadoPorId: null,
      revisadoEn: null,
      ...(archivo?.buffer
        ? {
            archivoNombre: archivo.originalname.slice(0, 255),
            archivoMime: archivo.mimetype ?? 'application/octet-stream',
            archivoTamano: archivo.buffer.length,
            archivo: new Uint8Array(archivo.buffer),
          }
        : {
            archivoNombre: null,
            archivoMime: null,
            archivoTamano: null,
            archivo: null,
          }),
    };
    const { claseSesion } = asistencia;
    const [justificante] = await this.prisma.$transaction([
      this.prisma.justificante.upsert({
        where: { asistenciaId },
        create: { asistenciaId, ...datos },
        update: { ...datos, createdAt: new Date() },
        select: RESUMEN,
      }),
      ...opsBitacora(
        this.prisma,
        cambios(
          {
            entidad: 'JUSTIFICANTE',
            registroId: asistenciaId,
            alumnoId,
            materiaId: claseSesion.materiaId,
            grupoId: claseSesion.grupoId,
            contexto: contextoClase(claseSesion.fecha),
            usuarioId: alumnoId,
            motivo: datos.motivo.slice(0, 500),
          },
          { estado: asistencia.justificante?.estado },
          { estado: 'PENDIENTE' },
          ['estado'],
        ),
      ),
    ]);

    await this.notificaciones.crear({
      usuarioId: claseSesion.docenteId,
      tipo: TipoNotificacion.JUSTIFICANTE_NUEVO,
      titulo: `Justificante de ${asistencia.alumno.nombre}`,
      mensaje: `Falta del ${fechaCorta(claseSesion.fecha)} en ${claseSesion.materia.nombre}.`,
      referenciaId: justificante.id,
      referenciaTipo: 'Justificante',
    });
    return justificante;
  }

  /** Los de las clases que el docente pasó lista. Pendientes primero. */
  async listar(actor: Actor, revisados = false) {
    const items = await this.prisma.justificante.findMany({
      where: {
        asistencia: {
          // Si el docente ya cambió la falta al pasar lista, no queda nada que decidir.
          ...(revisados ? {} : { estado: 'FALTA' }),
          ...(actor.rol === 'ADMIN'
            ? {}
            : { claseSesion: { docenteId: actor.id } }),
        },
        ...(revisados
          ? {
              estado: { in: ['ACEPTADO', 'RECHAZADO'] },
              revisadoEn: { gte: new Date(Date.now() - 60 * 86400000) },
            }
          : { estado: 'PENDIENTE' }),
      },
      select: DETALLE,
      orderBy: revisados ? { revisadoEn: 'desc' } : { createdAt: 'asc' },
      take: 200,
    });
    return items.map(aSalida);
  }

  async revisar(
    actor: Actor,
    id: number,
    aceptar: boolean,
    respuesta?: string,
  ) {
    const actual = await this.obtener(actor, id);
    if (actual.estado !== 'PENDIENTE') {
      throw new ConflictException('Este justificante ya se revisó');
    }
    if (actual.asistencia.estado !== 'FALTA') {
      throw new ConflictException(
        'La asistencia ya no es falta; ya no hace falta justificarla',
      );
    }
    const texto = respuesta?.trim() ? respuesta.trim().slice(0, 500) : null;
    const sesionRevisada = actual.asistencia.claseSesion;
    const base = {
      registroId: actual.asistencia.id,
      alumnoId: actual.asistencia.alumno.id,
      materiaId: sesionRevisada.materia.id,
      contexto: contextoClase(sesionRevisada.fecha),
      usuarioId: actor.id,
    };
    const [revisado] = await this.prisma.$transaction([
      this.prisma.justificante.update({
        where: { id },
        data: {
          estado: aceptar ? 'ACEPTADO' : 'RECHAZADO',
          respuesta: texto,
          revisadoPorId: actor.id,
          revisadoEn: new Date(),
        },
        select: DETALLE,
      }),
      ...(aceptar
        ? [
            this.prisma.asistencia.update({
              where: { id: actual.asistencia.id },
              data: { estado: 'JUSTIFICADA', editadaPorId: actor.id },
            }),
          ]
        : []),
      ...opsBitacora(this.prisma, [
        ...cambios(
          { ...base, entidad: 'JUSTIFICANTE', motivo: texto },
          { estado: 'PENDIENTE' },
          { estado: aceptar ? 'ACEPTADO' : 'RECHAZADO' },
          ['estado'],
        ),
        ...(aceptar
          ? cambios(
              {
                ...base,
                entidad: 'ASISTENCIA',
                motivo: 'Justificante aceptado',
              },
              { estado: 'FALTA' },
              { estado: 'JUSTIFICADA' },
              ['estado'],
            )
          : []),
      ]),
    ]);

    const sesion = actual.asistencia.claseSesion;
    await this.notificaciones.crear({
      usuarioId: actual.asistencia.alumno.id,
      tipo: TipoNotificacion.JUSTIFICANTE_REVISADO,
      titulo: aceptar ? 'Falta justificada' : 'Justificante no aceptado',
      mensaje: `${sesion.materia.nombre}, ${fechaCorta(sesion.fecha)}${texto ? `: ${texto}` : '.'}`,
      referenciaId: sesion.materia.id,
      referenciaTipo: 'Materia',
    });
    return aSalida(revisado);
  }

  /** El comprobante, para el alumno que lo subió o el docente que lo revisa. */
  async archivo(actor: Actor, id: number) {
    const justificante = await this.prisma.justificante.findUnique({
      where: { id },
      select: {
        archivo: true,
        archivoNombre: true,
        archivoMime: true,
        asistencia: {
          select: {
            alumnoId: true,
            claseSesion: { select: { docenteId: true } },
          },
        },
      },
    });
    if (!justificante)
      throw new NotFoundException('Justificante no encontrado');
    const { asistencia } = justificante;
    const puede =
      actor.rol === 'ADMIN' ||
      (actor.rol === 'ALUMNO' && asistencia.alumnoId === actor.id) ||
      (actor.rol === 'DOCENTE' &&
        asistencia.claseSesion.docenteId === actor.id);
    if (!puede) throw new ForbiddenException();
    if (!justificante.archivo) throw new NotFoundException('Sin comprobante');
    return {
      nombre: justificante.archivoNombre ?? 'comprobante',
      mime: justificante.archivoMime ?? 'application/octet-stream',
      contenido: Buffer.from(justificante.archivo),
    };
  }

  private async obtener(actor: Actor, id: number) {
    const justificante = await this.prisma.justificante.findUnique({
      where: { id },
      select: DETALLE,
    });
    if (!justificante)
      throw new NotFoundException('Justificante no encontrado');
    if (
      actor.rol !== 'ADMIN' &&
      justificante.asistencia.claseSesion.docenteId !== actor.id
    ) {
      throw new ForbiddenException('Sólo lo revisa el docente que pasó lista');
    }
    return justificante;
  }
}
