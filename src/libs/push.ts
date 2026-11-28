import { getPushKey, removePushSubscription, savePushSubscription } from '@/ajax/push.ajax'
import { notificationSupport, notificationWorker } from './notifications'

/*  LOS AVISOS PUSH: que lleguen con insights365 cerrado
 *
 *  Con los avisos encendidos y el permiso dado, el navegador se suscribe al servicio de push de su fabricante con la
 *  clave pública de la API y le pasa la suscripción a la API (ajax/push.ajax). Desde ahí, cuando una demora o una
 *  incidencia de un local asignado queda validada y enviada al grupo, la API la manda por push y el service worker
 *  (public/sw.js) la enseña como aviso del sistema: con la pestaña cerrada, el navegador minimizado o el móvil
 *  bloqueado (en iPhone, solo desde la app de la pantalla de inicio).
 *
 *  enablePush se puede llamar cada vez que se abre el portal: si ya está suscrito, solo vuelve a decirle a la API de
 *  quién es (otra persona pudo entrar en este navegador) y en qué idioma. disablePush la borra en la API y en el
 *  navegador; se llama al apagar los avisos y al cerrar sesión (antes de cerrarla: la API la borra con la sesión).
 */

// PushState = «cómo quedó»: on (suscrito), no-server (la API no tiene claves), unsupported (el navegador no tiene
// push o falta el permiso)
export type PushState = 'on' | 'no-server' | 'unsupported'

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window
}

// keyBytes = «la clave pública (base64url) como bytes», lo que pide pushManager.subscribe
function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const base64 = (key + '='.repeat((4 - (key.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = window.atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index)
  return bytes
}

// sameKey = «la suscripción es con esta clave»: si el servidor cambió de claves, la vieja ya no sirve
function sameKey(subscription: PushSubscription, key: Uint8Array): boolean {
  const current = subscription.options?.applicationServerKey
  if (!current) return true
  const bytes = new Uint8Array(current)
  return bytes.length === key.length && bytes.every((value, index) => value === key[index])
}

export async function enablePush(lang: 'es' | 'en'): Promise<PushState> {
  if (!pushSupported() || notificationSupport() !== 'ready') return 'unsupported'
  const worker = await notificationWorker()
  if (!worker) return 'unsupported'
  const key = await getPushKey()
  if (!key) return 'no-server'
  const bytes = keyBytes(key)
  let subscription = await worker.pushManager.getSubscription()
  if (subscription && !sameKey(subscription, bytes)) {
    await subscription.unsubscribe().catch(() => false)
    subscription = null
  }
  subscription ??= await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes })
  await savePushSubscription(subscription.toJSON(), lang)
  return 'on'
}

export async function disablePush(): Promise<void> {
  if (!pushSupported()) return
  const worker = await navigator.serviceWorker.getRegistration()
  const subscription = await worker?.pushManager.getSubscription()
  if (!subscription) return
  await removePushSubscription(subscription.endpoint).catch(() => {})
  await subscription.unsubscribe().catch(() => false)
}
