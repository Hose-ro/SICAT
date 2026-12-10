// Genera docs/manual-usuario/Manual-de-usuario-SICAT.docx
const fs = require('fs')
const path = require('path')
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Header, Footer, AlignmentType, HeadingLevel,
  LevelFormat, PageNumber, Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType,
  TableOfContents, PageBreak, VerticalAlign, TabStopType,
} = require('docx')

const RAIZ = '/Users/jose/Documents/8vosemestre/fede/SICAT'
const CAP = path.join(RAIZ, 'docs/manual-usuario/capturas')
const LOGO = path.join(RAIZ, 'frontend/src/logoTec')
const SALIDA = path.join(RAIZ, 'docs/manual-usuario/Manual-de-usuario-SICAT.docx')

const AZUL = '1F3F7A'
const GRIS = '5A6573'
const FUENTE = 'Arial'
const ANCHO = 9360 // carta con márgenes de 1": 6.5"

// ---------- piezas ----------
let figura = 0
let lista = 0

/** Texto con **negritas**. */
function runs(texto, base = {}) {
  return texto.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((t) =>
    t.startsWith('**') ? new TextRun({ ...base, text: t.slice(2, -2), bold: true }) : new TextRun({ ...base, text: t }))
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
function fig(archivo, pie, movil = false) {
  figura += 1
  const datos = fs.readFileSync(path.join(CAP, archivo + '.png'))
  const [w, h] = movil ? [200, 433] : [600, 375]
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 160, after: 60 },
      children: [new ImageRun({ type: 'png', data: datos, transformation: { width: w, height: h },
        altText: { title: pie, description: pie, name: archivo } })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 },
      children: [new TextRun({ text: `Figura ${figura}. `, bold: true, size: 18, color: GRIS }), new TextRun({ text: pie, italics: true, size: 18, color: GRIS })] }),
  ]
}
const borde = { style: BorderStyle.SINGLE, size: 4, color: 'C9D6EA' }
const bordes = { top: borde, bottom: borde, left: borde, right: borde }
function nota(texto, titulo = 'Nota') {
  return [new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [ANCHO],
    rows: [new TableRow({ children: [new TableCell({
      width: { size: ANCHO, type: WidthType.DXA }, borders: bordes,
      shading: { fill: 'EEF3FA', type: ShadingType.CLEAR, color: 'auto' },
      margins: { top: 100, bottom: 100, left: 160, right: 160 },
      children: [new Paragraph({ children: [new TextRun({ text: `${titulo}: `, bold: true, color: AZUL }), ...runs(texto)] })],
    })] })],
  }), new Paragraph({ spacing: { after: 80 }, children: [] })]
}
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
const menu = (filas) => tabla(['Sección del menú', 'Para qué sirve'], filas, [2700, 6660])

