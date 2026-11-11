import { useEffect, useMemo, useState } from 'react'
import api from '@/api/axios'
import Modal from '@/components/Modal'
import { Button } from '@/components/ui/button'
import { useAuthStore } from '@/store/authStore'

const plural = (n, uno, varios = `${uno}s`) => `${n} ${n === 1 ? uno : varios}`

const NIVEL = {
  EXCELENTE: 'Excelente',
  NOTABLE: 'Notable',
  BUENO: 'Bueno',
  SUFICIENTE: 'Suficiente',
  INSUFICIENTE: 'Insuficiente',
}

const fechaLarga = (valor) =>
  valor ? new Date(valor).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }) : ''

/** Acreditada / No acreditada / Pendiente, en el mismo binario que el resto de SICAT. */
function Resultado({ resultado }) {
  if (!resultado) return <span className="text-sm text-muted-foreground">Sin acta de cierre</span>
  if (resultado.estado === 'ACREDITADO') {
    return (
      <span className="text-sm">
        <span className="font-semibold text-success-foreground">Acreditada · {resultado.final}</span>
        {resultado.nivel && <span className="text-muted-foreground"> · {NIVEL[resultado.nivel]}</span>}
      </span>
    )
  }
  if (resultado.estado === 'NO_ACREDITADO')
    return <span className="text-sm font-semibold text-destructive-foreground">No acreditada</span>
  return <span className="text-sm text-muted-foreground">Pendiente de segunda oportunidad</span>
}

function MateriasAlumno({ materias }) {
  if (!materias.length)
    return <p className="text-sm text-muted-foreground">No tuviste materias inscritas en este periodo.</p>
  return (
    <ul className="space-y-3">
      {materias.map((item) => (
        <li key={`${item.materia.id}-${item.grupo?.id ?? 'sin-grupo'}`}
          className="rounded-[var(--radius-item)] border border-border bg-card p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="font-semibold text-foreground">{item.materia.nombre}</p>
            <Resultado resultado={item.resultado} />
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {[item.grupo?.nombre, item.docente].filter(Boolean).join(' · ') || item.materia.clave}
          </p>
          {item.asistencia.clases > 0 && (
            <p className="mt-2 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{item.asistencia.porcentaje} % de asistencia</span>
              {' · '}{plural(item.asistencia.clases, 'clase')}, {plural(item.asistencia.faltas, 'falta')}
            </p>
          )}
        </li>
      ))}
    </ul>
  )
}

