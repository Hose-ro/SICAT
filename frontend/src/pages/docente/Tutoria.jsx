import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { GraduationCap } from 'lucide-react'
import api from '@/api/axios'
import TutoriaGrupo from '@/components/tutorias/TutoriaGrupo'

/** Grupos de los que el docente es tutor; no se muestra si no tiene ninguno. */
export function GruposTutorados() {
  const [grupos, setGrupos] = useState([])
  useEffect(() => {
    let vigente = true
    api.get('/tutorias/mis-grupos').then(({ data }) => { if (vigente) setGrupos(data) }).catch(() => {})
    return () => { vigente = false }
  }, [])
  if (!grupos.length) return null
  return (
    <section aria-labelledby="tutoria-grupos" className="rounded-[var(--radius-card)] border border-border bg-card p-4">
      <h2 id="tutoria-grupos" className="mb-2 flex items-center gap-2 text-base font-semibold text-foreground">
        <GraduationCap className="size-4" aria-hidden="true" />Tutoría
      </h2>
      <ul className="flex flex-wrap gap-2">
        {grupos.map((g) => (
          <li key={g.id}>
            <Link to={`/docente/tutoria/${g.id}`} className="inline-flex min-h-11 items-center rounded-[10px] border border-border px-3 text-sm font-medium text-foreground hover:bg-muted">
              {g.nombre} · {g._count.sesionesTutoria === 1 ? '1 sesión' : `${g._count.sesionesTutoria} sesiones`}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function Tutoria() {
  const { grupoId } = useParams()
  return (
    <div className="mx-auto max-w-[60rem] space-y-5">
      <header>
        <Link to="/docente/grupos" className="text-sm text-muted-foreground hover:text-foreground">← Mis grupos</Link>
        <h1 className="mt-1 text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">Tutoría</h1>
        <p className="mt-1 text-sm text-muted-foreground">Alumnos en riesgo con el mismo criterio que la jefatura, y la bitácora de tus sesiones.</p>
      </header>
      <TutoriaGrupo key={grupoId} grupoId={Number(grupoId)} esTutor />
    </div>
  )
}
