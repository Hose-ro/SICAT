import {
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  FileBarChart,
  FileCheck2,
  GraduationCap,
  Handshake,
  House,
  LayoutList,
  List,
  ListChecks,
  NotebookPen,
  Settings2,
  Sparkles,
  Upload,
  UserCheck,
  UserRound,
  UsersRound,
} from 'lucide-react'

/**
 * Las diapositivas de «Cómo funciona SICAT», una serie por perfil. Todas
 * siguen el mismo orden: para qué sirve, qué hay en el menú, qué se hace
 * primero, qué se hace cada día y dónde volver a verlas.
 *
 * Cada pantalla: { icono, titulo, texto, pasos?, secciones? [{ icono, nombre, texto }] }.
 * Los nombres de `secciones` son los del menú, tal cual.
 */

const VOLVER_A_VER = 'Puedes volver a ver estas diapositivas cuando quieras desde «Cómo funciona SICAT», al final del menú.'

const DOCENTE = [
  {
    icono: Sparkles,
    titulo: 'Te damos la bienvenida a SICAT',
    texto: 'Aquí llevas tus listas de asistencia, tareas y calificaciones en un solo lugar. Tus alumnos ven en su panel lo mismo que tú registras.',
  },
  {
    icono: LayoutList,
    titulo: 'Tu menú',
    texto: 'Esto es lo que encuentras en cada sección:',
    secciones: [
      { icono: House, nombre: 'Inicio', texto: 'Tus clases de hoy y lo pendiente. Desde aquí pasas lista.' },
      { icono: UsersRound, nombre: 'Mis grupos y Horario', texto: 'Tus grupos, sus listas de alumnos y las horas de cada materia.' },
      { icono: List, nombre: 'Tareas', texto: 'Deja tareas y califica lo que entregan.' },
      { icono: CalendarDays, nombre: 'Asistencias', texto: 'El historial de las listas que has pasado.' },
      { icono: GraduationCap, nombre: 'Calificaciones', texto: 'Captura por unidad y cierre del curso.' },
      { icono: AlertTriangle, nombre: 'Atención', texto: 'Alumnos en riesgo, justificantes y reuniones de academia.' },
    ],
  },
  {
    icono: UsersRound,
    titulo: 'Primero, prepara tu curso',
    texto: 'Se hace una sola vez al inicio del semestre. Inicio te guía paso a paso:',
    pasos: [
      'Agrega tu grupo.',
      'Carga la lista de alumnos (puede ser desde Excel) y entrégales su código para activar la cuenta.',
      'Elige tus materias y sus horas en el horario.',
      'Revisa los alumnos de cada materia.',
    ],
  },
  {
    icono: ClipboardCheck,
    titulo: 'Tu día a día',
    texto: 'Cuando empiece cada clase, abre Inicio y toca «Pasar lista». Si se va el internet, la lista se guarda y se envía sola al volver. Deja tareas a tus grupos y captura las calificaciones de la unidad que esté abierta.',
  },
  {
    icono: FileCheck2,
    titulo: 'Al final del semestre',
    texto: `En Calificaciones › Cierre de curso revisas los promedios finales y cierras el curso. Mientras tanto, Inicio te avisa de lo pendiente. ${VOLVER_A_VER}`,
  },
]

const JEFE_CARRERA = [
  {
    icono: Sparkles,
    titulo: 'Te damos la bienvenida a SICAT',
    texto: 'Aquí supervisas tu carrera con lo que registran los docentes: asistencia, calificaciones, entregas y alumnos en riesgo. SICAT no reemplaza la conversación con ellos; te dice con quién conviene tenerla.',
  },
  {
    icono: LayoutList,
    titulo: 'Tu menú',
    texto: 'Esto es lo que encuentras en cada sección:',
    secciones: [
      { icono: House, nombre: 'Inicio', texto: 'Las clases de hoy, los alumnos en riesgo y lo pendiente de cada docente.' },
      { icono: NotebookPen, nombre: 'Pendientes y seguimiento', texto: 'Lo que falta atender y las observaciones que anotaste.' },
      { icono: CalendarClock, nombre: 'Horarios', texto: 'El horario de cada grupo de tu carrera.' },
      { icono: UsersRound, nombre: 'Grupos, Docentes y Materias', texto: 'Consulta el avance de cada uno, la retícula y la oferta.' },
      { icono: Handshake, nombre: 'Reuniones', texto: 'Programa las juntas de academia y guarda sus actas.' },
      { icono: BarChart3, nombre: 'Informes', texto: 'El resumen del periodo en PDF o Excel.' },
    ],
  },
  {
    icono: ClipboardList,
    titulo: 'Primero, prepara tu carrera',
    texto: 'Al inicio del periodo. Inicio te guía paso a paso:',
    pasos: [
      'Revisa la retícula: agrega o corrige materias.',
      'Confirma grupos y horarios (los capturan coordinación y los docentes).',
      'Conoce a tus docentes y su carga.',
      'Programa la primera reunión de academia.',
    ],
  },
  {
    icono: CalendarCheck,
    titulo: 'Tu día a día',
    texto: 'En Inicio ves las clases de hoy, los alumnos en riesgo y los pendientes de cada docente. «Anotar observación» guarda el acuerdo con tu nombre y la fecha, y lo sigues en Pendientes y seguimiento.',
  },
  {
    icono: FileBarChart,
    titulo: 'Al cierre del periodo',
    texto: `En Informes exportas el resumen del periodo y en Reuniones quedan las actas con los acuerdos de la academia. ${VOLVER_A_VER}`,
  },
]

