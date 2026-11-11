import { ModalidadGrupo } from '@prisma/client';
import { periodoCanonicoDeGrupo } from '../jefes-carrera/supervision.utils';

/*
 * Reglas del cierre de periodo (acordadas con el instituto, nov-2026):
 *  - los alumnos suben de semestre en automático, también los que reprobaron
 *    alguna materia (la recursan aparte);
 *  - el último semestre es el 12°: quien ya está ahí no sube más;
 *  - los grupos pueden copiarse como base del nuevo periodo, un semestre más
 *    arriba (3°A → 4°A) y con sus alumnos, pero sin horarios ni materias:
 *    al capturar los horarios nuevos se inscribe a los alumnos del grupo.
 */

export const SEMESTRE_MAXIMO = 12;

export function semestreSiguiente(
  semestre: number | null | undefined,
): number | null {
  if (semestre == null || !Number.isInteger(semestre) || semestre < 1)
    return null;
  return Math.min(semestre + 1, SEMESTRE_MAXIMO);
}

/**
 * Nombre del grupo en el semestre siguiente. La convención del plantel pone
 * el semestre delante de la clave de carrera (103A, 806-SA, 1003A): se cambia
 * ese prefijo. Un nombre libre que no la sigue se conserva tal cual.
 */
export function nombreGrupoSiguiente(nombre: string, semestre: number) {
  const siguiente = semestre + 1;
  const conCarrera = new RegExp(`^${semestre}(?=\\d{2}(?!\\d))`);
  if (conCarrera.test(nombre))
    return nombre.replace(conCarrera, `${siguiente}`);
  const soloSemestre = new RegExp(`^${semestre}(?=[^\\d]|$)`);
  if (soloSemestre.test(nombre))
    return nombre.replace(soloSemestre, `${siguiente}`);
  return nombre;
}

export type GrupoParaCierre = {
  id: number;
  nombre: string;
  semestre: number;
  seccion: string;
  carreraId: number;
  modalidad: ModalidadGrupo;
  periodo: string;
  createdAt: Date;
};

export type AlumnoParaCierre = {
  id: number;
  semestre: number | null;
  grupoId: number | null;
};

export type CopiaPlaneada = {
  origenId: number;
  nombre: string;
  semestre: number;
  seccion: string;
  carreraId: number;
  modalidad: ModalidadGrupo;
  /** Grupo del nuevo periodo que ya existía con esa clave: se reutiliza. */
  existenteId: number | null;
};

export type MotivoSinCopia = 'ULTIMO_SEMESTRE' | 'EXCLUIDO' | 'SIN_COPIA';

export type AlumnoPlaneado = {
  id: number;
  semestre: number | null;
  /**
   * A qué grupo va: `null` = se queda sin grupo; un número = la copia del
   * grupo con ese id de origen. Sin la propiedad, conserva el suyo.
   */
  copiaDe?: number | null;
};

export type PlanCierre = {
  clave: string;
  siguiente: string;
  archivar: number[];
  /** Grupos que ya pertenecen al periodo siguiente: no se tocan. */
  conservar: number[];
  copias: CopiaPlaneada[];
  sinCopia: Array<{ origenId: number; motivo: MotivoSinCopia }>;
  alumnos: AlumnoPlaneado[];
  conteos: {
    promovidos: number;
    enUltimoSemestre: number;
    sinSemestre: number;
    quedanSinGrupo: number;
    pasanACopia: number;
  };
};

const claveGrupo = (g: {
  semestre: number;
  seccion: string;
  carreraId: number;
  modalidad: ModalidadGrupo;
}) => `${g.carreraId}:${g.modalidad}:${g.semestre}:${g.seccion}`;

/**
 * Qué hace el cierre de `clave`, sin tocar la base. Sirve igual para la vista
 * previa que para aplicar el cierre, así lo que se muestra es lo que pasa.
 *
 * `grupos` son los grupos activos; los que ya son del periodo siguiente
 * (alguien los creó antes de cerrar) se conservan con sus alumnos.
 */
