import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AnalyticsData, DishAnalytics } from '@/ajax/analytics.ajax'
import { Card, Notice } from '@/routes/weeklyReport/assets/parts'
import RankBars from '../charts/RankBars'
import { downloadCsv } from '../csv'
import { dayLabel, formatNumber, formatPercent, formatSeconds } from '../format'
import type { Resource } from '../hook/useResource'
import { DataTable, Loaded, Stat, TableToggle } from './ui'

/*  PROCESOS: los pedidos de las mesas (y los para llevar)
 *
 *  Cada pedido pasa por cuatro horas: la toma de la orden, listo en la tablet, listo en cocina y la entrega. De ahí
 *  salen las etapas: preparación (orden → tablet), cocina (orden → listo en cocina), entrega (cocina → mesa) y el total
 *  (orden → mesa). Se dan en MEDIANA (el pedido del medio), que no se deja arrastrar por uno olvidado sin cerrar.
 *  Arriba, el recorrido de un pedido típico; debajo, cada plato —comparable por la medida que se elija— y cada local.
 */

const DISH_METRICS = ['processes', 'preparation', 'preparationP90', 'delivery', 'total', 'preparationDelayRate', 'earlyMarks'] as const
type DishMetric = (typeof DISH_METRICS)[number]
const DISH_LOWER: DishMetric[] = ['preparation', 'preparationP90', 'delivery', 'total', 'preparationDelayRate', 'earlyMarks']

const dishValue = (dish: DishAnalytics, metric: DishMetric): number | null => {
  switch (metric) {
    case 'processes': return dish.processes
    case 'preparation': return dish.preparation.median
    case 'preparationP90': return dish.preparation.p90
    case 'delivery': return dish.delivery.median
    case 'total': return dish.total.median
    case 'preparationDelayRate': return dish.preparationDelayRate
    case 'earlyMarks': return dish.earlyMarks
  }
}

export default function ProcessesView({ resource }: { resource: Resource<AnalyticsData> }) {
  return <Loaded resource={resource}>{data => <Processes data={data} />}</Loaded>
}

function Processes({ data }: { data: AnalyticsData }) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const [metric, setMetric] = useState<DishMetric>('processes')
  const { stages, totals } = data

  if (!totals.processes) return <Notice>{t('analytics.processes.empty', { from: dayLabel(data.from, language), to: dayLabel(data.to, language) })}</Notice>

  const formatDish = (key: DishMetric, value: number) =>
    key === 'processes' || key === 'earlyMarks' ? formatNumber(value, language) : key === 'preparationDelayRate' ? formatPercent(value, language) : formatSeconds(value)
  const lower = DISH_LOWER.includes(metric)
  // dishName = «el nombre de un plato»: los pedidos sin plato anotado llegan como «—»
  const dishName = (dishType: string) => (!dishType || dishType === '—' ? t('analytics.query.noDish') : dishType)
  const ranked = data.dishes
    .map(dish => ({ dish, value: dishValue(dish, metric) }))
    .filter(item => item.value !== null && (metric === 'processes' || item.dish.processes >= 3))
    .sort((a, b) => (lower ? (a.value as number) - (b.value as number) : (b.value as number) - (a.value as number)))

  return (
    <>
      <section aria-label={t('analytics.processes.kpis')} className='grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3'>
        <Stat label={t('analytics.processes.orders')} value={formatNumber(totals.processes, language)} sub={t('analytics.processes.perTable', { value: formatNumber(totals.processesPerRotation, language, 2) })} />
        {(['preparation', 'kitchen', 'delivery', 'total'] as const).map(key => (
          <Stat key={key} label={t(`analytics.stage.${key}`)} value={formatSeconds(stages[key].median)} sub={t('analytics.processes.stageSub', { p90: formatSeconds(stages[key].p90), count: stages[key].n })} />
        ))}
      </section>

      <Card title={t('analytics.processes.journeyTitle')} note={t('analytics.processes.journeyNote')}>
        <Journey stages={stages} />
      </Card>

      <Card title={t('analytics.processes.dishesTitle')} note={t(lower ? 'analytics.processes.dishesNoteLower' : 'analytics.processes.dishesNote')}>
        <div role='radiogroup' aria-label={t('analytics.compare.metricLabel')} className='flex flex-wrap gap-1.5'>
          {DISH_METRICS.map(key => (
            <button
              key={key}
              type='button'
              role='radio'
              aria-checked={metric === key}
              onClick={() => setMetric(key)}
              className={`h-8 rounded-full px-3 text-[12.5px] font-semibold ring-1 ring-inset ${metric === key ? 'bg-portal-ink text-portal-page ring-portal-ink' : 'text-portal-ink ring-portal-line hover:bg-portal-ctl'}`}
            >
              {t(`analytics.processes.metric.${key}`)}
            </button>
          ))}
        </div>
        <RankBars
          label={t(`analytics.processes.metric.${metric}`)}
          items={ranked.slice(0, 20).map(({ dish, value }) => ({ key: dish.dishType, label: dishName(dish.dishType), sublabel: t('analytics.processes.ordersCount', { count: dish.processes }), value }))}
          format={value => formatDish(metric, value)}
          color='var(--an-s3)'
        />
        <TableToggle
          onExport={() => downloadCsv('platos', [t('analytics.table.dish'), ...DISH_METRICS.map(key => t(`analytics.processes.metric.${key}`))], data.dishes.map(dish => [dishName(dish.dishType), ...DISH_METRICS.map(key => { const value = dishValue(dish, key); return value === null ? '' : formatDish(key, value) })]))}
        >
          <DataTable
            caption={t('analytics.processes.dishesTitle')}
            maxHeight={420}
            columns={[{ key: 'dish', label: t('analytics.table.dish') }, ...DISH_METRICS.map(key => ({ key, label: t(`analytics.processes.metric.${key}`), numeric: true }))]}
            rows={data.dishes.map(dish => ({
              key: dish.dishType,
              cells: { dish: dishName(dish.dishType), ...Object.fromEntries(DISH_METRICS.map(key => { const value = dishValue(dish, key); return [key, value === null ? '—' : formatDish(key, value)] })) },
              sort: { dish: dish.dishType, ...Object.fromEntries(DISH_METRICS.map(key => [key, dishValue(dish, key)])) },
            }))}
          />
        </TableToggle>
      </Card>

      {data.establishments.length > 1 && (
        <Card title={t('analytics.processes.byLocalTitle')} note={t('analytics.processes.byLocalNote')}>
          <RankBars
            label={t('analytics.processes.byLocalTitle')}
            items={data.establishments
              .filter(row => row.preparation.median !== null)
              .sort((a, b) => (a.preparation.median as number) - (b.preparation.median as number))
              .slice(0, 20)
              .map(row => ({ key: row._id, label: row.name, sublabel: t('analytics.processes.ordersCount', { count: row.processes }), value: row.preparation.median, note: t('analytics.processes.perTableShort', { value: formatNumber(row.processesPerRotation, language, 2) }) }))}
            format={formatSeconds}
          />
        </Card>
      )}
    </>
  )
}

