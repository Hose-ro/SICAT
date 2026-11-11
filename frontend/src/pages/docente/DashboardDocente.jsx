import { Button } from '@/components/ui/button'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CalendarOff,
  CalendarPlus,
  Check,
  ChevronRight,
  ClipboardCheck,
  FileChartColumn,
  FilePlus2,
  FileCheck,
  FileText,
  GraduationCap,
  Search,
  UserPlus,
} from 'lucide-react'
import api from '../../api/axios'
import { confirmAction } from '@/lib/feedback'
import { useAuthStore } from '../../store/authStore'
import PeriodoEscolarCard from '../../components/PeriodoEscolarCard'
import DesempenoUnidad from './components/DesempenoUnidad'
import MisClasesRiesgo from './components/MisClasesRiesgo'
import ProximasReuniones from './components/ProximasReuniones'
import Recorrido from '@/components/onboarding/Recorrido'
import PrimerosPasos from './components/PrimerosPasos'
import { pasosDelDocente } from './primerosPasos'
import { claveDeFecha, fechaDeClave } from '../../lib/periodo'
import './dashboard-agenda.css'

const DIAS_LARGOS = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
]
const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

/** Estados en los que todavía se puede registrar la lista de esa clase. */
const ESTADOS_ABIERTOS = ['EN_CURSO', 'FUERA_DE_HORARIO', 'PROGRAMADA_AHORA']

function minutosDeHora(hora) {
  const [h, m] = String(hora ?? '').split(':').map(Number)
  return Number.isFinite(h) ? h * 60 + (m || 0) : 0
}

