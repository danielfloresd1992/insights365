import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { PathIcon } from '@/components/PortalIcons'

/*  EL RECUADRO DE UNA ALERTA EN EL CROQUIS, al lado de su mesa (lo coloca FloorPlanStage)
 *
 *  Sale al abrir desde la campana un aviso cuya mesa sigue ocupada (store/slices/alertFocus): la foto principal de la
 *  alerta, con la mesa encima, y debajo qué es (demora o incidencia), la alerta y cuándo llegó. Se cierra con su X.
 *
 *  @param alert  lo que enseña: la mesa, la foto, el tipo (icono, color y nombre), la alerta, cuándo y cómo cerrarlo
 */

// StageAlert = «la alerta que se enseña en el croquis», ya lista para pintar
export type StageAlert = {
  key: string
  table: string
  image: string | null
  icon: string
  color: string
  label: string
  title: string
  when: string
  onClose: () => void
}

const CLOSE = 'M6 6l12 12M18 6 6 18'

export default function AlertCallout({ alert }: { alert: StageAlert }) {
  const { t } = useTranslation()
  return (
    <section
      aria-label={t('tables.alert.label', { table: alert.table })}
      style={{ '--kind': alert.color } as CSSProperties}
      className='inbox-rise overflow-hidden rounded-2xl bg-portal-surface text-portal-ink shadow-[0_24px_50px_-16px_rgba(0,0,0,0.6)] ring-2 ring-[#f2a20c]'
    >
      <div className='relative aspect-[4/3] bg-[#14110c]'>
        {alert.image
          ? <img src={alert.image} alt={`${alert.title} · ${t('alert.table', { table: alert.table })}`} className='h-full w-full object-cover' />
          : <span className='grid h-full place-items-center text-sm font-semibold text-[#b3aa96]'>{t('inbox.modal.noPhoto')}</span>}
        <span className='absolute left-2.5 top-2.5 rounded-full bg-[#f2a20c] px-2.5 py-1 text-xs font-bold text-[#1c1913] shadow-[0_4px_10px_rgba(0,0,0,0.35)]'>
          {t('alert.table', { table: alert.table })}
        </span>
        <button
          type='button'
          onClick={alert.onClose}
          aria-label={t('tables.alert.close')}
          className='absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm hover:bg-black/70'
        >
          <PathIcon d={CLOSE} size={16} />
        </button>
      </div>
      <div className='flex flex-col gap-1 px-3.5 pb-3 pt-2.5'>
        <span className='inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--kind)]'>
          <PathIcon d={alert.icon} size={14} strokeWidth={2.1} />
          {alert.label} · {alert.when}
        </span>
        <span className='text-[14px] font-semibold leading-snug'>{alert.title}</span>
      </div>
    </section>
  )
}
