import { EntidadBitacora, Prisma } from '@prisma/client';
import { zonaHoraria } from '../common/zona-horaria.util';

/*
 * Bitácora de cambios (BitacoraCambio). Los servicios arman los renglones con
 * `cambios()` y los escriben en la misma transacción que el cambio, con
 * `opsBitacora()` (transacción en arreglo) o `registrar()` (interactiva).
 */

export type Renglon = Prisma.BitacoraCambioCreateManyInput;
type Base = Omit<Renglon, 'campo' | 'antes' | 'despues' | 'entidad'> & {
  entidad: EntidadBitacora;
};
type Cliente = Pick<Prisma.TransactionClient, 'bitacoraCambio'>;

export const CAMPOS_CALIFICACION = [
  'calificacionManual',
  'puntosExtra',
  'observacion',
  'calificacionSegunda',
  'segundaNoPresento',
] as const;

// `false` cuenta como vacío: así un alta no deja "segundaNoPresento: false".
const texto = (valor: unknown) => {
  if (valor == null || valor === false) return null;
  if (valor instanceof Date) return valor.toISOString();
  return (
    typeof valor === 'object' ? JSON.stringify(valor) : String(valor as string)
  ).slice(0, 300);
};

/**
 * Un renglón por cada campo que cambió. `antes` null = alta; `despues` null =
 * borrado. En `despues`, un campo `undefined` es que no se tocó.
 */
export function cambios(
  base: Base,
  antes: object | null,
  despues: object | null,
  campos: readonly string[],
): Renglon[] {
  const de = (fila: object | null, campo: string) =>
    (fila as Record<string, unknown> | null)?.[campo];
  return campos.flatMap((campo) => {
    if (despues && de(despues, campo) === undefined) return [];
    const a = texto(de(antes, campo));
    const d = texto(de(despues, campo));
    return a === d ? [] : [{ ...base, campo, antes: a, despues: d }];
  });
}

/** Para `$transaction([...])`: ninguna operación si no hay renglones. */
export function opsBitacora(prisma: Cliente, renglones: Renglon[]) {
  return renglones.length
    ? [prisma.bitacoraCambio.createMany({ data: renglones })]
    : [];
}

/** Para transacciones interactivas. */
export async function registrar(tx: Cliente, renglones: Renglon[]) {
  if (renglones.length) await tx.bitacoraCambio.createMany({ data: renglones });
}

/** "Unidad 2: Modelado"; si el nombre ya dice "Unidad 2", sólo el nombre. */
export function contextoUnidad(unidad?: {
  orden?: number | null;
  nombre?: string | null;
}) {
  if (!unidad) return null;
  const prefijo = unidad.orden != null ? `Unidad ${unidad.orden}` : null;
  if (!unidad.nombre || unidad.nombre === prefijo) return prefijo;
  return prefijo && !unidad.nombre.startsWith(`${prefijo}`)
    ? `${prefijo}: ${unidad.nombre}`
    : unidad.nombre;
}

export const contextoClase = (fecha: Date) =>
  `Clase del ${new Date(fecha).toLocaleDateString('es-MX', { timeZone: zonaHoraria(), day: '2-digit', month: '2-digit', year: 'numeric' })}`;

/**
 * Deja en la bitácora las asistencias y calificaciones que un borrado masivo
 * (unidad, materia, cuenta) se va a llevar. Llamarlo antes de los deleteMany,
 * dentro de la misma transacción.
 */
export async function registrarBorrados(
  tx: Prisma.TransactionClient,
  where: {
    asistencias: Prisma.AsistenciaWhereInput;
    calificaciones: Prisma.CalificacionUnidadWhereInput;
  },
  usuarioId: number | null | undefined,
  motivo: string,
) {
  const [asistencias, calificaciones] = await Promise.all([
    tx.asistencia.findMany({
      where: where.asistencias,
      select: {
        id: true,
        alumnoId: true,
        estado: true,
        observacion: true,
        claseSesion: {
          select: { materiaId: true, grupoId: true, fecha: true },
        },
      },
    }),
    tx.calificacionUnidad.findMany({
      where: where.calificaciones,
      select: {
        id: true,
        alumnoId: true,
        materiaId: true,
        grupoId: true,
        unidad: { select: { orden: true, nombre: true } },
        calificacionManual: true,
        puntosExtra: true,
        observacion: true,
        calificacionSegunda: true,
        segundaNoPresento: true,
      },
    }),
  ]);
  await registrar(tx, [
    ...asistencias.flatMap((a) =>
      cambios(
        {
          entidad: 'ASISTENCIA',
          registroId: a.id,
          alumnoId: a.alumnoId,
          materiaId: a.claseSesion.materiaId,
          grupoId: a.claseSesion.grupoId,
          contexto: contextoClase(a.claseSesion.fecha),
          usuarioId,
          motivo,
        },
        a,
        null,
        ['estado', 'observacion'],
      ),
    ),
    ...calificaciones.flatMap((c) =>
      cambios(
        {
          entidad: 'CALIFICACION',
          registroId: c.id,
          alumnoId: c.alumnoId,
          materiaId: c.materiaId,
          grupoId: c.grupoId,
          contexto: contextoUnidad(c.unidad),
          usuarioId,
          motivo,
        },
        c,
        null,
        CAMPOS_CALIFICACION,
      ),
    ),
  ]);
}

/** Foto de los ajustes por unidad del grupo, por unidad y nombre de criterio. */
export async function fotoAjustes(
  tx: Prisma.TransactionClient,
  materiaId: number,
  grupoId: number,
) {
  const filas = await tx.categoriaPesoUnidad.findMany({
    where: { grupoId, categoria: { materiaId } },
    select: {
      peso: true,
      meta: true,
      unidad: { select: { orden: true, nombre: true } },
      categoria: { select: { nombre: true } },
    },
  });
  return new Map(
    filas.map((f) => [
      `${contextoUnidad(f.unidad)} · ${f.categoria.nombre}`,
      { peso: f.peso, meta: f.meta },
    ]),
  );
}

/** Compara con la foto previa y deja un renglón por porcentaje o meta que cambió. */
export async function registrarAjustes(
  tx: Prisma.TransactionClient,
  antes: Awaited<ReturnType<typeof fotoAjustes>>,
  base: { materiaId: number; grupoId: number; usuarioId: number },
) {
  const despues = await fotoAjustes(tx, base.materiaId, base.grupoId);
  const claves = new Set([...antes.keys(), ...despues.keys()]);
  await registrar(
    tx,
    [...claves].flatMap((contexto) =>
      cambios(
        { entidad: 'AJUSTE_UNIDAD', contexto: contexto.slice(0, 200), ...base },
        antes.get(contexto) ?? null,
        despues.get(contexto) ?? null,
        ['peso', 'meta'],
      ),
    ),
  );
}
