import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import api from '@/api/axios'
import EvaluacionDocenteResultados from '@/pages/jefe-carrera/components/EvaluacionDocenteResultados'
vi.mock('@/api/axios', () => ({ default: { get: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const j = { carreraId: 1, periodo: '2026-B' }
beforeEach(() => {
  vi.clearAllMocks()
  api.get.mockImplementation((url) => Promise.resolve({
    data: url.endsWith('/aplicacion') ? '' : { docentes: [], minimo: 3 },
  }))
})

it('la jefatura activa la evaluación con sus fechas', async () => {
  const abre = new Date(Date.now() - 86400000).toISOString()
  const cierra = new Date(Date.now() + 7 * 86400000).toISOString()
  api.put.mockResolvedValue({ data: { abre, cierra } })
  render(<EvaluacionDocenteResultados j={j} />)

  expect(await screen.findByText('Aplicación: Desactivada')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Activar evaluación' }))
  fireEvent.change(screen.getByLabelText('Abre el'), { target: { value: '2026-11-23' } })
  fireEvent.change(screen.getByLabelText('Cierra el'), { target: { value: '2026-12-11' } })
  fireEvent.click(screen.getByRole('button', { name: 'Activar' }))

  expect(await screen.findByText(/^Aplicación: Abierta del/)).toBeTruthy()
  expect(api.put).toHaveBeenCalledWith('/evaluacion-docente/aplicacion', { ...j, abre: '2026-11-23', cierra: '2026-12-11' })
  expect(screen.getByRole('button', { name: 'Desactivar' })).toBeTruthy()
})
