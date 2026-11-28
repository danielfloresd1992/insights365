import { useTranslation } from 'react-i18next'
import { useNavigation } from 'react-router'

/*  LA BARRA DE CARGA DE ARRIBA, MIENTRAS LLEGA EL CÓDIGO DE LA PANTALLA A LA QUE SE VA
 *
 *  Las pantallas se cargan aparte (app/routeModules.ts): al pulsar un enlace del portal, la de antes sigue a la vista
 *  hasta que llega la nueva. Esta franja verde corre sobre la barra del portal mientras tanto. Sale con 150 ms de
 *  retraso (route-progress en index.css), así que una carga rápida, o un cambio de filtro en la dirección, no parpadea.
 */
export default function RouteProgress() {
  const { t } = useTranslation()
  if (useNavigation().state !== 'loading') return null
  return (
    <div role='progressbar' aria-label={t('portal.loadingPage')} className='pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] overflow-hidden'>
      <div className='route-progress h-full w-2/5 rounded-full bg-[#29c50c]' />
    </div>
  )
}
