import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../src/api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

import api from '../src/api/axios'
import AvisoPrivacidadPendiente from '../src/components/auth/AvisoPrivacidadPendiente'
import useAvisoPrivacidadPendiente from '../src/hooks/useAvisoPrivacidadPendiente'
import { AVISO_PRIVACIDAD } from '../src/lib/avisoPrivacidad'

// Igual que LayoutWrapper: con el aviso pendiente no se ve la app.
function Puerta({ user }) {
  const [pendiente, marcarAceptado] = useAvisoPrivacidadPendiente(user)
  if (pendiente) return <AvisoPrivacidadPendiente onAceptado={marcarAceptado} />
  return <p>Inicio del alumno</p>
}

const renderPuerta = (user) =>
  render(
    <MemoryRouter>
      <Puerta user={user} />
    </MemoryRouter>,
  )

beforeEach(() => {
  vi.clearAllMocks()
})

test('el alumno que activó antes del aviso lo acepta una vez y sigue a su inicio', async () => {
  api.get.mockResolvedValue({ data: { version: null, aceptadoEn: null } })
  api.post.mockResolvedValue({ data: { version: AVISO_PRIVACIDAD.version } })
  const user = userEvent.setup()
  renderPuerta({ id: 501, rol: 'ALUMNO' })

  expect(await screen.findByRole('heading', { name: 'Aviso de privacidad' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Leer el aviso completo' }).getAttribute('target')).toBe('_blank')

  // Sin marcar la casilla no se acepta nada.
  await user.click(screen.getByRole('button', { name: 'Aceptar y continuar' }))
  expect(screen.getByRole('alert').textContent).toContain('Marca la casilla')
  expect(api.post).not.toHaveBeenCalled()

  await user.click(screen.getByLabelText('He leído y acepto el aviso de privacidad'))
  await user.click(screen.getByRole('button', { name: 'Aceptar y continuar' }))

  expect(api.post).toHaveBeenCalledWith('/auth/aviso-privacidad', { version: AVISO_PRIVACIDAD.version })
  expect(await screen.findByText('Inicio del alumno')).toBeTruthy()
})

test('si ya aceptó la versión vigente entra directo', async () => {
  api.get.mockResolvedValue({ data: { version: AVISO_PRIVACIDAD.version, aceptadoEn: '2026-11-05T10:00:00Z' } })
  renderPuerta({ id: 502, rol: 'ALUMNO' })

  await waitFor(() => expect(api.get).toHaveBeenCalledWith('/auth/aviso-privacidad'))
  expect(screen.getByText('Inicio del alumno')).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Aviso de privacidad' })).toBeNull()
})

test('si aceptó una versión anterior se le vuelve a pedir', async () => {
  api.get.mockResolvedValue({ data: { version: '2020-01-01', aceptadoEn: '2020-01-01T10:00:00Z' } })
  renderPuerta({ id: 503, rol: 'ALUMNO' })

  expect(await screen.findByRole('heading', { name: 'Aviso de privacidad' })).toBeTruthy()
})

test('docentes y administración no pasan por esta pantalla', () => {
  renderPuerta({ id: 7, rol: 'DOCENTE' })

  expect(screen.getByText('Inicio del alumno')).toBeTruthy()
  expect(api.get).not.toHaveBeenCalled()
})
