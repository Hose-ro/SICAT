import { beforeEach, expect, test, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../src/api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } }))
import api from '../src/api/axios'
import Usuarios from '../src/pages/Usuarios'
import { useAuthStore } from '../src/store/authStore'

const usuarios = [
  { id: 4, nombre: 'Jefa de Sistemas', username: 'jefa.sistemas', rol: 'JEFE_CARRERA', activo: true, registroAprobado: true, activadoAt: '2026-08-01', carrerasJefe: [] },
  { id: 2, nombre: 'Laura Gómez', username: 'laura.gomez', email: 'lgomez@itsco.edu.mx', rol: 'DOCENTE', activo: true, registroAprobado: true, activadoAt: '2026-08-01' },
  { id: 9, nombre: 'Ana Martínez López', numeroControl: '23Q0104', rol: 'ALUMNO', activo: true, registroAprobado: true, activadoAt: '2026-08-20' },
]

beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.setState({ user: { id: 1, rol: 'ADMIN' } })
  api.get.mockImplementation((url) => Promise.resolve({ data: url.startsWith('/usuarios') ? usuarios : [] }))
})

test('busca por número de control, correo o nombre sin acentos, y muestra los roles con su nombre', async () => {
  render(<MemoryRouter><Usuarios /></MemoryRouter>)
  const tabla = await screen.findByRole('table')
  await within(tabla).findByText('Ana Martínez López')
  expect(within(tabla).getByText('Jefe de carrera')).toBeTruthy()
  expect(within(tabla).queryByText('JEFE_CARRERA')).toBeNull()
  expect(screen.getByRole('button', { name: 'Administración' })).toBeTruthy()

  const buscar = screen.getByRole('searchbox', { name: /número de control/ })
  const visibles = () => usuarios.filter((u) => within(tabla).queryByText(u.nombre)).map((u) => u.id)
  fireEvent.change(buscar, { target: { value: '23q0104' } })
  expect(visibles()).toEqual([9])
  fireEvent.change(buscar, { target: { value: 'lgomez@itsco' } })
  expect(visibles()).toEqual([2])
  fireEvent.change(buscar, { target: { value: 'martinez' } })
  expect(visibles()).toEqual([9])
  fireEvent.change(buscar, { target: { value: 'jefa.sis' } })
  expect(visibles()).toEqual([4])
})

test('el detalle del usuario trae las acciones, para quien no puede deslizar ni pasar el mouse', async () => {
  render(<MemoryRouter><Usuarios /></MemoryRouter>)
  const tabla = await screen.findByRole('table')
  const fila = (await within(tabla).findByText('Laura Gómez')).closest('tr')
  fireEvent.click(within(fila).getByRole('button', { name: 'Ver' }))

  const acciones = await screen.findByRole('group', { name: 'Acciones para Laura Gómez' })
  const nombres = within(acciones).getAllByRole('button').map((b) => b.textContent)
  expect(nombres).toEqual(['Editar', 'Desactivar', 'Contraseña', 'Eliminar'])
  fireEvent.click(within(acciones).getByRole('button', { name: 'Contraseña' }))
  expect(screen.queryByRole('group', { name: 'Acciones para Laura Gómez' })).toBeNull()
})
