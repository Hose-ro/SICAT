const cuenta = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

/**
 * El resumen de una lista o de un periodo, siempre con las mismas palabras y en
 * el mismo orden que los botones de pasar lista: asistencias, retardos, faltas, justificados.
 * Los justificados sólo se mencionan si se piden o si hay alguno.
 */
export function resumenAsistencia(resumen, { justificados = 'siHay' } = {}) {
  const r = resumen ?? {}
  const j = r.justificados ?? 0
  return [
    cuenta(r.asistencias ?? 0, 'asistencia', 'asistencias'),
    cuenta(r.retardos ?? 0, 'retardo', 'retardos'),
    cuenta(r.faltas ?? 0, 'falta', 'faltas'),
    (justificados === 'siempre' || j > 0) && cuenta(j, 'justificado', 'justificados'),
  ].filter(Boolean).join(' · ')
}
