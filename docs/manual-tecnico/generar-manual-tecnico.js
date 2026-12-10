// Genera docs/manual-tecnico/Manual-tecnico-SICAT.docx
// Uso: NODE_PATH=frontend/node_modules node docs/manual-tecnico/generar-manual-tecnico.js
const fs = require('fs')
const path = require('path')
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Header, Footer, AlignmentType, HeadingLevel,
  LevelFormat, PageNumber, Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType,
  TableOfContents, TabStopType,
} = require('docx')

const RAIZ = path.resolve(__dirname, '../..')
const LOGO = path.join(RAIZ, 'frontend/src/logoTec')
const SALIDA = path.join(__dirname, 'Manual-tecnico-SICAT.docx')

const AZUL = '1F3F7A'
const GRIS = '5A6573'
const FUENTE = 'Arial'
const MONO = 'Consolas'
const ANCHO = 9360

// ---------- piezas ----------
let lista = 0

/** Texto con **negritas** y `código`. */
function runs(texto, base = {}) {
  return texto.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((t) => {
    if (t.startsWith('**')) return new TextRun({ ...base, text: t.slice(2, -2), bold: true })
    if (t.startsWith('`')) return new TextRun({ ...base, text: t.slice(1, -1), font: MONO, size: (base.size || 22) - 2, color: '1C2430' })
    return new TextRun({ ...base, text: t })
  })
}
const h1 = (t, salto = true) => new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: salto, children: [new TextRun(t)] })
const h2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] })
const h3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] })
const p = (t) => new Paragraph({ spacing: { after: 120 }, children: runs(t) })
const vinetas = (items) => items.map((t, i) => new Paragraph({ numbering: { reference: 'vinetas', level: 0 }, spacing: { after: i === items.length - 1 ? 160 : 60 }, children: runs(t) }))
function pasos(items) {
  lista += 1
  return items.map((t, i) => new Paragraph({ numbering: { reference: 'pasos', level: 0, instance: lista }, spacing: { after: i === items.length - 1 ? 160 : 60 }, children: runs(t) }))
}
const borde = { style: BorderStyle.SINGLE, size: 4, color: 'C9D6EA' }
const bordes = { top: borde, bottom: borde, left: borde, right: borde }
function caja(children, fill) {
  return [new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [ANCHO],
    rows: [new TableRow({ children: [new TableCell({
      width: { size: ANCHO, type: WidthType.DXA }, borders: bordes,
      shading: { fill, type: ShadingType.CLEAR, color: 'auto' },
      margins: { top: 100, bottom: 100, left: 160, right: 160 }, children,
    })] })],
  }), new Paragraph({ spacing: { after: 80 }, children: [] })]
}
const nota = (texto, titulo = 'Nota') => caja([new Paragraph({ children: [new TextRun({ text: `${titulo}: `, bold: true, color: AZUL }), ...runs(texto)] })], 'EEF3FA')
const codigo = (texto) => caja(texto.replace(/^\n|\n\s*$/g, '').split('\n').map((l) =>
  new Paragraph({ spacing: { after: 0 }, children: [new TextRun({ text: l || ' ', font: MONO, size: 17 })] })), 'F3F5F8')
function tabla(encabezados, filas, anchos) {
  const celda = (t, cab, w) => new TableCell({
    width: { size: w, type: WidthType.DXA }, borders: bordes,
    shading: cab ? { fill: 'DCE6F4', type: ShadingType.CLEAR, color: 'auto' } : undefined,
    margins: { top: 60, bottom: 60, left: 110, right: 110 },
    children: [new Paragraph({ children: runs(t, cab ? { bold: true, size: 19 } : { size: 19 }) })],
  })
  return [new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: anchos,
    rows: [
      new TableRow({ tableHeader: true, children: encabezados.map((t, i) => celda(t, true, anchos[i])) }),
      ...filas.map((f) => new TableRow({ cantSplit: true, children: f.map((t, i) => celda(t, false, anchos[i])) })),
    ],
  }), new Paragraph({ spacing: { after: 120 }, children: [] })]
}

// ---------- portada ----------
const img = (f, w, h) => new ImageRun({ type: 'png', data: fs.readFileSync(path.join(LOGO, f)), transformation: { width: w, height: h }, altText: { title: f, description: f, name: f } })
const centro = (text, o = {}, after = 120) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after }, children: [new TextRun({ text, ...o })] })
const portada = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 400, after: 600 }, children: [img('itsco-logo.png', 110, 110), new TextRun('          '), img('sev-logo.png', 200, 95)] }),
  centro('INSTITUTO TECNOLÓGICO SUPERIOR DE COSAMALOAPAN', { bold: true, size: 26 }),
  centro('Ingeniería en Sistemas Computacionales', { size: 22, color: GRIS }, 1400),
  centro('MANUAL TÉCNICO', { bold: true, size: 52, color: AZUL }, 200),
  centro('SICAT', { bold: true, size: 36 }),
  centro('Sistema de Control de Asistencias y Tareas', { size: 28 }, 1800),
  centro('Arquitectura, modelo de datos, seguridad, desarrollo y mantenimiento', { size: 22, color: GRIS }, 80),
  centro('Versión 1.1 · Diciembre de 2026', { size: 22, color: GRIS }, 80),
]

// ---------- contenido ----------
const C = []
const add = (...xs) => xs.flat().forEach((x) => C.push(x))

add(new Paragraph({ spacing: { before: 120, after: 240 }, children: [new TextRun({ text: 'Contenido', bold: true, size: 34, color: AZUL })] }), new TableOfContents('Contenido', { hyperlink: true, headingStyleRange: '1-2' }))

// 1
add(h1('1. Introducción'),
  h2('1.1 Propósito'),
  p('Este manual describe cómo está construido SICAT (Sistema de Control de Asistencias y Tareas): su arquitectura, las tecnologías que usa, la organización del código, el modelo de datos, los mecanismos de seguridad y las reglas de negocio que implementa. También explica cómo preparar un entorno de desarrollo, ejecutar las pruebas, desplegar y mantener el sistema.'),
  h2('1.2 A quién va dirigido'),
  p('Al personal técnico que dará soporte o seguirá desarrollando SICAT: desarrolladores, administradores de servidores y evaluadores técnicos. Se asume conocimiento de JavaScript/TypeScript, aplicaciones web y bases de datos relacionales. Para el uso diario del sistema consulta el **Manual de usuario**; para mover el sistema a otro servidor, la **Guía de migración a servidor propio o VPS**.'),
  h2('1.3 Convenciones'),
  ...vinetas([
    'Los nombres de archivos, carpetas, comandos, tablas y variables aparecen en `letra monoespaciada`.',
    'Las rutas de la API se escriben sin el prefijo `/api`, salvo que se indique; por ejemplo `POST /auth/login` es `https://api.sicatapp.com/api/auth/login`.',
    'Los nombres de modelos de datos son los del esquema de Prisma (por ejemplo `Usuario`, `ClaseSesion`), que coinciden con los nombres de las tablas en PostgreSQL.',
  ]),
)

