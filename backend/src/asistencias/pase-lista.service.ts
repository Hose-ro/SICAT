import { contextoClase } from '../bitacora/bitacora';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EstadoAsistencia, Prisma } from '@prisma/client';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma.service';
import { PeriodosService } from '../periodos/periodos.service';
import { getCurrentAcademicPeriod } from '../common/periodo.util';

export const DURACION_PASE_MS = 2 * 60_000;
export const EXTENSION_PASE_MS = 60_000;
export const MAX_INTENTOS_PASE = 5;

type Actor = { id: number; rol: string };

/**
 * Padrón vigente de una sesión: inscripción aceptada del periodo de la clase,
 * alumno activo y, si la sesión tiene grupo, del grupo o inscrito con él.
 * Una marca anterior no hace a nadie elegible.
 */
export function padronSesion(sesion: {
  materiaId: number;
  grupoId: number | null;
  fecha: Date;
}): Prisma.InscripcionWhereInput {
  return {
    materiaId: sesion.materiaId,
    estado: 'ACEPTADA',
    periodo: getCurrentAcademicPeriod(sesion.fecha),
    alumno: { rol: 'ALUMNO', activo: true },
    ...(sesion.grupoId
      ? {
          OR: [
            { alumno: { grupoId: sesion.grupoId } },
            { grupoId: sesion.grupoId },
          ],
        }
      : {}),
  };
}

const SESION = {
  id: true,
  docenteId: true,
  materiaId: true,
  grupoId: true,
  fecha: true,
  activa: true,
  registroAtrasado: true,
  paseCodigo: true,
  paseExpiraEn: true,
  materia: { select: { id: true, nombre: true, clave: true } },
  grupo: { select: { id: true, nombre: true } },
} satisfies Prisma.ClaseSesionSelect;

const vigente = (
  sesion: { activa: boolean; paseExpiraEn: Date | null },
  ahora: Date,
) =>
  Boolean(sesion.activa && sesion.paseExpiraEn && sesion.paseExpiraEn > ahora);

/**
 * Pase de lista opcional con código de cuatro dígitos. El docente lo abre
 * para una sesión; los alumnos del padrón se registran con el código mientras
 * no venza. La marca del alumno sólo se crea: nunca pisa una que ya exista
 * (del docente, un justificante o un reintento).
 */
@Injectable()
export class PaseListaService {
  constructor(
    private prisma: PrismaService,
    private periodos: PeriodosService,
  ) {}

  private async sesionDelDocente(id: number, actor: Actor) {
    const sesion = await this.prisma.claseSesion.findUnique({
      where: { id },
      select: SESION,
    });
    if (!sesion) throw new NotFoundException('Sesión no encontrada');
    if (actor.rol !== 'ADMIN' && sesion.docenteId !== actor.id) {
      throw new ForbiddenException('No tienes acceso a esta sesión');
    }
    return sesion;
  }

  async abrir(id: number, actor: Actor) {
    const sesion = await this.sesionDelDocente(id, actor);
    if (!sesion.activa || sesion.registroAtrasado) {
      throw new ConflictException(
        'El pase con código sólo se abre durante la clase en curso.',
      );
    }
    const suspension = await this.periodos.obtenerSuspension(
      sesion.docenteId,
      sesion.fecha,
    );
    if (suspension) {
      throw new ConflictException(
        `No se pasa lista este día: ${suspension.motivo}`,
      );
    }
    // Un código nuevo invalida el anterior y reinicia los intentos.
    await this.prisma.$transaction([
      this.prisma.intentoPase.deleteMany({ where: { claseSesionId: id } }),
      this.prisma.claseSesion.update({
        where: { id },
        data: {
          paseCodigo: String(randomInt(0, 10_000)).padStart(4, '0'),
          paseExpiraEn: new Date(Date.now() + DURACION_PASE_MS),
        },
      }),
    ]);
    return this.estado(id, actor);
  }

  async extender(id: number, actor: Actor) {
    const sesion = await this.sesionDelDocente(id, actor);
    const ahora = new Date();
    const { count } = vigente(sesion, ahora)
      ? await this.prisma.claseSesion.updateMany({
          where: { id, activa: true, paseExpiraEn: { gt: ahora } },
          data: {
            paseExpiraEn: new Date(
              sesion.paseExpiraEn!.getTime() + EXTENSION_PASE_MS,
            ),
          },
        })
      : { count: 0 };
    if (!count) {
      throw new ConflictException(
        'El código ya cerró. Abre uno nuevo si hace falta.',
      );
    }
    return this.estado(id, actor);
  }

  async cerrar(id: number, actor: Actor) {
    await this.sesionDelDocente(id, actor);
    const ahora = new Date();
    await this.prisma.claseSesion.updateMany({
      where: { id, paseExpiraEn: { gt: ahora } },
      data: { paseExpiraEn: ahora },
    });
    return this.estado(id, actor);
  }

