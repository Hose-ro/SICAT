import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../src/api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }))
// La lectura del Excel se prueba con filasDesdeHoja; aquí sólo importa el flujo.
vi.mock('../src/lib/listaAlumnosArchivo', async (importOriginal) => ({
  ...(await importOriginal()),
  leerListaDeArchivo: vi.fn(() =>
    Promise.resolve([
      { nombre: 'ANA PÉREZ', numeroControl: '22560001', email: '', telefono: '' },
      { nombre: 'BETO CRUZ', numeroControl: '22560002', email: '', telefono: '' },
    ]),
  ),
}))

import api from '../src/api/axios'
import MisGrupos from '../src/pages/docente/MisGrupos'
import ModalCodigosActivacion from '../src/components/auth/ModalCodigosActivacion'
import AgregarAlumnosGrupoModal from '../src/pages/docente/components/AgregarAlumnosGrupoModal'
import { filasDesdeHoja, textoDeCsv } from '../src/lib/listaAlumnosArchivo'

const grupo = {
  id: 9,
  nombre: '103-SA',
  semestre: 1,
  periodo: 'AGOSTO-DICIEMBRE',
  carrera: { nombre: 'ISC' },
  _count: { alumnos: 3 },
  alumnosSinActivar: 2,
  materias: [],
}

const alumnos = [
  { id: 1, nombre: 'Ana López', numeroControl: '22560001', email: 'ana@itsco.edu.mx', activadoAt: null },
  { id: 2, nombre: 'Beto Cruz', numeroControl: '22560002', email: 'beto@gmail.com', activadoAt: null },
  { id: 3, nombre: 'Caro Díaz', numeroControl: '22560003', email: null, activadoAt: '2026-09-01T00:00:00Z' },
  // De otro grupo, sólo en la materia: activa desde su propio grupo.
  { id: 4, nombre: 'Dani Paz', numeroControl: '22560004', email: null, activadoAt: null, externo: true, materias: [{ id: 1, nombre: 'Redes' }] },
]

// Primera carga del grupo: nada que decidir, se importa sin paso de revisión.
const comparacionSinCambios = {
  nuevos: [
    { nombre: 'ANA PÉREZ', numeroControl: '22560001' },
    { nombre: 'BETO CRUZ', numeroControl: '22560002' },
  ],
  vinculados: [],
  sinCambios: 0,
  cambios: [],
  ausentes: [],
  errores: [],
}

function mockApi({ correo = false, dominio = null } = {}) {
  api.get.mockImplementation((url) => {
    if (url === '/grupos/mis-grupos') return Promise.resolve({ data: [grupo] })
    if (url === `/grupos/mis-grupos/${grupo.id}`) return Promise.resolve({ data: { ...grupo, alumnos } })
    if (url === '/grupos/codigos-activacion/opciones') return Promise.resolve({ data: { correo, dominio } })
    return Promise.reject(new Error(`URL inesperada: ${url}`))
  })
}

beforeEach(() => {
  vi.clearAllMocks()
})

test('el docente ve quién no ha activado y genera los códigos de su grupo para entregarlos en persona', async () => {
  mockApi()
  api.post.mockResolvedValueOnce({
    data: {
      grupo: { id: 9, nombre: '103-SA' },
      entrega: 'PERSONA',
      vigenciaDias: 180,
      enviados: 0,
      alumnos: [
        { id: 1, nombre: 'Ana López', numeroControl: '22560001', codigo: 'K7P2-M9QX' },
        { id: 2, nombre: 'Beto Cruz', numeroControl: '22560002', codigo: 'H4JX-2PQR' },
      ],
    },
  })
  const user = userEvent.setup()
  render(<MemoryRouter><MisGrupos /></MemoryRouter>)

  expect(await screen.findByText('2 sin activar')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: /Ver alumnos/ }))
  await screen.findByRole('heading', { name: `Grupo ${grupo.nombre}` })
  expect(screen.getByText(/1 de 3 activaron su cuenta/)).toBeTruthy()
  expect(screen.getAllByText('Sin activar')).toHaveLength(2)

  await user.click(screen.getByRole('button', { name: 'Códigos de activación' }))
  const modal = await screen.findByRole('dialog', { name: /Códigos de activación/ })
  // El docente no reemplaza códigos de cuentas activas: no hay "Todo el grupo".
  expect(within(modal).queryByLabelText(/Todo el grupo/)).toBeNull()
  expect(within(modal).getByText(/los 2 alumnos que no han activado/)).toBeTruthy()
  const correo = within(modal).getByLabelText(/Por correo/)
  expect(correo.disabled).toBe(true)
  expect(within(modal).getByText(/no está configurado/)).toBeTruthy()

  await user.click(within(modal).getByRole('button', { name: 'Generar códigos' }))
  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith('/grupos/mis-grupos/9/codigos-activacion', { entrega: 'PERSONA' }),
  )
  const tabla = within(await screen.findByRole('region', { name: 'Códigos generados' }))
  expect(tabla.getByText('K7P2-M9QX')).toBeTruthy()
  expect(tabla.getByText('H4JX-2PQR')).toBeTruthy()
})

