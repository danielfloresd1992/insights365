import { useTranslation } from 'react-i18next'
import { getForecast, type ForecastData, type MonthProjection } from '@/ajax/analytics.ajax'
import BarChart from '@/routes/weeklyReport/assets/BarChart'
import { Card, Notice } from '@/routes/weeklyReport/assets/parts'
import LineChart from '../charts/LineChart'
import { downloadCsv } from '../csv'
import { addDays, changeOf, dayLabel, formatNumber, hourLabel, monthKeyLabel, weekdayName, weekdayOf } from '../format'
import { useResource } from '../hook/useResource'
import { DataTable, Loaded, Stat, TableToggle } from './ui'

/*  PREDICCIONES: cuántas rotaciones vienen
 *
 *  La API ajusta el modelo con los últimos días COMPLETOS (hasta ayer) y lo devuelve hecho: la cifra esperada de cada
 *  día con su banda del 80 %, cómo acaba este mes (lo real hasta hoy más lo esperado del resto), el mes que viene, los
 *  próximos 7 días, y cuánto acertó escondiéndole las dos últimas semanas (la precisión medida, no prometida). Aquí se
 *  pinta: las cifras arriba, la gráfica de las últimas seis semanas reales seguidas de la predicción (raya discontinua,
 *  con su banda), la tabla día a día con las horas fuertes que se esperan, el peso de cada día de la semana, cada local
 *  por su lado y, al final, cómo se calcula —en palabras— con lo que el modelo no sabe.
 *  No depende del rango de días de la barra: siempre mira hacia delante desde hoy.
 */

const HORIZON = 14
const PAST_DAYS = 42

// monthText = «el mes dentro de una frase»: en español, en minúscula («proyección de dic 2026»)
const monthText = (key: string, language: string) => {
  const text = monthKeyLabel(key, language)
  return language.startsWith('es') ? text.toLocaleLowerCase('es') : text
}

export default function ForecastView({ establishments, today }: { establishments: string[] | null; today: string }) {
  const resource = useResource(`forecast|${establishments?.join(',') || 'all'}|${today}`, signal => getForecast(establishments, HORIZON, signal))
  return <Loaded resource={resource}>{data => <Forecast data={data} />}</Loaded>
}