function formatearDuracion(minutos) {
  if (minutos < 60) return `${minutos} min`
  const horas = Math.floor(minutos / 60)
  const resto = minutos % 60
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`
}

function fechaLarga(fecha) {
  return `${DIAS_LARGOS[fecha.getDay()]} ${fecha.getDate()} de ${MESES[fecha.getMonth()]}`
}

export default function DashboardDocente() {
  const { user } = useAuthStore()
  const navigate = useNavigate()
  const [panel, setPanel] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [errorClase, setErrorClase] = useState('')
  const [iniciando, setIniciando] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [claseRiesgo, setClaseRiesgo] = useState(null)
  const [bienvenida, setBienvenida] = useState(false)
  const claveBienvenida = `sicat.docente.bienvenida.${user?.id}`
  // El "faltan X min" del encabezado se queda viejo si nadie lo refresca.
  const [ahora, setAhora] = useState(() => new Date())

  useEffect(() => {
    let active = true
    api
      .get('/dashboard/docente')
      .then((res) => {
        if (!active) return
        setPanel(res.data)
        // La bienvenida sale una sola vez y sólo a quien aún no prepara su
        // curso: el docente que ya trabaja en SICAT no la necesita.
        // Sin `configuracion` (backend anterior) no se sabe qué falta.
        const pendiente = Boolean(res.data.configuracion) && pasosDelDocente({ configuracion: res.data.configuracion, materias: res.data.materias ?? [], revisado: true })
          .some((paso) => !paso.hecho)
        let vista = false
        try { vista = localStorage.getItem(claveBienvenida) === 'vista' } catch { /* sin almacenamiento */ }
        if (pendiente && !vista) setBienvenida(true)
      })
      .catch((err) => {
        if (active) {
          setError(err.response?.data?.message ?? 'No se pudo cargar tu panel')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [claveBienvenida])

  useEffect(() => {
    const id = setInterval(() => setAhora(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])

  /**
   * Pasar lista necesita una sesión: si la clase ya está iniciada se reutiliza,
   * si no se abre en el momento con el horario de esa clase.
   */
  const pasarLista = useCallback(
    async (clase) => {
      if (!clase) return
      setErrorClase('')

      if (clase.sesion?.id) {
        navigate(`/docente/pasar-lista/${clase.sesion.id}`)
        return
      }

      setIniciando(true)
      try {
        const { data } = await api.post('/clases/iniciar', {
          horarioId: clase.horarioId,
        })
        navigate(`/docente/pasar-lista/${data.id}`)
      } catch (err) {
        setErrorClase(
          err.response?.data?.message ?? 'No se pudo iniciar la clase',
        )
      } finally {
        setIniciando(false)
      }
    },
    [navigate],
  )

  /**
   * La clase se justificó por una reunión de academia, pero el docente la dio
   * de todos modos: se abre como clase atrasada de hoy y cuenta normal.
   */
  const fechaHoy = panel?.fecha
  const pasarListaPorReunion = useCallback(
    async (clase) => {
      if (!clase) return
      setErrorClase('')
      if (!(await confirmAction({
        title: 'Pasar lista de todos modos',
        description: 'Esta clase está justificada por una reunión de academia. Esta asistencia contará en la calificación.',
        confirmLabel: 'Pasar lista',
      }))) return

      setIniciando(true)
      try {
        const { data } = await api.post('/clases/atrasada', {
          horarioId: clase.horarioId,
          fecha: fechaHoy ?? claveDeFecha(new Date()),
          aunqueJustificada: true,
        })
        navigate(`/docente/pasar-lista/${data.id}`)
      } catch (err) {
        setErrorClase(
          err.response?.data?.message ?? 'No se pudo abrir la clase',
        )
      } finally {
        setIniciando(false)
      }
    },
    [navigate, fechaHoy],
  )

  const claseDestacada = panel?.claseActual ?? panel?.proximaClase ?? null

  const materiasFiltradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase()
    const materias = panel?.materias ?? []
    if (!texto) return materias
    return materias.filter(
      (materia) =>
        materia.nombre.toLowerCase().includes(texto) ||
        (materia.clave ?? '').toLowerCase().includes(texto) ||
        (materia.grupo?.nombre ?? '').toLowerCase().includes(texto),
    )
  }, [busqueda, panel?.materias])

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-muted-foreground">
        Cargando tu panel...
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-destructive/40 bg-destructive/18 px-4 py-3 text-sm text-destructive-foreground">
        {error}
      </div>
    )
  }

  const pendientes = { ...panel?.pendientes, listasPendientes: panel?.resumen?.listasPendientes ?? 0 }
  const configuracion = panel?.configuracion
  // Sin grupos ni clases, todo lo demás de Inicio estaría vacío: sólo se
  // muestra por dónde empezar.
  const sinPreparar = Boolean(configuracion) && configuracion.grupos.length === 0 && configuracion.clasesProgramadas === 0

  const cerrarBienvenida = () => {
    setBienvenida(false)
    try { localStorage.setItem(claveBienvenida, 'vista') } catch { /* sin almacenamiento */ }
    // Al terminar la explicación, el siguiente paso es la guía.
    requestAnimationFrame(() => document.getElementById('primeros-pasos')?.focus())
  }

  const guia = configuracion && (
    <PrimerosPasos
      configuracion={configuracion}
      materias={panel?.materias ?? []}
      userId={user?.id}
      principal={sinPreparar}
      onComoFunciona={() => setBienvenida(true)}
    />
  )

  if (sinPreparar) {
    return (
      <div className="docente-agenda">
        <header>
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">Hola, {user?.nombre?.split(' ')[0] ?? 'Docente'}</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Antes de tu primera clase, prepara tu curso en cuatro pasos. Cuando termines, aquí verás tus clases del día, tus pendientes y a los alumnos que necesitan atención.
          </p>
        </header>
        <div className="docente-agenda-grid">
          <div className="min-w-0">{guia}</div>
          <aside className="min-w-0 space-y-4" aria-label="Calendario escolar">
            <section className="agenda-periodos rounded-[var(--radius-card)] border border-border bg-card p-5">
              <h2 className="mb-5 text-base font-semibold">Calendario escolar</h2>
              <PeriodoEscolarCard compacto />
            </section>
          </aside>
        </div>
        <Recorrido rol="DOCENTE" open={bienvenida} onClose={cerrarBienvenida} />
      </div>
    )
  }

  return (
    <div className="docente-agenda">
      <Encabezado nombre={user?.nombre?.split(' ')[0] ?? 'Docente'} fecha={ahora} resumen={panel?.resumen} />
      {errorClase && <p role="alert" className="mb-4 rounded-xl bg-destructive/18 p-3 text-sm text-destructive-foreground">{errorClase}</p>}
      {guia && <div className="mb-7">{guia}</div>}
      <Recorrido rol="DOCENTE" open={bienvenida} onClose={cerrarBienvenida} />
      {/* En el teléfono el orden es clases → pendientes → reuniones → acciones (dashboard-agenda.css). */}
      <div className="docente-agenda-grid agenda-hoy-grid">
        <div className="min-w-0 space-y-7">
          <AgendaHoy
            clases={panel?.clasesHoy ?? []}
            proximasSuspensiones={panel?.proximasSuspensiones ?? []}
            iniciando={iniciando}
            onPasarLista={pasarLista}
            onPasarListaReunion={pasarListaPorReunion}
            destacada={claseDestacada}
            suspension={panel?.suspensionHoy}
            ahora={ahora}
          />
          <ProximasReuniones ocultarVacio />
        </div>
        <aside className="min-w-0 space-y-4" aria-label="Acciones del docente">
          <Pendientes pendientes={pendientes} />
          <AccesosRapidos claseActual={panel?.claseActual} onPasarLista={pasarLista} iniciando={iniciando} />
        </aside>
      </div>
      {/* A todo lo ancho: la tabla lleva una columna por criterio. */}
      <div className="agenda-banda space-y-7">
        <MisClasesRiesgo
          materias={panel?.materias ?? []}
          onElegir={(clave) => setClaseRiesgo((actual) => ({ clave, n: (actual?.n ?? 0) + 1 }))}
        />
        <DesempenoUnidad
          materias={panel?.materias ?? []}
          claseActual={panel?.claseActual}
          proximaClase={panel?.proximaClase}
          userId={user?.id}
          seleccion={claseRiesgo}
        />
      </div>
      <div className="docente-agenda-grid">
        <div className="min-w-0">
          <Materias materias={materiasFiltradas} total={panel?.materias?.length ?? 0} busqueda={busqueda} onBuscar={setBusqueda} />
        </div>
        <aside className="min-w-0 space-y-4" aria-label="Calendario escolar">
          <section className="agenda-periodos rounded-[var(--radius-card)] border border-border bg-card p-5">
            <h2 className="mb-5 text-base font-semibold">Calendario escolar</h2>
            <PeriodoEscolarCard compacto />
          </section>
        </aside>
      </div>
    </div>
  )
}

// El día es el título: la pantalla trata de hoy.
function Encabezado({ nombre, fecha, resumen }) {
  const clases = resumen?.clasesHoy ?? 0

  return (
    <header>
      <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">{fechaLarga(fecha)}</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Hola, {nombre}. {clases === 0 ? 'Hoy no tienes clases programadas.' : `Tienes ${clases} clase${clases === 1 ? '' : 's'} hoy.`}
      </p>
    </header>
  )
}

/** Hoy no hay clases: ocupa el lugar de la clase destacada para que no pase desapercibido. */
function DiaSinClases({ suspension }) {
  return (
    <section
      role="status"
      className="flex items-start gap-4 rounded-2xl border-2 border-destructive/45 bg-destructive/18 p-5"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-destructive/22 text-destructive-foreground">
        <CalendarOff className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-destructive-foreground">
          Hoy no hay clases
        </p>
        <p className="mt-1 text-sm text-foreground">{suspension.motivo}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {suspension.institucional
            ? 'Suspensión marcada por la institución para todos los docentes. No se pasa lista.'
            : 'Lo marcaste en tu calendario de clases. No se pasa lista.'}
        </p>
      </div>
    </section>
  )
}

function ClaseDestacada({
  clase,
  ahora,
  iniciando,
  onPasarLista,
}) {
  if (!clase) {
    return (
      <section className="rounded-2xl border border-border bg-card px-5 py-6 text-center">
        <p className="text-sm font-medium text-foreground">
          No tienes más clases hoy
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Aprovecha para revisar entregas o programar tus próximas sesiones.
        </p>
      </section>
    )
  }

  const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes()
  const restante = minutosDeHora(clase.horaFin) - minutosAhora
  const faltanParaEmpezar = minutosDeHora(clase.horaInicio) - minutosAhora
  const iniciada = Boolean(clase.sesion?.activa)
  const puedeRegistrar = ESTADOS_ABIERTOS.includes(clase.estado)

  let etiqueta = 'Siguiente clase'
  let tonoEtiqueta = 'bg-muted text-muted-foreground'
  if (iniciada) {
    etiqueta = 'Clase iniciada'
    tonoEtiqueta = "bg-success/22 text-success-foreground "
  } else if (clase.dentroDeHorario) {
    etiqueta = 'En curso'
    tonoEtiqueta = "bg-success/22 text-success-foreground "
  }

  let detalleTiempo = `${clase.horaInicio} – ${clase.horaFin}`
  if (clase.dentroDeHorario && restante > 0) {
    detalleTiempo = `termina en ${formatearDuracion(restante)} · ${detalleTiempo}`
  } else if (!clase.dentroDeHorario && faltanParaEmpezar > 0) {
    detalleTiempo = `empieza en ${formatearDuracion(faltanParaEmpezar)} · ${detalleTiempo}`
  }

  return (
    <section className="agenda-clase rounded-xl bg-muted p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-full px-3 py-1 text-xs font-medium ${tonoEtiqueta}`}
        >
          {etiqueta}
        </span>
        <span className="text-xs text-muted-foreground">{detalleTiempo}</span>
      </div>

      <div className="mt-3 flex flex-col items-start gap-5">
        <div className="min-w-0">
          <h2 className="text-xl leading-snug font-semibold tracking-tight text-foreground">
            {clase.materia?.nombre}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {clase.grupo?.nombre ?? 'Sin grupo'} ·{' '}
            {clase.aula?.nombre ?? 'Sin aula'}
            {clase.unidadActiva
              ? ` · ${clase.unidadActiva.nombre}`
              : ' · Sin unidad activa'}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          {puedeRegistrar && (
            <Button variant="default"
              type="button"
              onClick={() => onPasarLista(clase)}
              disabled={iniciando}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium disabled:opacity-60"
            >
              <ClipboardCheck className="h-4 w-4" />
              {iniciada ? 'Pasar lista' : 'Iniciar y pasar lista'}
            </Button>
          )}
          <Link
            to={`/materias/${clase.materiaId}`}
            className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${puedeRegistrar ? 'border border-border text-foreground hover:bg-card' : 'bg-primary text-primary-foreground hover:bg-primary-strong'}`}
          >
            Ver materia <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

    </section>
  )
}

function AccesosRapidos({ claseActual, onPasarLista, iniciando }) {
  const navigate = useNavigate()

  const accesos = [
    {
      icono: ClipboardCheck,
      titulo: 'Pasar lista',
      detalle: claseActual
        ? claseActual.materia?.nombre
        : 'Sin clase en curso ahora',
      onClick: () =>
        claseActual ? onPasarLista(claseActual) : navigate('/asistencias'),
    },
    {
      icono: FilePlus2,
      titulo: 'Nueva tarea',
      detalle: 'Asignar a un grupo',
      onClick: () => navigate('/docente/tareas/crear'),
    },
    {
      icono: GraduationCap,
      titulo: 'Capturar calificaciones',
      onClick: () => navigate('/calificaciones'),
    },
    {
      icono: CalendarPlus,
      titulo: 'Programar clase',
      detalle: 'Horario y aula',
      onClick: () => navigate('/docente/horario/editar'),
    },
    {
      icono: FileChartColumn,
      titulo: 'Reporte parcial',
      detalle: 'Del semestre, en PDF o Excel',
      onClick: () => navigate('/reportes/parcial-semestre'),
    },
  ]

  return (
    <section className="agenda-accesos rounded-[var(--radius-card)] border border-border bg-card p-5">
      <h2 className="mb-4 text-base font-semibold">Acciones rápidas</h2>
      {accesos.map((acceso) => (
        <Button variant="outline"
          key={acceso.titulo}
          type="button"
          onClick={acceso.onClick}
          disabled={iniciando && acceso.titulo === 'Pasar lista'}
          // En el teléfono «Pasar lista» ya está en la barra inferior.
          data-en-barra={acceso.titulo === 'Pasar lista' || undefined}
          className="agenda-acceso"
        >
          <acceso.icono className="h-5 w-5 text-primary-ink" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-foreground">{acceso.titulo}</span>
            {acceso.detalle && <span className="mt-1 block whitespace-normal text-xs text-muted-foreground">{acceso.detalle}</span>}
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      ))}
    </section>
  )
}

function AgendaHoy({ clases, proximasSuspensiones, iniciando, onPasarLista, onPasarListaReunion, destacada, suspension, ahora }) {
  const otrasClases = suspension ? clases : clases.filter(clase => clase.horarioId !== destacada?.horarioId)
  return (
    <article className="rounded-[var(--radius-card)] border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">Clases de hoy</h2>
        <Link to="/docente/horario" className="inline-flex items-center gap-2 text-xs font-medium text-primary-ink">
          Ver horario completo <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-6">
        {suspension ? <DiaSinClases suspension={suspension} /> : destacada ? (
          <div className="agenda-timeline">
            <div className="agenda-horas"><strong>{destacada.horaInicio}</strong><span>{destacada.horaFin}</span></div>
            <ClaseDestacada clase={destacada} ahora={ahora} iniciando={iniciando} onPasarLista={onPasarLista} />
          </div>
        ) : <ClaseDestacada clase={null} />}
      </div>
      {otrasClases.length === 0 && clases.length > 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          No hay más clases en la agenda de hoy.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {otrasClases.map((clase) => (
            <li
              key={clase.horarioId}
              className="flex flex-wrap items-center gap-3 py-3"
            >
              <span className="w-11 shrink-0 text-xs tabular-nums text-muted-foreground">
                {clase.horaInicio}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-foreground">
                  {clase.materia?.nombre}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {clase.grupo?.nombre ?? 'Sin grupo'} ·{' '}
                  {clase.aula?.nombre ?? 'Sin aula'}
                </p>
              </div>
              <EstadoClase
                clase={clase}
                iniciando={iniciando}
                onPasarLista={onPasarLista}
                onPasarListaReunion={onPasarListaReunion}
                ahora={ahora}
              />
            </li>
          ))}
        </ul>
      )}

      {proximasSuspensiones.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="text-xs font-medium text-muted-foreground">
            Próximos días sin clases
          </p>
          <ul className="mt-1.5 space-y-1">
            {proximasSuspensiones.map((item) => (
              <li key={item.fecha} className="flex items-baseline gap-2 text-xs">
                <span className="shrink-0 font-medium text-destructive-foreground">
                  {fechaLocalCorta(item.fecha)}
                </span>
                <span className="truncate text-muted-foreground">
                  {item.motivo}
                  {item.institucional && ' · institución'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  )
}

function fechaLocalCorta(clave) {
  return fechaDeClave(clave).toLocaleDateString('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

function EstadoClase({ clase, iniciando, onPasarLista, onPasarListaReunion, ahora }) {
  if (clase.estado === 'SUSPENDIDA') {
    const etiqueta = (
      <span
        className="shrink-0 rounded-full bg-destructive/18 px-2.5 py-1 text-xs font-medium text-destructive-foreground"
        title={clase.suspensionMotivo ?? undefined}
      >
        {clase.reunionId ? 'Reunión de academia' : 'Sin clases'}
      </span>
    )
    // Justificada por reunión y ya pasada su hora: el docente puede haberla
    // dado de todos modos.
    const minutosAhora = ahora ? ahora.getHours() * 60 + ahora.getMinutes() : 0
    if (!clase.reunionId || !onPasarListaReunion || minutosAhora <= minutosDeHora(clase.horaFin)) {
      return etiqueta
    }
    return (
      <span className="inline-flex shrink-0 flex-wrap items-center justify-end gap-2">
        {etiqueta}
        <Button variant="ghost"
          type="button"
          onClick={() => onPasarListaReunion(clase)}
          disabled={iniciando}
          className="shrink-0 rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary-ink transition hover:bg-primary/20 disabled:opacity-60"
        >
          Pasar lista de todos modos
        </Button>
      </span>
    )
  }

  if (clase.estado === 'FINALIZADA') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-xs text-success-foreground ">
        <Check className="h-3.5 w-3.5" />
        Registrada
      </span>
    )
  }

  if (ESTADOS_ABIERTOS.includes(clase.estado) || clase.estado === 'PASADA') {
    const atrasada = clase.estado === 'PASADA'
    return (
      <Button variant="ghost"
        type="button"
        onClick={() => onPasarLista(clase)}
        disabled={iniciando}
        className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition disabled:opacity-60 ${
          atrasada
            ? "bg-destructive/18 text-destructive-foreground hover:bg-destructive/20"
            : "bg-primary/10 text-primary-ink hover:bg-primary/20"
        }`}
      >
        {atrasada ? 'Sin registrar' : 'Pasar lista'}
      </Button>
    )
  }

  return (
    <span className="shrink-0 text-xs text-muted-foreground">Programada</span>
  )
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

