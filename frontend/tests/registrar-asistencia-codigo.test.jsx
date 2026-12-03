import { beforeEach, expect, test, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

vi.mock('../src/api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
import api from '../src/api/axios'
import RegistrarAsistenciaCodigo from '../src/pages/alumno/components/RegistrarAsistenciaCodigo'

const sesion = (id, materia, grupo) => ({
  id, materia: { id, nombre: materia }, grupo: { id: 3, nombre: grupo }, docente: { nombre: 'Prof. Ruiz' },
  pase: { expiraEn: new Date(Date.now() + 60_000).toISOString(), ahora: new Date().toISOString() },
})
const campo = () => screen.getByLabelText('Código que dicta tu docente')

beforeEach(() => vi.clearAllMocks())

test('dice la clase antes del código, conserva los ceros al pegar y muestra la marca', async () => {
  const onRegistrada = vi.fn()
  api.post.mockResolvedValue({ data: {
    sesionId: 40, estado: 'ASISTENCIA', hora: '2026-12-03T16:05:00.000Z',
    materia: { nombre: 'Cálculo' }, grupo: { nombre: '103A' }, yaRegistrada: false,
  } })
  render(<RegistrarAsistenciaCodigo sesiones={[sesion(40, 'Cálculo', '103A')]} onRegistrada={onRegistrada} />)

  expect(screen.getByText('Cálculo')).toBeTruthy()
  expect(campo().getAttribute('inputmode')).toBe('numeric')
  fireEvent.change(campo(), { target: { value: 'Código: 04 27' } })
  expect(campo().value).toBe('0427')
  fireEvent.click(screen.getByRole('button', { name: 'Registrar' }))

  expect(await screen.findByText(/Asistencia registrada/)).toBeTruthy()
  expect(screen.getByText(/Cálculo · 103A · \d{2}:\d{2}/)).toBeTruthy()
  expect(api.post).toHaveBeenCalledWith('/asistencias/sesion/40/registrar', { codigo: '0427' })
  expect(onRegistrada).toHaveBeenCalled()
})

test('con varios pases deja elegir la materia', async () => {
  api.post.mockResolvedValue({ data: { estado: 'ASISTENCIA', hora: new Date().toISOString(), materia: { nombre: 'Redes' }, grupo: { nombre: '103A' } } })
  render(<RegistrarAsistenciaCodigo sesiones={[sesion(40, 'Cálculo', '103A'), sesion(41, 'Redes', '103A')]} />)

  fireEvent.click(screen.getByRole('radio', { name: /Redes/ }))
  fireEvent.change(campo(), { target: { value: '1234' } })
  fireEvent.click(screen.getByRole('button', { name: 'Registrar' }))
  await screen.findByText(/Asistencia registrada/)
  expect(api.post).toHaveBeenCalledWith('/asistencias/sesion/41/registrar', { codigo: '1234' })
})

test('explica el código incorrecto, el pase vencido y la falta de señal', async () => {
  render(<RegistrarAsistenciaCodigo sesiones={[sesion(40, 'Cálculo', '103A')]} />)
  const intentar = async (falla, texto) => {
    api.post.mockRejectedValueOnce(falla)
    fireEvent.change(campo(), { target: { value: '9999' } })
    fireEvent.click(screen.getByRole('button', { name: 'Registrar' }))
    expect((await screen.findByRole('alert')).textContent).toContain(texto)
  }

  await intentar({ response: { status: 400, data: { message: 'Código incorrecto. Te quedan 4 intentos.' } } }, 'Te quedan 4 intentos')
  expect(campo().getAttribute('aria-invalid')).toBe('true')
  await intentar({ response: { status: 410, data: { message: 'El pase con código ya cerró. Pide a tu docente que te marque.' } } }, 'ya cerró')
  await intentar({ response: {} }, 'Sin conexión')
})
