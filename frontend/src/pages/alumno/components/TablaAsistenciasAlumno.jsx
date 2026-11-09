import { Button } from '@/components/ui/button'
import Modal from '@/components/Modal'
import { notify } from '@/lib/feedback'
import { useEffect, useState } from 'react'
import { useAsistenciaStore } from '../../../store/asistenciaStore'
import { AlertTriangle } from 'lucide-react'
import { RIESGO_FALTAS, estaEnRiesgo } from '../../../lib/estadosAlumno'

const ESTADO_CONFIG = {
  ASISTENCIA: { label: 'Asistencia', bg: 'bg-success/18', text: 'text-success-foreground', dot: 'bg-success' },
  FALTA: { label: 'Falta', bg: 'bg-destructive/18', text: 'text-destructive-foreground', dot: 'bg-destructive' },
  RETARDO: { label: 'Retardo', bg: 'bg-warning/22', text: 'text-warning-foreground', dot: 'bg-warning' },
  JUSTIFICADA: { label: 'Justificada', bg: 'bg-primary/10', text: 'text-primary-ink', dot: 'bg-primary' },
}

function EstadoBadge({ estado }) {
  const cfg = ESTADO_CONFIG[estado]
  if (!cfg) return <span className="text-xs text-muted-foreground">Sin registro</span>
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${cfg.bg} ${cfg.text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  )
}

const COMPROBANTE_ACEPTA = '.pdf,.jpg,.jpeg,.png,.webp'
const COMPROBANTE_MAX = 5 * 1024 * 1024

/** Qué puede hacer el alumno con una falta: justificarla, esperar o reintentar. */
function AccionFalta({ falta, onJustificar }) {
  const estado = falta.justificante?.estado
  if (estado === 'PENDIENTE') {
    return <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">En revisión</span>
  }
  return (
    <Button variant="outline" size="sm" onClick={() => onJustificar(falta)}>
      {estado === 'RECHAZADO' ? 'Enviar otro' : 'Justificar'}
    </Button>
  )
}