// 2
add(h1('2. Descripción general'),
  p('SICAT es una aplicación web, instalable como aplicación en el celular (PWA), que concentra la asistencia, las tareas y las calificaciones de cada materia del Instituto Tecnológico Superior de Cosamaloapan, y da a la jefatura de carrera y a la administración escolar el seguimiento del semestre con esos mismos datos.'),
  h2('2.1 Perfiles'),
  ...tabla(['Rol (`Rol`)', 'Responsabilidad en el sistema'], [
    ['`ALUMNO`', 'Consulta su horario y materias, registra asistencia con código, entrega tareas, consulta calificaciones e historial académico, envía justificantes y responde la evaluación docente anónima.'],
    ['`DOCENTE`', 'Prepara sus grupos y padrones, pasa lista, publica y califica tareas, captura calificaciones por unidad, registra la bitácora de temas, cierra el curso y, si es tutor, lleva la tutoría de su grupo.'],
    ['`JEFE_CARRERA`', 'Supervisa su carrera: clases del día, alumnos en riesgo, pendientes de docentes, reuniones de academia con acta, informes, reporte parcial, tutores de grupo y evaluación docente.'],
    ['`ADMIN`', 'Administra usuarios, carreras, grupos, aulas, horarios, calendario escolar, retícula y el cierre de periodo; restablece la verificación en dos pasos de quien la pierda.'],
  ], [2000, 7360]),
  h2('2.2 Módulos funcionales'),
  ...tabla(['Módulo', 'Qué resuelve'], [
    ['Acceso y cuentas', 'Inicio de sesión por número de control, usuario o correo; activación de alumnos con código; aviso de privacidad; foto de perfil; verificación en dos pasos obligatoria para Admin y jefatura.'],
    ['Estructura académica', 'Carreras, retícula, materias, unidades y temario, grupos (Escolarizado o Mixto), aulas, horarios e importación de horarios.'],
    ['Periodos y calendario', 'Periodo escolar (enero–junio, agosto–diciembre), días inhábiles, suspensiones de clase e institucionales y cierre de periodo.'],
    ['Asistencia', 'Sesiones de clase, pase de lista manual y con código de 4 dígitos, cola sin conexión, participación, justificantes y reportes.'],
    ['Tareas', 'Tareas individuales o en equipo, rúbricas, archivos adjuntos, entregas, revisión, copia entre grupos y envío al grupo de WhatsApp.'],
    ['Calificaciones', 'Criterios de evaluación por grupo y unidad, captura por unidad, segunda oportunidad, puntos extra, cierre de curso, historial académico e historial de cambios (quién cambió qué y cuándo).'],
    ['Evaluación docente', 'Encuesta anónima de fin de semestre que la jefatura activa por carrera con fechas y preguntas propias; resultados agregados y en PDF.'],
    ['Tutorías', 'Un tutor por grupo, bitácora de sesiones de tutoría y lista de alumnos en riesgo del grupo.'],
    ['Seguimiento', 'Panel de riesgo, desempeño, pendientes y observaciones de jefatura, gráficas y reporte parcial del semestre.'],
    ['Reuniones de academia', 'Convocatoria, puntos, acuerdos, asistencia, acta institucional (vista, PDF y Word), acta firmada y clases justificadas.'],
    ['Comunicación', 'Notificaciones internas, avisos push (Web Push), avisos del docente y recordatorios automáticos.'],
    ['Ayuda', 'Recorridos de primer ingreso y video tutoriales por rol (`public/tutoriales/<rol>`).'],
  ], [2400, 6960]),
)

// 3
add(h1('3. Arquitectura'),
  h2('3.1 Vista general'),
  p('SICAT sigue una arquitectura cliente-servidor de tres capas. El **frontend** es una aplicación de una sola página (SPA) en React que se descarga como archivos estáticos; el **backend** es una API REST en NestJS; la **base de datos** es PostgreSQL, a la que el backend accede mediante el ORM Prisma.'),
  ...codigo(`
Navegador / PWA  (React 19 + Vite)
sicatapp.com · Cloudflare Workers, archivos estáticos
      │  HTTPS + JSON, cookie de sesión httpOnly
      ▼
API REST NestJS  (api.sicatapp.com/api · Render)
guardas de sesión y rol · reglas de negocio · tareas programadas
      │  consultas con Prisma                 │  Web Push (VAPID)
      ▼                                       ▼
PostgreSQL (Neon)                       Celulares y navegadores
datos y archivos (bytea)                con avisos activados`),
  h2('3.2 Despliegue en producción'),
  ...tabla(['Capa', 'Servicio', 'Dirección', 'Notas'], [
    ['Frontend', 'Cloudflare Workers (archivos estáticos)', 'https://sicatapp.com', 'Se publica con `npm run deploy` (Wrangler). Toda ruta desconocida devuelve `index.html`.'],
    ['Backend', 'Render (servicio web Node)', 'https://api.sicatapp.com/api', 'Definido en `backend/render.yaml`. Al arrancar aplica migraciones y luego inicia la API.'],
    ['Base de datos', 'Neon (PostgreSQL administrado)', '—', 'La API usa el *pooler*; las migraciones, la conexión directa (sección 13.3).'],
    ['DNS', 'Cloudflare', 'sicatapp.com', '—'],
    ['Respaldos', 'GitHub Actions + Cloudflare R2', '—', 'Respaldo nocturno cifrado de la base (sección 13.5).'],
    ['Monitoreo', 'Sentry (opcional) y monitor externo', '`/api/salud`', 'Errores de la API y de la página; disponibilidad de la API y la base (sección 13.6).'],
  ].map((f) => f.map((c) => c.replace(/\*([^*]+)\*/g, '$1'))), [1500, 2600, 2400, 2860]),
  h2('3.3 Recorrido de una petición'),
  ...pasos([
    'El usuario abre una pantalla; React Router carga en diferido (*lazy*) el componente de la página.'.replace(/\*/g, ''),
    'La página llama a un *store* de Zustand o directamente al cliente `api` (Axios), que envía la petición a `VITE_API_URL` con `withCredentials: true` para incluir la cookie de sesión.'.replace(/\*([^*]+)\*/g, '$1'),
    'En NestJS, Helmet, CORS y el límite de peticiones (Throttler) filtran la petición; el `InputValidationPipe` valida cuerpo y parámetros.',
    '`JwtAuthGuard` verifica la cookie `sicat_access_token`, que la sesión siga vigente en la tabla `Sesion` y que el usuario esté activo; `RolesGuard` revisa el rol exigido con `@Roles(...)`.',
    'El servicio del módulo aplica las reglas de negocio y las verificaciones de pertenencia (por ejemplo, que la materia sea del docente) y consulta PostgreSQL con Prisma.',
    'La respuesta vuelve como JSON; los reportes se devuelven como archivo PDF o Excel. Ante un 401, el cliente limpia la sesión y redirige al inicio de sesión.',
  ]),
  h2('3.4 Decisiones de diseño'),
  ...tabla(['Decisión', 'Motivo'], [
    ['Sesión en cookie `httpOnly` en lugar de `localStorage`', 'El token no es accesible desde JavaScript, lo que mitiga el robo de sesión por XSS.'],
    ['Sesiones registradas en la base (`Sesion`)', 'Permite cerrar sesión de verdad, limitar a 2 dispositivos y revocar todas las sesiones al cambiar la contraseña.'],
    ['Archivos dentro de PostgreSQL (`ArchivoContenido`, `FotoPerfil`, `ReunionDocumento`)', 'Render no tiene disco persistente; así los archivos viajan con los respaldos de la base y no se pierden en un redespliegue.'],
    ['Frontend estático separado de la API', 'La página se sirve desde la red de Cloudflare y la API escala o se mueve sin tocar el frontend.'],
    ['Zona horaria explícita (`APP_TIMEZONE`)', 'El servidor corre en UTC; fechas límite, “hoy” y filtros por día se calculan en America/Mexico_City.'],
    ['Bitácora de cambios sin llaves foráneas (`BitacoraCambio`)', 'Se escribe en la misma transacción que el cambio y sobrevive aunque se borre la cuenta, la materia o el registro.'],
    ['Evaluación docente en dos tablas sin vínculo', 'Las respuestas (`EvaluacionDocente`) no guardan alumno ni fecha; quién ya respondió se lleva aparte (`EvaluacionParticipacion`), así no se puede ligar a un alumno con lo que contestó.'],
    ['Reportes institucionales generados en servidor y en navegador', 'PDF y Excel oficiales salen de la API; algunos documentos (horario, códigos, acta en Word) se generan en el navegador para no cargar al servidor.'],
  ], [3600, 5760]),
)

