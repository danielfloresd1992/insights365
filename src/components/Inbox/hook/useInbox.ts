import { useEffect, useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import { INBOX_TYPES, getInbox, getUnreadCount, markInboxAllRead, markInboxRead, type InboxNotification } from '@/ajax/inbox.ajax'
import { socket } from '@/libs/socket'

/*  LA BANDEJA DE LA CAMPANA: las demoras, las incidencias y los reportes nuevos de los locales de quien entra
 *
 *  La reparte la API (canal 'insights', ajax/inbox.ajax): cuando una demora o una incidencia queda validada y enviada
 *  al grupo, se la guarda a cada cliente que ve ese local y se la manda por push. Aquí solo se lee y se marca leída;
 *  lo leído vive en la API, así que vale en todos los dispositivos de la persona.
 *
 *  Se vuelve a pedir:
 *  - cuando el service worker recibe un push con el portal abierto (mensaje 'insights:push', public/sw.js);
 *  - cuando el socket trae una ('insights:notification', a la sala de esta persona: 'join-user' al conectar);
 *  - cada POLL_MS con la pestaña delante, y al volver a ella, por si las dos cosas anteriores fallan.
 *  Las que llegan y no estaban, sin leer, se pasan a `onFresh` (la tarjeta que asoma y el sonido).
 *
 *  Solo cuentan los avisos de alertas y de reportes (INBOX_TYPES): una API sin el canal 'insights' devuelve la bandeja
 *  del equipo y su cuenta de no leídos. Si la lista trae algo que no es de esos tipos, la API es esa: no se le cree la
 *  cuenta y se cuentan las no leídas de la lista.
 */

// POLL_MS = «cada cuánto se mira la bandeja aunque no avise nadie»
const POLL_MS = 30_000
// SOCKET_EVENT = «el evento de socket de la campana de insights365» (INSIGHTS_EVENT en la API)
const SOCKET_EVENT = 'insights:notification'
// PUSH_MESSAGE = «el mensaje del service worker al recibir un push»
const PUSH_MESSAGE = 'insights:push'

export type InboxStatus = 'loading' | 'ready' | 'failed'

const NONE: InboxNotification[] = []

export function useInbox(userId: string, onFresh: (items: InboxNotification[]) => void, onUnauthorized: () => void) {
  const [items, setItems] = useState<InboxNotification[]>(NONE)
  const [unreadCount, setUnreadCount] = useState(0)
  const [status, setStatus] = useState<InboxStatus>('loading')
  const [attempt, setAttempt] = useState(0)
  const onFreshRef = useRef(onFresh)
  const unauthorizedRef = useRef(onUnauthorized)

  useEffect(() => {
    onFreshRef.current = onFresh
    unauthorizedRef.current = onUnauthorized
  }, [onFresh, onUnauthorized])

  useEffect(() => {
    let cancelled = false
    // known = «los avisos que ya se han visto llegar»; null hasta la primera carga (que no cuenta como nueva)
    let known: Set<string> | null = null

    const fetchInbox = () => {
      Promise.all([getInbox(), getUnreadCount()])
        .then(([list, unread]) => {
          if (cancelled) return
          const alerts = list.filter(item => INBOX_TYPES.includes(item.type ?? ''))
          if (known) {
            const fresh = alerts.filter(item => !known?.has(item._id) && !item.read)
            if (fresh.length > 0) onFreshRef.current(fresh)
          }
          known = new Set([...(known ?? []), ...alerts.map(item => item._id)])
          setItems(alerts)
          setUnreadCount(alerts.length === list.length ? unread : alerts.filter(item => !item.read).length)
          setStatus('ready')
        })
        .catch(error => {
          if (cancelled) return
          if (isAxiosError(error) && error.response?.status === 401) unauthorizedRef.current()
          else if (!known) setStatus('failed')
        })
    }
    const onVisible = () => {
      if (!document.hidden) fetchInbox()
    }
    const onWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type === PUSH_MESSAGE) fetchInbox()
    }
    // La sala de esta persona en el socket: ahí manda la API sus avisos (y al reconectar hay que volver a entrar)
    const join = () => socket.emit('join-user', { userId })

    fetchInbox()
    const timer = window.setInterval(() => {
      if (!document.hidden) fetchInbox()
    }, POLL_MS)
    document.addEventListener('visibilitychange', onVisible)
    navigator.serviceWorker?.addEventListener('message', onWorkerMessage)
    socket.on(SOCKET_EVENT, fetchInbox)
    socket.on('connect', join)
    if (socket.connected) join()
    else socket.connect()
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      navigator.serviceWorker?.removeEventListener('message', onWorkerMessage)
      socket.off(SOCKET_EVENT, fetchInbox)
      socket.off('connect', join)
      // Al cerrar sesión, el socket sigue vivo: fuera de la sala, o recibiría lo de esta persona
      socket.emit('leave-user', { userId })
    }
  }, [userId, attempt])

  return {
    items,
    status,
    unreadCount,
    // markRead = «esa, leída»: se pinta al momento y se guarda en la API
    markRead: (id: string) => {
      const target = items.find(item => item._id === id)
      if (!target || target.read) return
      setItems(current => current.map(item => (item._id === id ? { ...item, read: true } : item)))
      setUnreadCount(count => Math.max(0, count - 1))
      markInboxRead(id).catch(() => {})
    },
    // markAllRead = «todas, leídas»
    markAllRead: () => {
      setItems(current => current.map(item => (item.read ? item : { ...item, read: true })))
      setUnreadCount(0)
      markInboxAllRead().catch(() => {})
    },
    retry: () => {
      setStatus('loading')
      setAttempt(value => value + 1)
    },
  }
}
