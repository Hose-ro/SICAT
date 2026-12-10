// Genera docs/requerimientos/Especificacion-de-requerimientos-SICAT.docx desde contenido.js.
// Antes: generar-diagramas.js. Uso (desde la raíz):
//   NODE_PATH=frontend/node_modules node docs/requerimientos/generar-requerimientos.js
const fs = require('fs')
const path = require('path')
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Header, Footer, AlignmentType, HeadingLevel,
  LevelFormat, PageNumber, Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType,
  TableOfContents, TabStopType,
} = require('docx')
const { RF, RNF, RN, CU } = require('./contenido')

const RAIZ = path.resolve(__dirname, '../..')
const LOGO = path.join(RAIZ, 'frontend/src/logoTec')
const DIAGRAMAS = path.join(__dirname, 'diagramas')
const SALIDA = path.join(__dirname, 'Especificacion-de-requerimientos-SICAT.docx')
const AZUL = '1F3F7A', GRIS = '5A6573', FUENTE = 'Arial', MONO = 'Consolas', ANCHO = 9360

// ---------- piezas ----------
function runs(texto, base = {}) {
  return texto.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((t) => {
    if (t.startsWith('**')) return new TextRun({ ...base, text: t.slice(2, -2), bold: true })
    if (t.startsWith('`')) return new TextRun({ ...base, text: t.slice(1, -1), font: MONO, size: base.size || 21, color: '1C2430' })
    return new TextRun({ ...base, text: t })
  })
}
const h1 = (t, salto = true) => new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: salto, children: [new TextRun(t)] })
const h2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] })
const p = (t, o = {}) => new Paragraph({ spacing: { after: 120 }, ...o, children: runs(t) })
const vinetas = (items, size) => items.map((t, i) => new Paragraph({ numbering: { reference: 'vinetas', level: 0 }, spacing: { after: i === items.length - 1 ? 160 : 40 }, children: runs(t, size ? { size } : {}) }))
const borde = { style: BorderStyle.SINGLE, size: 4, color: 'C9D6EA' }
const bordes = { top: borde, bottom: borde, left: borde, right: borde }
function nota(texto) {
  return [new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [ANCHO],
    rows: [new TableRow({ children: [new TableCell({
      width: { size: ANCHO, type: WidthType.DXA }, borders: bordes, shading: { fill: 'EEF3FA', type: ShadingType.CLEAR, color: 'auto' },
      margins: { top: 100, bottom: 100, left: 160, right: 160 },
      children: [new Paragraph({ children: [new TextRun({ text: 'Nota: ', bold: true, color: AZUL }), ...runs(texto)] })],
    })] })],
  }), new Paragraph({ spacing: { after: 80 }, children: [] })]
}
function tabla(encabezados, filas, anchos, size = 19) {
  const celda = (t, cab, w) => new TableCell({
    width: { size: w, type: WidthType.DXA }, borders: bordes,
    shading: cab ? { fill: 'DCE6F4', type: ShadingType.CLEAR, color: 'auto' } : undefined,
    margins: { top: 50, bottom: 50, left: 90, right: 90 },
    children: [new Paragraph({ children: runs(t, cab ? { bold: true, size } : { size }) })],
  })
  return [new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: anchos,
    rows: [
      new TableRow({ tableHeader: true, children: encabezados.map((t, i) => celda(t, true, anchos[i])) }),
      ...filas.map((f) => new TableRow({ cantSplit: true, children: f.map((t, i) => celda(t, false, anchos[i])) })),
    ],
  }), new Paragraph({ spacing: { after: 120 }, children: [] })]
}
const img = (f, w, h) => new ImageRun({ type: 'png', data: fs.readFileSync(path.join(LOGO, f)), transformation: { width: w, height: h }, altText: { title: f, description: f, name: f } })
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
let figuras = 0
function figura(archivo, pie) {
  const datos = fs.readFileSync(path.join(DIAGRAMAS, `${archivo}.png`))
  const ancho = datos.readUInt32BE(16) / 2, alto = datos.readUInt32BE(20) / 2
  const k = Math.min(600 / ancho, 780 / alto, 1)
  figuras += 1
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 }, children: [new ImageRun({ type: 'png', data: datos, transformation: { width: Math.round(ancho * k), height: Math.round(alto * k) }, altText: { title: pie, description: pie, name: archivo } })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text: `Figura ${figuras}. ${pie}`, italics: true, size: 18, color: GRIS })] }),
  ]
}

