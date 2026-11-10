import { Button } from '@/components/ui/button'
import { useState } from 'react'
import { FileText, KeyRound } from 'lucide-react'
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

  const generar = async () => {
    setCargando(true)
    setError('')
    try {
      const { data } = await api.post(`/usuarios/${alumno.id}/codigo-acceso`)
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
          <p className="text-sm text-muted-foreground">Entrégaselo en persona, con su credencial a la vista.</p>
          {error && <p role="alert" className="text-sm text-destructive-foreground">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={onClose}>Cancelar</Button>
            <Button type="button" onClick={generar} disabled={cargando}>
              <KeyRound aria-hidden="true" />
              {cargando ? 'Generando...' : 'Generar código'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p role="status" className="rounded-xl border border-warning/40 bg-warning/18 px-3 py-2 text-sm text-foreground">
            Código vigente {resultado.vigenciaDias} días y de un solo uso. Anótalo o descárgalo ahora: al cerrar esta
            ventana ya no se puede volver a ver.
          </p>
          <div className="rounded-xl border border-border px-4 py-3 text-center">
            <p className="text-xs text-muted-foreground">
              Número de control <span className="font-mono text-foreground">{resultado.alumno.numeroControl ?? '—'}</span>
            </p>
            <p className="mt-1 font-mono text-3xl font-semibold tracking-widest text-foreground">{resultado.alumno.codigo}</p>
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