// 4
add(h1('4. Tecnologías'),
  h2('4.1 Backend'),
  ...tabla(['Tecnología', 'Versión', 'Uso'], [
    ['Node.js', '24 LTS', 'Entorno de ejecución (fijado en `.nvmrc`).'],
    ['NestJS', '11', 'Marco de la API: módulos, controladores, servicios, guardas y tareas programadas (`@nestjs/schedule`).'],
    ['TypeScript', '5.7', 'Lenguaje del backend.'],
    ['Prisma', '6.19', 'ORM, esquema (`prisma/schema.prisma`) y migraciones.'],
    ['PostgreSQL', '14 o posterior', 'Base de datos relacional.'],
    ['Passport + JWT', '—', 'Autenticación con token firmado HS256 en cookie.'],
    ['bcrypt', '6', 'Hash de contraseñas (costo 12).'],
    ['Helmet, Throttler, cookie-parser', '—', 'Cabeceras de seguridad, límite de peticiones y lectura de cookies.'],
    ['Multer + sharp + pdf-lib + cfb', '—', 'Recepción y validación de archivos (imágenes, PDF, Word).'],
    ['ExcelJS, PDFKit', '—', 'Reportes en Excel y PDF con el formato institucional.'],
    ['web-push, Nodemailer', '—', 'Avisos push (VAPID) y correo opcional.'],
    ['crypto de Node', '—', 'Verificación en dos pasos (TOTP, RFC 6238) y cifrado AES-256-GCM del secreto, sin bibliotecas externas.'],
    ['Sentry (`@sentry/nestjs`)', '11', 'Reporte de errores, sólo si existe `SENTRY_DSN`.'],
    ['Swagger', '—', 'Documentación interactiva de la API en `/api/docs`, sólo fuera de producción.'],
  ], [2600, 1500, 5260]),
  h2('4.2 Frontend'),
  ...tabla(['Tecnología', 'Versión', 'Uso'], [
    ['React', '19', 'Biblioteca de interfaz.'],
    ['Vite', '7', 'Servidor de desarrollo y compilación.'],
    ['React Router', '7', 'Enrutamiento y protección de rutas por rol.'],
    ['Zustand', '5', 'Estado global por dominio (`src/store`).'],
    ['Axios', '1', 'Cliente HTTP con interceptor de errores y sesión.'],
    ['Tailwind CSS', '4', 'Estilos con tokens de diseño en `src/index.css`.'],
    ['shadcn/ui + Base UI', '—', 'Componentes base accesibles (`src/components/ui`).'],
    ['lucide-react', '—', 'Íconos.'],
    ['jsPDF, docx, SheetJS (xlsx), docx-preview', '—', 'Generación y vista previa de documentos en el navegador; importación de listas de alumnos desde Excel.'],
    ['Sentry (`@sentry/react`)', '11', 'Reporte de errores de la página, sólo si existe `VITE_SENTRY_DSN`.'],
    ['Service Worker propio (`public/sw.js`)', '—', 'Instalación como PWA, caché del shell y recepción de avisos push.'],
  ], [3000, 1300, 5060]),
  h2('4.3 Pruebas y herramientas'),
  ...tabla(['Herramienta', 'Uso'], [
    ['Jest', 'Pruebas unitarias del backend (`*.spec.ts`) y pruebas e2e de la API (`backend/test`).'],
    ['Vitest', 'Pruebas unitarias del frontend.'],
    ['Playwright', 'Pruebas e2e de la interfaz con API simulada (`frontend/tests/e2e`) y contra una base local real (`playwright.real.config.js`).'],
    ['ESLint, Prettier', 'Estilo y formato del código.'],
    ['Wrangler', 'Publicación del frontend en Cloudflare.'],
    ['GitHub Actions', 'Respaldo nocturno de la base (`.github/workflows/respaldo-bd.yml`).'],
  ], [2400, 6960]),
)

// 5
add(h1('5. Estructura del repositorio'),
  ...codigo(`
SICAT/
├── .github/workflows/           respaldo nocturno de la base
├── .nvmrc                       versión de Node (24)
├── DESIGN.md, PRODUCT.md        lineamientos de diseño y producto
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma        modelo de datos (61 modelos, 25 enumeraciones)
│   │   ├── migrations/          historial de migraciones SQL
│   │   └── seed*.js / seeds/    datos iniciales (retícula, materias)
│   ├── prisma.config.ts         conexión de Prisma y URL directa para migraciones
│   ├── render.yaml              despliegue en Render
│   ├── src/
│   │   ├── instrument.ts        Sentry (se carga antes que todo)
│   │   ├── main.ts              arranque: seguridad, CORS, prefijo /api, Swagger
│   │   ├── app.module.ts        módulo raíz y configuración global
│   │   ├── common/              reglas compartidas, validación y archivos
│   │   └── <módulo>/            controlador, servicio, DTO y pruebas por dominio
│   └── test/                    pruebas e2e de la API
├── frontend/
│   ├── public/                  sw.js, manifest, íconos PWA, tutoriales/
│   ├── src/
│   │   ├── App.jsx              rutas y protección por rol
│   │   ├── api/axios.js         cliente HTTP
│   │   ├── store/               estado global (Zustand)
│   │   ├── pages/               pantallas: alumno/, docente/, jefe-carrera/, admin/
│   │   ├── components/          ui/, layout/, auth/, graficas/, ...
│   │   ├── lib/                 utilidades: documentos, cola offline, push, fechas
│   │   └── hooks/               hooks reutilizables
│   ├── tests/e2e/               pruebas Playwright
│   └── wrangler.jsonc           publicación en Cloudflare
└── docs/                        manuales, guías, operación y auditorías`),
)

// 6
add(h1('6. Backend'),
  h2('6.1 Organización por módulos'),
  p('Cada dominio es un módulo de NestJS con su controlador (rutas), su servicio (reglas de negocio y acceso a datos) y sus DTO (validación de entrada). La API expone alrededor de **320 rutas** bajo el prefijo `/api`.'),
  ...tabla(['Módulo', 'Prefijo de ruta', 'Rutas', 'Responsabilidad'], [
    ['app', '`/`, `/salud`', '2', 'Respuesta raíz y salud pública de la API y la base (200 o 503).'],
    ['auth', '`/auth`', '15', 'Inicio y cierre de sesión, verificación en dos pasos, activación con código, cambio de contraseña, aviso de privacidad, usuario actual.'],
    ['usuarios', '`/usuarios`', '16', 'Alta, edición, desactivación, foto de perfil, códigos de acceso.'],
    ['carreras, reticula', '`/carreras`, `/reticula`', '6', 'Catálogo de carreras y plan de estudios.'],
    ['materias, unidades, temario', '`/materias`, `/unidades`, `/temario`', '25', 'Materias, unidades de evaluación y temas.'],
    ['grupos', '`/grupos`', '34', 'Grupos, padrón de alumnos, carga de listas, criterios de evaluación, avisos y WhatsApp del grupo.'],
    ['inscripciones', '`/inscripciones`', '7', 'Inscripción de alumnos a materias (padrón).'],
    ['aulas, horarios', '`/aulas`, `/horarios`', '27', 'Aulas, horarios por materia y grupo, choques e importación de horarios.'],
    ['periodos, calendario', '`/periodos`, `/calendario`', '22', 'Periodo actual, suspensiones, días inhábiles, cierre de periodo y suscripción de calendario (.ics).'],
    ['clases', '`/clases`', '11', 'Sesiones de clase: iniciar, finalizar, bitácora y clases del día.'],
    ['asistencias', '`/asistencias`, `/justificantes`', '21', 'Pase de lista, pase con código, participación, justificantes, reportes de asistencia.'],
    ['tareas', '`/tareas`, `/uploads/tareas`', '35', 'Tareas, equipos, entregas, revisión, copia entre grupos y descarga protegida de archivos.'],
    ['calificaciones', '`/calificaciones`, `/calificaciones/cierre`', '16', 'Captura por unidad, segunda oportunidad, puntos extra, cierre de curso, historial académico.'],
    ['dashboard', '`/dashboard`', '3', 'Datos del Inicio por rol y panel de riesgo del docente.'],
    ['jefes-carrera', '`/jefe-carrera`, `/reportes/parcial-semestre`', '18', 'Supervisión de la carrera, pendientes, seguimientos y reporte parcial.'],
    ['academias, reuniones', '`/academias`, `/reuniones`, `/jefe-carrera/reuniones`', '30', 'Academias, reuniones, actas y clases justificadas por reunión.'],
    ['avisos, notificaciones', '`/avisos`, `/notificaciones`', '16', 'Avisos del docente, notificaciones internas y suscripciones push.'],
    ['bitacora', '`/bitacora/alumnos/:alumnoId`', '2', 'Historial de cambios de calificaciones y asistencias de un alumno, en pantalla, PDF o Excel.'],
    ['evaluacion-docente', '`/evaluacion-docente`', '7', 'Evaluaciones pendientes y respuesta del alumno; aplicación (fechas y preguntas), resultados y PDF para jefatura.'],
    ['tutorias', '`/tutorias`', '6', 'Grupos del tutor, asignación de tutor, sesiones de tutoría y alumnos en riesgo del grupo.'],
    ['reportes, horario-importaciones', '—', '—', 'Servicios internos de generación de reportes e importación usados por otros módulos.'],
  ], [2000, 2700, 900, 3760]),
  ...nota('la lista completa de rutas, con sus parámetros y respuestas, está en Swagger, que sólo se publica fuera de producción: `http://localhost:3000/api/docs` en desarrollo. En producción no se expone el mapa de la API.'),
  h2('6.2 Código compartido (src/common)'),
  ...tabla(['Archivo', 'Contenido'], [
    ['`materia-ownership.ts`, `grupo-ownership.ts`', 'Verifican que el docente o jefe tenga derecho sobre la materia o el grupo antes de leer o modificar.'],
    ['`inscripciones-grupo.ts`, `alumnos-clase.ts`', 'Padrón: los alumnos de una clase salen sólo de inscripciones `ACEPTADA`.'],
    ['`usuarios-activos.ts`', 'Filtros `horarioVigente` y `docenteVigente` para excluir usuarios desactivados.'],
    ['`periodo.util.ts`, `modalidad.util.ts`', 'Cálculo del periodo (enero–junio, agosto–diciembre) y reglas de Escolarizado y Mixto.'],
    ['`zona-horaria.util.ts`', 'Conversión de fechas a la zona del plantel.'],
    ['`riesgo.util.ts`, `desempeno.util.ts`', 'Criterio único de alumno en riesgo y semáforo de desempeño.'],
    ['`cierre-curso.util.ts`, `unidades.util.ts`', 'Cálculo de calificación final y estado de unidades.'],
    ['`activacion.util.ts`, `correo-codigos.service.ts`', 'Generación de códigos de activación y su envío opcional por correo.'],
    ['`validation/`', 'Pipe global de validación de entrada y transformaciones.'],
    ['`uploads/validated-upload.ts`', 'Recepción y saneamiento de archivos (sección 9.7).'],
  ], [3600, 5760]),
  h2('6.3 Tareas programadas'),
  ...tabla(['Servicio', 'Frecuencia', 'Qué hace'], [
    ['`RecordatoriosClaseService`', 'Cada minuto', 'Genera los avisos de clase por iniciar.'],
    ['`NotificacionesService`', 'Cada hora', 'Con avisos push activos, recuerda las tareas que vencen en las próximas 24 horas.'],
  ], [3000, 1600, 4760]),
  ...nota('las tareas programadas corren dentro del proceso de la API. Por eso la API debe ejecutarse en **una sola instancia**; con dos, cada aviso se enviaría dos veces.'),
  h2('6.4 Configuración y arranque'),
  p('`main.ts` importa primero `instrument.ts`, que inicia Sentry si existe `SENTRY_DSN`. Después crea la aplicación, activa `trust proxy`, Helmet, `cookie-parser`, CORS con credenciales para las direcciones de `FRONTEND_URL`, el pipe global de validación y el prefijo `/api`; Swagger sólo se monta cuando `NODE_ENV` no es `production`. Escucha en `PORT` y, si se define `BIND_HOST` (por ejemplo `127.0.0.1` detrás de Nginx), sólo en esa interfaz. `app.module.ts` valida al inicio que `JWT_SECRET` exista y tenga al menos 32 caracteres en producción; si no, la API no arranca.'),
)

