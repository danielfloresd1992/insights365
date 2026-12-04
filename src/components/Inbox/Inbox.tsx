import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { REPORT_TYPE, type InboxNotification } from '@/ajax/inbox.ajax'
import { getFloorPlans, getOpenRotations } from '@/ajax/tables.ajax'
import { useNow } from '@/components/AlertWall/hook/useNow'
import { PathIcon } from '@/components/PortalIcons'
import { isTable, stateOf, tableKey } from '@/components/TablesViewer/hook/tableActivity'
import { useDismiss } from '@/layouts/hook/useDismiss'
import { imageUrl } from '@/libs/imageUrl'
import { playAlertSound } from '@/libs/notifications'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { alertFocused } from '@/store/slices/alertFocus.slice'
import { signedOut } from '@/store/slices/session.slice'
import { inboxKindOf } from './alertKinds'
import AlertModal from './assets/AlertModal'
import { useInbox } from './hook/useInbox'

/*  LA CAMPANA FLOTANTE (propuesta B de «Campana de notificaciones», elegida por el usuario)
 *
 *  Un botón ámbar grande abajo a la derecha, encima de todo, en todas las pantallas del portal (lo monta PortalLayout).
 *  Avisa de las DEMORAS, las INCIDENCIAS y los REPORTES nuevos de los locales asignados a quien entra (lo decide la API:
 *  hook/useInbox), cada uno con el nombre de su local. Lleva el número de avisos sin leer y, mientras haya alguno, se balancea y lanza un
 *  anillo. Cuando llega uno con el portal abierto, suena y asoma encima una tarjeta con él durante TOAST_MS, con «Ver».
 *  Con el portal cerrado los trae el push (public/sw.js), como aviso del sistema.
 *  Al pulsar la campana se abre la caja encima, como un chat: «Nuevas» y «Antes», «Sin leer» para filtrar y «Marcar
 *  leídas». En el teléfono la caja es una hoja que sube desde abajo, con fondo oscurecido.
 *  Abrir un aviso lo marca leído (en la API: vale en todos los dispositivos) y lo enseña (openItem):
 *  - un reporte nuevo: lleva a ese informe, en su día y turno, en «Reportes por turno» (/reportes-turno);
 *  - una alerta cuya mesa está en el croquis del local y sigue ocupada, en el croquis: lleva al panel en vivo, el visor
 *    de mesas elige el local, marca la mesa y pone a su lado un recuadro con la foto principal (store/slices/alertFocus);
 *  - cualquier otra alerta (ya se fue, no está en el croquis o no se pudo saber), en un modal con la foto y la
 *    descripción (assets/AlertModal).
 */

// reportPathOf = «dónde se abre el informe de un aviso de reporte nuevo»: su local, su mes, su día y él mismo (lo mismo
// que reportPath en la API)
function reportPathOf(item: InboxNotification) {
  const meta = item.meta
  const params = new URLSearchParams()
  if (meta?.establishment) params.set('local', meta.establishment)
  if (meta?.date && /^\d{4}-\d{2}-\d{2}$/.test(meta.date)) {
    params.set('mes', meta.date.slice(0, 7))
    params.set('dia', meta.date)
  }
  if (meta?.documentId) params.set('informe', meta.documentId)
  return `/reportes-turno?${params.toString()}`
}

// TOAST_MS = «cuánto se queda a la vista la tarjeta de un aviso nuevo»
const TOAST_MS = 8_000
const BELL = 'M18 16v-5a6 6 0 0 0-12 0v5l-1.5 2h15L18 16ZM10 20a2 2 0 0 0 4 0'
const CLOSE = 'M6 6l12 12M18 6 6 18'
// Los tonos de la campana: ámbar con tinta oscura y el contador en rojo, iguales en claro y en oscuro
const BELL_BG = 'bg-[#f2a20c] text-[#1c1913]'
const BADGE = 'bg-[#d92d20] text-white'

type Toast = { item: InboxNotification; more: number }

