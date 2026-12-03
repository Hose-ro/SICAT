import { test, expect } from '@playwright/test'
import { USERS, api, login, materiaE2E } from './helpers.js'

// Padrón extra del fixture (inscripción aceptada en E2E-1 con el grupo E2E-1Z).
const ALUMNOS = { beatriz: 'E2E00003', carlos: 'E2E00004', diana: 'E2E00005', noInscrito: 'E2E00002' }
const MOVIL = { width: 390, height: 844 }

/** Cada rol en su propio navegador. */
async function abrirComo(browser, usuario, viewport) {
  const page = await (await browser.newContext()).newPage()
  // El helper espera el menú lateral, que en el teléfono es barra inferior.
  await login(page, usuario)
  if (viewport) await page.setViewportSize(viewport)
  return page
}

const registrar = (page, sesionId, codigo) => api(page).post(`/asistencias/sesion/${sesionId}/registrar`, { data: { codigo } })
const estadoPase = async (page, sesionId) => (await api(page).get(`/asistencias/sesion/${sesionId}/pase`)).json()
const lista = async (page, sesionId) => Object.fromEntries(
  (await (await api(page).get(`/asistencias/sesion/${sesionId}`)).json()).alumnos.map((alumno) => [alumno.numeroControl, alumno]),
)
const segundos = (texto) => {
  const [m, s] = texto.split(':').map(Number)
  return m * 60 + s
}
const captura = (page, nombre) => page.screenshot({ path: test.info().outputPath(`${nombre}.png`), fullPage: true })

function partes(docente) {
  const panel = docente.getByRole('region', { name: /^Lista de E2E Materia/ })
  return {
    panel,
    pase: panel.getByRole('region', { name: 'Pase con código' }),
    fila: (nombre) => panel.getByRole('listitem').filter({ hasText: nombre }),
  }
}

async function iniciarClase(docente, fecha) {
  const materia = await materiaE2E(docente)
  const { horarios } = await (await api(docente).get('/horarios/mis-horarios')).json()
  const horario = horarios.find((item) => item.materiaId === materia.id)
  expect(horario, 'el colega debe tener horario en la materia E2E').toBeTruthy()
  // Otra prueba pudo haber iniciado ya la unidad; basta con que esté activa.
  await api(docente).patch(`/unidades/${materia.unidades[0].id}/iniciar`)
  const inicio = await api(docente).post('/clases/iniciar', { data: { horarioId: horario.id, ...(fecha && { fecha }) } })
  expect(inicio.ok(), await inicio.text()).toBeTruthy()
  return inicio.json()
}

