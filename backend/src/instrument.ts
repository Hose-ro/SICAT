import * as Sentry from '@sentry/nestjs';

// Quita del evento todo lo que pueda llevar contraseñas, tokens o archivos:
// cuerpo, cookies, encabezados y query string (enlaces de restablecer/verificar).
export function limpiarEvento<T extends Sentry.ErrorEvent>(event: T): T {
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.query_string;
    if (event.request.url) event.request.url = event.request.url.split('?')[0];
  }
  delete event.user;
  return event;
}

const dsn = process.env.SENTRY_DSN;
if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV,
    // Nada de usuario, cookies, encabezados, cuerpos, query, datos de BD ni
    // variables locales (podrían traer contraseñas o tokens).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
      genAI: { inputs: false, outputs: false },
    },
    beforeSend: limpiarEvento,
    // Las migas HTTP traen URLs con query; sólo conservamos la ruta.
    beforeBreadcrumb: (miga) => {
      const url: unknown = miga.data?.url;
      if (typeof url === 'string') miga.data!.url = url.split('?')[0];
      return miga;
    },
  });
}
