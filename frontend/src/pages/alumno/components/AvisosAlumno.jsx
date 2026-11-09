import { useEffect, useState } from 'react'
import { Megaphone, Pin } from 'lucide-react'
import { fechaAviso } from '@/lib/avisos'
import api from '../../../api/axios'

// Uno a la vista para no empujar las pestañas; los demás a un toque.
const VISIBLES = 1

/** Avisos del docente para el grupo del alumno (y los que le mandó a él). */
export default function AvisosAlumno({ materiaId }) {
  const [estado, setEstado] = useState({ materiaId: null, items: [] })
  const [verTodos, setVerTodos] = useState(false)

  useEffect(() => {
    let vigente = true
    api.get('/avisos/mios', { params: { materiaId } })
      .then((res) => { if (vigente) setEstado({ materiaId, items: res.data ?? [] }) })
      .catch(() => { if (vigente) setEstado({ materiaId, items: [] }) })
    return () => { vigente = false }
  }, [materiaId])

  // Lo dirigido al alumno primero; después, el orden del servidor (fijados y recientes).
  const avisos = (estado.materiaId === materiaId ? estado.items : [])
    .map((aviso, i) => ({ aviso, i }))
    .sort((a, b) => Number(Boolean(b.aviso.alumnoId)) - Number(Boolean(a.aviso.alumnoId)) || a.i - b.i)
    .map(({ aviso }) => aviso)
  if (!avisos.length) return null
  const mostrados = verTodos ? avisos : avisos.slice(0, VISIBLES)

  return (
    <section aria-labelledby="avisos-alumno" className="rounded-2xl border border-border bg-card p-5">
      <h2 id="avisos-alumno" className="flex items-center gap-2 text-base font-semibold text-foreground">
        <Megaphone className="size-4" aria-hidden="true" />Avisos del docente
      </h2>
      <ul className="mt-2 divide-y divide-border">
        {mostrados.map((aviso) => (
          <li key={aviso.id} className="py-2.5 last:pb-0">
            <p className="flex items-center gap-1.5 font-medium text-foreground">
              {aviso.fijado && <Pin className="size-3.5 shrink-0 text-primary-ink" aria-label="Fijado" />}
              <span className="min-w-0 flex-1">{aviso.titulo}</span>
              {aviso.alumnoId && <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary-ink">Sólo para ti</span>}
            </p>
            <p className="mt-1 max-w-[65ch] whitespace-pre-line text-sm text-muted-foreground">{aviso.cuerpo}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {aviso.docente?.nombre ? `${aviso.docente.nombre} · ` : ''}{fechaAviso(aviso.createdAt)}
            </p>
          </li>
        ))}
      </ul>
      {avisos.length > VISIBLES && (
        <button type="button" aria-expanded={verTodos} onClick={() => setVerTodos((prev) => !prev)} className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-primary-ink underline-offset-4 hover:underline sm:min-h-9">
          {verTodos ? 'Ver menos' : `Ver los ${avisos.length} avisos`}
        </button>
      )}
    </section>
  )
}