// ---------- portada ----------
const centro = (text, o = {}, after = 120) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after }, children: [new TextRun({ text, ...o })] })
const portada = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 400, after: 600 }, children: [img('itsco-logo.png', 110, 110), new TextRun('          '), img('sev-logo.png', 200, 95)] }),
  centro('INSTITUTO TECNOLÓGICO SUPERIOR DE COSAMALOAPAN', { bold: true, size: 26 }),
  centro('Ingeniería en Sistemas Computacionales', { size: 22, color: GRIS }, 1400),
  centro('ESPECIFICACIÓN DE REQUERIMIENTOS', { bold: true, size: 46, color: AZUL }, 200),
  centro('SICAT', { bold: true, size: 36 }),
  centro('Sistema de Control de Asistencias y Tareas', { size: 28 }, 1800),
  centro('Requerimientos funcionales y no funcionales, reglas de negocio y casos de uso', { size: 22, color: GRIS }, 80),
  centro('Versión 1.0 · Diciembre de 2026 · Corresponde a SICAT v1.1', { size: 22, color: GRIS }, 80),
]

// ---------- utilidades ----------
const PERFIL = { AL: 'Alumno', DO: 'Docente', JC: 'Jefe de carrera', AD: 'Administración', TO: 'Todos' }
const perfiles = (s) => s.split(',').map((x) => PERFIL[x.trim()]).join(', ')
const idRF = (a, i) => `RF-${a.clave}-${String(i + 1).padStart(2, '0')}`
const idRNF = (a, i) => `RNF-${a.clave}-${String(i + 1).padStart(2, '0')}`
const nRF = RF.reduce((s, a) => s + a.req.length, 0)
const nRNF = RNF.reduce((s, a) => s + a.req.length, 0)
const conteo = (prio) => RF.reduce((s, a) => s + a.req.filter((r) => r[2] === prio).length, 0)

function casoDeUso(cu) {
  const celda = (hijos, w, cab, columnSpan = 1) => new TableCell({
    width: { size: w, type: WidthType.DXA }, borders: bordes, columnSpan,
    shading: cab ? { fill: 'DCE6F4', type: ShadingType.CLEAR, color: 'auto' } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: hijos,
  })
  const par = (t, o = {}) => new Paragraph({ spacing: { after: 40 }, children: runs(t, { size: 19, ...o }) })
  const fila = (k, hijos) => new TableRow({ cantSplit: true, children: [celda([par(k, { bold: true })], 2200, true), celda(hijos, 7160)] })
  return [new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [2200, 7160],
    rows: [
      new TableRow({ tableHeader: true, children: [celda([par(`${cu.id}. ${cu.nombre}`, { bold: true, color: AZUL })], ANCHO, true, 2)] }),
      fila('Actor', [par(cu.actor)]),
      fila('Requisitos', [par(cu.rf)]),
      fila('Precondición', [par(cu.pre)]),
      fila('Flujo principal', cu.flujo.map((t, i) => par(`${i + 1}. ${t}`))),
      fila('Flujos alternos', cu.alt.map((t) => par(t))),
      fila('Postcondición', [par(cu.post)]),
    ],
  }), new Paragraph({ spacing: { after: 200 }, children: [] })]
}

// ---------- contenido ----------
const C = []
const add = (...xs) => xs.flat().forEach((x) => C.push(x))

add(new Paragraph({ spacing: { before: 120, after: 240 }, children: [new TextRun({ text: 'Contenido', bold: true, size: 34, color: AZUL })] }),
  new TableOfContents('Contenido', { hyperlink: true, headingStyleRange: '1-2' }))

