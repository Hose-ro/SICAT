import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

vi.mock('../src/api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } }))
import api from '../src/api/axios'
import GrupoDetalle from '../src/pages/admin/grupos/GrupoDetalle'
import { useGrupoStore } from '../src/store/grupoStore'
import { useAuthStore } from '../src/store/authStore'

const grupo = (id, nombre) => ({ id, nombre, semestre: 1, periodo: '2026-B', carreraId: 2, alumnos: [], materias: [] })
const abrir = (id) => render(
  <MemoryRouter initialEntries={[`/admin/grupos/${id}`]}>
    <Routes><Route path="/admin/grupos/:id" element={<GrupoDetalle />} /></Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.setState({ user: { id: 1, rol: 'ADMIN' } })
  useGrupoStore.setState({ grupoActivo: grupo(1, '101-A'), loading: false, error: null })
})

test('al abrir otro grupo no se ven los datos del anterior mientras carga', async () => {
  let responder
  api.get.mockImplementation((url) => (url === '/grupos/2'
    ? new Promise((r) => { responder = r })
    : Promise.resolve({ data: [] })))
  abrir(2)
  expect(screen.queryByText('101-A')).toBeNull()
  expect(screen.getByRole('status').textContent).toBe('Cargando...')
  responder({ data: grupo(2, '305-B') })
  expect(await screen.findByRole('heading', { name: '305-B' })).toBeTruthy()
})

test('si el grupo no existe lo dice, en lugar de quedarse con el anterior', async () => {
  api.get.mockImplementation((url) => (url === '/grupos/9'
    ? Promise.reject({ response: { data: { message: 'Grupo no encontrado' } } })
    : Promise.resolve({ data: [] })))
  abrir(9)
  expect(await screen.findByText('Grupo no encontrado.')).toBeTruthy()
  expect(screen.queryByText('101-A')).toBeNull()
})
