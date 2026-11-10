import { expect, test, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../src/api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
import TabAlumnos from '../src/pages/admin/grupos/components/TabAlumnos'
import GrupoCard from '../src/pages/admin/grupos/components/GrupoCard'

const grupo = {
 id: 4,
 nombre: '806A',
 alumnos: [
  { id: 1, nombre: 'Ana López', numeroControl: '225Q0103', activadoAt: '2026-09-03T15:00:00.000Z' },
  { id: 2, nombre: 'Luis Pérez', numeroControl: '225Q0104', activadoAt: null },
  { id: 3, nombre: 'Rosa Díaz', numeroControl: '225Q0105', activadoAt: null },
 ],
}

const filasVisibles = () =>
 within(screen.getByRole('region', { name: 'Alumnos del grupo' })).getAllByRole('row').slice(1)

test('el grupo dice cuántos activaron y filtra a quienes faltan', async () => {
 const user = userEvent.setup()
 render(<TabAlumnos grupo={grupo} />)

 expect(screen.getByText(/1 de 3 activaron su cuenta/)).toBeTruthy()
 expect(screen.getByText(/Activa desde 3 sept? 2026/)).toBeTruthy()
 expect(filasVisibles()).toHaveLength(3)

 await user.click(screen.getByRole('button', { name: 'Sin activar (2)' }))
 expect(filasVisibles().map((fila) => within(fila).getAllByRole('cell')[1].textContent)).toEqual(['Luis Pérez', 'Rosa Díaz'])
 expect(screen.getByRole('button', { name: 'Sin activar (2)' }).getAttribute('aria-pressed')).toBe('true')

 await user.click(screen.getByRole('button', { name: 'Todos (3)' }))
 expect(filasVisibles()).toHaveLength(3)
})

test('sin pendientes no muestra el filtro y lo dice', () => {
 render(<TabAlumnos grupo={{ ...grupo, alumnos: [grupo.alumnos[0]] }} />)

 expect(screen.getByText(/todos activaron su cuenta/)).toBeTruthy()
 expect(screen.queryByRole('group', { name: 'Filtrar alumnos por cuenta' })).toBeNull()
})

test('la tarjeta del grupo avisa cuántos faltan por activar', () => {
 const { rerender } = render(
  <MemoryRouter>
   <GrupoCard grupo={{ id: 4, nombre: '806A', _count: { alumnos: 31, materias: 6 }, alumnosSinActivar: 7 }} />
  </MemoryRouter>,
 )
 expect(screen.getByText('7 sin activar')).toBeTruthy()

 rerender(
  <MemoryRouter>
   <GrupoCard grupo={{ id: 4, nombre: '806A', _count: { alumnos: 31, materias: 6 }, alumnosSinActivar: 0 }} />
  </MemoryRouter>,
 )
 expect(screen.queryByText(/sin activar/)).toBeNull()
})
