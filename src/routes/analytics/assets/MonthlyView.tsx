import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getHistory, runQuery, type HistoryData, type QuerySpec } from '@/ajax/analytics.ajax'
import { Card, Notice } from '@/routes/weeklyReport/assets/parts'
import LineChart from '../charts/LineChart'
import RankBars from '../charts/RankBars'
import { seriesColor } from '../charts/palette'
import { downloadCsv } from '../csv'
import { changeOf, formatNumber, monthEnd, monthKeyLabel, monthName } from '../format'
import { useResource } from '../hook/useResource'
import { DataTable, Loaded, Segmented, Stat, TableToggle } from './ui'

/*  MESES Y AÑOS
 *
 *  Arriba, una línea por año, mes a mes, de una de las dos fuentes: los informes diarios (llevan años; cada informe
 *  dice cuántas mesas se ocuparon en su turno) o las rotaciones de Mesas (más precisas, pero empezaron hace poco). Las
 *  dos sin pedidos para llevar. El mes en curso va a medias y los meses que todavía no llegan, sin dato. Debajo, el
 *  total de cada año con su cambio, y cada local.
 *  Abajo, el detalle día a día de unos meses elegidos (de las rotaciones): diario, o acumulado para ver si un mes va por
 *  delante de otro el mismo día.
 *  El color de cada año y de cada mes es siempre el mismo, lo elija quien lo elija (sale del año, no del puesto).
 */

const yearColor = (year: number) => seriesColor(((year % 8) + 8) % 8)
const monthColor = (month: string) => seriesColor((Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7))) % 8)

type Source = 'reports' | 'rotations'

export default function MonthlyView({ establishments, years, today }: { establishments: string[] | null; years: number[]; today: string }) {
  const key = `history|${establishments?.join(',') ?? 'all'}|${years.join(',')}`
  const resource = useResource(key, signal => getHistory(establishments, years, signal))
  return (
    <div className='flex flex-col gap-5'>
      <Loaded resource={resource}>{data => <Years data={data} today={today} />}</Loaded>
      <MonthDetail establishments={establishments} today={today} />
    </div>
  )
}

