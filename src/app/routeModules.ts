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
export const loadAppLayout = () => import('@/layouts/AppLayout')
export const loadNotFound = () => import('@/routes/notFound/NotFound')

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
