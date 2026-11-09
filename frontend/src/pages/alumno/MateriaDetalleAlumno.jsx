import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import api from '../../api/axios'
import TablaAsistenciasAlumno from './components/TablaAsistenciasAlumno'
import AvisosAlumno from './components/AvisosAlumno'
import { useTareaStore } from '../../store/tareaStore'
import { useClaseStore } from '../../store/claseStore'
import { plazoTarea } from '../../lib/tareas'
import { TONO, estadoTareaAlumno, resultadoCurso, tonoCalificacion } from '../../lib/estadosAlumno'
import { ResultadoCurso, UnidadesMateria } from './components/CalificacionesMateria'
import EstadoTareaChip from './components/EstadoTareaChip'
import ClaseEnCursoAviso from './components/ClaseEnCursoAviso'
import TaskNotice from '../../components/TaskNotice'

const TABS = [
  { key: 'asistencias', label: 'Asistencias' },
  { key: 'tareas', label: 'Tareas' },
  { key: 'calificaciones', label: 'Calificaciones' },
]

/** Las unidades de esta materia y, si ya se cerró, el final del curso. */
function CalificacionesDeMateria({ materiaId }) {
  const [datos, setDatos] = useState({ materiaId: null, rows: [], final: null, error: '' })
  useEffect(() => {
    let vigente = true
    api.get('/calificaciones/alumno', { params: { materiaId } })
      .then((res) => {
        if (!vigente) return
        // Por si el servidor manda más de una materia, sólo las filas de ésta.
        const rows = (res.data?.rows ?? [])
          .filter((row) => (row.materia?.id ?? materiaId) === materiaId)
          .sort((a, b) => (a.unidad?.orden ?? 0) - (b.unidad?.orden ?? 0))
        setDatos({ materiaId, rows, final: resultadoCurso((res.data?.finales ?? []).find((f) => f.materiaId === materiaId)), error: '' })
      })
      .catch(() => { if (vigente) setDatos({ materiaId, rows: [], final: null, error: 'No se pudieron cargar tus calificaciones.' }) })
    return () => { vigente = false }
  }, [materiaId])

  if (datos.materiaId !== materiaId) return <p role="status" className="text-sm text-muted-foreground">Cargando calificaciones…</p>
  if (datos.error) return <p role="alert" className="text-sm text-destructive-foreground">{datos.error}</p>
  if (!datos.rows.length) {
    return <p className="rounded-2xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">Aún no hay calificaciones en esta materia.</p>
  }
  return (
    <div>
      <ResultadoCurso resultado={datos.final} />
      <UnidadesMateria unidades={datos.rows} />
    </div>
  )
}

function TareasMateria({ items }) {
  const porUnidad = items.reduce((acc, item) => {
    const k = item.tarea.unidadRef?.nombre || (item.tarea.unidad ? `Unidad ${item.tarea.unidad}` : 'Sin unidad')
    ;(acc[k] ??= []).push(item)
    return acc
  }, {})
  return Object.entries(porUnidad).map(([unidad, lista]) => (
    <section key={unidad} aria-label={unidad} className="space-y-2">
      <h3 className="text-sm font-semibold text-muted-foreground">{unidad}</h3>
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {lista.map((item) => {
          const { tarea, miEntrega } = item
          const calificacion = miEntrega?.calificacion
          return (
            <li key={tarea.id}>
              {/* Toda la fila abre la tarea; en teléfono el título se lee completo. */}
              <Link to={`/alumno/tareas/${tarea.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/40">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-foreground">{tarea.titulo}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{plazoTarea(tarea).relativo}</span>
                  <span className="mt-2 flex flex-wrap items-center gap-1.5">
                    <EstadoTareaChip estado={estadoTareaAlumno(item)} />
                    {miEntrega?.fueTardia && <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TONO.aviso}`}>Entrega tardía</span>}
                  </span>
                </span>
                {typeof calificacion === 'number' && (
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums ${TONO[tonoCalificacion(calificacion)]}`}>{calificacion}</span>
                )}
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  ))
}

/** Una materia del alumno: su asistencia (con justificantes) y sus tareas. */
export default function MateriaDetalleAlumno() {
  const { id } = useParams()
  const materiaId = Number(id)
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'asistencias'
  const [materia, setMateria] = useState(null)
  const { misEntregas, obtenerMisTareas, loading, error } = useTareaStore()
  const { misClasesActivas, obtenerMisClasesActivas } = useClaseStore()

  useEffect(() => {
    let vigente = true
    api.get('/materias/para-alumno')
      .then((res) => { if (vigente) setMateria((res.data ?? []).find((m) => m.id === materiaId) ?? null) })
      .catch(() => {})
    return () => { vigente = false }
  }, [materiaId])

  useEffect(() => {
    if (tab === 'tareas') obtenerMisTareas(materiaId).catch(() => {})
  }, [tab, materiaId, obtenerMisTareas])

  useEffect(() => {
    obtenerMisClasesActivas().catch(() => {})
    const interval = setInterval(() => {
      obtenerMisClasesActivas().catch(() => {})
    }, 20000)
    return () => clearInterval(interval)
  }, [materiaId, obtenerMisClasesActivas])

  const claseActiva = misClasesActivas.find((clase) => clase.materiaId === materiaId)
  const cambiarTab = (key) => setParams(key === 'asistencias' ? {} : { tab: key }, { replace: true })

  return (
    <div className="mx-auto max-w-[60rem] space-y-5">
      <Link to="/materias" className="-ml-2 inline-flex min-h-11 items-center sm:min-h-9 gap-2 rounded-[10px] px-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" />Materias
      </Link>
      <header>
        <h1 className="text-balance text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">
          {materia?.nombre ?? 'Materia'}
        </h1>
        {materia && (
          <p className="mt-1 text-sm text-muted-foreground">
            {[materia.clave, materia.docente?.nombre ?? 'Docente por asignar'].filter(Boolean).join(' · ')}
          </p>
        )}
      </header>

      {claseActiva && <ClaseEnCursoAviso sesion={claseActiva} />}
      <AvisosAlumno materiaId={materiaId} />

      <div role="tablist" aria-label="Secciones de la materia" className="flex gap-1 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`tab-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls={`panel-${t.key}`}
            onClick={() => cambiarTab(t.key)}
            className={`-mb-px min-h-11 border-b-2 px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 ${
              tab === t.key ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="space-y-5">
        {tab === 'asistencias' && <TablaAsistenciasAlumno materiaId={materiaId} />}
        {tab === 'calificaciones' && <CalificacionesDeMateria materiaId={materiaId} />}
        {tab === 'tareas' && <TaskNotice error={error} onRetry={() => obtenerMisTareas(materiaId).catch(() => {})} />}
        {tab === 'tareas' && (loading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-muted" />)}
          </div>
        ) : misEntregas.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
            Aún no hay tareas publicadas en esta materia.
          </p>
        ) : <TareasMateria items={misEntregas} />)}
      </div>
    </div>
  )
}
