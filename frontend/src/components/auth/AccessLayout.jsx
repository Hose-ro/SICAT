import { ArrowLeft, CalendarDays, MoonStar, SunMedium } from "lucide-react";
import { Link } from "react-router-dom";
import { useThemeStore } from "../../store/useThemeStore";
import BrandMark from "../branding/BrandMark";
import "./access.css";

const days = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const hours = ["08:00", "09:00", "10:00", "11:00"];

function SchedulePanel() {
  return (
    <div className="access-panel">
      <p className="access-greeting">Hola de vuelta</p>
      <div className="access-schedule" aria-hidden="true">
        <div className="access-schedule-title"><CalendarDays size={18} /> Horario semanal</div>
        <div className="access-schedule-days">
          <span />
          {days.map((day) => <span key={day}>{day}</span>)}
        </div>
        <div className="access-schedule-body">
          <div className="access-schedule-hours">
            {hours.map((hour) => <span key={hour}>{hour}</span>)}
          </div>
          <div className="access-schedule-grid">
            <span className="access-schedule-block" /><span className="access-schedule-block" />
            <span className="access-schedule-block" /><span className="access-schedule-block" />
            <span className="access-schedule-block" /><span className="access-schedule-block" />
            <span className="access-schedule-block" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AccessLayout({ title, subtitle, variant = "form", children }) {
  const dark = useThemeStore((state) => state.isDark);
  const toggleDark = useThemeStore((state) => state.toggle);

  return (
    <div className="access-app">
      <header className="access-header">
        <Link to="/login" className="access-brand">
          <span className="access-brand-mark"><BrandMark decorative /></span>
          <span>
            <strong>SICAT</strong>
            <small>Sistema de Control de Asistencias y Tareas</small>
          </span>
        </Link>
        <button
          type="button"
          className="access-theme access-icon-button"
          onClick={toggleDark}
          aria-label={dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
        >
          {dark ? <SunMedium size={19} aria-hidden="true" /> : <MoonStar size={19} aria-hidden="true" />}
          <span>{dark ? "Modo claro" : "Modo oscuro"}</span>
        </button>
      </header>
      <main className="access-stage">
        <div className={`access-layout access-layout-${variant}`}>
          <SchedulePanel />
          <section className="access-body" aria-labelledby="access-title">
            <div className="access-content">
              {variant === "form" && (
                <Link to="/login" className="access-back">
                  <ArrowLeft size={16} aria-hidden="true" /> Volver a iniciar sesión
                </Link>
              )}
              <div className="access-intro">
                <h1 id="access-title">{title}</h1>
                {subtitle && <p>{subtitle}</p>}
              </div>
              {children}
            </div>
          </section>
        </div>
      </main>
      <footer className="access-footer">
        <Link to="/aviso-privacidad" className="access-privacy">Aviso de privacidad</Link>
      </footer>
    </div>
  );
}
