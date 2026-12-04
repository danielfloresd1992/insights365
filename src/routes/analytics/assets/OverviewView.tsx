import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AnalyticsData } from '@/ajax/analytics.ajax'
import BarChart from '@/routes/weeklyReport/assets/BarChart'
import { Card, Notice } from '@/routes/weeklyReport/assets/parts'
import Heatmap from '../charts/Heatmap'
import LineChart from '../charts/LineChart'
import RankBars from '../charts/RankBars'
import { downloadCsv } from '../csv'
import { OPERATIONAL_HOURS, changeOf, dayLabel, formatNumber, formatPercent, formatSeconds, hourLabel, hourRange, movingAverage, weekdayName } from '../format'
import type { Resource } from '../hook/useResource'
import { DataTable, Loaded, Segmented, Stat, TableToggle } from './ui'

/*  RESUMEN: el rango de un vistazo
 *
 *  Las cifras de arriba comparan con el periodo anterior del mismo largo. Debajo, cada día (con la media de 7 días,
 *  que quita el ruido de la semana), el mapa de calor día × hora —en total o en promedio por día, que es lo justo si el
 *  rango no tiene los mismos lunes que domingos—, las horas y los días más fuertes, cuánto tarda cada paso de la mesa,
 *  cómo se reparten los turnos y, si hay un solo local, sus mesas con más rotaciones. Los gerentes con más toques, siempre.
 */
export default function OverviewView({ resource, single }: { resource: Resource<AnalyticsData>; single: boolean }) {
  return <Loaded resource={resource}>{data => <Overview data={data} single={single} />}</Loaded>
}

