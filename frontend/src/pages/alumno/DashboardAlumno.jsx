import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ChevronRight } from 'lucide-react'
import api from '../../api/axios'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/buttonVariants'
import { cn } from '@/lib/utils'
import { useAuthStore } from '../../store/authStore'
import { RIESGO_FALTAS, textoMargenRiesgo } from '../../lib/estadosAlumno'
import { clasesDeHoy, fechaDeClave, proximoDiaSinClases, tareasPorHacer } from '../../lib/inicioAlumno'
import ClaseEnCursoAviso from './components/ClaseEnCursoAviso'
import RegistrarAsistenciaCodigo from './components/RegistrarAsistenciaCodigo'
import EstadoTareaChip from './components/EstadoTareaChip'
import { permisoAvisos } from '../../lib/avisosSistema'
import { activarPush } from '../../lib/push'
import Recorrido from '@/components/onboarding/Recorrido'
import { claveRecorrido } from '@/components/onboarding/recorridos'
import usePrimeraVez from '@/components/onboarding/usePrimeraVez'

const CLASES_ACTIVAS_MS = 30000
const TAREAS_VISIBLES = 5

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`
const enlace = 'inline-flex min-h-11 items-center text-sm font-medium text-primary-ink underline-offset-4 hover:underline sm:min-h-8'
const fechaCorta = (valor) => new Date(valor).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })

function fechaLarga(fecha) {
  const texto = fecha.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

function Bloque({ titulo, accion, children }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5" aria-label={titulo}>
      <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-foreground">{titulo}</h2>
        {accion}
      </div>
      {children}
    </section>
  )
}

function Vacio({ children }) {
  return <p className="text-sm text-muted-foreground">{children}</p>
}

function ErrorSeccion({ children }) {
  return <p role="alert" className="text-sm text-destructive-foreground">{children}</p>
}

/** Un botón pequeño en vez de una tarjeta fija: sólo aparece mientras no se ha decidido. */
function ActivarAvisos() {
  const [permiso, setPermiso] = useState(permisoAvisos)
  if (permiso !== 'default') return null
  return (
    <Button variant="ghost" size="sm" className="text-primary-ink" title="Te avisa en el teléfono cuando inicie la clase, haya tarea nueva o esté por vencer, aunque SICAT esté cerrado"
      onClick={async () => setPermiso(await activarPush().catch(() => permisoAvisos()))}>
      Activar avisos
    </Button>
  )
}

/** Sólo lo que pide atención; sin nada que decir, no ocupa lugar. */
function Alertas({ materias }) {
  const alertas = materias
    .map(({ materia, resumen }) => ({ materia, resumen, margen: textoMargenRiesgo(resumen ?? {}) }))
    .filter((item) => item.margen)
    .sort((a, b) => (a.margen.tono === 'alerta' ? 0 : 1) - (b.margen.tono === 'alerta' ? 0 : 1))
  if (!alertas.length) return null
  const hayRiesgo = alertas.some((a) => a.margen.tono === 'alerta')
  return (
    <section aria-label="Alertas" className={cn('rounded-2xl border px-4 py-1', hayRiesgo ? 'border-destructive/35 bg-destructive/5' : 'border-warning/40 bg-warning/5')}>
      <ul className="divide-y divide-border">
        {alertas.map(({ materia, resumen, margen }) => (
          <li key={materia.id}>
            <Link to={`/alumno/materias/${materia.id}`} className="-mx-1 flex min-h-12 items-center gap-3 rounded-lg px-1 py-2 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
              <AlertTriangle className={cn('size-4 shrink-0', margen.tono === 'alerta' ? 'text-destructive-foreground' : 'text-warning-foreground')} aria-hidden="true" />
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-medium text-foreground">{materia.nombre}</span>
                <span className={cn('block', margen.tono === 'alerta' ? 'text-destructive-foreground' : 'text-warning-foreground')}>
                  {margen.tono === 'alerta' ? `${RIESGO_FALTAS} (${resumen.porcentaje} %). ${margen.texto.replace('Para salir del riesgo: ', 'Para salir: ')}` : margen.texto}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

const AVISOS_VISIBLES = 3
const DIAS_AVISO_NUEVO = 7

/** Lo último que escribieron los docentes; lo dirigido al alumno va primero. */
function AvisosRecientes({ avisos, ahora }) {
  const recientes = avisos
    .filter((a) => ahora - new Date(a.createdAt) <= DIAS_AVISO_NUEVO * 86400000)
    .sort((a, b) => Number(Boolean(b.alumnoId)) - Number(Boolean(a.alumnoId)) || new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, AVISOS_VISIBLES)
  if (!recientes.length) return null
  return (
    <Bloque titulo="Avisos">
      <ul className="divide-y divide-border">
        {recientes.map((aviso) => (
          <li key={aviso.id}>
            <Link to={`/alumno/materias/${aviso.materia?.id}`} className="-mx-1 block rounded-lg px-1 py-2.5 first:pt-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
              <span className="flex items-baseline gap-2">
                <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{aviso.titulo}</span>
                {aviso.alumnoId && <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary-ink">Sólo para ti</span>}
              </span>
              <span className="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">{aviso.cuerpo}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {[aviso.materia?.nombre, aviso.docente?.nombre, fechaCorta(aviso.createdAt)].filter(Boolean).join(' · ')}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Bloque>
  )
}

function TareasPendientes({ tareas }) {
  if (!tareas.length) return <Vacio>No tienes tareas por entregar.</Vacio>
  return (
    <ul className="divide-y divide-border">
      {tareas.slice(0, TAREAS_VISIBLES).map(({ tarea, motivo, plazo, estado }) => (
        <li key={tarea.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
          {/* En teléfono el título va en su propio renglón para que se lea completo. */}
          <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
            <p className="text-sm font-medium text-foreground sm:truncate">{tarea.titulo}</p>
            <p className="text-xs text-muted-foreground">
              {[tarea.materia?.nombre, plazo.relativo].filter(Boolean).join(' · ')}
            </p>
          </div>
          <EstadoTareaChip estado={estado} className="mr-auto sm:mr-0" />
          <Link
            to={`/alumno/tareas/${tarea.id}`}
            aria-label={`${motivo === 'corregir' ? 'Corregir' : 'Entregar'} ${tarea.titulo}`}
            className={cn(buttonVariants({ size: 'sm', variant: 'outline' }))}
          >
            {motivo === 'corregir' ? 'Corregir' : 'Entregar'}
          </Link>
        </li>
      ))}
    </ul>
  )
}

function ClasesHoy({ clases }) {
  if (!clases.length) return <Vacio>Hoy no tienes clases.</Vacio>
  const etiqueta = { ahora: 'Ahora', siguiente: 'Sigue' }
  return (
    <ol className="divide-y divide-border">
      {clases.map((clase) => (
        <li
          key={clase.id ?? `${clase.materia?.id}-${clase.horaInicio}`}
          className={cn('flex items-center gap-3 py-2.5 first:pt-0 last:pb-0', clase.estado === 'terminada' && 'text-muted-foreground')}
        >
          <span className={cn('w-12 shrink-0 text-sm font-semibold tabular-nums', clase.estado === 'terminada' ? 'text-muted-foreground' : 'text-foreground')}>
            {clase.horaInicio}
          </span>
          <span className="min-w-0 flex-1">
            <span className={cn('block truncate text-sm font-medium', clase.estado === 'terminada' ? 'text-muted-foreground' : 'text-foreground')}>{clase.materia?.nombre}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {[clase.aula?.nombre, `hasta ${clase.horaFin}`].filter(Boolean).join(' · ')}
            </span>
          </span>
          {etiqueta[clase.estado] && (
            <span className="shrink-0 text-xs font-medium text-primary-ink">{etiqueta[clase.estado]}</span>
          )}
        </li>
      ))}
    </ol>
  )
}

function DiaSinClases({ dia }) {
  if (!dia) return null
  return (
    <p className="mt-4 border-t border-border pt-3 text-sm text-muted-foreground">
      <span className="font-medium text-foreground first-letter:uppercase">Sin clases el {fechaDeClave(dia.fecha)}</span>
      {' · '}{dia.institucional ? dia.motivo : `${dia.materias.join(', ')} (${dia.motivo})`}
    </p>
  )
}

/** Inicio del alumno: qué urge, qué tiene que hacer y qué clases tiene hoy. */
export default function DashboardAlumno() {
  const user = useAuthStore((state) => state.user)
  // La primera vez que entra, el alumno ve cómo funciona su panel.
  const [bienvenida, cerrarBienvenida] = usePrimeraVez(claveRecorrido('alumno', user?.id))
  const [datos, setDatos] = useState({})
  const [errores, setErrores] = useState({})
  const [cargando, setCargando] = useState(true)
  const [clasesActivas, setClasesActivas] = useState([])
  const [recienRegistrada, setRecienRegistrada] = useState(null)
  const ahora = useMemo(() => new Date(), [])

  useEffect(() => {
    let cancelado = false
    // Cada sección carga por su cuenta: si una falla, las demás se ven igual.
    const fuentes = {
      tareas: () => api.get('/tareas/mis-tareas'),
      asistencias: () => api.get('/asistencias/mis-resumen'),
      horario: () => api.get('/horarios/mis-horarios-alumno'),
      diasSinClases: () => api.get('/periodos/actual/dias-sin-clases'),
      avisos: () => api.get('/avisos/mios'),
    }
    Promise.allSettled(Object.values(fuentes).map((cargar) => cargar())).then((resultados) => {
      if (cancelado) return
      const nuevos = {}
      const fallas = {}
      Object.keys(fuentes).forEach((clave, i) => {
        if (resultados[i].status === 'fulfilled') nuevos[clave] = resultados[i].value.data
        else fallas[clave] = true
      })
      setDatos(nuevos)
      setErrores(fallas)
      setCargando(false)
    })
    return () => { cancelado = true }
  }, [])

  // La clase en curso cambia durante el día: se consulta seguido mientras se ve.
  const cargarClasesActivas = useCallback(() => {
    if (document.hidden) return
    api.get('/clases/mis-clases-activas').then((res) => setClasesActivas(res.data ?? [])).catch(() => {})
  }, [])
  useEffect(() => {
    cargarClasesActivas()
    const timer = setInterval(cargarClasesActivas, CLASES_ACTIVAS_MS)
    document.addEventListener('visibilitychange', cargarClasesActivas)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', cargarClasesActivas)
    }
  }, [cargarClasesActivas])

  const conPase = clasesActivas.filter((sesion) => sesion.pase && !sesion.miAsistencia)
  const tareas = useMemo(() => tareasPorHacer(datos.tareas ?? [], ahora), [datos.tareas, ahora])
  const clasesHoy = useMemo(() => clasesDeHoy(datos.horario?.horarios ?? [], ahora), [datos.horario, ahora])
  const diaSinClases = proximoDiaSinClases(datos.diasSinClases ?? [], ahora)

  const urgentes = tareas.filter((t) => t.motivo !== 'pendiente').length
  const resumen = cargando ? 'Cargando…'
    : !datos.tareas ? fechaLarga(ahora)
      : `${fechaLarga(ahora)} · ${tareas.length ? plural(tareas.length, 'tarea por hacer', 'tareas por hacer') : 'sin tareas pendientes'}${urgentes ? `, ${urgentes} ${urgentes === 1 ? 'urge' : 'urgen'}` : ''}`

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Hola, {user?.nombre?.split(' ')[0] ?? 'alumno'}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{resumen}</p>
      </header>

      <RegistrarAsistenciaCodigo sesiones={conPase} onDescartar={() => setRecienRegistrada(null)}
        onRegistrada={(marca) => { setRecienRegistrada(marca.sesionId); cargarClasesActivas() }} />
      {/* La clase con pase abierto (o recién registrada) ya se ve arriba: no se repite. */}
      {clasesActivas.filter((sesion) => !conPase.includes(sesion) && sesion.id !== recienRegistrada)
        .map((sesion) => <ClaseEnCursoAviso key={sesion.id} sesion={sesion} enlace />)}
      {errores.asistencias
        ? <ErrorSeccion>No se pudo revisar tu asistencia.</ErrorSeccion>
        : !cargando && <Alertas materias={datos.asistencias ?? []} />}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <div className="min-w-0 space-y-5">
        <Bloque
          titulo="Por hacer"
          accion={<Link to="/tareas" className={enlace}>{tareas.length > TAREAS_VISIBLES ? `Ver todas (${tareas.length})` : 'Mis tareas'}</Link>}
        >
          {errores.tareas ? <ErrorSeccion>No se pudieron cargar tus tareas.</ErrorSeccion>
            : cargando ? <Vacio>Cargando…</Vacio> : <TareasPendientes tareas={tareas} />}
        </Bloque>
        {!cargando && <AvisosRecientes avisos={datos.avisos ?? []} ahora={ahora} />}
        </div>
        <Bloque titulo="Hoy" accion={<ActivarAvisos />}>
          {errores.horario ? <ErrorSeccion>No se pudo cargar tu horario.</ErrorSeccion>
            : cargando ? <Vacio>Cargando…</Vacio> : <ClasesHoy clases={clasesHoy} />}
          {!cargando && <DiaSinClases dia={diaSinClases} />}
          <Link to="/alumno/horario" className={cn(enlace, 'mt-3')}>Ver la semana</Link>
        </Bloque>
      </div>
      <Recorrido rol="ALUMNO" open={bienvenida} onClose={cerrarBienvenida} />
    </div>
  )
}
