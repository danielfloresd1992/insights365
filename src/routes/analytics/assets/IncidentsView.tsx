import { useTranslation } from 'react-i18next'
import { getAlerts, type AlertsData, type AnalyticsData, type AnalyticsScope } from '@/ajax/analytics.ajax'
import { alertFamily, type FamilyLookId } from '@/libs/alertFamily'
import BarChart from '@/routes/weeklyReport/assets/BarChart'
import { Card, Notice } from '@/routes/weeklyReport/assets/parts'
import LineChart from '../charts/LineChart'
import RankBars from '../charts/RankBars'
import { downloadCsv } from '../csv'
import { OPERATIONAL_HOURS, dayLabel, formatNumber, formatPercent, yearMatters } from '../format'
import { useResource, type Resource } from '../hook/useResource'
import { DataTable, Loaded, Stat, TableToggle } from './ui'

/*  INCIDENCIAS
 *
 *  Dos fuentes. Las de las rotaciones: las demoras que el operador REPORTÓ desde Mesas (primera atención, limpieza,
 *  preparación), los pedidos marcados antes de estar listos, los avisos que se mandaron mientras la mesa esperaba, y
 *  las rotaciones abandonadas (guardadas otro día) y recuperadas (anotadas después). Y las alertas aprobadas del muro,
 *  agrupadas en las seis familias de siempre, por alerta, por hora y por local, con cuántas hubo por cada 100 mesas.
 *  Las demoras van por día con un color fijo por tipo; los porcentajes son sobre las rotaciones (o sobre los pedidos,
 *  en las de preparación).
 */

const KINDS = ['firstAttention', 'cleaning', 'preparation', 'earlyMark'] as const
const KIND_COLOR: Record<(typeof KINDS)[number], string> = { firstAttention: 'var(--an-s1)', cleaning: 'var(--an-s2)', preparation: 'var(--an-s3)', earlyMark: 'var(--an-s4)' }

type IncidentsViewProps = { resource: Resource<AnalyticsData>; scope: AnalyticsScope; scopeKey: string }

export default function IncidentsView({ resource, scope, scopeKey }: IncidentsViewProps) {
  const alerts = useResource(`alerts|${scopeKey}`, signal => getAlerts(scope, signal))
  return (
    <div className='flex flex-col gap-5'>
      <Loaded resource={resource}>{data => <Delays data={data} />}</Loaded>
      <Loaded resource={alerts} skeleton={1}>{data => <Alerts data={data} rotations={resource.data} />}</Loaded>
    </div>
  )
}

