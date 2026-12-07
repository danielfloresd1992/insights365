import axios from 'axios'

/*  EL CLIENTE HTTP DE LA API
 *
 *  Una sola instancia de axios para todo el portal. Las peticiones de cada recurso van en ajax/, una función por
 *  endpoint, sobre esta instancia. La sesión es una cookie de express-session que pone la API al entrar
 *  (withCredentials: el navegador la guarda y la manda de vuelta en cada petición).
 *
 *  LA API, POR EL DOMINIO DEL PORTAL: Safari (Mac, iPhone, iPad) bloquea las cookies de otro dominio, así que si el
 *  portal le hablara a la API en amazona365.ddns.net, la cookie de sesión no se guardaría y nadie podría entrar desde
 *  Safari (Chrome sí las deja, por eso no se notaba). Por eso, por defecto, el portal pide la API a su propio dominio,
 *  en /api_jarvis/v1/, y quien la reenvía a la API de verdad es el servidor del portal:
 *  - publicado, Netlify (public/_redirects);
 *  - en desarrollo y en `npm run preview`, Vite (server.proxy y preview.proxy en vite.config.ts).
 *  Para el navegador la API es entonces del mismo dominio, y la cookie, propia.
 *
 *  VITE_API_URL en .env la cambia por otra dirección (la API de este equipo en la LAN, por ejemplo). Una dirección
 *  de otro dominio vuelve a dejar la cookie como de terceros: en Chrome funciona, en Safari no se puede entrar.
 */

// DEFAULT_API_URL = «la API cuando .env no dice otra»: la ruta del propio portal que su servidor reenvía a la API
const DEFAULT_API_URL = '/api_jarvis/v1/'

// API_URL = «la dirección base de todas las peticiones», siempre completa: una ruta relativa se completa con el dominio
// del portal, porque libs/videoUrl la usa de base de new URL, que no acepta una relativa
export const API_URL = new URL(import.meta.env.VITE_API_URL?.trim() || DEFAULT_API_URL, window.location.origin).toString()

// REQUEST_TIMEOUT_MS = «cuánto se espera a la API antes de dar la petición por fallida»
const REQUEST_TIMEOUT_MS = 20_000

export const http = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  timeout: REQUEST_TIMEOUT_MS,
})
