import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { FullEstablishment } from '@/ajax/establishments.ajax'
import { useWeekLoads } from '../hook/useWeekLoads'
import { WEEKS, buildMatrix, firstToOpen, sortRows, type Cell, type Change, type LocalWeeks, type Matrix, type MatrixRow, type Sort } from '../interweekMatrix'
import { METRICS, addWeeks, formatMetric, isoWeekOf, summarize, type Metric, type MetricId } from '../weekData'
import { Arrow, Notice, Progress } from './parts'
import { TONE } from './tone'

/*  EL INTERSEMANAL DE TODOS LOS LOCALES (propuesta A, «La matriz», del lienzo del 2026-12-09)
 *
 *  Sustituye al relieve 3D cuando se miran todos los locales de quien entra a la vez:
 *  - Arriba, el veredicto en una frase (qué locales mejoraron y cuáles empeoraron) y lo que más se movió.
 *  - Seis fichas, una por indicador: la cifra de todos juntos y cuántos locales mejoraron y empeoraron. Pulsar una
 *    ordena la tabla por ese indicador.
 *  - La tabla: un local por fila y un indicador por columna; en cada casilla, la cifra de la última semana, su cambio
 *    frente a la anterior y una línea de las cuatro semanas con la misma escala en toda la columna. El mejor local de
 *    cada columna lleva un fondo azul. Se ordena con la cabecera; el nombre abre el local abajo.
 *  - Debajo, el local abierto: sus cuatro semanas en barras, en la escala de todos, con la media de los locales.
 *  Las cuentas están en interweekMatrix.ts. Los locales van saliendo según llegan sus cuatro semanas.
 *
 *  @param establishments  los locales de quien entra (solo cuentan los activos)
 *  @param monday          el lunes de la última semana de las cuatro
 *  @param onOpenLocal     ver un local solo, en el intersemanal de un local
 */
type InterweekMatrixProps = { establishments: FullEstablishment[]; monday: string; onOpenLocal: (id: string) => void }

export default function InterweekMatrix({ establishments, monday, onOpenLocal }: InterweekMatrixProps) {
  const { t } = useTranslation()
  const mondays = Array.from({ length: WEEKS }, (_, index) => addWeeks(monday, index - (WEEKS - 1)))
  const active = establishments.filter(establishment => establishment.isActive)
  // Local a local: así cada uno sale entero en cuanto llegan sus cuatro semanas
  const requests = active.flatMap(establishment => mondays.map(week => ({ key: `${establishment._id}|${week}`, establishment, monday: week })))
  const { loads, done, total } = useWeekLoads(requests)

  if (active.length === 0) return <Notice>{t('reports.noEstablishments')}</Notice>
  if (requests.some(request => loads[request.key]?.error === 'session')) return <Notice tone='error'>{t('reports.error.session')}</Notice>

  // Un local entra cuando llegaron sus cuatro semanas; si alguna falló, se cuenta aparte y no entra
  const arrived = active.filter(establishment => mondays.every(week => loads[`${establishment._id}|${week}`]))
  const failed = arrived.filter(establishment => mondays.some(week => loads[`${establishment._id}|${week}`]?.status === 'failed'))
  const locals: LocalWeeks[] = arrived
    .filter(establishment => !failed.includes(establishment))
    .map(establishment => ({
      id: establishment._id,
      name: establishment.name,
      summaries: mondays.map(week => {
        const report = loads[`${establishment._id}|${week}`]?.report
        return report && report.cobertura.encontrados > 0 ? summarize(report) : null
      }),
    }))

  return (
    <div className='flex flex-col gap-4'>
      {done < total && <Progress text={t('reports.matrix.loading', { done, total })} done={done} total={total} />}
      {failed.length > 0 && <Notice tone='error'>{t('reports.matrix.failed', { count: failed.length, names: failed.map(item => item.name).join(', ') })}</Notice>}
      {locals.length > 0 && <MatrixBoard key={locals.map(local => local.id).join(',')} locals={locals} mondays={mondays} onOpenLocal={onOpenLocal} />}
    </div>
  )
}