// 7
add(h1('7. Frontend'),
  h2('7.1 Organización'),
  ...tabla(['Carpeta', 'Contenido'], [
    ['`src/pages/`', 'Pantallas. Las de cada rol están en `alumno/`, `docente/`, `jefe-carrera/` y `admin/`; las comunes (inicio de sesión, perfil, materias, calificaciones) en la raíz.'],
    ['`src/components/`', '`ui/` (botones, tarjetas, menús), `layout/BaseLayout.jsx` (menú lateral y barra inferior), `auth/`, `graficas/`, `calificaciones/`, `horario/`, `reuniones/`, `onboarding/` (diapositivas por rol), `whatsapp/`.'],
    ['`src/store/`', 'Un store de Zustand por dominio: `asistenciaStore`, `tareaStore`, `calificacionStore`, `grupoStore`, `horarioStore`, `notificacionStore`, etc.'],
    ['`src/lib/`', 'Lógica sin interfaz: documentos (`formatoInstitucional.js`, `actaReunion.js`, `generarHorarioPdf.js`), cola sin conexión (`colaAsistencia.js`), push (`push.js`), criterios, desempeño, estados del alumno.'],
    ['`src/hooks/`', 'Hooks como `useUnsavedChangesGuard`, `usePwaInstall`, `useCriterios`.'],
    ['`src/index.css`', 'Tokens de diseño en OKLCH (tema claro y oscuro) y estilos globales. La guía visual está en `DESIGN.md`.'],
  ], [2200, 7160]),
  h2('7.2 Rutas y control de acceso'),
  p('`App.jsx` declara unas 70 rutas cargadas en diferido. Una ruta privada exige sesión (si no hay, redirige a `/login`), y `RoleGate` limita cada grupo de rutas a los roles permitidos; un rol no autorizado vuelve a `/dashboard`. `/dashboard` muestra el Inicio correspondiente a cada rol.'),
  ...nota('la protección en el frontend sólo mejora la experiencia. La seguridad real está en el backend: cada ruta de la API verifica sesión, rol y pertenencia.'),
  h2('7.3 Comunicación con la API'),
  p('`src/api/axios.js` crea el cliente con `baseURL` igual a `VITE_API_URL` (en desarrollo, `http://localhost:3000/api`) y `withCredentials: true`. Un interceptor convierte la falta de conexión en un mensaje claro y, ante un 401 fuera de las rutas de autenticación, limpia el usuario en `authStore` para volver al inicio de sesión.'),
  h2('7.4 PWA, avisos push y modo sin conexión'),
  ...vinetas([
    '**Instalación:** `public/manifest.webmanifest` y `public/sw.js` permiten instalar SICAT en el celular. El service worker guarda en caché el shell de la aplicación.',
    '**Avisos push:** el navegador obtiene la clave pública VAPID con `GET /notificaciones/push/clave` y se suscribe con `POST /notificaciones/push/suscripcion` (se da de baja con `/push/baja`); la suscripción se guarda en `PushSuscripcion` y el backend envía con `web-push`.',
    '**Errores:** `lib/sentry.js` inicia Sentry sólo si se compiló con `VITE_SENTRY_DSN`; antes de enviar, quita cuerpo, cookies, encabezados, parámetros de consulta y datos del usuario.',
    '**Pase de lista sin conexión:** `lib/colaAsistencia.js` guarda en `localStorage` el borrador y los envíos pendientes (sólo identificadores y estados) y los reenvía al volver la conexión.',
  ]),
  h2('7.5 Documentos generados en el navegador'),
  p('El horario en PDF, los códigos de activación en PDF, el acta de reunión en Word y la vista previa de documentos se generan en el navegador con jsPDF, docx y docx-preview, aplicando el formato institucional (logos ITSCO y SEV) de `lib/formatoInstitucional.js`. La importación de listas de alumnos lee archivos Excel con SheetJS.'),
)