test('por correo institucional: cuenta quién lo tiene y deja en persona a quien no se le pudo enviar', async () => {
  api.get.mockResolvedValue({ data: { correo: true, dominio: 'itsco.edu.mx' } })
  api.post.mockResolvedValueOnce({
    data: {
      grupo: { id: 9, nombre: '103-SA' },
      entrega: 'CORREO',
      vigenciaDias: 180,
      enviados: 1,
      alumnos: [{ id: 2, nombre: 'Beto Cruz', numeroControl: '22560002', codigo: 'H4JX-2PQR', motivo: 'SIN_CORREO' }],
    },
  })
  const user = userEvent.setup()
  render(<ModalCodigosActivacion grupo={{ ...grupo, alumnos }} docente onClose={() => {}} />)

  const correo = await screen.findByLabelText(/Por correo @itsco\.edu\.mx/)
  await waitFor(() => expect(correo.disabled).toBe(false))
  expect(screen.getByText(/1 de 2 lo tienen registrado/)).toBeTruthy()
  await user.click(correo)
  await user.click(screen.getByRole('button', { name: 'Generar y enviar' }))

  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith('/grupos/mis-grupos/9/codigos-activacion', { entrega: 'CORREO' }),
  )
  expect(await screen.findByText('Se envió 1 código por correo.')).toBeTruthy()
  expect(screen.getByRole('status').textContent).toContain('A 1 alumno no se le pudo enviar')
  const tabla = within(screen.getByRole('region', { name: 'Códigos generados' }))
  expect(tabla.getByText('H4JX-2PQR')).toBeTruthy()
  expect(tabla.getByText('Sin correo institucional')).toBeTruthy()
})

test('si todos recibieron su código por correo no queda nada que repartir', async () => {
  api.get.mockResolvedValue({ data: { correo: true, dominio: null } })
  api.post.mockResolvedValueOnce({
    data: { grupo: { id: 9, nombre: '103-SA' }, entrega: 'CORREO', vigenciaDias: 180, enviados: 2, alumnos: [] },
  })
  const user = userEvent.setup()
  render(<ModalCodigosActivacion grupo={{ ...grupo, alumnos }} docente onClose={() => {}} />)

  const correo = await screen.findByLabelText(/Por correo institucional/)
  await waitFor(() => expect(correo.disabled).toBe(false))
  await user.click(correo)
  await user.click(screen.getByRole('button', { name: 'Generar y enviar' }))
  expect((await screen.findByRole('status')).textContent).toContain('Se enviaron 2 códigos por correo')
  expect(screen.queryByRole('region', { name: 'Códigos generados' })).toBeNull()
})

test('al importar alumnos nuevos el docente pasa directo a generar sus códigos', async () => {
  api.post
    .mockResolvedValueOnce({ data: comparacionSinCambios })
    .mockResolvedValueOnce({ data: { creados: 2, vinculados: 0, yaEnGrupo: 0, errores: [] } })
  const onGenerarCodigos = vi.fn()
  const user = userEvent.setup()
  render(
    <AgregarAlumnosGrupoModal
      grupo={grupo}
      pestanaInicial="importar"
      onClose={() => {}}
      onListo={() => {}}
      onGenerarCodigos={onGenerarCodigos}
    />,
  )
  await user.upload(screen.getByLabelText(/Archivo de alumnos/), new File(['x'], 'lista.xlsx'))
  await user.click(await screen.findByRole('button', { name: 'Importar 2' }))

  expect(await screen.findByText(/Genéralos ahora para entregarlos en persona o enviarlos/)).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Generar códigos de activación' }))
  expect(onGenerarCodigos).toHaveBeenCalled()
})

