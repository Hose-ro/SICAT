import { plazoTarea } from './tareas'
import { estadoTareaAlumno } from './estadosAlumno'

// Estado compartido (lib/estadosAlumno) → motivo para ordenar lo pendiente.
const MOTIVO_DE_ESTADO = { corregir: 'corregir', atrasada: 'atrasada', hoy: 'hoy', 'por-entregar': 'pendiente' }
const ORDEN_MOTIVO = { corregir: 0, atrasada: 1, hoy: 2, pendiente: 3 }

const normalizar = (texto) =>
  String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
const aMinutos = (hora) => {
  const [h, m] = String(hora ?? '0:0').split(':').map(Number)
  return h * 60 + m
}

/**
 * Lo que el alumno todavía puede hacer: entregar lo que no ha entregado y
 * corregir lo que le devolvieron. Primero lo urgente.
 */
export function tareasPorHacer(items, ahora = new Date()) {
  return items
    .filter(({ tarea, miEntrega, puedeEditarEntrega }) =>
      puedeEditarEntrega && tarea.estado !== 'CERRADA' &&
      (!miEntrega || miEntrega.estadoRevision === 'INCORRECTA'))
    .map((item) => {
      const estado = estadoTareaAlumno(item, ahora)
      return { ...item, plazo: plazoTarea(item.tarea, ahora), estado, motivo: MOTIVO_DE_ESTADO[estado.clave] ?? 'pendiente' }
    })
    .sort((a, b) =>
      ORDEN_MOTIVO[a.motivo] - ORDEN_MOTIVO[b.motivo] ||
      (a.plazo.dias ?? Infinity) - (b.plazo.dias ?? Infinity))
}

/** Clases de hoy en orden, marcando la que está en curso y la que sigue. */
export function clasesDeHoy(horarios, ahora = new Date()) {
  const dia = normalizar(ahora.toLocaleDateString('es-MX', { weekday: 'long' }))
  const minutos = ahora.getHours() * 60 + ahora.getMinutes()
  const deHoy = horarios
    .filter((h) => String(h.dias ?? '').split(',').some((d) => normalizar(d) === dia))
    .sort((a, b) => aMinutos(a.horaInicio) - aMinutos(b.horaInicio))
  let siguienteMarcada = false
  return deHoy.map((h) => {
    let estado = 'pendiente'
    if (aMinutos(h.horaFin) <= minutos) estado = 'terminada'
    else if (aMinutos(h.horaInicio) <= minutos) estado = 'ahora'
    else if (!siguienteMarcada) {
      estado = 'siguiente'
      siguienteMarcada = true
    }
    return { ...h, estado }
  })
}

const claveDia = (fecha) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`

/** El próximo día sin clases si cae en los siguientes `dias` días (hoy incluido). */
export function proximoDiaSinClases(dias, ahora = new Date(), alcance = 7) {
  const hoy = claveDia(ahora)
  const limite = claveDia(new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + alcance))
  return [...dias]
    .filter((d) => d.fecha >= hoy && d.fecha <= limite)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))[0] ?? null
}

/** «martes 10 de noviembre» a partir de «2026-11-10», sin corrimiento de zona. */
export function fechaDeClave(clave) {
  const [y, m, d] = clave.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
}