// 8
add(h1('8. Modelo de datos'),
  p('El esquema está en `backend/prisma/schema.prisma`: **61 modelos** y **25 enumeraciones**. Las tablas en PostgreSQL llevan el mismo nombre que el modelo (por ejemplo `"Usuario"`), con comillas por las mayúsculas.'),
  h2('8.1 Entidades por área'),
  ...tabla(['Área', 'Modelos'], [
    ['Usuarios y acceso', '`Usuario` (con los campos `totp*` de la verificación en dos pasos), `FotoPerfil`, `AuthToken`, `Sesion`, `AuthAudit`'],
    ['Estructura académica', '`Carrera`, `Academia`, `ReticulaMateria`, `Materia`, `MateriaPausada`, `Unidad`, `TemaUnidad`, `Grupo`, `Aula`'],
    ['Periodos y calendario', '`PeriodoEscolar`, `PeriodoAcademico`, `SuspensionClase`, `SuspensionInstitucional`'],
    ['Horarios', '`HorarioMateria`, `ImportacionHorario`, `BloqueImportacionHorario`'],
    ['Padrón', '`Inscripcion`, `IncorporacionJefatura`'],
    ['Clases y asistencia', '`ClaseSesion`, `Asistencia`, `IntentoPase`, `Participacion`, `TemaVisto`, `Justificante`'],
    ['Tareas', '`Tarea`, `TareaArchivo`, `EntregaTarea`, `EntregaArchivo`, `EquipoTarea`, `EquipoTareaMiembro`, `ArchivoContenido`'],
    ['Evaluación', '`CategoriaEvaluacion`, `CategoriaPesoGrupo`, `CategoriaPesoUnidad`, `PonderacionGrupo`, `CalificacionUnidad`, `CierreCurso`'],
    ['Jefatura', '`JefeCarreraAsignacion`, `AlertaCarrera`, `SeguimientoNota`'],
    ['Evaluación docente', '`EvaluacionDocente`, `EvaluacionDocenteAplicacion`, `EvaluacionParticipacion`'],
    ['Tutorías', '`SesionTutoria` (el tutor es `Grupo.tutorId`)'],
    ['Auditoría', '`BitacoraCambio`'],
    ['Reuniones de academia', '`ReunionAcademica`, `ReunionPunto`, `ReunionConvocado`, `ReunionAcuerdo`, `ReunionSeguimiento`, `ReunionDocumento`, `ClaseJustificada`'],
    ['Comunicación', '`Notificacion`, `PushSuscripcion`, `Aviso`, `GrupoWhatsapp`'],
  ], [2400, 6960]),
  h2('8.2 Relaciones principales'),
  ...codigo(`
Carrera 1──* Grupo 1──* HorarioMateria *──1 Materia 1──* Unidad
                          │      │  └──1 Usuario (docente)
                          │      └──1 Aula
                          │
Usuario (alumno) 1──* Inscripcion *──1 Materia      (padrón: estado ACEPTADA)
HorarioMateria 1──* ClaseSesion 1──* Asistencia *──1 Usuario (alumno)
Materia 1──* Tarea 1──* EntregaTarea 1──* EntregaArchivo ──1 ArchivoContenido
Usuario (alumno) 1──* CalificacionUnidad *──1 Unidad
ReunionAcademica 1──* ReunionPunto, ReunionConvocado,
                      ReunionAcuerdo, ReunionDocumento`),
  h2('8.3 Entidades clave'),
  ...tabla(['Modelo', 'Descripción'], [
    ['`Usuario`', 'Toda persona del sistema, con su `rol`. Incluye número de control o usuario, correo, sexo, `activo` (falso equivale a dado de baja, conservando el historial), `tokenVersion` para invalidar sesiones y bloqueo por intentos fallidos.'],
    ['`Grupo`', 'Grupo de una carrera en un periodo: semestre, sección, `modalidad` (`ESCOLARIZADO` lunes a viernes, `MIXTO` sólo sábados).'],
    ['`HorarioMateria`', 'La “clase”: materia + grupo + docente + aula + días y horas. Es la base del horario y de las sesiones. `Materia.docenteId` es un espejo del primer horario.'],
    ['`Inscripcion`', 'Relación alumno–materia–grupo por periodo, con estado `PENDIENTE`, `ACEPTADA` o `RECHAZADA`. El padrón de una clase son sólo las `ACEPTADA`.'],
    ['`ClaseSesion`', 'Una clase impartida en una fecha: hora de inicio y fin, unidad, bitácora, y el código de pase vigente (`paseCodigo`, `paseExpiraEn`).'],
    ['`Asistencia`', 'Estado de un alumno en una sesión: `ASISTENCIA`, `RETARDO`, `FALTA` o `JUSTIFICADA`.'],
    ['`Tarea` / `EntregaTarea`', 'Tarea con estado (`BORRADOR`, `PUBLICADA`, `VENCIDA`, `CERRADA`), fechas, rúbrica y modalidad individual o en equipo; la entrega guarda archivos, revisión y calificación.'],
    ['`ArchivoContenido`', 'Bytes de los archivos (columna `bytea`). Las entregas, adjuntos y justificantes apuntan aquí.'],
    ['`CalificacionUnidad`', 'Calificación de un alumno en una unidad: manual, segunda oportunidad, puntos extra y observación.'],
    ['`CierreCurso`', 'Registro del cierre de una materia y grupo con las calificaciones finales fijadas.'],
    ['`PeriodoEscolar`', 'Periodo con estado `ABIERTO` o `CERRADO` y el resumen del cierre.'],
    ['`BitacoraCambio`', 'Historial inmutable: entidad, registro, alumno, materia, grupo, campo, valor antes y después, quién y motivo. Un alta deja `antes` vacío; un borrado, `despues` vacío.'],
    ['`EvaluacionDocente`', 'Una fila por respuesta anónima: periodo, docente, materia, grupo, carrera y las calificaciones 1–5. Sin alumno ni fecha.'],
    ['`EvaluacionDocenteAplicacion`', 'Fechas de apertura y cierre, si está activa y las preguntas de la evaluación de una carrera en un periodo. Las preguntas se congelan con la primera respuesta.'],
    ['`SesionTutoria`', 'Sesión de tutoría de un grupo: fecha, tema, notas y alumnos atendidos (vacío = todo el grupo).'],
  ], [2400, 6960]),
  h2('8.4 Migraciones'),
  p('Los cambios al esquema se hacen con migraciones de Prisma (`backend/prisma/migrations`, 75 migraciones a diciembre de 2026). Para crear una nueva en desarrollo:'),
  ...codigo(`
cd backend
# 1. Edita prisma/schema.prisma
npx prisma migrate dev --name descripcion_del_cambio
# 2. Revisa el SQL generado en prisma/migrations/<fecha>_descripcion_del_cambio/
# 3. En producción se aplica con:
npx prisma migrate deploy`),
  ...nota('nunca edites una migración ya aplicada en producción; crea una nueva. Las migraciones con datos (por ejemplo, rellenar columnas) se escriben en SQL dentro de la misma carpeta de la migración.'),
)