// changeText = «el cambio como se lee»: +0,4 pts, −2 o «sin cambio»
function useChangeText() {
  const { t, i18n } = useTranslation()
  return (metric: Metric, change: Change) => {
    if (change.direction === 'flat') return t('reports.noChange')
    const amount = metric.kind === 'percent'
      ? `${new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Math.abs(change.diff))} ${t('reports.points')}`
      : formatMetric(Math.abs(change.diff), 'count', i18n.language)
    return `${change.diff > 0 ? '+' : '−'}${amount}`
  }
}

// formatValue = «la cifra de una casilla»: los porcentajes siempre con su decimal («3,0 %», no «3 %») para que la
// columna se lea alineada; las cuentas, como siempre
function formatValue(value: number | null, kind: Metric['kind'], lang: string) {
  if (kind !== 'percent' || value === null || !Number.isFinite(value)) return formatMetric(value, kind, lang)
  return `${new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)} %`
}

const toneOf = (change: Change | null) => (change?.good === true ? TONE.better : change?.good === false ? TONE.worse : TONE.same)
// DOT = «el color del último punto y de la última barra»: mejor, peor o igual
const dotOf = (change: Change | null) =>
  change?.good === true ? 'fill-[#2f63b8] bg-[#2f63b8] dark:fill-[#5b8fe0] dark:bg-[#5b8fe0]' : change?.good === false ? 'fill-[#c4532a] bg-[#c4532a] dark:fill-[#e0703f] dark:bg-[#e0703f]' : 'fill-portal-muted bg-portal-muted'

// initialsOf = «las iniciales del local» para su ficha: Francisca Davie → FD
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]?.toUpperCase() ?? '').join('')

