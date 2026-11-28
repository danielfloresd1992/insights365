import { http } from '@/libs/http'

/*  LOS AVISOS PUSH CONTRA LA API (api_jarvis365, apiServises/push)
 *
 *  Para que lleguen avisos con insights365 cerrado, el navegador se suscribe al servicio de push de su fabricante con
 *  la clave pública del servidor (GET /push/key) y la API guarda esa suscripción a nombre de quien tiene la sesión
 *  (POST /push/subscriptions). Al apagar los avisos o al cerrar sesión se borra (POST /push/subscriptions/remove).
 *  Qué se avisa y a quién lo decide la API: las demoras e incidencias de los locales asignados a cada cliente.
 */

// PUSH_APP = «de qué app es la suscripción»: la API solo manda a cada app sus avisos
const PUSH_APP = 'insights365'

// getPushKey = «la clave pública VAPID del servidor»; null si el servidor no tiene claves (no hay push)
export async function getPushKey(): Promise<string | null> {
  const response = await http.get<{ key?: string | null }>('/push/key')
  return typeof response.data?.key === 'string' && response.data.key ? response.data.key : null
}

// savePushSubscription = «este navegador recibe los avisos de quien tiene la sesión, en ese idioma»
export async function savePushSubscription(subscription: PushSubscriptionJSON, lang: 'es' | 'en'): Promise<void> {
  await http.post('/push/subscriptions', { app: PUSH_APP, lang, subscription })
}

// removePushSubscription = «este navegador deja de recibir avisos»
export async function removePushSubscription(endpoint: string): Promise<void> {
  await http.post('/push/subscriptions/remove', { endpoint })
}
