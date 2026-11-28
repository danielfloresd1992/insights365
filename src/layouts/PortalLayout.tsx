import { useEffect, useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { logout } from '@/ajax/user.ajax'
import { loadLivePanel, loadShiftReports, loadWeeklyReport, preloadWhenIdle } from '@/app/routeModules'
import Inbox from '@/components/Inbox/Inbox'
import { disablePush } from '@/libs/push'
import { stopSpeaking } from '@/libs/speech'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { signedOut } from '@/store/slices/session.slice'
import PortalHeader from './assets/PortalHeader'
import RouteProgress from './assets/RouteProgress'
import { useEstablishmentsRefresh } from './hook/useEstablishmentsRefresh'
import { usePortalDocument } from './hook/usePortalDocument'
import { usePushSync } from './hook/usePushSync'
import { useSessionCheck } from './hook/useSessionCheck'

/*  EL MARCO DEL PORTAL CON SESIÓN (/en-vivo y lo que venga)
 *
 *  Antes de enseñar nada pregunta si hay sesión. Sin ella, manda a /acceso y apunta a dónde volver. Con ella, pinta la
 *  barra del portal, fija arriba, y debajo la pantalla de la ruta, con el hueco de la barra (64 px en el móvil, 72 en
 *  escritorio). Mientras está abierto pone en el documento el tema y el idioma elegidos (usePortalDocument) y, con
 *  los avisos encendidos, deja este navegador suscrito a los avisos push (usePushSync): las demoras e incidencias de
 *  los locales asignados llegan como aviso del sistema aunque el portal esté cerrado.
 *  Cerrar sesión calla la voz, borra la suscripción push de este navegador (si no, seguiría recibiendo los avisos de
 *  quien salió), cierra la sesión en la API y vuelve a /acceso.
 *  Cada pantalla se carga aparte (app/routeModules.ts): con la sesión ya comprobada, las otras pantallas del portal se
 *  piden cuando el navegador está libre, para que ir a ellas sea inmediato; si aún no han llegado, corre arriba la
 *  barra de carga (RouteProgress).
 *  Abajo a la derecha, en todas las pantallas, la campana flotante con la bandeja de alertas (components/Inbox).
 */

// PORTAL_STYLE = «el anillo del foco en la tinta del tema, claro u oscuro» (lo leen los botones landing-*)
const PORTAL_STYLE = { '--focus-ring': 'var(--color-portal-ink)' } as CSSProperties

export default function PortalLayout() {
  const { status, user } = useSessionCheck()
  const theme = useAppSelector(state => state.preferences.theme)
  const { t, i18n } = useTranslation()
  usePortalDocument(theme, i18n.resolvedLanguage === 'en' ? 'en' : 'es')
  const notificationsOn = useAppSelector(state => state.preferences.notifications.on)
  const signedIn = status === 'signedIn'
  usePushSync(signedIn, notificationsOn, i18n.resolvedLanguage === 'en' ? 'en' : 'es')
  // Lo que un administrador asigne o quite vale sin recargar
  useEstablishmentsRefresh(signedIn)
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
    // La suscripción push se borra con la sesión todavía abierta: la API solo deja borrar la de quien llama
    disablePush()
      .catch(() => {})
      .then(() => logout())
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
      <Inbox />
    </div>
  )
}
