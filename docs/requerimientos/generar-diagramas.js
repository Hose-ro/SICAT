// Diagramas de la especificación de requerimientos: contexto y casos de uso por actor.
// Uso (desde la raíz): NODE_PATH=frontend/node_modules node docs/requerimientos/generar-diagramas.js
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

const SALIDA = path.join(__dirname, 'diagramas')
fs.mkdirSync(SALIDA, { recursive: true })
const AZUL = '#1F3F7A', BORDE = '#9FB3D1', FONDO = '#EEF3FA', TXT = '#1C2430', GRIS = '#5A6573'
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')

function lineas(t, max) {
  const out = []; let l = ''
  for (const w of t.split(' ')) { if ((l + ' ' + w).trim().length > max && l) { out.push(l); l = w } else l = (l + ' ' + w).trim() }
  return l ? [...out, l] : out
}
function texto(x, y, t, { size = 13, max = 22, color = TXT, peso = 400 } = {}) {
  const ls = lineas(t, max), h = size * 1.25
  return ls.map((l, i) => `<text x="${x}" y="${y + (i - (ls.length - 1) / 2) * h + size * 0.35}" text-anchor="middle" font-size="${size}" font-weight="${peso}" fill="${color}">${esc(l)}</text>`).join('')
}
function monito(x, y, nombre) {
  return `<g stroke="${AZUL}" stroke-width="2" fill="none"><circle cx="${x}" cy="${y}" r="13"/><line x1="${x}" y1="${y + 13}" x2="${x}" y2="${y + 50}"/><line x1="${x - 22}" y1="${y + 26}" x2="${x + 22}" y2="${y + 26}"/><line x1="${x}" y1="${y + 50}" x2="${x - 18}" y2="${y + 78}"/><line x1="${x}" y1="${y + 50}" x2="${x + 18}" y2="${y + 78}"/></g>${texto(x, y + 98, nombre, { size: 14, peso: 700, max: 16 })}`
}
const svg = (w, h, cuerpo) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Arial, Helvetica, sans-serif"><rect width="${w}" height="${h}" fill="#fff"/>${cuerpo}</svg>`

// ---------- casos de uso por actor ----------
const ACTORES = {
  alumno: { nombre: 'Alumno', casos: ['Activar cuenta con código', 'Iniciar sesión', 'Registrar asistencia con código', 'Consultar materias y horario', 'Entregar tarea', 'Justificar una falta', 'Consultar calificaciones', 'Consultar historial académico', 'Responder evaluación docente', 'Suscribir calendario', 'Recibir notificaciones'] },
  docente: { nombre: 'Docente', casos: ['Cargar lista y entregar códigos', 'Armar su horario', 'Pasar lista', 'Abrir pase con código', 'Revisar justificantes', 'Crear y calificar tareas', 'Definir criterios de evaluación', 'Capturar calificaciones', 'Cerrar curso', 'Dar seguimiento a alumnos en riesgo', 'Publicar avisos', 'Registrar tutoría', 'Consultar historial de cambios', 'Descargar reportes'] },
  jefe: { nombre: 'Jefe de carrera', casos: ['Iniciar sesión con dos pasos', 'Supervisar clases del día', 'Atender pendientes y observaciones', 'Consultar horarios de la carrera', 'Consultar grupos y expedientes', 'Revisar registro de docentes', 'Mantener materias y retícula', 'Asignar tutor', 'Programar reunión y generar acta', 'Aplicar evaluación docente', 'Generar informe del periodo'] },
  admin: { nombre: 'Administración', casos: ['Iniciar sesión con dos pasos', 'Administrar usuarios', 'Aprobar registros', 'Restablecer dos pasos', 'Mantener catálogos', 'Crear grupos', 'Armar horarios', 'Configurar calendario escolar', 'Cerrar periodo', 'Consultar historial académico'] },
}
function casosDeUso({ nombre, casos }) {
  // Una sola columna: así ninguna línea del actor cruza otra elipse.
  const rx = 170, ry = 22, gy = 54, x0 = 300, y0 = 76
  const W = x0 + 2 * rx + 70, H = y0 + casos.length * gy + 20
  let c = `<rect x="${x0 - 50}" y="20" width="${2 * rx + 100}" height="${H - 35}" rx="10" fill="#FAFBFD" stroke="${BORDE}" stroke-width="1.5"/>`
  c += `<text x="${x0 - 34}" y="46" font-size="15" font-weight="700" fill="${AZUL}">SICAT</text>`
  const ax = 90, ay = H / 2 - 60
  casos.forEach((t, i) => {
    const cx = x0 + rx, cy = y0 + 12 + i * gy
    c += `<line x1="${ax + 26}" y1="${ay + 30}" x2="${cx - rx}" y2="${cy}" stroke="${BORDE}" stroke-width="1.2"/>`
    c += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${FONDO}" stroke="${AZUL}" stroke-width="1.5"/>${texto(cx, cy, t, { max: 40 })}`
  })
  return svg(W, H, c + monito(ax, ay, nombre))
}

