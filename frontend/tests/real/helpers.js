import { createHmac } from 'node:crypto'
import { expect } from '@playwright/test'
import { API } from '../../playwright.real.config.js'

export const PASSWORD = process.env.E2E_PASSWORD || 'Sicat-e2e-2026!'
export const USERS = { docente: 'e2e.docente', colega: 'e2e.colega', ranking: 'e2e.ranking', ajeno: 'e2e.ajeno', admin: 'e2e.admin', alumno: 'E2E00001' }

const totp = (secreto, paso) => {
  const bits = [...secreto].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('')
  const clave = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))
  const contador = Buffer.alloc(8)
  contador.writeBigUInt64BE(BigInt(paso))
  const h = createHmac('sha1', clave).update(contador).digest()
  return String((h.readUInt32BE(h[h.length - 1] & 15) & 0x7fffffff) % 1e6).padStart(6, '0')
}

async function configurarSegundoPaso(page) {
  const configurar = page.getByRole('button', { name: 'Activar y entrar' })
  await expect(configurar).toBeVisible()
  const clave = (await page.locator('.select-all.font-mono').textContent()).replace(/\s/g, '')
  await page.getByLabel('Código de verificación').fill(totp(clave, Math.floor(Date.now() / 30000)))
  await configurar.click()
  await page.getByLabel('Ya los guardé en un lugar seguro').check()
  await page.getByRole('button', { name: 'Continuar' }).click()
}

/** Login real por la interfaz; la cookie httpOnly queda en el contexto. */
export async function login(page, identifier, password = PASSWORD) {
  // El recorrido de bienvenida no es lo que se prueba aquí y tapa la pantalla.
  await page.addInitScript(() => {
    const leer = Storage.prototype.getItem
    Storage.prototype.getItem = function (clave) {
      return /\.bienvenida\./.test(clave) ? 'vista' : leer.call(this, clave)
    }
  })
  const menu = page.getByRole('complementary', { name: 'Menú principal' })
  const adminCookies = process.env.SICAT_E2E_ADMIN_COOKIES
  if (identifier === USERS.admin && adminCookies) {
    await page.context().addCookies(JSON.parse(adminCookies))
    await page.goto('/')
    await expect(menu).toBeVisible()
    return
  }
  await page.goto('/login')
  await page.getByLabel(/usuario|número de control/i).first().fill(identifier)
  await page.getByLabel(/contraseña/i).first().fill(password)
  // Sólo el alumno (entra con número de control) consulta el aviso de privacidad.
  const esAlumno = !identifier.includes('.')
  const consultaAviso = esAlumno && page.waitForResponse((res) => res.url().includes('/auth/aviso-privacidad'))
  await page.getByRole('button', { name: /iniciar sesión|entrar/i }).click()
  const dosPasos = page.getByRole('heading', { name: 'Verificación en dos pasos' })
  const aviso = page.getByRole('checkbox', { name: 'He leído y acepto el aviso de privacidad' })
  await expect(dosPasos.or(menu).or(aviso).or(page.getByRole('alert')).first()).toBeVisible()
  if (await dosPasos.isVisible()) await configurarSegundoPaso(page)
  // Cada rol aterriza en una ruta distinta (ALUMNO va a /materias); basta con salir de /login.
  await expect(page).not.toHaveURL(/\/login/)
  if (consultaAviso) {
    await consultaAviso
    // El alumno del fixture aún no acepta la versión vigente del aviso.
    await expect(menu.or(aviso).first()).toBeVisible()
    if (await aviso.isVisible()) {
      await aviso.check()
      await page.getByRole('button', { name: 'Aceptar y continuar' }).click()
    }
  }
  await expect(menu).toBeVisible()
}

/** Llamada a la API con las cookies del contexto de la página. */
export function api(page) {
  const base = `${API}/api`
  return {
    get: (path, options) => page.request.get(base + path, options),
    post: (path, options) => page.request.post(base + path, options),
    put: (path, options) => page.request.put(base + path, options),
    patch: (path, options) => page.request.patch(base + path, options),
    delete: (path, options) => page.request.delete(base + path, options),
  }
}

export async function materiaE2E(page, clave = 'E2E-1') {
  const res = await api(page).get('/materias/mis-materias')
  expect(res.ok()).toBeTruthy()
  const materia = (await res.json()).find((m) => m.clave === clave)
  expect(materia, `la materia ${clave} debe existir para el usuario`).toBeTruthy()
  return materia
}
