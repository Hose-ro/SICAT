// Dibuja los diagramas entidad-relación del diccionario de datos a partir del
// esquema de Prisma y los guarda como PNG en docs/diccionario-datos/diagramas.
// Uso (desde la raíz): NODE_PATH=frontend/node_modules node docs/diccionario-datos/generar-diagramas.js
//
// Cada caja muestra la llave primaria y las llaves foráneas con su tabla
// destino. Sólo se dibujan las líneas entre tablas del mismo diagrama; las
// referencias a otras áreas (por ejemplo, a Usuario) se leen en la caja.
// Las líneas van en ángulo recto por los huecos entre cajas, sin cruzarlas.
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

const RAIZ = path.resolve(__dirname, '../..')
const { Prisma } = require(path.join(RAIZ, 'backend/node_modules/@prisma/client'))
const { AREAS } = require('./descripciones')
const SALIDA = path.join(__dirname, 'diagramas')

const MODELOS = Object.fromEntries(Prisma.dmmf.datamodel.models.map((m) => [m.name, m]))
// Vista general: sólo las relaciones que dan la estructura; se omiten las
// referencias que repiten un camino (por ejemplo ClaseSesion.materiaId, que ya
// llega por HorarioMateria) y las de Usuario, que casi todas las tablas tienen.
const GENERAL = ['Carrera', 'Aula', 'Grupo', 'Materia', 'Unidad', 'HorarioMateria', 'Inscripcion',
  'ClaseSesion', 'Tarea', 'CalificacionUnidad', 'Asistencia', 'EntregaTarea']
const GENERAL_ARISTAS = ['Grupo>Carrera', 'Materia>Carrera', 'Unidad>Materia', 'HorarioMateria>Materia', 'HorarioMateria>Grupo',
  'HorarioMateria>Aula', 'Inscripcion>Materia', 'Inscripcion>Grupo', 'ClaseSesion>HorarioMateria', 'Asistencia>ClaseSesion',
  'Tarea>Unidad', 'Tarea>Grupo', 'EntregaTarea>Tarea', 'CalificacionUnidad>Unidad', 'CalificacionUnidad>Grupo']

const AZUL = '#1F3F7A', BORDE = '#9FB3D1', FONDO = '#EEF3FA', LINEA = '#5A6573'
const CAB = 30, FILA = 20
let W = 310, COLS = 2, COMPACTO = false
const CARRIL = 9, HUECO_MIN = 34, CANAL_MIN = 34

const llavesPrimarias = (m) => m.primaryKey ? m.primaryKey.fields : m.fields.filter((f) => f.isId).map((f) => f.name)
const relaciones = (m) => m.fields.filter((f) => f.kind === 'object' && f.relationFromFields && f.relationFromFields.length)

function filasDe(nombre) {
  if (COMPACTO) return []
  const m = MODELOS[nombre]
  const pk = llavesPrimarias(m)
  const destino = new Map()
  for (const r of relaciones(m)) r.relationFromFields.forEach((c) => destino.set(c, r.type))
  const filas = pk.map((c) => ({ tag: destino.has(c) ? 'PK·FK' : 'PK', campo: c, destino: destino.get(c) }))
  for (const [c, t] of destino) if (!pk.includes(c)) filas.push({ tag: 'FK', campo: c, destino: t })
  return filas
}

/** Aristas hijo → padre entre tablas del diagrama. */
function aristasDe(tablas) {
  const dentro = new Set(tablas)
  const aristas = new Map()
  for (const t of tablas) for (const r of relaciones(MODELOS[t])) {
    if (r.type === t || !dentro.has(r.type)) continue
    const opcional = r.relationFromFields.every((c) => !MODELOS[t].fields.find((f) => f.name === c).isRequired)
    const clave = `${t}>${r.type}`
    const previa = aristas.get(clave)
    aristas.set(clave, { hijo: t, padre: r.type, opcional: previa ? previa.opcional && opcional : opcional })
  }
  return [...aristas.values()]
}

