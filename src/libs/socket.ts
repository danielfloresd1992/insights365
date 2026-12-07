import { io, type Socket } from 'socket.io-client'

/*  EL SOCKET DE LA API (socket.io)
 *
 *  La API de Jarvis365 monta su socket.io en el mismo servidor y puerto que la API, en la ruta de siempre (/socket.io).
 *  La dirección se carga aquí: la de VITE_SOCKET_URL en .env, o DEFAULT_SOCKET_URL si .env no la trae.
 *
 *  Se crea sin conectar (autoConnect: false): importar este archivo no abre nada. Quien lo use llama a
 *  socket.connect() cuando haga falta, y socket.disconnect() al cerrar sesión.
 *  Sin withCredentials: el socket.io de la API acepta cualquier origen ("*"), y con "*" el navegador no deja mandar
 *  cookies; la sesión no viaja por aquí. Por eso el socket va directo a la API y no por el dominio del portal, como
 *  las peticiones (libs/http.ts): no tiene cookie que Safari pueda bloquear, y Netlify no reenvía sockets.
 */

// DEFAULT_SOCKET_URL = «el socket de Jarvis365 cuando .env no dice otro»: el dominio público de la API, por el 443
const DEFAULT_SOCKET_URL = 'wss://amazona365.ddns.net'

// SOCKET_URL = «a dónde se conecta el socket»
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL?.trim() || DEFAULT_SOCKET_URL

export const socket: Socket = io(SOCKET_URL, {
  autoConnect: false,
})
