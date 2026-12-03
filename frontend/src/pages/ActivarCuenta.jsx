import { ArrowRight, Info, LoaderCircle } from "lucide-react";
import "./activar-cuenta.css";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api/axios";
import AccessField from "../components/auth/AccessField";
import AccessLayout from "../components/auth/AccessLayout";
import { AVISO_PRIVACIDAD } from "../lib/avisoPrivacidad";
import { useAuthStore } from "../store/authStore";

function mensajeError(error, fallback) {
  const message = error?.response?.data?.message;
  return Array.isArray(message) ? message.join(". ") : message || fallback;
}

/**
 * Primer acceso del alumno: la escuela ya creó su perfil y le dio un código.
 * Con su número de control y ese código elige su contraseña. También sirve
 * para recuperar la cuenta con un código nuevo.
 */
export default function ActivarCuenta() {
  const [form, setForm] = useState({
    numeroControl: "",
    codigo: "",
    password: "",
    confirmacion: "",
  });
  const [aceptaAviso, setAceptaAviso] = useState(false);
  const [error, setError] = useState("");
  const [activada, setActivada] = useState(false);
  const [loading, setLoading] = useState(false);
  const setUser = useAuthStore((state) => state.setUser);
  const navigate = useNavigate();

  const cambiar = (campo) => (event) =>
    setForm((actual) => ({ ...actual, [campo]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (form.password !== form.confirmacion) {
      setError("Las contraseñas no coinciden");
      return;
    }
    if (!aceptaAviso) {
      setError("Para activar tu cuenta acepta el aviso de privacidad");
      return;
    }
    setLoading(true);
    try {
      const numeroControl = form.numeroControl.trim().toUpperCase();
      await api.post("/auth/activar", {
        numeroControl,
        codigo: form.codigo.trim(),
        password: form.password,
        aceptaAvisoPrivacidad: true,
        avisoPrivacidadVersion: AVISO_PRIVACIDAD.version,
      });
      // Ya con su contraseña, entra directo a su inicio.
      try {
        const res = await api.post("/auth/login", {
          identifier: numeroControl,
          password: form.password,
        });
        setUser(res.data.user);
        navigate("/dashboard", { replace: true });
      } catch {
        setActivada(true);
      }
    } catch (requestError) {
      setError(mensajeError(requestError, "No se pudo activar la cuenta"));
    } finally {
      setLoading(false);
    }
  };

  if (activada) {
    return (
      <AccessLayout title="Cuenta activada" variant="confirmation">
        <div className="access-form">
          <p role="status" className="access-message access-message-success">
            Entra con tu número de control y la contraseña que elegiste.
          </p>
          <Link to="/login" className="access-submit">Iniciar sesión</Link>
        </div>
      </AccessLayout>
    );
  }

  return (
    <AccessLayout title="Activa tu cuenta">
      <form onSubmit={submit} className="access-form" aria-busy={loading}>
        <fieldset className="access-fields" disabled={loading}>
          <div className="access-field-grid">
            <AccessField
              id="numero-control"
              label="Número de control"
              required
              maxLength={30}
              autoComplete="username"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="Ej. 225Q0103"
              value={form.numeroControl}
              onChange={cambiar("numeroControl")}
            />
            <AccessField
              id="codigo"
              label="Código de activación"
              required
              minLength={8}
              maxLength={12}
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="Ej. K7P2-M9QX"
              aria-describedby="codigo-ayuda"
              value={form.codigo}
              onChange={cambiar("codigo")}
            />
          </div>
          <p id="codigo-ayuda" className="activation-help">
            <Info size={16} aria-hidden="true" />
            Pide tu código en servicios escolares o a tu tutor.
          </p>
          <div className="access-field-grid access-password-grid">
            <AccessField
              id="new-password"
              label="Nueva contraseña"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              value={form.password}
              onChange={cambiar("password")}
            />
            <AccessField
              id="password-confirmation"
              label="Confirmar contraseña"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={form.confirmacion}
              onChange={cambiar("confirmacion")}
            />
          </div>
          <div className="activation-consent">
            <label htmlFor="acepta-aviso">
              <input
                id="acepta-aviso"
                type="checkbox"
                aria-label="He leído y acepto el aviso de privacidad"
                checked={aceptaAviso}
                onChange={(event) => setAceptaAviso(event.target.checked)}
              />
              <span>He leído y acepto el</span>
            </label>
            <Link to="/aviso-privacidad" target="_blank" rel="noopener" className="access-text-link">
              aviso de privacidad
            </Link>
          </div>
        </fieldset>
        {error && <div role="alert" className="access-message access-message-error">{error}</div>}
        <button type="submit" disabled={loading} className="access-submit">
          {loading ? "Activando cuenta…" : "Activar mi cuenta"}
          {loading
            ? <LoaderCircle size={18} className="activation-spinner" aria-hidden="true" />
            : <ArrowRight size={18} aria-hidden="true" />}
        </button>
      </form>
    </AccessLayout>
  );
}
