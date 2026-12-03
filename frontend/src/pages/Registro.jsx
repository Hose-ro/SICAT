import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/axios";
import AccessField from "../components/auth/AccessField";
import AccessLayout from "../components/auth/AccessLayout";
import { EMAIL_AUTH_ENABLED } from "../lib/authFeatures";

export default function Registro() {
  const navigate = useNavigate();

  const [carreras, setCarreras] = useState([]);
  const [form, setForm] = useState({
    nombre: "",
    numeroControl: "",
    email: "",
    telefono: "",
    password: "",
    confirmar: "",
    carreraId: "",
    semestre: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [careerError, setCareerError] = useState("");

  useEffect(() => {
    const request = new AbortController();
    api.get("/carreras", { signal: request.signal })
      .then(({ data }) => setCarreras(data))
      .catch(() => {
        if (!request.signal.aborted) setCareerError("No se pudieron cargar las carreras. Recarga la página para volver a intentar.");
      });
    return () => request.abort();
  }, []);

  const updateField = (field) => (e) => {
    setForm((current) => ({ ...current, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (form.password !== form.confirmar) {
      setError("Las contraseñas no coinciden");
      return;
    }
    if (form.password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres");
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post("/auth/register", {
        nombre: form.nombre,
        numeroControl: form.numeroControl,
        carreraId: Number(form.carreraId),
        semestre: Number(form.semestre),
        password: form.password,
        ...(EMAIL_AUTH_ENABLED && form.email ? { email: form.email } : {}),
        ...(form.telefono ? { telefono: form.telefono } : {}),
      });
      navigate("/login", {
        state: {
          registered: true,
          pendingApproval: true,
          emailSent: data.emailSent,
        },
      });
    } catch (err) {
      setError(err.response?.data?.message ?? "Error al registrarse");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AccessLayout title="Solicita tu registro" subtitle="La administración revisará tu solicitud.">
      <form onSubmit={handleSubmit} className="access-form" aria-busy={loading}>
        <fieldset className="access-fields" disabled={loading}>
          <AccessField
            id="nombre"
            label="Nombre completo"
            required
            maxLength={120}
            autoComplete="name"
            value={form.nombre}
            onChange={updateField("nombre")}
          />
          <div className="access-field-grid">
            <AccessField
              id="numeroControl"
              label="Número de control"
              required
              pattern="[A-Za-z0-9]+"
              title="Sólo letras y números, sin espacios"
              autoComplete="username"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="Ej. 225Q0103"
              value={form.numeroControl}
              onChange={updateField("numeroControl")}
            />
            <AccessField
              id="semestre"
              label="Semestre"
              required
              value={form.semestre}
              onChange={updateField("semestre")}
            >
              <option value="">Seleccionar</option>
              {Array.from({ length: 12 }, (_, index) => index + 1).map((semestre) => (
                <option key={semestre} value={semestre}>{semestre}.º semestre</option>
              ))}
            </AccessField>
          </div>
          <AccessField
            id="carreraId"
            label="Carrera"
            required
            aria-describedby={careerError ? "career-error" : undefined}
            value={form.carreraId}
            onChange={updateField("carreraId")}
          >
            <option value="">Seleccionar</option>
            {carreras.map((carrera) => (
              <option key={carrera.id} value={carrera.id}>{carrera.nombre}</option>
            ))}
          </AccessField>
          {careerError && (
            <p id="career-error" role="alert" className="access-message access-message-error">{careerError}</p>
          )}
          {EMAIL_AUTH_ENABLED && (
            <AccessField
              id="email"
              label="Correo electrónico"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              value={form.email}
              onChange={updateField("email")}
            />
          )}
          <AccessField
            id="telefono"
            label="Teléfono (opcional)"
            type="tel"
            autoComplete="tel"
            maxLength={20}
            value={form.telefono}
            onChange={updateField("telefono")}
          />
          <div className="access-field-grid access-password-grid">
            <AccessField
              id="password"
              label="Nueva contraseña"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              value={form.password}
              onChange={updateField("password")}
            />
            <AccessField
              id="confirmar"
              label="Confirmar contraseña"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={form.confirmar}
              onChange={updateField("confirmar")}
            />
          </div>
        </fieldset>
        {error && <p role="alert" className="access-message access-message-error">{error}</p>}
        <button type="submit" disabled={loading} className="access-submit">
          {loading ? "Enviando solicitud…" : "Enviar solicitud"}
        </button>
      </form>
    </AccessLayout>
  );
}
