import { useState, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { AnalyticsData, DurationStats } from '@/ajax/analytics.ajax'
import { Arrow, Notice } from '@/routes/weeklyReport/assets/parts'
import { TONE } from '@/routes/weeklyReport/assets/tone'
import Heatmap from '../charts/Heatmap'
import LineChart from '../charts/LineChart'
import RankBars from '../charts/RankBars'
import { downloadCsv } from '../csv'
import {
  OPERATIONAL_HOURS,
  changeOf,
  dayLabel,
  rangeParts,
  formatChange,
  formatNumber,
  formatPercent,
  formatSeconds,
  hourLabel,
  hourRange,
  linearTrend,
  movingAverage,
  operationalToday,
  weekdayName,
  weekdayOf,
  yearMatters,
  type Change,
} from '../format'
import type { Resource } from '../hook/useResource'
import { DataTable, Loaded, Segmented, ShiftSplit, TableToggle } from './ui'

/*  RESUMEN · LA LECTURA (propuesta A, elegida el 2026-12-09)
 *
 *  El rango contado en orden, como se lee: arriba, lo que pasó en una frase con sus cuatro cifras; debajo, cuatro
 *  capítulos que contestan una pregunta cada uno —cuánto movimiento hubo, cuándo se llena el salón, cuánto tarda cada
 *  paso de la mesa y quién estuvo en las mesas—, cada uno con su conclusión escrita a la izquierda y la gráfica a la
 *  derecha. La barra de filtros lleva un índice que salta entre capítulos (ChapterLinks).
 *
 *  Tres cosas que la versión anterior hacía mal y aquí no: la gráfica de días empieza cuando hay rotaciones (los días
 *  de antes van en un tramo rayado, «sin registro»), el volumen no se compara con un periodo casi vacío (se dice en
 *  palabras cuántas hubo), y las horas y los días de la semana van en los bordes del mapa de calor en vez de en dos
 *  gráficas aparte. Las frases salen de los datos; si falta uno, la frase se calla. Solo pinta.
 */

// CHAPTERS = «los cuatro capítulos, en orden»: el id es el ancla a la que salta el índice
const CHAPTERS = [
  { id: 'analitica-volumen', key: 'volume' },
  { id: 'analitica-horarios', key: 'hours' },
  { id: 'analitica-tiempos', key: 'times' },
  { id: 'analitica-equipo', key: 'team' },
] as const

// SKIP_EMPTY_DAYS = «cuántos días vacíos al principio hacen falta para apartarlos en el tramo «sin registro»»
const SKIP_EMPTY_DAYS = 3
// NO_BASE_RATIO = «a partir de cuántas veces lo de antes el volumen no se compara»: de 11 a 3105 no dice nada
const NO_BASE_RATIO = 10
const CHART_HEIGHT = 260
// PLOT_PAD = «los márgenes de arriba y de abajo de LineChart»: el tramo «sin registro» mide lo que su área de dibujo
const PLOT_PAD = { top: 14, bottom: 28 }

export default function ReadingView({ resource, single }: { resource: Resource<AnalyticsData>; single: boolean }) {
  return <Loaded resource={resource}>{data => <Reading data={data} single={single} />}</Loaded>
}

// ChapterLinks = «el índice de los capítulos», en la barra de filtros: salta a cada uno sin cambiar la dirección
export function ChapterLinks() {
  const { t } = useTranslation()
  const go = (id: string) => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById(id)?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' })
  }
  return (
    <nav aria-label={t('analytics.reading.chapters')} className='ml-auto flex flex-wrap items-center gap-1.5'>
      {CHAPTERS.map((chapter, index) => (
        <button
          key={chapter.id}
          type='button'
          onClick={() => go(chapter.id)}
          className='inline-flex h-11 items-center gap-2 rounded-full bg-portal-surface px-3.5 text-[13.5px] font-semibold text-portal-ink ring-1 ring-inset ring-portal-line hover:bg-portal-soft focus-visible:outline-2 focus-visible:outline-portal-ink dark:bg-portal-ctl'
        >
          <span className='font-plex-mono text-[12px] font-medium text-portal-muted'>{String(index + 1).padStart(2, '0')}</span>
          {t(`analytics.reading.chapter.${chapter.key}`)}
        </button>
      ))}
    </nav>
  )
}

