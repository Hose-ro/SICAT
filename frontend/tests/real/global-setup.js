import { execFileSync } from 'node:child_process'
import { chromium } from '@playwright/test'
import { login, USERS } from './helpers.js'

export default async function globalSetup(config) {
  execFileSync('npm', ['--prefix', '../backend', 'run', '-s', 'e2e:fixture', '--', 'up'], { stdio: 'inherit' })

  // El administrador configura dos pasos una vez por base, incluso si Playwright reinicia un worker.
  delete process.env.SICAT_E2E_ADMIN_COOKIES
  const { baseURL, launchOptions } = config.projects[0].use
  const browser = await chromium.launch(launchOptions)
  try {
    const page = await browser.newPage({ baseURL })
    await login(page, USERS.admin)
    process.env.SICAT_E2E_ADMIN_COOKIES = JSON.stringify(await page.context().cookies())
  } finally {
    await browser.close()
  }
}
