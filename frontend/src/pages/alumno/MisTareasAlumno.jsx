import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import api from '../../api/axios'
import { useTareaStore } from '../../store/tareaStore'
import TaskNotice from '../../components/TaskNotice'
import { plazoTarea, searchTasks, taskError, tipoActividad } from '../../lib/tareas'
import { TONO, estadoTareaAlumno, tonoCalificacion } from '../../lib/estadosAlumno'
import EstadoTareaChip from './components/EstadoTareaChip'

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`
const CAMPO = 'h-10 w-full rounded-[10px] border border-input bg-background px-3 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 sm:text-sm'
/** Con pocas tareas, buscar estorba más de lo que ayuda. */
const BUSCAR_DESDE = 10

// Cada estado (lib/estadosAlumno) cae en una sola vista.
const VISTAS = [
  { clave: 'por-hacer', etiqueta: 'Por hacer', estados: ['atrasada', 'corregir', 'hoy', 'por-entregar', 'en-clase'] },
  { clave: 'entregadas', etiqueta: 'Entregadas', estados: ['entregada', 'revisada', 'sin-calificar'] },
  { clave: 'terminadas', etiqueta: 'Terminadas', estados: ['calificada', 'no-entregada'] },
]
const URGENCIA = { atrasada: 0, corregir: 1, hoy: 2 }

const fechaCorta = (valor) => new Date(valor).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })

function detalle({ tarea, miEntrega }, estado) {
  const partes = [tarea.materia?.nombre]
  if (estado.clave === 'entregada' || estado.clave === 'revisada') partes.push(miEntrega?.fechaEntrega ? `entregada el ${fechaCorta(miEntrega.fechaEntrega)}` : null)
  else if (VISTAS[0].estados.includes(estado.clave)) partes.push(plazoTarea(tarea).relativo)
  return partes.filter(Boolean).join(' · ')
}

function FilaTarea({ item }) {
  const { tarea, miEntrega, estado } = item
  const calificacion = typeof miEntrega?.calificacion === 'number' ? miEntrega.calificacion : null
  const actividad = tipoActividad(tarea).singular
  // La observación importa cuando hay que corregir o al recibir la calificación.
  const observacion = ['corregir', 'calificada'].includes(estado.clave) ? miEntrega?.observacion : null
  return (
    <li>
      <Link to={`/alumno/tareas/${tarea.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/40 sm:px-5">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-foreground sm:text-base">{tarea.titulo}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground sm:text-sm">{detalle(item, estado)}</span>
          {observacion && <span className="mt-1 line-clamp-2 block text-sm text-foreground"><span className="text-muted-foreground">Tu docente: </span>{observacion}</span>}
          <span className="mt-2 flex flex-wrap items-center gap-1.5">
            <EstadoTareaChip estado={estado} />
            {actividad !== 'Tarea' && <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TONO.neutral}`}>{actividad}</span>}
            {miEntrega?.fueTardia && <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TONO.aviso}`}>Entrega tardía</span>}
          </span>
        </span>
        {calificacion != null && (
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums ${TONO[tonoCalificacion(calificacion)]}`}>{calificacion}</span>
        )}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  )
}

/** Las tareas del alumno en tres vistas: lo que falta, lo entregado y lo terminado. */
export default function MisTareasAlumno() {
  const { studentTasks, loading, error, obtenerMisTareas } = useTareaStore()
  const [params, setParams] = useSearchParams()
  const [materias, setMaterias] = useState([])
  const [catalogError, setCatalogError] = useState('')
  const [materiaId, setMateriaId] = useState('')
  const [query, setQuery] = useState('')
  const ahora = useMemo(() => new Date(), [])
  const vista = VISTAS.find((v) => v.clave === params.get('vista')) ?? VISTAS[0]

  useEffect(() => {
    api.get('/materias/para-alumno')
      .then((res) => setMaterias(res.data || []))
      .catch((err) => setCatalogError(taskError(err, 'No se pudieron cargar las materias. Recarga la página.')))
  }, [])

  useEffect(() => {
    obtenerMisTareas().catch(() => {})
  }, [obtenerMisTareas])

  const conEstado = useMemo(
    () => studentTasks.map((item) => ({ ...item, estado: estadoTareaAlumno(item, ahora) })),
    [studentTasks, ahora],
  )
  const deMateria = materiaId ? conEstado.filter((i) => String(i.tarea.materiaId ?? i.tarea.materia?.id) === materiaId) : conEstado
  const cuenta = Object.fromEntries(VISTAS.map((v) => [v.clave, deMateria.filter((i) => v.estados.includes(i.estado.clave)).length]))
  const urgentes = deMateria.filter((i) => i.estado.clave in URGENCIA).length

  const visibles = useMemo(() => {
    const lista = searchTasks(deMateria.filter((i) => vista.estados.includes(i.estado.clave)), query)
    if (vista.clave !== 'por-hacer') return lista.reverse()
    // Primero lo urgente; luego por fecha límite (searchTasks ya ordena por fecha).
    return lista.sort((a, b) => (URGENCIA[a.estado.clave] ?? 9) - (URGENCIA[b.estado.clave] ?? 9))
  }, [deMateria, vista, query])

  const cambiarVista = (clave) => setParams(clave === VISTAS[0].clave ? {} : { vista: clave }, { replace: true })

  return (
    <div className="mx-auto max-w-[60rem] space-y-5">
      <header>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">Mis tareas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {loading && !studentTasks.length ? 'Revisando tus tareas…'
            : `${plural(cuenta['por-hacer'], 'por hacer', 'por hacer')}${urgentes ? `, ${urgentes} ${urgentes === 1 ? 'urge' : 'urgen'}` : ''}`}
        </p>
      </header>

      <TaskNotice error={catalogError} />

      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Mis tareas" className="inline-flex rounded-[12px] border border-border bg-muted/50 p-0.5">
          {VISTAS.map((v) => (
            <button key={v.clave} type="button" role="tab" id={`tab-${v.clave}`} aria-controls="panel-tareas" aria-selected={vista.clave === v.clave} onClick={() => cambiarVista(v.clave)}
              className={`min-h-9 rounded-[10px] px-3 text-sm font-medium transition-colors ${vista.clave === v.clave ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
              {v.etiqueta} <span className="ml-0.5 text-xs tabular-nums text-muted-foreground">{cuenta[v.clave]}</span>
            </button>
          ))}
        </div>
        {materias.length > 1 && (
          <select aria-label="Materia" value={materiaId} onChange={(e) => setMateriaId(e.target.value)} className={`${CAMPO} sm:w-60`}>
            <option value="">Todas las materias</option>
            {materias.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </select>
        )}
        {(studentTasks.length > BUSCAR_DESDE || query) && (
          <input type="search" aria-label="Buscar tarea" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar tarea" className={`${CAMPO} sm:w-60`} />
        )}
      </div>

      <div role="tabpanel" id="panel-tareas" aria-labelledby={`tab-${vista.clave}`}>
      {loading && !studentTasks.length ? (
        <p role="status" className="text-sm text-muted-foreground">Cargando tareas…</p>
      ) : error ? <TaskNotice error={error} onRetry={() => obtenerMisTareas().catch(() => {})} />
        : visibles.length === 0 ? (
          <p className="rounded-[var(--radius-card)] border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
            {query ? 'Ninguna tarea coincide con la búsqueda.'
              : vista.clave === 'por-hacer' ? 'No tienes tareas pendientes.'
                : vista.clave === 'entregadas' ? 'No tienes entregas esperando calificación.'
                  : 'Aún no tienes tareas calificadas.'}
          </p>
        ) : (
          <ul aria-label={vista.etiqueta} className="divide-y divide-border overflow-hidden rounded-[var(--radius-card)] border border-border bg-card">
            {visibles.map((item) => <FilaTarea key={item.tarea.id} item={item} />)}
          </ul>
        )}
      </div>
    </div>
  )
}
