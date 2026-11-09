import { useEffect, useState } from 'react'
import { Paperclip } from 'lucide-react'
import api from '@/api/axios'
import { Button } from '@/components/ui/button'
import { notify } from '@/lib/feedback'
import TaskNotice from '../../components/TaskNotice'

const fechaLarga = (valor) =>
  new Date(valor).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
const fechaCorta = (valor) =>
  new Date(valor).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })

/** El comprobante se pide con la sesión: el API no se abre directo desde otra pestaña. */
async function abrirComprobante(id) {
  const ventana = window.open('', '_blank')
  try {
    const res = await api.get(`/justificantes/${id}/archivo`, { responseType: 'blob' })
    const url = URL.createObjectURL(res.data)
    if (ventana) ventana.location.href = url
    else window.location.href = url
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  } catch {
    ventana?.close()
    notify('No se pudo abrir el comprobante')
  }
}

function Justificante({ item, procesando, onRevisar }) {
  const [rechazando, setRechazando] = useState(false)
  const [respuesta, setRespuesta] = useState('')
  const revisado = item.estado !== 'PENDIENTE'

  return (
    <li className="rounded-[var(--radius-item)] border border-border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="font-semibold text-foreground">{item.alumno.nombre}</p>
        {revisado
          ? <span className="text-xs font-medium text-muted-foreground">
              {item.estado === 'ACEPTADO' ? 'Aceptado' : 'No aceptado'} el {fechaCorta(item.revisadoEn)}
            </span>
          : <span className="text-xs text-muted-foreground">Enviado el {fechaCorta(item.createdAt)}</span>}
      </div>
      <p className="text-sm text-muted-foreground">
        Falta del <span className="text-foreground">{fechaLarga(item.sesion.fecha)}</span>
        {' · '}{[item.sesion.materia?.nombre, item.sesion.grupo?.nombre].filter(Boolean).join(' · ')}
      </p>
      <p className="mt-2 whitespace-pre-line text-sm text-foreground">{item.motivo}</p>
      {item.archivoNombre && (
        <Button variant="link" className="mt-1 h-auto px-0" onClick={() => abrirComprobante(item.id)}>
          <Paperclip aria-hidden="true" />Ver comprobante
        </Button>
      )}
      {revisado && item.respuesta && <p className="mt-2 text-sm text-muted-foreground">Tu respuesta: {item.respuesta}</p>}

      {!revisado && (rechazando ? (
        <div className="mt-3 space-y-2">
          <label htmlFor={`respuesta-${item.id}`} className="block text-sm font-medium text-foreground">Motivo para el alumno (opcional)</label>
          <textarea id={`respuesta-${item.id}`} rows={2} maxLength={500} value={respuesta}
            onChange={(e) => setRespuesta(e.target.value)} placeholder="Ej. Falta la receta médica"
            className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm" />
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" disabled={procesando} onClick={() => onRevisar(item, false, respuesta)}>No aceptar</Button>
            <Button variant="ghost" disabled={procesando} onClick={() => setRechazando(false)}>Cancelar</Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {/* Con varios en la lista no hay una acción principal: ninguno va en azul. */}
          <Button variant="outline" disabled={procesando} onClick={() => onRevisar(item, true)}>Aceptar</Button>
          <Button variant="ghost" disabled={procesando} onClick={() => setRechazando(true)}>No aceptar</Button>
        </div>
      ))}
    </li>
  )
}

/** Justificantes que mandan los alumnos por sus faltas. La falta cuenta hasta que se acepta. */
export default function Justificantes() {
  const [vista, setVista] = useState('pendientes')
  const [datos, setDatos] = useState({ vista: null, items: [], error: '' })
  const [recarga, setRecarga] = useState(0)
  const [procesando, setProcesando] = useState(null)
  const cargando = datos.vista !== vista
  const items = datos.items

  useEffect(() => {
    let vigente = true
    api.get('/justificantes', { params: vista === 'revisados' ? { revisados: true } : {} })
      .then((res) => { if (vigente) setDatos({ vista, items: res.data ?? [], error: '' }) })
      .catch(() => { if (vigente) setDatos({ vista, items: [], error: 'No se pudieron cargar los justificantes.' }) })
    return () => { vigente = false }
  }, [vista, recarga])

  const cargar = () => {
    setDatos((actual) => ({ ...actual, vista: null }))
    setRecarga((n) => n + 1)
  }

  const revisar = async (item, aceptar, respuesta) => {
    setProcesando(item.id)
    try {
      await api.patch(`/justificantes/${item.id}`, { aceptar, ...(respuesta?.trim() ? { respuesta: respuesta.trim() } : {}) })
      setDatos((actual) => ({ ...actual, items: actual.items.filter((otro) => otro.id !== item.id) }))
      notify(aceptar ? `Falta de ${item.alumno.nombre} justificada` : 'Justificante no aceptado; el alumno recibe un aviso', 'success')
    } catch (error) {
      notify(error.response?.data?.message || 'No se pudo guardar. Intenta de nuevo.')
      cargar()
    } finally {
      setProcesando(null)
    }
  }

  return (
    <div className="mx-auto max-w-[60rem]">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">Justificantes</h1>
        <div role="group" aria-label="Mostrar" className="inline-flex rounded-[12px] border border-border bg-muted/50 p-0.5">
          {[['pendientes', 'Por revisar'], ['revisados', 'Revisados']].map(([valor, etiqueta]) => (
            <button key={valor} type="button" aria-pressed={vista === valor} onClick={() => setVista(valor)}
              className={`min-h-9 rounded-[10px] px-3 text-sm font-medium transition-colors ${vista === valor ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
              {etiqueta}
            </button>
          ))}
        </div>
      </header>

      {cargando ? (
        <p role="status" className="text-sm text-muted-foreground">Cargando…</p>
      ) : datos.error ? (
        <TaskNotice error={datos.error} onRetry={cargar} />
      ) : items.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          {vista === 'pendientes' ? 'No hay justificantes por revisar.' : 'No has revisado justificantes en los últimos 60 días.'}
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <Justificante key={item.id} item={item} procesando={procesando === item.id} onRevisar={revisar} />
          ))}
        </ul>
      )}
    </div>
  )
}
