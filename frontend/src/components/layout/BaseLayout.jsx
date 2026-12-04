import useDesktop from '@/hooks/useDesktop'
import { LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import FeedbackDialogs from '@/components/FeedbackDialogs'
import CompartirWhatsapp from '@/components/whatsapp/CompartirWhatsapp'
import { createElement, useEffect, useState, useRef } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Boxes as CiBoxes, Calendar as CiCalendar, CalendarDays as CiCalendarDate, Moon as CiDark, House as CiHome, LockKeyhole as CiLock, LogOut as CiLogout, Menu as CiMenuBurger, BookOpen as CiRead, Search as CiSearch, School as CiShop, Sun as CiSun, UserRound as CiUser, List as CiViewList } from 'lucide-react'
import {
  AlertTriangle,
  Archive,
  History,
  FileCheck,
  BarChart3,
  NotebookPen,
  ClipboardCheck,
  MoreHorizontal,
  CalendarClock,
  CircleHelp,
  PlayCircle,
  DoorOpen,
  Handshake,
  GraduationCap,
  UsersRound,
  UserPlus,
  X,
} from 'lucide-react'
import { Dialog } from '@base-ui/react/dialog'
import { useAuthStore } from '@/store/authStore'
import { useThemeStore } from '@/store/useThemeStore'
import api from '@/api/axios'
import NotificacionesBell from '@/components/shared/NotificacionesBell'
import { useNotificacionesPolling } from '@/store/notificacionStore'
import BrandMark from '@/components/branding/BrandMark'
import UserAvatar from '@/components/shared/UserAvatar'
import CambiarPasswordForm from '@/components/CambiarPasswordForm'
import { vigilarCola } from '@/lib/colaAsistencia'
import { desactivarPush, sincronizarPush } from '@/lib/push'
import Recorrido from '@/components/onboarding/Recorrido'

const ADMIN_SECCIONES = [
  {
    titulo: 'Administración',
    enlaces: [
      ['/usuarios', 'Usuarios y accesos', CiUser],
      ['/admin/grupos', 'Grupos y alumnos', CiBoxes],
      ['/admin/horarios', 'Horarios', CiCalendarDate],
      ['/admin/calendario', 'Calendario escolar', CiCalendar],
      ['/admin/periodo', 'Cierre de periodo', Archive],
      ['/periodos-anteriores', 'Periodos anteriores', History],
    ],
  },
  {
    titulo: 'Catálogos',
    enlaces: [
      ['/carreras', 'Carreras', GraduationCap],
      ['/materias', 'Materias', CiRead],
      ['/admin/academias', 'Academias', CiShop],
      ['/admin/aulas', 'Aulas', DoorOpen],
    ],
  },
]

const BARRA_INFERIOR = {
  DOCENTE: {
    etiqueta: 'Accesos del docente',
    items: [
      { to: '/dashboard', icono: <CiHome aria-hidden="true" />, label: 'Inicio' },
      { to: '/docente/pasar-lista', icono: <ClipboardCheck aria-hidden="true" />, label: 'Pasar lista' },
      { to: '/tareas', icono: <CiViewList aria-hidden="true" />, label: 'Tareas' },
    ],
  },
  ALUMNO: {
    etiqueta: 'Accesos del alumno',
    items: [
      { to: '/dashboard', icono: <CiHome aria-hidden="true" />, label: 'Inicio' },
      { to: '/materias', icono: <CiRead aria-hidden="true" />, label: 'Materias', tambien: '/alumno/materias/' },
      { to: '/tareas', icono: <CiViewList aria-hidden="true" />, label: 'Tareas', tambien: '/alumno/tareas/' },
      { to: '/alumno/horario', icono: <CalendarClock aria-hidden="true" />, label: 'Horario' },
    ],
  },
}