// agoOf = «hace 2 min», «hace 3 h» o, si pasó más de un día, «27 nov»
function agoOf(time: number, now: number, locale: string, justNow: string) {
  const minutes = Math.floor((now - time) / 60_000)
  if (minutes < 1) return justNow
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'always', style: 'short' })
  if (minutes < 60) return relative.format(-minutes, 'minute')
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return relative.format(-hours, 'hour')
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(time)
}

export default function Inbox() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage === 'en' ? 'en' : 'es'
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const userId = useAppSelector(state => state.session.user?.id ?? '')
  const now = useNow(30_000)

  const [open, setOpen] = useState(false)
  const [onlyUnread, setOnlyUnread] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  // modal = «el aviso que se enseña en el modal»; opening = «el aviso que se está abriendo» (se mira la mesa)
  const [modal, setModal] = useState<InboxNotification | null>(null)
  const [opening, setOpening] = useState<string | null>(null)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const openRef = useRef(open)
  const panelId = useId()
  const headingId = useId()

  useEffect(() => {
    openRef.current = open
  }, [open])

  // Un aviso nuevo con el portal abierto: suena y, con la caja cerrada, asoma su tarjeta
  const onFresh = useCallback((fresh: InboxNotification[]) => {
    playAlertSound()
    if (!openRef.current) setToast({ item: fresh[0], more: fresh.length - 1 })
  }, [])
  const onUnauthorized = useCallback(() => dispatch(signedOut()), [dispatch])
  const inbox = useInbox(userId, onFresh, onUnauthorized)

  const close = useCallback(() => setOpen(false), [])
  useDismiss(open, close, container, trigger)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), TOAST_MS)
    return () => window.clearTimeout(timer)
  }, [toast])

  // Al abrir, el foco va al título de la caja (quien usa lector de pantalla sabe dónde está)
  useEffect(() => {
    if (open) heading.current?.focus()
  }, [open])

  // Lo que se lee de un aviso: lo copiado de la alerta (meta) o, si no lo trae (un reporte nuevo: «Turno nocturno ·
  // sábado, 28 de noviembre de 2026»), el texto ya escrito por la API
  const kindOf = (item: InboxNotification) => inboxKindOf(item)
  const labelOf = (item: InboxNotification) => t(kindOf(item).labelKey)
  const placeOf = (item: InboxNotification) => item.meta?.place?.trim() || item.i18n?.[locale]?.title || t('alert.noPlace')
  const tableOf = (table: string | null | undefined) => {
    const value = table?.trim()
    if (!value) return null
    return /^\d+$/.test(value) ? t('alert.table', { table: value }) : value
  }
  const whatOf = (item: InboxNotification) =>
    item.meta?.title ? [item.meta.title, tableOf(item.meta.table)].filter(Boolean).join(' · ') : item.i18n?.[locale]?.body || t('alert.fallbackTitle')
  const timeOf = (item: InboxNotification) => Date.parse(item.createdAt) || now

  // tableOccupied = «la mesa del aviso está en el croquis de su local y sigue ocupada»: se pregunta en el momento
  // (el croquis y las rotaciones abiertas del local); si algo falla, no
  const tableOccupied = async (item: InboxNotification) => {
    const establishment = item.meta?.establishment
    const key = tableKey(item.meta?.table)
    if (!establishment || !key) return false
    try {
      const [plans, open] = await Promise.all([getFloorPlans(), getOpenRotations(establishment)])
      const plan = plans.find(entry => entry.establishment === establishment)
      const placed = Boolean(plan?.piezas.some(piece => isTable(piece) && tableKey(piece.label) === key))
      const occupied = open.some(rotation => !rotation.takeOut && tableKey(rotation.tableNumber) === key && stateOf(rotation) === 'ocupada')
      return placed && occupied
    } catch {
      return false
    }
  }

  // openItem = «abre ese aviso»: leído, y el informe (si es un reporte nuevo) o la alerta en el croquis (si su mesa
  // sigue ocupada) o en el modal
  const openItem = async (item: InboxNotification) => {
    if (opening) return
    inbox.markRead(item._id)
    setToast(null)
    if (item.type === REPORT_TYPE) {
      setOpen(false)
      navigate(reportPathOf(item))
      return
    }
    setOpening(item._id)
    const inPlan = await tableOccupied(item)
    setOpening(null)
    if (inPlan && item.meta?.establishment && item.meta.table) {
      dispatch(alertFocused({
        id: item._id,
        establishment: item.meta.establishment,
        table: item.meta.table,
        image: item.meta.image ? imageUrl(item.meta.image) ?? item.meta.image : null,
        category: item.meta.category ?? null,
        title: whatOf(item),
        at: item.createdAt,
      }))
      setOpen(false)
      navigate('/en-vivo')
      return
    }
    setModal(item)
  }

  const unread = inbox.unreadCount
  const shownFresh = inbox.items.filter(item => !item.read)
  const shownOlder = onlyUnread ? [] : inbox.items.filter(item => item.read)

  const icon = (item: InboxNotification, size = 40) => (
    <span aria-hidden='true' style={{ width: size, height: size }} className='grid place-items-center rounded-xl bg-[color-mix(in_srgb,var(--kind)_14%,transparent)] text-[var(--kind)]'>
      <PathIcon d={kindOf(item).icon} size={Math.round(size / 2)} strokeWidth={1.9} />
    </span>
  )
  const kindStyle = (item: InboxNotification) => ({ '--kind': kindOf(item).color }) as CSSProperties

  const row = (item: InboxNotification) => (
    <li key={item._id}>
      <button
        type='button'
        onClick={() => void openItem(item)}
        aria-busy={opening === item._id}
        style={kindStyle(item)}
        className={`grid w-full grid-cols-[40px_minmax(0,1fr)_auto] items-start gap-3 border-t border-portal-line px-4 py-3 text-left hover:bg-portal-ctl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-portal-ink ${item.read ? '' : 'bg-[#fdf0d2] dark:bg-[#33291a]'}`}
      >
        {icon(item)}
        <span className='flex min-w-0 flex-col gap-0.5'>
          <span className='text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--kind)]'>{labelOf(item)}</span>
          <span className={`text-[15px] leading-snug text-portal-ink ${item.read ? 'font-semibold' : 'font-bold'}`}>{placeOf(item)}</span>
          <span className='text-[13px] leading-snug text-portal-muted'>{whatOf(item)}</span>
        </span>
        <span className='flex flex-col items-end gap-2 whitespace-nowrap text-xs text-portal-muted'>
          {agoOf(timeOf(item), now, locale, t('inbox.justNow'))}
          {opening === item._id
            ? <span aria-hidden='true' className='h-3.5 w-3.5 animate-spin rounded-full border-2 border-portal-ring border-t-[#f2a20c] motion-reduce:animate-none' />
            : !item.read && <span className='h-2.5 w-2.5 rounded-full bg-[#f2a20c]'><span className='sr-only'>{t('inbox.unreadMark')}</span></span>}
        </span>
      </button>
    </li>
  )

  return (
    <div ref={container}>
      {/* Lo que dice el lector de pantalla cuando llega un aviso */}
      <p className='sr-only' aria-live='polite'>{toast ? `${labelOf(toast.item)}: ${placeOf(toast.item)}, ${whatOf(toast.item)}` : ''}</p>

      {toast && !open && (
        <div
          style={kindStyle(toast.item)}
          className='inbox-rise fixed z-40 grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-portal-surface py-3 pl-3.5 pr-2 text-portal-ink shadow-[0_24px_48px_-18px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-portal-line max-sm:inset-x-3 max-sm:bottom-[calc(88px+var(--bottom-bar,0px)+env(safe-area-inset-bottom))] sm:bottom-[calc(116px+var(--bottom-bar,0px))] sm:right-7 sm:w-[380px]'
        >
          {icon(toast.item)}
          <span className='flex min-w-0 flex-col gap-0.5'>
            <span className='flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--kind)]'>
              <span aria-hidden='true' className='inbox-blink h-2 w-2 rounded-full bg-[#d92d20]' />
              {labelOf(toast.item)}
            </span>
            <span className='truncate text-[14.5px] font-bold'>{placeOf(toast.item)}</span>
            <span className='line-clamp-2 text-[12.5px] leading-snug text-portal-muted'>
              {whatOf(toast.item)}{toast.more > 0 ? ` · ${t('inbox.toastMore', { count: toast.more })}` : ''}
            </span>
          </span>
          <span className='flex items-center gap-1'>
            <button type='button' onClick={() => void openItem(toast.item)} className={`h-10 rounded-full px-4 text-[13.5px] font-bold ${BELL_BG}`}>{t('inbox.see')}</button>
            <button type='button' aria-label={t('inbox.dismiss')} onClick={() => setToast(null)} className='grid h-10 w-10 place-items-center rounded-full text-portal-muted hover:bg-portal-ctl'>
              <PathIcon d={CLOSE} size={16} />
            </button>
          </span>
        </div>
      )}

      {open && <div aria-hidden='true' onClick={close} className='fixed inset-0 z-40 bg-black/40 sm:hidden' />}
      {open && (
        <section
          id={panelId}
          role='dialog'
          aria-labelledby={headingId}
          className='inbox-rise fixed z-40 flex flex-col overflow-hidden bg-portal-surface text-portal-ink shadow-[0_28px_60px_-20px_rgba(0,0,0,0.6)] ring-1 ring-inset ring-portal-line max-sm:inset-x-0 max-sm:bottom-0 max-sm:max-h-[85dvh] max-sm:rounded-t-3xl max-sm:pb-[env(safe-area-inset-bottom)] sm:bottom-[calc(116px+var(--bottom-bar,0px))] sm:right-7 sm:max-h-[min(640px,calc(100dvh-150px-var(--bottom-bar,0px)))] sm:w-[400px] sm:rounded-2xl'
        >
          <span aria-hidden='true' className='mx-auto mt-2 h-1.5 w-11 rounded-full bg-portal-ring sm:hidden' />
          <header className='flex items-center gap-2.5 px-4 pb-1 pt-3.5'>
            <h2 id={headingId} ref={heading} tabIndex={-1} className='m-0 text-[17px] font-bold outline-none'>{t('inbox.title')}</h2>
            {unread > 0 && <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${BELL_BG}`}>{t('inbox.fresh', { count: unread })}</span>}
            <span className='ml-auto flex items-center gap-1'>
              {unread > 0 && (
                <button type='button' onClick={inbox.markAllRead} className='h-10 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-semibold hover:bg-portal-ctl'>{t('inbox.markRead')}</button>
              )}
              <button type='button' aria-label={t('inbox.close')} onClick={close} className='grid h-10 w-10 place-items-center rounded-full ring-1 ring-inset ring-portal-line hover:bg-portal-ctl'>
                <PathIcon d={CLOSE} size={17} />
              </button>
            </span>
          </header>
          <p className='m-0 px-4 pb-3 text-[12.5px] text-portal-muted'>{t('inbox.scope')}</p>
          <div role='group' aria-label={t('inbox.filterLabel')} className='flex gap-1.5 px-4 pb-3'>
            {[false, true].map(value => (
              <button
                key={String(value)}
                type='button'
                aria-pressed={onlyUnread === value}
                onClick={() => setOnlyUnread(value)}
                className={`h-9 rounded-full px-3.5 text-[13px] font-semibold ${onlyUnread === value ? 'bg-portal-ink text-portal-page' : 'bg-portal-ctl text-portal-ink ring-1 ring-inset ring-portal-line'}`}
              >
                {value ? `${t('inbox.unread')} · ${unread}` : t('inbox.all')}
              </button>
            ))}
          </div>

          <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>
            {inbox.status === 'loading' && <p className='m-0 border-t border-portal-line px-4 py-6 text-center text-sm text-portal-muted' role='status'>{t('inbox.loading')}</p>}
            {inbox.status === 'failed' && (
              <p className='m-0 border-t border-portal-line px-4 py-6 text-center text-sm text-portal-muted'>
                {t('inbox.failed')}{' '}
                <button type='button' onClick={inbox.retry} className='font-semibold text-portal-ink underline underline-offset-2'>{t('inbox.retry')}</button>
              </p>
            )}
            {inbox.status === 'ready' && shownFresh.length === 0 && shownOlder.length === 0 && (
              <p className='m-0 border-t border-portal-line px-4 py-8 text-center text-sm text-portal-muted'>{onlyUnread ? t('inbox.emptyUnread') : t('inbox.empty')}</p>
            )}
            {shownFresh.length > 0 && (
              <>
                <h3 className='m-0 border-t border-portal-line px-4 pb-1.5 pt-2.5 text-[11.5px] font-bold uppercase tracking-[0.1em] text-portal-muted'>{t('inbox.groupNew')}</h3>
                <ul className='m-0 list-none p-0'>{shownFresh.map(row)}</ul>
              </>
            )}
            {shownOlder.length > 0 && (
              <>
                <h3 className='m-0 border-t border-portal-line px-4 pb-1.5 pt-2.5 text-[11.5px] font-bold uppercase tracking-[0.1em] text-portal-muted'>{t('inbox.groupOld')}</h3>
                <ul className='m-0 list-none p-0'>{shownOlder.map(row)}</ul>
              </>
            )}
          </div>

          <footer className='flex items-center border-t border-portal-line bg-portal-ctl px-4 py-3'>
            <Link to='/en-vivo' onClick={close} className='text-[13.5px] font-semibold text-portal-ink underline underline-offset-4'>{t('inbox.toWall')} →</Link>
          </footer>
        </section>
      )}

      <button
        ref={trigger}
        type='button'
        aria-label={unread > 0 ? t('inbox.openUnread', { count: unread }) : t('inbox.open')}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          // Al abrir la caja, la tarjeta del aviso nuevo sobra: no vuelve a salir al cerrarla
          setToast(null)
          setOpen(value => !value)
        }}
        className={`fixed bottom-[calc(14px+var(--bottom-bar,0px)+env(safe-area-inset-bottom))] right-4 z-40 grid h-[60px] w-[60px] place-items-center rounded-full shadow-[0_0_0_6px_rgba(242,162,12,0.22),0_18px_36px_-12px_rgba(0,0,0,0.55)] transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-portal-ink motion-reduce:transition-none sm:bottom-[calc(28px+var(--bottom-bar,0px))] sm:right-7 sm:h-[68px] sm:w-[68px] ${BELL_BG} ${open ? 'max-sm:hidden' : ''}`}
      >
        {unread > 0 && <span aria-hidden='true' className='inbox-pulse absolute inset-0 rounded-full border-2 border-[#f2a20c]' />}
        <PathIcon d={BELL} size={30} strokeWidth={2.1} className={unread > 0 ? 'inbox-swing' : undefined} />
        {unread > 0 && (
          <span aria-hidden='true' className={`absolute -right-1 -top-1 grid h-[26px] min-w-[26px] place-items-center rounded-full px-1.5 text-[13px] font-bold shadow-[0_0_0_3px_var(--color-portal-page)] ${BADGE}`}>
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {modal && (
        <AlertModal
          image={modal.meta?.image ? imageUrl(modal.meta.image) ?? modal.meta.image : null}
          icon={kindOf(modal).icon}
          color={kindOf(modal).color}
          label={labelOf(modal)}
          place={placeOf(modal)}
          what={whatOf(modal)}
          when={agoOf(timeOf(modal), now, locale, t('inbox.justNow'))}
          whenFull={new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(timeOf(modal))}
          description={modal.meta?.description ?? null}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  )
}
