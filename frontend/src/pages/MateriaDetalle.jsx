import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Calendar, Check, ChevronDown, ChevronRight, ClipboardList, FileText, GraduationCap, Users } from 'lucide-react'
import { resumenAsistencia } from '@/lib/resumenAsistencia'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import api from '../api/axios'
import { useAuthStore } from '../store/authStore'
import AlumnosMateriaCard from './materia/AlumnosMateriaCard'
import AvisosMateriaCard from './materia/AvisosMateriaCard'
import TemarioCard from './materia/TemarioCard'

const SECCIONES = [
  ['resumen', 'Resumen'],
  ['avisos', 'Avisos'],
  ['temario', 'Unidades y temario', 'Temario'],
  ['alumnos', 'Alumnos'],
  ['actividad', 'Actividad'],
]
const ACCESO = 'inline-flex min-h-9 items-center gap-2 rounded-[10px] border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted'
const ENLACE = 'inline-flex min-h-9 items-center gap-2 text-sm font-medium text-primary-ink underline-offset-4 hover:underline'
const PANEL = 'min-w-0 rounded-[var(--radius-card)] border border-border bg-card p-4 sm:p-5'

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

function formatDate(value) {
  if (!value) return 'Sin fecha'
  return new Date(value).toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export default function MateriaDetalle() {
  const { id } = useParams()
  return <DetalleMateria key={id} id={id} />
}

function DetalleMateria({ id }) {
  // Una materia puede darse a varios grupos: ?grupo= deja ver sólo uno, sin
  // revolver alumnos, sesiones ni avisos de los demás.
  const [searchParams, setSearchParams] = useSearchParams()
  const grupoParam = Number(searchParams.get('grupo')) || null
  const { user } = useAuthStore()
  // El backend ya limita al docente a las materias que imparte: si abrió la
  // página, la materia es suya.
  const esDocente = user?.rol === 'DOCENTE'
  const esAdmin = user?.rol === 'ADMIN'
  const [materia, setMateria] = useState(null)
  const [asistencia, setAsistencia] = useState(null)
  const [temario, setTemario] = useState(null)
  const [revisionTemario, setRevisionTemario] = useState(0)
  const [tareas, setTareas] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function cargarDetalle() {
      setLoading(true)
      setError('')

      try {
        const [materiaRes, tareasRes] = await Promise.all([
          api.get(`/materias/${id}`),
          esDocente ? api.get(`/tareas/materia/${id}`) : null,
        ])

        if (!active) return

        setMateria(materiaRes.data)
        setTareas(tareasRes?.data ?? [])
      } catch (err) {
        if (!active) return
        setError(err.response?.data?.message ?? 'No se pudo cargar la materia')
      } finally {
        if (active) setLoading(false)
      }
    }

    cargarDetalle()
    return () => {
      active = false
    }
  }, [id, esDocente])

  const grupos = useMemo(
    () => [...(materia?.grupos ?? [])].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [materia?.grupos],
  )
  // Un ?grupo= que no es de la materia se ignora: se ve la materia completa.
  const grupo = grupos.find((item) => item.id === grupoParam) ?? null
  const grupoId = grupo?.id ?? null
  const contextoDatos = `${id}:${grupoId ?? ''}`
  const historial = asistencia?.contexto === contextoDatos ? asistencia.items : []
  const estadisticas = asistencia?.contexto === contextoDatos ? asistencia.estadisticas : null
  const datosTemario = temario?.contexto === contextoDatos ? temario.datos : null
  const errorTemario = temario?.contexto === contextoDatos ? temario.error : ''
  const tab = searchParams.get('tab')
  const seccion = SECCIONES.some(([clave]) => clave === tab) ? tab : 'resumen'

  const irA = (destino) => {
    const params = new URLSearchParams(searchParams)
    if (destino === 'resumen') params.delete('tab')
    else params.set('tab', destino)
    const query = params.toString()
    return { search: query ? `?${query}` : '' }
  }

  // Las sesiones se piden aparte para que cambiar de grupo no recargue la página.
  const materiaCargada = Boolean(materia)
  useEffect(() => {
    if (!esDocente || !materiaCargada) return undefined
    let active = true
    api
      .get('/asistencias/historial', {
        params: { materiaId: id, ...(grupoId ? { grupoId } : {}) },
      })
      .then((res) => {
        if (!active) return
        setAsistencia({ contexto: contextoDatos, items: res.data?.items ?? [], estadisticas: res.data?.estadisticas ?? null })
      })
      .catch(() => {
        if (!active) return
        setAsistencia({ contexto: contextoDatos, items: [], estadisticas: null })
      })
    return () => {
      active = false
    }
  }, [id, grupoId, materiaCargada, esDocente, contextoDatos])

  useEffect(() => {
    if (!esDocente || !materiaCargada) return undefined
    const controller = new AbortController()
    api.get('/temario', {
      params: { materiaId: id, ...(grupoId ? { grupoId } : {}) },
      signal: controller.signal,
    }).then(({ data }) => {
      if (!controller.signal.aborted) setTemario({ contexto: contextoDatos, datos: data, error: '' })
    }).catch((err) => {
      if (!controller.signal.aborted) setTemario({ contexto: contextoDatos, datos: null, error: err.response?.data?.message ?? 'No se pudo cargar el temario.' })
    })
    return () => controller.abort()
  }, [id, grupoId, contextoDatos, esDocente, materiaCargada, revisionTemario])

  /** Tras cambiar unidades o el padrón basta con releer la materia. */
  const recargarMateria = useCallback(async () => {
    const { data } = await api.get(`/materias/${id}`)
    setMateria(data)
  }, [id])

  /** La materia vista desde el grupo elegido: padrón y grupos de ese grupo. */
  const materiaDelGrupo = useMemo(() => {
    if (!materia || !grupo) return materia
    return {
      ...materia,
      grupos: [grupo],
      inscripciones: (materia.inscripciones ?? []).filter((inscripcion) => inscripcion.grupoId === grupo.id),
    }
  }, [grupo, materia])

  // Una tarea sin grupo es para toda la materia: se ve en cada grupo.
  const tareasDelGrupo = useMemo(
    () => (grupo ? tareas.filter((tarea) => !tarea.grupoId || tarea.grupoId === grupo.id) : tareas),
    [grupo, tareas],
  )

  const elegirGrupo = (grupoId) => {
    const siguiente = new URLSearchParams(searchParams)
    if (grupoId) siguiente.set('grupo', String(grupoId))
    else siguiente.delete('grupo')
    setSearchParams(siguiente, { replace: true })
  }

  if (loading) {
    return <div className="py-16 text-center text-sm text-muted-foreground">Cargando materia...</div>
  }

  if (error || !materia) {
    return <div className="py-16 text-center text-sm text-destructive-foreground">{error || 'Materia no encontrada'}</div>
  }

  // Los enlaces llevan la materia y el grupo: la otra pantalla abre ya filtrada.
  const contexto = `materia=${materia.id}${grupo ? `&grupo=${grupo.id}` : ''}`
  const alumnosActivos = materiaDelGrupo?.inscripciones?.length ?? 0
  if (esAdmin) {
    return (
      <div className="space-y-6">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">
              {grupo ? `${materia.nombre} · ${grupo.nombre}` : materia.nombre}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {[materia.clave, materia.carrera?.nombre, materia.semestre ? `Semestre ${materia.semestre}` : null, materia.docente?.nombre ? `Docente: ${materia.docente.nombre}` : 'Docente pendiente'].filter(Boolean).join(' · ')}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">{plural(alumnosActivos, 'alumno', 'alumnos')}</p>
          </div>
          <nav aria-label="Ir con esta materia">
            <Link to={grupo ? `/admin/horarios?grupo=${grupo.id}` : '/admin/horarios'}
              className="inline-flex min-h-9 items-center rounded-[10px] border border-border bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted">
              Gestionar horarios
            </Link>
          </nav>
        </header>
        {grupos.length > 1 && (
          <nav aria-label="Grupo" className="flex flex-wrap gap-2">
            {[{ id: null, nombre: 'Todos los grupos' }, ...grupos].map((item) => {
              const activo = grupoId === item.id
              return (
                <button key={item.id ?? 'todos'} type="button" aria-pressed={activo} onClick={() => elegirGrupo(item.id)}
                  className={`min-h-9 rounded-full border px-4 text-sm font-medium transition-colors ${activo
                    ? 'border-primary/30 bg-accent text-primary-ink'
                    : 'border-border bg-card text-foreground hover:bg-muted'}`}>
                  {item.nombre}
                </button>
              )
            })}
          </nav>
        )}
        <AlumnosMateriaCard key={grupo?.id ?? 'todos'} materia={materiaDelGrupo} puedeEditar onActualizado={recargarMateria} />
      </div>
    )
  }

  const esResumen = seccion === 'resumen'
  const unidades = materia.unidades ?? []
  const unidadActiva = unidades.find((unidad) => unidad.status === 'ACTIVA')
  const temarioActivo = datosTemario?.unidades?.find((unidad) => unidad.id === unidadActiva?.id)
  const progreso = temarioActivo?.avance
  const accesos = [
    [Calendar, 'Asistencias', `/asistencias?${contexto}`],
    [ClipboardList, 'Tareas', `/tareas?${contexto}`],
    [GraduationCap, 'Calificaciones', `/calificaciones?${contexto}`],
    [FileText, 'Cierre de curso', `/calificaciones/cierre?${contexto}`],
  ]
  const indicadores = [
    [Users, alumnosActivos, alumnosActivos === 1 ? 'Alumno inscrito' : 'Alumnos inscritos', irA('alumnos')],
    [BookOpen, unidades.length, unidades.length === 1 ? 'Unidad' : 'Unidades', irA('temario')],
    [Calendar, historial.length, historial.length === 1 ? 'Clase registrada' : 'Clases registradas', irA('actividad')],
    [Check, estadisticas?.porcentaje != null && historial.length ? `${estadisticas.porcentaje}%` : '—', 'Asistencia', accesos[0][2]],
  ]

  return (
    <div className="min-w-0">
      <Link to="/materias" className="mb-4 inline-flex min-h-9 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" /> Mis materias
      </Link>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground">
            {materia.clave && <span className="font-semibold text-primary-ink">{materia.clave}</span>}
            {materia.semestre ? <span>Semestre {materia.semestre}</span> : null}
          </p>
          <h1 className="mt-1 wrap-anywhere text-[clamp(1.75rem,3.15vw,3rem)] leading-[1.12] font-semibold tracking-[-0.04em] text-foreground">{materia.nombre}</h1>
          {materia.carrera?.nombre && <p className="mt-1.5 text-sm text-muted-foreground">{materia.carrera.nombre}</p>}
        </div>
        {grupos.length > 0 && (
          <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground sm:min-w-40 sm:flex-col sm:items-stretch sm:gap-1">
            Grupo
            <span className="relative flex items-center">
              <Users className="pointer-events-none absolute left-3 size-4 text-primary-ink" aria-hidden="true" />
              <select value={grupoId ?? ''}
                onChange={(event) => elegirGrupo(Number(event.target.value) || null)}
                className="min-h-10 w-full appearance-none rounded-[10px] border border-border bg-card pr-9 pl-9 text-sm font-semibold text-foreground">
                <option value="">Todos los grupos</option>
                {grupos.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 size-4" aria-hidden="true" />
            </span>
          </label>
        )}
      </header>

      <nav aria-label="Ir con esta materia" className="mt-4 grid grid-cols-2 gap-2 min-[540px]:flex min-[540px]:flex-wrap">
        {accesos.map((acceso) => {
          const [Icono, nombre, ruta] = acceso
          const icono = <Icono className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          return <Link key={nombre} to={ruta} className={ACCESO}>{icono} {nombre}</Link>
        })}
      </nav>

      <nav aria-label="Secciones de la materia" className="mt-3 flex justify-between gap-2 overflow-x-auto border-b border-border sm:justify-start sm:gap-6">
        {SECCIONES.map(([clave, titulo, corto]) => (
          <Link key={clave} to={irA(clave)} aria-current={seccion === clave ? 'page' : undefined} aria-label={titulo}
            className="inline-flex min-h-11 shrink-0 items-center border-b-2 border-transparent px-0.5 text-xs font-medium text-muted-foreground hover:text-primary-ink focus-visible:outline-offset-[-4px] aria-[current=page]:border-primary-ink aria-[current=page]:font-semibold aria-[current=page]:text-primary-ink sm:text-sm">
            {corto ? <><span className="sm:hidden">{corto}</span><span className="hidden sm:inline">{titulo}</span></> : titulo}
          </Link>
        ))}
      </nav>

      {esResumen && (
        <div className="grid grid-cols-2 gap-y-1 py-3 sm:grid-cols-4 sm:py-4">
          {indicadores.map((indicador) => {
            const [Icono, cifra, etiqueta, ruta] = indicador
            return (
              <Link key={etiqueta} to={ruta} className="flex min-h-10 items-center gap-2 px-2 text-xs text-muted-foreground even:border-l even:border-border hover:text-primary-ink sm:justify-center sm:[&:not(:first-child)]:border-l sm:[&:not(:first-child)]:border-border">
                <Icono className="size-4 shrink-0 text-primary-ink" aria-hidden="true" />
                <span><strong className="mr-0.5 text-base font-semibold text-foreground tabular-nums">{cifra}</strong> {etiqueta}</span>
              </Link>
            )
          })}
        </div>
      )}

      <div hidden={!esResumen && seccion !== 'avisos'}
        className={esResumen ? `grid gap-4 ${grupos.length ? 'lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]' : ''}` : 'mt-4'}>
        <AvisosMateriaCard key={contextoDatos} materia={materiaDelGrupo} resumen={esResumen} verTodos={irA('avisos')} />
        {esResumen && (
          <section className={`${PANEL} flex flex-col items-start`}>
            <div className="flex min-h-9 w-full flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-foreground">Unidad en curso</h2>
              {unidadActiva && <span className="rounded-md bg-success/18 px-2 py-0.5 text-xs font-medium text-success-foreground">Activa</span>}
            </div>
            {unidadActiva ? (
              <div className="mt-3 mb-2 w-full">
                <p className="text-xs text-muted-foreground">Unidad {unidadActiva.orden} de {unidades.length}</p>
                <p className="mt-0.5 wrap-anywhere text-base font-semibold text-foreground">{unidadActiva.nombre}</p>
                {progreso?.total > 0 ? (
                  <>
                    <div className="mt-3 flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
                      Avance del temario <span className="font-medium text-foreground">{progreso.vistos} de {progreso.total} temas</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" role="meter" aria-label="Avance del temario de la unidad activa"
                      aria-valuemin={0} aria-valuemax={progreso.total} aria-valuenow={progreso.vistos}>
                      <div className="h-full bg-primary" style={{ width: `${progreso.porcentaje}%` }} />
                    </div>
                  </>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {errorTemario || (!grupo ? 'Elige un grupo para ver su avance.' : datosTemario ? 'Sin temas registrados.' : 'Cargando avance…')}
                  </p>
                )}
              </div>
            ) : <p className="py-3 text-sm text-muted-foreground">No hay una unidad activa.</p>}
            <Link to={irA('temario')} className={`${ENLACE} mt-auto`}>Ver unidades y temario <ArrowRight className="size-4" aria-hidden="true" /></Link>
          </section>
        )}
      </div>

      {seccion === 'temario' && (
        <div className="mt-4">
          <TemarioCard key={contextoDatos} materia={materia} grupo={grupo} datos={datosTemario} error={errorTemario} puedeEditar
            onTemarioActualizado={() => setRevisionTemario((revision) => revision + 1)}
            onActualizado={async () => {
              await recargarMateria()
              setRevisionTemario((revision) => revision + 1)
            }} />
        </div>
      )}

      {seccion === 'alumnos' && (
        <div className="mt-4">
          <AlumnosMateriaCard key={contextoDatos} materia={materiaDelGrupo} puedeEditar onActualizado={recargarMateria} mostrarBuscador />
        </div>
      )}

      {(esResumen || seccion === 'actividad') && (
        <section className={`${PANEL} mt-4`} aria-labelledby="materia-actividad">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="materia-actividad" className="text-lg font-semibold text-foreground">Actividad reciente</h2>
            {esResumen && <Link to={irA('actividad')} className={ENLACE}>Ver actividad <ArrowRight className="size-4" aria-hidden="true" /></Link>}
          </div>
          <div className="mt-2 grid gap-4 md:grid-cols-2 md:divide-x md:divide-border md:gap-0">
            <div className="min-w-0 md:pr-4">
              <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3">
                <h3 className="text-sm font-semibold text-muted-foreground">Clases recientes</h3>
                {!esResumen && historial.length > 8 && <Link to={accesos[0][2]} className={ENLACE}>Ver las {historial.length} en Asistencias</Link>}
              </div>
              {!esResumen && estadisticas && historial.length > 0 && (
                <p className="text-xs tabular-nums text-muted-foreground">{resumenAsistencia(estadisticas, { justificados: 'siempre' })}</p>
              )}
              {historial.length === 0 ? <p className="py-3 text-sm text-muted-foreground">Todavía no hay clases registradas.</p> : (
                <ul className="divide-y divide-border">
                  {historial.slice(0, esResumen ? 2 : 8).map((sesion) => (
                    <li key={sesion.id}>
                      <ActividadFila icono={Calendar} to={`/docente/pasar-lista/${sesion.id}`}
                        titulo={`${formatDate(sesion.fecha)} · ${sesion.unidad?.nombre ?? 'Sin unidad'}`}
                        detalle={`${grupo ? '' : `${sesion.grupo?.nombre ?? 'Sin grupo'} · `}${resumenAsistencia(sesion.resumen)}`}
                        etiqueta={`Editar lista de asistencia del ${formatDate(sesion.fecha)}`} />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="min-w-0 border-t border-border pt-3 md:border-t-0 md:pt-0 md:pl-4">
              <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3">
                <h3 className="text-sm font-semibold text-muted-foreground">Tareas recientes</h3>
                {!esResumen && <Link to={`/docente/tareas/crear?materiaId=${materia.id}${grupo ? `&grupoId=${grupo.id}` : ''}`} className={ENLACE}>Nueva tarea</Link>}
              </div>
              {tareasDelGrupo.length === 0 ? <p className="py-3 text-sm text-muted-foreground">Todavía no hay tareas para {grupo ? 'este grupo' : 'esta materia'}.</p> : (
                <ul className="divide-y divide-border">
                  {tareasDelGrupo.slice(0, esResumen ? 2 : 8).map((item) => (
                    <li key={item.id}>
                      <ActividadFila icono={ClipboardList} to={`/docente/tareas/${item.id}`} titulo={item.titulo}
                        detalle={`${item.unidadRef?.nombre ?? 'Sin unidad'} · ${item.tieneFechaLimite ? `Límite ${formatDate(item.fechaLimite)}` : 'Sin límite'}`} />
                    </li>
                  ))}
                </ul>
              )}
              {!esResumen && tareasDelGrupo.length > 8 && <Link to={accesos[1][2]} className={ENLACE}>Ver las {tareasDelGrupo.length} en Tareas</Link>}
            </div>
          </div>
        </section>
      )}
    </div>
  )
}

function ActividadFila({ icono, to, titulo, detalle, etiqueta }) {
  const Icono = icono
  return (
    <Link to={to} aria-label={etiqueta ? `${etiqueta}, ${titulo}, ${detalle}` : undefined}
      className="group flex min-h-14 items-center gap-3 rounded-[10px] py-2.5 text-foreground hover:bg-muted/50">
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-accent text-primary-ink">
        <Icono className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 wrap-anywhere">
        <span className="block text-sm font-semibold group-hover:underline">{titulo}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{detalle}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  )
}