const ALUMNO = [
  {
    icono: Sparkles,
    titulo: 'Te damos la bienvenida a SICAT',
    texto: 'Aquí ves tus clases, tus tareas, tu asistencia y tus calificaciones. Lo que registra tu docente aparece aquí en cuanto lo guarda.',
  },
  {
    icono: LayoutList,
    titulo: 'Tu menú',
    texto: 'Esto es lo que encuentras en cada sección:',
    secciones: [
      { icono: House, nombre: 'Inicio', texto: 'Lo que tienes por hacer y tus clases de hoy.' },
      { icono: BookOpen, nombre: 'Mis materias', texto: 'Tu asistencia, tareas y calificaciones de cada materia.' },
      { icono: List, nombre: 'Tareas', texto: 'Todas tus tareas, con su fecha de entrega.' },
      { icono: GraduationCap, nombre: 'Calificaciones', texto: 'Tus calificaciones por unidad.' },
      { icono: CalendarClock, nombre: 'Horario', texto: 'Tus clases de la semana, con salón y hora.' },
      { icono: UserRound, nombre: 'Mi perfil', texto: 'Tu foto y tus datos. Tócalo con tu nombre, al final del menú.' },
    ],
  },
  {
    icono: Upload,
    titulo: 'Cómo entregar una tarea',
    texto: 'Las tareas nuevas te aparecen en Inicio, en «Por hacer»:',
    pasos: [
      'Abre la tarea y lee las instrucciones y la fecha límite.',
      'Adjunta tu trabajo y toca «Entregar tarea».',
      'Si te equivocaste, abre la tarea y toca «Actualizar entrega».',
      'Cuando tu docente la califique, verás aquí la calificación.',
    ],
  },
  {
    icono: ListChecks,
    titulo: 'Tu asistencia',
    texto: 'Tu docente pasa lista en cada clase. En Mis materias › Asistencias ves cada clase. Si faltaste por una razón válida, envía tu justificante desde esa falta y tu docente lo revisa.',
  },
  {
    icono: Bell,
    titulo: 'No te pierdas nada',
    texto: `La campana de arriba te avisa de tareas nuevas, calificaciones y avisos de tu docente. En Inicio puedes activar los avisos para saber cuándo empieza tu clase. ${VOLVER_A_VER}`,
  },
]

const ADMIN = [
  {
    icono: Sparkles,
    titulo: 'Te damos la bienvenida a SICAT',
    texto: 'Desde aquí preparas la operación escolar: quién entra a SICAT, qué grupos y horarios hay y qué días hay clases. Docentes, jefes de carrera y alumnos trabajan sobre lo que dejas listo.',
  },
  {
    icono: LayoutList,
    titulo: 'Tu menú',
    texto: 'Esto es lo que encuentras en cada sección:',
    secciones: [
      { icono: UserCheck, nombre: 'Usuarios y accesos', texto: 'Cuentas y perfiles; aprueba registros y localiza cuentas sin activar.' },
      { icono: UsersRound, nombre: 'Grupos y alumnos', texto: 'Los grupos de cada carrera y sus alumnos.' },
      { icono: CalendarClock, nombre: 'Horarios', texto: 'Las materias de cada grupo, con su docente, aula y horas.' },
      { icono: CalendarDays, nombre: 'Calendario escolar', texto: 'El periodo, los días sin clases y las suspensiones.' },
      { icono: Settings2, nombre: 'Catálogos', texto: 'Carreras, materias, academias y aulas.' },
    ],
  },
  {
    icono: ClipboardList,
    titulo: 'Al inicio de cada periodo',
    texto: 'En este orden, porque cada paso usa lo del anterior:',
    pasos: [
      'Configura el calendario escolar (escolarizado y mixto).',
      'Revisa los catálogos: carreras, materias, academias y aulas.',
      'Da acceso a docentes y jefes de carrera en Usuarios y accesos.',
      'Da de alta los grupos y arma su horario con el docente de cada materia.',
    ],
  },
  {
    icono: House,
    titulo: 'Tu día a día',
    texto: `Inicio te muestra lo que falta: registros por aprobar, cuentas sin activar, calendarios sin configurar y grupos sin horario o sin docente. Cada pendiente te lleva directo a resolverlo. ${VOLVER_A_VER}`,
  },
]

export const RECORRIDOS = { DOCENTE, JEFE_CARRERA, ALUMNO, ADMIN }

/** Clave con la que se recuerda, en este navegador, que el usuario ya las vio. */
export const claveRecorrido = (perfil, userId) => `sicat.${perfil}.bienvenida.${userId}`