/** Sólo lo que de verdad espera algo: un renglón en cero no pide atención. */
function Pendientes({ pendientes }) {
  const filas = [
    {
      icono: ClipboardCheck,
      tono: 'text-destructive-foreground',
      n: pendientes.listasPendientes ?? 0,
      texto: (n) => `${plural(n, 'lista', 'listas')} sin pasar`,
      to: '/asistencias',
    },
    {
      icono: AlertTriangle,
      tono: 'text-destructive-foreground',
      n: pendientes.alumnosEnRiesgo ?? 0,
      texto: (n) => `${plural(n, 'alumno', 'alumnos')} en riesgo`,
      to: '/docente/riesgo',
    },
    {
      icono: FileText,
      tono: 'text-warning-foreground',
      n: pendientes.entregasSinCalificar ?? 0,
      texto: (n) => `${plural(n, 'entrega', 'entregas')} sin calificar`,
      to: '/tareas',
    },
    {
      icono: FileCheck,
      tono: 'text-warning-foreground',
      n: pendientes.justificantes ?? 0,
      texto: (n) => `${plural(n, 'justificante', 'justificantes')} de faltas por revisar`,
      to: '/docente/justificantes',
    },
  ].filter((fila) => fila.n > 0)

  if (!filas.length) return (
    <article className="agenda-pendientes flex items-center gap-3 rounded-[var(--radius-card)] border border-border bg-success/18 p-5">
      <Check className="h-5 w-5 shrink-0 text-success-foreground" aria-hidden="true" />
      <div><h2 className="text-sm font-semibold">Estás al día</h2><p className="mt-1 text-xs text-foreground">No hay pendientes por revisar.</p></div>
    </article>
  )

  return (
    <article className="agenda-pendientes rounded-[var(--radius-card)] border border-border bg-card p-5">
      <h2 className="text-sm font-semibold text-foreground">Requiere tu atención</h2>
      <ul className="mt-2 divide-y divide-border">
        {filas.map((fila) => (
          <li key={fila.to}>
            <Link to={fila.to} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-muted/50">
              <fila.icono className={`h-4 w-4 shrink-0 ${fila.tono}`} aria-hidden="true" />
              <span className="min-w-0 flex-1 text-sm text-foreground">{fila.texto(fila.n)}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </article>
  )
}

function Materias({ materias, total, busqueda, onBuscar }) {
  return (
    <article className="agenda-materias">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-semibold text-foreground">
          Mis materias{' '}
          <span className="font-normal text-muted-foreground">· {total}</span>
        </h2>
        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input aria-label="Buscar materia o grupo"
            type="search"
            value={busqueda}
            onChange={(event) => onBuscar(event.target.value)}
            placeholder="Buscar materia o grupo"
            className="w-full rounded-xl border border-border bg-background py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          />
        </div>
      </div>

      {materias.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {total === 0
            ? 'Todavía no impartes materias en este periodo.'
            : 'Ninguna materia coincide con tu búsqueda.'}
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {materias.map((materia) => (
            <li key={`${materia.id}-${materia.grupo?.id ?? 'sin-grupo'}`}>
              <Link
                to={
                  materia.grupo
                    ? `/materias/${materia.id}?grupo=${materia.grupo.id}`
                    : `/materias/${materia.id}`
                }
                className="-mx-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-2 py-2.5 transition hover:bg-muted/50"
              >
                <span className="min-w-0 flex-1 basis-48 text-sm leading-relaxed text-foreground">
                  {materia.nombre}
                  {materia.grupo && (
                    <span className="text-muted-foreground">
                      {' '}
                      · {materia.grupo.nombre}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {materia.porcentajeAsistencia === null
                    ? 'Sin registros'
                    : `${materia.porcentajeAsistencia}% asistencia`}
                </span>
                <EstadoMateria materia={materia} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

function EstadoMateria({ materia }) {
  if (materia.alumnosEnRiesgo > 0) {
    return (
      <span className="shrink-0 rounded-full bg-destructive/18 px-2.5 py-0.5 text-xs font-medium text-destructive-foreground">
        {materia.alumnosEnRiesgo} en riesgo
      </span>
    )
  }

  if (materia.entregasSinCalificar > 0) {
    return (
      <span className="shrink-0 rounded-full bg-warning/22 px-2.5 py-0.5 text-xs font-medium text-warning-foreground ">
        {materia.entregasSinCalificar} por calificar
      </span>
    )
  }

  return (
    <span className="shrink-0 rounded-full bg-success/22 px-2.5 py-0.5 text-xs font-medium text-success-foreground ">
      Al día
    </span>
  )
}