/** Filas de cajas: padres arriba, hijos abajo (camino más largo, sin ciclos). */
function acomodar(tablas, aristas) {
  const padres = new Map(tablas.map((t) => [t, []]))
  aristas.forEach((a) => padres.get(a.hijo).push(a.padre))
  const rango = new Map(), visitando = new Set()
  const calc = (n) => {
    if (rango.has(n)) return rango.get(n)
    if (visitando.has(n)) return -1
    visitando.add(n)
    const r = Math.max(-1, ...padres.get(n).map(calc)) + 1
    visitando.delete(n)
    rango.set(n, r)
    return r
  }
  tablas.forEach(calc)
  const capas = []
  tablas.forEach((t) => (capas[rango.get(t)] ||= []).push(t))
  const col = new Map(), filas = []
  for (const capa of capas.filter(Boolean)) {
    const bar = (t) => { const ps = padres.get(t).filter((p) => col.has(p)); return ps.length ? ps.reduce((s, p) => s + col.get(p), 0) / ps.length : 0.5 }
    capa.sort((a, b) => bar(a) - bar(b))
    for (let i = 0; i < capa.length; i += COLS) {
      const fila = capa.slice(i, i + COLS)
      if (fila.length === 1) col.set(fila[0], Math.min(COLS - 1, Math.max(0, Math.round(bar(fila[0]) - 0.0001))))
      else fila.forEach((t, j) => col.set(t, j))
      filas.push(fila)
    }
  }
  return { filas, col }
}

/** Reparte intervalos [a, b] en carriles para que no se encimen. */
function carriles(intervalos) {
  const fin = []
  for (const iv of [...intervalos].sort((x, y) => x.a - y.a)) {
    let k = fin.findIndex((f) => f < iv.a - 1)
    if (k < 0) { k = fin.length; fin.push(0) }
    fin[k] = iv.b
    iv.carril = k
    if (iv.ref) iv.ref.carril = k
  }
  return fin.length
}

