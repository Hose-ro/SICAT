import { createElement, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarClock, CalendarDays, KeyRound, UserCheck, UsersRound } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import api from '../api/axios'
import { useAuthStore } from '@/store/authStore'
import Recorrido from '@/components/onboarding/Recorrido'
import { claveRecorrido } from '@/components/onboarding/recorridos'
import usePrimeraVez from '@/components/onboarding/usePrimeraVez'

const ACCESOS = [
  { to: '/usuarios', etiqueta: 'Usuarios y accesos', Icono: UserCheck },
  { to: '/admin/grupos', etiqueta: 'Grupos y alumnos', Icono: UsersRound },
  { to: '/admin/horarios', etiqueta: 'Horarios', Icono: CalendarClock },
]

const fila = 'flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-5'

function Pendiente({ to, titulo, detalle, Icono, valor }) {
  return (
    <li>
      <Link to={to} className={fila}>
        {createElement(Icono, { className: 'size-4 shrink-0 text-muted-foreground', 'aria-hidden': true })}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground">{titulo}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{detalle}</p>
        </div>
        {valor != null && <span className="rounded-full bg-warning/18 px-2.5 py-1 text-xs font-semibold tabular-nums text-warning-foreground">{valor}</span>}
        <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  )
}

export default function Dashboard() {
  const userId = useAuthStore((state) => state.user?.id)
  // La primera vez que entra, administración ve cómo funciona su panel.
  const [bienvenida, cerrarBienvenida] = usePrimeraVez(claveRecorrido('admin', userId))
  const [panel, setPanel] = useState(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let activo = true
    api.get('/dashboard/admin')
      .then(({ data }) => { if (activo) setPanel(data) })
      .catch(() => { if (activo) setError('No se pudieron cargar los pendientes.') })
    return () => { activo = false }
  }, [intento])

  const registros = panel?.registrosPorAprobar ?? 0
  const activaciones = panel?.cuentasPorActivar ?? 0
  const calendarios = panel?.calendariosPendientes ?? []
  const grupos = panel?.gruposPorConfigurar ?? []

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <PageHeader
        title="Administración escolar"
        subtitle={panel?.periodo ? `Periodo ${panel.periodo}` : 'Configuración y accesos del periodo escolar'}
      />

      <section aria-labelledby="admin-pendientes" className="space-y-3">
        <h2 id="admin-pendientes" className="text-lg font-semibold text-foreground">Pendientes del periodo</h2>
        {error ? (
          <div role="alert" className="rounded-xl border border-border bg-card p-4 text-sm">
            {error}{' '}
            <button type="button" className="min-h-11 font-medium text-primary-ink underline" onClick={() => { setError(''); setIntento((n) => n + 1) }}>
              Reintentar
            </button>
          </div>
        ) : !panel ? (
          <p role="status" className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">Cargando pendientes…</p>
        ) : registros || activaciones || calendarios.length || grupos.length ? (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {registros > 0 && <Pendiente to="/usuarios?pendiente=aprobacion" titulo="Registros por aprobar" detalle="Revisar el acceso de alumnos registrados." Icono={UserCheck} valor={registros} />}
            {activaciones > 0 && <Pendiente to="/usuarios?pendiente=activacion" titulo="Cuentas por activar" detalle="Localizar a los alumnos que aún no activaron su cuenta." Icono={KeyRound} valor={activaciones} />}
            {calendarios.length > 0 && (
              <Pendiente to="/admin/calendario" titulo="Configurar calendario escolar"
                detalle={calendarios.map((modalidad) => modalidad === 'MIXTO' ? 'Mixto' : 'Escolarizado').join(' · ')}
                Icono={CalendarDays} valor={calendarios.length} />
            )}
            {grupos.map((grupo) => (
              <Pendiente key={grupo.id} to={`/admin/horarios?grupo=${grupo.id}`}
                titulo={`${grupo.nombre} · ${grupo.carrera}`}
                detalle={[
                  grupo.sinHorario && 'Sin horario',
                  grupo.materiasSinDocente.length > 0 && `Sin docente asignado: ${grupo.materiasSinDocente.map((materia) => materia.nombre).join(', ')}`,
                ].filter(Boolean).join(' · ')}
                Icono={CalendarClock} valor={grupo.materiasSinDocente.length || undefined} />
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">No hay pendientes de acceso ni de configuración del periodo.</p>
        )}
      </section>

      <nav aria-labelledby="admin-accesos" className="space-y-3">
        <h2 id="admin-accesos" className="text-lg font-semibold text-foreground">Accesos frecuentes</h2>
        <ul className="grid gap-2 sm:grid-cols-3">
          {ACCESOS.map(({ to, etiqueta, Icono }) => (
            <li key={to}>
              <Link to={to} className={`${fila} rounded-xl border border-border bg-card text-sm font-medium text-foreground`}>
                {createElement(Icono, { className: 'size-4 shrink-0 text-muted-foreground', 'aria-hidden': true })}
                <span className="flex-1">{etiqueta}</span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Recorrido rol="ADMIN" open={bienvenida} onClose={cerrarBienvenida} />
    </div>
  )
}