// DesignSwitch = «la píldora para comparar con el resumen de antes» (?resumen=antes). Se quita cuando se dé por bueno.
export function DesignSwitch({ before, onChange }: { before: boolean; onChange: (before: boolean) => void }) {
  const { t } = useTranslation()
  return (
    <div className='pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4'>
      <div role='radiogroup' aria-label={t('analytics.reading.design')} className='pointer-events-auto flex items-center gap-1 rounded-full bg-portal-surface p-1 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.45)] ring-1 ring-inset ring-portal-line'>
        <span className='pl-3 pr-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-portal-muted'>{t('analytics.reading.design')}</span>
        {[false, true].map(value => (
          <button
            key={String(value)}
            type='button'
            role='radio'
            aria-checked={before === value}
            onClick={() => onChange(value)}
            className={`h-10 rounded-full px-4 text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-portal-ink ${before === value ? 'bg-portal-ink text-portal-page' : 'text-portal-ink hover:bg-portal-soft'}`}
          >
            {t(value ? 'analytics.reading.designBefore' : 'analytics.reading.designNew')}
          </button>
        ))}
      </div>
    </div>
  )
}

// Volume = «las rotaciones que cuenta el resumen»: las del resumen de los informes diarios si la API las trae; si no
// (una API anterior, o no pudo leerlos), las de Mesas. `daily` va alineado con data.daily (null = día sin informe);
// `reports`, cuántos informes hubo cada día (null con Mesas). Los porcentajes, las horas, los tiempos y los toques
// siguen saliendo de las rotaciones de Mesas.
type Volume = {
  daily: (number | null)[]
  reports: number[] | null
  rotations: number
  activeDays: number
  perActiveDay: number | null
  peakDay: { day: string; rotations: number } | null
  previous: number
}

const volumeOf = (data: AnalyticsData): Volume =>
  data.reports
    ? { ...data.reports, previous: data.reports.previous.rotations }
    : {
        daily: data.daily.map(item => item.rotations),
        reports: null,
        rotations: data.totals.rotations,
        activeDays: data.totals.activeDays,
        perActiveDay: data.totals.perActiveDay,
        peakDay: data.peak.day,
        previous: data.previous.rotations,
      }

