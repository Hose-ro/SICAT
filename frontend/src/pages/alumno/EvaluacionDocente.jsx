import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import api from '@/api/axios'
import { Button } from '@/components/ui/button'
import { notify } from '@/lib/feedback'
import useEvaluacionDocente from '@/hooks/useEvaluacionDocente'

const ESCALA = [
  [1, 'Totalmente en desacuerdo'],
  [2, 'En desacuerdo'],
  [3, 'Ni de acuerdo ni en desacuerdo'],
  [4, 'De acuerdo'],
  [5, 'Totalmente de acuerdo'],
]
const fecha = (iso) => new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })


function Formulario({ materia, preguntas, onEnviada }) {
  const [respuestas, setRespuestas] = useState(() => preguntas.map(() => null))
  const [enviando, setEnviando] = useState(false)
  const completas = respuestas.every(Boolean)

  const enviar = async (event) => {
    event.preventDefault()
    setEnviando(true)
    try {
      const { data } = await api.post('/evaluacion-docente', { materiaId: materia.materiaId, respuestas })
      notify(data.message, 'success')
      onEnviada()
    } catch (err) {
      notify(err.response?.data?.message ?? 'No se pudo enviar la evaluación.')
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      {preguntas.map((pregunta, i) => (
        <fieldset key={pregunta} className="space-y-2">
          <legend className="text-sm font-medium text-foreground">{i + 1}. {pregunta}</legend>
          <div className="grid grid-cols-5 gap-1.5">
            {ESCALA.map(([valor, texto]) => (
              <label key={valor} title={texto}
                className="flex min-h-11 cursor-pointer items-center justify-center rounded-[10px] border border-border text-sm font-semibold tabular-nums text-foreground has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40">
                <input type="radio" name={`${materia.materiaId}-${i}`} value={valor} className="sr-only" required
                  checked={respuestas[i] === valor} onChange={() => setRespuestas((r) => r.map((x, j) => (j === i ? valor : x)))} />
                {valor}<span className="sr-only">: {texto}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <Button type="submit" disabled={!completas || enviando}>{enviando ? 'Enviando…' : 'Enviar evaluación'}</Button>
    </form>
  )
}

export default function EvaluacionDocente() {
  const [estado, recargar] = useEvaluacionDocente()
  const [abierta, setAbierta] = useState(null)

  const pendientes = estado?.materias?.filter((m) => !m.respondida) ?? []
  return (
    <div className="mx-auto max-w-[48rem] space-y-5">
      <header>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">Evaluación docente</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Es anónima: sólo la jefatura de carrera ve promedios, y sólo con al menos tres respuestas. Nadie ve quién respondió.
        </p>
      </header>

      {!estado ? <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-muted" aria-busy="true" />
        : estado.error ? <p role="alert" className="text-sm text-destructive-foreground">No se pudo cargar la evaluación docente.</p>
        : !estado.abierta ? (
          <p className="rounded-[var(--radius-card)] border border-border bg-card p-4 text-sm text-muted-foreground">
            La evaluación abre el {fecha(estado.abre)} y cierra el {fecha(estado.cierra)}.
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">Abierta hasta el {fecha(estado.cierra)}. Escala: 1 totalmente en desacuerdo, 5 totalmente de acuerdo.</p>
            <ul className="space-y-3">
              {estado.materias.map((m) => (
                <li key={m.materiaId} className="rounded-[var(--radius-card)] border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-foreground">{m.materia}</p>
                      <p className="text-sm text-muted-foreground">{m.docente.nombre}{m.grupo ? ` · ${m.grupo}` : ''}</p>
                    </div>
                    {m.respondida ? (
                      <span className="flex items-center gap-1.5 text-sm text-success-foreground"><CheckCircle2 className="size-4" aria-hidden="true" />Evaluada</span>
                    ) : abierta !== m.materiaId && (
                      <Button variant="outline" type="button" onClick={() => setAbierta(m.materiaId)}>Evaluar</Button>
                    )}
                  </div>
                  {abierta === m.materiaId && !m.respondida && (
                    <div className="mt-4 border-t border-border pt-4">
                      <Formulario materia={m} preguntas={estado.preguntas} onEnviada={() => { setAbierta(null); recargar() }} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {!estado.materias.length && <p className="text-sm text-muted-foreground">No tienes materias con docente asignado en este periodo.</p>}
            {estado.materias.length > 0 && !pendientes.length && <p role="status" className="text-sm text-success-foreground">Evaluaste a todos tus docentes. Gracias.</p>}
          </>
        )}
    </div>
  )
}