function Forecast({ data }: { data: ForecastData }) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const number = (value: number) => formatNumber(value, language)
  const range = (low: number, high: number) => t('analytics.forecast.between', { low: number(low), high: number(high) })

  if (!data.available || !data.model || !data.month || !data.nextMonth) {
    return (
      <>
        <Notice>{t(`analytics.forecast.unavailable.${data.reason ?? 'empty'}`, { count: data.days ?? 0, min: 14 })}</Notice>
        <Method />
      </>
    )
  }

  const { model, month, nextMonth, previousMonth, backtest } = data
  const points = model.points

  // La gráfica: las últimas seis semanas reales (sin hoy, que va a medias) y, desde hoy, lo esperado
  const past = data.history.filter(point => !point.partial).slice(-PAST_DAYS)
  const todayPoint = data.history.find(point => point.partial)
  const days = [...past.map(point => point.day), ...points.map(point => point.day)]
  const actual = [...past.map(point => point.value), ...points.map(() => null)]
  const expected = [...past.map(() => null), ...points.map(point => point.value)]
  const low = [...past.map(() => null), ...points.map(point => point.low)]
  const high = [...past.map(() => null), ...points.map(point => point.high)]

  // Los últimos 7 días completos, para comparar con los próximos 7
  const lastWeek = past.slice(-7).reduce((sum, point) => sum + point.value, 0)
  const sign = (value: number) => `${value > 0 ? '+' : ''}${formatNumber(value, language, 1)}`

  return (
    <>
      <section aria-label={t('analytics.forecast.kpis')} className='grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3'>
        <Stat
          label={t('analytics.forecast.thisMonth', { month: monthText(month.month, language) })}
          value={number(month.projected)}
          sub={t('analytics.forecast.thisMonthSub', { actual: number(month.actual), elapsed: month.elapsed, days: month.daysInMonth, range: range(month.low, month.high) })}
          change={previousMonth ? changeOf(month.projected, previousMonth.total) : null}
          changeLabel={previousMonth ? t('analytics.forecast.vs', { what: monthText(previousMonth.month, language) }) : undefined}
        />
        <Stat
          label={t('analytics.forecast.nextWeek')}
          value={number(data.nextWeek ?? 0)}
          sub={t('analytics.forecast.nextWeekSub', { value: number(lastWeek) })}
          change={past.length >= 7 ? changeOf(data.nextWeek ?? 0, lastWeek) : null}
          changeLabel={t('analytics.forecast.vsLastWeek')}
        />
        <Stat label={t('analytics.forecast.nextMonth', { month: monthText(nextMonth.month, language) })} value={number(nextMonth.projected)} sub={range(nextMonth.low, nextMonth.high)} />
        <Stat
          label={t('analytics.forecast.accuracy')}
          value={backtest ? `${formatNumber(backtest.accuracy, language, 1)} %` : '—'}
          sub={backtest ? t('analytics.forecast.accuracySub', { days: backtest.days, coverage: backtest.coverage }) : t('analytics.forecast.accuracyNone')}
        />
        <Stat
          label={t('analytics.forecast.trend')}
          value={sign(model.trendPerWeek)}
          sub={t('analytics.forecast.trendSub', { level: formatNumber(model.level, language, 1) })}
        />
      </section>

      <Card title={t('analytics.forecast.chartTitle')} note={todayPoint ? t('analytics.forecast.chartNoteToday', { value: number(todayPoint.value) }) : t('analytics.forecast.chartNote')}>
        <LineChart
          label={t('analytics.forecast.chartTitle')}
          labels={days.map(day => dayLabel(day, language, true))}
          tick={index => (weekdayOf(days[index]) === 0 ? dayLabel(days[index], language) : null)}
          series={[
            { key: 'actual', name: t('analytics.forecast.actual'), color: 'var(--an-s1)', values: actual },
            { key: 'expected', name: t('analytics.forecast.expected'), color: 'var(--an-s1)', values: expected, dashed: true },
          ]}
          band={{ low, high, name: t('analytics.forecast.band') }}
          marker={{ index: past.length, label: t('analytics.forecast.today') }}
          format={number}
          height={260}
        />
      </Card>

      <div className='grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]'>
        <Card title={t('analytics.forecast.daysTitle', { count: points.length })} note={t('analytics.forecast.daysNote')}>
          <DataTable
            caption={t('analytics.forecast.daysTitle', { count: points.length })}
            maxHeight={460}
            columns={[
              { key: 'day', label: t('analytics.table.day') },
              { key: 'value', label: t('analytics.forecast.expected'), numeric: true },
              { key: 'range', label: t('analytics.forecast.band'), numeric: true },
              { key: 'peaks', label: t('analytics.forecast.peakHours') },
            ]}
            rows={points.map(point => ({
              key: point.day,
              cells: {
                day: <span className='font-medium'>{dayLabel(point.day, language, true)}{point.day === data.today && <span className='ml-1.5 text-[11.5px] font-normal text-portal-muted'>{t('analytics.forecast.today')}</span>}</span>,
                value: number(point.value),
                range: `${number(point.low)}–${number(point.high)}`,
                peaks: point.peakHours?.length ? point.peakHours.map(peak => `${hourLabel(peak.hour)} (${formatNumber(peak.expected, language)})`).join(' · ') : '—',
              },
            }))}
          />
          <button
            type='button'
            onClick={() =>
              downloadCsv('prediccion-por-dia', [t('analytics.table.day'), t('analytics.forecast.expected'), t('analytics.forecast.low'), t('analytics.forecast.high'), t('analytics.forecast.peakHours')], points.map(point => [
                point.day,
                point.value,
                point.low,
                point.high,
                (point.peakHours ?? []).map(peak => `${hourLabel(peak.hour)} ${peak.expected}`).join(' / '),
              ]))
            }
            className='self-end rounded-lg px-2.5 py-1 text-[12.5px] font-semibold text-portal-muted ring-1 ring-inset ring-portal-line hover:bg-portal-ctl hover:text-portal-ink'
          >
            {t('analytics.table.export')}
          </button>
        </Card>

        <Card title={t('analytics.forecast.weekdayTitle')} note={t('analytics.forecast.weekdayNote')}>
          <BarChart
            label={t('analytics.forecast.weekdayTitle')}
            categories={model.weekdayFactors.map((_, index) => weekdayName(index, language, 'short'))}
            series={[{ name: t('analytics.forecast.factor'), color: 'bg-[var(--an-s1)]', values: model.weekdayFactors }]}
            format={value => `×${formatNumber(value, language, 2)}`}
            highlight={model.weekdayFactors.indexOf(Math.max(...model.weekdayFactors))}
            height={190}
          />
          <TableToggle>
            <DataTable
              caption={t('analytics.forecast.weekdayTitle')}
              columns={[{ key: 'weekday', label: t('analytics.table.weekday') }, { key: 'factor', label: t('analytics.forecast.factor'), numeric: true }, { key: 'expected', label: t('analytics.forecast.typical'), numeric: true }]}
              rows={model.weekdayFactors.map((factor, index) => ({
                key: String(index),
                cells: { weekday: weekdayName(index, language), factor: `×${formatNumber(factor, language, 2)}`, expected: formatNumber(model.level * factor, language, 1) },
              }))}
            />
          </TableToggle>
        </Card>
      </div>

      {data.establishments.length > 1 && <Locals data={data} />}

      <Method window={model.window} lastDay={model.lastDay} />
    </>
  )
}