  /** Lo que ve el docente: código (sólo vigente), vencimiento y marcas guardadas. */
  async estado(id: number, actor: Actor) {
    const sesion = await this.sesionDelDocente(id, actor);
    const ahora = new Date();
    const [padron, asistencias] = await Promise.all([
      this.prisma.inscripcion.findMany({
        where: padronSesion(sesion),
        select: { alumnoId: true },
        distinct: ['alumnoId'],
      }),
      this.prisma.asistencia.findMany({
        where: { claseSesionId: id },
        select: {
          alumnoId: true,
          estado: true,
          createdAt: true,
          editadaPorId: true,
        },
      }),
    ]);
    const ids = new Set(padron.map((item) => item.alumnoId));
    const activo = vigente(sesion, ahora);
    return {
      sesionId: id,
      activo,
      abierto: Boolean(sesion.paseCodigo),
      codigo: activo ? sesion.paseCodigo : null,
      expiraEn: sesion.paseExpiraEn,
      ahora,
      padron: ids.size,
      registrados: asistencias.filter(
        (item) =>
          ids.has(item.alumnoId) &&
          (item.estado === 'ASISTENCIA' || item.estado === 'RETARDO'),
      ).length,
      marcas: asistencias.map((item) => ({
        alumnoId: item.alumnoId,
        estado: item.estado,
        hora: item.createdAt,
        porCodigo: item.editadaPorId === item.alumnoId,
      })),
    };
  }

  async registrar(sesionId: number, alumnoId: number, codigo: string) {
    const sesion = await this.prisma.claseSesion.findUnique({
      where: { id: sesionId },
      select: SESION,
    });
    if (!sesion) throw new NotFoundException('Esta clase no existe.');
    const enPadron = await this.prisma.inscripcion.count({
      where: { ...padronSesion(sesion), alumnoId },
    });
    if (!enPadron) {
      throw new ForbiddenException(
        'No estás en la lista de esta clase. Pide a tu docente que te registre.',
      );
    }

    const respuesta = (
      marca: { estado: EstadoAsistencia; createdAt: Date },
      yaRegistrada: boolean,
    ) => ({
      sesionId,
      estado: marca.estado,
      hora: marca.createdAt,
      materia: sesion.materia,
      grupo: sesion.grupo,
      yaRegistrada,
    });
    const marcaActual = () =>
      this.prisma.asistencia.findUnique({
        where: {
          claseSesionId_alumnoId: { claseSesionId: sesionId, alumnoId },
        },
        select: { estado: true, createdAt: true },
      });

    // Un reintento devuelve la marca que ya existe, con su hora original.
    const existente = await marcaActual();
    if (existente) return respuesta(existente, true);

    const ahora = new Date();
    if (!vigente(sesion, ahora)) throw this.paseCerrado();

    // El intento se cuenta antes de comparar: así los envíos en paralelo no
    // rebasan el límite.
    const [{ intentos }] = await this.prisma.$queryRaw<{ intentos: number }[]>`
      INSERT INTO "IntentoPase" ("claseSesionId", "alumnoId", "intentos")
      VALUES (${sesionId}, ${alumnoId}, 1)
      ON CONFLICT ("claseSesionId", "alumnoId")
      DO UPDATE SET "intentos" = "IntentoPase"."intentos" + 1
      RETURNING "intentos"`;
    if (intentos > MAX_INTENTOS_PASE) {
      throw new HttpException(
        'Llegaste al límite de intentos. Pide a tu docente que te marque.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Vigencia, código y escritura en una sola sentencia: si el docente cierra
    // el pase o marca al alumno a la vez, gana quien llegue primero y la marca
    // del alumno nunca pisa otra.
    // Las columnas son timestamp sin zona en UTC (como las escribe Prisma);
    // sin la conversión, Postgres usaría la zona de la sesión.
    const utc = Prisma.sql`(${ahora.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;
    // La bitácora entra en la misma sentencia (CTE), sólo si hubo marca.
    const creadas = await this.prisma.$queryRaw<
      { estado: EstadoAsistencia; createdAt: Date }[]
    >`
      WITH nueva AS (
        INSERT INTO "Asistencia" ("claseSesionId", "alumnoId", "estado", "editadaPorId", "createdAt", "updatedAt")
        SELECT s."id", ${alumnoId}, 'ASISTENCIA'::"EstadoAsistencia", ${alumnoId}, ${utc}, ${utc}
        FROM "ClaseSesion" s
        WHERE s."id" = ${sesionId} AND s."activa"
          AND s."paseCodigo" = ${codigo} AND s."paseExpiraEn" > ${utc}
        ON CONFLICT ("claseSesionId", "alumnoId") DO NOTHING
        RETURNING "id", "estado", "createdAt"
      ), bitacora AS (
        INSERT INTO "BitacoraCambio" ("entidad", "registroId", "alumnoId", "materiaId", "grupoId", "contexto", "campo", "despues", "usuarioId", "motivo", "fecha")
        SELECT 'ASISTENCIA'::"EntidadBitacora", n."id", ${alumnoId}, ${sesion.materiaId}, ${sesion.grupoId}, ${contextoClase(sesion.fecha)}, 'estado', 'ASISTENCIA', ${alumnoId}, 'Pase con código', ${utc}
        FROM nueva n
      )
      SELECT "estado", "createdAt" FROM nueva`;
    if (creadas.length) return respuesta(creadas[0], false);

    const ganadora = await marcaActual();
    if (ganadora) return respuesta(ganadora, true);

    const actual = await this.prisma.claseSesion.findUnique({
      where: { id: sesionId },
      select: { activa: true, paseExpiraEn: true },
    });
    if (!actual || !vigente(actual, ahora)) throw this.paseCerrado();

    const quedan = MAX_INTENTOS_PASE - intentos;
    throw new BadRequestException(
      quedan > 0
        ? `Código incorrecto. Te ${quedan === 1 ? 'queda 1 intento' : `quedan ${quedan} intentos`}.`
        : 'Código incorrecto. Llegaste al límite de intentos; pide a tu docente que te marque.',
    );
  }

  private paseCerrado() {
    return new GoneException(
      'El pase con código ya cerró. Pide a tu docente que te marque.',
    );
  }
}