function Years({ data, today }: { data: HistoryData; today: string }) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const hasReports = Object.values(data.reports.total).some(months => months.some(value => value > 0))
  const [chosen, setSource] = useState<Source>(hasReports ? 'reports' : 'rotations')
  const source: Source = chosen
  const monthly = source === 'reports' ? data.reports : data.rotations
  const currentYear = Number(today.slice(0, 4))
  const currentMonth = Number(today.slice(5, 7)) - 1
  const number = (value: number) => formatNumber(value, language)
  const months = Array.from({ length: 12 }, (_, index) => monthName(index, language))

  // valuesOf = «los 12 meses de un año», sin dato los que aún no llegan
  const valuesOf = (year: number, source = monthly.total) => (source[String(year)] ?? new Array(12).fill(0)).map((value, month) => (year > currentYear || (year === currentYear && month > currentMonth) ? null : value))
  const totalOf = (year: number) => (valuesOf(year).filter((value): value is number => value !== null)).reduce((sum, value) => sum + value, 0)
  const names = new Map(data.establishments.map(local => [local._id, local.name]))
  const lastYear = data.years[data.years.length - 1]
  const empty = data.years.every(year => totalOf(year) === 0)

  return (
    <>
      <Card title={t('analytics.monthly.title')} note={t(`analytics.monthly.note.${source}`)}>
        <Segmented
          label={t('analytics.monthly.source')}
          value={source}
          onChange={setSource}
          options={[{ value: 'reports', label: t('analytics.monthly.fromReports') }, { value: 'rotations', label: t('analytics.monthly.fromRotations') }]}
        />
        {empty ? (
          <Notice>{t(`analytics.monthly.empty.${source}`)}</Notice>
        ) : (
          <>
            <LineChart
              label={t('analytics.monthly.title')}
              labels={months}
              series={data.years.map(year => ({ key: String(year), name: String(year), color: yearColor(year), values: valuesOf(year) }))}
              format={number}
              height={280}
            />
            {data.years.includes(currentYear) && <p className='m-0 text-[12.5px] text-portal-muted'>{t('analytics.monthly.partial', { month: monthName(currentMonth, language, 'long') })}</p>}
            <TableToggle
              onExport={() => downloadCsv(`rotaciones-por-mes-${source}`, [t('analytics.table.month'), ...data.years.map(String)], months.map((month, index) => [month, ...data.years.map(year => valuesOf(year)[index] ?? '')]))}
            >
              <DataTable
                caption={t('analytics.monthly.title')}
                columns={[{ key: 'month', label: t('analytics.table.month') }, ...data.years.map(year => ({ key: String(year), label: String(year), numeric: true }))]}
                rows={months.map((month, index) => ({
                  key: month,
                  cells: {
                    month,
                    ...Object.fromEntries(data.years.map(year => {
                      const value = valuesOf(year)[index]
                      const reports = data.reports.reports[String(year)]?.[index]
                      return [String(year), value === null ? '—' : source === 'reports' && reports ? <span title={t('analytics.monthly.reportsCount', { count: reports })}>{number(value)}</span> : number(value)]
                    })),
                  },
                }))}
              />
            </TableToggle>
          </>
        )}
      </Card>

      {!empty && (
        <section aria-label={t('analytics.monthly.yearTotals')} className='grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-3'>
          {data.years.map((year, index) => {
            const previousYear = data.years[index - 1]
            // Contra el año anterior, los mismos meses: el año en curso va a medias
            const sameMonths = (other: number) => (monthly.total[String(other)] ?? []).slice(0, year === currentYear ? currentMonth + 1 : 12).reduce((sum, value) => sum + value, 0)
            return (
              <Stat
                key={year}
                label={year === currentYear ? t('analytics.monthly.yearToDate', { year }) : String(year)}
                value={number(totalOf(year))}
                change={previousYear === year - 1 ? changeOf(totalOf(year), sameMonths(previousYear)) : null}
                changeLabel={t('analytics.monthly.vsYear', { year: year - 1 })}
              />
            )
          })}
        </section>
      )}

      {!empty && monthly.byEstablishment.length > 1 && (
        <Card title={t('analytics.monthly.byLocal', { year: lastYear })} note={t('analytics.monthly.byLocalNote')}>
          <RankBars
            label={t('analytics.monthly.byLocal', { year: lastYear })}
            items={monthly.byEstablishment
              .map(row => ({ key: row._id, label: names.get(row._id) ?? row._id, value: (row.years[String(lastYear)] ?? []).reduce((sum, value) => sum + value, 0) }))
              .filter(item => item.value > 0)
              .sort((a, b) => b.value - a.value)
              .slice(0, 15)}
            format={number}
          />
          <TableToggle>
            <DataTable
              caption={t('analytics.monthly.byLocal', { year: lastYear })}
              maxHeight={360}
              columns={[{ key: 'name', label: t('analytics.table.local') }, ...data.years.map(year => ({ key: String(year), label: String(year), numeric: true }))]}
              rows={monthly.byEstablishment.map(row => ({
                key: row._id,
                cells: { name: names.get(row._id) ?? row._id, ...Object.fromEntries(data.years.map(year => [String(year), number((row.years[String(year)] ?? []).reduce((sum, value) => sum + value, 0))])) },
                sort: { name: names.get(row._id) ?? row._id, ...Object.fromEntries(data.years.map(year => [String(year), (row.years[String(year)] ?? []).reduce((sum, value) => sum + value, 0)])) },
              }))}
            />
          </TableToggle>
        </Card>
      )}
    </>
  )
}


// ── EL DETALLE DE UNOS MESES, DÍA A DÍA ──

const MAX_MONTHS = 4
const DAILY: QuerySpec = { metric: 'rotations', groupBy: 'day', splitBy: null, stat: null, weekdays: [], hourFrom: null, hourTo: null, dishType: '', takeOut: 'auto' }

// recentMonths = «los últimos 24 meses», del más nuevo al más viejo
const recentMonths = (today: string) => Array.from({ length: 24 }, (_, index) => {
  const date = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 - index, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
})