add(h1('1. Introducción'),
  h2('1.1 Propósito'),
  p('Este documento especifica qué debe hacer SICAT (Sistema de Control de Asistencias y Tareas) y con qué cualidades: sus requerimientos funcionales y no funcionales, las reglas de negocio que aplica y los casos de uso principales de cada perfil. Sirve como acuerdo entre quienes usan el sistema y quienes lo desarrollan, como base para las pruebas de aceptación y como referencia para cambios futuros.'),
  p('Su estructura sigue la recomendación de la norma ISO/IEC/IEEE 29148 (antes IEEE 830) para especificaciones de requerimientos de software, adaptada al tamaño del proyecto.'),
  h2('1.2 Alcance del sistema'),
  p('SICAT es una aplicación web para el Instituto Tecnológico Superior de Cosamaloapan que reúne en un solo lugar la asistencia, las tareas y las calificaciones de cada materia, y permite a la jefatura de carrera y a la administración escolar dar seguimiento al semestre. Lo que registra el docente aparece al momento en el panel del alumno y en la supervisión de la jefatura.'),
  p('**Dentro del alcance:** cuentas y acceso, catálogos escolares, grupos, horarios y calendario, pase de lista, justificantes, tareas y entregas, criterios y calificaciones por unidad, cierre de curso y de periodo, historial académico, supervisión de la jefatura, reuniones de academia con acta, tutorías, evaluación docente anónima, notificaciones y reportes institucionales.'),
  p('**Fuera del alcance:** pagos y trámites administrativos, inscripción oficial ante el TecNM, emisión de certificados y títulos, videoconferencia (las reuniones en línea sólo guardan el enlace) y aplicaciones nativas en tiendas (SICAT se instala como aplicación web).'),
  h2('1.3 Definiciones y abreviaturas'),
  ...tabla(['Término', 'Significado'], [
    ['RF / RNF / RN / CU', 'Requerimiento funcional / no funcional / regla de negocio / caso de uso.'],
    ['Periodo', 'Semestre escolar: enero–junio o agosto–diciembre.'],
    ['Modalidad', '**Escolarizado** (lunes a viernes) o **Mixto** (sólo sábados).'],
    ['Unidad', 'Parte del programa de una materia que se califica por separado.'],
    ['Primera / segunda oportunidad', 'Calificación ordinaria de una unidad y su recuperación.'],
    ['Padrón', 'Lista de alumnos inscritos en una materia y grupo.'],
    ['Retícula', 'Plan de estudios de una carrera, con sus materias por semestre.'],
    ['Academia', 'Grupo de docentes de una carrera que se reúne para revisar el avance de las materias.'],
    ['TOTP', 'Código temporal de 6 dígitos que genera una app de autenticación (verificación en dos pasos).'],
    ['PWA', 'Aplicación web que se instala en el celular o la computadora sin tienda de aplicaciones.'],
    ['API', 'Interfaz del servidor que usa la aplicación web para leer y guardar datos.'],
  ], [2800, 6560]),
  h2('1.4 Referencias'),
  ...vinetas([
    'Manual de usuario de SICAT, v1.1, diciembre de 2026.',
    'Manual técnico de SICAT, v1.1, diciembre de 2026.',
    'Diccionario de datos de SICAT, v1.0, diciembre de 2026.',
    'Guía de migración a servidor propio o VPS, v1.1, diciembre de 2026.',
    'ISO/IEC/IEEE 29148:2018, Ingeniería de sistemas y software: procesos del ciclo de vida, ingeniería de requisitos.',
    'Ley General de Protección de Datos Personales en Posesión de Sujetos Obligados (México).',
    'Pautas de Accesibilidad para el Contenido Web (WCAG) 2.1, W3C.',
    'Lineamientos del TecNM para la evaluación y acreditación de asignaturas.',
  ]),
  h2('1.5 Cómo leer los requerimientos'),
  ...tabla(['Elemento', 'Convención'], [
    ['Identificador', '`RF-ÁREA-nn` para funcionales (por ejemplo `RF-ASI-03`), `RNF-CATEGORÍA-nn` para no funcionales, `RN-nn` para reglas de negocio y `CU-nn` para casos de uso.'],
    ['Perfil', 'Quién usa la función: Alumno, Docente, Jefe de carrera, Administración o Todos.'],
    ['Prioridad Alta', 'Indispensable: sin ella el sistema no cumple su objetivo.'],
    ['Prioridad Media', 'Importante para la operación diaria, pero hay una alternativa manual.'],
    ['Prioridad Baja', 'Mejora la experiencia; su ausencia no impide operar.'],
  ], [2400, 6960]),
)

