import { useTranslation } from 'react-i18next'
import { usePortalDocument } from '@/layouts/hook/usePortalDocument'
import { useAppSelector } from '@/store/hooks'

/*  LO QUE SE VE MIENTRAS LLEGA EL CÓDIGO DE UNA RUTA EN LA PRIMERA CARGA (hydrateFallbackElement del router)
 *
 *  Cada uno pinta el fondo de la pantalla que viene, para que no haya destello al cambiar: la portada en blanco, /acceso
 *  partido en marfil y tinta, y el portal con su tema y su idioma ya puestos en el documento y el mismo «Comprobando la
 *  sesión…» que enseña el marco del portal justo después. Al navegar ya dentro de la app no se usan: la pantalla de
 *  antes sigue a la vista y arriba corre la barra de carga del portal (RouteProgress).
 */

export function LandingFallback() {
  return <div className='min-h-dvh bg-white' aria-busy='true' />
}

// El mismo fondo que pinta /acceso mientras comprueba la sesión (access.controller)
export function AccessFallback() {
  return <div className='min-h-dvh bg-[#2f2a1e] lg:bg-[linear-gradient(to_right,#fbf8f0_50%,#2f2a1e_50%)]' aria-busy='true' />
}

export function PortalFallback() {
  const theme = useAppSelector(state => state.preferences.theme)
  const { t, i18n } = useTranslation()
  usePortalDocument(theme, i18n.resolvedLanguage === 'en' ? 'en' : 'es')
  return (
    <div className='grid min-h-dvh place-items-center bg-portal-page font-plex text-portal-muted' role='status' aria-busy='true'>
      {t('portal.checkingSession')}
    </div>
  )
}

export function PageFallback() {
  return <div className='min-h-dvh bg-surface' aria-busy='true' />
}
