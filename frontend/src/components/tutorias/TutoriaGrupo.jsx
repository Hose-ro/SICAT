import { useCallback, useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import api from '@/api/axios'
import { Button } from '@/components/ui/button'
import { confirmAction, notify } from '@/lib/feedback'
import { MOTIVOS_RIESGO } from '@/pages/jefe-carrera/supervision/estados'

const CAMPO = 'h-10 w-full rounded-[10px] border border-input bg-background px-3 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 sm:text-sm'
const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' })
const fechaLarga = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })
const error = (err, texto) => err.response?.data?.message ?? texto

function NuevaSesion({ grupoId, alumnos, preseleccion, onGuardada }) {
  const [fecha, setFecha] = useState(hoy)
  const [tema, setTema] = useState('')
  const [notas, setNotas] = useState('')
  const [elegidos, setElegidos] = useState(() => new Set(preseleccion))
  const [enviando, setEnviando] = useState(false)
  const alternar = (id) => setElegidos((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  const guardar = async (event) => {
    event.preventDefault()
    setEnviando(true)
    try {
      await api.post(`/tutorias/grupos/${grupoId}/sesiones`, { fecha, tema, notas: notas || undefined, alumnoIds: [...elegidos] })
      setTema(''); setNotas(''); setElegidos(new Set())
      notify('Sesión de tutoría registrada.', 'success')
      onGuardada()
    } catch (err) {
      notify(error(err, 'No se pudo registrar la sesión.'))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-3 rounded-[var(--radius-card)] border border-border bg-card p-4">
      <h3 className="text-sm font-semibold text-foreground">Registrar sesión</h3>
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">Fecha
          <input type="date" required value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} className={CAMPO} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">Tema
          <input required minLength={3} maxLength={200} value={tema} onChange={(e) => setTema(e.target.value)} placeholder="Ej. Plan de estudio para la segunda unidad" className={CAMPO} />
        </label>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">Acuerdos y notas <span className="font-normal text-muted-foreground">(opcional)</span>
        <textarea maxLength={2000} rows={3} value={notas} onChange={(e) => setNotas(e.target.value)} className={`${CAMPO} h-auto py-2`} />
      </label>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-foreground">Alumnos atendidos <span className="font-normal text-muted-foreground">(ninguno = todo el grupo)</span></legend>
        <div className="grid max-h-48 gap-1 overflow-y-auto sm:grid-cols-2">
          {alumnos.map((a) => (
            <label key={a.id} className="flex min-h-11 items-center gap-2 text-sm text-foreground">
              <input type="checkbox" checked={elegidos.has(a.id)} onChange={() => alternar(a.id)} className="size-4" />
              {a.nombre}
            </label>
          ))}
        </div>
      </fieldset>
      <Button type="submit" disabled={enviando}>{enviando ? 'Guardando…' : 'Registrar sesión'}</Button>
    </form>
  )
}

/**
 * Tutoría de un grupo. La jefatura asigna al tutor y consulta la bitácora; el
 * tutor ve a sus alumnos en riesgo y registra sesiones. `riesgos` (jefatura)
 * llega del mapa de riesgo; el tutor lo pide a la API con el mismo criterio.
 */
export default function TutoriaGrupo({ grupoId, esTutor = false, riesgos: riesgosJefatura }) {
  const [estado, setEstado] = useState({ datos: null, error: '' })
  const [riesgosTutor, setRiesgos] = useState(null)
  const riesgos = riesgosJefatura ?? riesgosTutor
  const [version, setVersion] = useState(0)
  const recargar = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let vigente = true
    api.get(`/tutorias/grupos/${grupoId}`)
      .then(({ data }) => { if (vigente) setEstado({ datos: data, error: '' }) })
      .catch((err) => { if (vigente) setEstado({ datos: null, error: error(err, 'No se pudo cargar la tutoría del grupo.') }) })
    return () => { vigente = false }
  }, [grupoId, version])

  useEffect(() => {
    if (!esTutor) return undefined
    let vigente = true
    api.get(`/tutorias/grupos/${grupoId}/riesgo`)
      .then(({ data }) => { if (vigente) setRiesgos(data) })
      .catch(() => { if (vigente) setRiesgos([]) })
    return () => { vigente = false }
  }, [esTutor, grupoId])

  const asignar = async (valor) => {
    try {
      await api.patch(`/tutorias/grupos/${grupoId}/tutor`, { tutorId: valor ? Number(valor) : null })
      notify(valor ? 'Tutor asignado.' : 'Se quitó al tutor del grupo.', 'success')
      recargar()
    } catch (err) {
      notify(error(err, 'No se pudo asignar al tutor.'))
    }
  }

  const borrar = async (sesion) => {
    if (!(await confirmAction({ title: 'Borrar sesión', description: `Se borrará «${sesion.tema}» de la bitácora de tutoría.`, confirmLabel: 'Borrar' }))) return
    try {
      await api.delete(`/tutorias/sesiones/${sesion.id}`)
      recargar()
    } catch (err) {
      notify(error(err, 'No se pudo borrar la sesión.'))
    }
  }

  if (estado.error) return <p role="alert" className="text-sm text-destructive-foreground">{estado.error}</p>
  if (!estado.datos) return <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-muted" aria-busy="true" />
  const { tutor, candidatos, sesiones, alumnos } = estado.datos
  const atendidos = new Map()
  sesiones.forEach((s) => s.alumnos.forEach((a) => { if (!atendidos.has(a.id)) atendidos.set(a.id, s.fecha) }))

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">Tutor del grupo</h2>
          <p className="text-sm text-muted-foreground">{tutor ? tutor.nombre : 'Sin tutor asignado'} · {sesiones.length === 1 ? '1 sesión' : `${sesiones.length} sesiones`}</p>
        </div>
        {!esTutor && (
          <label className="flex min-w-56 flex-col gap-1.5 text-sm font-medium text-foreground">
            Asignar tutor
            <select value={tutor?.id ?? ''} onChange={(e) => asignar(e.target.value)} className={CAMPO}>
              <option value="">Sin tutor</option>
              {tutor && !candidatos.some((c) => c.id === tutor.id) && <option value={tutor.id}>{tutor.nombre}</option>}
              {candidatos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </label>
        )}
      </section>

      <section aria-labelledby="tutoria-riesgo">
        <h2 id="tutoria-riesgo" className="mb-2 text-base font-semibold text-foreground">Alumnos en riesgo</h2>
        {riesgos === null ? <div className="h-16 animate-pulse rounded-[var(--radius-item)] bg-muted" aria-busy="true" />
          : !riesgos.length ? <p className="text-sm text-muted-foreground">Ningún alumno del grupo está en riesgo.</p>
          : (
            <ul className="divide-y divide-border rounded-[var(--radius-item)] border border-border">
              {riesgos.map((a) => (
                <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 p-3 text-sm">
                  <span className="font-medium text-foreground">{a.nombre}</span>
                  <span className="text-xs text-muted-foreground">{a.motivos.map((m) => MOTIVOS_RIESGO[m] ?? m).join(' · ')}{a.materias?.length ? ` · ${a.materias.join(', ')}` : ''}</span>
                  <span className={atendidos.has(a.id) ? 'text-xs text-success-foreground' : 'text-xs text-warning-foreground'}>
                    {atendidos.has(a.id) ? `Atendido en tutoría el ${fechaLarga(atendidos.get(a.id))}` : 'Sin sesión de tutoría'}
                  </span>
                </li>
              ))}
            </ul>
          )}
      </section>

      {esTutor && (
        <NuevaSesion key={(riesgos ?? []).length} grupoId={grupoId} alumnos={alumnos}
          preseleccion={(riesgos ?? []).filter((a) => !atendidos.has(a.id) && alumnos.some((x) => x.id === a.id)).map((a) => a.id)}
          onGuardada={recargar} />
      )}

      <section aria-labelledby="tutoria-bitacora">
        <h2 id="tutoria-bitacora" className="mb-2 text-base font-semibold text-foreground">Bitácora de tutoría</h2>
        {!sesiones.length ? <p className="text-sm text-muted-foreground">{esTutor ? 'Todavía no registras sesiones.' : 'El tutor todavía no registra sesiones.'}</p> : (
          <ul className="divide-y divide-border rounded-[var(--radius-item)] border border-border">
            {sesiones.map((s) => (
              <li key={s.id} className="space-y-1 p-3 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="font-medium text-foreground">{s.tema}</p>
                  <span className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
                    {fechaLarga(s.fecha)}
                    {s.propia && (
                      <Button variant="ghost" size="sm" type="button" aria-label={`Borrar la sesión «${s.tema}»`} onClick={() => borrar(s)}>
                        <Trash2 aria-hidden="true" />
                      </Button>
                    )}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{s.alumnos.length ? s.alumnos.map((a) => a.nombre).join(', ') : 'Todo el grupo'}{s.tutor && !s.propia ? ` · ${s.tutor}` : ''}</p>
                {s.notas && <p className="whitespace-pre-line text-sm text-foreground">{s.notas}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
