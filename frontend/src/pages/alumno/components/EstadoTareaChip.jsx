import { TONO } from '../../../lib/estadosAlumno'

/** Chip de estado de tarea con el mismo nombre y color en todas las páginas del alumno. */
export default function EstadoTareaChip({ estado, className = '' }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${TONO[estado.tono]} ${className}`}>
      {estado.etiqueta}
    </span>
  )
}
