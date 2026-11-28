import { isDesktop, isMobile, isSafari } from 'react-device-detect'

/*  EN QUÉ EQUIPO SE ESTÁ (react-device-detect, por el user agent)
 *
 *  Lo que solo tiene sentido en un computador (crear el PDF de un informe) se carga con lazy solo si DESKTOP; en el
 *  teléfono y la tableta ni se descarga. Es el equipo, no el ancho de la ventana: un computador con la ventana estrecha
 *  sigue siendo un computador.
 *  - isDesktop sale verdadero también en el iPad con iPadOS 13 o más (se presenta como un Mac); isMobile lo detecta
 *    (getIPad13) y por eso se descarta aquí.
 */

// DESKTOP = «un computador»: ni teléfono, ni tableta, ni iPad que se hace pasar por Mac
export const DESKTOP = isDesktop && !isMobile

// SAFARI = «el navegador es Safari»: html-to-image necesita ahí una pasada de calentamiento (ver routes/shiftReports/pdf)
export const SAFARI = isSafari
