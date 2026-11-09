import { AlertTriangle } from 'lucide-react'
import { RIESGO_FALTAS, textoMargenRiesgo } from '../../../lib/estadosAlumno'

/**
 * Riesgo por faltas dicho en clases: «A 2 faltas o retardos de entrar en
 * riesgo» o, ya en riesgo, cuántas asistencias seguidas lo sacan.
 * `resumen` trae total, faltas y retardos registrados.
 */
export default function MargenRiesgo({ resumen, className = '' }) {
  const margen = textoMargenRiesgo(resumen ?? {})
  if (!margen) return null
  const tono = margen.tono === 'alerta' ? 'text-destructive-foreground' : 'text-warning-foreground'
  return (
    <div className={`text-sm ${tono} ${className}`}>
      {margen.tono === 'alerta' && (
        <p className="flex items-center gap-1.5 font-medium">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />{RIESGO_FALTAS}
        </p>
      )}
      <p className={margen.tono === 'alerta' ? 'pl-5' : 'flex items-center gap-1.5 font-medium'}>
        {margen.tono !== 'alerta' && <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />}
        {margen.texto}
      </p>
    </div>
  )
}
