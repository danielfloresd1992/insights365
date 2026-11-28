import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { logout } from '@/ajax/user.ajax'
import { loadLivePanel, loadShiftReports, loadWeeklyReport, preloadWhenIdle } from '@/app/routeModules'
import { stopSpeaking } from '@/libs/speech'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { signedOut } from '@/store/slices/session.slice'
import PortalHeader from './assets/PortalHeader'
import RouteProgress from './assets/RouteProgress'
import { useAlertNotifications } from './hook/useAlertNotifications'
import { useEstablishmentsRefresh } from './hook/useEstablishmentsRefresh'
import { usePortalDocument } from './hook/usePortalDocument'
import { useSessionCheck } from './hook/useSessionCheck'

/*  EL MARCO DEL PORTAL CON SESIÓN (/en-vivo y lo que venga)
 *
 *  Antes de enseñar nada pregunta si hay sesión. Sin ella, manda a /acceso y apunta a dónde volver. Con ella, pinta la
 *  barra del portal, fija arriba, y debajo la pantalla de la ruta, con el hueco de la barra (64 px en el móvil, 72 en
 *  escritorio). Mientras está abierto pone en el documento el tema y el idioma elegidos (usePortalDocument) y avisa
 *  con un aviso del sistema de cada alerta nueva que llega por el socket (useAlertNotifications), en cualquier ruta.
 *  Cerrar sesión calla la voz, la cierra en la API y vuelve a /acceso.
 *  Cada pantalla se carga aparte (app/routeModules.ts): con la sesión ya comprobada, las otras pantallas del portal se
 *  piden cuando el navegador está libre, para que ir a ellas sea inmediato; si aún no han llegado, corre arriba la
 *  barra de carga (RouteProgress).
 */

// PORTAL_STYLE = «el anillo del foco en la tinta del tema, claro u oscuro» (lo leen los botones landing-*)
const PORTAL_STYLE = { '--focus-ring': 'var(--color-portal-ink)' } as CSSProperties

export default function PortalLayout() {
  const { status, user } = useSessionCheck()
  const theme = useAppSelector(state => state.preferences.theme)
  const { t, i18n } = useTranslation()
  usePortalDocument(theme, i18n.resolvedLanguage === 'en' ? 'en' : 'es')
  const establishmentItems = useAppSelector(state => state.establishments.items)
  const establishmentIds = useMemo(() => establishmentItems.map(establishment => establishment._id), [establishmentItems])
  const notificationsOn = useAppSelector(state => state.preferences.notifications.on)
  useAlertNotifications(establishmentIds, notificationsOn && status === 'signedIn')
  // Lo que un administrador asigne o quite vale sin recargar
  useEstablishmentsRefresh(status === 'signedIn')
  const signedIn = status === 'signedIn'
  useEffect(() => (signedIn ? preloadWhenIdle(loadLivePanel, loadWeeklyReport, loadShiftReports) : undefined), [signedIn])
  const location = useLocation()
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const [signingOut, setSigningOut] = useState(false)

  if (status === 'signedOut') {
    return <Navigate to={`/acceso?volver=${encodeURIComponent(location.pathname)}`} replace />
  }

  if (status === 'unknown' || !user) {
    return (
      <div className='grid min-h-dvh place-items-center bg-portal-page font-plex text-portal-muted' role='status'>
        {t('portal.checkingSession')}
      </div>
    )
  }

  const onSignOut = () => {
    setSigningOut(true)
    stopSpeaking()
    logout()
      .catch(() => {
        // Si la API no contesta, la sesión se da por cerrada aquí igualmente
      })
      .finally(() => {
        dispatch(signedOut())
        navigate('/acceso', { replace: true })
      })
  }

  return (
    <div className='min-h-dvh bg-portal-page font-plex text-portal-ink transition-colors' style={PORTAL_STYLE}>
      <RouteProgress />
      <PortalHeader userName={user.name} onSignOut={onSignOut} signingOut={signingOut} />
      <main id='contenido' className='pt-16 md:pt-[72px]'>
        <Outlet />
      </main>
    </div>
  )
}
