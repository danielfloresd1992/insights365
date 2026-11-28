import { useEffect } from 'react'
import { unlockAlertSound } from '@/libs/notifications'
import { disablePush, enablePush } from '@/libs/push'

/*  LOS AVISOS PUSH AL DÍA CON LAS PREFERENCIAS (mientras el portal está abierto)
 *
 *  Con sesión y los avisos encendidos, este navegador queda suscrito a nombre de quien entra y en su idioma
 *  (libs/push: enablePush, que no hace nada si ya lo estaba salvo decírselo a la API). Con los avisos apagados, se
 *  borra. Sin sesión todavía (comprobándola) no toca nada: apagar ahí borraría la suscripción en cada recarga.
 *  Lo que llega por push lo enseña el service worker (public/sw.js) aunque el portal esté cerrado.
 *
 *  El sonido de la página (cuando llega una alerta con el portal abierto, components/Inbox) se despierta con el
 *  primer clic, toque o tecla: los navegadores no dejan sonar antes.
 *
 *  @param signedIn  hay sesión
 *  @param on        los avisos están encendidos en las preferencias
 *  @param lang      el idioma del portal, el de los avisos
 */
export function usePushSync(signedIn: boolean, on: boolean, lang: 'es' | 'en') {
  useEffect(() => {
    if (!signedIn) return
    if (!on) {
      void disablePush()
      return
    }
    enablePush(lang).catch(error => console.warn('[push] no se pudo suscribir este navegador:', error))
  }, [signedIn, on, lang])

  useEffect(() => {
    const unlockEvents = ['click', 'touchend', 'keydown'] as const
    unlockEvents.forEach(event => window.addEventListener(event, unlockAlertSound, { passive: true }))
    return () => unlockEvents.forEach(event => window.removeEventListener(event, unlockAlertSound))
  }, [])
}
