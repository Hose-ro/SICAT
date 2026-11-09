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

/** Semáforo binario, como en Calificaciones: 70 o más aprueba. */
export const CALIFICACION_APROBATORIA = 70
export const tonoCalificacion = (valor) =>
  typeof valor !== 'number' ? 'neutral' : valor >= CALIFICACION_APROBATORIA ? 'bien' : 'alerta'
