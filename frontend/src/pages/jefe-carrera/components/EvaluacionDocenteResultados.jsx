import { useEffect, useState } from 'react'
import { FileText, Plus, Trash2 } from 'lucide-react'
import api from '@/api/axios'
import { Button } from '@/components/ui/button'
import { descargarArchivo, mensajeDeBlob } from '@/lib/descargas'
import { confirmAction, notify } from '@/lib/feedback'
import { claveFecha, hoyClave, sumarDias } from '../supervision/formato'
import { Aviso, Esqueleto, SeccionTitulo, Vacio, campoClass } from '../supervision/ui'
import { mensajeError } from '../supervision/useJefatura'

const valor = (n) => (n == null ? '—' : n.toFixed(2))
const dia = (iso) => new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })

const MAXIMO_PREGUNTAS = 15

/** Preguntas numeradas; se pueden escribir, quitar y agregar. */
function EditorPreguntas({ preguntas, onChange }) {
  const cambiar = (i, texto) => onChange(preguntas.map((p, j) => (j === i ? texto : p)))
  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-medium text-muted-foreground">Preguntas (escala del 1 al 5)</legend>
      <ol className="space-y-2">
        {preguntas.map((p, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="w-6 shrink-0 text-right text-xs tabular-nums text-muted-foreground" aria-hidden="true">{i + 1}.</span>
            <input type="text" required maxLength={200} value={p} aria-label={`Pregunta ${i + 1}`}
              onChange={(e) => cambiar(i, e.target.value)} className={`${campoClass} h-11 min-w-0 flex-1`} />
            <Button type="button" variant="ghost" size="sm" disabled={preguntas.length === 1}
              aria-label={`Quitar la pregunta ${i + 1}`} onClick={() => onChange(preguntas.filter((_, j) => j !== i))}>
              <Trash2 aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ol>
      <Button type="button" variant="outline" size="sm" disabled={preguntas.length >= MAXIMO_PREGUNTAS}
        onClick={() => onChange([...preguntas, ''])}>
        <Plus aria-hidden="true" />Agregar pregunta
      </Button>
    </fieldset>
  )
}

/** La jefatura decide si se aplica, en qué fechas y con qué preguntas; sin activarla los alumnos no ven nada. */
function Aplicacion({ j }) {
  const [estado, setEstado] = useState({ cargando: true, datos: null, error: '' })
  const [form, setForm] = useState(null)
  const [guardando, setGuardando] = useState(false)
  // La carrera llega de la URL como texto; el cuerpo del PUT la valida como entero.
  const llave = { carreraId: Number(j.carreraId), periodo: j.periodo }

  useEffect(() => {
    let vigente = true
    api.get('/evaluacion-docente/aplicacion', { params: { carreraId: j.carreraId, periodo: j.periodo } })
      .then(({ data }) => { if (vigente) setEstado({ cargando: false, datos: data, error: '' }) })
      .catch((e) => { if (vigente) setEstado({ cargando: false, datos: null, error: mensajeError(e, 'No se pudo consultar si la evaluación docente está activa.') }) })
    return () => { vigente = false }
  }, [j.carreraId, j.periodo])

  const guardar = async (event) => {
    event.preventDefault()
    setGuardando(true)
    try {
      const { preguntas, ...fechas } = form
      const { data } = await api.put('/evaluacion-docente/aplicacion', { ...llave, ...fechas, ...(estado.datos.conRespuestas ? {} : { preguntas }) })
      notify(estado.datos.activa ? 'Evaluación docente actualizada.' : 'Evaluación docente activada.', 'success')
      setEstado({ cargando: false, datos: data, error: '' })
      setForm(null)
    } catch (e) {
      notify(mensajeError(e, 'No se pudo guardar la evaluación docente.'))
    } finally {
      setGuardando(false)
    }
  }

  const desactivar = async () => {
    const ok = await confirmAction({
      title: '¿Desactivar la evaluación docente?',
      description: 'Los alumnos dejan de verla y no reciben ningún aviso. Las preguntas y las respuestas que ya llegaron se conservan.',
      confirmLabel: 'Desactivar',
    })
    if (!ok) return
    try {
      await api.delete('/evaluacion-docente/aplicacion', { params: llave })
      setEstado((s) => ({ ...s, datos: { ...s.datos, activa: null } }))
      notify('Evaluación docente desactivada.', 'success')
    } catch (e) {
      notify(mensajeError(e, 'No se pudo desactivar la evaluación docente.'))
    }
  }

  if (estado.cargando) return null
  if (estado.error) return <Aviso tono="error" titulo={estado.error} />
  const { activa: fechas, preguntas, conRespuestas } = estado.datos
  const ahora = new Date()
  const titulo = !fechas ? 'Desactivada'
    : ahora < new Date(fechas.abre) ? `Programada del ${dia(fechas.abre)} al ${dia(fechas.cierra)}`
      : ahora > new Date(fechas.cierra) ? `Terminó el ${dia(fechas.cierra)}`
        : `Abierta del ${dia(fechas.abre)} al ${dia(fechas.cierra)}`
  const nota = !fechas ? 'Los alumnos no ven la evaluación ni ningún aviso hasta que la actives.'
    : ahora < new Date(fechas.abre) ? 'Los alumnos no ven nada hasta el día de apertura.'
      : ahora > new Date(fechas.cierra) ? 'Los alumnos ya no la ven.'
        : 'Los alumnos la ven en su Inicio mientras tengan materias por evaluar.'
  const fijas = 'Ya hay respuestas en este periodo: las preguntas quedan fijas para no mezclar resultados.'

  return (
    <div className="rounded-[var(--radius-item)] border border-border bg-card px-5 py-4 text-sm">
      <p className="font-semibold text-foreground">Aplicación: {titulo}</p>
      <p className="mt-1 text-muted-foreground">{nota}</p>
      {form ? (
        <form onSubmit={guardar} className="mt-4 space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">Abre el
              <input type="date" required value={form.abre} onChange={(e) => setForm((f) => ({ ...f, abre: e.target.value }))} className={`${campoClass} h-11 w-auto`} />
            </label>
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">Cierra el
              <input type="date" required min={form.abre} value={form.cierra} onChange={(e) => setForm((f) => ({ ...f, cierra: e.target.value }))} className={`${campoClass} h-11 w-auto`} />
            </label>
          </div>
          {conRespuestas
            ? <ListaPreguntas preguntas={preguntas} nota={fijas} />
            : <EditorPreguntas preguntas={form.preguntas} onChange={(lista) => setForm((f) => ({ ...f, preguntas: lista }))} />}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={guardando}>{guardando ? 'Guardando…' : fechas ? 'Guardar cambios' : 'Activar'}</Button>
            <Button type="button" variant="ghost" onClick={() => setForm(null)}>Cancelar</Button>
          </div>
        </form>
      ) : (
        <>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-medium text-primary-ink">Ver las {preguntas.length} preguntas</summary>
            <ListaPreguntas preguntas={preguntas} nota={conRespuestas ? fijas : null} />
          </details>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" variant={fechas ? 'outline' : 'default'}
              onClick={() => setForm({
                ...(fechas ? { abre: claveFecha(new Date(fechas.abre)), cierra: claveFecha(new Date(fechas.cierra)) } : { abre: hoyClave(), cierra: sumarDias(hoyClave(), 14) }),
                preguntas,
              })}>
              {fechas ? (conRespuestas ? 'Cambiar fechas' : 'Cambiar fechas o preguntas') : 'Activar evaluación'}
            </Button>
            {fechas && <Button type="button" variant="ghost" onClick={desactivar}>Desactivar</Button>}
          </div>
        </>
      )}
    </div>
  )
}

function ListaPreguntas({ preguntas, nota }) {
  return (
    <div className="mt-2 space-y-2">
      <ol className="list-decimal space-y-1 pl-6 text-foreground">
        {preguntas.map((p) => <li key={p}>{p}</li>)}
      </ol>
      {nota && <p className="text-xs text-muted-foreground">{nota}</p>}
    </div>
  )
}

/** Promedios anónimos de la evaluación docente; con menos de `minimo` respuestas no se muestran. */
export default function EvaluacionDocenteResultados({ j }) {
  const [estado, setEstado] = useState({ datos: null, error: '' })
  const [descarga, setDescarga] = useState({ activa: false, error: '' })

  useEffect(() => {
    let vigente = true
    api.get('/evaluacion-docente/resultados', { params: { carreraId: j.carreraId, periodo: j.periodo } })
      .then(({ data }) => { if (vigente) setEstado({ datos: data, error: '' }) })
      .catch((e) => { if (vigente) setEstado({ datos: null, error: mensajeError(e, 'No se pudieron cargar los resultados de la evaluación docente.') }) })
    return () => { vigente = false }
  }, [j.carreraId, j.periodo])

  const pdf = async () => {
    setDescarga({ activa: true, error: '' })
    try {
      const archivo = await api.get('/evaluacion-docente/resultados/pdf', {
        params: { carreraId: j.carreraId, periodo: j.periodo }, responseType: 'blob',
      })
      descargarArchivo(archivo.data, `SICAT_evaluacion-docente_${j.periodo}.pdf`)
      setDescarga({ activa: false, error: '' })
    } catch (e) {
      setDescarga({ activa: false, error: (await mensajeDeBlob(e.response?.data)) ?? 'No se pudo descargar el PDF.' })
    }
  }

  if (estado.error) return <Aviso tono="error" titulo={estado.error} />
  if (!estado.datos) return <div className="mt-6"><Esqueleto /></div>
  const { docentes, minimo } = estado.datos

  return (
    <section className="mt-6 space-y-4" aria-labelledby="evaluacion-docente">
      <SeccionTitulo id="evaluacion-docente" titulo="Evaluación docente"
        descripcion={`Promedios de 1 a 5, anónimos. Con menos de ${minimo} respuestas no se muestran para proteger a quien respondió.`}
        accion={docentes.length > 0 && (
          <Button type="button" variant="outline" onClick={pdf} disabled={descarga.activa}>
            <FileText aria-hidden="true" />{descarga.activa ? 'Preparando…' : 'Descargar PDF'}
          </Button>
        )} />
      <Aplicacion j={j} />
      {descarga.error && <Aviso tono="error" titulo={descarga.error} />}
      {!docentes.length ? (
        <Vacio titulo="Sin respuestas en este periodo">Los alumnos sólo pueden evaluar mientras la evaluación está activa.</Vacio>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-card)] border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="p-3 font-medium">Docente · materia y grupo</th>
                <th scope="col" className="p-3 text-right font-medium">Respuestas</th>
                <th scope="col" className="p-3 text-right font-medium">Promedio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {docentes.flatMap((d) => [
                <tr key={`d${d.docente.id}`}>
                  <th scope="row" className="p-3 text-left font-semibold text-foreground">{d.docente.nombre}</th>
                  <td className="p-3 text-right tabular-nums">{d.respuestas}</td>
                  <td className="p-3 text-right font-semibold tabular-nums">{valor(d.promedio)}</td>
                </tr>,
                ...d.grupos.map((g) => (
                  <tr key={`d${d.docente.id}-${g.materia}-${g.grupo}`} className="text-muted-foreground">
                    <td className="p-3 pl-6">{g.materia} · {g.grupo}</td>
                    <td className="p-3 text-right tabular-nums">{g.respuestas}</td>
                    <td className="p-3 text-right tabular-nums">{valor(g.promedio)}</td>
                  </tr>
                )),
              ])}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
