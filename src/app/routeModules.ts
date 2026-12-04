/*  EL CÓDIGO DE CADA RUTA, EN SU PROPIO PAQUETE (carga diferida)
 *
 *  La carga inicial solo trae React, el router, el store y los textos; cada pantalla, y los dos marcos (el del portal y
 *  el de las páginas sueltas), llegan cuando se abren. router.tsx las registra con `lazy` a partir de estas funciones.
 *  Viven aparte del router para que una pantalla pueda pedir por adelantado la siguiente (preloadWhenIdle) sin
 *  importar el router, que la importa a ella.
 *  Un import() ya resuelto no se vuelve a descargar: pedirlo dos veces no cuesta nada.
 */

export const loadLanding = () => import('@/routes/landing/landing.controller')
export const loadAccess = () => import('@/routes/access/access.controller')
export const loadForgot = () => import('@/routes/access/forgot.controller')
export const loadReset = () => import('@/routes/access/reset.controller')
export const loadPortalLayout = () => import('@/layouts/PortalLayout')
export const loadLivePanel = () => import('@/routes/livePanel/livePanel.controller')
export const loadWeeklyReport = () => import('@/routes/weeklyReport/weeklyReport.controller')
export const loadShiftReports = () => import('@/routes/shiftReports/shiftReports.controller')
export const loadAnalytics = () => import('@/routes/analytics/analytics.controller')
export const loadAppLayout = () => import('@/layouts/AppLayout')
export const loadNotFound = () => import('@/routes/notFound/NotFound')

// RELOAD_KEY = «cuándo se recargó la página por última vez para coger la versión nueva», en sessionStorage;
// RELOAD_GAP_MS = «lo que tiene que pasar antes de volver a hacerlo»: si recién recargada sigue fallando, no es la
// versión, y recargar otra vez sería un bucle
const RELOAD_KEY = 'insights:version-reload'
const RELOAD_GAP_MS = 15_000

// reloadForNewVersion = «carga de nuevo la página, si tiene sentido»: con conexión y sin haberlo hecho hace un momento.
// Va a `href` (a donde se estaba yendo) o, sin él, recarga la de ahora. Devuelve si lo hace
function reloadForNewVersion(href: string | null): boolean {
  if (!navigator.onLine) return false
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0)
    if (Date.now() - last < RELOAD_GAP_MS) return false
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch {
    // Sin sessionStorage (navegación privada estricta) se recarga igual: el bucle lo corta el navegador mismo
  }
  if (href && href !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.location.assign(href)
  else window.location.reload()
  return true
}

/** fresh = «el código de una ruta que, si ya no existe, trae la versión nueva». Cada despliegue cambia el nombre de
 *  los paquetes (access.controller-<hash>.js) y borra los viejos; quien tenía la app abierta de antes sigue pidiendo
 *  los viejos, y Netlify le contesta con index.html: «Failed to fetch dynamically imported module». Entonces se
 *  carga la página una vez, que trae el index.html nuevo con los nombres nuevos. `destination` dice a qué dirección:
 *  al pulsar un enlace, el router no cambia la dirección hasta tener el código de la ruta, así que recargar la de
 *  ahora devolvería a la pantalla de antes. Mientras carga, la ruta no termina (se queda la pantalla de antes o su
 *  hydrateFallbackElement en vez de la pantalla de error).
 *  Solo para las rutas del router: una precarga (preloadWhenIdle) no debe recargar la página por su cuenta mientras
 *  alguien escribe. */
export function fresh<T>(load: () => Promise<T>, destination: () => string | null = () => null): () => Promise<T> {
  return () =>
    load().catch((error: unknown) => {
      if (reloadForNewVersion(destination())) return new Promise<T>(() => undefined)
      throw error
    })
}

// IDLE_TIMEOUT_MS = «cuánto se espera, como mucho, a que el navegador esté libre»
const IDLE_TIMEOUT_MS = 2500

// preloadWhenIdle = «pide esos módulos cuando el navegador esté libre», para que al ir a ellos ya estén; devuelve con
// qué cancelarlo (para el cleanup de un efecto). Un fallo de red aquí no importa: la ruta lo vuelve a pedir al abrirse
export function preloadWhenIdle(...loaders: (() => Promise<unknown>)[]): () => void {
  const run = () => loaders.forEach(load => void load().catch(() => undefined))
  if (typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS })
    return () => window.cancelIdleCallback(handle)
  }
  // Safari no tiene requestIdleCallback
  const handle = window.setTimeout(run, 1200)
  return () => window.clearTimeout(handle)
}
