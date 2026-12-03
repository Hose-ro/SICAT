import { useState } from 'react'
import { CheckCircle2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useAsistenciaStore } from '../../../store/asistenciaStore'

const ESTADO = { ASISTENCIA: 'Asistencia', RETARDO: 'Retardo', FALTA: 'Falta', JUSTIFICADA: 'Justificada' }

const hora = (valor) => new Date(valor).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const nombreClase = (sesion) => [sesion.materia?.nombre, sesion.grupo?.nombre].filter(Boolean).join(' · ')

function mensajeError(error) {
  const status = error?.response?.status
  if (!status) return 'Sin conexión: tu código no se envió. Revisa tu señal e inténtalo de nuevo mientras el pase siga abierto.'
  if (status === 429) return 'Demasiados intentos. Pide a tu docente que te marque.'
  return error.response.data?.message ?? 'No se pudo registrar tu asistencia.'
}

/**
 * El docente abrió un pase con código: el alumno lo escribe y el servidor
 * responde con su marca. Primero dice de qué clase es, luego pide el código.
 */
export default function RegistrarAsistenciaCodigo({ sesiones, onRegistrada, onDescartar }) {
  const registrarConCodigo = useAsistenciaStore((state) => state.registrarConCodigo)
  const [elegidaId, setElegidaId] = useState(null)
  // Si el pase cierra mientras escribe, el formulario no desaparece: el servidor lo dirá.
  const [fijada, setFijada] = useState(null)
  const [codigo, setCodigo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [registro, setRegistro] = useState(null)

  const opciones = fijada && !sesiones.some((sesion) => sesion.id === fijada.id) ? [...sesiones, fijada] : sesiones
  const elegida = opciones.find((sesion) => sesion.id === elegidaId) ?? opciones[0]

  if (registro) {
    const titulo = registro.yaRegistrada
      ? `Ya tenías registro: ${ESTADO[registro.estado] ?? registro.estado}`
      : registro.estado === 'ASISTENCIA' ? 'Asistencia registrada' : `Registrado: ${ESTADO[registro.estado] ?? registro.estado}`
    return (
      <section role="status" aria-label="Asistencia registrada"
        className="flex items-center gap-3 rounded-2xl border border-border bg-card py-3 pl-4 pr-1.5 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] starting:translate-y-1 starting:opacity-0 motion-reduce:starting:translate-y-0">
        <CheckCircle2 className="size-5 shrink-0 text-success-foreground" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-sm">
          <span className="block font-medium text-foreground">{titulo}</span>
          <span className="block tabular-nums text-muted-foreground">{nombreClase(registro)} · {hora(registro.hora)}</span>
        </p>
        <Button type="button" variant="ghost" size="icon" aria-label="Cerrar aviso" className="size-11 shrink-0 sm:size-9"
          onClick={() => { setRegistro(null); onDescartar?.() }}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      </section>
    )
  }
  if (!elegida) return null

  const cambiarCodigo = (event) => {
    // Acepta pegar «0427», «04 27» o el mensaje completo: se quedan los cuatro dígitos, con sus ceros.
    setCodigo(event.target.value.replace(/\D/g, '').slice(0, 4))
    setError('')
    if (!fijada) setFijada(elegida)
  }

  const enviar = async (event) => {
    event.preventDefault()
    if (codigo.length !== 4 || enviando) return
    setEnviando(true)
    setError('')
    try {
      const marca = await registrarConCodigo(elegida.id, codigo)
      setRegistro(marca)
      setCodigo('')
      setFijada(null)
      onRegistrada?.(marca)
    } catch (falla) {
      setError(mensajeError(falla))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <section aria-labelledby="registrar-asistencia" className="rounded-2xl border border-border bg-card p-5">
      <h2 id="registrar-asistencia" className="text-base font-semibold text-foreground">Registrar asistencia</h2>
      {opciones.length > 1 ? (
        <fieldset className="mt-2">
          <legend className="text-sm text-muted-foreground">Elige la clase:</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {opciones.map((sesion) => (
              <label key={sesion.id} className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-item)] border px-3 py-2 text-sm transition-colors duration-150 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40',
                sesion.id === elegida.id ? 'border-primary/50 bg-accent/40 text-foreground' : 'border-border text-foreground [@media(hover:hover)]:hover:bg-muted')}>
                <input type="radio" name="clase-pase" value={sesion.id} checked={sesion.id === elegida.id}
                  onChange={() => { setElegidaId(sesion.id); setError('') }} className="size-4 accent-primary" />
                <span className="min-w-0">
                  <span className="block font-medium">{sesion.materia?.nombre}</span>
                  <span className="block text-xs text-muted-foreground">{[sesion.grupo?.nombre, sesion.docente?.nombre].filter(Boolean).join(' · ')}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{elegida.materia?.nombre}</span>
          {[elegida.grupo?.nombre, elegida.docente?.nombre].filter(Boolean).map((texto) => ` · ${texto}`).join('')}
        </p>
      )}

      <form onSubmit={enviar} className="mt-4" noValidate>
        <label htmlFor="codigo-pase" className="block text-sm font-medium text-foreground">Código que dicta tu docente</label>
        <div className="mt-1.5 flex gap-2">
          <input id="codigo-pase" type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code"
            value={codigo} onChange={cambiarCodigo} placeholder="0000"
            aria-invalid={Boolean(error) || undefined} aria-describedby={error ? 'codigo-pase-error' : undefined}
            className="h-12 w-36 rounded-lg border border-input bg-background px-3 text-center text-2xl font-medium tracking-[0.25em] tabular-nums text-foreground outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground/60 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 aria-[invalid=true]:border-destructive" />
          <Button type="submit" disabled={codigo.length !== 4 || enviando} className="h-12 px-5">
            {enviando ? 'Enviando…' : 'Registrar'}
          </Button>
        </div>
        {error && <p id="codigo-pase-error" role="alert" className="mt-2 text-sm text-destructive-foreground">{error}</p>}
      </form>
    </section>
  )
}
