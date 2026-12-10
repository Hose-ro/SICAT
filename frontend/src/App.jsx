import { lazy, useEffect } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";
const BaseLayout = lazy(() => import("@/components/layout/BaseLayout").then((module) => ({ default: module.BaseLayout })));
import RouteBoundary, { RouteLoading } from "@/components/RouteBoundary";
import { useAuthStore } from "./store/authStore";
import { clearLegacyAuthStorage } from "./lib/auth";
import api from "./api/axios";
const Login = lazy(() => import("./pages/Login"));
const Registro = lazy(() => import("./pages/Registro"));
const ActivarCuenta = lazy(() => import("./pages/ActivarCuenta"));
const AvisoPrivacidad = lazy(() => import("./pages/AvisoPrivacidad"));
import AvisoPrivacidadPendiente from "@/components/auth/AvisoPrivacidadPendiente";
import useAvisoPrivacidadPendiente from "@/hooks/useAvisoPrivacidadPendiente";
const VerificarCorreo = lazy(() => import("./pages/VerificarCorreo"));
const ReenviarVerificacion = lazy(() => import("./pages/ReenviarVerificacion"));
const RecuperarPassword = lazy(() => import("./pages/RecuperarPassword"));
const RestablecerPassword = lazy(() => import("./pages/RestablecerPassword"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Materias = lazy(() => import("./pages/Materias"));
const MateriaDetalle = lazy(() => import("./pages/MateriaDetalle"));
const Asistencias = lazy(() => import("./pages/Asistencias"));
const Tareas = lazy(() => import("./pages/Tareas"));
const Calificaciones = lazy(() => import("./pages/Calificaciones"));
const NotificacionesHistorial = lazy(() => import("./pages/NotificacionesHistorial"));
const Usuarios = lazy(() => import("./pages/Usuarios"));
const Carreras = lazy(() => import("./pages/Carreras"));
const HorariosPage = lazy(() => import("./pages/admin/horarios/HorariosPage"));
const AcademiasPage = lazy(() => import("./pages/admin/academias/AcademiasPage"));
const AcademiaDetalle = lazy(() => import("./pages/admin/academias/AcademiaDetalle"));
const GruposPage = lazy(() => import("./pages/admin/grupos/GruposPage"));
const AulasPage = lazy(() => import("./pages/admin/aulas/AulasPage"));
const GrupoDetalle = lazy(() => import("./pages/admin/grupos/GrupoDetalle"));
const MateriaDetalleAlumno = lazy(() => import("./pages/alumno/MateriaDetalleAlumno"));
const TareaDetalleAlumno = lazy(() => import("./pages/alumno/TareaDetalleAlumno"));
const MiHorarioAlumno = lazy(() => import("./pages/alumno/MiHorarioAlumno"));
const PasarLista = lazy(() => import("./pages/docente/PasarLista"));
const IrAPasarLista = lazy(() => import("./pages/docente/IrAPasarLista"));
const MiPerfil = lazy(() => import("./pages/MiPerfil"));
const ReporteParcialSemestre = lazy(() => import("./pages/ReporteParcialSemestre"));
const CierreCurso = lazy(() => import("./pages/docente/CierreCurso"));
const TareaForm = lazy(() => import("./pages/docente/TareaForm"));
const TareaDetalle = lazy(() => import("./pages/docente/TareaDetalle"));
const MiHorario = lazy(() => import("./pages/docente/MiHorario"));
const CalendarioEscolar = lazy(() => import("./pages/admin/CalendarioEscolar"));
const CierrePeriodo = lazy(() => import("./pages/admin/CierrePeriodo"));
const PeriodosAnteriores = lazy(() => import("./pages/PeriodosAnteriores"));
const MisGrupos = lazy(() => import("./pages/docente/MisGrupos"));
const AlumnosRiesgo = lazy(() => import("./pages/docente/AlumnosRiesgo"));
const Justificantes = lazy(() => import("./pages/docente/Justificantes"));
const DashboardDocente = lazy(() => import("./pages/docente/DashboardDocente"));
const DashboardAlumno = lazy(() => import("./pages/alumno/DashboardAlumno"));
const JefeInicio = lazy(() => import("./pages/jefe-carrera/JefeInicio"));
const JefeGrupos = lazy(() => import("./pages/jefe-carrera/JefeGrupos"));
const JefeGrupoDetalle = lazy(() => import("./pages/jefe-carrera/JefeGrupoDetalle"));
const JefeDocentes = lazy(() => import("./pages/jefe-carrera/JefeDocentes"));
const JefeDocenteDetalle = lazy(() => import("./pages/jefe-carrera/JefeDocenteDetalle"));
const JefeMaterias = lazy(() => import("./pages/jefe-carrera/JefeMaterias"));
const JefeMateriaDetalle = lazy(() => import("./pages/jefe-carrera/JefeMateriaDetalle"));
const JefeHorarios = lazy(() => import("./pages/jefe-carrera/JefeHorarios"));
const JefeSeguimientos = lazy(() => import("./pages/jefe-carrera/JefeSeguimientos"));
const JefeReportes = lazy(() => import("./pages/jefe-carrera/JefeReportes"));
const JefeReuniones = lazy(() => import("./pages/jefe-carrera/JefeReuniones"));
const MisReuniones = lazy(() => import("./pages/docente/MisReuniones"));
const Tutoriales = lazy(() => import("./pages/docente/Tutoriales"));
const Tutoria = lazy(() => import("./pages/docente/Tutoria"));
const EvaluacionDocente = lazy(() => import("./pages/alumno/EvaluacionDocente"));
import PwaInstallPrompt from "@/components/PwaInstallPrompt";
import { EMAIL_AUTH_ENABLED, REGISTRO_PUBLICO_ENABLED } from "./lib/authFeatures";

function LayoutWrapper() {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const [avisoPendiente, marcarAvisoAceptado] = useAvisoPrivacidadPendiente(user);

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  // El alumno que no ha aceptado la versión vigente del aviso lo acepta antes
  // de seguir (una sola vez).
  if (avisoPendiente) {
    return <AvisoPrivacidadPendiente onAceptado={marcarAvisoAceptado} />;
  }

  return (
    <BaseLayout>
      <RouteBoundary><Outlet /></RouteBoundary>
    </BaseLayout>
  );
}

function SessionBootstrap({ children }) {
  const initialized = useAuthStore((state) => state.initialized);
  const setInitialized = useAuthStore((state) => state.setInitialized);
  const setUser = useAuthStore((state) => state.setUser);
  const logout = useAuthStore((state) => state.logout);

  useEffect(() => {
    clearLegacyAuthStorage();
    api
      .get("/auth/me")
      .then((response) => setUser(response.data))
      .catch(() => logout())
      .finally(() => setInitialized(true));
  }, [logout, setInitialized, setUser]);

  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <RouteLoading />
      </div>
    );
  }

  return children;
}

