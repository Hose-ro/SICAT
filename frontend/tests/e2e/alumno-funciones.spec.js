import { expect, test } from '@playwright/test'
import { prepararAlumno } from './alumno-fixture.js'

const OUT = process.env.CAPTURAS_DIR

test('Inicio: avisos recientes del docente, el personal primero', async ({ page }) => {
  await prepararAlumno(page)
  await page.goto('/dashboard')
  const avisos = page.getByRole('region', { name: 'Avisos' })
  const enlaces = avisos.getByRole('link')
  await expect(enlaces).toHaveCount(2)
  await expect(enlaces.first()).toContainText('Llevas 7 faltas')
  await expect(enlaces.first()).toContainText('Sólo para ti')
  await expect(enlaces.first()).toHaveAttribute('href', '/alumno/materias/2')
  // El de hace 20 días ya no es reciente.
  await expect(avisos.getByText('Examen de la unidad 3')).toHaveCount(0)
})

test('el riesgo se dice en clases: cuántas faltas para entrar y cuántas asistencias para salir', async ({ page }) => {
  await prepararAlumno(page)
  await page.goto('/dashboard')
  // POO: 30 registros, 10 ausencias (33 %): 4 asistencias seguidas la sacan (10 de 34 = 29 %).
  await expect(page.getByRole('region', { name: 'Alertas' })).toContainText('Para salir: 4 asistencias seguidas, sin retardo')
  await page.goto('/materias')
  await expect(page.getByRole('link', { name: /Programación Orientada a Objetos/ })).toContainText('Para salir del riesgo: 4 asistencias seguidas')
  await expect(page.getByRole('link', { name: /Programación Orientada a Objetos/ })).toContainText('Uno es sólo para ti')
  if (OUT) await page.screenshot({ path: `${OUT}/mis-materias.png`, fullPage: true })
})

test('el aviso de clase en curso dice si ya te pasaron lista', async ({ page }) => {
  await prepararAlumno(page, { miAsistencia: 'RETARDO' })
  await page.goto('/dashboard')
  await expect(page.getByRole('link', { name: /Clase en curso/ })).toContainText('Ya te registraron: Retardo')
  if (OUT) await page.screenshot({ path: `${OUT}/inicio.png`, fullPage: true })
})

test('Calificaciones muestra el final del curso cuando el docente lo cerró', async ({ page }) => {
  await prepararAlumno(page)
  await page.goto('/calificaciones')
  const discretas = page.getByRole('region', { name: /Matemáticas Discretas/ })
  await expect(discretas).toContainText('Final del curso')
  await expect(discretas).toContainText('85')
  await expect(discretas).toContainText('Acreditada · Notable')
  await expect(page.getByRole('region', { name: /Cálculo Integral/ })).not.toContainText('Final del curso')
  if (OUT) await page.screenshot({ path: `${OUT}/calificaciones.png`, fullPage: true })
})

test('la materia reúne asistencia, tareas y calificaciones; Asistencias sale del menú', async ({ page }) => {
  await prepararAlumno(page)
  await page.goto('/materias')
  const menu = page.getByRole('complementary', { name: 'Menú principal' })
  await expect(menu.getByRole('link', { name: 'Mis materias' })).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Asistencias' })).toHaveCount(0)

  await page.goto('/alumno/materias/1?tab=calificaciones')
  await expect(page.getByRole('tab', { name: 'Calificaciones' })).toHaveAttribute('aria-selected', 'true')
  const panel = page.getByRole('tabpanel')
  await expect(panel).toContainText('Final del curso')
  await expect(panel).toContainText('Acreditada · Notable')
  await expect(panel.getByText('Unidad 1')).toBeVisible()
  await expect(panel).toContainText('92')
  if (OUT) await page.screenshot({ path: `${OUT}/materia-calificaciones.png`, fullPage: true })
})
