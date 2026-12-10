import PageHeader from '@/components/PageHeader'
import PeriodoEscolarCard from '../../components/PeriodoEscolarCard'
import CalendarioClases from '../../components/CalendarioClases'

/**
 * Fechas del periodo y días festivos de toda la institución. Lo que el admin
 * marque aquí deja sin clases a todos los docentes ese día.
 */
export default function CalendarioEscolar() {
  return (
    <div className="flex h-full flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <PageHeader title="Calendario escolar" subtitle="Fechas del periodo y días sin clases para toda la institución." />

      <PeriodoEscolarCard editable />

      <CalendarioClases modo="institucional" />
    </div>
  )
}
