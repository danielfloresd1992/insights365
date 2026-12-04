import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AnalyticsData, EstablishmentAnalytics } from '@/ajax/analytics.ajax'
import { Card, Notice } from '@/routes/weeklyReport/assets/parts'
import RankBars from '../charts/RankBars'
import Sparkline from '../charts/Sparkline'
import { downloadCsv } from '../csv'
import { dayLabel, formatNumber, formatPercent, formatSeconds, hourLabel } from '../format'
import type { Resource } from '../hook/useResource'
import { DataTable, Loaded, Segmented } from './ui'

/*  LOCALES: la comparativa entre establecimientos (o entre franquicias)
 *
 *  Una medida a la vez en el ranking —se elige arriba—; si es de las que mejoran bajando (las duraciones, las
 *  demoras), el mejor va primero igual. Debajo, la tabla con todas las medidas, que se ordena por cualquiera, y la
 *  forma de cada local día a día (múltiplos pequeños), con la misma escala para todos o cada uno con la suya.
 *  Por franquicia se suman los locales: las rotaciones se suman, los porcentajes se rehacen con las sumas, y las
 *  duraciones son el promedio de las medianas de sus locales, pesado por cuántas mesas tuvo cada uno.
 */

type Comparable = {
  key: string
  name: string
  sub: string
  locals: number
  rotations: number
  perActiveDay: number | null
  firstAttention: number | null
  cleaning: number | null
  occupancy: number | null
  preparation: number | null
  firstTouchRate: number | null
  delayRate: number | null
  processesPerRotation: number | null
  touchesPerRotation: number | null
  peakHour: number | null
  daily: number[]
}

const METRICS = ['rotations', 'perActiveDay', 'firstAttention', 'cleaning', 'occupancy', 'preparation', 'firstTouchRate', 'delayRate', 'processesPerRotation', 'touchesPerRotation'] as const
type Metric = (typeof METRICS)[number]

// LOWER_IS_BETTER = «las que mejoran bajando»
const LOWER_IS_BETTER: Metric[] = ['firstAttention', 'cleaning', 'occupancy', 'preparation', 'delayRate']
const DURATIONS: Metric[] = ['firstAttention', 'cleaning', 'occupancy', 'preparation']

const fromLocal = (row: EstablishmentAnalytics): Comparable => ({
  key: row._id,
  name: row.name || row._id,
  sub: row.franchise,
  locals: 1,
  rotations: row.rotations,
  perActiveDay: row.perActiveDay,
  firstAttention: row.firstAttention.median,
  cleaning: row.cleaning.median,
  occupancy: row.occupancy.median,
  preparation: row.preparation.median,
  firstTouchRate: row.firstTouchRate,
  delayRate: row.delayRate,
  processesPerRotation: row.processesPerRotation,
  touchesPerRotation: row.touchesPerRotation,
  peakHour: row.peakHour,
  daily: row.daily,
})

