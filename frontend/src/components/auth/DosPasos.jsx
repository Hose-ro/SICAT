import { useEffect, useMemo, useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import qrcode from "qrcode-generator";
import api from "../../api/axios";
import { descargarArchivo } from "../../lib/descargas";
import AccessField from "./AccessField";

const error = (err, texto) => err.response?.data?.message ?? texto;

function Qr({ uri }) {
  const svg = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(uri);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }, [uri]);
  // El SVG lo genera la librería con nuestros datos; no lleva texto del usuario.
  return <div className="mx-auto size-44 rounded-lg bg-white p-1 [&_svg]:size-full" role="img" aria-label="Código QR para la app de autenticación" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** Códigos de recuperación: sólo se muestran al terminar de configurar. */
function CodigosRecuperacion({ codigos, onContinuar }) {
  const [guardados, setGuardados] = useState(false);
  const texto = `SICAT · códigos de recuperación\nCada código sirve una sola vez si pierdes el teléfono.\n\n${codigos.join("\n")}\n`;
  return (
    <div className="access-form">
      <div role="status" className="access-message access-message-success">
        Verificación en dos pasos activada.
      </div>
      <p className="text-sm text-muted-foreground">
        Guarda estos códigos fuera del teléfono. Si lo pierdes, cada uno te deja entrar una sola vez; sin ellos, sólo Administración puede restablecer tu acceso.
      </p>
      <ul className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted p-3 font-mono text-sm tabular-nums text-foreground" aria-label="Códigos de recuperación">
        {codigos.map((codigo) => <li key={codigo}>{codigo}</li>)}
      </ul>
      <button type="button" className="access-text-link self-start"
        onClick={() => descargarArchivo(new Blob([texto], { type: "text/plain" }), "sicat-codigos-recuperacion.txt")}>
        Descargar los códigos
      </button>
      <label className="flex items-center gap-2 text-sm text-foreground">
        <input type="checkbox" checked={guardados} onChange={(e) => setGuardados(e.target.checked)} className="size-4" />
        Ya los guardé en un lugar seguro
      </label>
      <button type="button" className="access-submit" disabled={!guardados} onClick={onContinuar}>Continuar</button>
    </div>
  );
}

/**
 * Segundo paso del login de Admin y jefatura. `modo` configurar: QR + primer
 * código; verificar: código de la app o de recuperación.
 */
export default function DosPasos({ modo, desafio, onListo, onCancelar }) {
  const [config, setConfig] = useState(null);
  const [codigo, setCodigo] = useState("");
  const [recuperacion, setRecuperacion] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [codigos, setCodigos] = useState(null);
  const [usuario, setUsuario] = useState(null);

  useEffect(() => {
    if (modo !== "configurar") return undefined;
    let vigente = true;
    api.post("/auth/dos-pasos/configurar", { desafio })
      .then(({ data }) => { if (vigente) setConfig(data); })
      .catch((err) => { if (vigente) setMensaje(error(err, "No se pudo preparar la verificación en dos pasos.")); });
    return () => { vigente = false; };
  }, [modo, desafio]);

  const enviar = async (event) => {
    event.preventDefault();
    setMensaje("");
    setEnviando(true);
    try {
      const { data } = await api.post("/auth/dos-pasos/verificar", { desafio, codigo });
      if (data.codigosRecuperacion) {
        setUsuario(data.user);
        setCodigos(data.codigosRecuperacion);
      } else {
        onListo(data.user, data.recuperacionRestantes);
      }
    } catch (err) {
      setMensaje(error(err, "No se pudo verificar el código."));
      setCodigo("");
    } finally {
      setEnviando(false);
    }
  };

  if (codigos) return <CodigosRecuperacion codigos={codigos} onContinuar={() => onListo(usuario)} />;

  return (
    <form onSubmit={enviar} className="access-form" aria-busy={enviando}>
      {modo === "configurar" ? (
        <div className="space-y-3 text-sm text-foreground">
          <p>Tu cuenta pide un segundo paso al entrar. Configúralo una vez:</p>
          <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
            <li>Instala una app de autenticación (Google Authenticator, Microsoft Authenticator u otra).</li>
            <li>Escanea el código QR o, en el teléfono, ábrelo en la app.</li>
            <li>Escribe el código de 6 dígitos que muestra la app.</li>
          </ol>
          {config ? (
            <>
              <Qr uri={config.uri} />
              <p className="text-center">
                <a href={config.uri} className="access-text-link">Abrir en la app de autenticación</a>
              </p>
              <p className="text-center text-xs text-muted-foreground">
                ¿No puedes escanear? Escribe la clave:{" "}
                <span className="select-all font-mono text-foreground">{config.secreto.match(/.{1,4}/g).join(" ")}</span>
              </p>
            </>
          ) : !mensaje && <div className="mx-auto size-44 animate-pulse rounded-lg bg-muted" aria-busy="true" />}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {recuperacion ? "Escribe uno de tus códigos de recuperación." : "Escribe el código de 6 dígitos de tu app de autenticación."}
        </p>
      )}
      <fieldset className="access-fields" disabled={enviando || (modo === "configurar" && !config)}>
        <AccessField
          id="codigo-dos-pasos"
          label={recuperacion ? "Código de recuperación" : "Código de verificación"}
          icon={recuperacion ? KeyRound : ShieldCheck}
          inputMode={recuperacion ? "text" : "numeric"}
          autoComplete="one-time-code"
          autoCapitalize="characters"
          maxLength={recuperacion ? 9 : 6}
          pattern={recuperacion ? undefined : "\\d{6}"}
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          required
        />
      </fieldset>
      {mensaje && <div role="alert" className="access-message access-message-error">{mensaje}</div>}
      <button type="submit" disabled={enviando || (modo === "configurar" && !config)} className="access-submit">
        {enviando ? "Verificando…" : modo === "configurar" ? "Activar y entrar" : "Entrar"}
      </button>
      <div className="access-email-links">
        {modo === "verificar" && (
          <button type="button" className="access-text-link" onClick={() => { setRecuperacion((r) => !r); setCodigo(""); setMensaje(""); }}>
            {recuperacion ? "Usar la app de autenticación" : "Usar un código de recuperación"}
          </button>
        )}
        <button type="button" className="access-text-link" onClick={onCancelar}>Volver a iniciar sesión</button>
      </div>
    </form>
  );
}
