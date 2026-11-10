import { test, expect } from '@playwright/test'
import { mockApi } from './fixtures'

// mockApi marca las diapositivas como vistas en cada carga; aquí se quita esa
// marca sólo en la primera, para entrar como alguien que llega por primera vez
// y comprobar que al recargar ya no salen.
const primeraVez = (page, perfil) => page.addInitScript((p) => {
  if (sessionStorage.getItem('prueba.primera-carga')) return
  sessionStorage.setItem('prueba.primera-carga', '1')
  localStorage.removeItem(`sicat.${p}.bienvenida.1`)
}, perfil)
const diapositiva = (ventana, titulo) => ventana.getByRole('heading', { level: 3, name: titulo })

test('el alumno nuevo ve las diapositivas de su panel una sola vez', async ({ page }) => {
  await mockApi(page, 'ALUMNO')
  await primeraVez(page, 'alumno')
  await page.goto('/dashboard')

  const ventana = page.getByRole('dialog', { name: 'Cómo funciona SICAT' })
  await expect(diapositiva(ventana, 'Te damos la bienvenida a SICAT')).toBeVisible()
  await expect(ventana).toContainText('1 de 5')
  await ventana.getByRole('button', { name: 'Siguiente' }).click()
  await expect(diapositiva(ventana, 'Tu menú')).toBeVisible()
  await expect(ventana.getByText('Mis materias', { exact: true })).toBeVisible()
  // Sólo se ve la diapositiva actual.
  await expect(diapositiva(ventana, 'Te damos la bienvenida a SICAT')).toHaveCount(0)
  // También se avanza y se regresa con las flechas.
  await page.keyboard.press('ArrowRight')
  await expect(ventana).toContainText('3 de 5')
  await expect(diapositiva(ventana, 'Cómo entregar una tarea')).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect(ventana).toContainText('2 de 5')
  await ventana.getByRole('button', { name: 'Siguiente' }).click()
  await ventana.getByRole('button', { name: 'Siguiente' }).click()
  await ventana.getByRole('button', { name: 'Siguiente' }).click()
  await ventana.getByRole('button', { name: 'Empezar' }).click()
  await expect(ventana).toBeHidden()

  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Cómo funciona SICAT' })).toHaveCount(0)
})

test('administración ve sus diapositivas la primera vez y puede saltarlas', async ({ page }) => {
  await mockApi(page, 'ADMIN')
  await primeraVez(page, 'admin')
  await page.goto('/dashboard')

  const ventana = page.getByRole('dialog', { name: 'Cómo funciona SICAT' })
  await expect(ventana.getByText(/preparas la operación escolar/)).toBeVisible()
  await ventana.getByRole('button', { name: 'Saltar' }).click()
  await expect(ventana).toBeHidden()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Administración escolar' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Cómo funciona SICAT' })).toHaveCount(0)
})

test('desde el menú se vuelven a ver las diapositivas del perfil', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await mockApi(page, 'ADMIN')
  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { name: 'Administración escolar' })).toBeVisible()

  await page.getByRole('button', { name: 'Cómo funciona SICAT' }).click()
  const ventana = page.getByRole('dialog', { name: 'Cómo funciona SICAT' })
  await ventana.getByRole('button', { name: 'Siguiente' }).click()
  await expect(diapositiva(ventana, 'Tu menú')).toBeVisible()
  await expect(ventana.getByText('Usuarios y accesos', { exact: true })).toBeVisible()
  await expect(ventana.getByText('Calendario escolar', { exact: true })).toBeVisible()
})
