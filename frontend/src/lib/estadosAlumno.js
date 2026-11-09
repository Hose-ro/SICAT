import { esEnClase, plazoTarea } from './tareas'

/**
 * Lo que el alumno ve de sus tareas, su asistencia y sus calificaciones, con
 * un solo nombre y un solo color en todas las páginas. El color se reserva
 * para lo que pide acción: rojo si ya es un problema, ámbar si urge.
 */
export const TONO = {
  neutral: 'bg-muted text-muted-foreground',
  info: 'bg-primary/10 text-primary-ink',
  bien: 'bg-success/18 text-success-foreground',
  aviso: 'bg-warning/22 text-warning-foreground',
  alerta: 'bg-destructive/18 text-destructive-foreground',
}

/**
 * Estado de una tarea para el alumno. Recibe un elemento de /tareas/mis-tareas
 * (o el detalle de /tareas/:id, que trae los mismos campos).
 */
export function estadoTareaAlumno({ tarea, miEntrega, estadoAlumno, puedeEditarEntrega }, ahora = new Date()) {
  const revision = miEntrega?.estadoRevision ?? estadoAlumno
  if (esEnClase(tarea)) {
    if (revision === 'CALIFICADA') return { clave: 'calificada', etiqueta: 'Calificada', tono: 'bien' }
    if (revision === 'NO_ENTREGADA') {
      return miEntrega
        ? { clave: 'no-entregada', etiqueta: 'No presentó', tono: 'alerta' }
        : { clave: 'sin-calificar', etiqueta: 'Sin calificar', tono: 'neutral' }
    }
    if (revision === 'ENTREGADA') return { clave: 'sin-calificar', etiqueta: 'Por calificar', tono: 'neutral' }
    return { clave: 'en-clase', etiqueta: 'En clase', tono: 'neutral' }
  }
  if (revision === 'INCORRECTA') return { clave: 'corregir', etiqueta: 'Para corregir', tono: 'aviso' }
  if (revision === 'CALIFICADA') return { clave: 'calificada', etiqueta: 'Calificada', tono: 'bien' }
  if (revision === 'REVISADA') return { clave: 'revisada', etiqueta: 'Revisada', tono: 'info' }
  if (miEntrega && revision !== 'NO_ENTREGADA') return { clave: 'entregada', etiqueta: 'Entregada', tono: 'info' }

  const abierta = tarea.estado !== 'CERRADA' && puedeEditarEntrega !== false
  if (!abierta || revision === 'NO_ENTREGADA') return { clave: 'no-entregada', etiqueta: 'No entregada', tono: 'alerta' }
  const plazo = plazoTarea(tarea, ahora)
  if (plazo.vencido) return { clave: 'atrasada', etiqueta: 'Atrasada', tono: 'alerta' }
  if (plazo.dias === 0) return { clave: 'hoy', etiqueta: 'Vence hoy', tono: 'aviso' }
  return { clave: 'por-entregar', etiqueta: 'Por entregar', tono: 'neutral' }
}

// Igual que backend/src/common/riesgo.util.ts: al menos 3 registros y 30 % o
// más entre faltas y retardos.
export const MIN_REGISTROS_RIESGO = 3
export const UMBRAL_RIESGO = 0.3
export const RIESGO_FALTAS = 'En riesgo por faltas y retardos'

export function estaEnRiesgo(total, ausencias) {
  return total >= MIN_REGISTROS_RIESGO && ausencias / total >= UMBRAL_RIESGO
}

/** Cerca del riesgo: a esta distancia o menos se avisa. */
export const AVISO_CERCA_RIESGO = 3

/**
 * Qué tan lejos está el alumno del riesgo, en clases: cuántas faltas o
 * retardos seguidos lo meterían, o cuántas asistencias seguidas lo sacan.
 */
export function margenRiesgo(total, ausencias) {
  if (estaEnRiesgo(total, ausencias)) {
    let asistencias = 1
    while (estaEnRiesgo(total + asistencias, ausencias)) asistencias++
    return { enRiesgo: true, asistenciasParaSalir: asistencias, faltasParaRiesgo: 0 }
  }
  let faltas = 1
  while (!estaEnRiesgo(total + faltas, ausencias + faltas)) faltas++
  return { enRiesgo: false, asistenciasParaSalir: 0, faltasParaRiesgo: faltas }
}

/** Una línea para el alumno, o null si está lejos del riesgo. */
export function textoMargenRiesgo({ total = 0, faltas = 0, retardos = 0 }) {
  const m = margenRiesgo(total, faltas + retardos)
  if (m.enRiesgo) return { tono: 'alerta', texto: `Para salir del riesgo: ${m.asistenciasParaSalir} ${m.asistenciasParaSalir === 1 ? 'asistencia' : 'asistencias'} seguidas, sin retardo` }
  // Con muy pocos registros cualquiera queda «cerca»: se avisa desde el mínimo del servidor.
  if (total >= MIN_REGISTROS_RIESGO && m.faltasParaRiesgo <= AVISO_CERCA_RIESGO) return { tono: 'aviso', texto: `A ${m.faltasParaRiesgo} ${m.faltasParaRiesgo === 1 ? 'falta o retardo' : 'faltas o retardos'} de entrar en riesgo` }
  return null
}

/** Semáforo binario, como en Calificaciones: 70 o más aprueba. */
export const CALIFICACION_APROBATORIA = 70
export const tonoCalificacion = (valor) =>
  typeof valor !== 'number' ? 'neutral' : valor >= CALIFICACION_APROBATORIA ? 'bien' : 'alerta'

const NIVEL = { EXCELENTE: 'Excelente', NOTABLE: 'Notable', BUENO: 'Bueno', SUFICIENTE: 'Suficiente', INSUFICIENTE: 'Insuficiente' }

/** El resultado del curso que entregó el docente al cerrarlo. */
export function resultadoCurso(final) {
  if (!final || final.estado === 'PENDIENTE') return null
  const acreditada = final.estado === 'ACREDITADO'
  return {
    etiqueta: acreditada ? 'Acreditada' : 'No acreditada',
    tono: acreditada ? 'bien' : 'alerta',
    calificacion: final.final,
    nivel: NIVEL[final.nivel] ?? null,
  }
}
