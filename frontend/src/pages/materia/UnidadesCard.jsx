import { ChevronDown } from 'lucide-react'
import Modal from '@/components/Modal'
import { Button } from '@/components/ui/button'
import { etiquetaUnidad } from '@/lib/estadoUnidad'
import { useState } from 'react'
import api from '../../api/axios'

const ESTADO_UNIDAD = {
  PENDIENTE: "bg-muted text-foreground",
  // Mismos tonos que en Tareas: en curso en azul, finalizada en verde.
  ACTIVA: "bg-accent text-primary-ink",
  FINALIZADA: "bg-success/18 text-success-foreground",
}

function formatDate(value) {
  if (!value) return null
  return new Date(value).toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

/** Formato que acepta <input type="date">, en hora local para no correr el día. */
function toInputDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function mensajeError(error, fallback) {
  const message = error?.response?.data?.message
  if (Array.isArray(message)) return message.join('. ')
  return message || fallback
}

/** Cada unidad maneja su propia edición de fechas y cancelación para no acoplar el estado de todas las filas. */
function UnidadFila({ unidad, puedeEditar, onActualizado, temario, children }) {
  const [editando, setEditando] = useState(false)
  const [fechaInicio, setFechaInicio] = useState(() => toInputDate(unidad.fechaInicio))
  const [fechaFin, setFechaFin] = useState(() => toInputDate(unidad.fechaFin))
  const [guardando, setGuardando] = useState(false)
  const [cancelando, setCancelando] = useState(false)
  const [confirmarCancelar, setConfirmarCancelar] = useState(false)
  const [error, setError] = useState('')

  const abrirEdicion = () => {
    setFechaInicio(toInputDate(unidad.fechaInicio))
    setFechaFin(toInputDate(unidad.fechaFin))
    setError('')
    setEditando(true)
  }

  const guardarFechas = async () => {
    const payload = {}
    if (fechaInicio) payload.fechaInicio = `${fechaInicio}T00:00`
    if (fechaFin) payload.fechaFin = `${fechaFin}T00:00`

    setGuardando(true)
    setError('')
    try {
      await api.patch(`/unidades/${unidad.id}/fechas`, payload)
      setEditando(false)
      await onActualizado?.()
    } catch (err) {
      setError(mensajeError(err, 'No se pudieron guardar las fechas'))
    } finally {
      setGuardando(false)
    }
  }

  const cancelarUnidad = async () => {
    setCancelando(true)
    setError('')
    try {
      await api.patch(`/unidades/${unidad.id}/cancelar`)
      setConfirmarCancelar(false)
      await onActualizado?.()
    } catch (err) {
      setError(mensajeError(err, 'No se pudo cancelar la unidad'))
    } finally {
      setCancelando(false)
    }
  }

  return (
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2.5 py-3 [&::-webkit-details-marker]:hidden">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-sm tabular-nums text-muted-foreground">{unidad.orden}</span>
        <span className="min-w-0 flex-1">
          <span className="block wrap-anywhere text-sm font-semibold text-foreground">{unidad.nombre}</span>
          {temario && (
            <span className="block text-xs text-muted-foreground">
              {temario.avance
                ? `${temario.avance.vistos} de ${temario.avance.total} temas vistos`
                : `${temario.temas.length} ${temario.temas.length === 1 ? 'tema' : 'temas'}`}
            </span>
          )}
        </span>
        <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${ESTADO_UNIDAD[unidad.status] || ESTADO_UNIDAD.PENDIENTE}`}>
          {etiquetaUnidad(unidad.status)}
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-3 pb-4 sm:pl-10">
        <p className="text-xs text-muted-foreground">
          {formatDate(unidad.fechaInicio) ? `Inicio: ${formatDate(unidad.fechaInicio)}` : 'Sin inicio'} · {formatDate(unidad.fechaFin) ? `Fin: ${formatDate(unidad.fechaFin)}` : 'Sin cierre'}
        </p>

        {puedeEditar && (
          <div className="flex flex-wrap items-center gap-2">
            {!editando && (
              <Button variant="outline"
                type="button"
                onClick={abrirEdicion}
                className="border px-3 py-1.5 text-xs font-medium"
              >
                Editar fechas
              </Button>
            )}

            {unidad.status === 'ACTIVA' && !confirmarCancelar && (
              <Button variant="ghost"
                type="button"
                onClick={() => setConfirmarCancelar(true)}
                className="px-3 py-1.5 text-xs font-medium text-destructive-foreground hover:bg-destructive/18"
              >
                Cancelar inicio
              </Button>
            )}
          </div>
        )}

        {editando && (
          <div className="mt-3 space-y-2 rounded-xl border border-border bg-card p-3">
            <div className="flex flex-wrap gap-3">
              <label className="text-xs font-medium text-muted-foreground">
                Inicio
                <input
                  type="date"
                  value={fechaInicio}
                  onChange={(event) => setFechaInicio(event.target.value)}
                  className="mt-1 block rounded-lg border border-border px-2 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
              <label className="text-xs font-medium text-muted-foreground">
                Fin
                <input
                  type="date"
                  value={fechaFin}
                  onChange={(event) => setFechaFin(event.target.value)}
                  className="mt-1 block rounded-lg border border-border px-2 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="default"
                type="button"
                onClick={guardarFechas}
                disabled={guardando}
                className="px-3 py-1.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50"
              >
                {guardando ? 'Guardando...' : 'Guardar fechas'}
              </Button>
              <Button variant="outline"
                type="button"
                onClick={() => setEditando(false)}
                className="border px-3 py-1.5 text-xs font-medium"
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}

        {confirmarCancelar && (
          <div className="mt-3 space-y-2 rounded-xl border border-warning/45 bg-warning/18 p-3">
            <p className="text-sm text-warning-foreground">
              "{unidad.nombre}" volverá a quedar pendiente y perderá su fecha de inicio.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive"
                type="button"
                onClick={cancelarUnidad}
                disabled={cancelando}
                className="px-3 py-1.5 text-xs font-medium disabled:opacity-50"
              >
                {cancelando ? 'Cancelando...' : 'Sí, cancelar inicio'}
              </Button>
              <Button variant="outline"
                type="button"
                onClick={() => setConfirmarCancelar(false)}
                className="border px-3 py-1.5 text-xs font-medium"
              >
                Volver
              </Button>
            </div>
          </div>
        )}

        {error && <p role="alert" className="mt-2 text-xs text-destructive-foreground">{error}</p>}
        {children}
      </div>
    </details>
  )
}

/**
 * El número de unidades lo define el admin o el docente que imparte la materia.
 * Reducirlo borra lo registrado en las unidades sobrantes, así que el servidor
 * pide confirmación y aquí se muestra exactamente qué se perdería.
 */
export default function UnidadesCard({ materia, puedeEditar, onActualizado, datosTemario, renderTemas, children }) {
  const unidades = materia.unidades ?? []
  const [ajustando, setAjustando] = useState(false)
  const [valor, setValor] = useState(String(unidades.length || materia.numUnidades || 3))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [confirmacion, setConfirmacion] = useState(null)

  const guardar = async (forzar = false) => {
    const numUnidades = Number(valor)
    if (!Number.isInteger(numUnidades) || numUnidades < 1 || numUnidades > 12) {
      setError('Indica un número de unidades entre 1 y 12')
      return
    }

    setGuardando(true)
    setError('')
    try {
      await api.patch(`/materias/${materia.id}/unidades`, { numUnidades, forzar })
      setConfirmacion(null)
      await onActualizado?.()
      setAjustando(false)
    } catch (err) {
      const data = err?.response?.data
      if (data?.requiereConfirmacion) {
        setConfirmacion(data)
      } else {
        setError(mensajeError(err, 'No se pudieron actualizar las unidades'))
      }
    } finally {
      setGuardando(false)
    }
  }

  const sinCambios = Number(valor) === unidades.length

  return (
    <section aria-labelledby="temario-titulo" className="min-w-0 rounded-[var(--radius-card)] border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        {children}
        {puedeEditar && <Button type="button" variant="outline" onClick={() => {
          setValor(String(unidades.length || materia.numUnidades || 3))
          setError('')
          setConfirmacion(null)
          setAjustando(true)
        }}>Editar total de unidades</Button>}
      </div>
      <Modal open={ajustando} onClose={() => setAjustando(false)} busy={guardando} title="Editar total de unidades"
        description="El cambio aplica a todos los grupos de la materia.">
        <div className="flex items-center gap-2">
          <label htmlFor="materia-unidades" className="text-xs font-medium text-muted-foreground">
            Total
          </label>
          <input
            id="materia-unidades"
            type="number"
            min={1}
            max={12}
            value={valor}
            onChange={(event) => setValor(event.target.value)}
            className="w-20 rounded-xl border border-border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <Button variant="outline"
            type="button"
            onClick={() => guardar(false)}
            disabled={guardando || sinCambios}
            className="px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
          >
            {guardando ? 'Guardando...' : 'Guardar'}
          </Button>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-destructive-foreground">{error}</p>}

        {confirmacion && (
          <div className="mt-3 space-y-3 rounded-xl border border-warning/45 bg-warning/18 p-3">
            <p className="text-sm text-warning-foreground">{confirmacion.message}</p>
            <p className="text-xs text-warning-foreground">Esta acción no se puede deshacer.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive"
                type="button"
                onClick={() => guardar(true)}
                disabled={guardando}
                className="px-3 py-2 text-xs font-medium disabled:opacity-50"
              >
                {guardando ? 'Borrando...' : 'Borrar y reducir'}
              </Button>
              <Button variant="outline"
                type="button"
                onClick={() => setConfirmacion(null)}
                className="border px-3 py-2 text-xs font-medium"
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}

      </Modal>

      <div className="mt-4 divide-y divide-border border-y border-border">
        {unidades.map((unidad) => {
          const temario = datosTemario?.unidades?.find((item) => item.id === unidad.id)
          return (
            <UnidadFila key={unidad.id} unidad={unidad} puedeEditar={puedeEditar} onActualizado={onActualizado} temario={temario}>
              {temario && renderTemas(temario)}
            </UnidadFila>
          )
        })}
        {unidades.length === 0 && (
          <p className="py-4 text-sm text-muted-foreground">No hay unidades registradas.</p>
        )}
      </div>
    </section>
  )
}
