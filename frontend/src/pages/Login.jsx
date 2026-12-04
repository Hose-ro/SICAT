import { useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { Lock, UserCircle } from "lucide-react";
import { useAuthStore } from "../store/authStore";
import api from "../api/axios";
import AccessField from "../components/auth/AccessField";
import AccessLayout from "../components/auth/AccessLayout";
import DosPasos from "../components/auth/DosPasos";
import { notify } from "../lib/feedback";
import { EMAIL_AUTH_ENABLED, REGISTRO_PUBLICO_ENABLED } from "../lib/authFeatures";

export default function Login() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [dosPasos, setDosPasos] = useState(null);
  const setUser = useAuthStore((state) => state.setUser);
  const navigate = useNavigate();
  const location = useLocation();
  const registered = location.state?.registered;
  const pendingApproval = location.state?.pendingApproval;
  const emailSent = location.state?.emailSent;
  const redirectTo = location.state?.from || "/dashboard";

  const entrar = (user, recuperacionRestantes) => {
    setUser(user);
    if (recuperacionRestantes !== undefined)
      notify(`Entraste con un código de recuperación; te quedan ${recuperacionRestantes}.`, recuperacionRestantes > 2 ? "success" : "warning");
    navigate(redirectTo, { replace: true });
  };

  if (dosPasos) {
    return (
      <AccessLayout title="Verificación en dos pasos" variant="login">
        <DosPasos modo={dosPasos.modo} desafio={dosPasos.desafio} onListo={entrar} onCancelar={() => setDosPasos(null)} />
      </AccessLayout>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api.post("/auth/login", { identifier, password });
      if (res.data.dosPasos) {
        setPassword("");
        setDosPasos({ modo: res.data.dosPasos, desafio: res.data.desafio });
        return;
      }
      entrar(res.data.user);
    } catch (err) {
      setError(err.response?.data?.message ?? "No se pudo iniciar sesión");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AccessLayout title="Iniciar sesión" variant="login">
      <form onSubmit={handleSubmit} className="access-form" aria-busy={loading}>
        <fieldset className="access-fields" disabled={loading}>
          <AccessField
            id="identifier"
            label="Usuario"
            icon={UserCircle}
            autoComplete="username"
            placeholder="Número de control o usuario"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            required
          />
          <AccessField
            id="password"
            label="Contraseña"
            icon={Lock}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </fieldset>
        {EMAIL_AUTH_ENABLED && (
          <div className="access-email-links">
            <Link to="/reenviar-verificacion" className="access-text-link">Reenviar verificación</Link>
            <Link to="/recuperar-password" className="access-text-link">¿Olvidaste tu contraseña?</Link>
          </div>
        )}
        {registered && (
          <div role="status" className="access-message access-message-success">
            <p>
              {!EMAIL_AUTH_ENABLED
                ? "Cuenta creada. Espera la aprobación administrativa."
                : emailSent === false
                  ? "Cuenta creada, pero no pudimos enviar el correo de verificación. Solicita un nuevo enlace."
                  : pendingApproval
                    ? "Cuenta creada. Verifica tu correo y espera la aprobación administrativa."
                    : "¡Cuenta creada! Ya puedes iniciar sesión."}
            </p>
            {EMAIL_AUTH_ENABLED && emailSent === false && (
              <Link to="/reenviar-verificacion">Solicitar nuevo enlace</Link>
            )}
          </div>
        )}
        {error && (
          <div role="alert" className="access-message access-message-error">
            {error}
            {/no está activada/.test(error) && (
              <Link to="/activar" className="mt-1 block">Activar mi cuenta</Link>
            )}
          </div>
        )}
        <button type="submit" disabled={loading} className="access-submit">
          {loading ? "Iniciando sesión…" : "Iniciar sesión"}
        </button>
      </form>
      <nav aria-label="Primer acceso" className="access-alternate">
        <Link to="/activar" className="access-text-link">Activa tu cuenta con tu código</Link>
        {REGISTRO_PUBLICO_ENABLED && (
          <Link to="/registro" className="access-text-link">Solicitar registro</Link>
        )}
      </nav>
    </AccessLayout>
  );
}
