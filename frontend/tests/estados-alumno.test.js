import { expect, test } from 'vitest'
import { estaEnRiesgo, estadoTareaAlumno, tonoCalificacion } from '../src/lib/estadosAlumno'

// Miércoles 16 de septiembre de 2026, 10:30.
const AHORA = new Date(2026, 8, 16, 10, 30)
const enDias = (dias, hora = 23) => new Date(2026, 8, 16 + dias, hora, 59).toISOString()
const item = (extra = {}, tarea = {}) => ({
  tarea: { estado: 'PUBLICADA', tipoEntrega: 'EN_LINEA', tieneFechaLimite: true, fechaLimite: enDias(3), ...tarea },
  miEntrega: null, estadoAlumno: 'PENDIENTE', puedeEditarEntrega: true, ...extra,
})
const etiqueta = (i) => estadoTareaAlumno(i, AHORA).etiqueta

test('una tarea se llama igual en todas las páginas del alumno', () => {
  expect(etiqueta(item())).toBe('Por entregar')
  expect(etiqueta(item({}, { fechaLimite: enDias(0) }))).toBe('Vence hoy')
  expect(etiqueta(item({}, { fechaLimite: enDias(-2) }))).toBe('Atrasada')
  expect(etiqueta(item({ puedeEditarEntrega: false }, { fechaLimite: enDias(-2) }))).toBe('No entregada')
  expect(etiqueta(item({}, { estado: 'CERRADA' }))).toBe('No entregada')
  expect(etiqueta(item({ miEntrega: { estadoRevision: 'INCORRECTA' }, estadoAlumno: 'INCORRECTA' }))).toBe('Para corregir')
  expect(etiqueta(item({ miEntrega: { estadoRevision: 'ENTREGADA' }, estadoAlumno: 'ENTREGADA' }))).toBe('Entregada')
  expect(etiqueta(item({ miEntrega: { estadoRevision: 'CALIFICADA' }, estadoAlumno: 'CALIFICADA' }))).toBe('Calificada')
})

test('lo que urge lleva color; lo que va bien o espera, no grita', () => {
  expect(estadoTareaAlumno(item({}, { fechaLimite: enDias(-2) }), AHORA).tono).toBe('alerta')
  expect(estadoTareaAlumno(item({ miEntrega: { estadoRevision: 'INCORRECTA' } }), AHORA).tono).toBe('aviso')
  expect(estadoTareaAlumno(item(), AHORA).tono).toBe('neutral')
})

test('en clase no hay nada que entregar', () => {
  const enClase = { tipoEntrega: 'PRESENCIAL' }
  expect(etiqueta(item({}, enClase))).toBe('En clase')
  expect(etiqueta(item({ estadoAlumno: 'NO_ENTREGADA' }, enClase))).toBe('Sin calificar')
  expect(etiqueta(item({ estadoAlumno: 'NO_ENTREGADA', miEntrega: { estadoRevision: 'NO_ENTREGADA' } }, enClase))).toBe('No presentó')
  expect(etiqueta(item({ estadoAlumno: 'CALIFICADA', miEntrega: { estadoRevision: 'CALIFICADA' } }, enClase))).toBe('Calificada')
})

test('riesgo y calificación usan las mismas reglas que el servidor', () => {
  expect(estaEnRiesgo(2, 2)).toBe(false)
  expect(estaEnRiesgo(10, 3)).toBe(true)
  expect(estaEnRiesgo(10, 2)).toBe(false)
  expect(tonoCalificacion(70)).toBe('bien')
  expect(tonoCalificacion(64)).toBe('alerta')
  expect(tonoCalificacion(null)).toBe('neutral')
})
