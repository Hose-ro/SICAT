import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import api from '@/api/axios'
import EvaluacionDocenteResultados from '@/pages/jefe-carrera/components/EvaluacionDocenteResultados'
vi.mock('@/api/axios', () => ({ default: { get: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const j = { carreraId: 1, periodo: '2026-B' }
const DIA = 86400000
const abierta = { abre: new Date(Date.now() - DIA).toISOString(), cierra: new Date(Date.now() + 7 * DIA).toISOString() }
const conAplicacion = (aplicacion) => api.get.mockImplementation((url) => Promise.resolve({
  data: url.endsWith('/aplicacion') ? aplicacion : { docentes: [], minimo: 3 },
}))
beforeEach(() => vi.clearAllMocks())

it('la jefatura edita las preguntas y activa la evaluación con sus fechas', async () => {
  conAplicacion({ activa: null, preguntas: ['Explica con claridad.', 'Llega a tiempo.'], conRespuestas: false })
  api.put.mockImplementation((_, body) => Promise.resolve({ data: { activa: abierta, preguntas: body.preguntas, conRespuestas: false } }))
  render(<EvaluacionDocenteResultados j={j} />)

  expect(await screen.findByText('Aplicación: Desactivada')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Activar evaluación' }))
  fireEvent.change(screen.getByLabelText('Abre el'), { target: { value: '2026-11-23' } })
  fireEvent.change(screen.getByLabelText('Cierra el'), { target: { value: '2026-12-11' } })
  fireEvent.click(screen.getByRole('button', { name: 'Quitar la pregunta 2' }))
  fireEvent.click(screen.getByRole('button', { name: 'Agregar pregunta' }))
  fireEvent.change(screen.getByLabelText('Pregunta 2'), { target: { value: 'Resuelve dudas.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Activar' }))

  expect(await screen.findByText(/^Aplicación: Abierta del/)).toBeTruthy()
  expect(api.put).toHaveBeenCalledWith('/evaluacion-docente/aplicacion', {
    ...j, abre: '2026-11-23', cierra: '2026-12-11', preguntas: ['Explica con claridad.', 'Resuelve dudas.'],
  })
  expect(screen.getByText('Ver las 2 preguntas')).toBeTruthy()
})

it('con respuestas sólo se cambian las fechas: las preguntas quedan fijas', async () => {
  conAplicacion({ activa: abierta, preguntas: ['Explica con claridad.'], conRespuestas: true })
  api.put.mockResolvedValue({ data: { activa: abierta, preguntas: ['Explica con claridad.'], conRespuestas: true } })
  render(<EvaluacionDocenteResultados j={j} />)

  fireEvent.click(await screen.findByRole('button', { name: 'Cambiar fechas' }))
  expect(screen.queryByLabelText('Pregunta 1')).toBeNull()
  expect(screen.getByText(/las preguntas quedan fijas/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  await screen.findByRole('button', { name: 'Cambiar fechas' })
  expect(api.put.mock.calls[0][1]).not.toHaveProperty('preguntas')
})
