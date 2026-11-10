import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, Megaphone, MessageCircle, Pin, PinOff, Plus, Trash2 } from 'lucide-react'
import Modal from '@/components/Modal'
import { MenuAcciones } from '@/pages/docente/components/tareas/Controles'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { confirmAction, notify } from '@/lib/feedback'
import { fechaAviso, mensajeError } from '@/lib/avisos'
import { mensajeAviso } from '@/lib/whatsapp'
import { abrirCompartirWhatsapp } from '@/store/compartirWhatsappStore'
import api from '../../api/axios'

const FIELD = 'w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40'
const VACIO = { titulo: '', cuerpo: '', fijado: false }

/**
 * Tablero de avisos de la materia por grupo: "mañana no hay clase",
 * "traigan calculadora". Publicar notifica a los alumnos inscritos.
 */
export default function AvisosMateriaCard({ materia, resumen, verTodos }) {
  const grupos = materia.grupos ?? []
  const [grupoId, setGrupoId] = useState(() => grupos[0]?.id ?? null)
  const [avisos, setAvisos] = useState({ grupoId: null, items: [], error: '' })
  const [form, setForm] = useState(VACIO)
  const [redactando, setRedactando] = useState(false)
  const [enviando, setEnviando] = useState(false)

  const contexto = useRef(null)
  const cargar = useCallback((id, origen) => {
    const solicitud = ++origen.solicitud
    return api.get('/avisos', { params: { materiaId: materia.id, grupoId: id } })
      .then(({ data }) => {
        if (origen.vigente && solicitud === origen.solicitud) setAvisos({ grupoId: id, items: data ?? [], error: '' })
      })
      .catch((error) => {
        if (origen.vigente && solicitud === origen.solicitud) {
          setAvisos({ grupoId: id, items: [], error: mensajeError(error, 'No se pudieron cargar los avisos.') })
        }
      })
  }, [materia.id])

  useEffect(() => {
    const origen = { vigente: true, solicitud: 0 }
    contexto.current = origen
    if (grupoId) cargar(grupoId, origen)
    return () => { origen.vigente = false }
  }, [grupoId, cargar])

  if (!grupos.length) return null
  const lista = avisos.grupoId === grupoId ? avisos : { items: [], error: '' }
  const grupo = grupos.find((g) => g.id === grupoId)

  const cambiarGrupo = (id) => {
    setGrupoId(id)
    setAvisos({ grupoId: null, items: [], error: '' })
  }

  const cerrarRedaccion = () => setRedactando(false)

  const compartir = (aviso) => abrirCompartirWhatsapp({
    titulo: 'Compartir aviso por WhatsApp',
    materiaId: materia.id,
    grupoId,
    texto: mensajeAviso(aviso, materia.nombre, grupo?.nombre),
  })

  const publicar = async (event) => {
    event.preventDefault()
    if (enviando || !form.titulo.trim() || !form.cuerpo.trim()) return
    setEnviando(true)
    const origen = contexto.current
    try {
      const { data } = await api.post('/avisos', { materiaId: materia.id, grupoId, ...form })
      setForm(VACIO)
      if (origen?.vigente) await cargar(grupoId, origen)
      cerrarRedaccion()
      notify(data.destinatarios
        ? `Se avisó a ${data.destinatarios} ${data.destinatarios === 1 ? 'alumno' : 'alumnos'} de ${grupo.nombre}.`
        : `Aviso publicado en ${grupo.nombre}. Todavía no hay alumnos inscritos que lo reciban.`, 'success',
      { action: { label: 'Mandar por WhatsApp', onClick: () => compartir(data) }, duration: 9000 })
    } catch (error) {
      notify(mensajeError(error, 'No se pudo publicar el aviso.'))
    } finally {
      setEnviando(false)
    }
  }

  const alternarFijado = async (aviso) => {
    const origen = contexto.current
    try {
      await api.patch(`/avisos/${aviso.id}`, { fijado: !aviso.fijado })
      if (origen?.vigente) await cargar(grupoId, origen)
    } catch (error) {
      notify(mensajeError(error, 'No se pudo actualizar el aviso.'))
    }
  }

  const eliminar = async (aviso) => {
    const origen = contexto.current
    const ok = await confirmAction({
      title: 'Eliminar aviso',
      description: `«${aviso.titulo}» dejará de verse en la materia. Las notificaciones que ya llegaron no se retiran.`,
      confirmLabel: 'Eliminar',
    })
    if (!ok) return
    try {
      await api.delete(`/avisos/${aviso.id}`)
      if (origen?.vigente) await cargar(grupoId, origen)
    } catch (error) {
      notify(mensajeError(error, 'No se pudo eliminar el aviso.'))
    }
  }

  return (
    <section className="min-w-0 rounded-[var(--radius-card)] border border-border bg-card p-4 sm:p-5" aria-labelledby="avisos-materia">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="avisos-materia" className="text-lg font-semibold text-foreground">Avisos</h2>
        <Button type="button" onClick={() => setRedactando(true)}><Plus aria-hidden="true" /> Nuevo aviso</Button>
      </div>

      {grupos.length > 1 && (
        <label className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          Avisos de
          <select className={`${FIELD} w-auto`} value={grupoId ?? ''} onChange={(event) => cambiarGrupo(Number(event.target.value))}>
            {grupos.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}
          </select>
        </label>
      )}

      <Modal open={redactando} onClose={cerrarRedaccion} title="Nuevo aviso" busy={enviando}>
        <form onSubmit={publicar} className="space-y-4">
          <p className="text-sm text-muted-foreground">Los alumnos inscritos en {grupo?.nombre} recibirán una notificación.</p>
          <label className="block">
            <span className="sr-only">Título del aviso</span>
            <input className={FIELD} maxLength={120} placeholder="Ej. Cambio de aula" value={form.titulo}
              onChange={(event) => setForm((prev) => ({ ...prev, titulo: event.target.value }))} />
          </label>
          <label className="block">
            <span className="sr-only">Mensaje del aviso</span>
            <textarea className={FIELD} rows={3} maxLength={2000} placeholder="Escribe el aviso para el grupo" value={form.cuerpo}
              onChange={(event) => setForm((prev) => ({ ...prev, cuerpo: event.target.value }))} />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input type="checkbox" className="size-4" checked={form.fijado}
                onChange={(event) => setForm((prev) => ({ ...prev, fijado: event.target.checked }))} />
              Fijar arriba
            </label>
            <Button type="submit" disabled={enviando || !form.titulo.trim() || !form.cuerpo.trim()}>
              {enviando ? 'Publicando…' : `Publicar en ${grupo?.nombre ?? 'el grupo'}`}
            </Button>
          </div>
        </form>
      </Modal>

      {lista.error && <p role="alert" className="mt-4 text-sm text-destructive-foreground">{lista.error}</p>}
      {avisos.grupoId !== grupoId && <p role="status" className="mt-4 text-sm text-muted-foreground">Cargando avisos…</p>}
      <ul className="mt-3 divide-y divide-border">
        {(resumen ? lista.items.slice(0, 1) : lista.items).map((aviso) => (
          <li key={aviso.id} className="py-3">
            <div className="flex items-start gap-3">
              <span className="hidden size-9 shrink-0 place-items-center rounded-[10px] bg-accent text-primary-ink sm:grid"><Megaphone className="size-4" aria-hidden="true" /></span>
              <div className="min-w-0 flex-1 wrap-anywhere">
                <p className="flex items-center gap-1.5 font-medium text-foreground">
                  {aviso.fijado && <Pin className="size-3.5 shrink-0 text-primary-ink" aria-label="Fijado" />}
                  {aviso.titulo}
                </p>
                <p className={`mt-1 ${resumen ? 'line-clamp-2' : 'whitespace-pre-line'} text-sm text-muted-foreground`}>{aviso.cuerpo}</p>
                <p className="mt-1 text-xs text-muted-foreground">{fechaAviso(aviso.createdAt)}{aviso.suspensionFecha && ' · desde el calendario'}</p>
              </div>
              <MenuAcciones label={`Acciones para ${aviso.titulo}`} items={[
                { label: 'Compartir por WhatsApp', icon: MessageCircle, onSelect: () => compartir(aviso) },
                { label: aviso.fijado ? 'Desfijar aviso' : 'Fijar aviso', icon: aviso.fijado ? PinOff : Pin, onSelect: () => alternarFijado(aviso) },
                { separator: true },
                { label: 'Eliminar aviso', icon: Trash2, variant: 'destructive', onSelect: () => eliminar(aviso) },
              ]} />
            </div>
          </li>
        ))}
        {!lista.error && avisos.grupoId === grupoId && !lista.items.length && (
          <li className="text-sm text-muted-foreground">Aún no hay avisos para {grupo?.nombre}.</li>
        )}
      </ul>
      {resumen && <Link to={verTodos} className="mt-2 inline-flex min-h-9 items-center gap-2 text-sm font-medium text-primary-ink hover:underline">
        Ver todos los avisos <ArrowRight className="size-4" aria-hidden="true" />
      </Link>}
    </section>
  )
}
