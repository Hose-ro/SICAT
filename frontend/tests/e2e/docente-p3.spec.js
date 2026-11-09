import { test, expect } from '@playwright/test'
import { mockApi, horario } from './fixtures'

const panel = (pendientes, listasPendientes = 0) => ({
  clasesHoy: [], claseActual: null, proximaClase: null, proximasSuspensiones: [],
  resumen: { materias: 1, clasesHoy: 2, listasPendientes },
  pendientes, materias: [],
})

test('Inicio: el día es el título y sólo aparece lo que está pendiente', async ({ page }) => {
  await mockApi(page, 'DOCENTE')
  await page.route('**/api/dashboard/docente', (route) => route.fulfill({ json: panel({ alumnosEnRiesgo: 3, entregasSinCalificar: 0, solicitudes: 0 }, 1) }))
  await page.goto('/dashboard')

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^(Domingo|Lunes|Martes|Miércoles|Jueves|Viernes|Sábado) \d+ de \w+$/)
  await expect(page.getByText('Tienes 2 clases hoy.')).toBeVisible()
  await expect(page.getByText(/urgente/)).toHaveCount(0)
  const atencion = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Requiere tu atención' }) })
  await expect(atencion.getByRole('link')).toHaveText(['1 lista sin pasar', '3 alumnos en riesgo'])
  await expect(page.getByText(/^0 /)).toHaveCount(0)
})

test('Inicio sin pendientes dice que estás al día', async ({ page }) => {
  await mockApi(page, 'DOCENTE')
  await page.route('**/api/dashboard/docente', (route) => route.fulfill({ json: panel({ alumnosEnRiesgo: 0, entregasSinCalificar: 0, solicitudes: 0 }) }))
  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { name: 'Estás al día' })).toBeVisible()
})

test('el menú del docente lleva a Alumnos en riesgo y Justificantes', async ({ page }) => {
  await mockApi(page, 'DOCENTE')
  await page.goto('/docente/horario')
  const menu = page.getByRole('complementary', { name: 'Menú principal' })
  await menu.getByRole('link', { name: 'Alumnos en riesgo' }).click()
  await expect(page).toHaveURL(/\/docente\/riesgo$/)
  await expect(menu.getByRole('link', { name: 'Solicitudes' })).toHaveCount(0)
  await menu.getByRole('link', { name: 'Justificantes' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Justificantes' })).toBeVisible()
})

test('una clase del horario abre su materia', async ({ page }) => {
  await mockApi(page, 'DOCENTE')
  await page.goto('/docente/horario')
  await page.getByRole('button', { name: /Matemáticas/ }).first().click()
  await expect(page.getByRole('link', { name: 'Abrir la materia' })).toHaveAttribute('href', `/materias/1?grupo=${horario.grupo.id}`)
})
