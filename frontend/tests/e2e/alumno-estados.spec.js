import { expect, test } from '@playwright/test'
import { prepararAlumno } from './alumno-fixture.js'

const OUT = process.env.CAPTURAS_DIR
const ficha = (page, nombre) => page.getByRole('listitem').filter({
  has: page.getByRole('heading', { level: 2, name: nombre, exact: true }),
})

test('una materia en riesgo se ve en riesgo en Inicio, Mis materias y su detalle', async ({ page }) => {
  await prepararAlumno(page)
  await page.goto('/dashboard')
  await expect(page.getByRole('region', { name: 'Alertas' }).getByText(/En riesgo por faltas y retardos/)).toBeVisible()

  // Asistencias ya no es una página aparte para el alumno: vive en Mis materias.
  await page.goto('/asistencias')
  await expect(page).toHaveURL(/\/materias$/)
  const poo = ficha(page, 'Programación Orientada a Objetos')
  await expect(poo.getByText('En riesgo por faltas y retardos')).toBeVisible()
  await expect(ficha(page, 'Matemáticas Discretas').getByText(/riesgo/)).toHaveCount(0)
  await expect(poo.getByText('67 % de asistencia', { exact: true })).toBeVisible()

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
  const observacion = page.getByText(/Tu docente: Falta el procedimiento/).locator('..')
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
  for (const [nombre, ruta] of [['tareas', '/tareas'], ['mis-materias', '/materias'], ['tarea-corregir', '/alumno/tareas/13']]) {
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
  await expect(page.getByRole('main').getByRole('link', { name: 'Materias', exact: true })).toHaveAttribute('href', '/materias')
  await expect(page.getByRole('tab', { name: 'Asistencias' })).toHaveAttribute('aria-selected', 'true')

  // Una sola lista: las faltas no se repiten en otro recuadro.
  const historial = page.getByRole('list', { name: 'Historial de asistencia' })
  await expect(historial.getByRole('button', { name: 'Justificar' })).toHaveCount(2)
  await page.getByRole('radio', { name: /Faltas y retardos/ }).click()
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

test('Mis materias: una ficha por materia con asistencia, pendientes y próxima clase', async ({ page }) => {
  await prepararAlumno(page)
  await page.goto('/materias')
  await expect(page.getByRole('heading', { level: 1, name: 'Mis materias' })).toBeVisible()
  // Nada del catálogo del administrador.
  await expect(page.getByText(/alumnos$/)).toHaveCount(0)
  await expect(page.getByText('Por asignar desde horarios')).toHaveCount(0)

  const poo = ficha(page, 'Programación Orientada a Objetos')
  await expect(page.getByRole('main').getByRole('heading', { level: 2 }).first()).toHaveText('Programación Orientada a Objetos')
  const enlace = poo.getByRole('link', { name: 'Programación Orientada a Objetos', exact: true })
  await expect(poo.getByRole('link')).toHaveCount(1)
  await expect(enlace).toHaveAttribute('href', '/alumno/materias/2')
  await expect(poo.getByText('67 % de asistencia', { exact: true })).toBeVisible()
  await expect(poo.getByText(/08:00 · Lab. Cómputo 2/)).toBeVisible()
  await expect(poo.getByText('En riesgo por faltas y retardos')).toBeVisible()
  await expect(poo.getByText('2 tareas pendientes', { exact: true })).toBeVisible()
  await expect(ficha(page, 'Taller de Ética').getByText('Sin pendientes', { exact: true })).toBeVisible()
  if (OUT) await page.screenshot({ path: `${OUT}/mis-materias-${page.viewportSize().width}.png`, fullPage: true })

  await enlace.click()
  await expect(page.getByRole('tab', { name: 'Asistencias' })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('tab', { name: 'Tareas' }).click()
  await expect(page.getByRole('tab', { name: 'Tareas' })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('tab', { name: 'Calificaciones' }).click()
  await expect(page.getByRole('tab', { name: 'Calificaciones' })).toHaveAttribute('aria-selected', 'true')
})

test('Mis tareas: tres vistas en lugar de cuatro filtros, y sin «Sin calificar» en lo no entregado', async ({ page }) => {
  await prepararAlumno(page)
  await page.goto('/tareas')
  await expect(page.getByRole('radio', { name: /Por hacer 4/ })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByLabel('Ordenar por')).toHaveCount(0)
  await expect(page.getByLabel('Buscar tarea')).toHaveCount(0)
  const filas = page.getByRole('list', { name: 'Por hacer' }).getByRole('link')
  // Lo urgente primero: atrasada y por corregir antes que lo que vence después.
  await expect(filas.first()).toContainText('Ejercicios de relaciones y funciones')
  await expect(filas.nth(1)).toContainText('Integrales por partes')
  await expect(filas.nth(1)).toContainText('Falta el procedimiento del ejercicio 6.')
  await expect(page.getByText('Sin calificar')).toHaveCount(0)
  if (OUT) await page.screenshot({ path: `${OUT}/tareas-por-hacer-${page.viewportSize().width}.png`, fullPage: true })

  await page.getByRole('radio', { name: /Terminadas/ }).click()
  await expect(page).toHaveURL(/vista=terminadas/)
  const terminadas = page.getByRole('list', { name: 'Terminadas' })
  await expect(terminadas.getByRole('link', { name: /Sumas de Riemann/ })).toContainText('64')
  await page.getByLabel('Materia').selectOption({ label: 'Cálculo Integral' })
  await expect(terminadas.getByRole('link')).toHaveCount(1)
})