// 9
add(h1('9. Seguridad'),
  h2('9.1 Autenticación'),
  ...vinetas([
    'El inicio de sesión (`POST /auth/login`) acepta número de control, usuario o correo y contraseña.',
    'Si es correcto, la API firma un JWT **HS256** con emisor `sicat-api` y audiencia `sicat-web`, y lo entrega en la cookie `sicat_access_token`: `httpOnly`, `secure` en producción, `sameSite=strict`, ruta `/api` y vigencia de **7 días**.',
    'Cada sesión se registra en la tabla `Sesion` con IP y navegador. Un usuario puede tener **2 sesiones** activas; al entrar en un tercer dispositivo se cierra la más antigua.',
    'En cada petición, la estrategia JWT comprueba que la sesión exista y no esté revocada ni vencida, que el usuario siga activo y que `tokenVersion` coincida. Cambiar la contraseña incrementa `tokenVersion` y revoca todas las sesiones.',
    'Los alumnos activan su cuenta con un **código de un solo uso** (`POST /auth/activar`) y eligen su contraseña. El personal recibe usuario y contraseña de administración.',
    'La recuperación por correo existe, pero está apagada (`AUTH_EMAIL_ENABLED=false`).',
  ]),
  h2('9.2 Verificación en dos pasos'),
  p('Las cuentas de **Admin** y **jefatura de carrera** (`ADMIN`, `JEFE_CARRERA`) no pueden entrar sólo con la contraseña. Se usa TOTP (RFC 6238): códigos de 6 dígitos que cambian cada 30 segundos, compatibles con Google Authenticator, Microsoft Authenticator y 1Password (`auth/totp.ts`).'),
  ...pasos([
    'Con la contraseña correcta, `POST /auth/login` no crea sesión: devuelve un desafío firmado (audiencia `sicat-dos-pasos`, vigencia de 10 minutos).',
    'La primera vez, `POST /auth/dos-pasos/configurar` genera el secreto y el código QR para la app de autenticación.',
    '`POST /auth/dos-pasos/verificar` recibe el desafío y el código. Si es correcto, crea la sesión. La primera vez entrega además **10 códigos de recuperación** (formato `XXXX-XXXX`), que sólo se muestran en ese momento.',
  ]),
  ...vinetas([
    'El secreto se guarda cifrado con AES-256-GCM, con una clave derivada de `JWT_SECRET`. Si `JWT_SECRET` cambia, cada cuenta debe volver a configurar la verificación.',
    'Se acepta un paso de desfase del reloj del teléfono y un código ya usado no se acepta de nuevo (`totpUltimoPaso`).',
    'Los códigos de recuperación se guardan como hash SHA-256 y cada uno sirve una sola vez.',
    'Un código incorrecto cuenta como intento fallido y aplica el mismo bloqueo que la contraseña.',
    'Quien pierde el teléfono y sus códigos acude a Administración: `POST /auth/dos-pasos/restablecer/:usuarioId` (sólo `ADMIN`) borra la configuración y la persona la vuelve a configurar al entrar.',
    'Activación, uso de códigos de recuperación y restablecimientos quedan en `AuthAudit`.',
  ]),
  h2('9.3 Contraseñas y bloqueo'),
  ...vinetas([
    'Las contraseñas se guardan con **bcrypt, costo 12**; nunca en texto plano.',
    'Tras **5 intentos fallidos**, la cuenta se bloquea **15 minutos**.',
    'Los eventos de acceso se registran en `AuthAudit`.',
  ]),
  h2('9.4 Límite de peticiones'),
  ...tabla(['Alcance', 'Límite'], [
    ['Toda la API, por IP', '120 peticiones por minuto'],
    ['`POST /auth/login`', '10 por minuto'],
    ['`POST /auth/dos-pasos/configurar`', '10 por minuto'],
    ['`POST /auth/dos-pasos/verificar`', '5 por minuto'],
    ['`POST /auth/register`, `/auth/activar`, `/auth/reset-password`', '5 cada 15 minutos'],
    ['`POST /auth/forgot-password`, `/auth/request-email-verification`', '3 cada 15 minutos'],
    ['Generación de códigos de acceso (`/usuarios`)', '10 cada 10 minutos'],
  ], [5200, 4160]),
  h2('9.5 Autorización'),
  ...vinetas([
    '`RolesGuard` y el decorador `@Roles(...)` restringen cada ruta a uno o más roles (más de 200 rutas lo usan).',
    'Además del rol, los servicios verifican **pertenencia**: un docente sólo ve y modifica sus materias y grupos; un jefe de carrera, sólo su carrera; un alumno, sólo su información.',
    'Los archivos de tareas y entregas sólo se descargan por `GET /api/uploads/tareas/:archivo` tras validar sesión y pertenencia; no hay carpeta pública.',
  ]),
  h2('9.6 Protección de la aplicación'),
  ...vinetas([
    '**Helmet** agrega cabeceras de seguridad. Las rutas `/api/auth` responden con `Cache-Control: no-store`.',
    '**CORS** sólo acepta los orígenes de `FRONTEND_URL`, con credenciales.',
    '**Validación de entrada** global: tipos, formatos y forma de los parámetros de consulta; se rechaza lo no esperado.',
    '**Prisma** usa consultas parametrizadas, lo que evita inyección SQL; las consultas SQL directas usan `$queryRaw` con parámetros, nunca concatenación de texto.',
    'La cookie `sameSite=strict` impide que otro sitio use la sesión (CSRF).',
    'Aviso de privacidad: el usuario debe aceptarlo; la aceptación queda registrada.',
    'Swagger y su JSON no se publican en producción, para no exponer el mapa de la API.',
  ]),
  h2('9.7 Archivos subidos'),
  p('`common/uploads/validated-upload.ts` recibe cada archivo en memoria, con tamaño máximo (5 MB por archivo de tarea o justificante, 10 MB por acta, hasta 12 archivos por entrega), y lo valida según su tipo real, no sólo por la extensión:'),
  ...vinetas([
    '**Imágenes:** se decodifican y se vuelven a codificar con sharp, eliminando metadatos (EXIF, GPS, XMP).',
    '**PDF:** se abre con pdf-lib y se rechaza si no tiene páginas o está dañado.',
    '**Word (.docx y .doc):** se revisa la firma del archivo y se rechazan documentos con macros.',
  ]),
  h2('9.8 Datos personales fuera de la base'),
  ...vinetas([
    '**Sentry:** antes de enviar un error se eliminan el cuerpo de la petición, las cookies, los encabezados, los parámetros de consulta, los datos del usuario y las variables locales (`instrument.ts`, `lib/sentry.js`).',
    '**Respaldos:** se cifran con gpg (AES-256) antes de salir del ejecutor de GitHub; nunca se guardan sin cifrar.',
    '**Evaluación docente:** la jefatura sólo ve promedios, y sólo cuando un renglón tiene al menos 3 respuestas; con menos, aparece «—».',
  ]),
)

// 10
add(h1('10. Reglas de negocio'),
  ...tabla(['Regla', 'Implementación'], [
    ['Calificación aprobatoria', '70 o más. La calificación se muestra sólo como aprobado, reprobado o sin calificar.'],
    ['Calificación por unidad', 'Se calcula con los criterios de evaluación del grupo (ajustables por unidad). Una unidad se alcanza con 70 o más; si no, tiene segunda oportunidad, que sustituye a la primera. Los puntos extra se suman con tope de 100.'],
    ['Calificación final', 'Lineamiento TecNM (`cierre-curso.util.ts`): el curso se acredita sólo si todas las unidades están alcanzadas, y la final es el promedio entero de las unidades. Con alguna unidad no alcanzada, el curso queda NA (no acreditado).'],
    ['Alumno en riesgo', 'Calificación reprobatoria; o al menos 3 registros de asistencia y 30 % o más entre faltas y retardos; o 30 % o más de tareas vencidas sin entregar. El mismo criterio para docente y jefatura (`riesgo.util.ts`).'],
    ['Padrón', 'Los alumnos de una clase son las inscripciones `ACEPTADA` de esa materia y grupo. Agregar un alumno a un grupo lo inscribe a sus materias.'],
    ['Periodos', 'Enero–junio y agosto–diciembre. En el cierre de periodo los alumnos suben de semestre en automático (tope 12°) y los grupos pueden copiarse sin horario.'],
    ['Modalidades', 'Escolarizado: lunes a viernes. Mixto: sólo sábados, con regla de 16 sábados por periodo.'],
    ['Pase con código', 'El docente abre un código de 4 dígitos con vigencia; el alumno lo escribe desde su celular. Los intentos quedan en `IntentoPase`.'],
    ['Suspensiones y reuniones', 'Una suspensión de clase o institucional, o una reunión de academia, marca la clase como “sin clase” y no genera faltas; el docente puede indicar que sí dará la clase (`ClaseJustificada`).'],
    ['Usuarios desactivados', '`activo = false` funciona como baja: no entra al sistema ni aparece en listas, pero su historial se conserva.'],
    ['Historial de cambios', 'Cada alta, cambio o borrado de calificaciones de unidad, puntos extra, segunda oportunidad, asistencias, justificantes y ajustes por unidad se registra en `BitacoraCambio` dentro de la misma transacción (`bitacora/bitacora.ts`). Docente, jefatura y Admin lo consultan por alumno.'],
    ['Evaluación docente', 'Sólo existe si la jefatura la activa para su carrera y periodo, con fecha de apertura y cierre. El alumno califica de 1 a 5 cada materia una sola vez. Las preguntas se pueden editar hasta que llega la primera respuesta.'],
    ['Tutoría', 'Un grupo tiene a lo más un tutor, asignado por jefatura o Admin. El tutor registra sesiones con tema, notas y alumnos atendidos, y ve los alumnos en riesgo del grupo con el mismo criterio de riesgo.'],
    ['Zona horaria', 'Fechas límite y “hoy” se calculan en `APP_TIMEZONE` (America/Mexico_City).'],
  ], [2400, 6960]),
)

// 11
add(h1('11. Entorno de desarrollo'),
  h2('11.1 Requisitos'),
  ...vinetas([
    'Node.js 24 (con nvm: `nvm install` y `nvm use` en la raíz) y npm 12.',
    'PostgreSQL 14 o posterior en la máquina local.',
    'Git y un editor (se usa Visual Studio Code).',
  ]),
  h2('11.2 Instalación'),
  ...codigo(`
git clone <url-del-repositorio> SICAT && cd SICAT

# Backend
cd backend
cp .env.example .env          # ajusta DATABASE_URL, DIRECT_URL y JWT_SECRET
npm ci
npx prisma migrate dev
npm run start:dev             # http://localhost:3000/api  ·  Swagger en /api/docs

# Frontend (otra terminal)
cd frontend
npm ci
npm run dev                   # http://localhost:5173`),
  p('En desarrollo, el frontend usa `http://localhost:3000/api` si no se define `VITE_API_URL`. Para cargar el catálogo de retícula existen `npm run seed:reticula` y `npm run seed:reticula-full` en el backend.'),
  h2('11.3 Comandos frecuentes'),
  ...tabla(['Carpeta', 'Comando', 'Para qué'], [
    ['backend', '`npm run start:dev`', 'API con recarga automática.'],
    ['backend', '`npm run build` / `npm run start:prod`', 'Compilar y ejecutar como en producción.'],
    ['backend', '`npm run lint` / `npm run format`', 'Revisar y formatear el código.'],
    ['backend', '`npx prisma studio`', 'Explorar la base de datos en el navegador.'],
    ['frontend', '`npm run dev`', 'Servidor de desarrollo de Vite.'],
    ['frontend', '`npm run build`', 'Compilar la página en `dist/`.'],
    ['frontend', '`npm run lint`', 'Revisar el código.'],
    ['frontend', '`npm run deploy`', 'Compilar y publicar en Cloudflare.'],
  ], [1500, 3800, 4060]),
  h2('11.4 Convenciones de código'),
  ...vinetas([
    'Nombres de dominio en español (`asistencias`, `calificaciones`, `ClaseSesion`), igual que en la interfaz.',
    'Backend: un módulo por dominio; la lógica en el servicio, no en el controlador; reglas compartidas en `common/`.',
    'Frontend: colores sólo mediante tokens de `index.css`, nunca valores sueltos; componentes base en `components/ui`.',
    'En la interfaz se dice «Historial académico» (no «kárdex») y «Mixto» (no «sabatino»). Las exportaciones son en Excel o PDF, no CSV.',
    'Commits pequeños y descriptivos, en español.',
  ]),
)

