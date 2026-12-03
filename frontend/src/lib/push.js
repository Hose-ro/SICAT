// Avisos push (Web Push): llegan al teléfono o a la computadora aunque SICAT
// esté cerrado. Cada navegador se suscribe por separado.
import api from '@/api/axios'
import { pedirPermisoAvisos } from './avisosSistema'

export function pushSoportado() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window
}

function aBytes(base64) {
  const relleno = '='.repeat((4 - (base64.length % 4)) % 4)
  const binario = atob((base64 + relleno).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(binario, (c) => c.charCodeAt(0))
}

async function suscripcionActual() {
  if (!pushSoportado()) return null
  const registro = await navigator.serviceWorker.getRegistration()
  return registro ? registro.pushManager.getSubscription() : null
}

/** true si este navegador ya recibe avisos push de SICAT. */
export async function pushActivo() {
  return Boolean(await suscripcionActual())
}

/**
 * Pide permiso, suscribe este navegador y lo registra para el usuario.
 * Devuelve 'granted' | 'denied' | 'default' | 'unsupported'.
 */
export async function activarPush() {
  if (!pushSoportado()) return pedirPermisoAvisos()
  const { data } = await api.get('/notificaciones/push/clave')
  const permiso = await pedirPermisoAvisos()
  if (permiso !== 'granted' || !data?.clave) return data?.clave ? permiso : 'unsupported'
  const registro = await navigator.serviceWorker.ready
  const sub = (await registro.pushManager.getSubscription())
    ?? (await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(data.clave) }))
  await api.post('/notificaciones/push/suscripcion', sub.toJSON())
  return 'granted'
}

/** Al entrar: si este navegador ya está suscrito, que los avisos sean del usuario actual. */
export async function sincronizarPush() {
  try {
    const sub = await suscripcionActual()
    if (sub) await api.post('/notificaciones/push/suscripcion', sub.toJSON())
  } catch { /* Sin red se reintenta en el siguiente ingreso. */ }
}

/** Al salir o al apagarlo: este navegador deja de recibir avisos de este usuario. */
export async function desactivarPush() {
  try {
    const sub = await suscripcionActual()
    if (!sub) return
    await api.post('/notificaciones/push/baja', { endpoint: sub.endpoint }).catch(() => {})
    await sub.unsubscribe()
  } catch { /* Si falla, el servidor la limpia cuando el navegador la rechace. */ }
}