function Reading({ data, single }: { data: AnalyticsData; single: boolean }) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const [heatMode, setHeatMode] = useState<'total' | 'average'>('average')
  const number = (value: number) => formatNumber(value, language)
  // inline = «un nombre de día dentro de una frase»: en español, en minúscula
  const inline = (name: string) => (language.startsWith('es') ? name.toLocaleLowerCase('es') : name)
  const { totals, previous, peak } = data
  const volume = volumeOf(data)
  // dayOf = «un día suelto del rango», con el año si el rango cruza de año o no es el de hoy (yearMatters)
  const yearly = yearMatters(data.from, data.to)
  const dayOf = (day: string, weekday = false) => dayLabel(day, language, weekday, yearly)

  if (volume.rotations === 0 && totals.rotations === 0 && totals.takeOut === 0) {
    return <Notice>{t('analytics.empty', rangeParts(data.from, data.to, language))}</Notice>
  }

  // ── Lo que pasó ──
  const previousRate = previous.rotations ? (previous.firstTouches / previous.rotations) * 100 : null
  const previousDelay = previous.rotations ? (previous.delayed / previous.rotations) * 100 : null
  const touchChange = changeOf(totals.firstTouchRate, previousRate, true)
  const delayChange = changeOf(totals.delayRate, previousDelay, true)
  const volumeChange = changeOf(volume.rotations, volume.previous)
  const noBase = volume.previous === 0 || volume.rotations / volume.previous >= NO_BASE_RATIO
  const previousSpan = rangeParts(previous.from, previous.to, language)
  const bold = { b: <strong className='font-bold text-portal-ink' /> }

  // ── Volumen: los días vacíos del principio se apartan; hoy, si está en el rango, va señalado (todavía no acaba) ──
  const firstIndex = data.daily.findIndex((item, index) => (volume.daily[index] ?? 0) > 0 || item.takeOut > 0)
  const skip = firstIndex >= SKIP_EMPTY_DAYS ? firstIndex : 0
  const shown = data.daily.slice(skip)
  const rotations = volume.daily.slice(skip)
  // Hoy (si está en el rango, es el último) aún no termina: no entra en la media ni en los promedios de la semana
  const today = operationalToday()
  const todayIndex = shown.findIndex(item => item.day === today)
  const closed = todayIndex >= 0 ? rotations.slice(0, todayIndex) : rotations
  const average = closed.length >= 10 ? [...movingAverage(closed), ...(todayIndex >= 0 ? [null] : [])] : null
  const averageValues = (average ?? []).filter((value): value is number => value !== null)
  // La línea de tendencia (pedido del usuario, 2026-12-09): la recta de Excel sobre los días cerrados, sin hoy
  const fitted = linearTrend(closed)
  const trend = fitted ? [...fitted.values, ...(todayIndex >= 0 ? [null] : [])] : null
  const trendValues = (fitted?.values ?? []).filter((value): value is number => value !== null)
  const trendFrom = trendValues.length ? number(trendValues[0]) : null
  const trendTo = trendValues.length ? number(trendValues[trendValues.length - 1]) : null
  const trendWay = trendFrom === trendTo ? 'flat' : (fitted?.perDay ?? 0) > 0 ? 'up' : 'down'
  const best = volume.peakDay
  const bestIndex = best ? shown.findIndex(item => item.day === best.day) : -1
  const activeDays = shown.flatMap((item, index) => ((rotations[index] ?? 0) > 0 && item.day !== today ? [{ day: item.day, rotations: rotations[index] ?? 0 }] : []))
  const weekend = activeDays.filter(item => weekdayOf(item.day) >= 5)
  const workdays = activeDays.filter(item => weekdayOf(item.day) < 5)
  const meanOf = (list: { rotations: number }[]) => list.reduce((sum, item) => sum + item.rotations, 0) / list.length
  const volumeNote = [
    best ? t('analytics.reading.volumeBest', { day: dayOf(best.day, true), count: best.rotations, value: number(best.rotations) }) : null,
    weekend.length && workdays.length ? t('analytics.reading.volumeWeek', { weekend: number(meanOf(weekend)), workdays: number(meanOf(workdays)) }) : null,
    averageValues.length >= 2 ? t('analytics.reading.volumeTrend', { from: number(averageValues[0]), to: number(averageValues[averageValues.length - 1]) }) : null,
    trendFrom !== null && trendTo !== null ? t(`analytics.reading.volumeTrendLine.${trendWay}`, { from: trendFrom, to: trendTo }) : null,
  ].filter(Boolean).join(' ')

  // ── Horarios: el mapa de calor, en promedio por día (lo justo si el rango no tiene tantos lunes como domingos) ──
  const weekdayDays = Array.from({ length: 7 }, (_, w) => data.daily.filter(item => weekdayOf(item.day) === w).length)
  const heat = data.heatmap.map((row, w) => OPERATIONAL_HOURS.map(hour => (heatMode === 'average' ? (weekdayDays[w] ? row[hour] / weekdayDays[w] : 0) : row[hour])))
  const heatFormat = (value: number) => formatNumber(value, language, heatMode === 'average' ? 1 : 0)
  const strongest = heat.reduce<{ at: [number, number] | null; value: number }>(
    (best, row, w) => row.reduce((inner, value, column) => (value > inner.value ? { at: [w, column], value } : inner), best),
    { at: null, value: 0 },
  ).at
  const weekdays = Array.from({ length: 7 }, (_, index) => weekdayName(index, language, 'short'))
  const hoursNote = [
    peak.hour !== null && peak.weekday !== null ? t('analytics.reading.hoursPeak', { hour: hourRange(peak.hour), weekday: inline(weekdayName(peak.weekday, language)) }) : null,
    strongest ? t('analytics.reading.hoursCell', { weekday: inline(weekdayName(strongest[0], language)), hour: hourRange(OPERATIONAL_HOURS[strongest[1]]) }) : null,
    t('analytics.reading.hoursMargins'),
  ].filter(Boolean).join(' ')

  // ── Tiempos: primera atención y limpieza comparten escala (las dos en minutos); el tiempo en mesa, la suya ──
  const { firstAttention, cleaning, occupancy } = data.durations
  const minutesScale = Math.max(firstAttention.p90 ?? 0, cleaning.p90 ?? 0, 1) * 1.1
  const stayScale = Math.max(occupancy.p90 ?? 0, 1) * 1.1
  const timesNote = [
    firstAttention.median !== null && firstAttention.p90 !== null ? t('analytics.reading.timesFirst', { median: formatSeconds(firstAttention.median), p90: formatSeconds(firstAttention.p90) }) : null,
    data.incidents.rates.firstAttention !== null ? t('analytics.reading.timesDelays', { value: formatPercent(data.incidents.rates.firstAttention, language) }) : null,
  ].filter(Boolean).join(' ')

  // ── Equipo ──
  const managers = data.managers.slice(0, 8)
  const touchMax = Math.max(1, ...managers.map(item => item.touches))
  const teamNote = totals.firstTouchRate !== null
    ? t(totals.otherTouchRate !== null ? 'analytics.reading.teamNote' : 'analytics.reading.teamFirst', { first: formatPercent(totals.firstTouchRate, language), other: formatPercent(totals.otherTouchRate, language) })
    : t('analytics.overview.noTouches')

  return (
    <>
      <section aria-label={t('analytics.overview.kpis')} className='flex flex-wrap gap-8 rounded-[28px] bg-portal-surface p-6 ring-1 ring-inset ring-portal-line sm:p-9'>
        <div className='flex min-w-0 flex-[999_1_520px] flex-col gap-4'>
          <p className='m-0 text-xs font-semibold uppercase tracking-[0.08em] text-[#177406] dark:text-[#29c50c]'>
            {t('analytics.reading.happened', rangeParts(data.from, data.to, language))}
          </p>
          <p className='m-0 text-[clamp(1.45rem,2.5vw,2.1rem)] font-medium leading-[1.24] tracking-[-0.02em] text-portal-ink text-pretty'>
            <Trans i18nKey='analytics.reading.lead' count={volume.activeDays} values={{ rotations: number(volume.rotations), perDay: number(volume.perActiveDay ?? 0) }} components={bold} />
            {totals.takeOut > 0 && <> {t('analytics.reading.leadTakeOut', { count: totals.takeOut, value: number(totals.takeOut) })}</>}
            {peak.hour !== null && peak.weekday !== null && (
              <> <Trans i18nKey='analytics.reading.leadPeak' values={{ hour: hourRange(peak.hour), weekday: inline(weekdayName(peak.weekday, language)) }} components={bold} /></>
            )}
            {delayChange && (
              <> <Trans i18nKey={`analytics.reading.leadDelay.${delayChange.direction}`} values={{ value: formatNumber(Math.abs(delayChange.value), language, 1), rate: formatPercent(totals.delayRate, language) }} components={bold} /></>
            )}
          </p>
          <p className='m-0 max-w-[660px] text-[14.5px] leading-relaxed text-portal-muted text-pretty'>
            {skip > 0 && <>{t('analytics.reading.firstRecord', { day: dayOf(shown[0].day) })} </>}
            {noBase
              ? t('analytics.reading.noBase', { ...previousSpan, count: volume.previous, value: number(volume.previous) })
              : volumeChange && t(`analytics.reading.vsPrevious.${volumeChange.direction}`, { ...previousSpan, value: formatPercent(Math.abs(volumeChange.value), language) })}
          </p>
        </div>
        <dl className='m-0 grid min-w-0 flex-[1_1_400px] grid-cols-2 gap-px self-start overflow-hidden rounded-[18px] bg-portal-line ring-1 ring-inset ring-portal-line'>
          <Figure label={t('analytics.overview.firstTouch')} value={formatPercent(totals.firstTouchRate, language)} change={touchChange} sub={totals.otherTouchRate === null ? undefined : t('analytics.reading.followUp', { value: formatPercent(totals.otherTouchRate, language) })} />
          <Figure label={t('analytics.overview.delays')} value={formatPercent(totals.delayRate, language)} change={delayChange} better='down' sub={t('analytics.reading.delayedTables', { count: totals.delayedRotations, value: number(totals.delayedRotations) })} />
          <Figure label={t('analytics.overview.peakHour')} value={peak.hour === null ? '—' : hourRange(peak.hour)} small sub={peak.weekday === null ? undefined : t('analytics.overview.peakWeekday', { weekday: weekdayName(peak.weekday, language) })} />
          <Figure
            label={t('analytics.overview.bestDay')}
            value={best ? number(best.rotations) : '—'}
            sub={best ? (volume.perActiveDay ? t('analytics.reading.aboveAverage', { day: dayOf(best.day, true), value: formatPercent((best.rotations / volume.perActiveDay - 1) * 100, language) }) : dayOf(best.day, true)) : undefined}
          />
        </dl>
      </section>

      <Chapter index={0} title={t('analytics.reading.volumeTitle')} note={volumeNote}>
        <Panel>
          <div className='flex min-w-0 items-end gap-3'>
            {skip > 0 && (
              <div
                aria-hidden='true'
                className='hidden w-[88px] flex-none items-end rounded-xl p-2.5 text-[11.5px] leading-snug text-portal-muted ring-1 ring-inset ring-portal-line sm:flex'
                style={{ height: CHART_HEIGHT - PLOT_PAD.top - PLOT_PAD.bottom, marginBottom: PLOT_PAD.bottom, background: 'repeating-linear-gradient(135deg, var(--color-portal-surface) 0 6px, var(--color-portal-soft) 6px 8px)' }}
              >
                {t('analytics.reading.noRecord', rangeParts(data.daily[0].day, data.daily[skip - 1].day, language))}
              </div>
            )}
            <div className='min-w-0 flex-1'>
              <LineChart
                label={t('analytics.overview.dailyTitle')}
                labels={shown.map(item => dayOf(item.day, true))}
                days={shown.map(item => item.day)}
                series={[
                  { key: 'rotations', name: t('analytics.overview.rotations'), color: 'var(--an-s1)', values: rotations },
                  ...(average ? [{ key: 'average', name: t('analytics.overview.movingAverage'), color: 'var(--an-s2)', values: average }] : []),
                  //  Una referencia, no una serie: gris y discontinua, para no confundirse con las dos de arriba
                  ...(trend ? [{ key: 'trend', name: t('analytics.overview.trend'), color: 'var(--color-portal-muted)', values: trend, dashed: true }] : []),
                ]}
                highlight={bestIndex >= 0 && best ? { index: bestIndex, label: t('analytics.reading.bestMark', { day: dayOf(best.day, true), value: number(best.rotations) }) } : undefined}
                marker={todayIndex >= 0 ? { index: todayIndex, label: t('analytics.reading.today') } : undefined}
                format={value => formatNumber(value, language, 1)}
                axisFormat={number}
                height={CHART_HEIGHT}
              />
            </div>
          </div>
          {data.reports !== undefined && (
            <p className='m-0 text-[12.5px] leading-relaxed text-portal-muted'>{t(data.reports ? 'analytics.reading.volumeSource' : 'analytics.reading.volumeSourceFailed')}</p>
          )}
          <TableToggle
            onExport={() =>
              downloadCsv(
                'rotaciones-por-dia',
                [t('analytics.table.day'), t('analytics.overview.rotations'), ...(volume.reports ? [t('analytics.reading.reportsColumn')] : []), t('analytics.overview.takeOut')],
                data.daily.map((item, index) => [item.day, volume.daily[index] ?? '', ...(volume.reports ? [volume.reports[index]] : []), item.takeOut]),
              )
            }
          >
            <DataTable
              caption={t('analytics.overview.dailyTitle')}
              maxHeight={320}
              columns={[
                { key: 'day', label: t('analytics.table.day') },
                { key: 'rotations', label: t('analytics.overview.rotations'), numeric: true },
                ...(volume.reports ? [{ key: 'reports', label: t('analytics.reading.reportsColumn'), numeric: true }] : []),
                { key: 'takeOut', label: t('analytics.overview.takeOut'), numeric: true },
              ]}
              rows={data.daily.map((item, index) => {
                const count = volume.daily[index]
                const reports = volume.reports?.[index] ?? 0
                return {
                  key: item.day,
                  cells: { day: dayOf(item.day, true), rotations: count === null ? '—' : number(count), reports: number(reports), takeOut: number(item.takeOut) },
                  sort: { day: item.day, rotations: count ?? -1, reports, takeOut: item.takeOut },
                }
              })}
            />
          </TableToggle>
        </Panel>
        {single && data.tables.length > 0 && (
          <Panel title={t('analytics.overview.tablesTitle')}>
            <RankBars
              label={t('analytics.overview.tablesTitle')}
              items={data.tables.slice(0, 12).map(item => ({ key: item.table, label: t('analytics.overview.table', { table: item.table }), value: item.rotations, note: item.occupancy.median === null ? undefined : t('analytics.overview.stay', { value: formatSeconds(item.occupancy.median) }) }))}
              format={number}
            />
          </Panel>
        )}
      </Chapter>

      <Chapter
        index={1}
        title={t('analytics.reading.hoursTitle')}
        note={hoursNote}
        aside={
          <Segmented
            label={t('analytics.overview.heatMode')}
            value={heatMode}
            onChange={setHeatMode}
            size='md'
            options={[{ value: 'average', label: t('analytics.overview.heatAverage') }, { value: 'total', label: t('analytics.overview.heatTotal') }]}
          />
        }
      >
        <Panel>
          <Heatmap
            label={t('analytics.overview.heatTitle')}
            rows={weekdays}
            columns={OPERATIONAL_HOURS.map(hour => String(hour).padStart(2, '0'))}
            values={heat}
            columnTick={index => index % 2 === 0}
            format={heatFormat}
            cellLabel={(row, column) => `${weekdayName(row, language)} · ${hourRange(OPERATIONAL_HOURS[column])}`}
            legend={{ low: t('analytics.overview.heatLow'), high: t('analytics.overview.heatHigh') }}
            mark={strongest}
            margins={{
              columns: OPERATIONAL_HOURS.map(hour => data.hourly[hour] ?? 0),
              rows: data.weekdayAverage,
              format: value => formatNumber(value, language, value < 10 ? 1 : 0),
              columnName: t('analytics.reading.hourTotal'),
              rowName: t('analytics.reading.weekdayAverage'),
            }}
          />
          <TableToggle>
            <DataTable
              caption={t('analytics.overview.heatTitle')}
              columns={[{ key: 'hour', label: t('analytics.table.hour') }, ...weekdays.map((name, index) => ({ key: String(index), label: name, numeric: true })), { key: 'total', label: t('analytics.reading.hourTotal'), numeric: true }]}
              rows={OPERATIONAL_HOURS.map((hour, column) => ({ key: String(hour), cells: { hour: hourLabel(hour), ...Object.fromEntries(weekdays.map((_, row) => [String(row), heatFormat(heat[row][column])])), total: number(data.hourly[hour] ?? 0) } }))}
            />
          </TableToggle>
        </Panel>
      </Chapter>

      <Chapter index={2} title={t('analytics.reading.timesTitle')} note={timesNote || t('analytics.reading.timesLegend')}>
        <Panel>
          <ol className='m-0 flex list-none flex-wrap items-center gap-2 p-0 text-[13px] text-portal-muted'>
            {(['seated', 'served', 'eats', 'leaves', 'cleaned'] as const).map((step, index) => (
              <li key={step} className='flex items-center gap-2'>
                {index > 0 && <span aria-hidden='true'>→</span>}
                <span className={`rounded-full bg-portal-ctl px-3 py-1.5 dark:bg-portal-soft ${step === 'seated' || step === 'leaves' ? '' : 'font-semibold text-portal-ink'}`}>{t(`analytics.reading.lifecycle.${step}`)}</span>
              </li>
            ))}
          </ol>
          <div className='flex flex-col gap-5 pt-2'>
            <Strip name={t('analytics.duration.firstAttention')} stats={firstAttention} scale={minutesScale} />
            <Strip name={t('analytics.duration.cleaning')} stats={cleaning} scale={minutesScale} />
            <div className='border-t border-portal-line pt-5'>
              <Strip name={t('analytics.duration.occupancy')} stats={occupancy} scale={stayScale} />
            </div>
          </div>
          <p className='m-0 flex items-center gap-2 text-[12.5px] text-portal-muted'>
            <span aria-hidden='true' className='h-3 w-[3px] rounded-sm bg-portal-ink' />
            {t('analytics.reading.timesLegend')}
          </p>
        </Panel>
      </Chapter>

      <Chapter index={3} title={t('analytics.reading.teamTitle')} note={teamNote} aside={<ShiftSplit shifts={data.shifts} />}>
        <Panel title={t('analytics.overview.managersTitle')}>
          {managers.length === 0 ? (
            <p className='m-0 text-[13.5px] text-portal-muted'>{t('analytics.overview.noTouches')}</p>
          ) : (
            <DataTable
              caption={t('analytics.overview.managersTitle')}
              columns={[
                { key: 'name', label: t('analytics.reading.manager') },
                ...(single ? [] : [{ key: 'local', label: t('analytics.reading.local') }]),
                { key: 'touches', label: t('analytics.reading.touches'), numeric: true },
                { key: 'rotations', label: t('analytics.reading.touchedTables'), numeric: true },
              ]}
              rows={managers.map(item => ({
                key: `${item.establishment}|${item.name}`,
                cells: {
                  name: <span className='font-semibold'>{item.name}</span>,
                  local: <span className='text-portal-muted'>{item.establishmentName}</span>,
                  touches: (
                    <span className='inline-flex items-center justify-end gap-2'>
                      <span aria-hidden='true' className='h-2 rounded-full bg-[var(--an-s3)]' style={{ width: Math.max(4, (item.touches / touchMax) * 56) }} />
                      {number(item.touches)}
                    </span>
                  ),
                  rotations: number(item.rotations),
                },
                sort: { name: item.name, local: item.establishmentName, touches: item.touches, rotations: item.rotations },
              }))}
            />
          )}
        </Panel>
      </Chapter>
    </>
  )
}

