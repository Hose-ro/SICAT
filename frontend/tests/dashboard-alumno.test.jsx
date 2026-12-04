import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../src/api/axios', () => ({ default: { get: vi.fn() } }))
import api from '../src/api/axios'
import DashboardAlumno from '../src/pages/alumno/DashboardAlumno'
import { clasesDeHoy, proximaClase, proximoDiaSinClases, tareasPorHacer } from '../src/lib/inicioAlumno'
import { useAuthStore } from '../src/store/authStore'
import { claveRecorrido } from '../src/components/onboarding/recorridos'

// Miércoles 16 de septiembre de 2026, 10:30.
const AHORA = new Date(2026, 8, 16, 10, 30)
const enDias = (dias, hora = 23) => new Date(2026, 8, 16 + dias, hora, 59).toISOString()
const tarea = (id, titulo, fechaLimite, extra = {}) => ({
 tarea: { id, titulo, estado: 'PUBLICADA', tieneFechaLimite: Boolean(fechaLimite), fechaLimite, materia: { id: 1, nombre: 'Cálculo' } },
 miEntrega: null, puedeEditarEntrega: true, ...extra,
})

const tareas = [
 tarea(1, 'Ensayo', enDias(3)),
 tarea(2, 'Práctica 1', enDias(0)),
 tarea(3, 'Mapa mental', enDias(-2, 9)),
 tarea(4, 'Reporte', enDias(5), { miEntrega: { estadoRevision: 'INCORRECTA' } }),
 tarea(5, 'Examen', enDias(-5), { miEntrega: { estadoRevision: 'CALIFICADA', calificacion: 95, observacion: 'Excelente trabajo', fechaRevision: enDias(-1) } }),
 tarea(6, 'Ya entregada', enDias(2), { miEntrega: { estadoRevision: 'ENTREGADA' } }),
 tarea(7, 'Cerrada', enDias(-1), { tarea: { id: 7, titulo: 'Cerrada', estado: 'CERRADA' }, puedeEditarEntrega: false }),
]
const horarios = [
 { id: 1, dias: 'Lunes,Miércoles', horaInicio: '10:00', horaFin: '11:00', materia: { nombre: 'Cálculo' }, aula: { nombre: 'Aula 3' }, docente: { nombre: 'Prof. Ruiz' } },
 { id: 2, dias: 'Miercoles', horaInicio: '12:00', horaFin: '13:00', materia: { nombre: 'Redes' } },
 { id: 3, dias: 'Miercoles', horaInicio: '08:00', horaFin: '09:00', materia: { nombre: 'Física' } },
 { id: 4, dias: 'Martes', horaInicio: '09:00', horaFin: '10:00', materia: { nombre: 'Química' } },
]
const asistencias = [
 { materia: { id: 1, nombre: 'Cálculo' }, resumen: { total: 10, faltas: 1, retardos: 0, porcentaje: 90, enRiesgo: false } },
 { materia: { id: 2, nombre: 'Redes' }, resumen: { total: 6, faltas: 2, retardos: 1, porcentaje: 50, enRiesgo: true } },
 { materia: { id: 3, nombre: 'Física' }, resumen: { total: 0, faltas: 0, retardos: 0, porcentaje: 0, enRiesgo: false } },
]
const diasSinClases = [{ fecha: '2026-09-18', motivo: 'Congreso', institucional: false, materias: ['Redes'] }]
const claseActiva = { id: 40, materia: { id: 1, nombre: 'Cálculo' }, docente: { nombre: 'Prof. Ruiz' }, horarioMateria: { aula: { nombre: 'Aula 3' } } }

function servir(fallas = []) {
 const datos = {
  '/tareas/mis-tareas': tareas,
  '/asistencias/mis-resumen': asistencias,
  '/horarios/mis-horarios-alumno': { horarios },
  '/periodos/actual/dias-sin-clases': diasSinClases,
  '/clases/mis-clases-activas': [claseActiva],
 }
 api.get.mockImplementation((url) => (fallas.includes(url) ? Promise.reject(new Error('caído')) : Promise.resolve({ data: datos[url] })))
}

beforeEach(() => {
 vi.clearAllMocks()
 vi.useFakeTimers({ now: AHORA, shouldAdvanceTime: true })
 useAuthStore.setState({ user: { id: 9, nombre: 'Ana Pérez', rol: 'ALUMNO' } })
 // Ya vio «Cómo funciona SICAT»; si no, el recorrido cubre el inicio.
 localStorage.setItem(claveRecorrido('alumno', 9), 'vista')
 servir()
})
afterEach(() => vi.useRealTimers())

test('lo pendiente va primero por urgencia: corregir, atrasadas, hoy y luego por fecha', () => {
 const lista = tareasPorHacer(tareas, AHORA)
 expect(lista.map((t) => [t.tarea.titulo, t.motivo])).toEqual([
  ['Reporte', 'corregir'], ['Mapa mental', 'atrasada'], ['Práctica 1', 'hoy'], ['Ensayo', 'pendiente'],
 ])
})