// Journey = «el recorrido de un pedido típico»: de la orden a listo en cocina, y de ahí a la mesa, con la marca de
// cuándo la tablet lo dio por listo. Cada tramo con su duración escrita (medianas)
function Journey({ stages }: { stages: AnalyticsData['stages'] }) {
  const { t } = useTranslation()
  const kitchen = stages.kitchen.median
  const delivery = stages.delivery.median
  const tablet = stages.preparation.median
  const total = Math.max(1, (kitchen ?? 0) + (delivery ?? 0), tablet ?? 0)
  if (kitchen === null && tablet === null) return <p className='m-0 text-[13.5px] text-portal-muted'>{t('analytics.processes.noTimes')}</p>
  const share = (value: number | null) => `${((value ?? 0) / total) * 100}%`
  return (
    <div className='flex flex-col gap-3 pt-6'>
      <div className='relative'>
        <div aria-hidden='true' className='flex h-5 gap-[2px] overflow-hidden rounded-full bg-portal-soft'>
          {kitchen !== null && <span className='h-full' style={{ width: share(kitchen), background: 'var(--an-s1)' }} />}
          {delivery !== null && <span className='h-full' style={{ width: share(delivery), background: 'var(--an-s3)' }} />}
        </div>
        {tablet !== null && (
          <span aria-hidden='true' className='absolute -top-6 flex -translate-x-1/2 flex-col items-center text-[11px] font-semibold text-portal-ink' style={{ left: share(tablet) }}>
            {t('analytics.processes.tabletMark')}
            <span className='mt-0.5 h-8 w-0.5 rounded bg-portal-ink' />
          </span>
        )}
      </div>
      <ol className='m-0 grid list-none gap-2 p-0 text-[13px] sm:grid-cols-3'>
        <li className='flex items-center gap-2'>
          <span aria-hidden='true' className='h-2.5 w-2.5 rounded-[3px]' style={{ background: 'var(--an-s1)' }} />
          <span className='text-portal-muted'>{t('analytics.stage.kitchen')}</span>
          <span className='font-plex-mono font-semibold text-portal-ink'>{formatSeconds(kitchen)}</span>
        </li>
        <li className='flex items-center gap-2'>
          <span aria-hidden='true' className='h-2.5 w-2.5 rounded-[3px]' style={{ background: 'var(--an-s3)' }} />
          <span className='text-portal-muted'>{t('analytics.stage.delivery')}</span>
          <span className='font-plex-mono font-semibold text-portal-ink'>{formatSeconds(delivery)}</span>
        </li>
        <li className='flex items-center gap-2'>
          <span aria-hidden='true' className='h-3 w-0.5 rounded bg-portal-ink' />
          <span className='text-portal-muted'>{t('analytics.stage.preparation')}</span>
          <span className='font-plex-mono font-semibold text-portal-ink'>{formatSeconds(tablet)}</span>
        </li>
      </ol>
    </div>
  )
}
