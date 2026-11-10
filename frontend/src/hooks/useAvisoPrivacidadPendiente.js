import { useEffect, useState } from 'react'
import api from '@/api/axios'
import { AVISO_PRIVACIDAD } from '@/lib/avisoPrivacidad'

// Versión ya confirmada por usuario en esta pestaña: no se vuelve a preguntar
// al servidor en cada cambio de página.
const confirmados = new Map()

/**
 * true si el alumno todavía no acepta la versión vigente del aviso (activó su
 * cuenta antes de que existiera o el aviso cambió). Mientras se consulta, o si
 * la consulta falla, no se bloquea: la aceptación se vuelve a pedir después.
 */
export default function useAvisoPrivacidadPendiente(user) {
  const debeAceptar = user?.rol === 'ALUMNO'
  const [pendiente, setPendiente] = useState(false)

  useEffect(() => {
    if (!debeAceptar || confirmados.get(user.id) === AVISO_PRIVACIDAD.version) return undefined
    let activo = true
    api
      .get('/auth/aviso-privacidad')
      .then(({ data }) => {
        if (!activo) return
        if (data?.version === AVISO_PRIVACIDAD.version) {
          confirmados.set(user.id, AVISO_PRIVACIDAD.version)
          setPendiente(false)
        } else {
          setPendiente(true)
        }
      })
      .catch(() => {})
    return () => {
      activo = false
    }
  }, [debeAceptar, user?.id])

  const marcarAceptado = () => {
    confirmados.set(user.id, AVISO_PRIVACIDAD.version)
    setPendiente(false)
  }

  return [debeAceptar && pendiente, marcarAceptado]
}
