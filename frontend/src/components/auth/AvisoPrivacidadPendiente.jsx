import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import AuthPageShell from '@/components/auth/AuthPageShell'
import api from '@/api/axios'
import { useAuthStore } from '@/store/authStore'
import { AVISO_PRIVACIDAD } from '@/lib/avisoPrivacidad'

/**
 * Pantalla que aparece una sola vez a quien no ha aceptado la versión vigente
 * del aviso de privacidad. Sin aceptarlo no puede seguir; puede cerrar sesión.
 */
export default function AvisoPrivacidadPendiente({ onAceptado }) {
  const navigate = useNavigate()
  const logout = useAuthStore((s) => s.logout)
  const [acepta, setAcepta] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const aceptar = async (event) => {
    event.preventDefault()
    if (!acepta) {
      setError('Marca la casilla para aceptar el aviso de privacidad')
      return
    }
    setGuardando(true)
    setError('')
    try {
      await api.post('/auth/aviso-privacidad', { version: AVISO_PRIVACIDAD.version })
      onAceptado()
    } catch (err) {
      setError(err.response?.data?.message ?? 'No se pudo guardar. Intenta de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  const salir = async () => {
    try {
      await api.post('/auth/logout')
    } finally {
      logout()
      navigate('/login')
    }
  }

  return (
    <AuthPageShell
      title="Aviso de privacidad"
      subtitle="Antes de seguir, lee cómo usa SICAT tus datos. Sólo te lo pedimos una vez."
      sinEnlacePrivacidad
    >
      <form onSubmit={aceptar} className="space-y-4">
        <p className="text-sm leading-6 text-foreground">{AVISO_PRIVACIDAD.resumen}</p>
        <Link
          to="/aviso-privacidad"
          target="_blank"
          rel="noopener"
          className="inline-block text-sm font-medium text-primary-ink hover:underline"
        >
          Leer el aviso completo
        </Link>
        {!AVISO_PRIVACIDAD.revisado && (
          <p className="text-xs text-muted-foreground">
            Versión preliminar: el Instituto la está revisando y puede cambiar.
          </p>
        )}
        <label className="flex items-start gap-3 text-sm text-foreground">
          <input
            type="checkbox"
            checked={acepta}
            onChange={(event) => setAcepta(event.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
          />
          He leído y acepto el aviso de privacidad
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive-foreground">
            {error}
          </p>
        )}
        <Button type="submit" disabled={guardando} className="w-full">
          {guardando ? 'Guardando...' : 'Aceptar y continuar'}
        </Button>
        <Button type="button" variant="ghost" onClick={salir} disabled={guardando} className="w-full">
          Cerrar sesión
        </Button>
      </form>
    </AuthPageShell>
  )
}