add(h1('2. Descripción general'),
  h2('2.1 Perspectiva del producto'),
  p('SICAT es un sistema nuevo e independiente. Lo usan cuatro perfiles a través del navegador y se apoya en servicios externos para guardar datos, enviar correos y avisos, registrar errores y respaldar la base.'),
  ...figura('contexto', 'Diagrama de contexto de SICAT.'),
  h2('2.2 Funciones del producto'),
  ...tabla(['Área', 'Qué cubre', 'Requisitos'], RF.map((a) => [a.nombre, a.intro, `${a.req.length}`]), [2600, 5560, 1200]),
  p(`En total son **${nRF} requerimientos funcionales**: ${conteo('Alta')} de prioridad alta, ${conteo('Media')} media y ${conteo('Baja')} baja.`),
  h2('2.3 Usuarios'),
  ...tabla(['Perfil', 'Descripción', 'Uso esperado'], [
    ['Alumno', 'Estudiante inscrito en una o más materias. Usa principalmente el celular.', 'Diario: consulta tareas, horario y asistencia; entrega tareas; registra asistencia con código.'],
    ['Docente', 'Imparte materias a uno o más grupos; puede ser tutor de un grupo.', 'Diario: pasa lista en cada clase, deja y califica tareas, captura calificaciones por unidad.'],
    ['Jefe de carrera', 'Responsable académico de una o más carreras.', 'Semanal: revisa pendientes, alumnos en riesgo y registro de docentes; programa reuniones.'],
    ['Administración', 'Personal de servicios escolares que prepara el periodo.', 'Al inicio y fin de periodo, y para dar acceso a usuarios.'],
  ], [1800, 3600, 3960]),
  p('No se requiere conocimiento técnico: basta con saber usar un navegador. Cada perfil tiene diapositivas de bienvenida, guía de primeros pasos y video tutoriales.'),
  h2('2.4 Entorno de operación'),
  ...tabla(['Componente', 'Producción actual'], [
    ['Interfaz web', 'React 19 y Vite 7, publicada en Cloudflare Workers en sicatapp.com.'],
    ['API', 'NestJS 11 sobre Node.js 24, en Render.'],
    ['Base de datos', 'PostgreSQL en Neon, administrada con Prisma 6.'],
    ['Respaldos', 'GitHub Actions cada noche hacia Cloudflare R2.'],
    ['Clientes', 'Navegadores actuales en computadora, tableta o celular; instalable como PWA.'],
  ], [2400, 6960]),
  h2('2.5 Restricciones'),
  ...vinetas([
    'Las reglas de evaluación siguen los lineamientos del TecNM (calificación aprobatoria 70, unidades con primera y segunda oportunidad).',
    'Los reportes oficiales usan el formato institucional del ITSCO (acta F01PSA01.02 con los logos del ITSCO y de la SEV) y el reporte parcial, el formato del SGI.',
    'El tratamiento de datos personales debe cumplir la ley de protección de datos aplicable a sujetos obligados.',
    'Los reportes se exportan en PDF, Excel o Word; no se ofrecen descargas en CSV.',
    'En la interfaz, la modalidad de sábados se llama «Mixto» y el registro de calificaciones de periodos cerrados, «Historial académico».',
  ]),
  h2('2.6 Suposiciones y dependencias'),
  ...vinetas([
    'Docentes y alumnos tienen acceso a internet en el plantel o en su celular; si la conexión falla al pasar lista, el sistema guarda la lista y la envía después (RF-ASI-05).',
    'El hosting (Render, Neon, Cloudflare) mantiene su servicio; el sistema puede moverse a un servidor propio siguiendo la Guía de migración.',
    'El envío de correos requiere un servidor SMTP configurado; sin él, los códigos de activación se entregan en persona o en PDF.',
    'Las notificaciones push requieren que el navegador del usuario las permita.',
  ]),
)

