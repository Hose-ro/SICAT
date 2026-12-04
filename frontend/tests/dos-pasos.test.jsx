import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import api from '@/api/axios'
import DosPasos from '@/components/auth/DosPasos'
vi.mock('@/api/axios', () => ({ default: { post: vi.fn() } }))

const usuario = { id: 4, nombre: 'Jefa', rol: 'JEFE_CARRERA' }
beforeEach(() => vi.clearAllMocks())

it('configurar: QR y clave, primer código, códigos de recuperación y luego entra', async () => {
  api.post.mockImplementation((url) => Promise.resolve(url.endsWith('/configurar')
    ? { data: { secreto: 'JBSWY3DPEHPK3PXP', uri: 'otpauth://totp/SICAT:jefa?secret=JBSWY3DPEHPK3PXP' } }
    : { data: { user: usuario, codigosRecuperacion: ['ABCD-EFGH', 'JKLM-NPQR'] } }))
  const onListo = vi.fn()
  render(<DosPasos modo="configurar" desafio="d1" onListo={onListo} onCancelar={vi.fn()} />)

  expect(await screen.findByRole('img', { name: /código qr/i })).toBeTruthy()
  expect(screen.getByText('JBSW Y3DP EHPK 3PXP')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Código de verificación'), { target: { value: '123456' } })
  fireEvent.click(screen.getByRole('button', { name: 'Activar y entrar' }))

  await screen.findByText('ABCD-EFGH')
  expect(api.post).toHaveBeenLastCalledWith('/auth/dos-pasos/verificar', { desafio: 'd1', codigo: '123456' })
  const continuar = screen.getByRole('button', { name: 'Continuar' })
  expect(continuar.disabled).toBe(true)
  fireEvent.click(screen.getByLabelText('Ya los guardé en un lugar seguro'))
  fireEvent.click(continuar)
  expect(onListo).toHaveBeenCalledWith(usuario)
})

it('verificar: un código rechazado muestra el error y limpia el campo; recuperación cambia la etiqueta', async () => {
  api.post.mockRejectedValueOnce({ response: { data: { message: 'Código incorrecto.' } } })
  render(<DosPasos modo="verificar" desafio="d2" onListo={vi.fn()} onCancelar={vi.fn()} />)

  const campo = screen.getByLabelText('Código de verificación')
  fireEvent.change(campo, { target: { value: '000000' } })
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
  expect((await screen.findByRole('alert')).textContent).toBe('Código incorrecto.')
  await waitFor(() => expect(campo.value).toBe(''))

  fireEvent.click(screen.getByRole('button', { name: 'Usar un código de recuperación' }))
  expect(screen.getByLabelText('Código de recuperación')).toBeTruthy()
})
