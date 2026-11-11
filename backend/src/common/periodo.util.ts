/*
 * Periodos escolares del instituto (TecNM): dos semestres al año, enero–junio
 * (`AAAA-A`) y agosto–diciembre (`AAAA-B`); julio es intersemestral y cuenta
 * con el B.
 *
 * El periodo en curso lo decide administración al cerrar uno y abrir el
 * siguiente (`PeriodoEscolar` ABIERTO). Mientras no haya ninguno registrado,
 * o antes de que se cargue, se deduce por la fecha como siempre.
 */

export const CLAVE_PERIODO_PATRON = /^\d{4}-[AB]$/;

/**
 * Periodo abierto por administración. Lo carga `CicloPeriodoService` al
 * arrancar y lo refresca después de cada cierre; `null` = deducir por fecha.
 */
let periodoVigente: string | null = null;

export function fijarPeriodoVigente(clave: string | null) {
  periodoVigente = clave && CLAVE_PERIODO_PATRON.test(clave) ? clave : null;
}

/** Periodo que corresponde a una fecha por el calendario, sin mirar la base. */
export function periodoPorFecha(referenceDate = new Date()): string {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth() + 1;
  const suffix = month <= 6 ? 'A' : 'B';
  return `${year}-${suffix}`;
}

/**
 * Periodo en curso. Con un periodo abierto por administración manda ése, sin
 * importar la fecha (enero puede seguir en el B mientras no se cierre); sin
 * él, se deduce de la fecha de referencia.
 */
export function getCurrentAcademicPeriod(referenceDate = new Date()): string {
  return periodoVigente ?? periodoPorFecha(referenceDate);
}

export function normalizeAcademicPeriod(period?: string | null): string {
  if (!period) return getCurrentAcademicPeriod();
  const trimmed = period.trim().toUpperCase();
  return trimmed || getCurrentAcademicPeriod();
}

/** El periodo que sigue: 2026-B → 2027-A, 2027-A → 2027-B. */
export function siguientePeriodo(clave: string): string {
  const anio = Number(clave.slice(0, 4));
  return clave.endsWith('A') ? `${anio}-B` : `${anio + 1}-A`;
}

/** "Enero–junio 2027" / "Agosto–diciembre 2026", para mostrar. */
export function etiquetaPeriodo(clave: string): string {
  const anio = clave.slice(0, 4);
  return clave.endsWith('A')
    ? `Enero–junio ${anio}`
    : `Agosto–diciembre ${anio}`;
}

/**
 * Primer día que se considera parte del periodo al mirar hacia atrás: 1 de
 * enero para el A y 1 de julio para el B (el intersemestral cuenta con el B).
 */
export function inicioDePeriodo(clave: string): Date {
  const anio = Number(clave.slice(0, 4));
  return new Date(anio, clave.endsWith('A') ? 0 : 6, 1, 0, 0, 0, 0);
}

/**
 * Primer día del periodo en curso. Marca hasta dónde se puede mirar hacia
 * atrás dentro del periodo en curso.
 */
export function getAcademicPeriodStart(referenceDate = new Date()): Date {
  return inicioDePeriodo(getCurrentAcademicPeriod(referenceDate));
}
