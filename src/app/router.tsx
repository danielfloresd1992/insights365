import type { ComponentType } from 'react'
import { Navigate, createBrowserRouter } from 'react-router'
import { AccessFallback, LandingFallback, PageFallback, PortalFallback } from './RouteFallbacks'
import {
  fresh,
  loadAccess,
  loadAnalytics,
  loadAppLayout,
  loadForgot,
  loadLanding,
  loadLivePanel,
  loadNotFound,
  loadPortalLayout,
  loadReset,
  loadShiftReports,
  loadWeeklyReport,
} from './routeModules'

/*  LAS RUTAS DEL PORTAL (React Router, modo datos)
 *
 *  '/' es la portada de presentación (la D de los prototipos), con sus secciones y su pie.
 *  '/portadas' reúne los prototipos de portada para compararlos, y '/portadas/a'… abre cada uno.
 *  '/acceso' es entrar con correo y contraseña; '/acceso/recuperar' pide el enlace para crear una contraseña nueva y
 *  '/acceso/restablecer' es donde abre ese enlace (la API arma la dirección: RESET_PATH en passwordReset.lib.ts). Las
 *  tres viven en routes/access/, porque comparten el marco. Las pantallas con sesión cuelgan del marco del portal (PortalLayout),
 *  que sin sesión manda a '/acceso': hoy, '/en-vivo', el panel en vivo, con el muro de alertas dentro, '/reportes',
 *  el reporte semanal e intersemanal, '/reportes-turno', los informes diarios de cada turno, y '/analitica', la analítica
 *  de las rotaciones. '/inicio' y '/muro' (donde estaba el muro antes del panel) llevan al panel.
 *  Cada pantalla nueva va en routes/<nombre>/ con su <nombre>.controller.tsx, y se registra aquí. La última, '*',
 *  recoge lo que no existe.
 *
 *  TODAS las rutas se cargan aparte (lazy, con las funciones de routeModules.ts): la carga inicial trae solo lo común,
 *  y cada pantalla su código al abrirse. Las portadas traen además Three.js, que pesa más que todo lo demás junto.
 *  - En la primera carga, el router espera el código de la ruta (y el de su marco, en paralelo) enseñando su
 *    hydrateFallbackElement (RouteFallbacks.tsx). Basta con ponerlo en la ruta de arriba: el del marco tapa también a
 *    sus pantallas.
 *  - Una pantalla nueva se registra con page(loadX) y su loadX en routeModules.ts.
 *  - Si una pestaña abierta antes de un despliegue pide un paquete que ya no existe, la página se recarga sola una
 *    vez (fresh, en routeModules.ts) en vez de enseñar «Failed to fetch dynamically imported module».
 */

// pendingHref = «a dónde se está yendo» (la navegación en curso), o null en la primera carga, que ya es la dirección
// de la barra. Se lee al fallar una carga, cuando `router` ya existe
const pendingHref = () => {
  const next = router.state.navigation.location
  return next ? `${next.pathname}${next.search}${next.hash}` : null
}

// page = «la ruta que exporta su pantalla por defecto», cargada aparte. Con fresh: si el despliegue nuevo ya no tiene
// su paquete (la pestaña venía de antes), la página se carga de nuevo en la dirección a la que se iba, con la versión
// nueva
const page = (load: () => Promise<{ default: ComponentType }>) => {
  const loadFresh = fresh(load, pendingHref)
  return async () => ({ Component: (await loadFresh()).default })
}
const loadLandingFresh = fresh(loadLanding, pendingHref)

export const router = createBrowserRouter([
  {
    path: '/',
    lazy: async () => ({ Component: (await loadLandingFresh()).RootLanding }),
    hydrateFallbackElement: <LandingFallback />,
  },
  {
    path: '/portadas/:variant?',
    lazy: page(loadLanding),
    hydrateFallbackElement: <LandingFallback />,
  },
  { path: '/acceso', lazy: page(loadAccess), hydrateFallbackElement: <AccessFallback /> },
  { path: '/acceso/recuperar', lazy: page(loadForgot), hydrateFallbackElement: <AccessFallback /> },
  { path: '/acceso/restablecer', lazy: page(loadReset), hydrateFallbackElement: <AccessFallback /> },
  {
    lazy: page(loadPortalLayout),
    hydrateFallbackElement: <PortalFallback />,
    children: [
      { path: '/en-vivo', lazy: page(loadLivePanel) },
      { path: '/reportes', lazy: page(loadWeeklyReport) },
      { path: '/reportes-turno', lazy: page(loadShiftReports) },
      { path: '/analitica', lazy: page(loadAnalytics) },
      { path: '/muro', element: <Navigate to='/en-vivo' replace /> },
      { path: '/inicio', element: <Navigate to='/en-vivo' replace /> },
    ],
  },
  {
    lazy: page(loadAppLayout),
    hydrateFallbackElement: <PageFallback />,
    children: [{ path: '*', lazy: page(loadNotFound) }],
  },
])