// ---------- contexto ----------
function contexto() {
  const W = 900, H = 560, cx = 450, cy = 280
  let c = `<rect x="${cx - 120}" y="${cy - 60}" width="240" height="120" rx="14" fill="${AZUL}"/>`
  c += texto(cx, cy - 14, 'SICAT', { size: 22, color: '#fff', peso: 700 }) + texto(cx, cy + 20, 'API NestJS + interfaz web React', { size: 12, color: '#DCE6F4', max: 34 })
  const actores = [['Alumno', 90, 70], ['Docente', 90, 330], ['Jefe de carrera', 810, 70], ['Administración', 810, 330]]
  for (const [n, x, y] of actores) {
    c += `<line x1="${x < cx ? x + 30 : x - 30}" y1="${y + 40}" x2="${x < cx ? cx - 120 : cx + 120}" y2="${cy}" stroke="${BORDE}" stroke-width="1.5"/>` + monito(x, y, n)
  }
  const ext = [['PostgreSQL (Neon)', 'Datos y archivos', 150, 500], ['Correo SMTP', 'Códigos y verificaciones', 330, 500], ['Web Push', 'Avisos del navegador', 510, 500], ['Sentry', 'Errores', 690, 500], ['Cloudflare R2', 'Respaldos nocturnos', 300, 40], ['Apps de calendario', 'Suscripción .ics', 600, 40]]
  for (const [n, d, x, y] of ext) {
    c += `<line x1="${x}" y1="${y < cy ? y + 24 : y - 24}" x2="${cx + (x - cx) * 0.25}" y2="${y < cy ? cy - 60 : cy + 60}" stroke="${BORDE}" stroke-width="1.5" stroke-dasharray="5 4"/>`
    c += `<rect x="${x - 80}" y="${y - 24}" width="160" height="48" rx="8" fill="#fff" stroke="${GRIS}" stroke-width="1.3"/>${texto(x, y - 7, n, { size: 12.5, peso: 700, max: 24 })}${texto(x, y + 11, d, { size: 11, color: GRIS, max: 28 })}`
  }
  return svg(W, H, c)
}

;(async () => {
  const diagramas = [['contexto', contexto()], ...Object.entries(ACTORES).map(([k, a]) => [`cu-${k}`, casosDeUso(a)])]
  const navegador = await chromium.launch({ channel: 'chrome' })
  const pagina = await navegador.newPage({ deviceScaleFactor: 2 })
  for (const [archivo, s] of diagramas) {
    await pagina.setContent(`<html><body style="margin:0">${s}</body></html>`)
    await (await pagina.$('svg')).screenshot({ path: path.join(SALIDA, `${archivo}.png`) })
  }
  await navegador.close()
  console.log('ok', diagramas.map((d) => d[0]).join(', '))
})()