function Delays({ data }: { data: AnalyticsData }) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const { totals, rates, daily } = data.incidents
  // yearly = «los días llevan el año»: el rango cruza de año o no es el de hoy
  const yearly = yearMatters(data.from, data.to)
  const number = (value: number) => formatNumber(value, language)

  return (
    <>
      <section aria-label={t('analytics.incidents.kpis')} className='grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3'>
        <Stat label={t('analytics.incidents.kind.firstAttention')} value={number(totals.firstAttention)} sub={t('analytics.incidents.ofRotations', { value: formatPercent(rates.firstAttention, language) })} />
        <Stat label={t('analytics.incidents.kind.cleaning')} value={number(totals.cleaning)} sub={t('analytics.incidents.ofRotations', { value: formatPercent(rates.cleaning, language) })} />
        <Stat label={t('analytics.incidents.kind.preparation')} value={number(totals.preparation)} sub={t('analytics.incidents.ofOrders', { value: formatPercent(rates.preparation, language) })} />
        <Stat label={t('analytics.incidents.kind.earlyMark')} value={number(totals.earlyMark)} sub={t('analytics.incidents.ofOrders', { value: formatPercent(rates.earlyMark, language) })} />
        <Stat label={t('analytics.incidents.warnings')} value={number(totals.firstAttentionWarning + totals.cleaningWarning)} sub={t('analytics.incidents.warningsSub', { attention: totals.firstAttentionWarning, cleaning: totals.cleaningWarning })} />
        <Stat label={t('analytics.incidents.abandoned')} value={number(totals.abandoned)} sub={t('analytics.incidents.recovered', { count: totals.recovered })} />
      </section>

      <Card title={t('analytics.incidents.dailyTitle')} note={t('analytics.incidents.dailyNote')}>
        <LineChart
          label={t('analytics.incidents.dailyTitle')}
          labels={daily.map(item => dayLabel(item.day, language, true, yearly))}
          days={daily.map(item => item.day)}
          series={KINDS.map(kind => ({ key: kind, name: t(`analytics.incidents.short.${kind}`), color: KIND_COLOR[kind], values: daily.map(item => item[kind]) }))}
          format={number}
        />
        <TableToggle onExport={() => downloadCsv('incidencias-por-dia', [t('analytics.table.day'), ...KINDS.map(kind => t(`analytics.incidents.kind.${kind}`))], daily.map(item => [item.day, ...KINDS.map(kind => item[kind])]))}>
          <DataTable
            caption={t('analytics.incidents.dailyTitle')}
            maxHeight={320}
            columns={[{ key: 'day', label: t('analytics.table.day') }, ...KINDS.map(kind => ({ key: kind, label: t(`analytics.incidents.kind.${kind}`), numeric: true }))]}
            rows={daily.map(item => ({ key: item.day, cells: { day: dayLabel(item.day, language, true, yearly), ...Object.fromEntries(KINDS.map(kind => [kind, number(item[kind])])) } }))}
          />
        </TableToggle>
      </Card>

      {data.establishments.length > 1 && (
        <Card title={t('analytics.incidents.byLocalTitle')} note={t('analytics.incidents.byLocalNote')}>
          <RankBars
            label={t('analytics.incidents.byLocalTitle')}
            items={data.establishments
              .filter(row => row.rotations > 0)
              .sort((a, b) => (b.delayRate ?? 0) - (a.delayRate ?? 0))
              .slice(0, 20)
              .map(row => ({ key: row._id, label: row.name, sublabel: t('analytics.incidents.delayedOf', { delayed: row.incidents.firstAttention + row.incidents.cleaning, rotations: row.rotations }), value: row.delayRate }))}
            format={value => formatPercent(value, language)}
            color='var(--an-s2)'
          />
          <TableToggle>
            <DataTable
              caption={t('analytics.incidents.byLocalTitle')}
              maxHeight={420}
              columns={[
                { key: 'name', label: t('analytics.table.local') },
                ...KINDS.map(kind => ({ key: kind, label: t(`analytics.incidents.kind.${kind}`), numeric: true })),
                { key: 'warnings', label: t('analytics.incidents.warnings'), numeric: true },
                { key: 'abandoned', label: t('analytics.incidents.abandoned'), numeric: true },
                { key: 'delayRate', label: t('analytics.compare.metric.delayRate'), numeric: true },
              ]}
              rows={data.establishments.map(row => ({
                key: row._id,
                cells: {
                  name: row.name,
                  ...Object.fromEntries(KINDS.map(kind => [kind, number(row.incidents[kind])])),
                  warnings: number(row.incidents.firstAttentionWarning + row.incidents.cleaningWarning),
                  abandoned: number(row.abandoned),
                  delayRate: formatPercent(row.delayRate, language),
                },
                sort: {
                  name: row.name,
                  ...Object.fromEntries(KINDS.map(kind => [kind, row.incidents[kind]])),
                  warnings: row.incidents.firstAttentionWarning + row.incidents.cleaningWarning,
                  abandoned: row.abandoned,
                  delayRate: row.delayRate,
                },
              }))}
            />
          </TableToggle>
        </Card>
      )}
    </>
  )
}

