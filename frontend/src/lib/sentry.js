import * as Sentry from '@sentry/react'

const sinQuery = (url) => (typeof url === 'string' ? url.split('?')[0].split('#')[0] : url)

// Quita del evento lo que pueda llevar contraseñas, tokens o archivos:
// cuerpo, cookies, encabezados, query (enlaces de restablecer/verificar) y usuario.
export function limpiarEvento(event) {
  if (event.request) {
    delete event.request.data
    delete event.request.cookies
    delete event.request.headers
    delete event.request.query_string
    event.request.url = sinQuery(event.request.url)
  }
  delete event.user
  return event
}

export function limpiarMiga(miga) {
  if (miga.data) {
    for (const clave of ['url', 'from', 'to']) {
      if (clave in miga.data) miga.data[clave] = sinQuery(miga.data[clave])
    }
  }
  return miga
}

// Sin VITE_SENTRY_DSN no inicia nada y devuelve {} (React registra sus errores como siempre).
export function iniciarSentry() {
  const dsn = import.meta.env.VITE_SENTRY_DSN
  if (!dsn) return {}
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
    },
    beforeSend: limpiarEvento,
    beforeBreadcrumb: limpiarMiga,
  })
  return {
    onUncaughtError: Sentry.reactErrorHandler(),
    onCaughtError: Sentry.reactErrorHandler(),
  }
}