function dibujar(tablas, op = {}) {
  W = op.compacto ? 200 : 310; COLS = op.cols || 2; COMPACTO = Boolean(op.compacto)
  const aristas = aristasDe(tablas).filter((a) => !op.aristas || op.aristas.includes(`${a.hijo}>${a.padre}`))
  const { filas, col } = acomodar(tablas, aristas)
  const filaDe = new Map()
  filas.forEach((f, i) => f.forEach((t) => filaDe.set(t, i)))
  const alto = (t) => (COMPACTO ? 34 : CAB + filasDe(t).length * FILA + 8)
  const xNominal = (c) => c * (W + 100) + W / 2 // sólo para ordenar
  const canalNominal = (k) => k * (W + 100) - 50 // canal k: a la izquierda de la columna k

  // 1. Rutas lógicas.
  const puertos = new Map(tablas.map((t) => [t, { arriba: [], abajo: [] }]))
  const segH = [] // por hueco
  const segV = [] // por canal
  const rutas = aristas.map((a) => {
    const fp = filaDe.get(a.padre), fh = filaDe.get(a.hijo)
    const r = { ...a }
    // Lado de salida del padre y de llegada del hijo.
    if (fp < fh) { r.ladoP = 'abajo'; r.ladoH = 'arriba'; r.huecoP = fp + 1; r.huecoH = fh }
    else if (fp > fh) { r.ladoP = 'arriba'; r.ladoH = 'abajo'; r.huecoP = fp; r.huecoH = fh + 1 }
    else { r.ladoP = 'abajo'; r.ladoH = 'abajo'; r.huecoP = fp + 1; r.huecoH = fp + 1 }
    const xp = xNominal(col.get(a.padre)), xh = xNominal(col.get(a.hijo))
    puertos.get(a.padre)[r.ladoP].push({ r, extremo: 'P', hacia: xh })
    puertos.get(a.hijo)[r.ladoH].push({ r, extremo: 'H', hacia: xp })
    if (r.huecoP === r.huecoH) {
      r.h1 = { hueco: r.huecoP, a: Math.min(xp, xh), b: Math.max(xp, xh) }
      ;(segH[r.huecoP] ||= []).push(r.h1)
    } else {
      let mejor = 0
      for (let k = 0; k <= COLS; k++) if (Math.abs(canalNominal(k) - xp) + Math.abs(canalNominal(k) - xh) < Math.abs(canalNominal(mejor) - xp) + Math.abs(canalNominal(mejor) - xh)) mejor = k
      r.canal = mejor
      const xc = canalNominal(mejor)
      r.h1 = { hueco: r.huecoP, a: Math.min(xp, xc), b: Math.max(xp, xc) }
      r.h2 = { hueco: r.huecoH, a: Math.min(xh, xc), b: Math.max(xh, xc) }
      r.v = { a: Math.min(r.huecoP, r.huecoH), b: Math.max(r.huecoP, r.huecoH) }
      ;(segH[r.huecoP] ||= []).push(r.h1)
      ;(segH[r.huecoH] ||= []).push(r.h2)
      ;(segV[mejor] ||= []).push(r.v)
    }
    return r
  })

  // 2. Canales (sólo dependen de las filas) y posiciones horizontales.
  const anchoCanal = Array.from({ length: COLS + 1 }, (_, k) => {
    const n = segV[k] ? carriles(segV[k]) : 0
    return n ? Math.max(CANAL_MIN, 16 + n * CARRIL) : (k === 0 || k === COLS ? 18 : CANAL_MIN)
  })
  const xCol = [], xCanal = []
  let x = 0
  for (let k = 0; k <= COLS; k++) {
    xCanal[k] = x + anchoCanal[k] / 2
    x += anchoCanal[k]
    if (k < COLS) { xCol[k] = x; x += W }
  }
  const ancho = x
  const xCanalCarril = (r) => xCanal[r.canal] + (r.v.carril - (Math.max(...segV[r.canal].map((s) => s.carril))) / 2) * CARRIL

  // Puertos repartidos en el borde, ordenados hacia donde van.
  const xPuerto = new Map()
  for (const [t, lados] of puertos) for (const lado of ['arriba', 'abajo']) {
    const ps = lados[lado].sort((p, q) => p.hacia - q.hacia)
    const x0 = xCol[col.get(t)]
    // Los puertos de arriba se corren 12 px para no coincidir con los de abajo de la caja de encima.
    ps.forEach((p, i) => xPuerto.set(`${p.extremo}:${p.r.hijo}>${p.r.padre}`, x0 + (W * (i + 1)) / (ps.length + 1) + (lado === 'arriba' ? 12 : 0)))
  }

  // Un puerto de arriba que cae a menos de 10 px de uno de abajo se recorre.
  const deAbajo = [...xPuerto].filter(([k]) => k.startsWith('P:')).map(([, v]) => v)
  for (const [t, lados] of puertos) for (const p of lados.arriba) {
    const k = `${p.extremo}:${p.r.hijo}>${p.r.padre}`
    let v = xPuerto.get(k)
    while (deAbajo.some((u) => Math.abs(u - v) < 10)) v += 10
    xPuerto.set(k, Math.min(v, xCol[col.get(t)] + W - 8))
  }

  // 3. Carriles de los huecos con las posiciones reales.
  for (const r of rutas) {
    const xp = xPuerto.get(`P:${r.hijo}>${r.padre}`), xh = xPuerto.get(`H:${r.hijo}>${r.padre}`)
    if (r.v) {
      const xc = xCanalCarril(r)
      Object.assign(r.h1, { a: Math.min(xp, xc), b: Math.max(xp, xc) })
      Object.assign(r.h2, { a: Math.min(xh, xc), b: Math.max(xh, xc) })
    } else Object.assign(r.h1, { a: Math.min(xp, xh), b: Math.max(xp, xh) })
  }
  const nHuecos = filas.length + 1
  const usados = Array.from({ length: nHuecos }, (_, g) => (segH[g] ? carriles(segH[g].map((sg) => ({ ...sg, a: sg.a - 6, b: sg.b + 6, ref: sg }))) : 0))
  // carriles() trabaja sobre copias con margen; pasa el carril a los originales.
  // Los carriles empiezan debajo de las marcas del padre (≈26 px) y dejan sitio a la pata de gallo.
  const altoHueco = usados.map((n, g) => (n ? 30 + (n - 1) * CARRIL + 28 : (g === 0 || g === filas.length ? 18 : HUECO_MIN)))
  const yFila = [], yHueco = []
  let y = 0
  filas.forEach((f, i) => {
    yHueco[i] = y; y += altoHueco[i]
    yFila[i] = y; y += Math.max(...f.map(alto))
  })
  yHueco[filas.length] = y; y += altoHueco[filas.length]
  const altoTotal = y
  const caja = (t) => ({ x: xCol[col.get(t)], y: yFila[filaDe.get(t)], w: W, h: alto(t) })
  const yLinea = (seg) => yHueco[seg.hueco] + 30 + seg.carril * CARRIL

  // 3. SVG.
  const out = []
  const marcas = []
  for (const r of rutas) {
    const cp = caja(r.padre), ch = caja(r.hijo)
    const xp = xPuerto.get(`P:${r.hijo}>${r.padre}`), xh = xPuerto.get(`H:${r.hijo}>${r.padre}`)
    const yp = r.ladoP === 'abajo' ? cp.y + cp.h : cp.y
    const yh = r.ladoH === 'abajo' ? ch.y + ch.h : ch.y
    const y1 = yLinea(r.h1)
    const pts = [[xp, yp], [xp, y1]]
    if (r.v) {
      const xc = xCanalCarril(r), y2 = yLinea(r.h2)
      pts.push([xc, y1], [xc, y2], [xh, y2])
    } else pts.push([xh, y1])
    pts.push([xh, yh])
    out.push(`<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${LINEA}" stroke-width="1.4" stroke-linejoin="round"/>`)
    // Pata de gallo (muchos) en el hijo; | o o| (uno) en el padre.
    const sh = r.ladoH === 'abajo' ? 1 : -1
    for (const dx of [-8, 0, 8]) marcas.push(`<line x1="${xh}" y1="${yh + sh * 14}" x2="${xh + dx}" y2="${yh}" stroke="${LINEA}" stroke-width="1.4"/>`)
    const sp = r.ladoP === 'abajo' ? 1 : -1
    const barra = (d) => marcas.push(`<line x1="${xp - 7}" y1="${yp + sp * d}" x2="${xp + 7}" y2="${yp + sp * d}" stroke="${LINEA}" stroke-width="1.4"/>`)
    barra(7)
    if (r.opcional) marcas.push(`<circle cx="${xp}" cy="${yp + sp * 17}" r="5" fill="white" stroke="${LINEA}" stroke-width="1.4"/>`)
    else barra(12)
  }
  for (const t of tablas) {
    const { x: bx, y: by, w, h } = caja(t)
    out.push(`<rect x="${bx}" y="${by}" width="${w}" height="${h}" rx="6" fill="white" stroke="${BORDE}" stroke-width="1.2"/>`)
    if (COMPACTO) {
      out.push(`<rect x="${bx}" y="${by}" width="${w}" height="${h}" rx="6" fill="${FONDO}" stroke="${BORDE}" stroke-width="1.2"/>`)
      out.push(`<text x="${bx + w / 2}" y="${by + 22}" text-anchor="middle" font-size="15" font-weight="700" fill="${AZUL}">${t}</text>`)
      continue
    }
    out.push(`<path d="M${bx} ${by + CAB} V${by + 6} a6 6 0 0 1 6 -6 H${bx + w - 6} a6 6 0 0 1 6 6 V${by + CAB} Z" fill="${FONDO}" stroke="${BORDE}" stroke-width="1.2"/>`)
    out.push(`<text x="${bx + w / 2}" y="${by + 20}" text-anchor="middle" font-size="15" font-weight="700" fill="${AZUL}">${t}</text>`)
    filasDe(t).forEach((f, i) => {
      const fy = by + CAB + 18 + i * FILA
      out.push(`<text x="${bx + 10}" y="${fy}" font-size="10.5" font-weight="700" fill="${f.tag === 'FK' ? '#8A5A00' : '#2E6B3A'}">${f.tag}</text>`)
      out.push(`<text x="${bx + 52}" y="${fy}" font-size="13.5" fill="#1C2430">${f.campo}${f.destino ? `<tspan fill="#6B7684" font-size="12.5"> → ${f.destino}</tspan>` : ''}</text>`)
    })
  }
  return { ancho, alto: altoTotal, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${altoTotal}" viewBox="0 0 ${ancho} ${altoTotal}" font-family="Arial, Helvetica, sans-serif"><rect width="100%" height="100%" fill="white"/>${out.join('')}${marcas.join('')}</svg>` }
}

const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

;(async () => {
  fs.mkdirSync(SALIDA, { recursive: true })
  const navegador = await chromium.launch({ channel: 'chrome' })
  const pagina = await navegador.newPage({ deviceScaleFactor: 2 })
  const dibujos = [{ archivo: 'general', ...dibujar(GENERAL, { compacto: true, cols: 3, aristas: GENERAL_ARISTAS }) }, ...AREAS.map((a) => ({ archivo: slug(a.nombre), ...dibujar(a.tablas) }))]
  for (const d of dibujos) {
    await pagina.setViewportSize({ width: Math.ceil(d.ancho), height: Math.ceil(d.alto) })
    await pagina.setContent(`<html><body style="margin:0">${d.svg}</body></html>`)
    await (await pagina.$('svg')).screenshot({ path: path.join(SALIDA, `${d.archivo}.png`) })
    console.log(d.archivo, Math.round(d.ancho), Math.round(d.alto))
  }
  await navegador.close()
})()