// Chapter = «un capítulo»: a la izquierda su número, su pregunta y su conclusión; a la derecha lo que la sostiene
function Chapter({ index, title, note, aside, children }: { index: number; title: string; note: string; aside?: ReactNode; children: ReactNode }) {
  const { t } = useTranslation()
  const chapter = CHAPTERS[index]
  return (
    <section id={chapter.id} aria-labelledby={`${chapter.id}-titulo`} className='flex scroll-mt-4 flex-wrap gap-x-10 gap-y-5 border-t border-portal-line pt-8'>
      <div className='flex min-w-0 flex-[1_1_260px] flex-col gap-3 lg:max-w-[340px]'>
        <p className='m-0 text-xs font-semibold uppercase tracking-[0.08em] text-portal-muted'>
          {`${String(index + 1).padStart(2, '0')} · ${t(`analytics.reading.chapter.${chapter.key}`)}`}
        </p>
        <h2 id={`${chapter.id}-titulo`} className='m-0 text-[1.65rem] font-semibold leading-[1.15] tracking-[-0.02em] text-portal-ink text-balance'>{title}</h2>
        {note && <p className='m-0 text-[15px] leading-relaxed text-portal-muted text-pretty'>{note}</p>}
        {aside && <div className='pt-1'>{aside}</div>}
      </div>
      <div className='flex min-w-0 flex-[999_1_560px] flex-col gap-4'>{children}</div>
    </section>
  )
}