// 12
add(h1('12. Pruebas'),
  ...tabla(['Tipo', 'Ubicación', 'Comando'], [
    ['Unitarias del backend (67 archivos)', '`backend/src/**/*.spec.ts`', '`npm test` (en backend)'],
    ['E2E de la API', '`backend/test/*.e2e-spec.ts`', '`npm run test:e2e`; cierre de periodo: `npm run test:cierre`'],
    ['Unitarias del frontend (44 archivos)', '`frontend/tests/*.test.js(x)`', '`npm test` (Vitest, jsdom)'],
    ['E2E de interfaz con API simulada (37 archivos)', '`frontend/tests/e2e`', '`npm run test:e2e`'],
    ['E2E de interfaz contra base local', '`frontend/playwright.real.config.js`', '`npm run test:e2e:real`'],
  ], [3200, 3200, 2960]),
  p('Las pruebas e2e de interfaz simulan la API con `page.route` (archivos `fixtures.js`, `alumno-fixture.js`, `jefatura-fixture.js`), así que no necesitan backend ni base de datos. Las pruebas contra base real usan un conjunto de datos de prueba propio (`test/e2e-fixture.ts`) y nunca usuarios reales.'),
  ...nota('Playwright usa Google Chrome instalado (`channel: "chrome"`). Antes de entregar un cambio, ejecuta al menos las pruebas unitarias del backend y las e2e del área que tocaste.'),
)

// 13
add(h1('13. Despliegue y operación'),
  h2('13.1 Backend en Render'),
  p('`backend/render.yaml` define el servicio `sicat-backend`: construye con `npm ci && npm run build` y arranca con `npm run prisma:migrate:deploy && npm run start:prod`, de modo que cada despliegue aplica las migraciones pendientes antes de iniciar. Render revisa que el servicio responda en `/api`; para saber si además la base contesta existe `/api/salud` (sección 13.6).'),
  h2('13.2 Frontend en Cloudflare'),
  p('`npm run deploy` compila con Vite y publica `dist/` como Worker de archivos estáticos (`wrangler.jsonc`), con `not_found_handling: single-page-application` para que cualquier ruta abra `index.html`. Las variables `VITE_*` se fijan al compilar (archivo `frontend/.env.production`).'),
  h2('13.3 Base de datos en Neon'),
  p('La API usa la conexión con *pooler* (PgBouncer) de Neon. `prisma migrate deploy` toma un bloqueo de sesión que el *pooler* no respeta, así que `prisma.config.ts` usa para las migraciones la URL directa (el host sin `-pooler`) aunque no se defina `DIRECT_URL`. Sin esto, el despliegue falla con el error P1002.'.replace(/\*([^*]+)\*/g, '$1')),
  h2('13.4 Variables de entorno'),
  ...tabla(['Variable', 'Dónde', 'Descripción'], [
    ['`DATABASE_URL`', 'API', 'Conexión a PostgreSQL.'],
    ['`DIRECT_URL`', 'API', 'Conexión directa para migraciones (en local, igual a DATABASE_URL).'],
    ['`JWT_SECRET`', 'API', 'Secreto de firma de sesiones y de la clave que cifra los secretos de dos pasos; 32 caracteres o más en producción. Si cambia, se cierran todas las sesiones y Admin y jefatura deben configurar de nuevo la verificación en dos pasos.'],
    ['`NODE_ENV`, `PORT`', 'API', '`production` activa la cookie segura y oculta Swagger; puerto de escucha (3000).'],
    ['`BIND_HOST`', 'API', 'Opcional. Interfaz de escucha; `127.0.0.1` la deja accesible sólo desde el mismo servidor (detrás de Nginx).'],
    ['`SENTRY_DSN`', 'API', 'Opcional. Proyecto de Sentry para los errores de la API.'],
    ['`FRONTEND_URL`', 'API', 'Orígenes permitidos por CORS, separados por comas.'],
    ['`APP_TIMEZONE`', 'API', 'Zona horaria del plantel.'],
    ['`AUTH_EMAIL_ENABLED`, `MAIL_*`', 'API', 'Correo para verificación y recuperación (apagado).'],
    ['`CODIGOS_POR_CORREO_ENABLED`, `CORREO_INSTITUCIONAL_DOMINIO`', 'API', 'Envío opcional de códigos de activación por correo institucional.'],
    ['`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`', 'API', 'Claves de avisos push; sin ellas, sólo hay notificaciones internas.'],
    ['`THROTTLE_DISABLED`', 'API', 'Sólo para pruebas e2e locales; nunca en producción.'],
    ['`VITE_API_URL`', 'Página', 'Dirección de la API.'],
    ['`VITE_SENTRY_DSN`', 'Página', 'Opcional. Proyecto de Sentry para los errores de la página (variable de compilación).'],
    ['`VITE_EMAIL_AUTH_ENABLED`, `VITE_REGISTRO_PUBLICO_ENABLED`', 'Página', 'Muestran u ocultan las opciones de correo y registro público.'],
  ], [3600, 1100, 4660]),
  h2('13.5 Respaldos'),
  p('Todos los datos, incluidos los archivos, están en PostgreSQL, así que un respaldo de la base respalda el sistema completo. Hay dos niveles:'),
  ...vinetas([
    '**Neon:** restauración a un momento anterior (point-in-time restore) dentro de la ventana de historial del proyecto, desde **Branches → Restore**.',
    '**Respaldo nocturno:** el workflow `.github/workflows/respaldo-bd.yml` corre cada noche a las 02:00 (hora del centro de México) y también a mano desde **Actions → Respaldo de la base → Run workflow**.',
  ]),
  p('El workflow hace `pg_dump --format=custom` contra la URL directa de Neon (falla si apunta al pooler), cifra el archivo con gpg AES-256 usando `BACKUP_PASSPHRASE`, comprueba que se descifra y que `pg_restore --list` lo lee, y guarda `sicat-AAAAMMDDThhmmssZ.dump.gpg` en Cloudflare R2 (carpeta `respaldos/`, borrado a los 30 días por regla del bucket) y como artefacto de GitHub (30 días).'),
  ...tabla(['Secreto de GitHub Actions', 'Valor'], [
    ['`NEON_DIRECT_URL`', 'Conexión de Neon sin `-pooler` (la misma que `DIRECT_URL`).'],
    ['`BACKUP_PASSPHRASE`', 'Frase larga y aleatoria. Sin ella los respaldos no se pueden abrir: guárdala también en el gestor de contraseñas de la institución.'],
    ['`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`', 'Cuenta, token (lectura y escritura sólo en ese bucket) y nombre del bucket de R2.'],
  ], [4200, 5160]),
  p('Para restaurar: descargar el archivo de R2 o de GitHub, descifrarlo con `gpg --decrypt -o sicat.dump <archivo>`, restaurarlo con `pg_restore --no-owner --no-privileges --exit-on-error` **en una base nueva, nunca encima de la de producción**, comprobar `/api/salud` con un backend apuntando a ella y, si todo está bien, cambiar `DATABASE_URL` y `DIRECT_URL` en Render. El procedimiento completo está en `docs/operacion/respaldos.md`.'),
  ...nota('GitHub desactiva los workflows programados de un repositorio público tras 60 días sin actividad. Si deja de haber respaldos, vuelve a activarlo en la pestaña Actions. `PG_MAJOR` del workflow debe ser igual o mayor que la versión de PostgreSQL de Neon.'),
  p('Para mover SICAT a un servidor propio o VPS (Nginx, PM2, PostgreSQL local, HTTPS y respaldos en el propio servidor) consulta la **Guía de migración a servidor propio o VPS**.'),
  h2('13.6 Monitoreo'),
  ...vinetas([
    '`GET /api/salud` no pide sesión: responde 200 con `{"estado":"ok","base":"ok"}` si la base contesta y 503 si no. Conviene revisarla cada 5 minutos con un monitor externo (UptimeRobot, Better Stack u otro).',
    'Con `SENTRY_DSN` y `VITE_SENTRY_DSN` definidos, los errores de la API y de la página llegan a Sentry, sin datos personales (sección 9.8). Sin ellos no se envía nada.',
    'Los registros de la API (arranque, errores, avisos push) se ven en el panel de Render, en **Logs**.',
  ]),
  h2('13.7 Problemas frecuentes'),
  ...tabla(['Síntoma', 'Causa y solución'], [
    ['La API no arranca: «JWT_SECRET es obligatorio…»', 'Falta `JWT_SECRET` o es corto. Defínelo con 32 caracteres o más.'],
    ['Error P1001 al iniciar en local', 'PostgreSQL no está encendido. En macOS con Homebrew, puede quedar un `postmaster.pid` viejo: verifica que el proceso no exista, bórralo y reinicia el servicio.'],
    ['Error P1002 al desplegar', 'Las migraciones pasaron por el *pooler*. Revisa que `prisma.config.ts` conserve `engine: "classic"` y el bloque `datasource`.'.replace(/\*([^*]+)\*/g, '$1')],
    ['No se puede iniciar sesión en producción', 'La página y la API deben estar en HTTPS y en el mismo sitio (sicatapp.com y api.sicatapp.com), y `FRONTEND_URL` debe coincidir exactamente.'],
    ['En producción falta un campo o una función nueva', 'La API desplegada no tiene el último commit o faltan migraciones. Revisa el commit del último despliegue en Render. Para saber si una ruta existe en producción, llámala sin sesión: 401 significa que existe; 404, que esa versión no la tiene.'],
    ['Un Admin o jefe de carrera perdió el teléfono', 'Puede entrar con uno de sus códigos de recuperación. Si tampoco los tiene, un Admin usa «Restablecer dos pasos» en Usuarios y la persona la configura de nuevo al entrar.'],
    ['Todos los Admin y jefes deben reconfigurar dos pasos', 'Cambió `JWT_SECRET`, del que se deriva la clave que cifra los secretos. Es esperado; avisa antes de cambiarlo.'],
    ['No aparecen respaldos nuevos en R2', 'Revisa la última ejecución en Actions: secretos faltantes, URL del pooler en `NEON_DIRECT_URL` o workflow desactivado por inactividad.'],
  ], [3600, 5760]),
)

