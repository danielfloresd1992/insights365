import { http } from '@/libs/http'

/*  LA BANDEJA DE LA CAMPANA CONTRA LA API (api_jarvis365, apiServises/notification, canal 'insights')
 *
 *  Lo que se avisa de los locales que quien entra tiene asignados, ya repartido por la API:
 *  - las alertas de DEMORAS e INCIDENCIAS, cuando cada una queda validada y enviada al grupo (noveltie/insightsAlert.lib.js);
 *  - los REPORTES nuevos, cuando reportes365 genera por primera vez el PDF del informe de un turno
 *    (documentsAndAnalytics/reportCompleted.lib.js).
 *  Lo leído se guarda en la API, por persona: marcar en el teléfono vale también en el computador.
 *
 *  GET  /notifications?channel=insights&limit=        las últimas, con `read`
 *  GET  /notifications/unread-count?channel=insights  cuántas faltan por leer
 *  POST /notifications/:id/read                       una, leída
 *  POST /notifications/read-all?channel=insights      todas, leídas
 */

const CHANNEL = { channel: 'insights' }

// AlertCategory = «las dos categorías que se avisan»: demoras e incidencias
export type AlertCategory = 'delay' | 'incident'

// InboxMeta = «lo que la API copia de la alerta o del informe para pintarlo (y abrirlo) sin volver a pedirlo»
export type InboxMeta = {
  noveltyId?: string | null
  establishment: string | null
  place: string | null
  category?: AlertCategory | string | null
  title?: string | null
  table?: string | null
  image: string | null
  // description = «el texto que se mandó al grupo» (con las marcas de WhatsApp: *negrita*, _cursiva_)
  description?: string | null
  // De un reporte nuevo: su id, su día (AAAA-MM-DD) y su turno (day, night o all)
  documentId?: string | null
  date?: string | null
  shift?: string | null
}

// ALERT_TYPE = «el tipo de aviso de una alerta»; REPORT_TYPE = «el de un reporte nuevo». La campana solo enseña estos
// (INBOX_TYPES): una API sin el canal 'insights' (la de antes de los avisos push) devuelve la bandeja del equipo, con
// avisos de horarios o de alertas del catálogo
export const ALERT_TYPE = 'novelty.alert'
export const REPORT_TYPE = 'report.completed'
export const INBOX_TYPES: readonly string[] = [ALERT_TYPE, REPORT_TYPE]

// InboxNotification = «un aviso de la campana»: su tipo, su texto ya escrito en los dos idiomas, cuándo, si está leído
// y su meta
export type InboxNotification = {
  _id: string
  type?: string
  createdAt: string
  read: boolean
  i18n: { es?: { title?: string; body?: string }; en?: { title?: string; body?: string } }
  meta: InboxMeta | null
}

// INBOX_LIMIT = «cuántos avisos trae la campana»
export const INBOX_LIMIT = 30

export async function getInbox(): Promise<InboxNotification[]> {
  const response = await http.get<{ notifications?: InboxNotification[] }>('/notifications', { params: { ...CHANNEL, limit: INBOX_LIMIT } })
  return Array.isArray(response.data?.notifications) ? response.data.notifications : []
}

export async function getUnreadCount(): Promise<number> {
  const response = await http.get<{ unread?: number }>('/notifications/unread-count', { params: CHANNEL })
  return Number(response.data?.unread) || 0
}

export async function markInboxRead(id: string): Promise<void> {
  await http.post(`/notifications/${id}/read`)
}

export async function markInboxAllRead(): Promise<void> {
  await http.post('/notifications/read-all', CHANNEL, { params: CHANNEL })
}
