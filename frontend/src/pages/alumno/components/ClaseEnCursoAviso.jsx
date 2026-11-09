import { Link } from 'react-router-dom'
import { Radio } from 'lucide-react'

const REGISTRO = { ASISTENCIA: 'Asistencia', RETARDO: 'Retardo', FALTA: 'Falta', JUSTIFICADA: 'Justificada' }

/**
 * La clase que el docente acaba de iniciar. Igual en Inicio y en el detalle de
 * la materia. Si ya pasaron lista, dice cómo quedó el alumno.
 */
export default function ClaseEnCursoAviso({ sesion, enlace = false }) {
  const registro = REGISTRO[sesion.miAsistencia]
  const detalle = [
    registro ? `Ya te registraron: ${registro}` : sesion.docente?.nombre && `${sesion.docente.nombre} está pasando lista`,
    sesion.horarioMateria?.aula?.nombre,
    sesion.unidadRef?.nombre,
  ].filter(Boolean).join(' · ')
  const contenido = (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
        <Radio className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-foreground">Clase en curso: {sesion.materia?.nombre}</span>
        {detalle && <span className="block text-sm text-muted-foreground">{detalle}</span>}
      </span>
    </>
  )
  const clase = 'flex items-center gap-3 rounded-2xl border border-primary/35 bg-primary/5 p-4'
  // El aviso se anuncia sin quitarle al enlace su nombre accesible.
  return (
    <div role="status">
      {enlace
        ? <Link to={`/alumno/materias/${sesion.materia?.id}`} className={`${clase} transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40`}>{contenido}</Link>
        : <div className={clase}>{contenido}</div>}
    </div>
  )
}
