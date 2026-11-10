import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

vi.mock('../src/api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('xlsx', async (importOriginal) => ({ ...(await importOriginal()), writeFile: vi.fn() }))
vi.mock('@/lib/codigosActivacionPdf', async (importOriginal) => ({
 ...(await importOriginal()),
 generarCodigosActivacionPdf: vi.fn(() => Promise.resolve()),
}))
import api from '../src/api/axios'
import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import { crearCodigosActivacionPdf, generarCodigosActivacionPdf } from '../src/lib/codigosActivacionPdf'
import ActivarCuenta from '../src/pages/ActivarCuenta'
import AvisoPrivacidad from '../src/pages/AvisoPrivacidad'
import { AVISO_PRIVACIDAD } from '../src/lib/avisoPrivacidad'
import ModalCodigosActivacion from '../src/components/auth/ModalCodigosActivacion'
import ModalCodigoAcceso from '../src/components/auth/ModalCodigoAcceso'
import { useAuthStore } from '../src/store/authStore'

beforeEach(() => {
 vi.clearAllMocks()
 useAuthStore.setState({ user: null })
 api.get.mockResolvedValue({ data: { correo: false, dominio: null } })
})

function renderActivar() {
 return render(
  <MemoryRouter initialEntries={['/activar']}>
   <Routes>
    <Route path="/activar" element={<ActivarCuenta />} />
    <Route path="/dashboard" element={<p>Inicio del alumno</p>} />
   </Routes>
  </MemoryRouter>,
 )
}

async function llenar(user, { control = '225q0103', codigo = 'k7p2-m9qx', password = 'clave-nueva', confirmacion = password, aceptaAviso = true } = {}) {
 await user.type(screen.getByLabelText('Número de control'), control)
 await user.type(screen.getByLabelText('Código de activación'), codigo)
 await user.type(screen.getByLabelText('Nueva contraseña'), password)
 await user.type(screen.getByLabelText('Confirmar contraseña'), confirmacion)
 if (aceptaAviso) await user.click(screen.getByLabelText(/acepto el aviso de privacidad/))
 await user.click(screen.getByRole('button', { name: 'Activar mi cuenta' }))
}

test('activa la cuenta y entra directo a su inicio', async () => {
 const user = userEvent.setup()
 api.post.mockImplementation((url) => Promise.resolve({
  data: url === '/auth/login' ? { user: { id: 31, rol: 'ALUMNO', nombre: 'Luis' } } : { activada: true },
 }))
 renderActivar()
 await llenar(user)

 expect(await screen.findByText('Inicio del alumno')).toBeTruthy()
 expect(api.post).toHaveBeenNthCalledWith(1, '/auth/activar', {
  numeroControl: '225Q0103',
  codigo: 'k7p2-m9qx',
  password: 'clave-nueva',
  aceptaAvisoPrivacidad: true,
  avisoPrivacidadVersion: AVISO_PRIVACIDAD.version,
 })
 expect(api.post).toHaveBeenNthCalledWith(2, '/auth/login', { identifier: '225Q0103', password: 'clave-nueva' })
 expect(useAuthStore.getState().user).toEqual(expect.objectContaining({ id: 31 }))
})

test('si las contraseñas no coinciden no envía nada', async () => {
 const user = userEvent.setup()
 renderActivar()
 await llenar(user, { confirmacion: 'otra-clave' })
 expect(screen.getByRole('alert').textContent).toBe('Las contraseñas no coinciden')
 expect(api.post).not.toHaveBeenCalled()
})

test('sin aceptar el aviso de privacidad no activa la cuenta', async () => {
 const user = userEvent.setup()
 renderActivar()
 await llenar(user, { aceptaAviso: false })
 expect(screen.getByRole('alert').textContent).toBe('Para activar tu cuenta acepta el aviso de privacidad')
 expect(api.post).not.toHaveBeenCalled()
})

test('el aviso de privacidad se abre sin sesión y avisa que es preliminar', () => {
 render(<MemoryRouter><AvisoPrivacidad /></MemoryRouter>)
 expect(screen.getByRole('heading', { name: 'Aviso de privacidad' })).toBeTruthy()
 expect(screen.getByRole('heading', { name: 'Qué datos se tratan' })).toBeTruthy()
 expect(screen.getByText(/Versión preliminar/)).toBeTruthy()
 expect(screen.queryByRole('link', { name: 'Aviso de privacidad' })).toBeNull()
})

test('la pantalla de activación enlaza al aviso en otra pestaña', () => {
 renderActivar()
 const enlace = screen.getByRole('link', { name: 'aviso de privacidad' })
 expect(enlace.getAttribute('href')).toBe('/aviso-privacidad')
 expect(enlace.getAttribute('target')).toBe('_blank')
 expect(screen.getByRole('link', { name: 'Aviso de privacidad' }).getAttribute('href')).toBe('/aviso-privacidad')
})

test('muestra el motivo cuando el código no sirve', async () => {
 const user = userEvent.setup()
 api.post.mockRejectedValueOnce({ response: { data: { message: 'El número de control o el código no son válidos' } } })
 renderActivar()
 await llenar(user)
 expect((await screen.findByRole('alert')).textContent).toBe('El número de control o el código no son válidos')
})

test('el admin genera los códigos de quienes no han activado y los ve una sola vez', async () => {
 const user = userEvent.setup()
 const grupo = { id: 4, nombre: '806A', alumnos: [{ id: 11, activadoAt: null }, { id: 12, activadoAt: '2026-09-01' }] }
 api.post.mockResolvedValueOnce({ data: {
  vigenciaDias: 180,
  alumnos: [{ id: 11, nombre: 'Ana López', numeroControl: '225Q0103', codigo: 'K7P2-M9QX' }],
 } })
 api.get.mockResolvedValue({ data: { correo: false, dominio: null } })
 render(<ModalCodigosActivacion grupo={grupo} onClose={() => {}} />)

 expect(screen.getByLabelText(/Sólo quienes no han activado \(1\)/).checked).toBe(true)
 await user.click(screen.getByRole('button', { name: 'Generar códigos' }))

 await waitFor(() => expect(api.post).toHaveBeenCalledWith('/grupos/4/codigos-activacion', { todos: false, entrega: 'PERSONA' }))
 const tabla = within(await screen.findByRole('region', { name: 'Códigos generados' }))
 expect(tabla.getByText('K7P2-M9QX')).toBeTruthy()
 expect(screen.getByRole('status').textContent).toContain('ya no se pueden volver a ver')

 await user.click(screen.getByRole('button', { name: 'Descargar Excel' }))
 await waitFor(() => expect(XLSX.writeFile).toHaveBeenCalled())
 const [libro, nombre] = XLSX.writeFile.mock.calls[0]
 expect(nombre).toBe('codigos-activacion-806a.xlsx')
 expect(XLSX.utils.sheet_to_json(libro.Sheets['Códigos'], { header: 1 })).toEqual([
  ['Número de control', 'Nombre', 'Código de activación'],
  ['225Q0103', 'Ana López', 'K7P2-M9QX'],
 ])

 await user.click(screen.getByRole('button', { name: 'Descargar PDF' }))
 expect(generarCodigosActivacionPdf).toHaveBeenCalledWith(expect.objectContaining({
  grupo,
  vigenciaDias: 180,
  nombreArchivo: 'codigos-activacion-806a',
  alumnos: [expect.objectContaining({ codigo: 'K7P2-M9QX' })],
 }))
})

test('el PDF lleva una tarjeta por alumno y pasa de página cuando no caben', () => {
 const alumnos = Array.from({ length: 20 }, (_, i) => ({
  id: i,
  nombre: `Alumno ${i + 1}`,
  numeroControl: `225Q${String(i).padStart(4, '0')}`,
  codigo: `AAAA-${String(i).padStart(4, '0')}`,
 }))
 const doc = crearCodigosActivacionPdf(jsPDF, { grupo: { nombre: '806A' }, alumnos, vigenciaDias: 180 }, null)
 const contenido = doc.internal.pages.flat().filter(Boolean).join('\n')

 expect(doc.getNumberOfPages()).toBeGreaterThan(1)
 expect(contenido).toContain('AAAA-0000')
 expect(contenido).toContain('AAAA-0019')
 expect(contenido).toContain('Grupo 806A')
})

test('el admin genera el código de un solo alumno y le avisa que su contraseña deja de servir', async () => {
 const user = userEvent.setup()
 const onGenerado = vi.fn()
 api.post.mockResolvedValueOnce({ data: {
  vigenciaDias: 180,
  alumno: { id: 31, nombre: 'Luis Pérez', numeroControl: '225Q0104', codigo: 'R4TW-8HNA' },
 } })
 render(
  <ModalCodigoAcceso
   alumno={{ id: 31, nombre: 'Luis Pérez', activadoAt: '2026-09-01' }}
   grupo={{ nombre: '806A' }}
   onClose={() => {}}
   onGenerado={onGenerado}
  />,
 )

 expect(screen.getByText(/contraseña actual dejará de servir/)).toBeTruthy()
 await user.click(screen.getByRole('button', { name: 'Generar código' }))

 expect(await screen.findByText('R4TW-8HNA')).toBeTruthy()
 expect(api.post).toHaveBeenCalledWith('/usuarios/31/codigo-acceso', { entrega: 'PERSONA' })
 expect(onGenerado).toHaveBeenCalledTimes(1)
 expect(screen.getByRole('status').textContent).toContain('ya no se puede volver a ver')

 await user.click(screen.getByRole('button', { name: 'Descargar PDF' }))
 expect(generarCodigosActivacionPdf).toHaveBeenCalledWith(expect.objectContaining({
  grupo: { nombre: '806A' },
  alumnos: [expect.objectContaining({ codigo: 'R4TW-8HNA' })],
  nombreArchivo: 'codigo-acceso-225q0104',
 }))
})

test('con correo configurado el admin puede mandar el código individual a su correo institucional', async () => {
 const user = userEvent.setup()
 api.get.mockResolvedValue({ data: { correo: true, dominio: 'itsco.edu.mx' } })
 api.post.mockResolvedValueOnce({ data: {
  vigenciaDias: 180,
  entrega: 'CORREO',
  enviadoA: 'luis@itsco.edu.mx',
  alumno: { id: 31, nombre: 'Luis Pérez', numeroControl: '225Q0104' },
 } })
 render(
  <ModalCodigoAcceso
   alumno={{ id: 31, nombre: 'Luis Pérez', email: 'Luis@itsco.edu.mx', activadoAt: null }}
   onClose={() => {}}
  />,
 )

 await user.click(await screen.findByLabelText(/A su correo luis@itsco\.edu\.mx/))
 await user.click(screen.getByRole('button', { name: 'Generar y enviar' }))

 expect(api.post).toHaveBeenCalledWith('/usuarios/31/codigo-acceso', { entrega: 'CORREO' })
 expect((await screen.findByRole('status')).textContent).toContain('Se envió el código a luis@itsco.edu.mx')
 expect(screen.queryByRole('button', { name: 'Descargar PDF' })).toBeNull()
})

test('sin correo institucional registrado no se puede elegir el envío', async () => {
 api.get.mockResolvedValue({ data: { correo: true, dominio: 'itsco.edu.mx' } })
 render(<ModalCodigoAcceso alumno={{ id: 31, nombre: 'Luis Pérez', email: 'luis@gmail.com', activadoAt: null }} onClose={() => {}} />)

 const correo = await screen.findByLabelText(/no tiene uno @itsco\.edu\.mx registrado/)
 expect(correo.disabled).toBe(true)
})

test('si el backend rechaza el código individual muestra el motivo', async () => {
 const user = userEvent.setup()
 api.post.mockRejectedValueOnce({ response: { data: { message: 'La cuenta está desactivada; actívala antes de generar un código' } } })
 render(<ModalCodigoAcceso alumno={{ id: 40, nombre: 'Ana', activadoAt: null }} onClose={() => {}} />)

 expect(screen.getByText(/Todavía no activa su cuenta/)).toBeTruthy()
 await user.click(screen.getByRole('button', { name: 'Generar código' }))
 expect((await screen.findByRole('alert')).textContent).toContain('desactivada')
})

test('la tarjeta de un alumno sin grupo sale sin subtítulo de grupo', () => {
 const doc = crearCodigosActivacionPdf(jsPDF, {
  alumnos: [{ id: 1, nombre: 'Ana', numeroControl: '1', codigo: 'BBBB-CCCC' }],
  vigenciaDias: 180,
 }, null)
 const contenido = doc.internal.pages.flat().filter(Boolean).join('\n')
 expect(contenido).toContain('BBBB-CCCC')
 expect(contenido).not.toContain('Grupo')
})