test('las clases de hoy se ordenan y marcan la que está en curso y la que sigue', () => {
 expect(clasesDeHoy(horarios, AHORA).map((c) => [c.materia.nombre, c.estado])).toEqual([
  ['Física', 'terminada'], ['Cálculo', 'ahora'], ['Redes', 'siguiente'],
 ])
})

test('el inicio dice qué urge, qué hay por hacer y qué clases hay hoy', async () => {
 render(<MemoryRouter><DashboardAlumno /></MemoryRouter>)

 expect(await screen.findByText('Hola, Ana. 4 tareas por hacer, 3 urgen.')).toBeTruthy()
 expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Miércoles 16 de septiembre')

 const enCurso = (await screen.findByText('Clase en curso: Cálculo')).closest('a')
 // El aviso vive en un role="status"; el enlace conserva su nombre accesible.
 expect(enCurso.parentElement.getAttribute('role')).toBe('status')
 expect(enCurso.getAttribute('role')).toBeNull()
 expect(screen.getByRole('link', { name: /Clase en curso: Cálculo/ })).toBe(enCurso)
 expect(enCurso.textContent).toContain('Prof. Ruiz está pasando lista · Aula 3')
 expect(enCurso.getAttribute('href')).toBe('/alumno/materias/1')

 // Primero la materia en riesgo y luego la que está cerca; la que va lejos no aparece.
 const alertas = within(screen.getByRole('region', { name: 'Alertas' }))
 expect(alertas.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/alumno/materias/2', '/alumno/materias/1'])
 expect(alertas.getByText(/En riesgo por faltas y retardos \(50 %\)\. Para salir: 5 asistencias seguidas/)).toBeTruthy()
 expect(alertas.getByText('A 3 faltas o retardos de entrar en riesgo')).toBeTruthy()

 const pendientes = within(screen.getByRole('region', { name: 'Por hacer' }))
 expect(pendientes.getByRole('link', { name: 'Corregir Reporte' }).getAttribute('href')).toBe('/alumno/tareas/4')
 expect(pendientes.getByRole('link', { name: 'Entregar Ensayo' })).toBeTruthy()
 expect(pendientes.queryByText('Ya entregada')).toBeNull()

 const regionHoy = screen.getByRole('region', { name: 'Clases de hoy' })
 const hoy = within(regionHoy)
 const clases = hoy.getAllByRole('listitem')
 expect(clases.map((li) => li.textContent)).toEqual([
  expect.stringContaining('Física'), expect.stringContaining('CálculoAula 3'), expect.stringContaining('Redes'),
 ])
 expect(within(clases[1]).getByText('Ahora')).toBeTruthy()
 expect(within(clases[2]).getByText('Sigue')).toBeTruthy()
 expect(hoy.getByRole('link', { name: 'Ver la semana' }).getAttribute('href')).toBe('/alumno/horario')
 expect(regionHoy.textContent).toContain('Sin clases el viernes, 18 de septiembre · Redes (Congreso)')

 // Lo que ya vive en otras páginas no se repite aquí.
 expect(screen.queryByRole('navigation', { name: 'Acciones rápidas' })).toBeNull()
 expect(screen.queryByRole('region', { name: 'Calificaciones recientes' })).toBeNull()
})

test('el día sin clases sólo se anuncia si cae en la próxima semana', () => {
 const dias = [{ fecha: '2026-10-01', motivo: 'Lejano' }, { fecha: '2026-09-21', motivo: 'Cerca' }, { fecha: '2026-09-10', motivo: 'Pasado' }]
 expect(proximoDiaSinClases(dias, AHORA).motivo).toBe('Cerca')
 expect(proximoDiaSinClases([{ fecha: '2026-10-01', motivo: 'Lejano' }], AHORA)).toBeNull()
})

test('si una sección falla, las demás se siguen viendo', async () => {
 servir(['/asistencias/mis-resumen'])
 render(<MemoryRouter><DashboardAlumno /></MemoryRouter>)
 expect(await screen.findByText('No se pudo revisar tu asistencia.')).toBeTruthy()
 expect(within(screen.getByRole('region', { name: 'Por hacer' })).getByText('Ensayo')).toBeTruthy()
})

test('la próxima clase de una materia es hoy si aún no empieza; si no, el siguiente día con clase', () => {
 const h = [
  { materia: { id: 1 }, dias: 'Lunes,Miércoles', horaInicio: '10:00', aula: { nombre: 'Aula 3' } },
  { materia: { id: 1 }, dias: 'Viernes', horaInicio: '12:00' },
  { materia: { id: 2 }, dias: 'Miércoles', horaInicio: '12:00' },
 ]
 // Miércoles 10:30: la de las 10:00 ya empezó, sigue el viernes.
 expect(proximaClase(h, 1, AHORA)).toEqual({ cuando: 'Viernes', horaInicio: '12:00', aula: null })
 expect(proximaClase(h, 2, AHORA)).toEqual({ cuando: 'Hoy', horaInicio: '12:00', aula: null })
 expect(proximaClase(h, 1, new Date(2026, 8, 15, 9, 0)).cuando).toBe('Mañana')
 expect(proximaClase(h, 3, AHORA)).toBeNull()
})