test.describe.serial('pase de lista con código', () => {
  test('docente abre el código, los alumnos se registran y el docente cierra y corrige', async ({ browser }) => {
    test.setTimeout(120_000)
    const docente = await abrirComo(browser, USERS.colega)
    const sesion = await iniciarClase(docente)
    const { panel, pase, fila } = partes(docente)

    // Pasar lista a mano sigue siendo lo predeterminado: el código se pide.
    await docente.goto(`/docente/pasar-lista/${sesion.id}`)
    await expect(panel.getByRole('group', { name: 'Estado de E2E Alumno' })).toBeVisible()
    await expect(pase).toHaveCount(0)
    await panel.getByRole('button', { name: 'Abrir pase con código' }).click()
    await expect(pase.getByRole('timer')).toHaveText(/^[12]:\d{2}$/)
    await expect(pase).toContainText('0 de 4 registrados')
    const { codigo } = await estadoPase(docente, sesion.id)
    expect(codigo).toMatch(/^\d{4}$/)
    await expect(pase).toContainText(codigo)
    await captura(docente, 'docente-pase-escritorio')
    await docente.setViewportSize(MOVIL)
    await captura(docente, 'docente-pase-movil')
    await docente.setViewportSize({ width: 1280, height: 720 })

    // Permisos: otro docente no ve ni cierra el pase; quien no está en el padrón no se registra.
    const ajeno = await abrirComo(browser, USERS.ajeno)
    expect((await api(ajeno).get(`/asistencias/sesion/${sesion.id}/pase`)).status()).toBe(403)
    expect((await api(ajeno).post(`/asistencias/sesion/${sesion.id}/pase/cerrar`)).status()).toBe(403)
    const noInscrito = await abrirComo(browser, ALUMNOS.noInscrito)
    expect((await registrar(noInscrito, sesion.id, codigo)).status()).toBe(403)
    expect((await api(noInscrito).post(`/asistencias/sesion/${sesion.id}/pase`)).status()).toBe(403)
    expect((await api(noInscrito).get('/clases/mis-clases-activas')).ok()).toBeTruthy()
    expect(await (await api(noInscrito).get('/clases/mis-clases-activas')).json()).toEqual([])

    // El alumno ve primero la clase y luego escribe el código.
    const alumno = await abrirComo(browser, USERS.alumno, MOVIL)
    const clases = await (await api(alumno).get('/clases/mis-clases-activas')).json()
    expect(clases[0].pase).toBeTruthy()
    expect(JSON.stringify(clases)).not.toContain(codigo)
    await alumno.goto('/dashboard')
    const registro = alumno.getByRole('region', { name: 'Registrar asistencia' })
    await expect(registro).toContainText('E2E Materia')
    await expect(registro).toContainText('E2E-1Z')
    const campo = registro.getByLabel('Código que dicta tu docente')
    await expect(campo).toHaveAttribute('inputmode', 'numeric')
    await campo.fill(codigo === '0000' ? '1111' : '0000')
    await campo.press('Enter')
    await expect(registro.getByRole('alert')).toContainText('Código incorrecto. Te quedan 4 intentos.')
    await captura(alumno, 'alumno-codigo-incorrecto-movil')
    await campo.fill(codigo)
    await registro.getByRole('button', { name: 'Registrar' }).click()
    const hecho = alumno.getByRole('status', { name: 'Asistencia registrada' })
    await expect(hecho).toContainText('Asistencia registrada')
    await expect(hecho).toContainText(/E2E Materia · E2E-1Z · \d{2}:\d{2}/)
    await captura(alumno, 'alumno-registrado-movil')

    // Un reintento devuelve la misma marca, sin duplicarla ni cambiarle la hora.
    const reintento = await registrar(alumno, sesion.id, codigo)
    expect(reintento.ok()).toBeTruthy()
    const marca = await reintento.json()
    expect(marca).toMatchObject({ estado: 'ASISTENCIA', yaRegistrada: true })
    // La hora es la del servidor, en UTC, sin corrimiento de zona.
    expect(Math.abs(new Date(marca.hora).getTime() - Date.now())).toBeLessThan(120_000)
    const { marcas } = await estadoPase(docente, sesion.id)
    expect(marcas).toHaveLength(1)
    expect(marcas[0]).toMatchObject({ hora: marca.hora, porCodigo: true })

    // El contador del docente viene del servidor.
    await expect(pase).toContainText('1 de 4 registrados')
    await expect(fila('E2E Alumno')).toContainText('con código')
    await expect(fila('E2E Alumno').getByRole('button', { name: 'Asistencia' })).toHaveAttribute('aria-pressed', 'true')

    // El docente marca a Beatriz mientras ella manda su código: gana la marca del docente.
    const beatriz = await abrirComo(browser, ALUMNOS.beatriz)
    const idBeatriz = (await lista(docente, sesion.id))[ALUMNOS.beatriz].alumnoId
    const [deBeatriz, delDocente] = await Promise.all([
      registrar(beatriz, sesion.id, codigo),
      api(docente).post('/asistencias/pasar-lista', {
        data: { claseSesionId: sesion.id, registros: [{ alumnoId: idBeatriz, estado: 'RETARDO' }] },
      }),
    ])
    expect(deBeatriz.ok(), await deBeatriz.text()).toBeTruthy()
    expect(delDocente.ok(), await delDocente.text()).toBeTruthy()
    expect((await lista(docente, sesion.id))[ALUMNOS.beatriz].estado).toBe('RETARDO')
    await expect(fila('E2E Beatriz').getByRole('button', { name: 'Retardo' })).toHaveAttribute('aria-pressed', 'true')

    // Más tiempo: el vencimiento lo mueve el servidor.
    const antes = segundos(await pase.getByRole('timer').textContent())
    await pase.getByRole('button', { name: '+1 minuto' }).click()
    await expect.poll(async () => segundos(await pase.getByRole('timer').textContent())).toBeGreaterThan(antes + 30)

    // Al cerrar se ven primero los pendientes; cerrar no guarda la lista.
    await pase.getByRole('button', { name: 'Cerrar código' }).click()
    await expect(pase).toHaveCount(0)
    const aviso = panel.getByRole('status').filter({ hasText: 'Código cerrado' })
    await expect(aviso).toContainText('2 de 4 se registraron')
    await expect(aviso).toContainText('2 pendientes')
    await expect(fila('E2E Carlos')).toBeVisible()
    await expect(fila('E2E Diana')).toBeVisible()
    await expect(fila('E2E Alumno')).toHaveCount(0)
    await captura(docente, 'docente-codigo-cerrado-escritorio')

    // Con el código cerrado ya no se registra nadie.
    const diana = await abrirComo(browser, ALUMNOS.diana)
    const tarde = await registrar(diana, sesion.id, codigo)
    expect(tarde.status()).toBe(410)
    expect((await tarde.json()).message).toContain('ya cerró')

    await aviso.getByRole('button', { name: 'Marcar pendientes como faltas' }).click()
    const dialogo = docente.getByRole('dialog')
    await expect(dialogo).toContainText('Marcar 2 pendientes como faltas')
    await dialogo.getByRole('button', { name: 'Marcar como faltas' }).click()
    await expect(fila('E2E Carlos').getByRole('button', { name: 'Falta' })).toHaveAttribute('aria-pressed', 'true')
    await expect(panel).toContainText('Cambios sin guardar')
    await fila('E2E Diana').getByRole('button', { name: 'Justificado' }).click()
    await panel.getByRole('button', { name: /^Guardar/ }).click()
    await expect(panel).toContainText(/Lista guardada a las/)
    const guardada = await lista(docente, sesion.id)
    expect(guardada[USERS.alumno].estado).toBe('ASISTENCIA')
    expect(guardada[ALUMNOS.beatriz].estado).toBe('RETARDO')
    expect(guardada[ALUMNOS.carlos].estado).toBe('FALTA')
    expect(guardada[ALUMNOS.diana].estado).toBe('JUSTIFICADA')

    // Un código nuevo no pisa la corrección del docente.
    await panel.getByRole('button', { name: 'Abrir pase con código' }).click()
    await expect(pase).toBeVisible()
    const nuevo = (await estadoPase(docente, sesion.id)).codigo
    expect(await (await registrar(diana, sesion.id, nuevo)).json()).toMatchObject({ estado: 'JUSTIFICADA', yaRegistrada: true })
    await pase.getByRole('button', { name: 'Cerrar código' }).click()
    await expect(pase).toHaveCount(0)

    const fin = await api(docente).patch(`/clases/${sesion.id}/finalizar`)
    expect(fin.ok(), await fin.text()).toBeTruthy()
  })

  test('sin señal, la lista del docente se concilia con los registros con código', async ({ browser }) => {
    test.setTimeout(120_000)
    const docente = await abrirComo(browser, USERS.colega, MOVIL)
    const manana = new Date()
    manana.setDate(manana.getDate() + 1)
    manana.setHours(12, 0, 0, 0)
    const sesion = await iniciarClase(docente, manana.toISOString())
    const { panel, pase, fila } = partes(docente)

    await docente.goto(`/docente/pasar-lista/${sesion.id}`)
    await panel.getByRole('button', { name: 'Abrir pase con código' }).click()
    await expect(pase).toBeVisible()
    const { codigo } = await estadoPase(docente, sesion.id)

    const alumno = await abrirComo(browser, USERS.alumno)
    expect((await (await registrar(alumno, sesion.id, codigo)).json()).estado).toBe('ASISTENCIA')
    await expect(fila('E2E Alumno')).toContainText('con código')

    // Se cae la señal: el docente corrige a mano y guarda; la lista espera en la cola.
    await docente.context().setOffline(true)
    await fila('E2E Alumno').getByRole('button', { name: 'Retardo' }).click()
    await panel.getByRole('button', { name: /^Guardar/ }).click()
    await docente.getByRole('dialog').getByRole('button', { name: 'Guardar con faltas' }).click()
    await expect(panel).toContainText('Sin conexión: la lista se enviará sola')
    await expect(fila('E2E Carlos')).toContainText('por enviar')
    await expect(pase).toContainText('Sin conexión')
    await captura(docente, 'docente-sin-conexion-movil')

    // Mientras tanto Carlos se registra con el código.
    const carlos = await abrirComo(browser, ALUMNOS.carlos)
    expect(await (await registrar(carlos, sesion.id, codigo)).json()).toMatchObject({ estado: 'ASISTENCIA', yaRegistrada: false })

    // Vuelve la señal: la falta por omisión no pisa a Carlos y la corrección del docente se conserva.
    await docente.context().setOffline(false)
    await expect(panel).toContainText(/Lista enviada a las .* al volver la señal/, { timeout: 40_000 })
    await expect(fila('E2E Carlos').getByRole('button', { name: 'Asistencia' })).toHaveAttribute('aria-pressed', 'true')
    await expect(fila('E2E Carlos')).not.toContainText('por enviar')
    const final = await lista(docente, sesion.id)
    expect(final[USERS.alumno].estado).toBe('RETARDO')
    expect(final[ALUMNOS.carlos].estado).toBe('ASISTENCIA')
    expect(final[ALUMNOS.beatriz].estado).toBe('FALTA')
    expect(final[ALUMNOS.diana].estado).toBe('FALTA')

    await pase.getByRole('button', { name: 'Cerrar código' }).click()
    const fin = await api(docente).patch(`/clases/${sesion.id}/finalizar`)
    expect(fin.ok(), await fin.text()).toBeTruthy()
  })
})
