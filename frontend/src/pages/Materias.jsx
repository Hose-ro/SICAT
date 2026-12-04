import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays as CiCalendarDate, Ellipsis, Pencil as CiEdit, ListChecks as CiSelect, Pause, Play, Trash2 as CiTrash } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import Modal from '../components/Modal'
import api from '../api/axios'
import { confirmAction, notify } from '@/lib/feedback'
import { useAuthStore } from '../store/authStore'
import MisMateriasAlumno from './alumno/MisMateriasAlumno'

const FORM_VACIO = {
  nombre: '', clave: '', descripcion: '',
  numUnidades: 3, carreraId: '', semestre: '',
}

const FORM_LOTE_VACIO = { carreraId: '', semestre: '' }
const LOTE_CERRADO = { tipo: null, loading: false, error: '' }

function mensajeError(error, fallback) {
  const message = error?.response?.data?.message
  return Array.isArray(message) ? message.join('. ') : (message || fallback)
}

// '' = no tocar el campo, 'ninguno' = dejarlo vacío, otro valor = id/número.
function valorLote(valor) {
  if (valor === '') return undefined
  return valor === 'ninguno' ? null : parseInt(valor)
}

function resumirErrores(errores, materias) {
  if (!errores?.length) return ''
  const detalle = errores.map((e) => {
    const materia = materias.find((m) => m.id === e.id)
    return `${materia ? materia.nombre : `#${e.id}`}: ${e.motivo}`
  })
  return ` ${errores.length} no se pudieron procesar: ${detalle.join('; ')}.`
}

