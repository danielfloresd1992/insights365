import { useEffect, useId, useRef, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { PathIcon } from '@/components/PortalIcons'

/*  UNA ALERTA DE LA CAMPANA, EN UN MODAL: cuando su mesa ya no está ocupada (o no está en el croquis)
 *
 *  La foto principal de la alerta a lo grande y, al lado (debajo en el teléfono), qué es (demora o incidencia), el
 *  local, la alerta con su mesa, cuándo llegó y su descripción: el texto que se mandó al grupo, sin las marcas de
 *  WhatsApp. Abajo, ir al muro o cerrar. Se cierra también con Escape o pulsando fuera.
 *  Solo pinta: lo que enseña se lo da la campana (components/Inbox).
 */
type AlertModalProps = {
  image: string | null
  icon: string
  color: string
  label: string
  place: string
  what: string
  when: string
  whenFull: string
  description: string | null
  onClose: () => void
}

const CLOSE = 'M6 6l12 12M18 6 6 18'

// plainText = «el texto del grupo sin las marcas de WhatsApp» (*negrita*, _cursiva_, ~tachado~) ni líneas vacías de más
const plainText = (text: string) =>
  text
    .replace(/([*_~])(\S(?:[^\n]*?\S)?)\1/g, '$2')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

export default function AlertModal({ image, icon, color, label, place, what, when, whenFull, description, onClose }: AlertModalProps) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  // Se abre al montarse. No se cierra al desmontarse: el diálogo se va con el componente, y cerrarlo dispararía
  // onClose (en desarrollo React monta los efectos dos veces y lo cerraría nada más abrirlo)
  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={event => {
        // Pulsar en el fondo oscuro (fuera de la caja) cierra
        if (event.target === dialog.current) onClose()
      }}
      style={{ '--kind': color } as CSSProperties}
      className='m-auto max-h-[calc(100dvh-24px)] w-[min(940px,calc(100vw-24px))] max-w-none overflow-hidden rounded-3xl bg-portal-surface p-0 text-portal-ink shadow-[0_40px_90px_-30px_rgba(0,0,0,0.8)] backdrop:bg-black/65 max-sm:mb-0 max-sm:max-h-[92dvh] max-sm:w-full max-sm:rounded-b-none'
    >
      <div className='grid max-h-[inherit] overflow-y-auto md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:overflow-hidden'>
        <div className='grid min-h-[220px] place-items-center bg-[#14110c] md:min-h-[460px]'>
          {image
            ? <img src={image} alt={`${what}, ${place}`} className='block max-h-[62dvh] w-full object-contain md:max-h-[calc(100dvh-24px)]' />
            : <span className='px-6 text-sm font-semibold text-[#b3aa96]'>{t('inbox.modal.noPhoto')}</span>}
        </div>

        <div className='flex min-h-0 flex-col gap-4 p-5 md:overflow-y-auto md:p-6'>
          <div className='flex items-start gap-3'>
            <span className='inline-flex items-center gap-2 rounded-full bg-[color-mix(in_srgb,var(--kind)_14%,transparent)] py-1 pl-1.5 pr-3 text-xs font-bold uppercase tracking-[0.08em] text-[var(--kind)]'>
              <span aria-hidden='true' className='grid h-6 w-6 place-items-center rounded-full bg-[color-mix(in_srgb,var(--kind)_18%,transparent)]'>
                <PathIcon d={icon} size={14} strokeWidth={2.1} />
              </span>
              {label}
            </span>
            <button type='button' aria-label={t('inbox.close')} onClick={onClose} className='ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-full ring-1 ring-inset ring-portal-line hover:bg-portal-ctl'>
              <PathIcon d={CLOSE} size={17} />
            </button>
          </div>

          <div className='flex flex-col gap-1'>
            <h2 id={titleId} className='m-0 text-[22px] font-bold leading-tight tracking-[-0.01em]'>{place}</h2>
            <p className='m-0 text-[15.5px] font-semibold leading-snug text-portal-ink'>{what}</p>
            <p className='m-0 text-[13px] text-portal-muted' title={whenFull}>{when} · {whenFull}</p>
          </div>

          <section aria-label={t('inbox.modal.description')} className='flex flex-col gap-1.5 rounded-2xl bg-portal-ctl p-4 ring-1 ring-inset ring-portal-line'>
            <h3 className='m-0 text-[11.5px] font-bold uppercase tracking-[0.1em] text-portal-muted'>{t('inbox.modal.description')}</h3>
            <p className='m-0 whitespace-pre-line text-[14px] leading-relaxed text-portal-ink'>{description ? plainText(description) : t('inbox.modal.noDescription')}</p>
          </section>

          <div className='mt-auto flex flex-wrap items-center gap-2 pt-1'>
            <Link to='/en-vivo' onClick={onClose} className='inline-flex h-11 items-center rounded-full bg-portal-ink px-5 text-sm font-semibold text-portal-page hover:opacity-90'>
              {t('inbox.toWall')} →
            </Link>
            <button type='button' onClick={onClose} className='h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-inset ring-portal-ring hover:bg-portal-ctl'>
              {t('inbox.close')}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  )
}