// byFranchise = «los locales sumados por franquicia»
function byFranchise(rows: EstablishmentAnalytics[], noFranchise: string): Comparable[] {
  const groups = new Map<string, EstablishmentAnalytics[]>()
  rows.forEach(row => groups.set(row.franchise || '', [...(groups.get(row.franchise || '') ?? []), row]))
  return [...groups.entries()].map(([name, locals]) => {
    const rotations = locals.reduce((sum, row) => sum + row.rotations, 0)
    const weighted = (pick: (row: EstablishmentAnalytics) => { median: number | null; n: number }) => {
      const parts = locals.map(pick).filter(part => part.median !== null && part.n > 0)
      const n = parts.reduce((sum, part) => sum + part.n, 0)
      return n ? parts.reduce((sum, part) => sum + (part.median as number) * part.n, 0) / n : null
    }
    const share = (rate: (row: EstablishmentAnalytics) => number | null) => (rotations ? (locals.reduce((sum, row) => sum + ((rate(row) ?? 0) * row.rotations) / 100, 0) / rotations) * 100 : null)
    const processes = locals.reduce((sum, row) => sum + row.processes, 0)
    const touches = locals.reduce((sum, row) => sum + row.touches, 0)
    return {
      key: name || '—',
      name: name || noFranchise,
      sub: '',
      locals: locals.length,
      rotations,
      perActiveDay: locals.reduce((sum, row) => sum + (row.perActiveDay ?? 0), 0),
      firstAttention: weighted(row => row.firstAttention),
      cleaning: weighted(row => row.cleaning),
      occupancy: weighted(row => row.occupancy),
      preparation: weighted(row => row.preparation),
      firstTouchRate: share(row => row.firstTouchRate),
      delayRate: share(row => row.delayRate),
      processesPerRotation: rotations ? processes / rotations : null,
      touchesPerRotation: rotations ? touches / rotations : null,
      peakHour: null,
      daily: locals[0].daily.map((_, index) => locals.reduce((sum, row) => sum + row.daily[index], 0)),
    }
  }).sort((a, b) => b.rotations - a.rotations)
}

export default function CompareView({ resource }: { resource: Resource<AnalyticsData> }) {
  return <Loaded resource={resource}>{data => <Compare data={data} />}</Loaded>
}

