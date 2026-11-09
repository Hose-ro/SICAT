import { Button } from '@/components/ui/button'
import Modal from '@/components/Modal'
import { notify } from '@/lib/feedback'
import { useEffect, useState } from 'react'
import { useAsistenciaStore } from '../../../store/asistenciaStore'
import { AlertTriangle } from 'lucide-react'
import { RIESGO_FALTAS, estaEnRiesgo } from '../../../lib/estadosAlumno'

const ESTADO_CONFIG = {
  ASISTENCIA:  { label: 'Asistencia',  bg: "bg-success/18", text: "text-success-foreground", ring: "ring-ring", dot: "bg-success" },
  FALTA:       { label: 'Falta',       bg: "bg-destructive/18",    text: "text-destructive-foreground",    ring: "ring-ring",    dot: "bg-destructive"    },
  RETARDO:     { label: 'Retardo',     bg: "bg-warning/18",   text: "text-warning-foreground",   ring: "ring-ring",   dot: "bg-warning"   },
  JUSTIFICADA: { label: 'Justificada', bg: "bg-accent",     text: "text-primary-ink",     ring: "ring-ring",     dot: "bg-primary"     },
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
function AccionFalta({ falta, onJustificar, compacta = false }) {
  const estado = falta.justificante?.estado
  if (estado === 'PENDIENTE') {
    return <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">En revisión</span>
  }
  return (
    <Button variant="outline" size="sm" onClick={() => onJustificar(falta)}>
      {estado === 'RECHAZADO' ? 'Enviar otro' : compacta ? 'Justificar' : 'Justificar falta'}
    </Button>
  )
}

function formatDateShort(value) {
  if (!value) return '—'
  return new Date(value).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function TablaAsistenciasAlumno({ materiaId }) {
  const { misAsistencias, obtenerMisAsistencias, justificar, loading } = useAsistenciaStore()
  const [unidad, setUnidad] = useState('')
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

  const filtradas = unidad
    ? misAsistencias.filter((a) => a.unidad === Number(unidad))
    : misAsistencias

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
  const faltas = filtradas.filter((a) => a.estado === 'FALTA')
  const retardos = filtradas.filter((a) => a.estado === 'RETARDO')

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
        <div className="rounded-2xl border border-destructive/45 bg-destructive/18 px-4 py-3 text-sm text-destructive-foreground">
          Hoy no habrá clases: {asistenciaDeHoy.suspensionMotivo}
        </div>
      )}
      {asistenciaDeHoy?.estado && (
        <div className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${
          asistenciaDeHoy.estado === 'ASISTENCIA' ? "border-success/45 bg-success/18" :
          asistenciaDeHoy.estado === 'FALTA' ? "border-destructive/45 bg-destructive/18" :
          "border-warning/45 bg-warning/18"
        }`}>
          <div className={`h-2.5 w-2.5 shrink-0 rounded-full ${ESTADO_CONFIG[asistenciaDeHoy.estado]?.dot}`} />
          <div>
            <p className="text-xs font-medium text-muted-foreground">Hoy</p>
            <p className="text-sm font-medium text-foreground">
              {ESTADO_CONFIG[asistenciaDeHoy.estado]?.label}
              <span className="ml-2 font-normal text-muted-foreground">
                {asistenciaDeHoy.grupo?.nombre ?? ''} {asistenciaDeHoy.unidad ? `· Unidad ${asistenciaDeHoy.unidad}` : ''}
              </span>
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 text-sm text-muted-foreground">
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

        <select aria-label="Unidad"
          value={unidad}
          onChange={(e) => setUnidad(e.target.value)}
          className="rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">Todas las unidades</option>
          {[1, 2, 3, 4, 5].map((u) => (
            <option key={u} value={u}>Unidad {u}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : filtradas.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card py-12 text-center">
          <p className="text-sm font-medium text-muted-foreground">Sin registros</p>
          <p className="mt-1 text-xs text-muted-foreground">No hay sesiones registradas para esta selección.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {(faltas.length > 0 || retardos.length > 0) && (
            <section className="grid gap-3 lg:grid-cols-2" aria-label="Fechas de faltas y retardos">
              <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-sm font-semibold text-foreground">Faltas</h2>
                  <span className="text-xs font-medium text-destructive-foreground">{faltas.length}</span>
                </div>
                {faltas.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">Sin faltas registradas.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {faltas.map((falta, index) => (
                      <li key={falta.id ?? `${falta.fecha}-${index}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-card px-3 py-2">
                        <span className="text-sm font-medium text-foreground">{formatDateShort(falta.fecha)}</span>
                        <AccionFalta falta={falta} onJustificar={abrirJustificar} />
                        {falta.justificante?.estado === 'RECHAZADO' && (
                          <p className="basis-full text-xs text-muted-foreground">
                            No aceptado{falta.justificante.respuesta ? `: ${falta.justificante.respuesta}` : ''}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-2xl border border-warning/30 bg-warning/5 p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-sm font-semibold text-foreground">Retardos</h2>
                  <span className="text-xs font-medium text-warning-foreground">{retardos.length}</span>
                </div>
                {retardos.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">Sin retardos registrados.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {retardos.map((retardo, index) => (
                      <li key={retardo.id ?? `${retardo.fecha}-${index}`} className="rounded-xl bg-card px-3 py-2 text-sm font-medium text-foreground">
                        {formatDateShort(retardo.fecha)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}

          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="grid grid-cols-[1fr_80px_140px_100px] gap-2 border-b border-border bg-background px-4 py-2.5 text-xs font-medium text-muted-foreground">
            <span>Fecha</span>
            <span className="text-center">Unidad</span>
            <span className="text-center">Estado</span>
            <span className="text-center">Acción</span>
            </div>
            <div className="divide-y divide-border">
            {filtradas.map((a, i) => (
              <div
                key={i}
                className={`grid grid-cols-[1fr_80px_140px_100px] items-center gap-2 px-4 py-3 transition-colors hover:bg-background/60 ${a.suspendida ? 'bg-destructive/5' : ''}`}
              >
                <span className="text-sm text-foreground">{formatDateShort(a.fecha)}{a.suspendida && <span className="mt-1 block text-xs text-destructive-foreground">{a.suspensionMotivo}</span>}</span>
                <span className="text-center text-sm text-muted-foreground">
                  {a.unidad ?? <span className="text-muted-foreground">—</span>}
                </span>
                <div className="flex justify-center">
                  {a.suspendida ? <span className="rounded-full bg-destructive/18 px-2.5 py-1 text-xs font-medium text-destructive-foreground">Sin clases</span> : <EstadoBadge estado={a.estado} />}
                </div>
                <div className="flex justify-center">
                  {a.estado === 'FALTA' && <AccionFalta falta={a} onJustificar={abrirJustificar} compacta />}
                </div>
              </div>
            ))}
            </div>
          </div>
        </div>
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
