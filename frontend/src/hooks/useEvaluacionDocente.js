import { useEffect, useState } from 'react'
import api from '@/api/axios'

/** Lo usa también el Inicio del alumno para avisar que hay evaluaciones pendientes. */
export default function useEvaluacionDocente() {
  const [estado, setEstado] = useState(null)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let vigente = true
    api.get('/evaluacion-docente/pendientes')
      .then(({ data }) => { if (vigente) setEstado(data) })
      .catch(() => { if (vigente) setEstado({ error: true }) })
    return () => { vigente = false }
  }, [version])
  return [estado, () => setVersion((v) => v + 1)]
}