function formatDateShort(value) {
  if (!value) return '—'
  return new Date(value).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** «Mar 3 nov»: el día de la semana ayuda a ubicar la clase. */
function fechaFila(value) {
  const texto = new Date(value).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

export default function TablaAsistenciasAlumno({ materiaId }) {
  const { misAsistencias, obtenerMisAsistencias, justificar, loading } = useAsistenciaStore()
  const [unidad, setUnidad] = useState('')
  const [soloAusencias, setSoloAusencias] = useState(false)
  const [justModal, setJustModal] = useState(null)
  const [justText, setJustText] = useState('')
  const [justArchivo, setJustArchivo] = useState(null)
  const [justError, setJustError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    obtenerMisAsistencias(materiaId)
    const interval = setInterval(() => {
      obtenerMisAsistencias(materiaId).catch(() => {})
    }, 20000)
    return () => clearInterval(interval)
  }, [materiaId, obtenerMisAsistencias])

  const unidades = [...new Set(misAsistencias.map((a) => a.unidad).filter(Boolean))].sort((a, b) => a - b)
  const filtradas = unidad
    ? misAsistencias.filter((a) => a.unidad === Number(unidad))
    : misAsistencias
  const visibles = soloAusencias ? filtradas.filter((a) => a.estado === 'FALTA' || a.estado === 'RETARDO') : filtradas

  const totales = filtradas.reduce((acc, a) => {
    if (a.estado) acc[a.estado] = (acc[a.estado] || 0) + 1
    return acc
  }, {})

  const totalRegistrado = Object.values(totales).reduce((s, v) => s + v, 0)
  const pctAsistencia = totalRegistrado > 0
    ? Math.round(((totales.ASISTENCIA ?? 0) / totalRegistrado) * 100)
    : null

  // El riesgo es del periodo completo, no de la unidad elegida.
  const registradas = misAsistencias.filter((a) => a.estado)
  const enRiesgo = estaEnRiesgo(registradas.length, registradas.filter((a) => a.estado === 'FALTA' || a.estado === 'RETARDO').length)
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

  const hoy = new Date().toDateString()
  const asistenciaDeHoy = filtradas.find((a) => new Date(a.fecha).toDateString() === hoy)
  const ausencias = (totales.FALTA ?? 0) + (totales.RETARDO ?? 0)

  const abrirJustificar = (falta) => {
    setJustModal(falta)
    setJustText('')
    setJustArchivo(null)
    setJustError('')
  }
  const cerrarJustificar = () => setJustModal(null)

  const handleJustificar = async () => {
    if (!justText.trim()) return
    setSubmitting(true)
    setJustError('')
    try {
      await justificar(justModal.id, justText.trim(), justArchivo)
      setJustModal(null)
      notify('Justificante enviado a tu docente', 'success')
      obtenerMisAsistencias(materiaId)
    } catch (error) {
      setJustError(error.response?.data?.message || 'No se pudo enviar. Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      {asistenciaDeHoy?.suspendida && (
        <div className="rounded-2xl border border-border bg-muted/50 px-4 py-3 text-sm text-foreground">
          Hoy no habrá clases: {asistenciaDeHoy.suspensionMotivo}
        </div>
      )}
      {asistenciaDeHoy?.estado && (
        <p className="flex items-center gap-2 text-sm text-foreground">
          Hoy te registraron: <EstadoBadge estado={asistenciaDeHoy.estado} />
        </p>
      )}

      <div className="text-sm text-muted-foreground">
        <p className="tabular-nums">
          {pctAsistencia !== null && <><span className={`font-semibold ${enRiesgo ? 'text-destructive-foreground' : 'text-foreground'}`}>{pctAsistencia} %</span> de asistencia · </>}
          {plural(totales.FALTA ?? 0, 'falta', 'faltas')} · {plural(totales.RETARDO ?? 0, 'retardo', 'retardos')}
          {(totales.JUSTIFICADA ?? 0) > 0 && ` · ${plural(totales.JUSTIFICADA, 'justificada', 'justificadas')}`}
        </p>
        {enRiesgo && (
          <p className="mt-1 flex items-center gap-1.5 font-medium text-destructive-foreground">
            <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />{RIESGO_FALTAS}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Mostrar" className="inline-flex rounded-[12px] border border-border bg-muted/50 p-0.5">
          {[[false, 'Todas'], [true, `Faltas y retardos (${ausencias})`]].map(([valor, etiqueta]) => (
            <button key={etiqueta} type="button" aria-pressed={soloAusencias === valor} onClick={() => setSoloAusencias(valor)}
              className={`min-h-9 rounded-[10px] px-3 text-sm font-medium transition-colors ${soloAusencias === valor ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
              {etiqueta}
            </button>
          ))}
        </div>
        {unidades.length > 1 && (
          <select aria-label="Unidad"
            value={unidad}
            onChange={(e) => setUnidad(e.target.value)}
            className="min-h-9 rounded-[10px] border border-border bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">Todas las unidades</option>
            {unidades.map((u) => <option key={u} value={u}>Unidad {u}</option>)}
          </select>
        )}
      </div>

      {loading && !misAsistencias.length ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : visibles.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
          {soloAusencias ? 'Sin faltas ni retardos.' : 'Aún no hay clases con lista de asistencia.'}
        </p>
      ) : (
        <ul aria-label="Historial de asistencia" className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {visibles.map((a, i) => (
            <li key={a.id ?? `${a.fecha}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground">{fechaFila(a.fecha)}</span>
                <span className="block text-xs text-muted-foreground">
                  {a.suspendida ? a.suspensionMotivo : a.unidad ? `Unidad ${a.unidad}` : ''}
                </span>
              </span>
              {a.suspendida
                ? <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">Sin clases</span>
                : <EstadoBadge estado={a.estado} />}
              {a.estado === 'FALTA' && <AccionFalta falta={a} onJustificar={abrirJustificar} />}
              {a.justificante?.estado === 'RECHAZADO' && (
                <p className="basis-full text-xs text-muted-foreground">
                  Justificante no aceptado{a.justificante.respuesta ? `: ${a.justificante.respuesta}` : ''}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {justModal && (
        <Modal open onClose={cerrarJustificar} title="Justificar falta" busy={submitting}>
          <p className="text-sm text-muted-foreground">
            Falta del {formatDateShort(justModal.fecha)}. Tu docente lo revisa; mientras tanto cuenta como falta.
          </p>
          <label htmlFor="justificante-motivo" className="mt-4 block text-sm font-medium text-foreground">Motivo</label>
          <textarea id="justificante-motivo"
            value={justText}
            onChange={(e) => setJustText(e.target.value)}
            maxLength={1000}
            placeholder="Ej. Cita médica"
            rows={3}
            className="mt-1.5 w-full resize-none rounded-xl border border-border bg-background px-4 py-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-9 cursor-pointer items-center rounded-[10px] border border-border bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-within:ring-3 focus-within:ring-ring/40">
              {justArchivo ? 'Cambiar comprobante' : 'Adjuntar comprobante'}
              <input type="file" accept={COMPROBANTE_ACEPTA} className="sr-only"
                onChange={(e) => {
                  const archivo = e.target.files?.[0] ?? null
                  e.target.value = ''
                  if (archivo && archivo.size > COMPROBANTE_MAX) return setJustError('El comprobante pesa más de 5 MB.')
                  setJustError('')
                  setJustArchivo(archivo)
                }} />
            </label>
            {justArchivo
              ? <span className="flex min-w-0 items-center gap-2 text-sm text-foreground">
                  <span className="truncate">{justArchivo.name}</span>
                  <Button variant="ghost" size="sm" onClick={() => setJustArchivo(null)}>Quitar</Button>
                </span>
              : <span className="text-xs text-muted-foreground">Opcional · foto o PDF, hasta 5 MB</span>}
          </div>
          {justError && <p role="alert" className="mt-3 text-sm text-destructive-foreground">{justError}</p>}
          <div className="mt-5 flex gap-2">
            <Button className="flex-1" onClick={handleJustificar} disabled={submitting || !justText.trim()}>
              {submitting ? 'Enviando…' : 'Enviar a mi docente'}
            </Button>
            <Button variant="outline" className="flex-1" onClick={cerrarJustificar} disabled={submitting}>
              Cancelar
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}