function Overview({ data, single }: { data: AnalyticsData; single: boolean }) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const [heatMode, setHeatMode] = useState<'total' | 'average'>('average')
  const number = (value: number) => formatNumber(value, language)
  const { totals, previous, peak } = data

  if (totals.rotations === 0 && totals.takeOut === 0) {
    return <Notice>{t('analytics.empty', { from: dayLabel(data.from, language), to: dayLabel(data.to, language) })}</Notice>
  }

  // Cuántos lunes, martes… tiene el rango: el promedio del mapa de calor divide por ellos
  const weekdayDays = Array.from({ length: 7 }, (_, w) => data.daily.filter(item => (new Date(`${item.day}T12:00:00Z`).getUTCDay() + 6) % 7 === w).length)
  const heat = data.heatmap.map((row, w) => OPERATIONAL_HOURS.map(hour => (heatMode === 'average' ? (weekdayDays[w] ? row[hour] / weekdayDays[w] : 0) : row[hour])))
  const heatFormat = (value: number) => formatNumber(value, language, heatMode === 'average' ? 1 : 0)
  const previousRate = previous.rotations ? (previous.firstTouches / previous.rotations) * 100 : null
  const previousDelay = previous.rotations ? (previous.delayed / previous.rotations) * 100 : null
  const changeLabel = t('analytics.overview.vsPrevious')
  const weekdays = Array.from({ length: 7 }, (_, index) => weekdayName(index, language, 'short'))
  const rotationsSeries = data.daily.map(item => item.rotations)

  return (
    <>
      <section aria-label={t('analytics.overview.kpis')} className='grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-3'>
        <Stat
          label={t('analytics.overview.rotations')}
          value={number(totals.rotations)}
          change={changeOf(totals.rotations, previous.rotations)}
          changeLabel={changeLabel}
          sub={totals.takeOut ? t('analytics.overview.plusTakeOut', { count: totals.takeOut }) : undefined}
        />
        <Stat
          label={t('analytics.overview.perDay')}
          value={formatNumber(totals.perActiveDay, language, 1)}
          change={changeOf(totals.perActiveDay, previous.activeDays ? previous.rotations / previous.activeDays : null)}
          changeLabel={changeLabel}
          sub={t('analytics.overview.activeDays', { count: totals.activeDays, days: data.days })}
        />
        <Stat
          label={t('analytics.overview.peakHour')}
          value={peak.hour === null ? '—' : hourRange(peak.hour)}
          sub={peak.weekday === null ? undefined : t('analytics.overview.peakWeekday', { weekday: weekdayName(peak.weekday, language) })}
        />
        <Stat
          label={t('analytics.overview.bestDay')}
          value={peak.day ? number(peak.day.rotations) : '—'}
          sub={peak.day ? dayLabel(peak.day.day, language, true) : undefined}
        />
        <Stat
          label={t('analytics.overview.firstTouch')}
          value={formatPercent(totals.firstTouchRate, language)}
          change={changeOf(totals.firstTouchRate, previousRate, true)}
          changeLabel={changeLabel}
          points
          sub={t('analytics.overview.otherTouches', { value: formatPercent(totals.otherTouchRate, language) })}
        />
        <Stat
          label={t('analytics.overview.delays')}
          value={formatPercent(totals.delayRate, language)}
          change={changeOf(totals.delayRate, previousDelay, true)}
          changeLabel={changeLabel}
          better='down'
          points
          sub={t('analytics.overview.delayedRotations', { count: totals.delayedRotations })}
        />
      </section>

      <Card title={t('analytics.overview.dailyTitle')} note={t('analytics.overview.dailyNote')}>
        <LineChart
          label={t('analytics.overview.dailyTitle')}
          labels={data.daily.map(item => dayLabel(item.day, language, true))}
          tick={data.daily.length <= 14 ? index => dayLabel(data.daily[index].day, language) : undefined}
          series={[
            { key: 'rotations', name: t('analytics.overview.rotations'), color: 'var(--an-s1)', values: rotationsSeries },
            ...(data.daily.length >= 14 ? [{ key: 'average', name: t('analytics.overview.movingAverage'), color: 'var(--an-s2)', values: movingAverage(rotationsSeries) }] : []),
          ]}
          format={value => formatNumber(value, language, 1)}
          axisFormat={number}
        />
        <TableToggle onExport={() => downloadCsv('rotaciones-por-dia', [t('analytics.table.day'), t('analytics.overview.rotations'), t('analytics.overview.takeOut')], data.daily.map(item => [item.day, item.rotations, item.takeOut]))}>
          <DataTable
            caption={t('analytics.overview.dailyTitle')}
            maxHeight={320}
            columns={[{ key: 'day', label: t('analytics.table.day') }, { key: 'rotations', label: t('analytics.overview.rotations'), numeric: true }, { key: 'takeOut', label: t('analytics.overview.takeOut'), numeric: true }]}
            rows={data.daily.map(item => ({ key: item.day, cells: { day: dayLabel(item.day, language, true), rotations: number(item.rotations), takeOut: number(item.takeOut) }, sort: { day: item.day, rotations: item.rotations, takeOut: item.takeOut } }))}
          />
        </TableToggle>
      </Card>

      <Card title={t('analytics.overview.heatTitle')} note={t('analytics.overview.heatNote')}>
        <Segmented
          label={t('analytics.overview.heatMode')}
          value={heatMode}
          onChange={setHeatMode}
          options={[{ value: 'average', label: t('analytics.overview.heatAverage') }, { value: 'total', label: t('analytics.overview.heatTotal') }]}
        />
        <Heatmap
          label={t('analytics.overview.heatTitle')}
          rows={weekdays}
          columns={OPERATIONAL_HOURS.map(hour => String(hour).padStart(2, '0'))}
          values={heat}
          columnTick={index => index % 2 === 0}
          format={heatFormat}
          cellLabel={(row, column) => `${weekdayName(row, language)} · ${hourRange(OPERATIONAL_HOURS[column])}`}
          legend={{ low: t('analytics.overview.heatLow'), high: t('analytics.overview.heatHigh') }}
        />
        <TableToggle>
          <DataTable
            caption={t('analytics.overview.heatTitle')}
            columns={[{ key: 'hour', label: t('analytics.table.hour') }, ...weekdays.map((name, index) => ({ key: String(index), label: name, numeric: true }))]}
            rows={OPERATIONAL_HOURS.map((hour, column) => ({ key: String(hour), cells: { hour: hourLabel(hour), ...Object.fromEntries(weekdays.map((_, row) => [String(row), heatFormat(heat[row][column])])) } }))}
          />
        </TableToggle>
      </Card>

      <div className='grid gap-5 lg:grid-cols-2'>
        <Card title={t('analytics.overview.hoursTitle')} note={t('analytics.overview.hoursNote')}>
          <BarChart
            label={t('analytics.overview.hoursTitle')}
            categories={OPERATIONAL_HOURS.map(hour => String(hour).padStart(2, '0'))}
            series={[{ name: t('analytics.overview.rotations'), color: 'bg-[var(--an-s1)]', values: OPERATIONAL_HOURS.map(hour => data.hourly[hour]) }]}
            format={number}
            highlight={peak.hour === null ? undefined : OPERATIONAL_HOURS.indexOf(peak.hour)}
            height={180}
          />
        </Card>
        <Card title={t('analytics.overview.weekdayTitle')} note={t('analytics.overview.weekdayNote')}>
          <BarChart
            label={t('analytics.overview.weekdayTitle')}
            categories={weekdays}
            series={[{ name: t('analytics.overview.average'), color: 'bg-[var(--an-s1)]', values: data.weekdayAverage }]}
            format={value => formatNumber(value, language, 1)}
            highlight={peak.weekday ?? undefined}
            height={180}
          />
        </Card>
      </div>

      <Card title={t('analytics.overview.durationsTitle')} note={t('analytics.overview.durationsNote')}>
        <div className='grid gap-3 sm:grid-cols-3'>
          {(['firstAttention', 'cleaning', 'occupancy'] as const).map(key => {
            const stats = data.durations[key]
            return (
              <Stat
                key={key}
                label={t(`analytics.duration.${key}`)}
                value={formatSeconds(stats.median)}
                sub={t('analytics.overview.durationSub', { avg: formatSeconds(stats.avg), p90: formatSeconds(stats.p90), count: stats.n })}
              />
            )
          })}
        </div>
      </Card>

      <div className='grid gap-5 lg:grid-cols-2'>
        <Card title={t('analytics.overview.shiftsTitle')}>
          <ShiftSplit shifts={data.shifts} />
        </Card>
        <Card title={t('analytics.overview.managersTitle')} note={t('analytics.overview.managersNote')}>
          <RankBars
            label={t('analytics.overview.managersTitle')}
            items={data.managers.slice(0, 8).map(item => ({ key: `${item.establishment}|${item.name}`, label: item.name, sublabel: single ? t('analytics.overview.touchedRotations', { count: item.rotations }) : item.establishmentName, value: item.touches }))}
            format={number}
            color='var(--an-s3)'
            empty={t('analytics.overview.noTouches')}
          />
        </Card>
      </div>

      {single && data.tables.length > 0 && (
        <Card title={t('analytics.overview.tablesTitle')} note={t('analytics.overview.tablesNote')}>
          <RankBars
            label={t('analytics.overview.tablesTitle')}
            items={data.tables.slice(0, 12).map(item => ({ key: item.table, label: t('analytics.overview.table', { table: item.table }), value: item.rotations, note: item.occupancy.median === null ? undefined : t('analytics.overview.stay', { value: formatSeconds(item.occupancy.median) }) }))}
            format={number}
          />
        </Card>
      )}
    </>
  )
}

// ShiftSplit = «cómo se reparten las rotaciones entre los turnos»: una barra partida en tres, con su cifra escrita
function ShiftSplit({ shifts }: { shifts: AnalyticsData['shifts'] }) {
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
