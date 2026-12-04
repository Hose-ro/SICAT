import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../src/api/axios', () => ({ default: { get: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
import api from '../src/api/axios'
import Materias from '../src/pages/Materias'
import FeedbackDialogs from '../src/components/FeedbackDialogs'
import { useAuthStore } from '../src/store/authStore'
import { useFeedbackStore } from '../src/lib/feedback'

const carrera = { id: 2, nombre: 'Ingeniería en Sistemas Computacionales' }
const calculo = {
 id: 7, nombre: 'Cálculo Diferencial', clave: 'ACF-2301', pausada: false,
 carrera, semestre: 1, dias: 'Miércoles', horaInicio: '08:00', horaFin: '09:00',
 _count: { inscripciones: 30 },
}
const redes = { id: 8, nombre: 'Redes', clave: 'RED-1', pausada: true, _count: { inscripciones: 20 } }
const algebra = { id: 9, nombre: 'Álgebra', clave: 'ALG-1', pausada: false, _count: { inscripciones: 25 } }

function servir(materias) {
 api.get.mockImplementation((url) => {
  if (url === '/carreras') return Promise.resolve({ data: [{ ...carrera, codigo: 'ISC' }] })
  if (url.startsWith('/materias')) return Promise.resolve({ data: materias })
  return Promise.reject(new Error(`unexpected ${url}`))
 })
}
const renderPage = () => render(<MemoryRouter><Materias /><FeedbackDialogs /></MemoryRouter>)
const tarjeta = (nombre) => screen.getByRole('link', { name: nombre }).closest('article')
const menu = (nombre) => screen.findByRole('button', { name: `Acciones de ${nombre}` })

beforeEach(() => {
 vi.clearAllMocks()
 useFeedbackStore.setState({ confirmation: null, notices: [] })
 useAuthStore.setState({ user: { id: 5, rol: 'DOCENTE' } })
 servir([redes, calculo, algebra])
})

test('el docente pide también sus materias pausadas y las ve al final, marcadas', async () => {
 const user = userEvent.setup()
 renderPage()
 await screen.findByRole('link', { name: 'Redes' })
 expect(api.get).toHaveBeenCalledWith('/materias/mis-materias', { params: { incluirPausadas: true } })
 const nombres = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
 expect(nombres.at(-1)).toBe('Redes')
 expect(within(tarjeta('Redes')).getByText('Pausada')).toBeTruthy()
 const activa = within(tarjeta('Cálculo Diferencial'))
 expect((await activa.findByText('ISC')).title).toBe(carrera.nombre)
 expect(activa.getByText('Miércoles · 08:00 – 09:00')).toBeTruthy()
 expect(activa.getByRole('link', { name: 'Cálculo Diferencial' }).getAttribute('href')).toBe('/materias/7')
 await user.click(await menu('Redes'))
 expect(await screen.findByRole('menuitem', { name: 'Reanudar' })).toBeTruthy()
})

test('el menú agrupa Editar, Pausar y Eliminar, y la pausa pide confirmación', async () => {
 const user = userEvent.setup()
 renderPage()
 await user.click(await menu('Cálculo Diferencial'))
 expect((await screen.findAllByRole('menuitem')).map((opcion) => opcion.textContent.trim()))
  .toEqual(['Editar', 'Pausar', 'Eliminar'])

 api.put.mockResolvedValueOnce({ data: { materiaId: 7, pausada: true } })
 await user.click(screen.getByRole('menuitem', { name: 'Pausar' }))
 expect(await screen.findByText(/No se borra nada/)).toBeTruthy()
 expect(api.put).not.toHaveBeenCalled()
 await user.click(screen.getByRole('button', { name: 'Pausar materia' }))

 await waitFor(() => expect(api.put).toHaveBeenCalledWith('/materias/7/pausa'))
 expect(await screen.findByText('Cálculo Diferencial quedó pausada.')).toBeTruthy()
 expect(within(tarjeta('Cálculo Diferencial')).getByText('Pausada')).toBeTruthy()
})

test('cancelar la confirmación no pausa nada', async () => {
 const user = userEvent.setup()
 renderPage()
 await user.click(await menu('Álgebra'))
 await user.click(await screen.findByRole('menuitem', { name: 'Pausar' }))
 await user.click(await screen.findByRole('button', { name: 'Cancelar' }))
 expect(api.put).not.toHaveBeenCalled()
 expect(within(tarjeta('Álgebra')).queryByText('Pausada')).toBeNull()
})

test('reanudar no pide confirmación', async () => {
 const user = userEvent.setup()
 api.delete.mockResolvedValueOnce({ data: { materiaId: 8, pausada: false } })
 renderPage()
 await user.click(await menu('Redes'))
 await user.click(await screen.findByRole('menuitem', { name: 'Reanudar' }))
 await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/materias/8/pausa'))
 expect(await screen.findByText('Redes se reanudó.')).toBeTruthy()
 await user.click(await menu('Redes'))
 expect(await screen.findByRole('menuitem', { name: 'Pausar' })).toBeTruthy()
})

test('el menú del admin ofrece edición y eliminación', async () => {
 const user = userEvent.setup()
 useAuthStore.setState({ user: { id: 1, rol: 'ADMIN' } })
 renderPage()
 await user.click(await menu('Cálculo Diferencial'))
 expect((await screen.findAllByRole('menuitem')).map((opcion) => opcion.textContent.trim()))
  .toEqual(['Editar', 'Eliminar'])
 expect(api.get).toHaveBeenCalledWith('/materias', { params: undefined })
})

test('si la lista no carga, Administración ve el error y reintenta en lugar de «No hay materias»', async () => {
 useAuthStore.setState({ user: { id: 1, rol: 'ADMIN' } })
 api.get.mockImplementation((url) => (url === '/carreras'
  ? Promise.resolve({ data: [] })
  : Promise.reject({ response: { data: { message: 'Servidor no disponible' } } })))
 const user = userEvent.setup()
 renderPage()
 expect(screen.getByRole('status').textContent).toBe('Cargando materias…')
 expect((await screen.findByRole('alert')).textContent).toContain('Servidor no disponible')
 expect(screen.queryByText(/No hay materias/)).toBeNull()
 servir([calculo])
 await user.click(screen.getByRole('button', { name: 'Reintentar' }))
 await screen.findByRole('link', { name: 'Cálculo Diferencial' })
 expect(screen.queryByRole('alert')).toBeNull()
})
