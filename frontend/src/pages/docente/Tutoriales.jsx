import { useSearchParams } from 'react-router-dom'
import { PlayCircle } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'

// Clips cortados de cada tutorial completo (public/tutoriales/<rol>/NN.mp4).
const DOCENTE = [
  { id: 'completo', titulo: 'Tutorial completo', detalle: 'Todos los módulos, de principio a fin', duracion: '14:25' },
  { id: '00', titulo: 'Introducción y acceso', detalle: 'Qué es SICAT e inicio de sesión', duracion: '0:34' },
  { id: '01', titulo: 'Cómo moverte en SICAT', detalle: 'Menú, búsqueda, notificaciones y ajustes', duracion: '0:53' },
  { id: '02', titulo: 'Inicio', detalle: 'Tu día de un vistazo', duracion: '1:35' },
  { id: '03', titulo: 'Pasar lista', detalle: 'Asistencia, participación y pase con código', duracion: '1:47' },
  { id: '04', titulo: 'Asistencias', detalle: 'Clase de hoy, atrasadas, historial y reportes', duracion: '0:53' },
  { id: '05', titulo: 'Materias', detalle: 'Resumen, avisos, temario, alumnos y actividad', duracion: '1:10' },
  { id: '06', titulo: 'Tareas', detalle: 'Publicar, organizar y calificar actividades', duracion: '2:27' },
  { id: '07', titulo: 'Calificaciones', detalle: 'Criterios de evaluación y captura por unidad', duracion: '0:44' },
  { id: '08', titulo: 'Cierre de curso', detalle: 'Segunda oportunidad, concentrado y acta', duracion: '0:50' },
  { id: '09', titulo: 'Mis grupos', detalle: 'Listas de alumnos y códigos de activación', duracion: '0:44' },
  { id: '10', titulo: 'Horario', detalle: 'Tu semana, el periodo escolar y tu calendario', duracion: '0:40' },
  { id: '11', titulo: 'Alumnos en riesgo', detalle: 'Detecta a tiempo a quien necesita apoyo', duracion: '0:22' },
  { id: '12', titulo: 'Justificantes', detalle: 'Revisa las faltas que tus alumnos justifican', duracion: '0:22' },
  { id: '13', titulo: 'Reuniones de academia', detalle: 'Convocatorias y actas', duracion: '0:24' },
  { id: '14', titulo: 'Notificaciones y Mi perfil', detalle: 'Campana, perfil, modo oscuro y guía', duracion: '0:44' },
  { id: '15', titulo: 'Novedades de diciembre', detalle: 'Tutoría de grupo, historial de cambios y evaluación docente', duracion: '1:44' },
]

const ALUMNO = [
  { id: 'completo', titulo: 'Tutorial completo', detalle: 'Todos los módulos, de principio a fin', duracion: '4:02' },
  { id: '00', titulo: 'Introducción y acceso', detalle: 'Activar tu cuenta, entrar y aviso de privacidad', duracion: '0:50' },
  { id: '01', titulo: 'Inicio', detalle: 'Clases de hoy, alertas, avisos y pase con código', duracion: '0:41' },
  { id: '02', titulo: 'Mis materias', detalle: 'Asistencia por clase y justificar faltas', duracion: '0:57' },
  { id: '03', titulo: 'Tareas', detalle: 'Consulta y entrega tus actividades', duracion: '0:32' },
  { id: '04', titulo: 'Calificaciones y horario', detalle: 'Calificaciones por unidad, horario e historial', duracion: '0:27' },
  { id: '05', titulo: 'Notificaciones y perfil', detalle: 'Campana, Mi perfil y avisos en tu teléfono', duracion: '0:35' },
  { id: '06', titulo: 'Novedades de diciembre', detalle: 'Evaluación docente, Mis materias y tu calendario', duracion: '1:25' },
]

