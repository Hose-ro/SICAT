import { Button } from '@/components/ui/button'
import Modal from '@/components/Modal'
import { useEffect, useState } from 'react'
import { CalendarClock, Download } from 'lucide-react'
import api from '../../api/axios'
import HorarioSemanal from '../../components/horario/HorarioSemanal'
import SuscripcionCalendario from '../../components/horario/SuscripcionCalendario'
import { horasSemanales as calcularHorasSemanales } from '../../lib/horarioColors'
import { generarHorarioPdf } from '../../lib/generarHorarioPdf'
import { fechaDeClave } from '../../lib/inicioAlumno'

/** Los próximos días sin clases (30 días): para todos o sólo de algunas materias. */
function DiasSinClases({ dias }) {
  if (!dias.length) return null
  return (
    <section aria-labelledby="dias-sin-clases" className="print-hidden rounded-2xl border border-border bg-card p-5">
      <h2 id="dias-sin-clases" className="text-base font-semibold text-foreground">Próximos días sin clases</h2>
      <ul className="mt-3 divide-y divide-border">
        {[...dias].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((dia) => (
          <li key={dia.fecha} className="py-2.5 text-sm first:pt-0 last:pb-0">
            <p className="font-medium text-foreground first-letter:uppercase">{fechaDeClave(dia.fecha)}</p>
            <p className="text-muted-foreground">
              {dia.institucional ? `${dia.motivo} · sin clases para todos` : `Sin ${dia.materias.join(', ')} · ${dia.motivo}`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function MiHorarioAlumno() {
  const [alumno, setAlumno] = useState(null)
  const [grupo, setGrupo] = useState(null)
  const [horarios, setHorarios] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [detalle, setDetalle] = useState(null)
  const [diasSinClases, setDiasSinClases] = useState([])

  useEffect(() => {
    let cancelled = false
    api
      .get('/horarios/mis-horarios-alumno')
      .then((res) => {
        if (cancelled) return
        setAlumno(res.data.alumno ?? null)
        setGrupo(res.data.grupo ?? null)
        setHorarios(res.data.horarios ?? [])
      })
      .catch((err) => {
        if (cancelled) return
        setError(err.response?.data?.message ?? 'Error al cargar tu horario')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    api.get('/periodos/actual/dias-sin-clases')
      .then((res) => { if (!cancelled) setDiasSinClases(res.data ?? []) })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const horasSemanales = calcularHorasSemanales(horarios)

  const sinGrupo = !loading && !error && !grupo

  return (
    <div className="flex h-full flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6 print:gap-2 print:px-0 print:py-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary-ink">
          <CalendarClock className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-foreground sm:text-2xl">Mi Horario</h1>
          <p className="text-sm text-muted-foreground">
            {loading
              ? 'Cargando...'
              : error
                ? ' '
                : grupo
                  ? `${grupo.nombre} · ${horarios.length} clase${horarios.length !== 1 ? 's' : ''} · ${horasSemanales}h semanales`
                  : 'Sin grupo asignado'}
          </p>
        </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
        {!loading && !error && grupo && <SuscripcionCalendario />}
        {!loading && !error && grupo && horarios.length > 0 && (
          <Button variant="outline"
            type="button"
            onClick={() =>
              generarHorarioPdf({
                nombreArchivo: `Horario - ${alumno?.nombre ?? 'Alumno'}`,
                titulo: 'Horario de clases',
                subtitulo: `${alumno?.nombre ? `${alumno.nombre} · ` : ''}${grupo?.nombre ?? ''} · ${horarios.length} clase${horarios.length !== 1 ? 's' : ''} · ${horasSemanales}h semanales`,
                horarios,
              })
            }
            className="print-hidden inline-flex items-center gap-2 border px-4 py-2 text-sm font-medium shadow-sm duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <Download className="h-4 w-4" />
            Descargar PDF
          </Button>
        )}
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/18 px-4 py-3 text-sm text-destructive-foreground">
          {error}
        </div>
      )}

      {sinGrupo && (
        <div className="flex h-48 items-center justify-center rounded-2xl border border-border bg-card text-sm text-muted-foreground">
          Aún no tienes un grupo asignado. Cuando el administrador te asigne uno, tu horario aparecerá aquí.
        </div>
      )}

      {!loading && !error && grupo && horarios.length === 0 && (
        <div className="flex h-48 items-center justify-center rounded-2xl border border-border bg-card text-sm text-muted-foreground">
          Tu grupo aún no tiene materias asignadas en el horario.
        </div>
      )}

      {!loading && grupo && horarios.length > 0 && <HorarioSemanal horarios={horarios} onSelect={setDetalle} />}
      {!loading && <DiasSinClases dias={diasSinClases} />}

      {detalle && (
        <Modal open onClose={() => setDetalle(null)} title={detalle.materia.nombre}><p className="text-sm text-muted-foreground">{detalle.materia.clave}</p>
            

            <div className="space-y-1 text-sm text-muted-foreground">
              <p>
                <span className="font-medium text-foreground">Docente:</span>{' '}
                {detalle.docente?.nombre ?? 'Sin docente asignado'}
              </p>
              <p>
                <span className="font-medium text-foreground">Aula:</span>{' '}
                {detalle.aula?.nombre ?? 'Sin aula asignada'}
              </p>
              <p>
                <span className="font-medium text-foreground">Días:</span> {detalle.dias}
              </p>
              <p>
                <span className="font-medium text-foreground">Horario:</span> {detalle.horaInicio} –{' '}
                {detalle.horaFin}
              </p>
              {detalle.materia.carrera && (
                <p>
                  <span className="font-medium text-foreground">Carrera:</span> {detalle.materia.carrera.nombre}
                </p>
              )}
            </div>
          </Modal>
      )}
    </div>
  )
}
