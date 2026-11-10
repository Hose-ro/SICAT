import { Button } from '@/components/ui/button'
import { useEffect, useState } from 'react'
import { FileText, KeyRound, Mail } from 'lucide-react'
import Modal from '@/components/Modal'
import { generarCodigosActivacionPdf } from '@/lib/codigosActivacionPdf'
import api from '@/api/axios'

function mensajeError(error, fallback) {
  const message = error?.response?.data?.message
  return Array.isArray(message) ? message.join('. ') : message || fallback
}

/**
 * Código de acceso nuevo para un solo alumno (olvidó su contraseña, perdió su
 * código o alguien más entró a su cuenta). Como el de grupo, sólo se ve una
 * vez: el backend guarda el hash.
 */
export default function ModalCodigoAcceso({ alumno, grupo, onClose, onGenerado }) {
  const [resultado, setResultado] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const activada = Boolean(alumno.activadoAt)
  const [entrega, setEntrega] = useState('PERSONA')
  const [opciones, setOpciones] = useState({ correo: false, dominio: null })

  useEffect(() => {
    let activo = true
    api
      .get('/grupos/codigos-activacion/opciones')
      .then(({ data }) => {
        if (activo) setOpciones({ correo: Boolean(data?.correo), dominio: data?.dominio ?? null })
      })
      .catch(() => {})
    return () => {
      activo = false
    }
  }, [])

  const email = alumno.email?.trim().toLowerCase() ?? ''
  const correoValido = Boolean(email) && (!opciones.dominio || email.endsWith(`@${opciones.dominio}`))

  const generar = async () => {
    setCargando(true)
    setError('')
    try {
      const { data } = await api.post(`/usuarios/${alumno.id}/codigo-acceso`, { entrega })
      setResultado(data)
      onGenerado?.(data)
    } catch (err) {
      setError(mensajeError(err, 'No se pudo generar el código'))
    } finally {
      setCargando(false)
    }
  }

  const descargarPdf = () =>
    generarCodigosActivacionPdf({
      grupo,
      alumnos: [resultado.alumno],
      vigenciaDias: resultado.vigenciaDias,
      nombreArchivo: `codigo-acceso-${(resultado.alumno.numeroControl ?? resultado.alumno.nombre).toLowerCase()}`,
    }).catch(() => setError('No se pudo generar el PDF. Intenta de nuevo.'))

  return (
    <Modal open onClose={onClose} busy={cargando} title={`Código de acceso · ${alumno.nombre}`}>
      {!resultado ? (
        <div className="space-y-4">
          {activada ? (
            <p className="text-sm text-muted-foreground">
              Úsalo si olvidó su contraseña o si alguien más entró a su cuenta. Su contraseña actual dejará de
              servir y se cerrarán sus sesiones abiertas: sólo podrá volver a entrar con el código nuevo, desde
              «Activar mi cuenta».
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Todavía no activa su cuenta. El código nuevo reemplaza al anterior, que deja de servir.
            </p>
          )}
          {opciones.correo ? (
            <fieldset className="space-y-2">
              <legend className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">¿Cómo se lo entregas?</legend>
              <label className="flex items-start gap-3 text-sm text-foreground">
                <input type="radio" name="entrega-codigo" className="mt-1" checked={entrega === 'PERSONA'} onChange={() => setEntrega('PERSONA')} />
                <span>En persona, con su credencial a la vista</span>
              </label>
              <label className={`flex items-start gap-3 text-sm ${correoValido ? 'text-foreground' : 'text-muted-foreground'}`}>
                <input
                  type="radio"
                  name="entrega-codigo"
                  className="mt-1"
                  disabled={!correoValido}
                  checked={entrega === 'CORREO'}
                  onChange={() => setEntrega('CORREO')}
                />
                <span>
                  {correoValido ? (
                    <>A su correo <span className="break-all font-medium">{email}</span></>
                  ) : (
                    `A su correo: no tiene ${opciones.dominio ? `uno @${opciones.dominio}` : 'correo'} registrado`
                  )}
                </span>
              </label>
            </fieldset>
          ) : (
            <p className="text-sm text-muted-foreground">Entrégaselo en persona, con su credencial a la vista.</p>
          )}
          {error && <p role="alert" className="text-sm text-destructive-foreground">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={onClose}>Cancelar</Button>
            <Button type="button" onClick={generar} disabled={cargando}>
              {entrega === 'CORREO' ? <Mail aria-hidden="true" /> : <KeyRound aria-hidden="true" />}
              {cargando
                ? entrega === 'CORREO' ? 'Enviando...' : 'Generando...'
                : entrega === 'CORREO' ? 'Generar y enviar' : 'Generar código'}
            </Button>
          </div>
        </div>
      ) : resultado.enviadoA ? (
        <div className="space-y-4">
          <p role="status" className="rounded-xl border border-success/45 bg-success/18 px-3 py-2 text-sm text-foreground">
            Se envió el código a <span className="break-all font-medium">{resultado.enviadoA}</span>. Vale{' '}
            {resultado.vigenciaDias} días y un solo uso. Si no le llega, genera otro para entregárselo en persona.
          </p>
          <div className="flex justify-end">
            <Button type="button" onClick={onClose}>Listo</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p role="status" className="rounded-xl border border-warning/40 bg-warning/18 px-3 py-2 text-sm text-foreground">
            {resultado.motivo === 'ENVIO_FALLIDO' && 'No se pudo enviar a su correo: entrégaselo en persona. '}
            Código vigente {resultado.vigenciaDias} días y de un solo uso. Anótalo o descárgalo ahora: al cerrar esta
            ventana ya no se puede volver a ver.
          </p>
          <div className="rounded-xl border border-border px-4 py-3 text-center">
            <p className="text-xs text-muted-foreground">
              Número de control <span className="font-mono text-foreground">{resultado.alumno.numeroControl ?? '—'}</span>
            </p>
            <p className="mt-1 whitespace-nowrap font-mono text-3xl font-semibold tracking-widest text-foreground">{resultado.alumno.codigo}</p>
          </div>
          {error && <p role="alert" className="text-sm text-destructive-foreground">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" type="button" onClick={descargarPdf}>
              <FileText aria-hidden="true" />
              Descargar PDF
            </Button>
            <Button type="button" onClick={onClose}>Listo</Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
