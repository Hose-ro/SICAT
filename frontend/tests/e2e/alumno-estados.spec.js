import { expect, test } from '@playwright/test'
import { prepararAlumno } from './alumno-fixture.js'

const OUT = process.env.CAPTURAS_DIR

test('una materia en riesgo se ve en riesgo en Inicio, Asistencias y su detalle', async ({ page }) => {
  await prepararAlumno(page)
  await page.goto('/dashboard')
  await expect(page.getByRole('region', { name: 'Alertas' }).getByText(/En riesgo por faltas y retardos/)).toBeVisible()

  await page.goto('/asistencias')
  const poo = page.getByRole('article').filter({ hasText: 'Programación Orientada a Objetos' })
  await expect(poo.getByText('En riesgo por faltas y retardos')).toBeVisible()
  await expect(page.getByRole('article').filter({ hasText: 'Matemáticas Discretas' }).getByText(/riesgo/)).toHaveCount(0)
  await expect(page.getByText('· en riesgo en 1 materia')).toBeVisible()

  await page.goto('/alumno/materias/2')
  await expect(page.getByText('En riesgo por faltas y retardos')).toBeVisible()
  if (OUT) await page.screenshot({ path: `${OUT}/materia-detalle-movil.png`, fullPage: true })
})

test('cada tarea se llama igual en Inicio, Tareas y el detalle de la materia', async ({ page }) => {
  await prepararAlumno(page)
  await page.goto('/dashboard')
  const pendientes = page.getByRole('region', { name: 'Por hacer' })
  await expect(pendientes.getByText('Para corregir')).toBeVisible()
  await expect(pendientes.getByText('Atrasada')).toBeVisible()

  await page.goto('/tareas')
  const integrales = page.getByRole('listitem').filter({ hasText: 'Integrales por partes' })
  await expect(integrales.getByText('Para corregir', { exact: true })).toBeVisible()
  await expect(page.getByText('Requiere atención')).toHaveCount(0)
  await expect(page.getByRole('listitem').filter({ hasText: 'Ejercicios de relaciones' }).getByText('Atrasada', { exact: true })).toBeVisible()

  await page.goto('/alumno/tareas/13')
  await expect(page.getByText('Para corregir', { exact: true })).toBeVisible()
  // La observación de algo por corregir no se pinta de éxito.
  const observacion = page.getByText('Observación de tu docente').locator('..')
  await expect(observacion).not.toHaveClass(/bg-success/)
})

test('el aviso de clase en curso es el mismo y se anuncia con nombre', async ({ page }) => {
  await prepararAlumno(page)
  await page.goto('/dashboard')
  await expect(page.getByRole('link', { name: /Clase en curso: Programación Orientada a Objetos/ })).toBeVisible()
  if (OUT) await page.screenshot({ path: `${OUT}/inicio-${page.viewportSize().width}.png`, fullPage: true })
  await page.goto('/alumno/materias/2')
  await expect(page.getByRole('status').filter({ hasText: 'Clase en curso: Programación Orientada a Objetos' })).toBeVisible()
})

test('capturas de Tareas y Asistencias', async ({ page }) => {
  test.skip(!OUT, 'sólo al generar capturas')
  await prepararAlumno(page)
  for (const [nombre, ruta] of [['tareas', '/tareas'], ['asistencias', '/asistencias'], ['tarea-corregir', '/alumno/tareas/13']]) {
    await page.goto(ruta)
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: `${OUT}/${nombre}.png`, fullPage: true })
  }
})

test('capturas de Inicio y Horario', async ({ page }) => {
  test.skip(!OUT, 'sólo al generar capturas')
  await prepararAlumno(page, { activa: false })
  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')
  await page.screenshot({ path: `${OUT}/inicio-sin-clase.png`, fullPage: true })
  await page.goto('/alumno/horario')
  await page.getByText('Próximos días sin clases').waitFor()
  await page.screenshot({ path: `${OUT}/horario.png`, fullPage: true })
})

test('el detalle de materia dice cuál es, cabe en el teléfono y sus pestañas son pestañas', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await prepararAlumno(page)
  await page.goto('/alumno/materias/2')
  await expect(page.getByRole('heading', { level: 1, name: 'Programación Orientada a Objetos' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Materias' })).toHaveAttribute('href', '/materias')
  await expect(page.getByRole('tab', { name: 'Asistencias' })).toHaveAttribute('aria-selected', 'true')

  // Una sola lista: las faltas no se repiten en otro recuadro.
  const historial = page.getByRole('list', { name: 'Historial de asistencia' })
  await expect(historial.getByRole('button', { name: 'Justificar' })).toHaveCount(2)
  await page.getByRole('button', { name: /Faltas y retardos/ }).click()
  await expect(historial.getByRole('listitem')).toHaveCount(4)
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(desborde).toBeLessThanOrEqual(0)
  if (OUT) await page.screenshot({ path: `${OUT}/materia-asistencias.png`, fullPage: true })

  await page.getByRole('tab', { name: 'Tareas' }).click()
  await expect(page).toHaveURL(/tab=tareas/)
  const tarea = page.getByRole('link', { name: /Práctica 4: herencia y polimorfismo/ })
  await expect(tarea).toHaveAttribute('href', '/alumno/tareas/11')
  if (OUT) await page.screenshot({ path: `${OUT}/materia-tareas.png`, fullPage: true })
})
