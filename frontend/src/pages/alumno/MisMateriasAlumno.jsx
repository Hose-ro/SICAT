import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import api from '../../api/axios'
import { proximaClase, tareasPorHacer } from '../../lib/inicioAlumno'
import { RIESGO_FALTAS } from '../../lib/estadosAlumno'

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

function FichaMateria({ materia, resumen, tareas, urgente, clase, avisos, asistenciaDisponible, horarioDisponible }) {
  const titulo = `materia-alumno-${materia.id}`
  const referencia = [materia.docente?.nombre, materia.clave].filter(Boolean).join(' · ')
  const horario = clase
    ? [clase.cuando, clase.horaInicio, clase.aula].filter(Boolean).join(' · ')
    : horarioDisponible ? 'Sin horario asignado' : 'Horario no disponible'
  const asistencia = resumen?.total > 0
    ? `${resumen.porcentaje} % de asistencia`
    : asistenciaDisponible ? 'Sin listas de asistencia' : 'Asistencia no disponible'
  const pendientes = tareas?.length
    ? plural(tareas.length, 'tarea pendiente', 'tareas pendientes')
    : tareas ? 'Sin pendientes' : 'Tareas no disponibles'

  let aviso = null
  if (resumen?.enRiesgo) aviso = RIESGO_FALTAS
  else if (urgente) aviso = `Tarea · ${urgente.estado.etiqueta}`
  else if (avisos.some((a) => a.alumnoId)) aviso = 'Aviso personal'
  else if (avisos.length) aviso = plural(avisos.length, 'aviso reciente', 'avisos recientes')

  return (
    <li className="min-w-0">
      <Link to={`/alumno/materias/${materia.id}`} aria-labelledby={titulo}
        className="block h-full rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-muted/40
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-[18px]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={titulo} className="text-base leading-snug font-semibold tracking-tight text-foreground wrap-anywhere">
              {materia.nombre}
            </h2>
            {referencia && <p className="mt-0.5 text-xs text-muted-foreground wrap-anywhere">{referencia}</p>}
          </div>
          <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </div>

        <p className="mt-3 text-sm text-foreground tabular-nums wrap-anywhere">
          {clase && <span className="sr-only">Próxima clase </span>}
          {horario}
        </p>
        <p className="mt-1 text-xs text-muted-foreground tabular-nums">
          <span>{asistencia}</span> <span aria-hidden="true">·</span> <span>{pendientes}</span>
        </p>
        {aviso && (
          <p className={`mt-2 text-xs font-medium ${resumen?.enRiesgo ? 'text-destructive-foreground' : 'text-muted-foreground'}`}>
            {aviso}
          </p>
        )}
      </Link>
    </li>
  )
}

function ResumenGeneral({ fichas }) {
  const { asistencias, total } = fichas.reduce((acc, { resumen }) => ({
    asistencias: acc.asistencias + (resumen?.asistencias ?? 0),
    total: acc.total + (resumen?.total ?? 0),
  }), { asistencias: 0, total: 0 })

  return (
    <p className="mt-1 text-sm text-muted-foreground">
      {plural(fichas.length, 'materia', 'materias')}
      {total > 0 && ` · ${Math.round((asistencias / total) * 100)} % de asistencia general`}
    </p>
  )
}

/** Las materias del alumno como punto de entrada a cada una. */
export default function MisMateriasAlumno() {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const ahora = useMemo(() => new Date(), [])

  useEffect(() => {
    let vigente = true
    // Sólo la lista de materias es indispensable; lo demás completa la ficha.
    Promise.allSettled([
      api.get('/materias/para-alumno'),
      api.get('/asistencias/mis-resumen'),
      api.get('/tareas/mis-tareas'),
      api.get('/horarios/mis-horarios-alumno'),
      api.get('/avisos/mios'),
    ]).then(([materias, asistencias, tareas, horario, avisos]) => {
      if (!vigente) return
      if (materias.status !== 'fulfilled') {
        setError('No se pudieron cargar tus materias. Recarga la página.')
        return
      }
      const valor = (r, fallback) => (r.status === 'fulfilled' ? r.value.data ?? fallback : fallback)
      setDatos({
        materias: materias.value.data ?? [],
        asistencias: valor(asistencias, null),
        tareas: valor(tareas, null),
        horarios: horario.status === 'fulfilled' ? horario.value.data?.horarios ?? [] : null,
        avisos: valor(avisos, []),
      })
    })
    return () => { vigente = false }
  }, [])

  const fichas = useMemo(() => {
    if (!datos) return []
    const pendientes = datos.tareas && tareasPorHacer(datos.tareas, ahora)
    return datos.materias
      .map((materia) => {
        const tareas = pendientes?.filter((t) => (t.tarea.materiaId ?? t.tarea.materia?.id) === materia.id) ?? null
        return {
          materia,
          resumen: datos.asistencias?.find((a) => a.materia?.id === materia.id)?.resumen ?? null,
          asistenciaDisponible: datos.asistencias !== null,
          tareas,
          urgente: tareas?.find((t) => t.motivo !== 'pendiente'),
          clase: datos.horarios && proximaClase(datos.horarios, materia.id, ahora),
          horarioDisponible: datos.horarios !== null,
          // Los de la última semana; el servidor ya los trae del más reciente al más viejo.
          avisos: datos.avisos.filter((a) => a.materia?.id === materia.id && ahora - new Date(a.createdAt) <= 7 * 86400000),
        }
      })
      .sort((a, b) =>
        Number(Boolean(b.resumen?.enRiesgo)) - Number(Boolean(a.resumen?.enRiesgo)) ||
        Number(Boolean(b.urgente)) - Number(Boolean(a.urgente)) ||
        a.materia.nombre.localeCompare(b.materia.nombre, 'es'),
      )
  }, [datos, ahora])

  return (
    <div className="mx-auto max-w-[76rem] space-y-5">
      <header>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">Mis materias</h1>
        {datos && fichas.length > 0 && <ResumenGeneral fichas={fichas} />}
      </header>
      {error ? (
        <p role="alert" className="text-sm text-destructive-foreground">{error}</p>
      ) : !datos ? (
        <div role="status" aria-label="Cargando tus materias" className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-36 rounded-2xl border border-border bg-card motion-safe:animate-pulse" />)}
        </div>
      ) : fichas.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Aún no estás inscrito en ninguna materia. Cuando tu grupo tenga materias asignadas, aparecerán aquí.
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {fichas.map((ficha) => <FichaMateria key={ficha.materia.id} {...ficha} />)}
        </ul>
      )}
    </div>
  )
}