// MatrixBoard = «la matriz ya con las semanas de cada local»: lo que pinta InterweekMatrix cuando llegan
export function MatrixBoard({ locals, mondays, onOpenLocal }: { locals: LocalWeeks[]; mondays: string[]; onOpenLocal: (id: string) => void }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const changeText = useChangeText()
  const matrix = buildMatrix(locals)
  const weekNumbers = mondays.map(week => isoWeekOf(week).week)
  const last = weekNumbers[WEEKS - 1]
  const prev = weekNumbers[WEEKS - 2]
  const [sort, setSort] = useState<Sort>({ by: 'rotaciones', bestFirst: true })
  const [openId, setOpenId] = useState<string | null>(() => firstToOpen(matrix.rows)?.id ?? null)
  const open = matrix.rows.find(row => row.id === openId) ?? firstToOpen(matrix.rows)
  const rows = sortRows(matrix.rows, sort, lang)
  const format = (metric: Metric, value: number | null) => formatValue(value, metric.kind, lang)

  // pickSort = «ordena por eso»; pulsar otra vez la misma columna le da la vuelta
  const pickSort = (by: MetricId | 'name') =>
    setSort(current => (by === 'name' ? { by } : current.by === by && 'bestFirst' in current ? { by, bestFirst: !current.bestFirst } : { by, bestFirst: true }))
  const ariaSort = (by: MetricId | 'name') => (sort.by !== by ? undefined : sort.by === 'name' ? 'ascending' : sort.bestFirst ? 'descending' : 'ascending')

  return (
    <>
      <header className='flex flex-col gap-1.5'>
        <p className='m-0 text-[clamp(1.15rem,1.8vw,1.45rem)] font-semibold leading-snug tracking-[-0.01em] text-portal-ink'>
          <Verdict matrix={matrix} last={last} prev={prev} />
        </p>
        <p className='m-0 text-[14.5px] text-portal-muted'>
          {matrix.biggest?.cell.change && (
            <>
              {t('reports.matrix.biggest', {
                metric: t(`reports.metric.${matrix.biggest.cell.metric.id}`).toLowerCase(),
                name: matrix.biggest.row.name,
                from: format(matrix.biggest.cell.metric, matrix.biggest.cell.values[WEEKS - 2]),
                to: format(matrix.biggest.cell.metric, matrix.biggest.cell.last),
              })}{' '}
            </>
          )}
          {t('reports.matrix.vsNote', { last, prev })}
        </p>
      </header>

      <div role='group' aria-label={t('reports.matrix.tilesLabel')} className='grid grid-cols-2 gap-2.5 lg:grid-cols-3 xl:grid-cols-6'>
        {matrix.tiles.map(tile => {
          const on = sort.by === tile.metric.id
          return (
            <button
              key={tile.metric.id}
              type='button'
              aria-pressed={on}
              onClick={() => setSort({ by: tile.metric.id, bestFirst: true })}
              className={`flex flex-col gap-2 rounded-2xl px-3.5 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-portal-ink ${
                on ? 'bg-portal-soft ring-2 ring-inset ring-[#c9962f] dark:ring-[#d9a441]' : 'bg-portal-surface ring-1 ring-inset ring-portal-line hover:bg-portal-ctl'
              }`}
            >
              <span className='text-[12.5px] font-medium text-portal-muted'>{t(`reports.metric.${tile.metric.id}`)}</span>
              <span className='flex flex-wrap items-baseline gap-x-2 gap-y-1'>
                <span className='font-plex-mono text-[1.3rem] font-medium text-portal-ink'>{format(tile.metric, tile.last)}</span>
                {tile.change && (
                  <span className={`inline-flex items-center gap-1 text-[12.5px] font-semibold ${toneOf(tile.change).text}`}>
                    <Arrow direction={tile.change.direction} size={12} />
                    {changeText(tile.metric, tile.change)}
                  </span>
                )}
              </span>
              {tile.compared > 0 && (
                <>
                  <span aria-hidden='true' className='flex h-2 gap-0.5 overflow-hidden rounded-full bg-portal-line'>
                    <span className='h-full bg-[#2f63b8] dark:bg-[#5b8fe0]' style={{ width: `${(tile.better / tile.compared) * 100}%` }} />
                    <span className='h-full bg-[#c4532a] dark:bg-[#e0703f]' style={{ width: `${(tile.worse / tile.compared) * 100}%` }} />
                  </span>
                  <span className='text-xs text-portal-muted'>
                    {t('reports.matrix.improvedCount', { count: tile.better })} · {t('reports.matrix.worsenedCount', { count: tile.worse })}
                  </span>
                </>
              )}
            </button>
          )
        })}
      </div>

      <section aria-labelledby='matriz-titulo' className='flex min-w-0 flex-col gap-3 rounded-2xl bg-portal-surface p-4 ring-1 ring-inset ring-portal-line sm:p-5'>
        <div className='flex flex-wrap items-end justify-between gap-x-6 gap-y-2'>
          <div className='min-w-0 flex-[1_1_420px]'>
            <h2 id='matriz-titulo' className='m-0 text-[15px] font-semibold tracking-[-0.01em] text-portal-ink'>{t('reports.matrix.tableTitle', { count: matrix.rows.length })}</h2>
            <p className='m-0 mt-0.5 text-[12.5px] text-portal-muted'>{t('reports.matrix.tableNote', { first: weekNumbers[0], last })}</p>
          </div>
          <div className='flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-portal-muted'>
            <span className='inline-flex items-center gap-1.5'><span aria-hidden='true' className='h-2.5 w-2.5 rounded-[3px] bg-[#2f63b8] dark:bg-[#5b8fe0]' />{t('reports.matrix.legendBetter', { prev })}</span>
            <span className='inline-flex items-center gap-1.5'><span aria-hidden='true' className='h-2.5 w-2.5 rounded-[3px] bg-[#c4532a] dark:bg-[#e0703f]' />{t('reports.matrix.legendWorse', { prev })}</span>
            <span className='inline-flex items-center gap-1.5'><span aria-hidden='true' className={`h-2.5 w-3.5 rounded-[3px] ${BEST}`} />{t('reports.matrix.legendBest')}</span>
          </div>
        </div>

        <div className='overflow-x-auto'>
          <table className='w-full min-w-[1100px] table-fixed border-collapse text-[13.5px] sm:min-w-[1160px]'>
            <thead>
              <tr>
                <th scope='col' aria-sort={ariaSort('name')} className={`${HEAD} ${STICKY} ${EDGE} w-[148px] bg-portal-surface sm:w-[200px]`}>
                  <button type='button' onClick={() => pickSort('name')} className={SORT_BUTTON}>{t('reports.matrix.local')}{sort.by === 'name' && <Arrow direction='down' size={12} />}</button>
                </th>
                {METRICS.map(metric => (
                  <th key={metric.id} scope='col' aria-sort={ariaSort(metric.id)} className={HEAD}>
                    <button type='button' onClick={() => pickSort(metric.id)} className={SORT_BUTTON}>
                      {t(`reports.metric.${metric.id}`)}
                      {sort.by === metric.id && 'bestFirst' in sort && <Arrow direction={sort.bestFirst ? 'down' : 'up'} size={12} />}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <MatrixLine key={row.id} row={row} range={matrix.range} open={row.id === open?.id} onOpen={() => setOpenId(row.id)} weekNumbers={weekNumbers} />
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope='row' className={`${STICKY} ${EDGE} border-t border-portal-ring bg-portal-surface px-3 py-3 text-left align-top`}>
                  <span className='block text-[14px] font-semibold text-portal-ink'>{t('reports.allTogether')}</span>
                  <span className='block text-xs font-normal text-portal-muted'>{t('reports.matrix.networkNote')}</span>
                </th>
                {METRICS.map((metric, index) => {
                  const change = matrix.network.changes[index]
                  return (
                    <td key={metric.id} className='border-t border-portal-ring px-3 py-3 align-top'>
                      <span className='block font-plex-mono text-[15px] font-medium tabular-nums text-portal-ink'>{format(metric, matrix.network.values[index][WEEKS - 1])}</span>
                      {change && <span className={`block text-xs font-semibold ${toneOf(change).text}`}>{changeText(metric, change)}</span>}
                    </td>
                  )
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {open && <OpenLocal row={open} matrix={matrix} weekNumbers={weekNumbers} onOpenLocal={onOpenLocal} />}
    </>
  )
}

const HEAD = 'border-b border-portal-line px-3 py-1 text-left align-bottom text-xs font-semibold text-portal-muted'
const SORT_BUTTON = 'inline-flex min-h-11 items-center gap-1 text-left font-semibold hover:text-portal-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-portal-ink'
// STICKY = «la columna del local no se va» al desplazar la tabla de lado; la raya marca el borde mientras hay desplazamiento
const STICKY = 'sticky left-0 z-10'
const EDGE = 'max-xl:shadow-[1px_0_0_var(--color-portal-line)]'
const BEST = 'bg-[#2f63b8]/[0.07] ring-1 ring-inset ring-[#2f63b8]/40 dark:bg-[#5b8fe0]/10 dark:ring-[#5b8fe0]/45'

// Verdict = «la frase de arriba»: qué locales mejoraron y cuáles empeoraron frente a la semana anterior
function Verdict({ matrix, last, prev }: { matrix: Matrix; last: number; prev: number }) {
  const { t, i18n } = useTranslation()
  if (!matrix.comparable) return <>{t('reports.matrix.verdict.none', { last, prev })}</>
  // Hasta tres locales van por su nombre; más, se cuentan
  const names = (rows: MatrixRow[]) =>
    rows.length > 3 ? t('reports.matrix.localsCount', { count: rows.length }) : new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(rows.map(row => row.name))
  const improved = matrix.improved.length ? t('reports.matrix.verdict.improved', { count: matrix.improved.length, names: names(matrix.improved) }) : ''
  const worsened = matrix.worsened.length ? t('reports.matrix.verdict.worsened', { count: matrix.worsened.length, names: names(matrix.worsened) }) : ''
  const key = improved && worsened ? 'both' : improved ? 'onlyImproved' : worsened ? 'onlyWorsened' : 'mixed'
  return <>{t(`reports.matrix.verdict.${key}`, { last, prev, improved, worsened })}</>
}

// MatrixLine = «la fila de un local»: su nombre (que lo abre abajo) y una casilla por indicador
function MatrixLine({ row, range, open, onOpen, weekNumbers }: { row: MatrixRow; range: Matrix['range']; open: boolean; onOpen: () => void; weekNumbers: number[] }) {
  const { t } = useTranslation()
  const shortOfShifts = row.last && row.last.turnosEsperados > 0 && row.last.turnosEncontrados < row.last.turnosEsperados
  return (
    <tr className={open ? 'bg-portal-ctl' : ''}>
      <th
        scope='row'
        className={`${STICKY} border-b border-portal-line px-3 py-2.5 text-left align-top font-normal ${
          open ? 'bg-portal-ctl shadow-[inset_3px_0_0_var(--color-portal-ink)] max-xl:shadow-[inset_3px_0_0_var(--color-portal-ink),1px_0_0_var(--color-portal-line)]' : `bg-portal-surface ${EDGE}`
        }`}
      >
        <button type='button' aria-pressed={open} onClick={onOpen} className='flex min-h-11 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-portal-ink'>
          <span aria-hidden='true' className='hidden h-8 w-8 flex-none items-center justify-center rounded-[9px] bg-[#dfe9d4] text-[11.5px] font-bold text-[#2f5a1a] sm:inline-flex dark:bg-[#2f3a26] dark:text-[#9fe28a]'>{initialsOf(row.name)}</span>
          <span className='flex min-w-0 flex-col'>
            <span className='text-[14px] font-semibold text-portal-ink'>{row.name}</span>
            <span className='text-xs text-portal-muted'>
              {!row.hasData ? t('reports.noReports') : row.compared > 0 ? t('reports.matrix.tally', { better: row.better, worse: row.worse }) : t('reports.matrix.noCompare')}
              {shortOfShifts && row.last && ` · ${t('reports.shiftsReceived', { found: row.last.turnosEncontrados, expected: row.last.turnosEsperados })}`}
            </span>
          </span>
        </button>
      </th>
      {row.cells.map((cell, index) => (
        <MatrixCell key={cell.metric.id} cell={cell} range={range[index]} weekNumbers={weekNumbers} />
      ))}
    </tr>
  )
}

// MatrixCell = «una casilla»: la cifra de la última semana, su cambio y la línea de las cuatro semanas
function MatrixCell({ cell, range, weekNumbers }: { cell: Cell; range: { min: number; max: number }; weekNumbers: number[] }) {
  const { t, i18n } = useTranslation()
  const changeText = useChangeText()
  const format = (value: number | null) => formatValue(value, cell.metric.kind, i18n.language)
  const x = (index: number) => 4 + (index * 104) / (WEEKS - 1)
  const y = (value: number) => 21 - ((value - range.min) / (range.max - range.min || 1)) * 17
  const points = cell.values.flatMap((value, index) => (value === null ? [] : [`${x(index).toFixed(1)},${y(value).toFixed(1)}`]))
  return (
    <td className={`border-b border-portal-line px-3 py-2.5 align-top ${cell.best ? BEST : ''}`}>
      <div className='flex flex-col gap-1.5'>
        <div className='flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1'>
          <span className='font-plex-mono text-[15px] font-medium tabular-nums text-portal-ink'>{format(cell.last)}</span>
          {cell.change && (
            <span className={`inline-flex items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11.5px] font-semibold ${toneOf(cell.change).pill}`}>
              <Arrow direction={cell.change.direction} size={11} />
              {changeText(cell.metric, cell.change)}
            </span>
          )}
        </div>
        {points.length > 1 && (
          <svg aria-hidden='true' width='112' height='26' viewBox='0 0 112 26' className='block overflow-visible'>
            <polyline points={points.join(' ')} fill='none' className='stroke-portal-ring' strokeWidth='2' strokeLinejoin='round' strokeLinecap='round' />
            {cell.last !== null && <circle cx={x(WEEKS - 1)} cy={y(cell.last)} r='3.5' className={`${dotOf(cell.change)} stroke-portal-surface`} strokeWidth='2' />}
          </svg>
        )}
        <span className='sr-only'>
          {t('reports.matrix.weeksSr', { first: weekNumbers[0], last: weekNumbers[WEEKS - 1], values: cell.values.map(format).join(', ') })}
        </span>
      </div>
    </td>
  )
}

// OpenLocal = «el local abierto»: sus seis indicadores en barras de cuatro semanas, en la escala de todos los locales,
// con la raya de la media de los locales en la última semana
function OpenLocal({ row, matrix, weekNumbers, onOpenLocal }: { row: MatrixRow; matrix: Matrix; weekNumbers: number[]; onOpenLocal: (id: string) => void }) {
  const { t, i18n } = useTranslation()
  const changeText = useChangeText()
  const last = weekNumbers[WEEKS - 1]
  const HEIGHT = 86
  return (
    <section aria-labelledby='local-abierto' aria-live='polite' className='flex min-w-0 flex-col gap-4 rounded-2xl bg-portal-surface p-4 ring-1 ring-inset ring-portal-line sm:p-5'>
      <div className='flex flex-wrap items-center justify-between gap-x-6 gap-y-2'>
        <div className='min-w-0'>
          <h2 id='local-abierto' className='m-0 text-[17px] font-semibold tracking-[-0.01em] text-portal-ink'>{t('reports.matrix.detailTitle', { name: row.name })}</h2>
          <p className='m-0 mt-0.5 text-[12.5px] text-portal-muted'>{t('reports.matrix.detailNote', { last })}</p>
        </div>
        <button type='button' onClick={() => onOpenLocal(row.id)} className='inline-flex h-11 items-center rounded-full px-4 text-[13px] font-semibold text-portal-ink ring-1 ring-inset ring-portal-ring hover:bg-portal-ctl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-portal-ink'>
          {t('reports.matrix.openLocal')}
        </button>
      </div>
      <div className='grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6'>
        {row.cells.map((cell, index) => {
          const top = (matrix.range[index].max || 1) * 1.08
          const mean = matrix.localMean[index]
          return (
            <div key={cell.metric.id} className='flex flex-col gap-2.5 rounded-xl bg-portal-ctl p-3.5'>
              <div className='flex flex-col gap-1'>
                <span className='text-[12.5px] font-medium text-portal-muted'>{t(`reports.metric.${cell.metric.id}`)}</span>
                <span className='flex flex-wrap items-baseline gap-x-2 gap-y-1'>
                  <span className='font-plex-mono text-[1.2rem] font-medium text-portal-ink'>{formatValue(cell.last, cell.metric.kind, i18n.language)}</span>
                  {cell.change && (
                    <span className={`inline-flex items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11.5px] font-semibold ${toneOf(cell.change).pill}`}>
                      <Arrow direction={cell.change.direction} size={11} />
                      {changeText(cell.metric, cell.change)}
                    </span>
                  )}
                </span>
              </div>
              <div aria-hidden='true' className='relative mt-auto flex items-end gap-2 border-b border-portal-ring' style={{ height: HEIGHT }}>
                {cell.values.map((value, week) => (
                  <span
                    key={week}
                    title={`${t('reports.weekShort', { number: weekNumbers[week] })}: ${formatValue(value, cell.metric.kind, i18n.language)}`}
                    className={`block flex-1 rounded-t-[4px] ${week === WEEKS - 1 ? dotOf(cell.change) : 'bg-portal-ring'}`}
                    style={{ height: value === null ? 0 : Math.max(3, (value / top) * (HEIGHT - 2)) }}
                  />
                ))}
                {mean !== null && <span className='absolute inset-x-0 border-t-2 border-dashed border-portal-muted/70' style={{ bottom: (mean / top) * (HEIGHT - 2) }} />}
              </div>
              <div aria-hidden='true' className='flex gap-2 text-[11px] text-portal-muted'>
                {weekNumbers.map((number, week) => (
                  <span key={number} className={`flex-1 text-center ${week === WEEKS - 1 ? 'font-bold text-portal-ink' : ''}`}>{number}</span>
                ))}
              </div>
              <span className='sr-only'>
                {t('reports.matrix.weeksSr', { first: weekNumbers[0], last, values: cell.values.map(value => formatValue(value, cell.metric.kind, i18n.language)).join(', ') })}
              </span>
            </div>
          )
        })}
      </div>
    </section>
  )
}
