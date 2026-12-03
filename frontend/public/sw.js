const SHELL_CACHE = "sicat-shell-v6"
const RUNTIME_CACHE = "sicat-runtime-v6"

const APP_SHELL = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/app-icon.png?v=20260901",
  "/apple-touch-icon.png?v=20260824",
  "/pwa-192.png?v=20260824",
  "/pwa-512.png?v=20260824",
]

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(APP_SHELL)),
  )

  self.skipWaiting()
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key)),
      ),
    ),
  )

  self.clients.claim()
})

self.addEventListener("fetch", (event) => {
  const { request } = event

  if (request.method !== "GET") {
    return
  }

  const url = new URL(request.url)

  if (url.origin !== self.location.origin) {
    return
  }

  if (url.pathname.startsWith("/api/")) {
    return
  }

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request))
    return
  }

  if (isStaticAsset(request, url)) {
    event.respondWith(cacheFirst(request))
  }
})

async function handleNavigation(request) {
  try {
    const response = await fetch(request)
    const cache = await caches.open(SHELL_CACHE)
    cache.put("/index.html", response.clone())
    return response
  } catch {
    const cachedPage = await caches.match("/index.html")
    return cachedPage || Response.error()
  }
}

async function cacheFirst(request) {
  const cachedResponse = await caches.match(request)

  if (cachedResponse) {
    return cachedResponse
  }

  const response = await fetch(request)

  if (response.ok) {
    const cache = await caches.open(RUNTIME_CACHE)
    cache.put(request, response.clone())
  }

  return response
}

function isStaticAsset(request, url) {
  if (url.pathname.startsWith("/assets/")) {
    return true
  }

  return ["style", "script", "image", "font", "manifest"].includes(request.destination)
}

// Aviso push del servidor: llega aunque SICAT esté cerrado.
self.addEventListener("push", (event) => {
  let datos = {}
  try {
    datos = event.data?.json() ?? {}
  } catch {
    datos = { mensaje: event.data?.text() }
  }
  event.waitUntil(
    self.registration.showNotification(datos.titulo || "SICAT", {
      body: datos.mensaje || "",
      icon: "/pwa-192.png?v=20260824",
      data: { url: datos.url || "/notificaciones" },
    }),
  )
})

// Al tocar un aviso del sistema se abre SICAT en la página de la notificación.
self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const url = event.notification.data?.url || "/dashboard"
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientes) => {
        const cliente = clientes.find(
          (item) => new URL(item.url).origin === self.location.origin,
        )
        if (cliente) {
          return cliente.focus().then((enfocado) => enfocado.navigate(url))
        }
        return self.clients.openWindow(url)
      }),
  )
})