add(h1('3. Requerimientos funcionales'),
  p('Cada tabla lista los requisitos de un área. La columna «Prioridad» sigue la escala de la sección 1.5; la matriz de trazabilidad (capítulo 8) indica en qué módulo está cada uno y qué pruebas lo cubren.'))
RF.forEach((a, k) => add(h2(`3.${k + 1} ${a.nombre}`), p(a.intro),
  ...tabla(['ID', 'Requisito', 'Perfil', 'Prioridad'], a.req.map((r, i) => [`**${idRF(a, i)}**`, r[0], perfiles(r[1]), r[2]]), [1350, 5610, 1400, 1000], 18)))

add(h1('4. Requerimientos no funcionales'),
  p('Describen cualidades que el sistema debe cumplir en todas sus funciones.'))
RNF.forEach((a, k) => add(h2(`4.${k + 1} ${a.nombre}`),
  ...tabla(['ID', 'Requisito'], a.req.map((r, i) => [`**${idRNF(a, i)}**`, r[0]]), [1500, 7860], 18)))

add(h1('5. Reglas de negocio'),
  p('Reglas del dominio escolar que el sistema aplica en el servidor, sin importar desde qué pantalla se use.'),
  ...tabla(['ID', 'Regla', 'Descripción'], RN.map((r, i) => [`**RN-${String(i + 1).padStart(2, '0')}**`, r[0], r[1]]), [1000, 2200, 6160], 18))

add(h1('6. Requisitos de interfaces externas'),
  h2('6.1 Interfaz de usuario'),
  ...vinetas([
    'Menú lateral por perfil con buscador, modo oscuro, perfil, ayuda y cierre de sesión; en el celular, barra inferior con los accesos más usados.',
    'Pantallas adaptables desde 360 px de ancho; tablas que se convierten en tarjetas en pantallas pequeñas.',
    'Mensajes de estado (cargando, vacío, error con «Volver a cargar») en cada vista.',
    'Atajos de teclado al pasar lista (A, R, F, J y flechas).',
  ]),
  h2('6.2 Interfaces de software'),
  ...tabla(['Sistema', 'Uso', 'Protocolo'], [
    ['PostgreSQL 14 o posterior', 'Almacenamiento de datos y archivos.', 'Conexión TCP con TLS, mediante Prisma.'],
    ['Servidor de correo', 'Códigos de activación, verificación y recuperación.', 'SMTP (nodemailer).'],
    ['Servicio push del navegador', 'Avisos de clase y tareas.', 'Web Push con claves VAPID.'],
    ['Sentry', 'Registro de errores del backend y del frontend.', 'HTTPS.'],
    ['Apps de calendario', 'Horario y fechas límite del usuario.', 'Suscripción iCalendar (.ics) por HTTPS.'],
    ['WhatsApp', 'Compartir tareas y avisos al grupo.', 'Enlace de compartir del sistema operativo o de WhatsApp.'],
    ['Cloudflare R2', 'Copia de los respaldos nocturnos.', 'API compatible con S3.'],
  ], [2400, 3600, 3360]),
  h2('6.3 Interfaces de comunicación'),
  p('La interfaz web y la API se comunican por HTTPS con mensajes JSON. La sesión viaja en una cookie segura `httpOnly`. La API publica `GET /api/salud` para el monitoreo del hosting.'),
  h2('6.4 Interfaces de hardware'),
  p('No requiere hardware especial. El pase con código usa el celular del alumno; no se usan lectores, cámaras ni dispositivos biométricos.'),
)

add(h1('7. Casos de uso'),
  h2('7.1 Diagramas por perfil'),
  p('Los diagramas muestran lo que hace cada perfil en SICAT. Las funciones comunes (notificaciones, perfil, ayuda) se omiten salvo en el del alumno.'),
  ...figura('cu-alumno', 'Casos de uso del alumno.'),
  ...figura('cu-docente', 'Casos de uso del docente.'),
  ...figura('cu-jefe', 'Casos de uso del jefe de carrera.'),
  ...figura('cu-admin', 'Casos de uso de administración.'),
  h2('7.2 Casos de uso detallados'),
  p('Se detallan los casos más usados o con más reglas. Los números de los flujos alternos indican el paso del flujo principal donde ocurren.'),
  ...CU.flatMap(casoDeUso),
)

