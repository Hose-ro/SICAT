import { expect, test } from '@playwright/test'
import { mockApi } from './fixtures.js'

const dia = (n) => new Date(Date.now() - n * 86400000).toISOString()
const asistencia = (id, estado, justificante = null) => ({ id, estado, justificante, unidad: 1, fecha: dia(id), grupo: { id: 1, nombre: '3A' } })

test('el alumno manda su justificante y la falta queda en revisión', async ({ page }) => {
  await mockApi(page, 'ALUMNO')
  let enviado = null
  await page.route('**/api/asistencias/mis-asistencias/**', (route) => route.fulfill({ json: [
    asistencia(2, 'FALTA', enviado ? { id: 9, estado: 'PENDIENTE', motivo: 'Cita médica' } : null),
    asistencia(4, 'FALTA', { id: 8, estado: 'RECHAZADO', motivo: 'Enfermo', respuesta: 'Falta la receta' }),
    asistencia(6, 'ASISTENCIA'),
  ] }))
  await page.route('**/api/asistencias/2/justificar', (route) => {
    enviado = { method: route.request().method(), body: route.request().postDataBuffer()?.toString('latin1') ?? '' }
    return route.fulfill({ json: { id: 9, estado: 'PENDIENTE' } })
  })
  await page.goto('/alumno/materias/1')

  const faltas = page.getByRole('list', { name: 'Historial de asistencia' })
  await expect(faltas.getByText('Justificante no aceptado: Falta la receta')).toBeVisible()
  await expect(faltas.getByRole('button', { name: 'Enviar otro' })).toBeVisible()

  await faltas.getByRole('button', { name: 'Justificar' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Justificar falta' })
  await expect(dialogo.getByText(/mientras tanto cuenta como falta/)).toBeVisible()
  await expect(dialogo.getByRole('button', { name: 'Enviar a mi docente' })).toBeDisabled()
  await dialogo.getByLabel('Motivo').fill('Cita médica')
  await dialogo.locator('input[type=file]').setInputFiles({ name: 'receta.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') })
  await expect(dialogo.getByText('receta.pdf')).toBeVisible()
  await dialogo.getByRole('button', { name: 'Enviar a mi docente' }).click()

  await expect(dialogo).toBeHidden()
  await expect(faltas.getByText('En revisión')).toBeVisible()
  expect(enviado.method).toBe('POST')
  expect(Buffer.from(enviado.body, 'latin1').toString('utf8')).toContain('Cita médica')
  expect(enviado.body).toContain('filename="receta.pdf"')
})

test('el docente acepta o rechaza los justificantes desde su menú', async ({ page }) => {
  await mockApi(page, 'DOCENTE')
  const revisiones = []
  const item = (id, nombre) => ({
    id, motivo: 'Cita médica en el IMSS', estado: 'PENDIENTE', createdAt: dia(1), archivoNombre: id === 1 ? 'receta.pdf' : null,
    alumno: { id: 10 + id, nombre, numeroControl: '23Q010' + id },
    sesion: { id: 50, fecha: dia(3), unidad: 'Unidad 2', materia: { id: 1, nombre: 'Matemáticas' }, grupo: { id: 1, nombre: '3A' } },
  })
  await page.route('**/api/justificantes?**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/justificantes', (route) => route.fulfill({ json: [item(1, 'Ana Martínez'), item(2, 'Luis Pérez')] }))
  await page.route('**/api/justificantes/*', (route) => {
    revisiones.push(route.request().postDataJSON())
    return route.fulfill({ json: { ok: true } })
  })
  await page.goto('/dashboard')
  await page.getByRole('link', { name: 'Justificantes' }).first().click()

  await expect(page.getByRole('heading', { name: 'Justificantes', level: 1 })).toBeVisible()
  const ana = page.getByRole('listitem').filter({ hasText: 'Ana Martínez' })
  await expect(ana.getByRole('button', { name: 'Ver comprobante' })).toBeVisible()
  await ana.getByRole('button', { name: 'Aceptar', exact: true }).click()
  await expect(ana).toBeHidden()

  const luis = page.getByRole('listitem').filter({ hasText: 'Luis Pérez' })
  await luis.getByRole('button', { name: 'No aceptar' }).click()
  await luis.getByLabel('Motivo para el alumno (opcional)').fill('Falta la receta')
  await luis.getByRole('button', { name: 'No aceptar' }).click()
  await expect(page.getByText('No hay justificantes por revisar.')).toBeVisible()

  expect(revisiones).toEqual([{ aceptar: true }, { aceptar: false, respuesta: 'Falta la receta' }])

  await page.getByRole('button', { name: 'Revisados' }).click()
  await expect(page.getByText('No has revisado justificantes en los últimos 60 días.')).toBeVisible()
})
