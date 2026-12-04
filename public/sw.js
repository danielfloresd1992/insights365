/*  EL SERVICE WORKER DE insights365: los avisos push (src/libs/push.ts)
 *
 *  No guarda nada en caché ni toca las peticiones: el portal sigue cargando como siempre.
 *  - push: la API manda cada demora o incidencia de un local asignado (api_jarvis365, notification/strategies/
 *    alert.strategies.js) y cada reporte nuevo (report.strategies.js). Se enseña como aviso del sistema aunque el
 *    portal esté cerrado: «Demora · Francisca Davie», «Demora en limpieza de mesa · Mesa 22»; o «Nuevo reporte ·
 *    Francisca Davie», «Turno nocturno · sábado, 28 de noviembre de 2026». El `tag` es el de la alerta o el informe: si
 *    vuelve a llegar, reemplaza al anterior. Si hay ventanas del portal abiertas, además se les pasa el aviso
 *    ('insights:push'): la campana lo suma, suena y asoma su tarjeta (components/Inbox).
 *  - notificationclick: vuelve a la ventana abierta del portal y la lleva a donde dice el aviso (el panel en vivo, o el
 *    informe en /reportes-turno); si no hay ninguna abierta, la abre.
 */

const ICON = '/icons/icon-192.png'
const BADGE = '/icons/badge-96.png'

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

self.addEventListener('push', event => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'insights365'
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, {
        body: data.body || '',
        tag: data.tag || undefined,
        renotify: Boolean(data.tag),
        icon: ICON,
        badge: BADGE,
        timestamp: data.createdAt ? Date.parse(data.createdAt) : Date.now(),
        data: { url: data.url || '/en-vivo', id: data.id || null },
      })
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      windows.forEach(client => client.postMessage({ type: 'insights:push', notification: data }))
    })(),
  )
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const target = new URL(event.notification.data?.url || '/en-vivo', self.location.origin)
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const open = windows.find(client => new URL(client.url).origin === target.origin)
      if (!open) {
        await self.clients.openWindow(target.href)
        return
      }
      await open.focus()
      // Se compara también la consulta: un reporte nuevo lleva a /reportes-turno con su local, su día y su informe, y
      // la ventana puede estar ya en /reportes-turno mirando otro
      const here = new URL(open.url)
      if ((here.pathname !== target.pathname || here.search !== target.search) && 'navigate' in open) await open.navigate(target.href).catch(() => {})
    })(),
  )
})