function Acta({ consulta, onClose }) {
  const [acta, setActa] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!consulta) return undefined
    let vigente = true
    api.get(`/periodos/historial/${consulta.clave}/acta`, { params: { materiaId: consulta.materiaId, grupoId: consulta.grupoId } })
      .then((res) => { if (vigente) setActa(res.data) })
      .catch((err) => { if (vigente) setError(err.response?.data?.message || 'No se pudo abrir el acta.') })
    return () => { vigente = false }
  }, [consulta])

  return (
    <Modal open={Boolean(consulta)} onClose={onClose} wide
      title={acta ? `${acta.materia.nombre} · ${acta.grupo.nombre}` : 'Acta de cierre'}
      description={acta ? `${acta.etiqueta} · ${acta.docente ?? 'Sin docente'} · cerrada el ${fechaLarga(acta.cerradoEn)}` : undefined}>
      {error ? <p role="alert" className="text-sm text-destructive-foreground">{error}</p>
        : !acta ? <p className="text-sm text-muted-foreground">Cargando acta…</p>
        : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {plural(acta.resumen.acreditados, 'acreditado')}, {plural(acta.resumen.noAcreditados, 'no acreditado')}
              {acta.resumen.pendientes > 0 && `, ${plural(acta.resumen.pendientes, 'pendiente')}`}
              {acta.resumen.promedio != null && ` · promedio ${acta.resumen.promedio}`}
            </p>
            <div className="max-h-[60dvh] overflow-auto rounded-[var(--radius-item)] border border-border">
              <table className="w-full min-w-[32rem] text-sm">
                <thead className="sticky top-0 bg-muted text-left text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">Alumno</th>
                    {acta.unidades.map((unidad) => (
                      <th key={unidad.id} scope="col" className="px-2 py-2 text-center font-medium" title={unidad.nombre}>U{unidad.orden}</th>
                    ))}
                    <th scope="col" className="px-3 py-2 text-center font-medium">Final</th>
                    <th scope="col" className="px-3 py-2 font-medium">Resultado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {acta.alumnos.map((fila) => (
                    <tr key={fila.alumno.id}>
                      <td className="px-3 py-2">
                        <span className="block text-foreground">{fila.alumno.nombre}</span>
                        {fila.alumno.numeroControl && <span className="text-xs text-muted-foreground">{fila.alumno.numeroControl}</span>}
                      </td>
                      {acta.unidades.map((unidad) => {
                        const propia = fila.unidades?.find((u) => u.unidadId === unidad.id)
                        return (
                          <td key={unidad.id} className="px-2 py-2 text-center tabular-nums text-foreground">
                            {propia?.calificacion ?? '—'}{propia?.oportunidad === 2 && <sup className="text-muted-foreground">2ª</sup>}
                          </td>
                        )
                      })}
                      <td className="px-3 py-2 text-center font-semibold tabular-nums text-foreground">{fila.final ?? '—'}</td>
                      <td className="px-3 py-2">
                        <Resultado resultado={{ estado: fila.estado, final: fila.final }} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
    </Modal>
  )
}

function Cursos({ clave, cursos, conCarrera }) {
  const [actaAbierta, setActaAbierta] = useState(null)
  const porGrupo = useMemo(() => {
    const grupos = new Map()
    for (const curso of cursos) {
      const lista = grupos.get(curso.grupo.id) ?? { grupo: curso.grupo, cursos: [] }
      lista.cursos.push(curso)
      grupos.set(curso.grupo.id, lista)
    }
    return [...grupos.values()]
  }, [cursos])

  if (!cursos.length)
    return <p className="text-sm text-muted-foreground">No hay cursos registrados en este periodo.</p>

  return (
    <>
      <div className="space-y-5">
        {porGrupo.map(({ grupo, cursos: lista }) => (
          <section key={grupo.id} aria-labelledby={`grupo-${grupo.id}`}>
            <h2 id={`grupo-${grupo.id}`} className="mb-2 text-sm font-semibold text-foreground">
              {grupo.nombre}
              <span className="font-normal text-muted-foreground"> · {grupo.semestre}°{conCarrera && grupo.carrera ? ` · ${grupo.carrera.nombre}` : ''}</span>
            </h2>
            <ul className="divide-y divide-border rounded-[var(--radius-item)] border border-border bg-card">
              {lista.map((curso) => (
                <li key={`${curso.materia.id}-${grupo.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground">{curso.materia.nombre}</p>
                    <p className="text-sm text-muted-foreground">
                      {[curso.docentes.join(', '), plural(curso.inscritos, 'alumno')].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  {curso.acta ? (
                    <>
                      <p className="text-sm text-muted-foreground">
                        <span className="text-foreground">{curso.acta.acreditados}</span> acreditados
                        {curso.acta.noAcreditados > 0 && <>, <span className="text-destructive-foreground">{curso.acta.noAcreditados}</span> no</>}
                        {curso.acta.promedio != null && ` · promedio ${curso.acta.promedio}`}
                      </p>
                      <Button variant="outline" size="sm"
                        onClick={() => setActaAbierta({ clave, materiaId: curso.materia.id, grupoId: grupo.id })}>
                        Ver acta
                      </Button>
                    </>
                  ) : (
                    <span className="text-sm text-muted-foreground">Sin acta de cierre</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <Acta consulta={actaAbierta} onClose={() => setActaAbierta(null)} />
    </>
  )
}

/**
 * Periodos que ya cerró administración, en modo lectura: el alumno ve sus
 * materias con su resultado y asistencia; docente, jefatura y admin, los
 * cursos con su acta de cierre.
 */
export default function PeriodosAnteriores() {
  const rol = useAuthStore((s) => s.user?.rol)
  const [periodos, setPeriodos] = useState(null)
  const [clave, setClave] = useState(null)
  const [detalle, setDetalle] = useState({ clave: null, datos: null, error: '' })
  const [error, setError] = useState('')

  useEffect(() => {
    let vigente = true
    api.get('/periodos/historial')
      .then((res) => {
        if (!vigente) return
        setPeriodos(res.data ?? [])
        setClave(res.data?.[0]?.clave ?? null)
      })
      .catch(() => { if (vigente) setError('No se pudieron cargar los periodos.') })
    return () => { vigente = false }
  }, [])

  useEffect(() => {
    if (!clave) return undefined
    let vigente = true
    api.get(`/periodos/historial/${clave}`)
      .then((res) => { if (vigente) setDetalle({ clave, datos: res.data, error: '' }) })
      .catch((err) => { if (vigente) setDetalle({ clave, datos: null, error: err.response?.data?.message || 'No se pudo cargar el periodo.' }) })
    return () => { vigente = false }
  }, [clave])

  const cargando = clave && detalle.clave !== clave

  return (
    <div className="mx-auto max-w-[60rem]">
      <header className="mb-5 space-y-3">
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">Periodos anteriores</h1>
        {periodos?.length > 0 && (
          <div role="group" aria-label="Periodo" className="flex flex-wrap gap-2">
            {periodos.map((periodo) => (
              <button key={periodo.clave} type="button" aria-pressed={clave === periodo.clave} onClick={() => setClave(periodo.clave)}
                className={`min-h-9 rounded-full border px-3 text-sm font-medium transition-colors ${clave === periodo.clave ? 'border-primary bg-primary/10 text-primary-ink' : 'border-border text-muted-foreground hover:text-foreground'}`}>
                {periodo.etiqueta}
              </button>
            ))}
          </div>
        )}
      </header>

      {error ? <p role="alert" className="text-sm text-destructive-foreground">{error}</p>
        : periodos == null ? <p className="text-sm text-muted-foreground">Cargando…</p>
        : !periodos.length ? (
          <div className="rounded-[var(--radius-card)] border border-dashed border-border px-5 py-10 text-center">
            <p className="font-medium text-foreground">Todavía no hay periodos cerrados</p>
            <p className="mt-1 text-sm text-muted-foreground">Cuando administración cierre el periodo en curso, aquí se podrá consultar.</p>
          </div>
        )
        : cargando ? <p className="text-sm text-muted-foreground">Cargando {clave}…</p>
        : detalle.error ? <p role="alert" className="text-sm text-destructive-foreground">{detalle.error}</p>
        : rol === 'ALUMNO'
          ? <MateriasAlumno materias={detalle.datos.materias} />
          : <Cursos clave={clave} cursos={detalle.datos.cursos} conCarrera={rol !== 'DOCENTE'} />}
    </div>
  )
}