// Panel = «la tarjeta de una gráfica», con título si lo necesita
function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className='flex min-w-0 flex-col gap-4 rounded-[20px] bg-portal-surface p-5 ring-1 ring-inset ring-portal-line sm:p-6'>
      {title && <h3 className='m-0 text-[15px] font-semibold text-portal-ink'>{title}</h3>}
      {children}
    </div>
  )
}

// Figure = «una de las cuatro cifras de arriba»: el cambio va en píldora (azul si mejora, naranja si empeora, con
// flecha: nunca solo el color) y su contexto al lado; si no caben, parten línea dentro de la casilla
function Figure({ label, value, change = null, better = 'up', sub, small = false }: { label: string; value: string; change?: Change; better?: 'up' | 'down'; sub?: string; small?: boolean }) {
  const { i18n } = useTranslation()
  const tone = !change || change.direction === 'flat' ? TONE.same : change.direction === better ? TONE.better : TONE.worse
  return (
    <div className='flex min-w-0 flex-col gap-1.5 bg-portal-ctl p-[18px] dark:bg-portal-soft'>
      <dt className='text-[12.5px] leading-snug text-portal-muted'>{label}</dt>
      <dd className={`m-0 font-plex-mono font-semibold leading-tight tracking-[-0.02em] text-portal-ink [overflow-wrap:anywhere] ${small ? 'text-[1.3rem]' : 'text-[1.6rem]'}`}>{value}</dd>
      {(change || sub) && (
        <dd className='m-0 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px]'>
          {change && (
            <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-semibold ${tone.pill}`}>
              <Arrow direction={change.direction} size={12} />
              {formatChange(change, true, i18n.language)}
            </span>
          )}
          {sub && <span className='text-portal-muted'>{sub}</span>}
        </dd>
      )}
    </div>
  )
}

// Strip = «cuánto tarda un paso»: la barra llega hasta el 90 % de las mesas y la raya marca la mediana; la cifra
// grande es la mediana
function Strip({ name, stats, scale }: { name: string; stats: DurationStats; scale: number }) {
  const { t, i18n } = useTranslation()
  const at = (value: number) => `${Math.min(100, (value / scale) * 100)}%`
  return (
    <div className='flex flex-wrap items-center gap-x-5 gap-y-2'>
      <div className='flex min-w-0 flex-[0_1_210px] flex-col gap-0.5'>
        <span className='text-sm font-semibold text-portal-ink'>{name}</span>
        <span className='text-[12.5px] leading-snug text-portal-muted'>
          {stats.n ? t('analytics.reading.timesSub', { avg: formatSeconds(stats.avg), p90: formatSeconds(stats.p90), count: stats.n, value: formatNumber(stats.n, i18n.language) }) : '—'}
        </span>
      </div>
      <div aria-hidden='true' className='relative h-[30px] min-w-0 flex-[1_1_240px] rounded-lg bg-portal-ctl dark:bg-portal-soft'>
        {stats.p90 !== null && <span className='absolute left-0 top-[7px] h-4 rounded-r-md' style={{ width: at(stats.p90), background: 'var(--an-heat-3)' }} />}
        {stats.median !== null && <span className='absolute top-[3px] h-6 w-[3px] -translate-x-1/2 rounded-sm bg-portal-ink' style={{ left: at(stats.median) }} />}
      </div>
      <span className='ml-auto min-w-[120px] flex-none text-right font-plex-mono text-lg font-semibold text-portal-ink'>{formatSeconds(stats.median)}</span>
    </div>
  )
}