export function BaseLayout({ children }) {
  const desktop = useDesktop()
  useNotificacionesPolling()
  const passwordRef = useRef(null)
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()
  const role = user?.rol
  const displayName = user?.nombre || user?.username || user?.email || 'Usuario'
  const displayRole = { ADMIN: 'Administración', JEFE_CARRERA: 'Jefe de carrera', DOCENTE: 'Docente', ALUMNO: 'Alumno' }[role] ?? 'Miembro'
  const esDocente = role === 'DOCENTE'
  // El alumno tiene seis opciones: buscar en el menú estorba, y su contraseña ya está en Mi perfil.
  const menuCorto = role === 'ALUMNO'

  useEffect(() => (esDocente ? vigilarCola() : undefined), [esDocente])
  useEffect(() => { sincronizarPush() }, [])
  // En el teléfono, lo de todos los días queda abajo; el resto, en «Más».
  const accesos = BARRA_INFERIOR[role]
  const { pathname } = useLocation()

  const [menuQuery, setMenuQuery] = useState('')
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const dark = useThemeStore((s) => s.isDark)
  const toggleDark = useThemeStore((s) => s.toggle)
  const [pwModal, setPwModal] = useState(false)
  const [recorrido, setRecorrido] = useState(false)


  const handleLogout = async () => {
    try {
      await desactivarPush()
      await api.post('/auth/logout')
    } finally {
      logout()
      navigate('/login')
    }
  }

  const navClass = ({ isActive }) =>
    `nav__item${isActive ? ' active' : ''}`
  const ThemeIcon = dark ? CiSun : CiDark

  const sidebarContent = <>

        {/* Header: logo + toggle */}
        <div className="sidebar__header">
          <div className="sidebar__logo">
            <div className="logo__icon">
              <BrandMark className="logo__icon-image" decorative />
            </div>
            <span className="logo__text">SICAT</span>
          </div>
          <Button variant="ghost" aria-label={!desktop ? 'Cerrar menú' : collapsed ? 'Expandir menú' : 'Colapsar menú'}
            className="sidebar__toggle"
            onClick={() => desktop ? setCollapsed(c => !c) : setMobileOpen(false)}
            title={collapsed ? 'Expandir' : 'Colapsar'}
          >
            <div className="sidebar-bar" />
            <div className="sidebar-bar" />
            <div className="sidebar-bar" />
          </Button>
        </div>

        {/* Search */}
        {!menuCorto && (
          <div className="sidebar__search">
            <CiSearch className="sidebar__search-icon" />
            <input aria-label="Buscar en el menú" type="search" placeholder="Buscar..." value={menuQuery} onChange={(event) => setMenuQuery(event.target.value)} />
          </div>
        )}

        {/* Nav */}
        <nav className="sidebar__nav">
          <span className="nav__section">{role === 'JEFE_CARRERA' ? 'Operación' : 'Principal'}</span>

          <NavLink to="/dashboard" className={navClass} data-tip="Inicio" hidden={!'Inicio'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
            <CiHome className="nav__icon" />
            <span className="nav__label">Inicio</span>
          </NavLink>

          {(role === 'DOCENTE' || role === 'ALUMNO') && (
            <>
              <NavLink to="/materias" className={navClass} data-tip={role === 'ALUMNO' ? 'Mis materias' : 'Materias'} hidden={!'Materias'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                <CiRead className="nav__icon" />
                <span className="nav__label">{role === 'ALUMNO' ? 'Mis materias' : 'Materias'}</span>
              </NavLink>

              {/* Para el alumno, la asistencia vive en Mis materias. */}
              {role !== 'ALUMNO' && (
                <NavLink to="/asistencias" className={navClass} data-tip="Asistencias" hidden={!'Asistencias'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                  <CiCalendar className="nav__icon" />
                  <span className="nav__label">Asistencias</span>
                </NavLink>
              )}

              <NavLink to="/tareas" className={navClass} data-tip="Tareas" hidden={!'Tareas'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                <CiViewList className="nav__icon" />
                <span className="nav__label">Tareas</span>
              </NavLink>

              <NavLink to="/calificaciones" className={navClass} data-tip="Calificaciones" hidden={!'Calificaciones'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                <GraduationCap className="nav__icon" />
                <span className="nav__label">Calificaciones</span>
              </NavLink>

              {role === 'DOCENTE' && (
                <>
                  <NavLink to="/docente/grupos" className={navClass} data-tip="Mis grupos" hidden={!'Mis grupos'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                    <UsersRound className="nav__icon" />
                    <span className="nav__label">Mis grupos</span>
                  </NavLink>

                  <NavLink to="/docente/horario" className={navClass} data-tip="Horario" hidden={!'Horario'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                    <CalendarClock className="nav__icon" />
                    <span className="nav__label">Horario</span>
                  </NavLink>

                  <NavLink to="/periodos-anteriores" className={navClass} data-tip="Periodos anteriores" hidden={!'Periodos anteriores historial'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                    <History className="nav__icon" />
                    <span className="nav__label">Periodos anteriores</span>
                  </NavLink>

                  {/* Antes sólo se llegaba desde Inicio, y sólo cuando había pendientes. */}
                  <span className="nav__section">Atención</span>
                  <NavLink to="/docente/riesgo" className={navClass} data-tip="Alumnos en riesgo" hidden={!'Alumnos en riesgo'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                    <AlertTriangle className="nav__icon" />
                    <span className="nav__label">Alumnos en riesgo</span>
                  </NavLink>
                  <NavLink to="/docente/justificantes" className={navClass} data-tip="Justificantes" hidden={!'Justificantes de faltas'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                    <FileCheck className="nav__icon" />
                    <span className="nav__label">Justificantes</span>
                  </NavLink>
                  <NavLink to="/docente/reuniones" className={navClass} data-tip="Reuniones de academia" hidden={!'Reuniones de academia'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                    <Handshake className="nav__icon" />
                    <span className="nav__label">Reuniones</span>
                  </NavLink>
                </>
              )}

              {role === 'ALUMNO' && (
                <>
                  <NavLink to="/alumno/horario" className={navClass} data-tip="Horario" hidden={!'Horario'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                    <CalendarClock className="nav__icon" />
                    <span className="nav__label">Horario</span>
                  </NavLink>
                  <NavLink to="/periodos-anteriores" className={navClass} data-tip="Historial académico" hidden={!'Historial académico academico kárdex kardex periodos anteriores calificaciones'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                    <History className="nav__icon" />
                    <span className="nav__label">Historial académico</span>
                  </NavLink>
                </>
              )}
            </>
          )}

          {role === 'JEFE_CARRERA' && (
            <>
              {/* Operación: lo que se atiende cada día. El orden sigue el recorrido de trabajo. */}
              <NavLink to="/jefe-carrera/seguimientos" className={navClass} data-tip="Pendientes y seguimiento" hidden={!'Pendientes y seguimiento observaciones'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                <NotebookPen className="nav__icon" />
                <span className="nav__label">Pendientes y seguimiento</span>
              </NavLink>
              <NavLink to="/jefe-carrera/horarios" className={navClass} data-tip="Horarios" hidden={!'Horarios'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                <CalendarClock className="nav__icon" />
                <span className="nav__label">Horarios</span>
              </NavLink>
              <span className="nav__section">Consulta académica</span>
              <NavLink to="/jefe-carrera/grupos" className={navClass} data-tip="Grupos y alumnos" hidden={!'Grupos y alumnos'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                <UsersRound className="nav__icon" />
                <span className="nav__label">Grupos y alumnos</span>
              </NavLink>
              <NavLink to="/jefe-carrera/docentes" className={navClass} data-tip="Docentes" hidden={!'Docentes'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                <CiUser className="nav__icon" />
                <span className="nav__label">Docentes</span>
              </NavLink>
              <NavLink to="/jefe-carrera/materias" className={navClass} data-tip="Materias" hidden={!'Materias oferta retícula'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                <CiRead className="nav__icon" />
                <span className="nav__label">Materias</span>
              </NavLink>
              <NavLink to="/periodos-anteriores" className={navClass} data-tip="Periodos anteriores" hidden={!'Periodos anteriores historial'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                <History className="nav__icon" />
                <span className="nav__label">Periodos anteriores</span>
              </NavLink>
              <span className="nav__section">Coordinación</span>
              <NavLink to="/jefe-carrera/reuniones" className={navClass} data-tip="Reuniones de academia" hidden={!'Reuniones de academia'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                <Handshake className="nav__icon" />
                <span className="nav__label">Reuniones</span>
              </NavLink>
              <NavLink to="/jefe-carrera/reportes" className={navClass} data-tip="Informes" hidden={!'Informes informe del periodo'.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase())} onClick={() => setMobileOpen(false)}>
                <BarChart3 className="nav__icon" />
                <span className="nav__label">Informes</span>
              </NavLink>
            </>
          )}

          {role === 'ADMIN' && ADMIN_SECCIONES.map(({ titulo, enlaces }) => {
            const visibles = enlaces.filter(([, etiqueta]) => etiqueta.toLocaleLowerCase().includes(menuQuery.toLocaleLowerCase()))
            if (!visibles.length) return null

            return (
              <div key={titulo} className="contents">
                <span className="nav__section">{titulo}</span>
                {visibles.map(([to, etiqueta, Icono]) => (
                  <NavLink key={to} to={to} className={navClass} data-tip={etiqueta} onClick={() => setMobileOpen(false)}>
                    {createElement(Icono, { className: 'nav__icon', 'aria-hidden': true })}
                    <span className="nav__label">{etiqueta}</span>
                  </NavLink>
                ))}
              </div>
            )
          })}
        </nav>

        <div className="sidebar__divider" />

        {/* Footer */}
        <div className="sidebar__footer">

          {/* Dark mode toggle */}
          <div className="dark-toggle">
            <ThemeIcon className="dark-toggle__icon" aria-hidden="true" />
            <span className="dark-toggle__label">{dark ? 'Modo claro' : 'Modo oscuro'}</span>
            <input
              id="dark-check"
              type="checkbox"
              className="mode-switch-input"
              checked={dark}
              onChange={toggleDark}
              aria-label={dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            />
            <label className="mode-switch" htmlFor="dark-check">
              <span className="sr-only">{dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}</span>
              <svg viewBox="0 0 212.4992 84.4688" overflow="visible" aria-hidden="true">
                <path pathLength={360} fill="none" stroke="currentColor" d="M 42.2496,84.4688 C 18.913594,84.474104 -0.00530424,65.555206 0,42.2192 0.01148477,18.895066 18.925464,-0.00530377 42.2496,0 65.573736,-0.00530377 84.487715,18.895066 84.4992,42.2192 84.504504,65.555206 65.585606,84.474104 42.2496,84.4688 18.913594,84.474104 -0.00530424,65.555206 0,42.2192 0.01148477,18.895066 18.925463,-0.00188652 42.2496,0 c 64,0 64,84.4688 128,84.4688 23.32414,0.0019 42.23812,-18.895066 42.2496,-42.2192 C 212.5042,18.913594 193.58561,-0.005304 170.2496,0 146.91359,-0.005304 127.9947,18.913594 128,42.2496 c 0.0115,23.324134 18.92546,42.224504 42.2496,42.2192 23.32414,0.0053 42.23812,-18.895066 42.2496,-42.2192 C 212.5042,18.913594 193.58561,-0.005304 170.2496,0 c -64,0 -64,84.4688 -128,84.4688 z" />
              </svg>
            </label>
          </div>

          {/* User */}
          <div className="sidebar__user">
            <UserAvatar usuario={user} className="user__avatar" />
            <NavLink to="/perfil" className="user__info user__link" onClick={() => setMobileOpen(false)}
              aria-label={`Mi perfil: ${displayName}, ${displayRole}`}>
              <div className="user__name">{displayName}</div>
              <div className="user__role">{displayRole}</div>
            </NavLink>
            <Button variant="ghost" size="icon" aria-label="Cerrar sesión" className="sidebar-logout" onClick={handleLogout} title="Cerrar sesión"><LogOut aria-hidden="true" /></Button>
          </div>

          {/* Las diapositivas de bienvenida, siempre a la mano. */}
          <Button variant="ghost"
            type="button"
            className="sidebar__pw-btn" aria-label="Cómo funciona SICAT" title="Cómo funciona SICAT"
            onClick={() => { setMobileOpen(false); setRecorrido(true) }}
          >
            <CircleHelp className="sidebar__pw-icon" aria-hidden="true" />
            <span className="sidebar__pw-label">Cómo funciona SICAT</span>
          </Button>

          {(esDocente || role === 'ALUMNO' || role === 'JEFE_CARRERA') && (
            <Button variant="ghost"
              type="button"
              className="sidebar__pw-btn" aria-label="Video tutoriales" title="Video tutoriales"
              onClick={() => { setMobileOpen(false); navigate(esDocente ? '/docente/tutoriales' : role === 'ALUMNO' ? '/alumno/tutoriales' : '/jefe-carrera/tutoriales') }}
            >
              <PlayCircle className="sidebar__pw-icon" aria-hidden="true" />
              <span className="sidebar__pw-label">Video tutoriales</span>
            </Button>
          )}

          {/* Change password button */}
          {!menuCorto && (
            <Button variant="ghost"
              type="button"
              className="sidebar__pw-btn" aria-label="Cambiar contraseña"
              onClick={() => setPwModal(true)}
            >
              <CiLock className="sidebar__pw-icon" />
              <span className="sidebar__pw-label">Cambiar contraseña</span>
            </Button>
          )}

        </div>
      </>

  return (
    <div>
      <a className="skip-link" href="#contenido-principal" onClick={() => document.getElementById('contenido-principal')?.focus()}>Saltar al contenido</a>
      {desktop ? (
        <aside aria-label="Menú principal" className={`sidebar${collapsed ? ' collapsed' : ''}`}>{sidebarContent}</aside>
      ) : (
        <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
          <Dialog.Portal>
            <Dialog.Backdrop className="sidebar-overlay" />
            <Dialog.Popup aria-modal="true" className="sidebar" aria-label="Menú principal">{sidebarContent}</Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      )}

      {/* ── Mobile top bar ── */}
      <div className="mobile-topbar">
        <Button variant="outline"
          onClick={() => setMobileOpen(true)}
          type="button"
          aria-label="Abrir menú"
          className="border border-transparent p-2 text-[20px]"
        >
          <CiMenuBurger />
        </Button>
        <div className="mobile-topbar__brand">
          <BrandMark className="mobile-topbar__brand-icon" decorative />
          <span className="mobile-topbar__brand-text">SICAT</span>
        </div>
        <NotificacionesBell />
      </div>

      {accesos && (
        <nav aria-label={accesos.etiqueta} className="barra-inferior print-hidden">
          {accesos.items.map(({ to, icono, label, tambien }) => (
            // El detalle de una materia o tarea sigue marcando su sección.
            <NavLink key={to} to={to} className={({ isActive }) => `barra-inferior__item${isActive || (tambien && pathname.startsWith(tambien)) ? ' active' : ''}`}>
              {icono}<span>{label}</span>
            </NavLink>
          ))}
          <button type="button" className="barra-inferior__item" aria-haspopup="dialog" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}>
            <MoreHorizontal aria-hidden="true" /><span>Más</span>
          </button>
        </nav>
      )}

      <FeedbackDialogs />
      <CompartirWhatsapp />
      {/* ── Main content ── */}
      <div className={`layout-main${collapsed ? ' collapsed' : ''}`}>
        <div className="print-hidden hidden items-center justify-end px-4 pt-4 sm:px-6 lg:flex lg:px-7">
          <NotificacionesBell />
        </div>
        <main id="contenido-principal" tabIndex={-1} className="min-h-screen px-4 py-4 sm:px-6 sm:py-6 lg:px-7">
          {children}
        </main>
      </div>

      {/* ── Change password modal ── */}
      <Dialog.Root
        open={pwModal}
        onOpenChange={setPwModal}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-[199] bg-overlay/40 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
          <Dialog.Popup aria-modal="true"
            initialFocus={passwordRef}
            className="pw-modal fixed left-1/2 top-1/2 z-[200] w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl bg-card shadow-xl transition-[color,background-color,border-color,opacity,transform] duration-200 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0"
          >
            <div className="flex items-center justify-between border-b border-border p-4 sm:p-5">
              <Dialog.Title className="text-lg font-semibold text-foreground">
                Cambiar contraseña
              </Dialog.Title>
              <Dialog.Close
                aria-label="Cerrar"
                className="-mr-1 rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </Dialog.Close>
            </div>
            <div className="max-h-[calc(100vh-9rem)] overflow-y-auto p-4 sm:p-5">
              <CambiarPasswordForm inputRef={passwordRef} onListo={() => setTimeout(() => setPwModal(false), 1500)} />
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      <Recorrido rol={role} open={recorrido} onClose={() => setRecorrido(false)} />
    </div>
  )
}