// ---------- portada ----------
const img = (f, w, h) => new ImageRun({ type: 'png', data: fs.readFileSync(path.join(LOGO, f)), transformation: { width: w, height: h }, altText: { title: f, description: f, name: f } })
const portada = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 400, after: 600 }, children: [img('itsco-logo.png', 110, 110), new TextRun('          '), img('sev-logo.png', 200, 95)] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [new TextRun({ text: 'INSTITUTO TECNOLÓGICO SUPERIOR DE COSAMALOAPAN', bold: true, size: 26 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 1400 }, children: [new TextRun({ text: 'Ingeniería en Sistemas Computacionales', size: 22, color: GRIS })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text: 'MANUAL DE USUARIO', bold: true, size: 52, color: AZUL })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [new TextRun({ text: 'SICAT', bold: true, size: 36 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 1800 }, children: [new TextRun({ text: 'Sistema de Control de Asistencias y Tareas', size: 28 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 80 }, children: [new TextRun({ text: 'Para alumnos, docentes, jefes de carrera y administración escolar', size: 22, color: GRIS })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 80 }, children: [new TextRun({ text: 'Versión 1.1 · Diciembre de 2026', size: 22, color: GRIS })] }),
]

// ---------- contenido ----------
const C = []
const add = (...xs) => xs.flat().forEach((x) => C.push(x))

add(new Paragraph({ spacing: { before: 120, after: 240 }, children: [new TextRun({ text: 'Contenido', bold: true, size: 34, color: AZUL })] }), new TableOfContents('Contenido', { hyperlink: true, headingStyleRange: '1-2' }))

// 1
add(h1('1. Introducción'),
  p('SICAT (Sistema de Control de Asistencias y Tareas) es una aplicación web para llevar en un solo lugar la asistencia, las tareas y las calificaciones de cada materia, y para que la jefatura de carrera y la administración escolar den seguimiento al semestre.'),
  p('Lo que registra el docente aparece al momento en el panel del alumno, y la jefatura ve el avance de su carrera con esos mismos datos. No hace falta pasar información de un sistema a otro.'),
  h2('1.1 Objetivo del manual'),
  p('Este manual explica, paso a paso, cómo usar SICAT según tu perfil. Cada capítulo describe las pantallas que verás y las tareas que harás con más frecuencia.'),
  h2('1.2 Perfiles de usuario'),
  tabla(['Perfil', 'Qué hace en SICAT', 'Capítulo'], [
    ['Alumno', 'Consulta sus clases, entrega tareas, registra su asistencia con código, revisa calificaciones, justifica faltas y evalúa a sus docentes.', '4'],
    ['Docente', 'Prepara sus grupos, pasa lista, deja y califica tareas, captura calificaciones por unidad, cierra el curso y, si es tutor, da seguimiento a su grupo.', '5'],
    ['Jefe de carrera', 'Supervisa la carrera: clases del día, alumnos en riesgo, pendientes de los docentes, tutorías, reuniones de academia, evaluación docente e informes.', '6'],
    ['Administración', 'Prepara el periodo: usuarios, grupos, horarios, calendario escolar, catálogos y cierre de periodo.', '7'],
  ], [1800, 6260, 1300]),
  p('Los capítulos 2 y 3 aplican a todos los perfiles. El capítulo 8 reúne preguntas frecuentes y el 9 un glosario de términos.'),
  h2('1.3 Convenciones'),
  ...vinetas([
    'Los nombres de botones, menús y secciones se escriben entre comillas angulares, por ejemplo «Pasar lista».',
    'Una ruta de menú se escribe con el signo ›, por ejemplo Calificaciones › Cierre de curso.',
    'Los cuadros marcados como **Nota** o **Importante** contienen avisos que conviene leer antes de seguir.',
    'Las capturas de pantalla usan datos ficticios de prueba; los nombres de personas no corresponden a alumnos ni docentes reales.',
  ]),
)

// 2
add(h1('2. Requisitos y acceso'),
  h2('2.1 Qué necesitas'),
  ...vinetas([
    'Una computadora, tableta o celular con conexión a internet.',
    'Un navegador actualizado: Google Chrome, Microsoft Edge, Safari o Firefox.',
    'Tus datos de acceso. Los alumnos entran con su número de control y la contraseña que eligen al activar su cuenta (sección 2.3); el personal, con el usuario o correo y la contraseña que le asigna administración. Administración y jefatura necesitan además una app de autenticación en el celular (sección 2.6).',
  ]),
  p('SICAT está en **sicatapp.com**. Funciona igual en computadora y en celular: en pantallas pequeñas el menú se abre con el botón de las tres líneas y aparece una barra de accesos en la parte inferior.'),
  h2('2.2 Iniciar sesión'),
  ...pasos([
    'Abre **sicatapp.com** en tu navegador.',
    'En «Usuario» escribe tu número de control (alumnos) o tu usuario o correo (personal).',
    'Escribe tu contraseña. Puedes tocar el ícono del ojo para ver lo que escribiste.',
    'Presiona «Iniciar sesión». SICAT abre tu pantalla de Inicio.',
  ]),
  ...fig('general-login', 'Pantalla de inicio de sesión.'),
  h2('2.3 Activar tu cuenta (primer ingreso)'),
  p('Esta sección es para **alumnos**. La primera vez que entras necesitas un **código de activación**, que te entrega tu docente o administración, en persona o por correo. El personal no activa su cuenta: recibe su usuario y contraseña de administración.'),
  ...pasos([
    'En la pantalla de inicio de sesión toca «Activa tu cuenta con tu código».',
    'Escribe tu número de control y el código de activación tal como te lo dieron.',
    'Elige una contraseña nueva de al menos 8 caracteres y escríbela otra vez para confirmarla.',
    'Lee el aviso de privacidad y marca la casilla «He leído y acepto el aviso de privacidad».',
    'Presiona «Activar mi cuenta». A partir de ahí entras con tu número de control y la contraseña que elegiste.',
  ]),
  ...fig('general-activar', 'Activación de la cuenta con el código de activación.'),
  ...nota('el código de activación sólo sirve una vez. Si lo pierdes, pide uno nuevo a tu docente o a administración.'),
  h2('2.4 Si olvidaste tu contraseña'),
  p('Por seguridad, la contraseña no se recupera por correo. Haz lo siguiente según tu perfil:'),
  ...vinetas([
    '**Alumno:** pide a administración un código de acceso nuevo y vuelve a activar tu cuenta (sección 2.3).',
    '**Docente, jefe de carrera o administración:** pide a administración que te asigne una contraseña nueva desde «Usuarios y accesos».',
    '**Perdiste el celular con la app de autenticación:** entra con uno de tus códigos de recuperación o pide a administración que use «Restablecer dos pasos» (sección 2.6).',
  ]),
  h2('2.5 Instalar SICAT en el celular'),
  p('SICAT se puede instalar como aplicación, sin pasar por una tienda de aplicaciones. En Chrome o Edge para Android, el navegador ofrece «Instalar aplicación» o SICAT muestra un aviso para instalarla. En iPhone, abre SICAT en Safari, toca «Compartir» y luego «Agregar a pantalla de inicio». El ícono queda junto a tus otras aplicaciones.'),
  h2('2.6 Verificación en dos pasos (administración y jefatura)'),
  p('Las cuentas de **administración** y de **jefe de carrera** piden un segundo paso al entrar: además de la contraseña, un código de 6 dígitos que genera una app de autenticación en tu celular (Google Authenticator, Microsoft Authenticator u otra). Así, aunque alguien conozca tu contraseña, no puede entrar sin tu teléfono. Alumnos y docentes no usan este paso.'),
  h3('Configurarla la primera vez'),
  ...pasos([
    'Instala una app de autenticación en tu celular.',
    'Inicia sesión con tu usuario y contraseña. SICAT muestra la pantalla «Verificación en dos pasos» con un código QR.',
    'En la app, agrega una cuenta y escanea el código QR. Si estás en el celular, usa «Abrir en la app de autenticación»; si no puedes escanear, escribe la clave que aparece debajo.',
    'Escribe en «Código de verificación» los 6 dígitos que muestra la app y presiona «Activar y entrar».',
    'SICAT te muestra tus **códigos de recuperación**. Descárgalos con «Descargar los códigos» o anótalos, marca «Ya los guardé en un lugar seguro» y presiona «Continuar».',
  ]),
  ...fig('general-dos-pasos', 'Configuración de la verificación en dos pasos.'),
  h3('Las siguientes veces'),
  p('Después de tu contraseña, SICAT pide el código de 6 dígitos que muestra la app en ese momento. El código cambia cada 30 segundos.'),
  ...nota('guarda los códigos de recuperación fuera del teléfono. Si lo pierdes, cada código te deja entrar una sola vez; sin ellos, sólo administración puede restablecer tu acceso.', 'Importante'),
)

// 3
add(h1('3. Elementos comunes de la interfaz'),
  p('Todas las pantallas comparten la misma estructura: el **menú lateral** a la izquierda y el contenido a la derecha. Lo que cambia entre perfiles son las secciones del menú.'),
  ...fig('alumno-inicio', 'Estructura general: menú lateral, campana de notificaciones y contenido.'),
  h2('3.1 Menú lateral'),
  ...vinetas([
    '**Buscar:** el cuadro de arriba filtra las secciones del menú mientras escribes.',
    '**Secciones:** cambian según tu perfil y se describen en cada capítulo. La sección donde estás aparece resaltada.',
    '**Botón de tres líneas:** contrae el menú para dejar más espacio, o lo abre en el celular.',
    '**Modo oscuro:** cambia los colores de la pantalla a tonos oscuros.',
    '**Tu nombre:** abre «Mi perfil». El ícono de la flecha junto a él cierra la sesión.',
    '**Cómo funciona SICAT:** vuelve a mostrar las diapositivas de bienvenida de tu perfil.',
    '**Video tutoriales:** videos con narración y subtítulos de cada módulo de tu perfil; puedes ver el tutorial completo o sólo la parte que necesitas.',
    '**Cambiar contraseña:** pide tu contraseña actual y la nueva.',
  ]),
  h2('3.2 Diapositivas «Cómo funciona SICAT»'),
  p('La primera vez que entras, SICAT muestra unas diapositivas que explican para qué sirve cada sección y qué hacer primero. Puedes avanzar con «Siguiente», saltarlas con «Saltar» y verlas otra vez cuando quieras desde el pie del menú.'),
  ...fig('general-como-funciona', 'Diapositivas de bienvenida «Cómo funciona SICAT».'),
  h2('3.3 Notificaciones'),
  p('La campana de la esquina superior derecha muestra cuántos avisos tienes sin leer: tareas nuevas, calificaciones, respuestas a justificantes, avisos del docente y cambios de horario. Al tocarla ves los más recientes; desde ahí puedes abrir el historial completo.'),
  p('En el historial puedes filtrar por «Todas» o «No leídas», marcar cada aviso como leído, borrarlo o usar «Marcar todas leídas».'),
  ...fig('alumno-notificaciones', 'Historial de notificaciones.'),
  h2('3.4 Mi perfil'),
  ...pasos([
    'Toca tu nombre al pie del menú.',
    'En «Foto de perfil» presiona «Elegir foto» y selecciona una imagen JPG, PNG o WebP de hasta 15 MB. La ven tus docentes y la escuela; no tus compañeros.',
    'En «Tus datos» corrige tu nombre, correo o teléfono (10 dígitos, sin espacios).',
    'Presiona «Guardar cambios».',
  ]),
  ...nota('si cambias tu correo, se cerrará tu sesión y tendrás que entrar de nuevo.'),
  ...fig('alumno-perfil', 'Mi perfil: foto y datos de contacto.'),
  h2('3.5 Uso en el celular'),
  p('En pantallas pequeñas aparece una **barra inferior** con los accesos más usados de tu perfil (por ejemplo Inicio, Materias, Tareas y Horario para el alumno, o Inicio, Pasar lista y Tareas para el docente). El botón «Más» abre el menú completo.'),
  ...fig('movil-alumno-inicio', 'Inicio del alumno en un celular, con la barra inferior.', true),
)

// 4 ALUMNO
add(h1('4. Manual del alumno'),
  p('Como alumno, en SICAT ves tus clases, tus tareas, tu asistencia y tus calificaciones. Lo que registra tu docente aparece aquí en cuanto lo guarda.'),
  h2('4.1 Tu menú'),
  ...menu([
    ['Inicio', 'Lo que tienes por hacer, tus clases de hoy, alertas de asistencia y avisos de tus docentes.'],
    ['Mis materias', 'Una tarjeta por materia con tu asistencia, tareas pendientes y próxima clase.'],
    ['Tareas', 'Todas tus tareas, con su fecha de entrega y su estado.'],
    ['Calificaciones', 'Tus calificaciones por unidad y la calificación final de cada curso cerrado.'],
    ['Horario', 'Tus clases de la semana con salón y hora, y los próximos días sin clases.'],
    ['Historial académico', 'Las calificaciones de periodos ya cerrados, descargable en PDF.'],
  ]),
  h2('4.2 Inicio'),
  p('Inicio muestra la fecha y un resumen de tus pendientes. Si una clase está en curso aparece arriba, con el docente y el salón. Debajo están:'),
  ...vinetas([
    '**Clases de hoy:** hora, materia y salón de cada clase. «Ver la semana» abre tu horario.',
    '**Alertas de asistencia:** materias donde vas en riesgo por faltas y retardos, y cuántas asistencias seguidas necesitas para salir del riesgo.',
    '**Por hacer:** tareas pendientes, atrasadas o devueltas para corregir, con el botón para entregarlas.',
    '**Avisos:** mensajes de tus docentes. Los marcados «Sólo para ti» los recibiste únicamente tú.',
    '**Evaluación docente:** mientras tu carrera la tiene abierta, un aviso indica cuántas materias te faltan por evaluar (sección 4.10).',
  ]),
  ...fig('alumno-inicio', 'Inicio del alumno.'),
  p('En la tarjeta de avisos está «Activar avisos». Si lo activas, el navegador te avisa cuando empieza tu clase o cuando llega una tarea nueva, aunque no tengas SICAT abierto.'),
  h2('4.3 Registrar tu asistencia con código'),
  p('Algunos docentes pasan lista con un **código de 4 dígitos** que dictan o proyectan en clase. Cuando el docente lo abre, en tu Inicio aparece «Registrar asistencia».'),
  ...pasos([
    'Si tienes más de una clase activa, elige la clase.',
    'Escribe el código que dicta tu docente en «Código que dicta tu docente».',
    'Presiona «Registrar asistencia». La confirmación queda en pantalla y tu docente te ve marcado en su lista.',
  ]),
  ...nota('el código cambia en cada clase y sólo vale unos minutos. Si escribes un código equivocado, SICAT te lo indica y puedes volver a intentarlo.'),
  h2('4.4 Mis materias'),
  p('Cada tarjeta muestra sólo lo importante de una materia: docente y clave, tu próxima clase, tu porcentaje de asistencia y si tienes pendientes. Arriba ves tu asistencia general. Si vas en riesgo por faltas y retardos, la tarjeta lo indica.'),
  ...fig('alumno-materias', 'Mis materias.'),
  p('Al abrir una materia ves arriba la clase en curso y los avisos del docente, y abajo tres pestañas: **Asistencias**, **Tareas** y **Calificaciones**.'),
  ...fig('alumno-materia-detalle', 'Detalle de una materia del alumno.'),
  h2('4.5 Justificar una falta'),
  ...pasos([
    'Entra a Mis materias y abre la materia.',
    'En la pestaña «Asistencias» busca la falta. Puedes filtrar con «Faltas y retardos».',
    'Presiona «Justificar» junto a esa falta.',
    'Escribe el motivo y adjunta el comprobante (por ejemplo, una constancia médica en PDF o una foto).',
    'Presiona «Enviar a mi docente». La falta queda «En revisión».',
  ]),
  p('Tu docente acepta o rechaza el justificante y SICAT te avisa. Si lo acepta, la falta cambia a justificada. Si no lo acepta, verás el motivo y podrás usar «Enviar otro».'),
  ...nota('mientras el justificante está en revisión, la falta sigue contando como falta.', 'Importante'),
  h2('4.6 Tareas'),
  p('En Tareas están todas tus actividades, separadas en «Por hacer», «Entregadas» y «Terminadas». Puedes filtrar por materia. Cada tarea muestra su estado: Por entregar, Atrasada, Para corregir o calificada.'),
  p('Con «Agregar a mi calendario» creas un enlace privado que pones una sola vez en la app de calendario de tu celular; ahí aparecen tus clases y las fechas límite de tus tareas, y se actualizan solas. No compartas ese enlace: quien lo tenga puede ver tu horario.'),
  ...fig('alumno-tareas', 'Lista de tareas del alumno.'),
  h3('Entregar una tarea'),
  ...pasos([
    'Abre la tarea y lee las instrucciones, la unidad y la fecha límite.',
    'Si el docente dejó material de apoyo, descárgalo desde «Material de apoyo del docente».',
    'En «Entregar tarea» toca «Agregar archivos» y elige tus archivos (PDF, Word o imagen, de hasta 15 MB cada uno).',
    'Si quieres, escribe un comentario para tu docente.',
    'Presiona «Enviar entrega». En «Tu entrega» verás la fecha y el estado.',
  ]),
  ...fig('alumno-tarea-detalle', 'Detalle de una tarea y formulario de entrega.'),
  p('Si te equivocaste y la tarea sigue abierta, ábrela otra vez y actualiza tu entrega. Las tareas que se califican en clase («En clase») no piden archivo: tu docente captura la calificación directamente.'),
  h2('4.7 Calificaciones'),
  p('Muestra, por materia, la calificación de cada unidad con su estado (**Aprobado** si es 70 o más, **Reprobado** o **Sin calificar**), cuántas tareas se calificaron y tu porcentaje de asistencia. Si el docente agregó puntos extra o una observación, también aparecen. Cuando el docente cierra el curso, se muestra la calificación final.'),
  ...fig('alumno-calificaciones', 'Calificaciones por unidad del alumno.'),
  h2('4.8 Horario'),
  p('Tu horario semanal muestra cada clase con materia, grupo y salón. Debajo aparecen los próximos días sin clases, ya sea de una materia o de toda la escuela.'),
  ...vinetas([
    '«Agregar a mi calendario» suscribe tu horario y las fechas límite de tus tareas al calendario de tu celular o de Google.',
    '«Descargar PDF» guarda el horario para imprimirlo.',
  ]),
  ...fig('alumno-horario', 'Horario semanal del alumno.'),
  h2('4.9 Historial académico'),
  p('Cuando administración cierra un periodo, sus calificaciones finales pasan a tu Historial académico. Ahí puedes consultarlas por periodo y descargarlas en PDF con el formato institucional. Mientras no haya periodos cerrados, la sección aparece vacía.'),
  h2('4.10 Evaluación docente'),
  p('Al final del semestre, si tu carrera la activa, evalúas a cada docente de tus materias. La evaluación es **anónima**: tu docente nunca sabe quién respondió, y la jefatura sólo ve promedios por materia cuando hay al menos tres respuestas.'),
  ...fig('alumno-inicio-evaluacion', 'Aviso de la evaluación docente en el Inicio del alumno.'),
  ...pasos([
    'En Inicio presiona el aviso «Evaluación docente». Verás tus materias y las fechas en que está abierta.',
    'Presiona «Evaluar» en una materia.',
    'Responde cada pregunta del 1 al 5 (1 es totalmente en desacuerdo y 5 totalmente de acuerdo).',
    'Presiona «Enviar evaluación». La materia queda marcada como «Evaluada».',
  ]),
  ...fig('alumno-evaluacion', 'Formulario de la evaluación docente.'),
  ...nota('una vez enviada, la evaluación de esa materia ya no se puede cambiar.'),
)

// 5 DOCENTE
add(h1('5. Manual del docente'),
  p('Como docente, en SICAT llevas tus listas de asistencia, tareas y calificaciones. Tus alumnos ven en su panel lo mismo que tú registras.'),
  h2('5.1 Tu menú'),
  ...menu([
    ['Inicio', 'Tus clases de hoy, reuniones, lo que requiere tu atención y accesos rápidos.'],
    ['Materias', 'Tus materias y el detalle de cada una: resumen, avisos, unidades y temario, alumnos y actividad.'],
    ['Asistencias', 'Las clases de hoy para pasar lista, las listas atrasadas, el historial y los reportes.'],
    ['Tareas', 'Crear actividades, ver entregas y calificarlas.'],
    ['Calificaciones', 'Criterios de evaluación, captura por unidad y cierre de curso.'],
    ['Mis grupos', 'Tus grupos, sus listas de alumnos y los códigos de activación.'],
    ['Horario', 'Tus horas de clase, el periodo escolar y el calendario de clases.'],
    ['Periodos anteriores', 'Consulta de periodos ya cerrados.'],
    ['Alumnos en riesgo', 'Alumnos con calificación reprobatoria, muchas faltas o tareas sin entregar.'],
    ['Justificantes', 'Justificantes de faltas enviados por tus alumnos.'],
    ['Reuniones', 'Reuniones de academia a las que te convocaron.'],
  ]),
  h2('5.2 Inicio'),
  p('Inicio reúne lo del día:'),
  ...vinetas([
    '**Clases de hoy:** tus clases con su hora y su estado. Desde aquí pasas lista.',
    '**Reuniones de academia:** la próxima reunión y las clases que quedan sin clase por ella.',
    '**Requiere tu atención:** alumnos en riesgo, entregas sin calificar, listas sin pasar y justificantes por revisar. Cada renglón lleva a donde se resuelve.',
    '**Acciones rápidas:** Pasar lista, Nueva tarea, Capturar calificaciones, Programar clase y Reporte parcial.',
    '**Mis materias:** cada materia con su grupo, su unidad en curso y su riesgo.',
  ]),
  ...fig('docente-inicio', 'Inicio del docente.'),
  h2('5.3 Preparar tu curso (al inicio del semestre)'),
  p('Se hace una sola vez por semestre. Mientras falte algún paso, Inicio muestra una guía de «Primeros pasos».'),
  h3('Paso 1. Agregar tu grupo'),
  ...pasos([
    'Entra a «Mis grupos» y presiona «Agregar grupo».',
    'Busca tu grupo (por ejemplo 3A) y presiona agregar. Si no aparece, pide a administración que lo dé de alta.',
    'El grupo aparece como tarjeta con su carrera, periodo, número de alumnos y alumnos sin activar.',
  ]),
  ...fig('docente-grupos', 'Mis grupos.'),
  h3('Paso 2. Cargar la lista de alumnos'),
  p('En la tarjeta del grupo presiona «Agregar alumnos». Tienes tres opciones:'),
  ...vinetas([
    '**Crear uno nuevo:** escribe nombre completo y número de control (sólo letras y números, sin espacios). El correo y el teléfono son opcionales.',
    '**Alumno de otro grupo:** busca por nombre o número de control a un alumno que ya existe en SICAT.',
    '**Importar lista (Excel):** sube un archivo .xlsx, .xls o CSV con el nombre y el número de control de cada alumno. SICAT muestra «Revisa los cambios antes de importar» para que confirmes antes de guardar.',
  ]),
  h3('Paso 3. Entregar los códigos de activación'),
  p('Cada alumno nuevo recibe un código de activación. Puedes elegir «Se lo entrego en persona» o enviarlo a su correo, si lo capturaste. Los códigos pendientes se pueden consultar o descargar en PDF desde «Ver alumnos» para repartirlos en clase. La tarjeta del grupo indica cuántos alumnos faltan por activar su cuenta.'),
  h3('Paso 4. Elegir tus materias y horas'),
  ...pasos([
    'Entra a «Horario» y presiona «Editar mi horario».',
    'Agrega cada materia con su grupo, días, hora de inicio y fin, y aula.',
    'SICAT revisa los choques con otras clases, aulas y grupos antes de guardar.',
  ]),
  p('En Horario también ves el **periodo escolar** (fechas de inicio y fin y cuántos días faltan) y el calendario de clases, donde puedes marcar los días sin actividades. Con «Agregar a mi calendario» y «Descargar PDF» llevas tu horario al celular o lo imprimes.'),
  ...fig('docente-horario', 'Horario del docente.'),
  h2('5.4 Pasar lista'),
  p('La forma más rápida es desde Inicio o desde «Asistencias», pestaña «Hoy». Ahí aparece cada clase del día con su estado (Próxima, En curso o Finalizada).'),
  ...fig('docente-asistencias', 'Asistencias › Hoy: clases del día.'),
  ...pasos([
    'Presiona «Iniciar y pasar lista» en la clase. Se abre la lista con todos los alumnos del grupo.',
    'Marca a cada alumno: **Asistencia**, **Retardo**, **Falta** o **Justificado**. Si tocas otra vez el estado marcado, se quita.',
    'Usa «Marcar a los demás presentes» para poner asistencia a todos los que aún no tienen marca.',
    'Si un alumno participa, toca «+1» junto a su nombre. La participación se guarda al momento.',
    'Revisa el contador de abajo (A, R, F, J y cuántos faltan por marcar) y presiona «Finalizar clase».',
  ]),
  ...fig('docente-pasar-lista', 'Lista de asistencia de una clase.'),
  p('En computadora puedes usar el teclado: **A** asistencia, **R** retardo, **F** falta y **J** justificado marcan al alumno resaltado y pasan al siguiente; las flechas ↑ ↓ cambian de alumno.'),
  h3('Pase con código'),
  p('Con «Abrir pase con código», SICAT genera un código de 4 dígitos que dictas o proyectas en el salón. Cada alumno lo escribe en su celular y queda marcado «con código». La pantalla muestra cuánto falta para que cierre y cuántos alumnos se han registrado; puedes darle «+1 minuto» o «Cerrar código». Al cerrar, SICAT te muestra a quién falta marcar para que lo hagas a mano.'),
  ...fig('docente-pase-codigo', 'Pase de lista con código de 4 dígitos.'),
  ...nota('si se va el internet mientras pasas lista, la lista se guarda en tu dispositivo y se envía sola al volver la conexión. Si cierras la pantalla con cambios sin guardar, SICAT te pide confirmación y los recupera la próxima vez que la abras.'),
  h3('Corregir o recuperar listas'),
  ...vinetas([
    '«Editar lista de asistencia» en una clase finalizada permite corregir marcas.',
    '«Asistencias atrasadas» muestra las clases de tu horario que quedaron sin lista para capturarlas después.',
    '«Finalizar Unidad» cierra la unidad en curso y abre la siguiente.',
  ]),
  ...fig('movil-docente-pasar-lista', 'Pasar lista desde el celular.', true),
  h3('Historial y reportes de asistencia'),
  p('En Asistencias › «Historial y reportes» eliges materia, grupo y unidad para consultar las listas pasadas y descargar el reporte de asistencia (acumulado, por sesión o en calendario) en PDF o Excel, con el formato institucional.'),
  h2('5.5 Tareas'),
  p('La pantalla Tareas se organiza por materia y grupo, y dentro de cada uno por **unidad**. Cada actividad muestra su fecha límite, cuántos alumnos entregaron y cuántas entregas faltan por calificar.'),
  ...fig('docente-tareas', 'Tareas del docente agrupadas por unidad.'),
  h3('Crear una actividad'),
  ...pasos([
    'Presiona «Nueva actividad».',
    'Escribe el título y las instrucciones (qué hacer, cómo se evalúa y qué entregar).',
    'Elige materia, grupo y, si quieres, la unidad.',
    'En «¿Cómo se entrega?» elige si el alumno sube un archivo o si la actividad se califica en clase, y el tipo de evaluación.',
    'Define la fecha y hora límite. Puedes quitarla para que quede abierta, o activar «Permitir reenvío» para que el alumno vuelva a entregar después del límite.',
    'Adjunta material de apoyo si lo necesitas.',
    'Presiona «Publicar» para que el grupo la vea, o «Guardar borrador» para terminarla después (el borrador sólo lo ves tú).',
  ]),
  ...fig('docente-tarea-nueva', 'Formulario de nueva actividad.'),
  h3('Calificar entregas'),
  ...pasos([
    'En la actividad presiona «Calificar» (el número indica las entregas pendientes).',
    'Abre cada entrega, revisa los archivos y escribe la calificación y un comentario.',
    'Si hace falta corregir, devuélvela: el alumno la verá «Para corregir».',
  ]),
  p('Otras opciones: «Importar tareas» copia actividades de otro grupo o periodo, «Reporte» descarga el concentrado de entregas, y el menú de cada tarea permite compartirla al grupo de WhatsApp con su PDF o Word.'),
  h2('5.6 Calificaciones'),
  p('En Calificaciones eliges **materia, grupo y unidad** y revisas los **criterios de evaluación** (por ejemplo tareas, exámenes y participación con sus porcentajes) antes de capturar. Cada grupo tiene sus propios criterios.'),
  ...vinetas([
    'La calificación aprobatoria es **70**. SICAT marca a cada alumno como aprobado, reprobado o sin calificar.',
    'La columna **Extra** suma puntos adicionales; la calificación final no pasa de 100.',
    '«Excel» y «PDF» descargan la captura de la unidad.',
    '«Historial de cambios» muestra cada alta, corrección o borrado de calificaciones y asistencias de un alumno (sección 5.14).',
  ]),
  ...fig('docente-calificaciones', 'Calificaciones: contexto de captura y criterios.'),
  h2('5.7 Cierre de curso'),
  p('Al final del semestre, en Calificaciones › «Cierre de curso», eliges materia y grupo. SICAT muestra:'),
  ...vinetas([
    '**Estado del curso:** cuántos alumnos acreditan, cuántos no y el promedio del grupo.',
    '**Segunda oportunidad:** los alumnos que no alcanzaron una unidad en primera oportunidad. Captura su calificación o márcalos como reprobados.',
    '**Concentrado:** la calificación final de cada alumno. Es el promedio de las unidades si todas están alcanzadas; si alguna no lo está, el curso queda NA.',
  ]),
  ...pasos([
    'Captura todas las segundas oportunidades pendientes.',
    'Cuando aparezca «Todo está calificado: ya puedes cerrar el curso», presiona «Cerrar curso».',
    'Descarga el concentrado en Excel o PDF.',
  ]),
  ...fig('docente-cierre', 'Cierre de curso.'),
  ...nota('mientras el curso está abierto, las descargas son preliminares y no sustituyen el acta oficial.'),
  h2('5.8 Materias, avisos y temario'),
  p('En Materias ves cada materia con su clave, grupo, horario y número de alumnos. Al abrir una materia aparecen accesos a Asistencias, Tareas, Calificaciones y Cierre de curso, y las pestañas:'),
  ...vinetas([
    '**Resumen:** alumnos inscritos, unidades, clases registradas, asistencia y unidad en curso.',
    '**Avisos:** mensajes para todo el grupo o para un alumno. Puedes fijarlos y compartirlos por WhatsApp.',
    '**Unidades y temario:** los temas de cada unidad. Al finalizar una clase, SICAT te pide marcar los temas vistos (bitácora).',
    '**Alumnos:** la lista del grupo; con «Editar lista» corriges datos como el sexo del alumno.',
    '**Actividad:** clases y tareas recientes.',
  ]),
  ...fig('docente-materias', 'Materias del docente.'),
  h2('5.9 Alumnos en riesgo'),
  p('Muestra a los alumnos que tienen al menos una señal de riesgo: **calificación reprobatoria**, **faltas y retardos** de 30 % o más, o **tareas vencidas sin entregar** de 30 % o más. Cada alumno indica la unidad y el dato que lo pone en riesgo.'),
  p('Con «Enviar aviso» le mandas un mensaje sólo a ese alumno; SICAT registra la fecha («Avisado el…») y cambia el botón a «Avisar de nuevo».'),
  ...fig('docente-riesgo', 'Alumnos en riesgo.'),
  h2('5.10 Justificantes'),
  p('Aquí llegan los justificantes que envían tus alumnos, con el motivo, la clase y el comprobante («Ver comprobante»). Presiona «Aceptar» para cambiar la falta a justificada, o «No aceptar» y escribe el motivo. Los ya atendidos quedan en la pestaña «Revisados».'),
  ...fig('docente-justificantes', 'Justificantes por revisar.'),
  h2('5.11 Reuniones de academia'),
  p('Muestra las reuniones a las que te convocó la jefatura, con fecha, horario y lugar. Si una reunión se cruza con una de tus clases, esa clase queda **sin clase** de forma automática: no hace falta pasar lista y no cuenta para la calificación. Puedes:'),
  ...vinetas([
    'Dejar marcada la casilla «Avisar a mis alumnos» para que reciban el aviso.',
    'Presionar «Sí daré la clase» si sí vas a darla; entonces podrás pasar lista desde Asistencias.',
    'Usar «Agregar a mi calendario» y, cuando esté disponible, consultar el acta.',
  ]),
  ...fig('docente-reuniones', 'Reuniones de academia del docente.'),
  h2('5.12 Reporte parcial del semestre'),
  p('Desde Inicio › Acciones rápidas › «Reporte parcial» consultas el avance por materia y grupo y lo descargas en PDF o Excel con el formato del SGI de la institución.'),
  h2('5.13 Tutoría de grupo'),
  p('Si la jefatura te nombra **tutor** de un grupo, en «Mis grupos» aparece la sección «Tutoría» con ese grupo y su número de sesiones. Al abrirlo ves a los alumnos del grupo que están en riesgo, con el motivo y las materias, y si ya tuvieron una sesión de tutoría contigo.'),
  h3('Registrar una sesión'),
  ...pasos([
    'En «Registrar sesión» escribe la fecha y el tema.',
    'Si quieres, anota los acuerdos y notas.',
    'Marca a los alumnos que atendiste. Si no marcas a nadie, la sesión cuenta para todo el grupo.',
    'Presiona «Registrar sesión». Queda en la bitácora, que también consulta la jefatura.',
  ]),
  ...fig('docente-tutoria', 'Tutoría del grupo: alumnos en riesgo y bitácora de sesiones.'),
  h2('5.14 Historial de cambios'),
  p('SICAT registra cada alta, corrección o borrado de calificaciones, puntos extra, asistencias y justificantes. En Calificaciones, y en Asistencias › «Historial y reportes», el botón «Historial de cambios» te deja elegir a un alumno de la materia y ver qué cambió: el valor anterior, el nuevo, quién lo hizo, cuándo y el motivo, si se escribió. Puedes descargarlo en PDF o Excel.'),
  ...fig('docente-historial-cambios', 'Historial de cambios de un alumno.'),
  ...nota('el historial se conserva aunque después se borre la calificación o la asistencia. El alumno no lo ve; la jefatura lo consulta en el expediente del alumno.'),
  h2('5.15 Evaluación docente'),
  p('Al final del semestre, si tu carrera la activa, tus alumnos te evalúan de forma anónima. La jefatura sólo ve promedios por materia cuando hay al menos tres respuestas, para que nadie pueda saber quién respondió qué.'),
)

// 6 JEFE
add(h1('6. Manual del jefe de carrera'),
  p('Como jefe de carrera supervisas tu carrera con lo que registran los docentes: asistencia, calificaciones, entregas y alumnos en riesgo. SICAT no reemplaza la conversación con ellos; te dice con quién conviene tenerla.'),
  h2('6.1 Tu menú'),
  ...menu([
    ['Inicio', 'Las clases de hoy, quién está en clase ahora, la próxima reunión, los alumnos en riesgo y lo pendiente de cada docente.'],
    ['Pendientes y seguimiento', 'Lo que falta atender y las observaciones que anotaste.'],
    ['Horarios', 'El horario de cada grupo de la carrera, por día o por semana.'],
    ['Grupos y alumnos', 'Avance y riesgo de cada grupo; búsqueda de alumnos.'],
    ['Docentes', 'Carga y registro de listas de cada docente.'],
    ['Materias', 'Oferta del periodo y retícula de la carrera.'],
    ['Periodos anteriores', 'Consulta de periodos cerrados.'],
    ['Reuniones', 'Programar juntas de academia y guardar sus actas.'],
    ['Informes', 'El resumen del periodo en PDF o Excel, los concentrados por grupo y la evaluación docente.'],
  ]),
  p('Tu cuenta usa verificación en dos pasos al entrar (sección 2.6).'),
  p('Arriba de cada pantalla está la **barra de contexto**: el nombre de la carrera, el selector de periodo (por ejemplo «Ago–Dic 2026 (actual)»), la hora de los datos y el botón «Actualizar».'),
  h2('6.2 Inicio'),
  ...vinetas([
    '**Clases de hoy:** cada clase con su docente, grupo y aula, y si ya tiene lista («Lista completa») o no («Sin captura»).',
    '**En clase ahora:** qué docentes están dando clase según el horario.',
    '**Próxima reunión** de academia, con acceso a «Ver reuniones».',
    '**Alumnos en riesgo:** alumnos de la carrera con calificación reprobatoria, faltas y retardos de 30 % o más, o tareas vencidas sin entregar de 30 % o más.',
    '**Pendientes por docente**, con el botón «Anotar observación».',
  ]),
  ...fig('jefe-inicio', 'Inicio del jefe de carrera.'),
  h2('6.3 Pendientes y seguimiento'),
  p('La pestaña «Por atender» agrupa lo pendiente por tipo: listas de asistencia sin captura, calificaciones pendientes, alumnos en riesgo, entregas, unidades atrasadas y materias sin docente u horario. Puedes filtrar por tipo, docente y grupo.'),
  ...pasos([
    'Elige un pendiente y presiona «Anotar».',
    'Escribe el acuerdo o la observación (por ejemplo, lo que platicaste con el docente).',
    'Guarda. La observación queda con tu nombre y la fecha en la pestaña «Observaciones registradas», donde puedes darle seguimiento y cerrarla.',
  ]),
  ...fig('jefe-pendientes', 'Pendientes y seguimiento.'),
  h2('6.4 Horarios'),
  p('Muestra las clases de la carrera en vista «Día» o «Semana», con filtros por modalidad (Escolarizado o Mixto), semestre, grupo y docente. Cada bloque indica materia, docente, aula y el estado de la lista. Con «Solo incidencias» ves únicamente las clases con problemas, como choques de aula o listas sin capturar. Arriba se avisa de los grupos sin horario.'),
  ...fig('jefe-horarios', 'Horarios de la carrera.'),
  h2('6.5 Grupos y alumnos'),
  p('Los grupos aparecen por semestre, con su número de alumnos, cuántos están en riesgo y lo que tienen pendiente. Puedes buscar un alumno o un grupo y filtrar por modalidad o por «Con alumnos en riesgo». Al abrir un grupo ves sus alumnos, el avance por unidad y el expediente de cada alumno. La búsqueda también encuentra a alumnos de otras carreras inscritos en tus materias.'),
  ...fig('jefe-grupos', 'Grupos y alumnos.'),
  h3('Tutoría del grupo'),
  p('La pestaña «Tutoría» del grupo muestra al tutor, sus sesiones y a los alumnos en riesgo, con la fecha en que fueron atendidos o «Sin sesión de tutoría». En «Asignar tutor» eliges al docente que dará seguimiento; él verá el grupo en su sección «Tutoría» y registrará sus sesiones.'),
  ...fig('jefe-tutoria', 'Pestaña Tutoría de un grupo.'),
  h3('Historial de cambios del alumno'),
  p('En el expediente de cada alumno, la sección «Historial de cambios» (botón «Ver cambios») lista cada calificación o asistencia que se capturó, corrigió o borró, con el valor anterior, el nuevo, quién lo hizo y cuándo. Se descarga en PDF o Excel.'),
  ...fig('jefe-historial-cambios', 'Historial de cambios en el expediente del alumno.'),
  h2('6.6 Docentes'),
  p('Cada docente aparece en una tarjeta con un **anillo** que indica qué porcentaje de las listas de asistencia de su horario ha capturado. La tarjeta también muestra sus materias, grupos y horas por semana, y sus pendientes (listas, calificaciones, entregas). La vista «Por semana» compara el registro semana a semana y «Con pendientes» filtra a quien tiene algo por atender. Al abrir un docente ves su detalle y sus datos de contacto.'),
  ...fig('jefe-docentes', 'Docentes de la carrera.'),
  h2('6.7 Materias'),
  p('«Oferta del periodo» lista las materias que se imparten este periodo, por semestre, con su clave, grupo y docente, y señala las que no tienen docente u horario o tienen calificaciones o entregas pendientes. «Retícula» muestra el plan de estudios de la carrera; desde ahí puedes agregar o corregir materias.'),
  ...fig('jefe-materias', 'Materias: oferta del periodo.'),
  h2('6.8 Reuniones de academia'),
  ...pasos([
    'Presiona «Programar reunión».',
    'Escribe el título y el asunto, y elige tipo, fecha, horario y modalidad (presencial con lugar, o en línea con enlace).',
    'Selecciona a los docentes convocados. También puedes invitar a docentes de otras carreras.',
    'Guarda. Los convocados reciben el aviso, y las clases que se cruzan con la reunión quedan sin clase automáticamente.',
  ]),
  p('Después de la reunión, registra la asistencia, los puntos tratados y los acuerdos para generar el **acta** en el formato institucional. Puedes verla, descargarla en PDF o Word y subir el acta firmada. Las reuniones pasadas quedan en «Historial».'),
  ...fig('jefe-reuniones', 'Reuniones de academia.'),
  h2('6.9 Informes'),
  p('La pestaña «Informe del periodo» guía en tres pasos: **Preparar**, **Revisar** y **Descargar**.'),
  ...pasos([
    'Elige las fechas del informe (un mes, el periodo completo o un rango).',
    'Marca el contenido: registro de listas por docente, listas pendientes de captura, avance académico por materia y grupo, entre otros.',
    'Revisa la vista previa y descarga el informe en PDF o Excel.',
  ]),
  p('La pestaña «Calificaciones y asistencia» descarga los concentrados por grupo, y la pestaña «Evaluación docente» se explica en la sección 6.10.'),
  ...fig('jefe-informes', 'Informes del periodo.'),
  h2('6.10 Evaluación docente'),
  p('La evaluación docente es anónima y se guarda por carrera y periodo. Mientras no la actives, los alumnos no ven nada.'),
  ...pasos([
    'Entra a Informes › «Evaluación docente» y presiona «Activar evaluación».',
    'Elige las fechas en «Abre el» y «Cierra el».',
    'Revisa las preguntas (escala del 1 al 5). Parten de las del instituto; puedes redactarlas a tu manera, quitarlas o usar «Agregar pregunta».',
    'Presiona «Activar». Los alumnos ven el aviso en su Inicio mientras tengan materias por evaluar.',
  ]),
  p('Debajo aparecen los promedios por docente, materia y grupo, con el número de respuestas. Para proteger a quien respondió, sólo se muestran con al menos tres respuestas. «Descargar PDF» genera el reporte con el formato institucional. Con «Cambiar fechas» o «Desactivar» ajustas la aplicación; desactivarla conserva las respuestas.'),
  ...fig('jefe-evaluacion', 'Evaluación docente: aplicación y promedios.'),
  ...nota('con la primera respuesta, las preguntas quedan fijas para no mezclar resultados; después sólo se pueden cambiar las fechas.'),
)

// 7 ADMIN
add(h1('7. Manual de administración escolar'),
  p('Administración prepara la operación escolar: quién entra a SICAT, qué grupos y horarios hay y qué días hay clases. Docentes, jefes de carrera y alumnos trabajan sobre lo que deja listo.'),
  h2('7.1 Tu menú'),
  ...menu([
    ['Inicio', 'Pendientes del periodo y accesos frecuentes.'],
    ['Usuarios y accesos', 'Cuentas y perfiles; aprobar registros, códigos de acceso y contraseñas.'],
    ['Grupos y alumnos', 'Los grupos de cada carrera y sus alumnos.'],
    ['Horarios', 'Las materias de cada grupo, con su docente, aula y horas.'],
    ['Calendario escolar', 'Fechas del periodo, días sin clases y suspensiones.'],
    ['Cierre de periodo', 'Cerrar el periodo y preparar el siguiente.'],
    ['Periodos anteriores', 'Consulta de periodos cerrados.'],
    ['Carreras, Materias, Academias, Aulas', 'Catálogos que usan las demás secciones.'],
  ]),
  h2('7.2 Al inicio de cada periodo'),
  p('Conviene seguir este orden, porque cada paso usa lo del anterior:'),
  ...pasos([
    'Configura el calendario escolar (escolarizado y mixto).',
    'Revisa los catálogos: carreras, materias, academias y aulas.',
    'Da acceso a docentes y jefes de carrera en «Usuarios y accesos».',
    'Da de alta los grupos y arma su horario con el docente de cada materia.',
  ]),
  h2('7.3 Inicio'),
  p('Muestra lo que falta: registros por aprobar, cuentas sin activar, calendarios sin configurar y grupos sin horario o sin docente. Cada pendiente lleva directo a la pantalla donde se resuelve. Si no hay pendientes, lo indica.'),
  ...fig('admin-inicio', 'Inicio de administración.'),
  h2('7.4 Usuarios y accesos'),
  p('Lista todas las cuentas. Puedes filtrar por perfil (Administración, Jefes de carrera, Docentes, Alumnos), buscar por nombre, número de control, usuario o correo, y filtrar por carrera.'),
  ...fig('admin-usuarios', 'Usuarios y accesos.'),
  h3('Crear un usuario'),
  ...pasos([
    'Presiona «Nuevo usuario».',
    'Elige el perfil y captura nombre, correo o número de control y la carrera (o carreras, para el jefe de carrera).',
    'Para el personal, asigna una contraseña inicial. Los alumnos no usan contraseña puesta por administración: activan su cuenta con un código de acceso (sección 2.3).',
    'Guarda y entrega los datos de acceso a la persona.',
  ]),
  h3('Otras acciones sobre una cuenta'),
  p('Cada renglón tiene sus acciones: «Ver», «Editar», «Código de acceso» (alumnos), «Contraseña» (personal), «Desactivar» y «Eliminar». Si hay registros pendientes, aparece la opción de aprobarlos.'),
  p('«Ver» abre la ficha del usuario con sus datos, su grupo y la actividad de acceso (cada inicio y cierre de sesión), y repite ahí las acciones. En la ficha de un alumno está su **Historial académico**, con «Ver historial» y «Descargar PDF». En la de un administrador o jefe de carrera está «Restablecer dos pasos», para cuando pierde su celular: cierra su sesión en todos sus dispositivos y le pide configurar la app otra vez. Úsalo sólo después de confirmar su identidad.'),
  ...fig('admin-usuario-ficha', 'Ficha de un usuario.'),
  ...nota('desactivar una cuenta equivale a darla de baja: la persona ya no entra ni aparece en listas nuevas, pero su historial académico se conserva.', 'Importante'),
  h2('7.5 Grupos y alumnos'),
  ...pasos([
    'Presiona «Crear grupo».',
    'Captura nombre (por ejemplo 3A), carrera, semestre, periodo y modalidad: **Escolarizado** (lunes a viernes) o **Mixto** (sólo sábados).',
    'Guarda. Abre el grupo para agregar alumnos uno por uno o importarlos desde Excel.',
  ]),
  p('Puedes filtrar por carrera, semestre, modalidad y periodo. Cada tarjeta indica cuántos alumnos y materias tiene el grupo.'),
  ...fig('admin-grupos', 'Grupos.'),
  p('Dentro del grupo, la pestaña «Alumnos» muestra la lista con el estado de cada cuenta, «Importar lista (Excel)», «Agregar alumnos» y «Códigos de activación» para repartirlos. En la pestaña «Horario» asignas el **aula**: una misma para todas las clases del grupo («Aula del grupo») o una distinta por clase.'),
  ...fig('admin-grupo-aulas', 'Aulas del grupo.'),
  h2('7.6 Horarios'),
  p('«Horarios» programa los bloques de clase en «Vista por docente» o «Vista por grupo». Al elegir un docente o un grupo ves su semana completa y sus horas semanales; «Editar horario» abre el editor sobre la misma vista. Cada bloque une materia, grupo, docente, aula, días y horas. SICAT valida los choques (mismo docente, grupo o aula a la misma hora) antes de guardar.'),
  ...pasos([
    'Elige la vista y busca al docente o el grupo.',
    'Presiona «Editar horario» y agrega un bloque: materia, grupo, aula, días y horario.',
    'Si hay choque, SICAT lo indica; corrígelo y guarda.',
  ]),
  ...fig('admin-horarios', 'Horarios por docente.'),
  h2('7.7 Calendario escolar'),
  p('Define las fechas de inicio y fin del periodo con «Editar fechas», por separado para la modalidad escolarizada y la mixta (la mixta se cuenta en sábados de clase). En «Calendario escolar» marcas los días sin clases y las **suspensiones institucionales**, que aplican a toda la escuela. Los docentes y alumnos ven estos días en su horario y en Inicio.'),
  ...fig('admin-calendario', 'Calendario escolar.'),
  h2('7.8 Cierre de periodo'),
  p('Al terminar el semestre (enero–junio o agosto–diciembre), «Cierre de periodo» cierra el periodo en curso y abre el siguiente:'),
  ...vinetas([
    'Los grupos y bloques de horario del periodo se archivan; sus calificaciones pasan al historial académico de cada alumno.',
    'Los alumnos suben de semestre automáticamente, hasta el 12.º semestre.',
    'Opcionalmente se copian los grupos al periodo nuevo, sin horario, para que se armen otra vez.',
  ]),
  p('SICAT pide confirmación antes de cerrar. Al terminar indica cuántos grupos y bloques de horario se archivaron, cuántos alumnos subieron de semestre y cuántos quedaron sin grupo.'),
  ...nota('el cierre de periodo no se puede deshacer desde la pantalla. Confirma con las jefaturas que todos los cursos estén cerrados antes de hacerlo.', 'Importante'),
  h2('7.9 Catálogos'),
  ...tabla(['Catálogo', 'Qué se captura'], [
    ['Carreras', 'Nombre y código de cada carrera (por ejemplo, ISC).'],
    ['Materias', 'Nombre, clave, carrera, semestre y número de unidades. Se puede pausar una materia sin borrarla.'],
    ['Academias', 'Las academias y los docentes que las integran.'],
    ['Aulas', 'Nombre, edificio y capacidad de cada aula o laboratorio.'],
  ], [2000, 7360]),
  ...fig('admin-materias', 'Catálogo de materias.'),
)

// 8 FAQ
add(h1('8. Preguntas frecuentes'),
  ...tabla(['Pregunta', 'Respuesta'], [
    ['No tengo mi código de activación.', 'Pídelo a tu docente o a administración. El personal no usa código: recibe usuario y contraseña de administración.'],
    ['Olvidé mi contraseña.', 'Consulta la sección 2.4. La contraseña no se recupera por correo.'],
    ['Un alumno no aparece en mi lista.', 'La lista de cada materia sale de los alumnos del grupo. Revisa en «Mis grupos» que el alumno esté en el grupo; si no, agrégalo.'],
    ['Se fue el internet mientras pasaba lista.', 'Sigue marcando. La lista se guarda en el dispositivo y se envía sola cuando vuelve la conexión.'],
    ['Mi clase aparece «sin clase».', 'Hay una reunión de academia, una suspensión o un día sin clases en el calendario. Si sí darás la clase, márcalo en Reuniones con «Sí daré la clase».'],
    ['El alumno no ve su calificación.', 'Las calificaciones aparecen cuando el docente las guarda en Calificaciones. La final aparece al cerrar el curso.'],
    ['¿Qué significa «en riesgo»?', 'Calificación reprobatoria (menor a 70), faltas y retardos de 30 % o más, o tareas vencidas sin entregar de 30 % o más.'],
    ['¿Puedo usar SICAT en el celular?', 'Sí. Funciona en el navegador y se puede instalar como aplicación (sección 2.5).'],
    ['Veo «No se pudo abrir esta vista».', 'Revisa tu conexión y presiona «Volver a cargar». Si persiste, avisa a administración.'],
    ['Perdí el celular con mi app de autenticación.', 'Entra con uno de tus códigos de recuperación. Si no los tienes, pide a administración «Restablecer dos pasos» (sección 2.6).'],
    ['No veo la evaluación docente.', 'Sólo aparece mientras tu carrera la tiene activa y tienes materias por evaluar.'],
    ['¿Mi docente sabe qué respondí en la evaluación?', 'No. Es anónima y la jefatura sólo ve promedios con al menos tres respuestas.'],
    ['¿Quién corrigió una calificación?', 'El docente lo ve en «Historial de cambios» de Calificaciones y la jefatura en el expediente del alumno.'],
  ], [3200, 6160]),
)

// 9 Glosario
add(h1('9. Glosario'),
  ...tabla(['Término', 'Significado'], [
    ['Academia', 'Grupo de docentes de una carrera que se reúne para revisar el avance de las materias.'],
    ['Acta', 'Documento con los puntos, acuerdos y asistencia de una reunión de academia, en el formato institucional.'],
    ['Asistencia / Retardo / Falta / Justificado', 'Los cuatro estados con los que se marca a un alumno en la lista.'],
    ['Cierre de curso', 'Paso en el que el docente fija las calificaciones finales de una materia y grupo.'],
    ['Cierre de periodo', 'Paso en el que administración archiva el semestre y abre el siguiente.'],
    ['Código de activación', 'Clave de un solo uso para activar una cuenta por primera vez.'],
    ['Código de recuperación', 'Clave de un solo uso para entrar sin la app de autenticación, si se pierde el celular.'],
    ['Concentrado', 'Tabla con la calificación final de cada alumno del grupo.'],
    ['Criterios de evaluación', 'Porcentajes que pesa cada tipo de actividad en la calificación de la unidad.'],
    ['Evaluación docente', 'Encuesta anónima de fin de semestre en la que los alumnos evalúan a sus docentes del 1 al 5.'],
    ['Historial de cambios', 'Registro de cada alta, corrección o borrado de calificaciones y asistencias, con quién y cuándo.'],
    ['Modalidad', 'Escolarizado (lunes a viernes) o Mixto (sólo sábados).'],
    ['Observación', 'Nota que el jefe de carrera registra sobre un pendiente, con su nombre y la fecha.'],
    ['Oferta del periodo', 'Materias que se imparten en el periodo, con su grupo y docente.'],
    ['Pase con código', 'Forma de pasar lista en la que cada alumno escribe un código de 4 dígitos en su celular.'],
    ['Periodo', 'Semestre escolar: enero–junio o agosto–diciembre.'],
    ['Retícula', 'Plan de estudios de la carrera: materias por semestre.'],
    ['Segunda oportunidad', 'Nueva evaluación de una unidad que el alumno no alcanzó en primera oportunidad.'],
    ['Tutor', 'Docente que la jefatura asigna a un grupo para dar seguimiento a sus alumnos en riesgo.'],
    ['Unidad', 'Parte del temario de una materia; se califica por separado.'],
    ['Verificación en dos pasos', 'Segundo paso al entrar (código de 6 dígitos de una app) que usan administración y jefatura.'],
  ], [3000, 6360]),
)

// ---------- documento ----------
const encabezado = new Header({ children: [new Paragraph({
  tabStops: [{ type: TabStopType.RIGHT, position: ANCHO }],
  border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: AZUL, space: 4 } },
  children: [img('itsco-logo.png', 30, 30), new TextRun(' '), img('sev-logo.png', 62, 29),
    new TextRun({ text: '\tSICAT · Manual de usuario', size: 18, color: GRIS })],
})] })
const pie = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
  new TextRun({ text: 'Página ', size: 18, color: GRIS }), new TextRun({ children: [PageNumber.CURRENT], size: 18, color: GRIS }),
  new TextRun({ text: ' de ', size: 18, color: GRIS }), new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18, color: GRIS }),
] })] })
const vacio = () => new Header({ children: [new Paragraph({ children: [] })] })

const doc = new Document({
  creator: 'SICAT', title: 'Manual de usuario de SICAT', description: 'Manual de usuario por perfil',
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
    { properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } }, verticalAlign: 'top' },
      headers: { default: vacio() }, children: portada },
    { properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 }, pageNumbers: { start: 1 } } },
      headers: { default: encabezado }, footers: { default: pie }, children: C },
  ],
})

Packer.toBuffer(doc).then((b) => { fs.writeFileSync(SALIDA, b); console.log('ok', SALIDA, figura, 'figuras') })