// Locals = «cada local por su lado»: su propio modelo, con sus propias cifras (no se reparten las del total)
function Locals({ data }: { data: ForecastData }) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const number = (value: number | null | undefined) => formatNumber(value, language)
  const projected = (month: MonthProjection | null) => month?.projected ?? null
  const changeText = (row: ForecastData['establishments'][number]) => {
    const change = row.month && row.previousMonth ? changeOf(row.month.projected, row.previousMonth.total) : null
    return change ? `${change.value > 0 ? '+' : ''}${formatNumber(change.value, language, 1)} %` : '—'
  }
  const month = data.month?.month ?? data.today.slice(0, 7)
  const nextMonth = data.nextMonth?.month ?? addDays(`${month}-01`, 31).slice(0, 7)

  const columns = [
    { key: 'name', label: t('analytics.table.local') },
    { key: 'month', label: t('analytics.forecast.thisMonth', { month: monthText(month, language) }), numeric: true },
    { key: 'range', label: t('analytics.forecast.band'), numeric: true },
    { key: 'previous', label: t('analytics.forecast.previousMonth'), numeric: true },
    { key: 'change', label: t('analytics.forecast.change'), numeric: true },
    { key: 'nextWeek', label: t('analytics.forecast.nextWeek'), numeric: true },
    { key: 'nextMonth', label: t('analytics.forecast.nextMonth', { month: monthText(nextMonth, language) }), numeric: true },
    { key: 'trend', label: t('analytics.forecast.trend'), numeric: true },
    { key: 'accuracy', label: t('analytics.forecast.accuracy'), numeric: true },
  ]

  return (
    <Card title={t('analytics.forecast.localsTitle')} note={t('analytics.forecast.localsNote')}>
      <DataTable
        caption={t('analytics.forecast.localsTitle')}
        maxHeight={520}
        columns={columns}
        rows={data.establishments.map(row => {
          const change = row.month && row.previousMonth ? changeOf(row.month.projected, row.previousMonth.total) : null
          return {
            key: row._id,
            cells: {
              name: <span className='block min-w-[10rem] font-medium'>{row.name || row._id}{row.franchise && <span className='block text-[11.5px] font-normal text-portal-muted'>{row.franchise}</span>}</span>,
              month: row.available ? number(projected(row.month)) : <span className='text-[12px] font-sans text-portal-muted'>{t(`analytics.forecast.reasonShort.${row.reason ?? 'empty'}`)}</span>,
              range: row.month ? `${number(row.month.low)}–${number(row.month.high)}` : '—',
              previous: number(row.previousMonth?.total),
              change: changeText(row),
              nextWeek: number(row.nextWeek),
              nextMonth: number(projected(row.nextMonth)),
              trend: row.trendPerWeek === null ? '—' : `${row.trendPerWeek > 0 ? '+' : ''}${formatNumber(row.trendPerWeek, language, 1)}`,
              accuracy: row.accuracy === null ? '—' : `${formatNumber(row.accuracy, language, 1)} %`,
            },
            sort: {
              name: row.name,
              month: projected(row.month),
              range: row.month ? row.month.high - row.month.low : null,
              previous: row.previousMonth?.total ?? null,
              change: change?.value ?? null,
              nextWeek: row.nextWeek,
              nextMonth: projected(row.nextMonth),
              trend: row.trendPerWeek,
              accuracy: row.accuracy,
            },
          }
        })}
      />
      <button
        type='button'
        onClick={() =>
          downloadCsv('prediccion-por-local', columns.map(column => column.label), data.establishments.map(row => [
            row.name,
            row.month?.projected ?? '',
            row.month ? `${row.month.low}-${row.month.high}` : '',
            row.previousMonth?.total ?? '',
            changeText(row),
            row.nextWeek ?? '',
            row.nextMonth?.projected ?? '',
            row.trendPerWeek ?? '',
            row.accuracy ?? '',
          ]))
        }
        className='self-end rounded-lg px-2.5 py-1 text-[12.5px] font-semibold text-portal-muted ring-1 ring-inset ring-portal-line hover:bg-portal-ctl hover:text-portal-ink'
      >
        {t('analytics.table.export')}
      </button>
    </Card>
  )
}

// Method = «cómo se calcula», en palabras, con lo que el modelo no sabe
function Method({ window = 56, lastDay }: { window?: number; lastDay?: string }) {
  const { t, i18n } = useTranslation()
  const steps = ['data', 'weekdays', 'trend', 'band', 'month', 'hours', 'accuracy'] as const
  return (
    <Card title={t('analytics.forecast.methodTitle')} note={lastDay ? t('analytics.forecast.methodNote', { count: window, day: dayLabel(lastDay, i18n.language) }) : undefined}>
      <ol className='m-0 flex list-decimal flex-col gap-2 pl-5 text-[13.5px] leading-relaxed text-portal-ink marker:text-portal-muted'>
        {steps.map(step => <li key={step}>{t(`analytics.forecast.method.${step}`, { count: window })}</li>)}
      </ol>
      <p className='m-0 rounded-xl bg-portal-ctl px-3.5 py-2.5 text-[13px] leading-relaxed text-portal-muted ring-1 ring-inset ring-portal-line'>{t('analytics.forecast.method.limits')}</p>
    </Card>
  )
}