add(h1('8. Matriz de trazabilidad'),
  p('Relaciona cada requisito con el módulo del backend (`backend/src/<módulo>`) que lo implementa y con las pruebas automatizadas que lo verifican. Las pruebas sin marca son unitarias (Jest en el backend, Vitest en el frontend); **(e2e)** indica Playwright con API simulada y **(real)**, Playwright contra la base local. «frontend» indica que la función vive en la interfaz web.'),
  h2('8.1 Requerimientos funcionales'),
  ...tabla(['ID', 'Módulo', 'Pruebas'], RF.flatMap((a) => a.req.map((r, i) => [`**${idRF(a, i)}**`, r[3], r[4]])), [1350, 2600, 5410], 17),
  h2('8.2 Requerimientos no funcionales'),
  ...tabla(['ID', 'Pruebas o verificación'], RNF.flatMap((a) => a.req.map((r, i) => [`**${idRNF(a, i)}**`, r[1] === '—' ? 'Revisión de configuración y despliegue.' : r[1]])), [1500, 7860], 17),
  h2('8.3 Estado de cumplimiento'),
  p(`Los ${nRF} requerimientos funcionales y ${nRNF} no funcionales de este documento están implementados en SICAT v1.1 (diciembre de 2026). Las pruebas se ejecutan con \`npm test\` en \`backend\` y en \`frontend\`, y con \`npx playwright test\` en \`frontend\`; el Manual técnico explica cómo prepararlas.`),
  ...nota('los requisitos que se verifican por revisión (respaldo nocturno, índices, división por rutas, portabilidad) se comprueban en la configuración del repositorio y del hosting, y el tiempo de carga, con las herramientas del navegador.'),
)

add(h1('Anexo A. Historial de versiones'),
  ...tabla(['Versión', 'Fecha', 'Cambios'], [
    ['1.0', 'Diciembre de 2026', 'Primera versión: describe SICAT v1.1, incluida la verificación en dos pasos, la evaluación docente, las tutorías y el historial de cambios.'],
  ], [1200, 2200, 5960]),
)

// ---------- documento ----------
const encabezado = new Header({ children: [new Paragraph({
  tabStops: [{ type: TabStopType.RIGHT, position: ANCHO }],
  border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: AZUL, space: 4 } },
  children: [img('itsco-logo.png', 30, 30), new TextRun(' '), img('sev-logo.png', 62, 29), new TextRun({ text: '\tSICAT · Especificación de requerimientos', size: 18, color: GRIS })],
})] })
const gris = (o) => new TextRun({ size: 18, color: GRIS, ...o })
const pie = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
  gris({ text: 'Página ' }), gris({ children: [PageNumber.CURRENT] }), gris({ text: ' de ' }), gris({ children: [PageNumber.TOTAL_PAGES] }),
] })] })
const vacio = () => new Header({ children: [new Paragraph({ children: [] })] })
const pagina = { size: { width: 12240, height: 15840 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } }

const doc = new Document({
  creator: 'SICAT', title: 'Especificación de requerimientos de SICAT', description: 'Requerimientos funcionales y no funcionales, reglas de negocio y casos de uso de SICAT',
  features: { updateFields: !process.env.SIN_ACTUALIZAR },
  styles: {
    default: { document: { run: { font: FUENTE, size: 22 } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FUENTE, size: 34, bold: true, color: AZUL }, paragraph: { spacing: { before: 120, after: 240 }, keepNext: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FUENTE, size: 27, bold: true, color: AZUL }, paragraph: { spacing: { before: 300, after: 120 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  numbering: { config: [
    { reference: 'vinetas', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] },
  ] },
  sections: [
    { properties: { page: pagina }, headers: { default: vacio() }, children: portada },
    { properties: { page: { ...pagina, pageNumbers: { start: 1 } } }, headers: { default: encabezado }, footers: { default: pie }, children: C },
  ],
})

Packer.toBuffer(doc).then((b) => { fs.writeFileSync(SALIDA, b); console.log('ok', SALIDA, `${nRF} RF, ${nRNF} RNF`) })