function Compare({ data }: { data: AnalyticsData }) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const [group, setGroup] = useState<'local' | 'franchise'>('local')
  const [metric, setMetric] = useState<Metric>('rotations')
  const [sharedScale, setSharedScale] = useState(true)

  if (!data.establishments.length) return <Notice>{t('analytics.empty', { from: dayLabel(data.from, language), to: dayLabel(data.to, language) })}</Notice>

  const rows = group === 'local' ? data.establishments.map(fromLocal) : byFranchise(data.establishments, t('analytics.compare.noFranchise'))
  const format = (key: Metric, value: number | null) => {
    if (value === null) return '—'
    if (DURATIONS.includes(key)) return formatSeconds(value)
    if (key === 'firstTouchRate' || key === 'delayRate') return formatPercent(value, language)
    if (key === 'rotations') return formatNumber(value, language)
    return formatNumber(value, language, key === 'perActiveDay' ? 1 : 2)
  }
  const lower = LOWER_IS_BETTER.includes(metric)
  const ranked = rows
    .map(row => ({ row, value: row[metric] }))
    .sort((a, b) => (a.value === null ? 1 : b.value === null ? -1 : lower ? a.value - b.value : b.value - a.value))
  const withoutData = data.scope.establishments - data.establishments.length
  const sharedMax = Math.max(1, ...rows.flatMap(row => row.daily))

  const columns = [
    { key: 'name', label: group === 'local' ? t('analytics.table.local') : t('analytics.table.franchise') },
    ...METRICS.map(key => ({ key, label: t(`analytics.compare.metric.${key}`), numeric: true })),
    ...(group === 'local' ? [{ key: 'peakHour', label: t('analytics.compare.peakHour'), numeric: true }] : [{ key: 'locals', label: t('analytics.compare.locals'), numeric: true }]),
  ]

  return (
    <>
      <div className='flex flex-wrap items-center gap-3'>
        <Segmented label={t('analytics.compare.groupLabel')} value={group} onChange={setGroup} size='md' options={[{ value: 'local', label: t('analytics.compare.byLocal') }, { value: 'franchise', label: t('analytics.compare.byFranchise') }]} />
        {withoutData > 0 && <span className='text-[12.5px] text-portal-muted'>{t('analytics.compare.withoutData', { count: withoutData })}</span>}
      </div>

      <Card title={t('analytics.compare.rankTitle')} note={lower ? t('analytics.compare.lowerBetter') : t('analytics.compare.higherBetter')}>
        <div role='radiogroup' aria-label={t('analytics.compare.metricLabel')} className='flex flex-wrap gap-1.5'>
          {METRICS.map(key => (
            <button
              key={key}
              type='button'
              role='radio'
              aria-checked={metric === key}
              onClick={() => setMetric(key)}
              className={`h-8 rounded-full px-3 text-[12.5px] font-semibold ring-1 ring-inset ${metric === key ? 'bg-portal-ink text-portal-page ring-portal-ink' : 'text-portal-ink ring-portal-line hover:bg-portal-ctl'}`}
            >
              {t(`analytics.compare.metric.${key}`)}
            </button>
          ))}
        </div>
        <RankBars
          label={t(`analytics.compare.metric.${metric}`)}
          items={ranked.slice(0, 25).map(({ row, value }) => ({ key: row.key, label: row.name, sublabel: group === 'local' ? row.sub : t('analytics.compare.localsCount', { count: row.locals }), value }))}
          format={value => format(metric, value)}
        />
        {ranked.length > 25 && <p className='m-0 text-[12.5px] text-portal-muted'>{t('analytics.compare.topOnly', { count: 25, total: ranked.length })}</p>}
      </Card>

      <Card title={t('analytics.compare.tableTitle')} note={t('analytics.compare.tableNote')}>
        <DataTable
          caption={t('analytics.compare.tableTitle')}
          maxHeight={520}
          columns={columns}
          rows={rows.map(row => ({
            key: row.key,
            cells: {
              name: <span className='block min-w-[10rem] font-medium'>{row.name}{row.sub && <span className='block text-[11.5px] font-normal text-portal-muted'>{row.sub}</span>}</span>,
              ...Object.fromEntries(METRICS.map(key => [key, format(key, row[key])])),
              peakHour: row.peakHour === null ? '—' : hourLabel(row.peakHour),
              locals: row.locals,
            },
            sort: { name: row.name, ...Object.fromEntries(METRICS.map(key => [key, row[key]])), peakHour: row.peakHour, locals: row.locals },
          }))}
        />
        <button
          type='button'
          onClick={() => downloadCsv(`comparativa-${group}`, columns.map(column => column.label), rows.map(row => [row.name, ...METRICS.map(key => format(key, row[key])), group === 'local' ? (row.peakHour === null ? '' : hourLabel(row.peakHour)) : row.locals]))}
          className='self-end rounded-lg px-2.5 py-1 text-[12.5px] font-semibold text-portal-muted ring-1 ring-inset ring-portal-line hover:bg-portal-ctl hover:text-portal-ink'
        >
          {t('analytics.table.export')}
        </button>
      </Card>

      <Card title={t('analytics.compare.trendTitle')} note={t('analytics.compare.trendNote', { from: dayLabel(data.from, language), to: dayLabel(data.to, language) })}>
        <Segmented
          label={t('analytics.compare.scaleLabel')}
          value={sharedScale ? 'shared' : 'own'}
          onChange={value => setSharedScale(value === 'shared')}
          options={[{ value: 'shared', label: t('analytics.compare.sharedScale') }, { value: 'own', label: t('analytics.compare.ownScale') }]}
        />
        <ul className='m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3 p-0'>
          {rows.slice(0, 24).map(row => (
            <li key={row.key} className='flex flex-col gap-1.5 rounded-xl bg-portal-ctl p-3 ring-1 ring-inset ring-portal-line'>
              <span className='flex items-baseline justify-between gap-2'>
                <span className='truncate text-[13px] font-semibold text-portal-ink' title={row.name}>{row.name}</span>
                <span className='flex-none font-plex-mono text-[12px] text-portal-muted'>{formatNumber(row.rotations, language)}</span>
              </span>
              <Sparkline values={row.daily} max={sharedScale ? sharedMax : undefined} />
              <span className='text-[11.5px] text-portal-muted'>{t('analytics.compare.perDayShort', { value: formatNumber(row.perActiveDay, language, 1) })}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}