function Alerts({ data, rotations }: { data: AlertsData; rotations: AnalyticsData | null }) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const number = (value: number) => formatNumber(value, language)
  const familyName = (id: FamilyLookId) => (id === 'otra' ? t('analytics.incidents.otherFamily') : t(`family.${id}`))

  if (!data.total) return <Notice>{t('analytics.incidents.noAlerts')}</Notice>

  // Las categorías del catálogo, juntas en las familias del muro
  const families = new Map<FamilyLookId, number>()
  data.categories.forEach(item => {
    const id = alertFamily(item.category === 'none' ? null : item.category).id
    families.set(id, (families.get(id) ?? 0) + item.n)
  })
  const rotationsByLocal = new Map((rotations?.establishments ?? []).map(row => [row._id, row.rotations]))
  const totalRotations = rotations?.totals.rotations ?? 0
  const peakHour = data.hourly.indexOf(Math.max(...data.hourly))

  return (
    <>
      <section aria-label={t('analytics.incidents.alertsKpis')} className='grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3'>
        <Stat label={t('analytics.incidents.alertsTotal')} value={number(data.total)} sub={t('analytics.incidents.alertsPerDay', { value: formatNumber(data.total / Math.max(1, data.daily.length), language, 1) })} />
        <Stat label={t('analytics.incidents.per100')} value={totalRotations ? formatNumber((data.total / totalRotations) * 100, language, 1) : '—'} sub={t('analytics.incidents.per100Sub')} />
        <Stat label={t('analytics.incidents.alertsPeak')} value={`${String(peakHour).padStart(2, '0')}:00`} sub={t('analytics.incidents.alertsPeakSub', { count: data.hourly[peakHour] })} />
      </section>

      <div className='grid gap-5 lg:grid-cols-2'>
        <Card title={t('analytics.incidents.familiesTitle')}>
          <RankBars
            label={t('analytics.incidents.familiesTitle')}
            items={[...families.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ key: id, label: familyName(id), value: n, note: formatPercent((n / data.total) * 100, language) }))}
            format={number}
            color='var(--an-s7)'
          />
        </Card>
        <Card title={t('analytics.incidents.topAlertsTitle')}>
          <RankBars
            label={t('analytics.incidents.topAlertsTitle')}
            items={data.alerts.slice(0, 10).map(item => ({ key: item._id ?? 'none', label: (language === 'en' ? item.nameEn : item.name) ?? item.name ?? t('analytics.incidents.noCatalog'), sublabel: familyName(alertFamily(item.category === 'none' ? null : item.category).id), value: item.n }))}
            format={number}
            color='var(--an-s7)'
          />
        </Card>
      </div>

      <Card title={t('analytics.incidents.alertsHoursTitle')} note={t('analytics.incidents.alertsHoursNote')}>
        <BarChart
          label={t('analytics.incidents.alertsHoursTitle')}
          categories={OPERATIONAL_HOURS.map(hour => String(hour).padStart(2, '0'))}
          series={[{ name: t('analytics.incidents.alertsTotal'), color: 'bg-[var(--an-s7)]', values: OPERATIONAL_HOURS.map(hour => data.hourly[hour]) }]}
          format={number}
          highlight={OPERATIONAL_HOURS.indexOf(peakHour)}
          height={170}
        />
      </Card>

      {data.establishments.length > 1 && (
        <Card title={t('analytics.incidents.alertsByLocalTitle')} note={t('analytics.incidents.alertsByLocalNote')}>
          <DataTable
            caption={t('analytics.incidents.alertsByLocalTitle')}
            maxHeight={420}
            columns={[
              { key: 'name', label: t('analytics.table.local') },
              { key: 'n', label: t('analytics.incidents.alertsTotal'), numeric: true },
              { key: 'per100', label: t('analytics.incidents.per100'), numeric: true },
              { key: 'top', label: t('analytics.incidents.topFamily') },
            ]}
            rows={data.establishments.map(row => {
              const rotationsOfLocal = rotationsByLocal.get(row._id) ?? 0
              const per100 = rotationsOfLocal ? (row.n / rotationsOfLocal) * 100 : null
              const top = Object.entries(row.categories).sort((a, b) => b[1] - a[1])[0]
              return {
                key: row._id,
                cells: { name: row.name, n: number(row.n), per100: formatNumber(per100, language, 1), top: top ? familyName(alertFamily(top[0] === 'none' ? null : top[0]).id) : '—' },
                sort: { name: row.name, n: row.n, per100, top: top?.[0] ?? null },
              }
            })}
          />
        </Card>
      )}
    </>
  )
}
