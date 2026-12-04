import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, ChevronRight } from 'lucide-react'
import api from '../../api/axios'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/buttonVariants'
import { cn } from '@/lib/utils'
import { useAuthStore } from '../../store/authStore'
import useEvaluacionDocente from '@/hooks/useEvaluacionDocente'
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
import './dashboard-alumno.css'

const CLASES_ACTIVAS_MS = 30000
const TAREAS_VISIBLES = 5

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`
const enlace = 'inline-flex min-h-11 items-center text-sm font-medium text-primary-ink underline-offset-4 hover:underline sm:min-h-8'
const fechaCorta = (valor) => new Date(valor).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })

function fechaLarga(fecha) {
  const texto = fecha.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

function Bloque({ titulo, accion, className, children }) {
  return (
    <section className={cn('rounded-[var(--radius-card)] border border-border bg-card p-5', className)} aria-label={titulo}>
      <div className="alumno-inicio__titulo mb-3 flex min-h-8 flex-wrap items-center justify-between gap-x-3">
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

function ErrorSeccion({ className, children }) {
  return <p role="alert" className={cn('text-sm text-destructive-foreground', className)}>{children}</p>
}

/** Un botón pequeño en vez de una tarjeta fija: sólo aparece mientras no se ha decidido. */
function ActivarAvisos({ className }) {
  const [permiso, setPermiso] = useState(permisoAvisos)
  if (permiso !== 'default') return null
  return (
    <Button variant="ghost" size="sm" className={cn('min-h-11 text-primary-ink sm:min-h-8', className)} title="Te avisa en el teléfono cuando inicie la clase, haya tarea nueva o esté por vencer, aunque SICAT esté cerrado"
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
  return (
    <section aria-label="Alertas" className="alumno-inicio__alertas rounded-[var(--radius-card)] border border-border bg-card p-5">
      <h2 className="mb-2 text-sm font-semibold text-foreground">Alertas de asistencia</h2>
      <ul className="divide-y divide-border">
        {alertas.map(({ materia, resumen, margen }) => (
          <li key={materia.id}>
            <Link to={`/alumno/materias/${materia.id}`} className="-mx-1 flex min-h-12 items-center gap-3 rounded-lg px-1 py-2 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
              <AlertTriangle className={cn('size-4 shrink-0', margen.tono === 'alerta' ? 'text-destructive-foreground' : 'text-warning-foreground')} aria-hidden="true" />
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-medium text-foreground">{materia.nombre}</span>
                <span className={cn('mt-1 block', margen.tono === 'alerta' ? 'text-destructive-foreground' : 'text-warning-foreground')}>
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
function AvisosRecientes({ avisos }) {
  return (
    <Bloque titulo="Avisos" className="alumno-inicio__avisos" accion={<ActivarAvisos />}>
      <ul className="divide-y divide-border">
        {avisos.map((aviso) => (
          <li key={aviso.id}>
            <Link to={`/alumno/materias/${aviso.materia?.id}`} className="-mx-1 block rounded-lg px-1 py-2.5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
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
        <li key={tarea.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-3 last:pb-0">
          <div className="col-span-full min-w-0">
            <p className="text-sm font-medium wrap-break-word text-foreground">{tarea.titulo}</p>
            <p className="text-xs text-muted-foreground">
              {[tarea.materia?.nombre, plazo.relativo].filter(Boolean).join(' · ')}
            </p>
          </div>
          <EstadoTareaChip estado={estado} className="justify-self-start" />
          <Link
            to={`/alumno/tareas/${tarea.id}`}
            aria-label={`${motivo === 'corregir' ? 'Corregir' : 'Entregar'} ${tarea.titulo}`}
            className={cn(buttonVariants({ size: 'sm', variant: 'outline' }), 'min-h-11 sm:min-h-7')}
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
  const destacada = clases.find((clase) => etiqueta[clase.estado])
  return (
    <ol className="divide-y divide-border">
      {clases.map((clase) => {
        const clave = clase.id ?? `${clase.materia?.id}-${clase.horaInicio}`
        const terminada = clase.estado === 'terminada'

        if (clase === destacada) {
          return (
            <li key={clave} className="grid grid-cols-[44px_minmax(0,1fr)] gap-2.5 py-3 first:pt-0 last:pb-0 sm:grid-cols-[64px_minmax(0,1fr)] sm:gap-3">
              <div className="flex flex-col gap-1.5 border-r border-border pt-3 text-xs tabular-nums">
                <time className="font-semibold text-foreground sm:text-sm">{clase.horaInicio}</time>
                <time className="text-muted-foreground">{clase.horaFin}</time>
              </div>
              <div className="rounded-xl bg-muted p-3.5 sm:p-5">
                <span className={cn('inline-flex rounded-full px-2.5 py-1 text-xs font-medium', clase.estado === 'ahora'
                  ? 'bg-success/22 text-success-foreground'
                  : 'bg-card text-muted-foreground')}>{etiqueta[clase.estado]}</span>
                <p className="mt-3 text-lg leading-snug font-semibold wrap-break-word tracking-tight text-foreground sm:text-xl">{clase.materia?.nombre}</p>
                {clase.aula?.nombre && <p className="mt-1 text-sm text-muted-foreground">{clase.aula.nombre}</p>}
              </div>
            </li>
          )
        }

        return (
          <li key={clave} className="flex min-h-14 items-center gap-3 py-3 first:pt-0 last:pb-0">
            <time className={cn('w-12 shrink-0 text-sm font-semibold tabular-nums', terminada ? 'text-muted-foreground' : 'text-foreground')}>
              {clase.horaInicio}
            </time>
            <span className="min-w-0 flex-1">
              <span className={cn('block text-sm font-medium wrap-break-word', terminada ? 'text-muted-foreground' : 'text-foreground')}>{clase.materia?.nombre}</span>
              <span className="block text-xs text-muted-foreground">
                {[clase.aula?.nombre, `hasta ${clase.horaFin}`].filter(Boolean).join(' · ')}
              </span>
            </span>
            {etiqueta[clase.estado] && (
              <span className="shrink-0 text-xs font-medium text-primary-ink">{etiqueta[clase.estado]}</span>
            )}
          </li>
        )
      })}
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

  const [evaluacion] = useEvaluacionDocente()
  const porEvaluar = evaluacion?.abierta ? evaluacion.materias.filter((m) => !m.respondida).length : 0
  const conPase = clasesActivas.filter((sesion) => sesion.pase && !sesion.miAsistencia)
  const tareas = useMemo(() => tareasPorHacer(datos.tareas ?? [], ahora), [datos.tareas, ahora])
  const clasesHoy = useMemo(() => clasesDeHoy(datos.horario?.horarios ?? [], ahora), [datos.horario, ahora])
  const diaSinClases = proximoDiaSinClases(datos.diasSinClases ?? [], ahora)
  const avisosRecientes = (datos.avisos ?? [])
    .filter((aviso) => ahora - new Date(aviso.createdAt) <= DIAS_AVISO_NUEVO * 86400000)
    .sort((a, b) => Number(Boolean(b.alumnoId)) - Number(Boolean(a.alumnoId)) || new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, AVISOS_VISIBLES)

  const urgentes = tareas.filter((t) => t.motivo !== 'pendiente').length
  const resumen = tareas.length
    ? `${plural(tareas.length, 'tarea por hacer', 'tareas por hacer')}${urgentes ? `, ${urgentes} ${urgentes === 1 ? 'urge' : 'urgen'}` : ''}`
    : 'Sin tareas pendientes'

  return (
    <div className="alumno-inicio mx-auto max-w-[1440px]">
      <header className="mb-6 sm:mb-7">
        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.02em] text-foreground">{fechaLarga(ahora)}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Hola, {user?.nombre?.split(' ')[0] ?? 'alumno'}.{cargando ? ' Cargando…' : datos.tareas && ` ${resumen}.`}
        </p>
      </header>

      <div className="mb-5 space-y-3 empty:hidden">
        {porEvaluar > 0 && (
          <Link to="/alumno/evaluacion-docente" className="flex min-h-11 items-center justify-between gap-3 rounded-[var(--radius-card)] border border-primary/40 bg-primary/10 px-4 py-3 text-sm font-medium text-foreground hover:bg-primary/15">
            Evaluación docente: {plural(porEvaluar, 'materia por evaluar', 'materias por evaluar')}. Es anónima.
            <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        )}
        <RegistrarAsistenciaCodigo sesiones={conPase} onDescartar={() => setRecienRegistrada(null)}
          onRegistrada={(marca) => { setRecienRegistrada(marca.sesionId); cargarClasesActivas() }} />
        {/* La clase con pase abierto (o recién registrada) ya se ve arriba: no se repite. */}
        {clasesActivas.filter((sesion) => !conPase.includes(sesion) && sesion.id !== recienRegistrada)
          .map((sesion) => <ClaseEnCursoAviso key={sesion.id} sesion={sesion} enlace />)}
      </div>

      <div className="alumno-inicio__cuadricula">
        <Bloque
          titulo="Clases de hoy"
          className="alumno-inicio__agenda"
          accion={
            <Link to="/alumno/horario" className={cn(enlace, 'gap-2 text-xs')}>
              Ver la semana <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          }
        >
          {errores.horario ? <ErrorSeccion>No se pudo cargar tu horario.</ErrorSeccion>
            : cargando ? <Vacio>Cargando…</Vacio> : <ClasesHoy clases={clasesHoy} />}
          {!cargando && <DiaSinClases dia={diaSinClases} />}
          {!avisosRecientes.length && <ActivarAvisos className="mt-3" />}
        </Bloque>
        {errores.asistencias
          ? <ErrorSeccion className="alumno-inicio__alertas rounded-[var(--radius-card)] border border-border bg-card p-5">No se pudo revisar tu asistencia.</ErrorSeccion>
          : !cargando && <Alertas materias={datos.asistencias ?? []} />}
        <Bloque
          titulo="Por hacer"
          className="alumno-inicio__tareas"
          accion={<Link to="/tareas" className={enlace}>{tareas.length > TAREAS_VISIBLES ? `Ver todas (${tareas.length})` : 'Mis tareas'}</Link>}
        >
          {errores.tareas ? <ErrorSeccion>No se pudieron cargar tus tareas.</ErrorSeccion>
            : cargando ? <Vacio>Cargando…</Vacio> : <TareasPendientes tareas={tareas} />}
        </Bloque>
        {avisosRecientes.length > 0 && <AvisosRecientes avisos={avisosRecientes} />}
      </div>
      <Recorrido rol="ALUMNO" open={bienvenida} onClose={cerrarBienvenida} />
    </div>
  )
}