export function planearCierre({
  clave,
  siguiente,
  grupos,
  alumnos,
  copiarGrupos,
  gruposSinCopiar = [],
}: {
  clave: string;
  siguiente: string;
  grupos: GrupoParaCierre[];
  alumnos: AlumnoParaCierre[];
  copiarGrupos: boolean;
  gruposSinCopiar?: number[];
}): PlanCierre {
  const delSiguiente = (grupo: GrupoParaCierre) =>
    periodoCanonicoDeGrupo(grupo.periodo, grupo.createdAt) === siguiente;
  const conservados = grupos.filter(delSiguiente);
  const archivados = grupos.filter((grupo) => !delSiguiente(grupo));
  const excluidos = new Set(gruposSinCopiar);
  const existentes = new Map(
    conservados.map((grupo) => [claveGrupo(grupo), grupo.id]),
  );

  const copias: CopiaPlaneada[] = [];
  const sinCopia: PlanCierre['sinCopia'] = [];
  for (const grupo of [...archivados].sort((a, b) => a.id - b.id)) {
    if (grupo.semestre >= SEMESTRE_MAXIMO) {
      sinCopia.push({ origenId: grupo.id, motivo: 'ULTIMO_SEMESTRE' });
      continue;
    }
    if (!copiarGrupos) {
      sinCopia.push({ origenId: grupo.id, motivo: 'SIN_COPIA' });
      continue;
    }
    if (excluidos.has(grupo.id)) {
      sinCopia.push({ origenId: grupo.id, motivo: 'EXCLUIDO' });
      continue;
    }
    const destino = {
      semestre: grupo.semestre + 1,
      seccion: grupo.seccion,
      carreraId: grupo.carreraId,
      modalidad: grupo.modalidad,
    };
    const llave = claveGrupo(destino);
    // Dos grupos viejos no pueden caer en la misma sección nueva.
    if (copias.some((copia) => claveGrupo(copia) === llave)) {
      sinCopia.push({ origenId: grupo.id, motivo: 'EXCLUIDO' });
      continue;
    }
    copias.push({
      origenId: grupo.id,
      nombre: nombreGrupoSiguiente(grupo.nombre, grupo.semestre),
      ...destino,
      existenteId: existentes.get(llave) ?? null,
    });
  }

  const porId = new Map(archivados.map((grupo) => [grupo.id, grupo]));
  const conCopia = new Set(copias.map((copia) => copia.origenId));
  const conteos: PlanCierre['conteos'] = {
    promovidos: 0,
    enUltimoSemestre: 0,
    sinSemestre: 0,
    quedanSinGrupo: 0,
    pasanACopia: 0,
  };
  const planeados: AlumnoPlaneado[] = [];
  for (const alumno of alumnos) {
    const grupo = alumno.grupoId != null ? porId.get(alumno.grupoId) : null;
    // Ya acomodado en un grupo del periodo siguiente: no se toca.
    if (alumno.grupoId != null && !grupo) continue;

    const actual = alumno.semestre ?? grupo?.semestre ?? null;
    const nuevo = semestreSiguiente(actual);
    if (actual == null) conteos.sinSemestre += 1;
    else if (actual >= SEMESTRE_MAXIMO) conteos.enUltimoSemestre += 1;
    else conteos.promovidos += 1;

    const planeado: AlumnoPlaneado = { id: alumno.id, semestre: nuevo };
    if (grupo) {
      planeado.copiaDe = conCopia.has(grupo.id) ? grupo.id : null;
      if (planeado.copiaDe == null) conteos.quedanSinGrupo += 1;
      else conteos.pasanACopia += 1;
    }
    if (planeado.semestre !== alumno.semestre || 'copiaDe' in planeado)
      planeados.push(planeado);
  }

  return {
    clave,
    siguiente,
    archivar: archivados.map((grupo) => grupo.id),
    conservar: conservados.map((grupo) => grupo.id),
    copias,
    sinCopia,
    alumnos: planeados,
    conteos,
  };
}

/**
 * Agrupa los cambios de alumnos por destino para aplicarlos con pocos
 * `updateMany` en lugar de uno por alumno.
 */
export function lotesDeAlumnos(
  alumnos: AlumnoPlaneado[],
  grupoDeCopia: Map<number, number>,
) {
  const lotes = new Map<
    string,
    { semestre: number | null; grupoId?: number | null; ids: number[] }
  >();
  for (const alumno of alumnos) {
    const grupoId =
      alumno.copiaDe === undefined
        ? undefined
        : alumno.copiaDe === null
          ? null
          : (grupoDeCopia.get(alumno.copiaDe) ?? null);
    const llave = `${alumno.semestre}|${grupoId === undefined ? '-' : grupoId}`;
    const lote = lotes.get(llave) ?? {
      semestre: alumno.semestre,
      ...(grupoId === undefined ? {} : { grupoId }),
      ids: [],
    };
    lote.ids.push(alumno.id);
    lotes.set(llave, lote);
  }
  return [...lotes.values()];
}