function MonthDetail({ establishments, today }: { establishments: string[] | null; today: string }) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const options = recentMonths(today)
  const [months, setMonths] = useState<string[]>(() => [options[0], options[1], options[12]])
  const [mode, setMode] = useState<'daily' | 'cumulative'>('cumulative')
  const sorted = [...months].sort()

  const key = `month-detail|${establishments?.join(',') ?? 'all'}|${sorted.join(',')}`
  const resource = useResource(key, signal => Promise.all(sorted.map(month => {
    const end = monthEnd(month)
    return runQuery({ establishments, from: `${month}-01`, to: end > today ? today : end, shift: null }, DAILY, signal, 31)
  })))

  const toggle = (month: string) => setMonths(current => (current.includes(month) ? (current.length > 1 ? current.filter(item => item !== month) : current) : current.length >= MAX_MONTHS ? current : [...current, month]))

  return (
    <Card title={t('analytics.monthly.detailTitle')} note={t('analytics.monthly.detailNote')}>
      <div className='flex flex-wrap items-center gap-3'>
        <Segmented label={t('analytics.monthly.detailMode')} value={mode} onChange={setMode} options={[{ value: 'cumulative', label: t('analytics.monthly.cumulative') }, { value: 'daily', label: t('analytics.monthly.daily') }]} />
        <label className='flex items-center gap-2 text-[12.5px] text-portal-muted'>
          {t('analytics.monthly.addMonth', { max: MAX_MONTHS })}
          <select
            value=''
            onChange={event => event.target.value && toggle(event.target.value)}
            className='h-8 rounded-[9px] bg-portal-ctl px-2 text-[13px] text-portal-ink ring-1 ring-inset ring-portal-line'
          >
            <option value=''>—</option>
            {options.filter(month => !months.includes(month)).map(month => <option key={month} value={month}>{monthKeyLabel(month, language)}</option>)}
          </select>
        </label>
      </div>
      <ul className='m-0 flex list-none flex-wrap gap-1.5 p-0'>
        {sorted.map(month => (
          <li key={month}>
            <button
              type='button'
              onClick={() => toggle(month)}
              disabled={months.length === 1}
              aria-label={t('analytics.monthly.removeMonth', { month: monthKeyLabel(month, language) })}
              className='inline-flex h-8 items-center gap-2 rounded-full bg-portal-ctl pl-2.5 pr-2 text-[12.5px] font-semibold text-portal-ink ring-1 ring-inset ring-portal-line hover:bg-portal-soft disabled:cursor-default'
            >
              <span aria-hidden='true' className='h-2.5 w-2.5 rounded-full' style={{ background: monthColor(month) }} />
              {monthKeyLabel(month, language)}
              {months.length > 1 && <span aria-hidden='true' className='text-portal-muted'>×</span>}
            </button>
          </li>
        ))}
      </ul>
      <Loaded resource={resource} skeleton={1}>
        {results => {
          const series = results.map((result, index) => {
            const month = sorted[index]
            const byDay = new Map(result.rows.map(row => [Number(row.key.slice(8, 10)), row.value ?? 0]))
            const lastDay = Number(monthEnd(month).slice(8, 10))
            const lastKnown = month === today.slice(0, 7) ? Number(today.slice(8, 10)) : lastDay
            let running = 0
            const values = Array.from({ length: 31 }, (_, day) => {
              if (day + 1 > lastDay || day + 1 > lastKnown) return null
              running += byDay.get(day + 1) ?? 0
              return mode === 'cumulative' ? running : byDay.get(day + 1) ?? 0
            })
            return { key: month, name: monthKeyLabel(month, language), color: monthColor(month), values, total: running }
          })
          return (
            <>
              <LineChart
                label={t('analytics.monthly.detailTitle')}
                labels={Array.from({ length: 31 }, (_, day) => t('analytics.monthly.dayOfMonth', { day: day + 1 }))}
                tick={day => ((day + 1) % 5 === 0 || day === 0 ? String(day + 1) : null)}
                series={series}
                format={value => formatNumber(value, language)}
                height={260}
              />
              <TableToggle onExport={() => downloadCsv('rotaciones-meses-dia-a-dia', [t('analytics.table.day'), ...series.map(item => item.name)], Array.from({ length: 31 }, (_, day) => [day + 1, ...series.map(item => item.values[day] ?? '')]))}>
                <DataTable
                  caption={t('analytics.monthly.detailTitle')}
                  maxHeight={320}
                  columns={[{ key: 'day', label: t('analytics.table.day') }, ...series.map(item => ({ key: item.key, label: item.name, numeric: true }))]}
                  rows={Array.from({ length: 31 }, (_, day) => ({ key: String(day), cells: { day: day + 1, ...Object.fromEntries(series.map(item => [item.key, item.values[day] === null ? '—' : formatNumber(item.values[day], language)])) } }))}
                />
              </TableToggle>
              <p className='m-0 text-[12.5px] text-portal-muted'>
                {series.map(item => `${item.name}: ${formatNumber(item.total, language)}`).join(' · ')}
                {sorted.includes(today.slice(0, 7)) && ` · ${t('analytics.monthly.untilToday', { day: Number(today.slice(8, 10)) })}`}
              </p>
            </>
          )
        }}
      </Loaded>
    </Card>
  )
}
