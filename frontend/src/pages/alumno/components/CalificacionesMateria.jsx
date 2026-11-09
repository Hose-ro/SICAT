import DesempenoChip from '@/components/calificaciones/DesempenoChip'
import { TONO } from '@/lib/estadosAlumno'
import { desempenoDe, getCalificacionFinal } from '@/lib/calificacionAlumno'

/** Lo que entregó el docente al cerrar el curso; antes del cierre no se muestra. */
export function ResultadoCurso({ resultado }) {
  if (!resultado) return null
  return (
    <p className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Final del curso</span>
      {typeof resultado.calificacion === 'number' && <span className="text-lg font-semibold tabular-nums text-foreground">{resultado.calificacion}</span>}
      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TONO[resultado.tono]}`}>
        {resultado.etiqueta}{resultado.nivel ? ` · ${resultado.nivel}` : ''}
      </span>
    </p>
  )
}

/** Las unidades de una materia con su calificación, tareas y asistencia. */
export function UnidadesMateria({ unidades }) {
  return (
    <ul className="mt-3 divide-y divide-border border-y border-border">
      {unidades.map((row) => {
        const calificacion = getCalificacionFinal(row)
        return (
          <li key={`${row.materia?.id}-${row.unidad?.id ?? row.unidad?.orden}`} className="grid gap-x-5 gap-y-1 py-3 sm:grid-cols-[9rem_10rem_minmax(0,1fr)] sm:items-center">
            <span className="text-sm font-medium text-foreground">{row.unidad?.nombre}</span>
            <span className="flex items-center gap-2">
              {/* Sin calificación, el chip ya lo dice: no hace falta un guion al lado. */}
              {typeof calificacion === 'number' && <span className="text-lg font-semibold tabular-nums text-foreground">{calificacion}</span>}
              <DesempenoChip estado={desempenoDe(row)} />
            </span>
            <span className="text-sm text-muted-foreground">
              {row.puntosExtra > 0 && <span className="font-medium text-foreground">Incluye +{row.puntosExtra} extra · </span>}
              {row.tareas?.calificadas ?? 0} de {row.tareas?.total ?? 0} tareas calificadas
              {' · '}{row.asistencia?.registradas ? `${row.asistencia.porcentaje} % de asistencia` : 'sin asistencia registrada'}
              {(row.observacionManual || row.observaciones?.[0]) && (
                <span className="block text-foreground">Tu docente: {row.observacionManual || row.observaciones[0]}</span>
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
