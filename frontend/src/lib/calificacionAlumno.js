import { normalizarDesempeno } from './desempeno'

/** La calificación de una fila del reporte: la capturada o, si no, la calculada. */
export function getCalificacionFinal(row) {
  return row.calificacionFinal ?? row.calificacionSugerida
}

// El semáforo lo calcula el servidor; un reporte sin `desempeno` (servidor
// anterior) se traduce de `estado`.
const DESEMPENO_DE_ESTADO = { APROBADO: 'APROBADO', REQUIERE_ATENCION: 'REPROBADO', PENDIENTE: 'SIN_CALIFICAR' }
export const desempenoDe = (row) =>
  normalizarDesempeno(row?.desempeno, getCalificacionFinal(row ?? {})) ?? DESEMPENO_DE_ESTADO[row?.estado] ?? 'SIN_CALIFICAR'