/** Catálogo de materias de admin y docente: crear, editar, pausar. */
function MateriasGestion() {
  const { user } = useAuthStore()
  const [materias, setMaterias] = useState([])
  const [carga, setCarga] = useState({ cargando: true, error: '' })
  const [busqueda, setBusqueda] = useState('')
  const [filtroCarrera, setFiltroCarrera] = useState('')
  const [filtroSemestre, setFiltroSemestre] = useState('')
  const [modal, setModal] = useState(false)
  const [editandoId, setEditandoId] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [carreras, setCarreras] = useState([])
  const [form, setForm] = useState(FORM_VACIO)
  const [error, setError] = useState('')
  const [confirmacion, setConfirmacion] = useState({ open: false, materia: null, loading: false, error: '' })
  const [modoSeleccion, setModoSeleccion] = useState(false)
  const [seleccionados, setSeleccionados] = useState([])
  const [lote, setLote] = useState(LOTE_CERRADO)
  const [formLote, setFormLote] = useState(FORM_LOTE_VACIO)
  const [aviso, setAviso] = useState('')

  const esAdmin = user?.rol === 'ADMIN'
  // Admin y docente crean, editan y eliminan; el backend limita al docente a
  // las materias que imparte.
  const canManage = esAdmin || user?.rol === 'DOCENTE'
  // La pausa es personal del docente: aparta la materia de su trabajo diario.
  const puedePausar = user?.rol === 'DOCENTE'
  const [pausandoId, setPausandoId] = useState(null)

  const fetchMaterias = useCallback(() => {
    const endpoint = user?.rol === 'DOCENTE' ? '/materias/mis-materias' : '/materias'
    // Aquí el docente ve también las que pausó, para poder reanudarlas.
    const params = user?.rol === 'DOCENTE' ? { incluirPausadas: true } : undefined
    return api.get(endpoint, { params })
      .then((r) => { setMaterias(r.data); setCarga({ cargando: false, error: '' }) })
      .catch((err) => setCarga({ cargando: false, error: mensajeError(err, 'No se pudo cargar la lista de materias.') }))
  }, [user?.rol])

  useEffect(() => {
    fetchMaterias()
    api.get('/carreras').then((r) => setCarreras(r.data))
  }, [fetchMaterias])

  const salirDeSeleccion = () => {
    setModoSeleccion(false)
    setSeleccionados([])
  }

  const abrirCreacion = () => {
    setEditandoId(null)
    setForm(FORM_VACIO)
    setError('')
    setModal(true)
  }

  const abrirEdicion = (materia) => {
    setEditandoId(materia.id)
    setForm({
      nombre: materia.nombre,
      clave: materia.clave,
      descripcion: materia.descripcion ?? '',
      numUnidades: materia.numUnidades ?? 3,
      carreraId: materia.carrera?.id ? String(materia.carrera.id) : '',
      semestre: materia.semestre ? String(materia.semestre) : '',
    })
    setError('')
    setModal(true)
  }

  const cerrarModal = () => {
    if (guardando) return
    setModal(false)
    setEditandoId(null)
    setError('')
  }

  const guardar = async (e) => {
    e.preventDefault()
    setError('')
    setGuardando(true)
    try {
      const payload = {
        nombre: form.nombre.trim(),
        clave: form.clave.trim().toUpperCase(),
        descripcion: form.descripcion.trim(),
        carreraId: form.carreraId ? parseInt(form.carreraId) : editandoId ? null : undefined,
        semestre: form.semestre ? parseInt(form.semestre) : editandoId ? null : undefined,
      }
      if (editandoId) {
        await api.patch(`/materias/${editandoId}`, payload)
      } else {
        await api.post('/materias', { ...payload, numUnidades: parseInt(form.numUnidades) })
      }
      setModal(false)
      setEditandoId(null)
      setForm(FORM_VACIO)
      salirDeSeleccion()
      await fetchMaterias()
    } catch (err) {
      setError(mensajeError(err, editandoId ? 'No se pudo editar la materia' : 'No se pudo crear la materia'))
    } finally {
      setGuardando(false)
    }
  }

  const cambiarPausa = async (materia) => {
    const pausar = !materia.pausada
    if (pausar && !(await confirmAction({
      title: `Pausar ${materia.nombre}`,
      description: 'Dejará de aparecer en tu inicio, pasar lista, tareas y calificaciones. No se borra nada y la puedes reanudar cuando quieras.',
      confirmLabel: 'Pausar materia',
    }))) return
    setPausandoId(materia.id)
    try {
      if (pausar) await api.put(`/materias/${materia.id}/pausa`)
      else await api.delete(`/materias/${materia.id}/pausa`)
      setMaterias((actual) => actual.map((m) => (m.id === materia.id ? { ...m, pausada: pausar } : m)))
      setAviso(pausar ? `${materia.nombre} quedó pausada.` : `${materia.nombre} se reanudó.`)
    } catch (err) {
      notify(mensajeError(err, pausar ? 'No se pudo pausar la materia' : 'No se pudo reanudar la materia'))
    } finally {
      setPausandoId(null)
    }
  }

  const pedirEliminar = (materia) => {
    setConfirmacion({ open: true, materia, loading: false, error: '' })
  }

  const cerrarConfirmacion = () => {
    if (confirmacion.loading) return
    setConfirmacion({ open: false, materia: null, loading: false, error: '' })
  }

  const eliminarMateria = async () => {
    const materia = confirmacion.materia
    if (!materia) return
    setConfirmacion((actual) => ({ ...actual, loading: true, error: '' }))
    try {
      await api.delete(`/materias/${materia.id}`)
      setConfirmacion({ open: false, materia: null, loading: false, error: '' })
      await fetchMaterias()
    } catch (err) {
      setConfirmacion((actual) => ({
        ...actual,
        loading: false,
        error: mensajeError(err, 'No se pudo eliminar la materia'),
      }))
    }
  }

  // Las pausadas van al final; `sort` es estable y conserva el orden del resto.
  const materiasFiltradas = materias.filter((m) => {
    const q = busqueda.toLowerCase()
    const matchBusqueda = !q || m.nombre.toLowerCase().includes(q) || m.clave.toLowerCase().includes(q)
    const matchCarrera = !filtroCarrera || m.carrera?.id === parseInt(filtroCarrera)
    const matchSemestre = !filtroSemestre || m.semestre === parseInt(filtroSemestre)
    return matchBusqueda && matchCarrera && matchSemestre
  }).sort((a, b) => Number(Boolean(a.pausada)) - Number(Boolean(b.pausada)))

  const hayFiltros = busqueda || filtroCarrera || filtroSemestre

  // La selección sólo cuenta lo que se ve: si un filtro oculta una materia
  // marcada, deja de participar en las acciones por lote.
  const seleccionActiva = seleccionados.filter((id) => materiasFiltradas.some((m) => m.id === id))
  const materiasSeleccionadas = materiasFiltradas.filter((m) => seleccionActiva.includes(m.id))
  const todosSeleccionados = materiasFiltradas.length > 0 && seleccionActiva.length === materiasFiltradas.length

  const alternarSeleccion = (id) => {
    setSeleccionados((actual) => (
      actual.includes(id) ? actual.filter((item) => item !== id) : [...actual, id]
    ))
  }

  const alternarTodos = () => {
    setSeleccionados(todosSeleccionados ? [] : materiasFiltradas.map((m) => m.id))
  }

  const editarSeleccion = () => {
    if (materiasSeleccionadas.length === 1) {
      abrirEdicion(materiasSeleccionadas[0])
      return
    }
    setFormLote(FORM_LOTE_VACIO)
    setLote({ tipo: 'editar', loading: false, error: '' })
  }

  const cerrarLote = () => {
    if (lote.loading) return
    setLote(LOTE_CERRADO)
  }

  const guardarLote = async (e) => {
    e.preventDefault()
    const payload = {
      materiaIds: seleccionActiva,
      carreraId: valorLote(formLote.carreraId),
      semestre: valorLote(formLote.semestre),
    }
    if (payload.carreraId === undefined && payload.semestre === undefined) {
      setLote((actual) => ({ ...actual, error: 'Elige qué carrera o semestre asignar' }))
      return
    }
    setLote((actual) => ({ ...actual, loading: true, error: '' }))
    try {
      const { data } = await api.patch('/materias/lote', payload)
      setLote(LOTE_CERRADO)
      salirDeSeleccion()
      setAviso(`Se editaron ${data.actualizadas} de ${seleccionActiva.length} materia(s).${resumirErrores(data.errores, materias)}`)
      await fetchMaterias()
    } catch (err) {
      setLote((actual) => ({ ...actual, loading: false, error: mensajeError(err, 'No se pudo editar la selección') }))
    }
  }

  const eliminarLote = async () => {
    setLote((actual) => ({ ...actual, loading: true, error: '' }))
    try {
      const { data } = await api.delete('/materias/lote', { data: { materiaIds: seleccionActiva } })
      setLote(LOTE_CERRADO)
      salirDeSeleccion()
      setAviso(`Se eliminaron ${data.eliminadas} de ${seleccionActiva.length} materia(s).${resumirErrores(data.errores, materias)}`)
      await fetchMaterias()
    } catch (err) {
      setLote((actual) => ({ ...actual, loading: false, error: mensajeError(err, 'No se pudo eliminar la selección') }))
    }
  }

  const codigosCarrera = new Map(carreras.map(({ id, codigo }) => [id, codigo]))

  const renderMateria = (m) => {
    const seleccionada = seleccionActiva.includes(m.id)
    const codigoCarrera = codigosCarrera.get(m.carrera?.id)
    const horas = m.horaInicio && m.horaFin ? `${m.horaInicio} – ${m.horaFin}` : 'Horario por asignar'
    const horario = [m.dias, horas].filter(Boolean).join(' · ')
    const inscritos = m._count?.inscripciones ?? 0
    const detalle = `/materias/${m.id}`
    const PausaIcono = m.pausada ? Play : Pause

    return (
      <article
        key={m.id}
        className={`relative flex min-w-0 flex-col rounded-2xl border bg-card px-[18px] pt-[18px] text-card-foreground
          has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring has-[a:focus-visible]:ring-offset-2
          ${seleccionada ? 'border-primary bg-accent/35 ring-2 ring-primary/30' : 'border-border'}`}
      >
        <header className={modoSeleccion || canManage || puedePausar ? 'pr-10' : undefined}>
          <p className="flex min-h-5 flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
            <span className="tracking-wide break-all">{m.clave}</span>
            {m.pausada && <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px]">Pausada</span>}
          </p>
          <h2 className="mt-1 text-lg leading-tight font-semibold tracking-tight wrap-anywhere">
            {modoSeleccion ? m.nombre : (
              <Link
                to={detalle}
                className="outline-none after:absolute after:inset-0 after:rounded-2xl hover:text-primary-ink"
              >
                {m.nombre}
              </Link>
            )}
          </h2>
          {(m.carrera || m.semestre) && (
            <p className="mt-1.5 text-xs text-muted-foreground wrap-anywhere">
              {m.carrera && (codigoCarrera ? <abbr title={m.carrera.nombre} className="no-underline">{codigoCarrera}</abbr> : m.carrera.nombre)}
              {m.carrera && m.semestre ? ' · ' : null}
              {m.semestre ? `Sem. ${m.semestre}` : null}
            </p>
          )}
        </header>

        {modoSeleccion ? (
          <label className="absolute inset-0 cursor-pointer rounded-2xl">
            <input
              type="checkbox"
              checked={seleccionada}
              onChange={() => alternarSeleccion(m.id)}
              aria-label={`Seleccionar ${m.nombre}`}
              className="absolute top-4 right-4 size-5 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
          </label>
        ) : (canManage || puedePausar) && (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger
              aria-label={`Acciones de ${m.nombre}`}
              className="group absolute top-1.5 right-2 z-10 grid size-11 cursor-pointer place-items-center rounded-xl
                outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                aria-hidden="true"
                className="grid size-8 place-items-center rounded-lg border border-border bg-muted text-foreground
                  group-hover:bg-accent group-hover:text-primary-ink group-focus-visible:bg-accent
                  group-aria-expanded:bg-accent group-aria-expanded:text-primary-ink"
              >
                <Ellipsis className="size-5" strokeWidth={2.5} />
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40">
              {canManage && (
                <DropdownMenuItem className="min-h-11 px-2.5" onClick={() => abrirEdicion(m)}>
                  <CiEdit aria-hidden="true" /> Editar
                </DropdownMenuItem>
              )}
              {puedePausar && (
                <DropdownMenuItem className="min-h-11 px-2.5" disabled={pausandoId === m.id} onClick={() => cambiarPausa(m)}>
                  <PausaIcono aria-hidden="true" /> {m.pausada ? 'Reanudar' : 'Pausar'}
                </DropdownMenuItem>
              )}
              {canManage && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="min-h-11 px-2.5" variant="destructive" onClick={() => pedirEliminar(m)}>
                    <CiTrash aria-hidden="true" /> Eliminar
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <p className="mt-auto flex items-start gap-2 pt-4 pb-3 text-sm tabular-nums">
          <CiCalendarDate className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="wrap-anywhere">{horario}</span>
        </p>
        <footer className="flex min-h-12 items-center justify-between gap-2 border-t border-border text-xs text-muted-foreground">
          <span>{inscritos} {inscritos === 1 ? 'alumno' : 'alumnos'}</span>
          {!modoSeleccion && (
            <span className="inline-flex items-center gap-1 font-semibold text-primary-ink" aria-hidden="true">
              Ver materia <ArrowRight className="size-3.5" />
            </span>
          )}
        </footer>
      </article>
    )
  }

  return (
    <>
      <PageHeader
        title="Materias"
        action={
          <div className="flex flex-wrap gap-2">
            {canManage && !modoSeleccion && materias.length > 0 && (
              <Button variant="outline"
                onClick={() => setModoSeleccion(true)}
                className="gap-1.5 border px-4 py-2 text-sm font-medium"
              >
                <CiSelect className="h-4 w-4" aria-hidden="true" />
                Seleccionar
              </Button>
            )}
            {canManage && (
              <Button variant="default"
                onClick={abrirCreacion}
                className="px-4 py-2 text-sm font-medium"
              >
                + Nueva materia
              </Button>
            )}
          </div>
        }
      />

      {aviso && (
        <div role="status" className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-success/45 bg-success/18 px-4 py-3 text-sm text-success-foreground">
          <span>{aviso}</span>
          <Button variant="ghost" onClick={() => setAviso('')} className="text-success-foreground hover:text-success-foreground" aria-label="Cerrar aviso">✕</Button>
        </div>
      )}

      {/* Filtros */}
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <input aria-label="Buscar por nombre o clave"
            type="text"
            placeholder="Buscar por nombre o clave..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full rounded-xl border border-border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-60"
          />
          <select aria-label="Carrera"
            value={filtroCarrera}
            onChange={(e) => { setFiltroCarrera(e.target.value); setFiltroSemestre('') }}
            className="w-full rounded-xl border border-border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-60"
          >
            <option value="">Todas las carreras</option>
            {carreras.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
          <select aria-label="Semestre"
            value={filtroSemestre}
            onChange={(e) => setFiltroSemestre(e.target.value)}
            className="w-full rounded-xl border border-border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-36"
          >
            <option value="">Todos los semestres</option>
            {[1,2,3,4,5,6,7,8].map((s) => (
              <option key={s} value={s}>Semestre {s}</option>
            ))}
          </select>
          {hayFiltros && (
            <Button variant="ghost"
              onClick={() => { setBusqueda(''); setFiltroCarrera(''); setFiltroSemestre('') }}
              className="text-sm text-muted-foreground hover:text-muted-foreground px-2"
            >
              Limpiar
            </Button>
          )}
          {hayFiltros && (
            <span className="text-sm text-muted-foreground self-center">
              {materiasFiltradas.length} resultado{materiasFiltradas.length !== 1 ? 's' : ''}
            </span>
          )}
        </div>

      {modoSeleccion && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-sm">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={todosSeleccionados}
              onChange={alternarTodos}
              aria-label="Seleccionar todas las materias visibles"
              className="h-4 w-4"
            />
            Seleccionar todas
          </label>
          <span className="text-sm text-muted-foreground">
            {seleccionActiva.length} de {materiasFiltradas.length} seleccionada{seleccionActiva.length !== 1 ? 's' : ''}
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button variant="outline"
              type="button"
              onClick={editarSeleccion}
              disabled={seleccionActiva.length === 0}
              className="gap-1.5 border px-3 py-1.5 text-sm disabled:cursor-not-allowed"
            >
              <CiEdit className="h-4 w-4" aria-hidden="true" />
              Editar{seleccionActiva.length > 0 ? ` (${seleccionActiva.length})` : ''}
            </Button>
            <Button variant="destructive"
              type="button"
              onClick={() => setLote({ tipo: 'eliminar', loading: false, error: '' })}
              disabled={seleccionActiva.length === 0}
              className="gap-1.5 px-3 py-1.5 text-sm disabled:cursor-not-allowed"
            >
              <CiTrash className="h-4 w-4" aria-hidden="true" />
              Eliminar{seleccionActiva.length > 0 ? ` (${seleccionActiva.length})` : ''}
            </Button>
            <Button variant="ghost" type="button" onClick={salirDeSeleccion} className="px-3 py-1.5 text-sm">
              Cancelar
            </Button>
          </div>
        </div>
      )}

{carga.error && (
        <div role="alert" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-destructive/40 bg-destructive/18 px-4 py-3 text-sm text-destructive-foreground">
          <span>{carga.error}</span>
          <Button variant="link" type="button" className="px-0" onClick={fetchMaterias}>Reintentar</Button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {materiasFiltradas.map(renderMateria)}
        {materiasFiltradas.length === 0 && !carga.error && (
          <div role="status" className="col-span-full text-center py-16 text-muted-foreground">
            {carga.cargando ? 'Cargando materias…' : hayFiltros ? 'No hay materias que coincidan con los filtros.' : 'No hay materias registradas'}
          </div>
        )}
      </div>

      <Modal open={modal} onClose={cerrarModal} title={editandoId ? 'Editar materia' : 'Nueva materia'}>
        <form onSubmit={guardar} className="space-y-3 max-h-[70vh] overflow-y-auto pr-1">
          <div>
            <label htmlFor="materia-nombre" className="block text-xs font-medium text-foreground mb-1">Nombre *</label>
            <input id="materia-nombre" required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              placeholder="Ej: Cálculo Diferencial"
              className="w-full border border-border rounded-xl px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </div>
          <div>
            <label htmlFor="materia-clave" className="block text-xs font-medium text-foreground mb-1">Clave *</label>
            <input id="materia-clave" required value={form.clave} onChange={(e) => setForm({ ...form, clave: e.target.value.toUpperCase() })}
              placeholder="RSB-2403"
              className="w-full border border-border rounded-xl px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </div>

          <div>
            <label htmlFor="materia-descripcion" className="block text-xs font-medium text-foreground mb-1">Descripción</label>
            <textarea id="materia-descripcion" rows={3} value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
              placeholder="Opcional"
              className="w-full resize-y border border-border rounded-xl px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </div>

          {/* Carrera y semestre */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="materia-carrera" className="block text-xs font-medium text-foreground mb-1">Carrera</label>
              <select id="materia-carrera" value={form.carreraId} onChange={(e) => setForm({ ...form, carreraId: e.target.value })}
                className="w-full border border-border rounded-xl px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">Todas</option>
                {carreras.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="materia-semestre" className="block text-xs font-medium text-foreground mb-1">Semestre</label>
              <select id="materia-semestre" value={form.semestre} onChange={(e) => setForm({ ...form, semestre: e.target.value })}
                className="w-full border border-border rounded-xl px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">Todos</option>
                {[1,2,3,4,5,6,7,8,9,10,11,12].map((s) => (
                  <option key={s} value={s}>{s}°</option>
                ))}
              </select>
            </div>
          </div>

          {!editandoId && (
            <div>
              <label htmlFor="materia-unidades" className="block text-xs font-medium text-foreground mb-1">Número de unidades</label>
              <input id="materia-unidades" type="number" min={1} max={10} required value={form.numUnidades}
                onChange={(e) => setForm({ ...form, numUnidades: e.target.value })}
                className="w-full border border-border rounded-xl px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </div>
          )}
          <div className="rounded-xl border border-border bg-accent px-3 py-2 text-xs text-primary-ink">
            El horario, docente, aula y grupo se asignan después desde el módulo <strong>Gestión de Horarios</strong>.
          </div>
          {error && <p role="alert" className="text-destructive-foreground text-xs">{error}</p>}
          <div className="flex gap-2">
            <Button variant="default" type="submit" disabled={guardando} className="flex-1 py-2.5 font-medium disabled:cursor-not-allowed disabled:opacity-50">
              {guardando ? 'Guardando...' : editandoId ? 'Guardar cambios' : 'Crear materia'}
            </Button>
            {editandoId && (
              <Button variant="outline" type="button" onClick={cerrarModal} disabled={guardando} className="border px-4 py-2.5 text-sm font-medium disabled:opacity-50">
                Cancelar
              </Button>
            )}
          </div>
        </form>
      </Modal>

      <Modal open={confirmacion.open} onClose={cerrarConfirmacion} title="Eliminar materia">
        <div className="space-y-4">
          <p className="text-sm text-foreground">
            Se eliminará definitivamente <strong>{confirmacion.materia?.nombre}</strong> ({confirmacion.materia?.clave}). Esta acción no se puede deshacer.
          </p>
          <p className="text-sm text-muted-foreground">
            Se borran también sus unidades, horarios, sesiones de clase con sus asistencias, tareas con sus entregas, inscripciones y calificaciones. Los grupos y las academias se conservan, sólo dejan de tenerla asignada.
          </p>
          {confirmacion.error && <p role="alert" className="text-sm text-destructive-foreground">{confirmacion.error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline"
              type="button"
              onClick={cerrarConfirmacion}
              disabled={confirmacion.loading}
              className="border px-4 py-2.5 text-sm font-medium disabled:opacity-50"
            >
              Cancelar
            </Button>
            <Button variant="destructive"
              type="button"
              onClick={eliminarMateria}
              disabled={confirmacion.loading}
              className="px-4 py-2.5 text-sm font-medium disabled:opacity-50"
            >
              {confirmacion.loading ? 'Eliminando...' : 'Eliminar'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={lote.tipo === 'editar'} onClose={cerrarLote} busy={lote.loading} title={`Editar ${materiasSeleccionadas.length} materias`}
        description="Nombre, clave y descripción son propios de cada materia; aquí sólo se cambia lo que comparten.">
        <form onSubmit={guardarLote} className="space-y-3">
          <ul className="max-h-32 overflow-y-auto rounded-xl border border-border bg-background px-3 py-2 text-xs text-muted-foreground">
            {materiasSeleccionadas.map((m) => (
              <li key={m.id} className="truncate"><span className="font-semibold text-foreground">{m.clave}</span> · {m.nombre}</li>
            ))}
          </ul>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="lote-carrera" className="block text-xs font-medium text-foreground mb-1">Carrera</label>
              <select id="lote-carrera" value={formLote.carreraId} onChange={(e) => setFormLote({ ...formLote, carreraId: e.target.value })}
                className="w-full border border-border rounded-xl px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">Sin cambios</option>
                <option value="ninguno">Todas (sin carrera)</option>
                {carreras.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="lote-semestre" className="block text-xs font-medium text-foreground mb-1">Semestre</label>
              <select id="lote-semestre" value={formLote.semestre} onChange={(e) => setFormLote({ ...formLote, semestre: e.target.value })}
                className="w-full border border-border rounded-xl px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">Sin cambios</option>
                <option value="ninguno">Todos (sin semestre)</option>
                {[1,2,3,4,5,6,7,8,9,10,11,12].map((s) => (
                  <option key={s} value={s}>{s}°</option>
                ))}
              </select>
            </div>
          </div>
          {lote.error && <p role="alert" className="text-destructive-foreground text-xs">{lote.error}</p>}
          <div className="flex gap-2">
            <Button variant="default" type="submit" disabled={lote.loading} className="flex-1 py-2.5 font-medium disabled:cursor-not-allowed disabled:opacity-50">
              {lote.loading ? 'Guardando...' : 'Guardar cambios'}
            </Button>
            <Button variant="outline" type="button" onClick={cerrarLote} disabled={lote.loading} className="border px-4 py-2.5 text-sm font-medium disabled:opacity-50">
              Cancelar
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={lote.tipo === 'eliminar'} onClose={cerrarLote} busy={lote.loading} title={`Eliminar ${materiasSeleccionadas.length} materia${materiasSeleccionadas.length !== 1 ? 's' : ''}`}>
        <div className="space-y-4">
          <p className="text-sm text-foreground">
            Se eliminarán definitivamente las materias seleccionadas. Esta acción no se puede deshacer.
          </p>
          <ul className="max-h-40 overflow-y-auto rounded-xl border border-border bg-background px-3 py-2 text-xs text-muted-foreground">
            {materiasSeleccionadas.map((m) => (
              <li key={m.id} className="truncate"><span className="font-semibold text-foreground">{m.clave}</span> · {m.nombre}</li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            De cada una se borran también sus unidades, horarios, sesiones de clase con sus asistencias, tareas con sus entregas, inscripciones y calificaciones. Los grupos y las academias se conservan, sólo dejan de tenerla asignada.
          </p>
          {lote.error && <p role="alert" className="text-sm text-destructive-foreground">{lote.error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" type="button" onClick={cerrarLote} disabled={lote.loading} className="border px-4 py-2.5 text-sm font-medium disabled:opacity-50">
              Cancelar
            </Button>
            <Button variant="destructive" type="button" onClick={eliminarLote} disabled={lote.loading} className="px-4 py-2.5 text-sm font-medium disabled:opacity-50">
              {lote.loading ? 'Eliminando...' : `Eliminar ${materiasSeleccionadas.length}`}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}

export default function Materias() {
  const rol = useAuthStore((state) => state.user?.rol)
  return rol === 'ALUMNO' ? <MisMateriasAlumno /> : <MateriasGestion />
}