function RoleGate({ allowedRoles }) {
  const user = useAuthStore((state) => state.user);

  if (!allowedRoles.includes(user?.rol)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

function DashboardRoute() {
  const user = useAuthStore((state) => state.user);
  if (user?.rol === "JEFE_CARRERA") return <JefeInicio />;
  if (user?.rol === "DOCENTE") return <DashboardDocente />;
  if (user?.rol === "ADMIN") return <Dashboard />;
  if (user?.rol === "ALUMNO") return <DashboardAlumno />;
  return <Navigate to="/materias" replace />;
}

function App() {
  return (
    <BrowserRouter>
      <SessionBootstrap>
      <RouteBoundary>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" />} />

          {/* Rutas publicas (sin Sidebar) */}
          <Route path="/login" element={<Login />} />
          <Route
            path="/registro"
            element={
              REGISTRO_PUBLICO_ENABLED ? <Registro /> : <Navigate to="/activar" replace />
            }
          />
          <Route path="/activar" element={<ActivarCuenta />} />
          <Route path="/aviso-privacidad" element={<AvisoPrivacidad />} />
          <Route
            path="/verificar-correo"
            element={
              EMAIL_AUTH_ENABLED ? (
                <VerificarCorreo />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/reenviar-verificacion"
            element={
              EMAIL_AUTH_ENABLED ? (
                <ReenviarVerificacion />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/recuperar-password"
            element={
              EMAIL_AUTH_ENABLED ? (
                <RecuperarPassword />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/restablecer-password"
            element={
              EMAIL_AUTH_ENABLED ? (
                <RestablecerPassword />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />

          {/* Rutas privadas (con Sidebar y Layout) */}
          <Route element={<LayoutWrapper />}>
            <Route path="/dashboard" element={<DashboardRoute />} />
            <Route
              path="/notificaciones"
              element={<NotificacionesHistorial />}
            />
            <Route path="/perfil" element={<MiPerfil />} />
            <Route path="/periodos-anteriores" element={<PeriodosAnteriores />} />
            <Route element={<RoleGate allowedRoles={["ADMIN", "DOCENTE", "ALUMNO"]} />}>
              <Route path="/materias" element={<Materias />} />
            </Route>
            <Route element={<RoleGate allowedRoles={["DOCENTE", "JEFE_CARRERA"]} />}>
              <Route path="/reportes/parcial-semestre" element={<ReporteParcialSemestre />} />
            </Route>

            <Route
              element={
                <RoleGate allowedRoles={["DOCENTE", "ALUMNO"]} />
              }
            >
              <Route path="/asistencias" element={<Asistencias />} />
              <Route path="/tareas" element={<Tareas />} />
              <Route path="/calificaciones" element={<Calificaciones />} />
            </Route>

            <Route element={<RoleGate allowedRoles={["DOCENTE", "ADMIN"]} />}>
              <Route path="/materias/:id" element={<MateriaDetalle />} />
            </Route>

            <Route element={<RoleGate allowedRoles={["DOCENTE"]} />}>
              <Route path="/docente/tareas/crear" element={<TareaForm />} />
              <Route path="/docente/tareas/:id" element={<TareaDetalle />} />
              <Route path="/calificaciones/cierre" element={<CierreCurso />} />
              <Route path="/docente/pasar-lista" element={<IrAPasarLista />} />
              <Route
                path="/docente/pasar-lista/:sesionId"
                element={<PasarLista />}
              />
              <Route path="/docente/horario" element={<MiHorario />} />
              <Route path="/docente/grupos" element={<MisGrupos />} />
              <Route path="/docente/riesgo" element={<AlumnosRiesgo />} />
              <Route path="/docente/justificantes" element={<Justificantes />} />
              <Route path="/docente/reuniones" element={<MisReuniones />} />
              <Route path="/docente/tutoriales" element={<Tutoriales />} />
              <Route path="/docente/tutoria/:grupoId" element={<Tutoria />} />
              <Route
                path="/docente/horario/editar"
                element={<HorariosPage soloPropias />}
              />
            </Route>

            <Route element={<RoleGate allowedRoles={["ALUMNO"]} />}>
              <Route
                path="/alumno/materias/:id"
                element={<MateriaDetalleAlumno />}
              />
              <Route
                path="/alumno/tareas/:id"
                element={<TareaDetalleAlumno />}
              />
              <Route path="/alumno/horario" element={<MiHorarioAlumno />} />
              <Route path="/alumno/tutoriales" element={<Tutoriales />} />
              <Route path="/alumno/evaluacion-docente" element={<EvaluacionDocente />} />
            </Route>

            <Route element={<RoleGate allowedRoles={["JEFE_CARRERA"]} />}>
              <Route path="/jefe-carrera/grupos" element={<JefeGrupos />} />
              <Route
                path="/jefe-carrera/grupos/:id"
                element={<JefeGrupoDetalle />}
              />
              <Route path="/jefe-carrera/docentes" element={<JefeDocentes />} />
              <Route
                path="/jefe-carrera/docentes/:id"
                element={<JefeDocenteDetalle />}
              />
              <Route path="/jefe-carrera/materias" element={<JefeMaterias />} />
              <Route
                path="/jefe-carrera/materias/:id"
                element={<JefeMateriaDetalle />}
              />
              <Route path="/jefe-carrera/horarios" element={<JefeHorarios />} />
              <Route
                path="/jefe-carrera/clases"
                element={<Navigate to="/jefe-carrera/horarios" replace />}
              />
              <Route
                path="/jefe-carrera/seguimientos"
                element={<JefeSeguimientos />}
              />
              <Route
                path="/jefe-carrera/seguimiento"
                element={<Navigate to="/jefe-carrera/seguimientos" replace />}
              />
              <Route
                path="/jefe-carrera/alertas"
                element={<Navigate to="/jefe-carrera/seguimientos" replace />}
              />
              <Route path="/jefe-carrera/reportes" element={<JefeReportes />} />
              <Route path="/jefe-carrera/tutoriales" element={<Tutoriales />} />
              <Route path="/jefe-carrera/reuniones" element={<JefeReuniones />} />
            </Route>

            <Route element={<RoleGate allowedRoles={["ADMIN"]} />}>
              <Route path="/usuarios" element={<Usuarios />} />
              <Route path="/carreras" element={<Carreras />} />
              <Route path="/admin/horarios" element={<HorariosPage />} />
              <Route path="/admin/horarios-importados" element={<Navigate to="/admin/horarios" replace />} />
              <Route path="/admin/calendario" element={<CalendarioEscolar />} />
              <Route path="/admin/periodo" element={<CierrePeriodo />} />
              <Route path="/admin/academias" element={<AcademiasPage />} />
              <Route
                path="/admin/academias/:id"
                element={<AcademiaDetalle />}
              />
              <Route path="/admin/aulas" element={<AulasPage />} />
              <Route path="/admin/grupos" element={<GruposPage />} />
              <Route path="/admin/grupos/:id" element={<GrupoDetalle />} />
              <Route path="/admin/tutoriales" element={<Tutoriales />} />
            </Route>
          </Route>
        </Routes>
      </RouteBoundary>
      </SessionBootstrap>
      <PwaInstallPrompt />
    </BrowserRouter>
  );
}

export default App;