test('en Mis grupos, tras importar la lista se abre el grupo directo en sus códigos', async () => {
  mockApi()
  api.post
    .mockResolvedValueOnce({ data: comparacionSinCambios })
    .mockResolvedValueOnce({ data: { creados: 2, vinculados: 0, yaEnGrupo: 0, errores: [] } })
  const user = userEvent.setup()
  render(<MemoryRouter><MisGrupos /></MemoryRouter>)

  await user.click(await screen.findByRole('button', { name: /Agregar alumnos/ }))
  await user.click(screen.getByRole('button', { name: 'Importar lista (Excel)' }))
  await user.upload(screen.getByLabelText(/Archivo de alumnos/), new File(['x'], 'lista.xlsx'))
  await user.click(await screen.findByRole('button', { name: 'Importar 2' }))
  await user.click(await screen.findByRole('button', { name: 'Generar códigos de activación' }))

  expect(await screen.findByRole('dialog', { name: /Códigos de activación · 103-SA/ })).toBeTruthy()
  expect(screen.getByText(/los 2 alumnos que no han activado/)).toBeTruthy()
})

test('crear un alumno nuevo no pide contraseña: muestra su código para entregarlo', async () => {
  api.get.mockResolvedValue({ data: { correo: false, dominio: null } })
  api.post.mockResolvedValueOnce({
    data: {
      alumno: { id: 30, nombre: 'Eva Ríos', numeroControl: '22560030' },
      entrega: 'PERSONA',
      vigenciaDias: 180,
      enviados: 0,
      alumnos: [{ id: 30, nombre: 'Eva Ríos', numeroControl: '22560030', codigo: 'Q7RT-4KMW' }],
    },
  })
  const onListo = vi.fn()
  const user = userEvent.setup()
  render(<AgregarAlumnosGrupoModal grupo={grupo} pestanaInicial="nuevo" onClose={() => {}} onListo={onListo} />)

  expect(screen.queryByLabelText(/Contraseña/)).toBeNull()
  await user.type(screen.getByLabelText('Nombre completo *'), 'Eva Ríos')
  await user.type(screen.getByLabelText('Número de control *'), '22560030')
  // Sin correo configurado no se pregunta cómo entregarlo.
  await waitFor(() => expect(api.get).toHaveBeenCalledWith('/grupos/codigos-activacion/opciones'))
  expect(screen.queryByText('Su código de activación')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Crear y agregar al grupo' }))

  expect(api.post).toHaveBeenCalledWith('/grupos/mis-grupos/9/alumnos/nuevo', {
    nombre: 'Eva Ríos',
    numeroControl: '22560030',
    entrega: 'PERSONA',
  })
  expect(await screen.findByText('Q7RT-4KMW')).toBeTruthy()
  expect(screen.getByRole('status').textContent).toContain('Entrégale este código en persona')
  await user.click(screen.getByRole('button', { name: 'Listo' }))
  expect(onListo).toHaveBeenCalledWith('Eva Ríos quedó dado de alta en 103-SA.')
})

test('con correo configurado el docente puede mandarle el código al alumno nuevo', async () => {
  api.get.mockResolvedValue({ data: { correo: true, dominio: 'itsco.edu.mx' } })
  api.post.mockResolvedValueOnce({
    data: { alumno: { id: 30, nombre: 'Eva Ríos', numeroControl: '22560030' }, entrega: 'CORREO', vigenciaDias: 180, enviados: 1, alumnos: [] },
  })
  const user = userEvent.setup()
  render(<AgregarAlumnosGrupoModal grupo={grupo} pestanaInicial="nuevo" onClose={() => {}} onListo={() => {}} />)

  await user.type(screen.getByLabelText('Nombre completo *'), 'Eva Ríos')
  await user.type(screen.getByLabelText('Número de control *'), '22560030')
  await user.type(screen.getByLabelText('Correo'), 'eva@itsco.edu.mx')
  await user.click(await screen.findByLabelText('Enviarlo a su correo @itsco.edu.mx'))
  await user.click(screen.getByRole('button', { name: 'Crear y agregar al grupo' }))

  expect(api.post).toHaveBeenCalledWith(
    '/grupos/mis-grupos/9/alumnos/nuevo',
    expect.objectContaining({ entrega: 'CORREO', email: 'eva@itsco.edu.mx' }),
  )
  expect((await screen.findByRole('status')).textContent).toContain('se envió a su correo')
  expect(screen.queryByRole('button', { name: 'Descargar PDF' })).toBeNull()
})

test('al reimportar se revisa quién entra, a quién le cambió el nombre y quién ya no viene', async () => {
  api.post
    .mockResolvedValueOnce({
      data: {
        nuevos: [{ nombre: 'BETO CRUZ', numeroControl: '22560002' }],
        vinculados: [],
        sinCambios: 1,
        cambios: [{ alumnoId: 1, numeroControl: '22560001', nombreActual: 'Ana Pérez', nombreLista: 'ANA PÉREZ' }],
        ausentes: [{ id: 3, nombre: 'Caro Díaz', numeroControl: '22560003' }],
        errores: [],
      },
    })
    .mockResolvedValueOnce({
      data: { creados: 1, vinculados: 0, yaEnGrupo: 1, nombresActualizados: 0, quitados: 1, errores: [] },
    })
  const user = userEvent.setup()
  render(<AgregarAlumnosGrupoModal grupo={grupo} pestanaInicial="importar" onClose={() => {}} onListo={() => {}} />)

  await user.upload(screen.getByLabelText(/Archivo de alumnos/), new File(['x'], 'lista.xlsx'))
  await user.click(await screen.findByRole('button', { name: 'Importar 2' }))

  expect(api.post).toHaveBeenCalledWith('/grupos/mis-grupos/9/alumnos/importar/comparar', {
    alumnos: [
      { nombre: 'ANA PÉREZ', numeroControl: '22560001' },
      { nombre: 'BETO CRUZ', numeroControl: '22560002' },
    ],
  })
  expect(await screen.findByText('Revisa los cambios antes de importar')).toBeTruthy()
  expect(screen.getByText('Caro Díaz')).toBeTruthy()
  const quitar = screen.getByLabelText(/Quitar del grupo a quien ya no viene/)
  const corregir = screen.getByLabelText(/Corregir el nombre con el de la lista/)
  // Nada se quita ni se corrige sin que el docente lo marque.
  expect(quitar.checked).toBe(false)
  expect(corregir.checked).toBe(false)
  await user.click(quitar)
  await user.click(screen.getByRole('button', { name: 'Importar' }))

  await waitFor(() =>
    expect(api.post).toHaveBeenLastCalledWith('/grupos/mis-grupos/9/alumnos/importar', {
      alumnos: [
        { nombre: 'ANA PÉREZ', numeroControl: '22560001' },
        { nombre: 'BETO CRUZ', numeroControl: '22560002' },
      ],
      quitarAusentes: true,
    }),
  )
  expect(await screen.findByText('Salieron del grupo por no venir en la lista: 1')).toBeTruthy()
})

test('lee la lista del SIE con apellido paterno, materno y nombre en columnas separadas', () => {
  const filas = filasDesdeHoja([
    ['INSTITUTO TECNOLÓGICO SUPERIOR'],
    ['No. de control', 'Paterno', 'Materno', 'Nombre(s)', 'Carrera'],
    ['22560001', 'PÉREZ', 'LÓPEZ', 'ANA MARÍA', 'ING. EN SISTEMAS'],
    ['C22560002', 'CRUZ', 'SOTO', 'ALBERTO', 'ING. EN SISTEMAS'],
  ])
  expect(filas).toEqual([
    expect.objectContaining({ nombre: 'ANA MARÍA PÉREZ LÓPEZ', numeroControl: '22560001' }),
    expect.objectContaining({ nombre: 'ALBERTO CRUZ SOTO', numeroControl: 'C22560002' }),
  ])
})

test('el nombre "apellidos, nombre" se voltea y sin coma se deja como viene', () => {
  const filas = filasDesdeHoja([
    ['Número de control', 'Nombre del alumno'],
    ['22560001', 'PÉREZ LÓPEZ, ANA MARÍA'],
    ['22560002', 'CRUZ SOTO ALBERTO'],
  ])
  expect(filas.map((fila) => fila.nombre)).toEqual(['ANA MARÍA PÉREZ LÓPEZ', 'CRUZ SOTO ALBERTO'])
})

test('sin encabezado no confunde la columna de carrera con la de nombres', () => {
  const filas = filasDesdeHoja([
    ['INGENIERÍA EN SISTEMAS', '22560001', 'PÉREZ LÓPEZ ANA'],
    ['INGENIERÍA EN SISTEMAS', '22560002', 'CRUZ SOTO ALBERTO'],
    ['INGENIERÍA EN SISTEMAS', '22560003', 'DÍAZ RUIZ CAROLINA'],
  ])
  expect(filas.map((fila) => [fila.numeroControl, fila.nombre])).toEqual([
    ['22560001', 'PÉREZ LÓPEZ ANA'],
    ['22560002', 'CRUZ SOTO ALBERTO'],
    ['22560003', 'DÍAZ RUIZ CAROLINA'],
  ])
})

test('un CSV con acentos se lee bien venga en UTF-8 o guardado por Excel en Windows', () => {
  const utf8 = new TextEncoder().encode('\uFEFFNombre\nANA MARÍA PÉREZ\n')
  expect(textoDeCsv(utf8.buffer)).toBe('Nombre\nANA MARÍA PÉREZ\n')
  // "MARÍA" en Windows-1252: la Í es el byte 0xCD.
  const ansi = new Uint8Array([0x4d, 0x41, 0x52, 0xcd, 0x41])
  expect(textoDeCsv(ansi.buffer)).toBe('MARÍA')
})