// 14
add(h1('14. Mantenimiento y extensión'),
  h2('14.1 Agregar una función'),
  ...pasos([
    'Si cambian los datos, modifica `schema.prisma` y crea la migración (sección 8.4).',
    'En el backend, agrega o amplía el módulo: DTO con validación, servicio con la regla de negocio y verificación de pertenencia, y ruta en el controlador con `@Roles(...)`.',
    'Escribe la prueba unitaria del servicio (`*.spec.ts`).',
    'En el frontend, agrega la llamada en el store del dominio y la pantalla o componente; si es una ruta nueva, regístrala en `App.jsx` dentro del `RoleGate` correcto.',
    'Agrega o ajusta una prueba e2e en `frontend/tests/e2e` con la API simulada.',
    'Ejecuta lint y pruebas, despliega el backend primero (con sus migraciones) y después el frontend.',
  ]),
  h2('14.2 Tareas periódicas del responsable'),
  ...tabla(['Cuándo', 'Tarea'], [
    ['Inicio de periodo', 'Verificar con administración carreras, grupos, horarios y calendario; revisar que el periodo actual sea el correcto.'],
    ['Fin de periodo', 'Acompañar el cierre de periodo; respaldar la base antes.'],
    ['Semanal', 'Revisar que el respaldo nocturno siga terminando en verde y los errores nuevos en Sentry.'],
    ['Mensual', 'Actualizar dependencias con parches de seguridad (`npm audit`, `npm outdated`) y probar.'],
    ['Semestral', 'Revisar el espacio de la base (los archivos crecen cada semestre) y restaurar un respaldo nocturno en una base de prueba.'],
  ], [2400, 6960]),
)

// Anexo
add(h1('Anexo A. Glosario técnico'),
  ...tabla(['Término', 'Significado'], [
    ['API REST', 'Interfaz HTTP que expone los datos y operaciones del sistema en formato JSON.'],
    ['bytea', 'Tipo de columna de PostgreSQL para guardar datos binarios, como archivos.'],
    ['CORS', 'Mecanismo del navegador que controla qué sitios pueden llamar a la API.'],
    ['Cron', 'Tarea que se ejecuta automáticamente con una frecuencia fija.'],
    ['DTO', 'Objeto que define y valida los datos que recibe una ruta.'],
    ['Guard', 'Componente de NestJS que decide si una petición puede continuar (sesión, rol).'],
    ['JWT', 'Token firmado que identifica la sesión del usuario.'],
    ['Migración', 'Script versionado que cambia la estructura de la base de datos.'],
    ['ORM', 'Capa que traduce entre objetos del código y tablas de la base (Prisma).'],
    ['Pooler', 'Intermediario que reparte conexiones a la base entre muchos clientes.'],
    ['PWA', 'Aplicación web que se instala en el dispositivo y puede recibir avisos.'],
    ['R2', 'Almacenamiento de archivos de Cloudflare, compatible con S3, donde se guardan los respaldos.'],
    ['Sentry', 'Servicio que recibe y agrupa los errores de la API y de la página.'],
    ['Service worker', 'Script del navegador que maneja la caché y los avisos push.'],
    ['SPA', 'Aplicación de una sola página: el navegador cambia de pantalla sin recargar.'],
    ['TOTP', 'Código temporal de un solo uso que genera una app del teléfono; base de la verificación en dos pasos.'],
    ['VAPID', 'Par de claves que identifica al servidor que envía avisos push.'],
  ], [2400, 6960]),
)

// ---------- documento ----------
const encabezado = new Header({ children: [new Paragraph({
  tabStops: [{ type: TabStopType.RIGHT, position: ANCHO }],
  border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: AZUL, space: 4 } },
  children: [img('itsco-logo.png', 30, 30), new TextRun(' '), img('sev-logo.png', 62, 29),
    new TextRun({ text: '\tSICAT · Manual técnico', size: 18, color: GRIS })],
})] })
const gris = (o) => new TextRun({ size: 18, color: GRIS, ...o })
const pie = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
  gris({ text: 'Página ' }), gris({ children: [PageNumber.CURRENT] }), gris({ text: ' de ' }), gris({ children: [PageNumber.TOTAL_PAGES] }),
] })] })
const vacio = () => new Header({ children: [new Paragraph({ children: [] })] })
const pagina = { size: { width: 12240, height: 15840 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } }

const doc = new Document({
  creator: 'SICAT', title: 'Manual técnico de SICAT', description: 'Arquitectura, modelo de datos, seguridad y mantenimiento de SICAT',
  features: { updateFields: !process.env.SIN_ACTUALIZAR },
  styles: {
    default: { document: { run: { font: FUENTE, size: 22 } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FUENTE, size: 34, bold: true, color: AZUL }, paragraph: { spacing: { before: 120, after: 240 }, keepNext: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FUENTE, size: 27, bold: true, color: AZUL }, paragraph: { spacing: { before: 300, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FUENTE, size: 23, bold: true, color: '1C2430' }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: { config: [
    { reference: 'vinetas', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] },
    { reference: 'pasos', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 300 } } } }] },
  ] },
  sections: [
    { properties: { page: pagina }, headers: { default: vacio() }, children: portada },
    { properties: { page: { ...pagina, pageNumbers: { start: 1 } } }, headers: { default: encabezado }, footers: { default: pie }, children: C },
  ],
})

void h3
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(SALIDA, b); console.log('ok', SALIDA) })
