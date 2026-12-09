import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Arrow, Notice } from '@/routes/weeklyReport/assets/parts'
import { TONE } from '@/routes/weeklyReport/assets/tone'
import type { AnalyticsData } from '@/ajax/analytics.ajax'
import { formatChange, formatNumber, formatPercent, type Change } from '../format'

/*  LAS PIEZAS QUE COMPARTEN LAS PESTAÑAS DE LA ANALÍTICA. Solo pintan. */

// Stat = «una cifra destacada»: su nombre, el número grande, una línea de contexto y, si la hay, cuánto cambió contra
// el periodo anterior. `better` dice qué es mejorar: 'up' (más rotaciones), 'down' (menos demoras) o null (ni bueno ni
// malo); con él, el cambio va en azul (mejor) o naranja (peor), con su flecha: nunca solo el color.
type StatProps = {
  label: string
  value: string
  sub?: ReactNode
  change?: Change
  better?: 'up' | 'down' | null
  points?: boolean
  changeLabel?: string
}

export function Stat({ label, value, sub, change, better = 'up', points = false, changeLabel }: StatProps) {
  const { i18n } = useTranslation()
  const tone = !change || change.direction === 'flat' || better === null ? TONE.same : (change.direction === better ? TONE.better : TONE.worse)
  return (
    <div className='flex min-w-0 flex-col gap-1 rounded-2xl bg-portal-surface p-4 ring-1 ring-inset ring-portal-line'>
      <span className='text-[12.5px] font-medium text-portal-muted'>{label}</span>
      <span className='text-[1.65rem] font-semibold leading-tight tracking-[-0.02em] text-portal-ink'>{value}</span>
      {change && (
        // La píldora y su «vs. el periodo anterior» parten línea si no caben: nunca salen de la tarjeta
        <span className='flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px]'>
          <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-semibold ${tone.pill}`}>
            <Arrow direction={change.direction} size={12} />
            {formatChange(change, points, i18n.language)}
          </span>
          {changeLabel && <span className='text-portal-muted'>{changeLabel}</span>}
        </span>
      )}
      {sub && <span className='text-[12.5px] leading-snug text-portal-muted'>{sub}</span>}
    </div>
  )
}

// Segmented = «unas opciones excluyentes en un control segmentado»
type SegmentedProps<T extends string> = { options: { value: T; label: string }[]; value: T; onChange: (value: T) => void; label: string; size?: 'sm' | 'md' }

export function Segmented<T extends string>({ options, value, onChange, label, size = 'sm' }: SegmentedProps<T>) {
  return (
    <div role='radiogroup' aria-label={label} className='inline-flex w-fit max-w-full flex-wrap gap-0.5 rounded-xl bg-portal-ctl p-0.5 ring-1 ring-inset ring-portal-line'>
      {options.map(option => (
        <button
          key={option.value}
          type='button'
          role='radio'
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
          className={`rounded-[10px] px-3 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-portal-ink ${size === 'sm' ? 'h-8 text-[12.5px]' : 'h-10 text-[13.5px]'} ${
            option.value === value ? 'bg-portal-surface text-portal-ink shadow-[0_1px_2px_rgb(0_0_0/0.12)] dark:bg-portal-soft' : 'text-portal-muted hover:text-portal-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

// Column = «una columna de una tabla»; Row = «una fila»: lo que se pinta en cada celda y, para ordenar, su valor
export type Column = { key: string; label: string; numeric?: boolean }
export type Row = { key: string; cells: Record<string, ReactNode>; sort?: Record<string, number | string | null> }

// DataTable = «una tabla que se ordena al pulsar la cabecera» (si las filas traen `sort`)
export function DataTable({ columns, rows, caption, maxHeight }: { columns: Column[]; rows: Row[]; caption: string; maxHeight?: number }) {
  const { t } = useTranslation()
  const [order, setOrder] = useState<{ key: string; dir: 1 | -1 } | null>(null)
  const sortable = rows.some(row => row.sort)
  const sorted = order
    ? [...rows].sort((a, b) => {
        const va = a.sort?.[order.key] ?? null
        const vb = b.sort?.[order.key] ?? null
        if (va === null && vb === null) return 0
        if (va === null) return 1
        if (vb === null) return -1
        return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb))) * order.dir
      })
    : rows
  return (
    <div className='overflow-auto rounded-xl ring-1 ring-inset ring-portal-line' style={maxHeight ? { maxHeight } : undefined}>
      <table className='w-full border-collapse text-[13px]'>
        <caption className='sr-only'>{caption}</caption>
        <thead className='sticky top-0 z-[1] bg-portal-ctl'>
          <tr>
            {columns.map(column => {
              const on = order?.key === column.key
              return (
                <th
                  key={column.key}
                  scope='col'
                  aria-sort={on ? (order.dir === 1 ? 'ascending' : 'descending') : undefined}
                  className={`whitespace-nowrap border-b border-portal-line px-3 py-2 text-xs font-semibold text-portal-muted ${column.numeric ? 'text-right' : 'text-left'}`}
                >
                  {sortable ? (
                    <button
                      type='button'
                      title={t('analytics.table.sort')}
                      onClick={() => setOrder(current => ({ key: column.key, dir: current?.key === column.key && current.dir === -1 ? 1 : -1 }))}
                      className='inline-flex items-center gap-1 hover:text-portal-ink'
                    >
                      {column.label}
                      <span aria-hidden='true' className={on ? 'opacity-100' : 'opacity-30'}>{on && order.dir === 1 ? '▲' : '▼'}</span>
                    </button>
                  ) : column.label}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map(row => (
            <tr key={row.key} className='hover:bg-portal-ctl'>
              {columns.map(column => (
                <td key={column.key} className={`border-b border-portal-line px-3 py-2 text-portal-ink ${column.numeric ? 'text-right font-plex-mono tabular-nums' : ''}`}>
                  {row.cells[column.key] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// TableToggle = «la tabla de una gráfica, plegada»: cada valor de la gráfica también se puede leer sin pasar el ratón
export function TableToggle({ children, onExport }: { children: ReactNode; onExport?: () => void }) {
  const { t } = useTranslation()
  return (
    <details className='group'>
      <summary className='inline-flex cursor-pointer list-none items-center gap-1.5 rounded-lg px-1 py-1 text-[12.5px] font-semibold text-portal-muted hover:text-portal-ink [&::-webkit-details-marker]:hidden'>
        <svg aria-hidden='true' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.2' strokeLinecap='round' strokeLinejoin='round' className='transition-transform group-open:rotate-90'><path d='m9 6 6 6-6 6' /></svg>
        <span className='group-open:hidden'>{t('analytics.table.show')}</span>
        <span className='hidden group-open:inline'>{t('analytics.table.hide')}</span>
      </summary>
      <div className='mt-2 flex flex-col gap-2'>
        {onExport && (
          <button type='button' onClick={onExport} className='self-end rounded-lg px-2.5 py-1 text-[12.5px] font-semibold text-portal-muted ring-1 ring-inset ring-portal-line hover:bg-portal-ctl hover:text-portal-ink'>
            {t('analytics.table.export')}
          </button>
        )}
        {children}
      </div>
    </details>
  )
}

// Resource = «lo que devuelve useResource»
type ResourceView<T> = { data: T | null; stale: boolean; loading: boolean; error: string | null; reload: () => void }

// Loaded = «lo pedido, o su espera, o su error»: la primera vez, un hueco que late; las siguientes, lo de antes atenuado
export function Loaded<T>({ resource, children, skeleton = 3 }: { resource: ResourceView<T>; children: (data: T) => ReactNode; skeleton?: number }) {
  const { t } = useTranslation()
  if (resource.error && !resource.data) {
    return (
      <Notice tone='error'>
        {resource.error}{' '}
        <button type='button' className='font-semibold underline' onClick={resource.reload}>{t('analytics.retry')}</button>
      </Notice>
    )
  }
  if (!resource.data) {
    return (
      <div role='status' className='flex flex-col gap-4'>
        <span className='sr-only'>{t('analytics.loading')}</span>
        {Array.from({ length: skeleton }, (_, index) => (
          <div key={index} className={`animate-pulse rounded-2xl bg-portal-ctl ring-1 ring-inset ring-portal-line ${index === 0 ? 'h-28' : 'h-64'}`} />
        ))}
      </div>
    )
  }
  return (
    <div className={`flex flex-col gap-5 ${resource.stale || resource.loading ? 'analytics-stale' : 'analytics-fade-in'}`} aria-busy={resource.loading}>
      {resource.error && (
        <Notice tone='error'>
          {resource.error}{' '}
          <button type='button' className='font-semibold underline' onClick={resource.reload}>{t('analytics.retry')}</button>
        </Notice>
      )}
      {children(resource.data)}
    </div>
  )
}

// ShiftSplit = «cómo se reparten las rotaciones entre los turnos»: una barra partida en tres, con su cifra escrita
export function ShiftSplit({ shifts }: { shifts: AnalyticsData['shifts'] }) {
  const { t, i18n } = useTranslation()
  const total = shifts.day + shifts.night + shifts.none
  const parts = [
    { key: 'day', label: t('analytics.filters.day'), value: shifts.day, color: 'var(--color-chart-day)' },
    { key: 'night', label: t('analytics.filters.night'), value: shifts.night, color: 'var(--color-chart-night)' },
    { key: 'none', label: t('analytics.overview.noShift'), value: shifts.none, color: 'var(--color-portal-ring)' },
  ].filter(part => part.value > 0)
  if (!total) return <p className='m-0 text-[13.5px] text-portal-muted'>—</p>
  return (
    <div className='flex flex-col gap-3'>
      <div aria-hidden='true' className='flex h-4 gap-[2px] overflow-hidden rounded-full'>
        {parts.map(part => <span key={part.key} style={{ flexGrow: part.value, background: part.color }} />)}
      </div>
      <ul className='m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0 text-[13px]'>
        {parts.map(part => (
          <li key={part.key} className='flex items-center gap-2'>
            <span aria-hidden='true' className='h-2.5 w-2.5 rounded-[3px]' style={{ background: part.color }} />
            <span className='text-portal-muted'>{part.label}</span>
            <span className='font-plex-mono font-semibold text-portal-ink'>{formatNumber(part.value, i18n.language)}</span>
            <span className='text-portal-muted'>({formatPercent((part.value / total) * 100, i18n.language)})</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