const JEFE = [
  { id: 'completo', titulo: 'Tutorial completo', detalle: 'Todos los módulos, de principio a fin', duracion: '6:32' },
  { id: '00', titulo: 'Introducción y acceso', detalle: 'Qué verás e inicio de sesión', duracion: '0:31' },
  { id: '01', titulo: 'Inicio', detalle: 'Clases de hoy, riesgo y pendientes por docente', duracion: '1:09' },
  { id: '02', titulo: 'Pendientes y seguimiento', detalle: 'Pendientes por tipo y observaciones', duracion: '0:48' },
  { id: '03', titulo: 'Horarios', detalle: 'El día y la semana de la carrera', duracion: '0:30' },
  { id: '04', titulo: 'Grupos y alumnos', detalle: 'Fichas por semestre y detalle del grupo', duracion: '0:30' },
  { id: '05', titulo: 'Docentes', detalle: 'Registro de listas y carga académica', duracion: '0:44' },
  { id: '06', titulo: 'Materias', detalle: 'Oferta del periodo y retícula', duracion: '0:34' },
  { id: '07', titulo: 'Reuniones de academia', detalle: 'Programar, convocar y levantar el acta', duracion: '0:43' },
  { id: '08', titulo: 'Informes', detalle: 'El informe del periodo en tres pasos', duracion: '0:32' },
  { id: '09', titulo: 'Y además', detalle: 'Periodos anteriores y tu cuenta', duracion: '0:30' },
  { id: '10', titulo: 'Novedades de diciembre', detalle: 'Dos pasos, evaluación docente, tutorías e historial de cambios', duracion: '2:04' },
]

const ADMIN = [
  { id: 'completo', titulo: 'Tutorial completo', detalle: 'Todos los módulos, de principio a fin', duracion: '4:54' },
  { id: '00', titulo: 'Introducción y acceso', detalle: 'Inicio de sesión y verificación en dos pasos', duracion: '0:46' },
  { id: '01', titulo: 'Inicio', detalle: 'Los pendientes del periodo', duracion: '0:17' },
  { id: '02', titulo: 'Usuarios y accesos', detalle: 'Cuentas, ficha, historial y códigos de acceso', duracion: '1:07' },
  { id: '03', titulo: 'Grupos y alumnos', detalle: 'Listas, importar de Excel y códigos de activación', duracion: '0:31' },
  { id: '04', titulo: 'Horarios', detalle: 'Bloques por docente o por grupo', duracion: '0:25' },
  { id: '05', titulo: 'Calendario escolar', detalle: 'Fechas del periodo y días sin clases', duracion: '0:28' },
  { id: '06', titulo: 'Cierre de periodo', detalle: 'Archivar el semestre y abrir el siguiente', duracion: '0:34' },
  { id: '07', titulo: 'Catálogos', detalle: 'Carreras, materias, academias y aulas', duracion: '0:46' },
]

/** Video tutoriales de cada rol (docente, alumno, jefe de carrera y Administración): el completo y uno por módulo (?modulo=NN). */
export default function Tutoriales() {
  const [params, setParams] = useSearchParams()
  const rol = useAuthStore((s) => s.user?.rol)
  const clave = { ALUMNO: 'alumno', JEFE_CARRERA: 'jefe', ADMIN: 'admin' }[rol] ?? 'docente'
  const BASE = `/tutoriales/${clave}`
  const MODULOS = { alumno: ALUMNO, jefe: JEFE, admin: ADMIN, docente: DOCENTE }[clave]
  const actual = MODULOS.find((m) => m.id === params.get('modulo')) ?? MODULOS[0]

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Video tutoriales" subtitle="¿Dudas con algún módulo? Elige sólo esa parte o mira el tutorial completo." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="tutorial-actual" className="min-w-0">
          {/* key: al cambiar de módulo el reproductor carga el nuevo video desde el inicio. */}
          {/* Los subtítulos van grabados en el propio video. */}
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <video key={actual.id} controls autoPlay={params.has('modulo')} preload="metadata" playsInline
            className="aspect-[16/10] w-full rounded-[var(--radius-card)] border border-border bg-black"
            src={`${BASE}/${actual.id}.mp4`}>
            Tu navegador no puede reproducir este video.
          </video>
          <h2 id="tutorial-actual" className="mt-3 text-lg font-semibold text-foreground">{actual.titulo}</h2>
          <p className="text-sm text-muted-foreground">{actual.detalle} · {actual.duracion}</p>
        </section>
        <nav aria-label="Módulos del tutorial">
          <ul className="space-y-1">
            {MODULOS.map((m) => (
              <li key={m.id}>
                <button type="button" aria-current={m.id === actual.id ? 'true' : undefined}
                  onClick={() => setParams({ modulo: m.id }, { replace: true })}
                  className={cn('flex min-h-11 w-full items-start gap-3 rounded-[var(--radius-item)] px-3 py-2 text-left text-sm transition-colors',
                    m.id === actual.id ? 'bg-accent text-foreground' : 'text-foreground [@media(hover:hover)]:hover:bg-muted')}>
                  <PlayCircle className={cn('mt-0.5 size-4 shrink-0', m.id === actual.id ? 'text-primary-ink' : 'text-muted-foreground')} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{m.titulo}</span>
                    <span className="block text-xs text-muted-foreground">{m.detalle}</span>
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{m.duracion}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  )
}
