import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import api from '../../api/axios'
import { proximaClase, tareasPorHacer } from '../../lib/inicioAlumno'
import MargenRiesgo from './components/MargenRiesgo'

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

function Fila({ etiqueta, children }) {
  return (
    <div className="flex gap-3 py-2 text-sm">
      <dt className="w-28 shrink-0 text-muted-foreground">{etiqueta}</dt>
      <dd className="min-w-0 flex-1 text-foreground">{children}</dd>
    </div>
  )
}

/** Una materia en una tarjeta: cómo va y qué sigue. Toda la tarjeta abre el detalle. */
function FichaMateria({ materia, resumen, tareas, clase, avisos }) {
  const urgentes = tareas.filter((t) => t.motivo !== 'pendiente').length
  const conAsistencia = (resumen?.total ?? 0) > 0
  return (
    <li>
      <Link to={`/alumno/materias/${materia.id}`}
        className="group flex h-full flex-col rounded-[var(--radius-card)] border border-border bg-card p-5 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold leading-snug text-foreground">{materia.nombre}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {[materia.clave, materia.docente?.nombre ?? 'Docente por asignar'].filter(Boolean).join(' · ')}
            </p>
          </div>
          <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </div>
        <dl className="mt-3 divide-y divide-border border-t border-border">
          <Fila etiqueta="Asistencia">
            {conAsistencia ? (
              <>
                <span className={resumen.enRiesgo ? 'font-medium text-destructive-foreground' : ''}>
                  {resumen.porcentaje} % · {plural(resumen.faltas, 'falta', 'faltas')}
                  {resumen.retardos > 0 && ` · ${plural(resumen.retardos, 'retardo', 'retardos')}`}
                </span>
                <span role="meter" aria-label={`Asistencia en ${materia.nombre}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={resumen.porcentaje}
                  className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <span className={`block h-full rounded-full ${resumen.enRiesgo ? 'bg-destructive' : 'bg-success'}`} style={{ width: `${resumen.porcentaje}%` }} />
                </span>
                {resumen.sinRegistro > 0 && (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {plural(resumen.sinRegistro, 'clase sin lista de asistencia', 'clases sin lista de asistencia')}
                  </span>
                )}
              </>
            ) : <span className="text-muted-foreground">Sin listas de asistencia aún</span>}
          </Fila>
          <Fila etiqueta="Por hacer">
            {tareas.length
              ? <>{plural(tareas.length, 'tarea', 'tareas')}{urgentes > 0 && <span className="font-medium text-warning-foreground"> · {urgentes} {urgentes === 1 ? 'urge' : 'urgen'}</span>}</>
              : <span className="text-muted-foreground">Nada pendiente</span>}
          </Fila>
          {avisos.length > 0 && (
            <Fila etiqueta="Avisos">
              <span className="font-medium">{avisos.some((a) => a.alumnoId) ? 'Uno es sólo para ti' : plural(avisos.length, 'aviso nuevo', 'avisos nuevos')}</span>
              <span className="block truncate text-muted-foreground">{avisos[0].titulo}</span>
            </Fila>
          )}
          <Fila etiqueta="Próxima clase">
            {clase
              ? `${clase.cuando} ${clase.horaInicio}${clase.aula ? ` · ${clase.aula}` : ''}`
              : <span className="text-muted-foreground">Sin horario</span>}
          </Fila>
        </dl>
        <MargenRiesgo resumen={resumen} className="mt-3" />
      </Link>
    </li>
  )
}

/** Lo que antes decía Asistencias: el porcentaje general y dónde hay riesgo. */
function ResumenGeneral({ fichas }) {
  const total = fichas.reduce((acc, { resumen }) => {
    for (const clave of ['asistencias', 'faltas', 'retardos', 'total']) acc[clave] += resumen?.[clave] ?? 0
    return acc
  }, { asistencias: 0, faltas: 0, retardos: 0, total: 0 })
  const enRiesgo = fichas.filter((f) => f.resumen?.enRiesgo).length
  return (
    <p className="mt-1 text-sm text-muted-foreground">
      {plural(fichas.length, 'materia', 'materias')}
      {total.total > 0 && <> · <span className="font-semibold text-foreground">{Math.round((total.asistencias / total.total) * 100)} %</span> de asistencia · {plural(total.faltas, 'falta', 'faltas')} · {plural(total.retardos, 'retardo', 'retardos')}</>}
      {enRiesgo > 0 && <span className="font-medium text-destructive-foreground"> · en riesgo en {plural(enRiesgo, 'materia', 'materias')}</span>}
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
        asistencias: valor(asistencias, []),
        tareas: valor(tareas, []),
        horarios: valor(horario, {}).horarios ?? [],
        avisos: valor(avisos, []),
      })
    })
    return () => { vigente = false }
  }, [])

  const fichas = useMemo(() => {
    if (!datos) return []
    const pendientes = tareasPorHacer(datos.tareas, ahora)
    return [...datos.materias]
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      .map((materia) => ({
        materia,
        resumen: datos.asistencias.find((a) => a.materia?.id === materia.id)?.resumen ?? null,
        tareas: pendientes.filter((t) => (t.tarea.materiaId ?? t.tarea.materia?.id) === materia.id),
        clase: proximaClase(datos.horarios, materia.id, ahora),
        // Los de la última semana; el servidor ya los trae del más reciente al más viejo.
        avisos: datos.avisos.filter((a) => a.materia?.id === materia.id && ahora - new Date(a.createdAt) <= 7 * 86400000),
      }))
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
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-52 animate-pulse rounded-[var(--radius-card)] border border-border bg-card" />)}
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
