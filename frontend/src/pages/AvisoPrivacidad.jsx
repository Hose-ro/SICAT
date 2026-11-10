import { Link } from "react-router-dom";
import AuthPageShell from "../components/auth/AuthPageShell";
import { AVISO_PRIVACIDAD } from "../lib/avisoPrivacidad";

/** Página pública: se abre sin sesión desde "Activar mi cuenta" y el login. */
export default function AvisoPrivacidad() {
  return (
    <AuthPageShell title="Aviso de privacidad" subtitle={AVISO_PRIVACIDAD.resumen} sinEnlacePrivacidad>
      <div className="space-y-6 text-sm leading-6 text-foreground">
        {!AVISO_PRIVACIDAD.revisado && (
          <p className="rounded-lg bg-warning/18 p-3 text-warning-foreground">
            Versión preliminar: el Instituto la está revisando y puede cambiar.
          </p>
        )}
        {AVISO_PRIVACIDAD.secciones.map((seccion) => (
          <section key={seccion.titulo} className="space-y-2">
            <h2 className="text-base font-semibold">{seccion.titulo}</h2>
            {seccion.lista && (
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                {seccion.lista.map((item) => <li key={item}>{item}</li>)}
              </ul>
            )}
            {seccion.parrafos?.map((parrafo) => (
              <p key={parrafo} className="text-muted-foreground">{parrafo}</p>
            ))}
          </section>
        ))}
        <p className="text-xs text-muted-foreground">
          Última actualización: {AVISO_PRIVACIDAD.actualizado}.
        </p>
        <p className="flex flex-wrap gap-x-4 gap-y-2">
          <Link to="/activar" className="font-medium text-primary-ink hover:underline">Activar mi cuenta</Link>
          <Link to="/login" className="font-medium text-primary-ink hover:underline">Iniciar sesión</Link>
        </p>
      </div>
    </AuthPageShell>
  );
}
