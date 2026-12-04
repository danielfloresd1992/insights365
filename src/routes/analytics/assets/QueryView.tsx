import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import {
  QUERY_DIMENSIONS,
  QUERY_METRICS,
  QUERY_STATS,
  dimensionFits,
  runQuery,
  type AnalyticsScope,
  type QueryDimension,
  type QueryLabel,
  type QueryMetric,
  type QueryResult,
  type QuerySpec,
  type QueryTakeOut,
  type QueryUnit,
} from '@/ajax/analytics.ajax'
import BarChart from '@/routes/weeklyReport/assets/BarChart'
import { Card, Notice } from '@/routes/weeklyReport/assets/parts'
import { useAppSelector } from '@/store/hooks'
import LineChart from '../charts/LineChart'
import RankBars from '../charts/RankBars'
import { OTHER_COLOR, heatColor, heatInk, heatStep, seriesColor } from '../charts/palette'
import { downloadCsv } from '../csv'
import { OPERATIONAL_HOURS, dayLabel, formatNumber, formatPercent, formatSeconds, hourLabel, hourRange, monthKeyLabel, weekdayName } from '../format'
import { useResource } from '../hook/useResource'
import { DataTable, Loaded, Stat, type Row } from './ui'

/*  CONSULTAS: la pregunta a medida del dueño
 *
 *  No es texto libre: se arma con las piezas que la API sabe contar, así que siempre sale algo que tiene sentido.
 *  - QUÉ se mide: una de las medidas de las mesas, los pedidos o los toques de gerente, con su estadística (un total o
 *    por día; la mediana, el promedio, el p90, el mínimo o el máximo de una duración; un %).
 *  - POR QUÉ se agrupa: el tiempo (día, semana, mes, año, día de la semana, hora) o una entidad (local, franquicia,
 *    turno, mesa, plato, gerente); y, si se quiere, PARTIDO POR otra, que da una serie por cada valor (hasta 8).
 *  - Y QUÉ entra: solo ciertos días de la semana, una franja de horas (puede pasar de medianoche), un plato, y si
 *    cuentan los pedidos para llevar.
 *  Los locales, los días y el turno salen de la barra de arriba, como en todo lo demás.
 *  La consulta que se ve vive en la dirección (?medida=&agrupar=&partir=…): un enlace la abre igual. Se puede guardar
 *  con un nombre en este navegador, y hay ejemplos para empezar.
 *  Lo que se dibuja depende de la forma: una línea si se agrupa por días, semanas o meses; barras si es por día de la
 *  semana, hora o año; un ranking si es por una entidad; y, partido, varias líneas o una matriz sombreada. Siempre
 *  con su tabla, que se descarga.
 */

const METRICS = Object.keys(QUERY_METRICS) as QueryMetric[]
const UNITS: QueryUnit[] = ['rotation', 'process', 'touch']
const TAKE_OUT: QueryTakeOut[] = ['auto', 'include', 'exclude', 'only']
const LIMITS = [10, 25, 60]
const DEFAULT_LIMIT = 25
const OTHER_KEY = '__other__'
const SAVED_MAX = 30

// LINE_DIMENSIONS = «las que se dibujan como línea»: un tiempo que avanza; día de la semana, hora y año van en barras
const LINE_DIMENSIONS: QueryDimension[] = ['day', 'week', 'month']
const BAR_DIMENSIONS: QueryDimension[] = ['weekday', 'hour', 'year']

const DEFAULT_SPEC: QuerySpec = { metric: 'rotations', groupBy: 'day', splitBy: null, stat: 'total', weekdays: [], hourFrom: null, hourTo: null, dishType: '', takeOut: 'auto' }

// PRESETS = «preguntas de ejemplo», para empezar
const PRESETS: { id: string; spec: Partial<QuerySpec> }[] = [
  { id: 'busyHours', spec: { metric: 'rotations', groupBy: 'hour', splitBy: 'weekday', stat: 'perDay' } },
  { id: 'attentionByWeek', spec: { metric: 'firstAttention', groupBy: 'week', splitBy: 'establishment', stat: 'median' } },
  { id: 'slowDishes', spec: { metric: 'preparation', groupBy: 'dishType', stat: 'p90' } },
  { id: 'topTables', spec: { metric: 'rotations', groupBy: 'table', stat: 'total' } },
  { id: 'managers', spec: { metric: 'touches', groupBy: 'manager', stat: 'total' } },
  { id: 'cleaningByShift', spec: { metric: 'cleaningDelays', groupBy: 'weekday', splitBy: 'shift', stat: 'total' } },
  { id: 'touchRateWeekly', spec: { metric: 'firstTouchRate', groupBy: 'week' } },
  { id: 'delayRateByLocal', spec: { metric: 'delayRate', groupBy: 'establishment' } },
]

const isMetric = (value: unknown): value is QueryMetric => typeof value === 'string' && value in QUERY_METRICS
const isDimension = (value: unknown): value is QueryDimension => QUERY_DIMENSIONS.includes(value as QueryDimension)
const hourOf = (value: unknown) => {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isInteger(number) && number >= 0 && number <= 23 ? number : null
}

// fit = «la consulta, arreglada para que la API la acepte»: lo que no casa con la medida vuelve a lo de por defecto
function fit(spec: QuerySpec): QuerySpec {
  const stats = QUERY_STATS[QUERY_METRICS[spec.metric].kind]
  const groupBy = dimensionFits(spec.groupBy, spec.metric) ? spec.groupBy : 'day'
  const splitBy = spec.splitBy && spec.splitBy !== groupBy && dimensionFits(spec.splitBy, spec.metric) ? spec.splitBy : null
  return {
    ...spec,
    groupBy,
    splitBy,
    stat: spec.stat && stats.includes(spec.stat) ? spec.stat : stats[0],
    weekdays: [...new Set(spec.weekdays)].filter(day => Number.isInteger(day) && day >= 0 && day <= 6).sort((a, b) => a - b),
    hourFrom: hourOf(spec.hourFrom),
    hourTo: hourOf(spec.hourTo),
    dishType: String(spec.dishType ?? '').slice(0, 80),
    takeOut: TAKE_OUT.includes(spec.takeOut) ? spec.takeOut : 'auto',
  }
}

// specFromParams = «la consulta de la dirección», o null si no hay
function specFromParams(params: URLSearchParams): QuerySpec | null {
  const metric = params.get('medida')
  if (!isMetric(metric)) return null
  const groupBy = params.get('agrupar')
  const splitBy = params.get('partir')
  return fit({
    metric,
    groupBy: isDimension(groupBy) ? groupBy : 'day',
    splitBy: isDimension(splitBy) ? splitBy : null,
    stat: params.get('estadistica'),
    weekdays: (params.get('dias') ?? '').split(',').filter(Boolean).map(Number),
    hourFrom: hourOf(params.get('horaDesde')),
    hourTo: hourOf(params.get('horaHasta')),
    dishType: params.get('plato') ?? '',
    takeOut: (params.get('llevar') as QueryTakeOut | null) ?? 'auto',
  })
}

// specParams = «la consulta, para la dirección»; '' quita el parámetro
const specParams = (spec: QuerySpec): Record<string, string> => ({
  medida: spec.metric,
  estadistica: spec.stat ?? '',
  agrupar: spec.groupBy,
  partir: spec.splitBy ?? '',
  dias: spec.weekdays.join(','),
  horaDesde: spec.hourFrom === null ? '' : String(spec.hourFrom),
  horaHasta: spec.hourTo === null ? '' : String(spec.hourTo),
  plato: spec.dishType.trim(),
  llevar: spec.takeOut === 'auto' ? '' : spec.takeOut,
})
const specKey = (spec: QuerySpec) => JSON.stringify(specParams(spec))


// ── Las guardadas, en este navegador ──

type Saved = { id: string; name: string; spec: QuerySpec; limit: number }

const storageKey = (userId: string | null) => `insights365.analytics.queries.${userId ?? 'anon'}`

function readSaved(key: string): Saved[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]')
    if (!Array.isArray(stored)) return []
    return stored
      .filter((item): item is Saved => !!item && typeof item.id === 'string' && typeof item.name === 'string' && isMetric(item.spec?.metric))
      .map(item => ({ ...item, spec: fit({ ...DEFAULT_SPEC, ...item.spec }), limit: LIMITS.includes(item.limit) ? item.limit : DEFAULT_LIMIT }))
  } catch {
    return []
  }
}

function writeSaved(key: string, saved: Saved[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(saved))
  } catch {
    // Sin espacio o sin permiso: la lista se queda en esta visita
  }
}


export default function QueryView({ scope, scopeKey }: { scope: AnalyticsScope; scopeKey: string }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const userId = useAppSelector(state => state.establishments.userId)

  const applied = specFromParams(params)
  const limitParam = Number(params.get('tope'))
  const limit = LIMITS.includes(limitParam) ? limitParam : DEFAULT_LIMIT
  const [draft, setDraft] = useState<QuerySpec>(() => applied ?? DEFAULT_SPEC)
  const [draftLimit, setDraftLimit] = useState(limit)

  const key = applied ? `query|${scopeKey}|${specKey(applied)}|${limit}` : null
  const resource = useResource(key, signal => runQuery(scope, applied ?? DEFAULT_SPEC, signal, limit))

  const savedKey = storageKey(userId)
  const [saved, setSaved] = useState<Saved[]>(() => readSaved(savedKey))
  const [naming, setNaming] = useState<string | null>(null)

  // run = «consultar»: la consulta va a la dirección, y de ahí sale la petición
  const run = (spec: QuerySpec, nextLimit = draftLimit) => {
    const next = fit(spec)
    setDraft(next)
    setDraftLimit(nextLimit)
    setParams(current => {
      const merged = new URLSearchParams(current)
      Object.entries({ ...specParams(next), tope: nextLimit === DEFAULT_LIMIT ? '' : String(nextLimit) }).forEach(([name, value]) => (value ? merged.set(name, value) : merged.delete(name)))
      return merged
    }, { replace: true })
  }

  const dirty = !applied || specKey(draft) !== specKey(applied) || draftLimit !== limit

  const save = (name: string) => {
    const entry: Saved = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: name.trim().slice(0, 80), spec: draft, limit: draftLimit }
    const next = [entry, ...saved.filter(item => item.name !== entry.name)].slice(0, SAVED_MAX)
    setSaved(next)
    writeSaved(savedKey, next)
    setNaming(null)
  }
  const remove = (id: string) => {
    const next = saved.filter(item => item.id !== id)
    setSaved(next)
    writeSaved(savedKey, next)
  }

  return (
    <div className='flex flex-col gap-5'>
      <Builder draft={draft} onChange={next => setDraft(fit(next))} limit={draftLimit} onLimit={setDraftLimit} onRun={() => run(draft)} dirty={dirty} onSave={() => setNaming('')} />

      {naming !== null && (
        <form
          onSubmit={event => {
            event.preventDefault()
            if (naming.trim()) save(naming)
          }}
          className='flex flex-wrap items-end gap-2 rounded-2xl bg-portal-surface p-3 ring-1 ring-inset ring-portal-line'
        >
          <label className='flex min-w-0 flex-[1_1_260px] flex-col gap-1 text-xs text-portal-muted'>
            {t('analytics.query.saveName')}
            <input
              autoFocus
              value={naming}
              maxLength={80}
              onChange={event => setNaming(event.target.value)}
              placeholder={t('analytics.query.saveNamePlaceholder')}
              className='h-10 rounded-[10px] bg-portal-ctl px-3 text-sm text-portal-ink ring-1 ring-inset ring-portal-line placeholder:text-portal-muted'
            />
          </label>
          <button type='submit' disabled={!naming.trim()} className='h-10 rounded-[10px] bg-portal-ink px-4 text-[13px] font-semibold text-portal-page disabled:opacity-40'>{t('analytics.query.save')}</button>
          <button type='button' onClick={() => setNaming(null)} className='h-10 rounded-[10px] px-3 text-[13px] font-semibold text-portal-muted ring-1 ring-inset ring-portal-line hover:bg-portal-ctl hover:text-portal-ink'>{t('analytics.query.cancel')}</button>
        </form>
      )}

      <div className='grid gap-5 lg:grid-cols-2'>
        <Shelf title={t('analytics.query.examples')}>
          {PRESETS.map(preset => (
            <li key={preset.id}>
              <button
                type='button'
                onClick={() => run({ ...DEFAULT_SPEC, ...preset.spec }, DEFAULT_LIMIT)}
                className='flex min-h-10 w-full items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-left text-[13.5px] text-portal-ink hover:bg-portal-ctl'
              >
                <svg aria-hidden='true' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.2' strokeLinecap='round' strokeLinejoin='round' className='flex-none text-portal-muted'><path d='m9 6 6 6-6 6' /></svg>
                {t(`analytics.query.preset.${preset.id}`)}
              </button>
            </li>
          ))}
        </Shelf>
        <Shelf title={t('analytics.query.saved')}>
          {saved.length === 0 && <li className='px-2.5 py-2 text-[13px] text-portal-muted'>{t('analytics.query.savedEmpty')}</li>}
          {saved.map(item => (
            <li key={item.id} className='flex items-center gap-1'>
              <button type='button' onClick={() => run(item.spec, item.limit)} className='flex min-h-10 min-w-0 flex-1 flex-col justify-center rounded-[10px] px-2.5 py-1.5 text-left hover:bg-portal-ctl'>
                <span className='truncate text-[13.5px] font-medium text-portal-ink'>{item.name}</span>
                <span className='truncate text-[11.5px] text-portal-muted'><Sentence spec={item.spec} /></span>
              </button>
              <button
                type='button'
                onClick={() => remove(item.id)}
                aria-label={t('analytics.query.remove', { name: item.name })}
                title={t('analytics.query.remove', { name: item.name })}
                className='inline-flex h-9 w-9 flex-none items-center justify-center rounded-[10px] text-portal-muted hover:bg-portal-ctl hover:text-portal-ink'
              >
                <svg aria-hidden='true' width='15' height='15' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.2' strokeLinecap='round' strokeLinejoin='round'><path d='M18 6 6 18M6 6l12 12' /></svg>
              </button>
            </li>
          ))}
        </Shelf>
      </div>

      {applied ? (
        <Loaded resource={resource} skeleton={2}>{data => <Result data={data} />}</Loaded>
      ) : (
        <Notice>{t('analytics.query.intro')}</Notice>
      )}
    </div>
  )
}

function Shelf({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className='flex flex-col gap-1.5 rounded-2xl bg-portal-surface p-3 ring-1 ring-inset ring-portal-line'>
      <h2 className='m-0 px-2.5 pt-1 text-[13px] font-semibold text-portal-muted'>{title}</h2>
      <ul className='m-0 flex max-h-[22rem] list-none flex-col gap-0.5 overflow-y-auto p-0'>{children}</ul>
    </section>
  )
}


// ── El formulario ──

const FIELD = 'h-10 w-full rounded-[10px] bg-portal-ctl px-2.5 text-sm text-portal-ink ring-1 ring-inset ring-portal-line focus-visible:outline-2 focus-visible:outline-portal-ink'

function Field({ label, hint, children, wide = false }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 ${wide ? 'sm:col-span-2' : ''}`}>
      <span className='text-xs font-semibold text-portal-muted'>{label}</span>
      {children}
      {hint && <span className='text-[11.5px] leading-snug text-portal-muted'>{hint}</span>}
    </label>
  )
}

type BuilderProps = { draft: QuerySpec; onChange: (spec: QuerySpec) => void; limit: number; onLimit: (limit: number) => void; onRun: () => void; dirty: boolean; onSave: () => void }

function Builder({ draft, onChange, limit, onLimit, onRun, dirty, onSave }: BuilderProps) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const kind = QUERY_METRICS[draft.metric].kind
  const stats = QUERY_STATS[kind]
  const groups = QUERY_DIMENSIONS.filter(dimension => dimensionFits(dimension, draft.metric))
  const set = (patch: Partial<QuerySpec>) => onChange({ ...draft, ...patch })
  const toggleDay = (day: number) => set({ weekdays: draft.weekdays.includes(day) ? draft.weekdays.filter(item => item !== day) : [...draft.weekdays, day] })
  const isEntity = !QUERY_DIMENSIONS.slice(0, 6).includes(draft.groupBy)

  return (
    <form
      onSubmit={event => {
        event.preventDefault()
        onRun()
      }}
      className='flex flex-col gap-4 rounded-2xl bg-portal-surface p-4 ring-1 ring-inset ring-portal-line sm:p-5'
    >
      <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-4'>
        <Field label={t('analytics.query.metricLabel')} hint={t(`analytics.query.metricHint.${draft.metric}`)} wide>
          <select value={draft.metric} onChange={event => set({ metric: event.target.value as QueryMetric })} className={FIELD}>
            {UNITS.map(unit => (
              <optgroup key={unit} label={t(`analytics.query.unit.${unit}`)}>
                {METRICS.filter(metric => QUERY_METRICS[metric].unit === unit).map(metric => <option key={metric} value={metric}>{t(`analytics.query.metric.${metric}`)}</option>)}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field label={t('analytics.query.statLabel')} hint={t(`analytics.query.statHint.${draft.stat ?? stats[0]}`)}>
          <select value={draft.stat ?? stats[0]} onChange={event => set({ stat: event.target.value })} disabled={stats.length === 1} className={`${FIELD} disabled:opacity-70`}>
            {stats.map(stat => <option key={stat} value={stat}>{t(`analytics.query.stat.${stat}`)}</option>)}
          </select>
        </Field>
        <Field label={t('analytics.query.limitLabel')} hint={isEntity ? t('analytics.query.limitHint') : t('analytics.query.limitHintTime')}>
          <select value={limit} onChange={event => onLimit(Number(event.target.value))} disabled={!isEntity} className={`${FIELD} disabled:opacity-70`}>
            {LIMITS.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </Field>

        <Field label={t('analytics.query.groupLabel')} wide>
          <select value={draft.groupBy} onChange={event => set({ groupBy: event.target.value as QueryDimension })} className={FIELD}>
            {groups.map(dimension => <option key={dimension} value={dimension}>{t(`analytics.query.dimension.${dimension}`)}</option>)}
          </select>
        </Field>
        <Field label={t('analytics.query.splitLabel')} hint={t('analytics.query.splitHint')} wide>
          <select value={draft.splitBy ?? ''} onChange={event => set({ splitBy: isDimension(event.target.value) ? event.target.value : null })} className={FIELD}>
            <option value=''>{t('analytics.query.noSplit')}</option>
            {groups.filter(dimension => dimension !== draft.groupBy).map(dimension => <option key={dimension} value={dimension}>{t(`analytics.query.dimension.${dimension}`)}</option>)}
          </select>
        </Field>
      </div>

      <fieldset className='m-0 grid gap-3 border-0 border-t border-portal-line p-0 pt-4 sm:grid-cols-2 lg:grid-cols-4'>
        <legend className='sr-only'>{t('analytics.query.filtersLabel')}</legend>
        <div className='flex min-w-0 flex-col gap-1 sm:col-span-2'>
          <span id='consulta-dias' className='text-xs font-semibold text-portal-muted'>{t('analytics.query.weekdaysLabel')}</span>
          <div role='group' aria-labelledby='consulta-dias' className='flex flex-wrap gap-1.5'>
            {Array.from({ length: 7 }, (_, day) => {
              const on = draft.weekdays.includes(day)
              return (
                <button
                  key={day}
                  type='button'
                  aria-pressed={on}
                  onClick={() => toggleDay(day)}
                  className={`h-9 min-w-11 rounded-full px-3 text-[12.5px] font-semibold ring-1 ring-inset ${on ? 'bg-portal-ink text-portal-page ring-portal-ink' : 'text-portal-ink ring-portal-line hover:bg-portal-ctl'}`}
                >
                  {weekdayName(day, language, 'short')}
                </button>
              )
            })}
          </div>
          <span className='text-[11.5px] text-portal-muted'>{draft.weekdays.length ? t('analytics.query.weekdaysSome', { count: draft.weekdays.length }) : t('analytics.query.weekdaysAll')}</span>
        </div>
        <div className='flex min-w-0 flex-col gap-1'>
          <span className='text-xs font-semibold text-portal-muted'>{t('analytics.query.hoursLabel')}</span>
          <div className='grid grid-cols-2 gap-1.5'>
            {(['hourFrom', 'hourTo'] as const).map(field => (
              <select
                key={field}
                aria-label={t(`analytics.query.${field}`)}
                value={draft[field] ?? ''}
                onChange={event => set({ [field]: event.target.value === '' ? null : Number(event.target.value) })}
                className={FIELD}
              >
                <option value=''>{t(`analytics.query.${field}Any`)}</option>
                {OPERATIONAL_HOURS.map(hour => <option key={hour} value={hour}>{hourLabel(hour)}</option>)}
              </select>
            ))}
          </div>
          <span className='text-[11.5px] text-portal-muted'>{t('analytics.query.hoursHint')}</span>
        </div>
        <Field label={t('analytics.query.takeOutLabel')} hint={t(`analytics.query.takeOutHint.${draft.takeOut}`)}>
          <select value={draft.takeOut} onChange={event => set({ takeOut: event.target.value as QueryTakeOut })} className={FIELD}>
            {TAKE_OUT.map(value => <option key={value} value={value}>{t(`analytics.query.takeOut.${value}`)}</option>)}
          </select>
        </Field>
        <Field label={t('analytics.query.dishLabel')} hint={t('analytics.query.dishHint')} wide>
          <input value={draft.dishType} maxLength={80} onChange={event => set({ dishType: event.target.value })} placeholder={t('analytics.query.dishPlaceholder')} className={`${FIELD} placeholder:text-portal-muted`} />
        </Field>
      </fieldset>

      <div className='flex flex-wrap items-center gap-2 border-t border-portal-line pt-4'>
        <button type='submit' className={`inline-flex h-11 items-center gap-2 rounded-[11px] px-5 text-sm font-semibold ${dirty ? 'bg-portal-ink text-portal-page' : 'bg-portal-ctl text-portal-ink ring-1 ring-inset ring-portal-line'}`}>
          <svg aria-hidden='true' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.2' strokeLinecap='round' strokeLinejoin='round'><path d='M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3' /></svg>
          {t('analytics.query.run')}
        </button>
        <button type='button' onClick={onSave} className='h-11 rounded-[11px] px-4 text-sm font-semibold text-portal-ink ring-1 ring-inset ring-portal-line hover:bg-portal-ctl'>{t('analytics.query.saveAs')}</button>
        <button type='button' onClick={() => onChange(DEFAULT_SPEC)} className='h-11 rounded-[11px] px-3 text-sm font-semibold text-portal-muted hover:text-portal-ink'>{t('analytics.query.reset')}</button>
        {dirty && <span className='text-[12.5px] text-portal-muted'>{t('analytics.query.dirty')}</span>}
      </div>
    </form>
  )
}

// Sentence = «la consulta en una línea»: «Mediana de primera atención · por semana · partida por local»
function Sentence({ spec }: { spec: QuerySpec }) {
  const { t } = useTranslation()
  const parts = [
    `${t(`analytics.query.stat.${spec.stat ?? QUERY_STATS[QUERY_METRICS[spec.metric].kind][0]}`)}: ${t(`analytics.query.metric.${spec.metric}`)}`,
    t('analytics.query.by', { what: t(`analytics.query.dimension.${spec.groupBy}`).toLocaleLowerCase() }),
  ]
  if (spec.splitBy) parts.push(t('analytics.query.splitBy', { what: t(`analytics.query.dimension.${spec.splitBy}`).toLocaleLowerCase() }))
  return <>{parts.join(' · ')}</>
}


// ── El resultado ──

function Result({ data }: { data: QueryResult }) {
  const { t, i18n } = useTranslation()
  const language = i18n.language

  // format = «cómo se escribe un valor de esa medida»
  const format = (value: number | null) => {
    if (value === null || !Number.isFinite(value)) return '—'
    if (data.kind === 'duration') return formatSeconds(value)
    if (data.kind === 'rate') return formatPercent(value, language)
    if (data.kind === 'ratio') return formatNumber(value, language, 2)
    return formatNumber(value, language, data.stat === 'perDay' ? 1 : 0)
  }
  const fmt = (value: number) => format(value)

  // keyLabel = «cómo se lee una clave», en el idioma del portal
  const keyLabel = (dimension: QueryDimension, key: string, label: QueryLabel) => {
    if (key === OTHER_KEY) return t('analytics.query.other')
    if (label && typeof label === 'object') return dimension === 'table' ? t('analytics.query.tableOf', { table: label.name, local: label.establishment }) : `${label.name} · ${label.establishment}`
    if (typeof label === 'string' && label) return label
    switch (dimension) {
      case 'day': return dayLabel(key, language, true)
      case 'week': return t('analytics.query.weekOf', { day: dayLabel(key, language) })
      case 'month': return monthKeyLabel(key, language)
      case 'weekday': return weekdayName(Number(key), language)
      case 'hour': return hourRange(Number(key))
      case 'shift': return t(`analytics.query.shift.${key}`)
      case 'franchise': return key === '—' ? t('analytics.compare.noFranchise') : key
      case 'dishType': return key === '—' ? t('analytics.query.noDish') : key
      default: return key
    }
  }
  const unitName = t(`analytics.query.units.${data.unit}`, { count: data.total.n })
  const rowLabels = data.rows.map(row => keyLabel(data.groupBy, row.key, row.label))
  const hasData = data.total.n > 0

  const title = `${t(`analytics.query.stat.${data.stat}`)}: ${t(`analytics.query.metric.${data.metric}`)}`
  const note = [
    t('analytics.query.by', { what: t(`analytics.query.dimension.${data.groupBy}`).toLocaleLowerCase() }),
    data.splitBy ? t('analytics.query.splitBy', { what: t(`analytics.query.dimension.${data.splitBy}`).toLocaleLowerCase() }) : null,
    t('analytics.query.range', { from: dayLabel(data.from, language), to: dayLabel(data.to, language) }),
  ].filter(Boolean).join(' · ')

  // La tabla: sin partir, clave · valor · sobre cuántos; partida, una columna por serie
  const columns = data.series
    ? [{ key: 'key', label: t(`analytics.query.dimension.${data.groupBy}`) }, ...data.series.map(serie => ({ key: serie.key, label: keyLabel(data.splitBy as QueryDimension, serie.key, serie.label), numeric: true })), { key: 'all', label: t('analytics.query.all'), numeric: true }]
    : [{ key: 'key', label: t(`analytics.query.dimension.${data.groupBy}`) }, { key: 'value', label: title, numeric: true }, { key: 'n', label: t('analytics.query.sample'), numeric: true }]
  const ordered = !QUERY_DIMENSIONS.slice(0, 6).includes(data.groupBy)
  const rows = data.rows.map((row, index): Row => {
    const sortKey = ordered ? rowLabels[index] : index
    if (data.series) {
      return {
        key: row.key,
        cells: { key: rowLabels[index], ...Object.fromEntries(data.series.map(serie => [serie.key, format(serie.values[index])])), all: format(row.value) },
        sort: { key: sortKey, ...Object.fromEntries(data.series.map(serie => [serie.key, serie.values[index]])), all: row.value },
      }
    }
    return { key: row.key, cells: { key: rowLabels[index], value: format(row.value), n: formatNumber(row.n, language) }, sort: { key: sortKey, value: row.value, n: row.n } }
  })
  const exportCsv = () =>
    downloadCsv(
      `consulta-${data.metric}-${data.groupBy}${data.splitBy ? `-${data.splitBy}` : ''}`,
      columns.map(column => column.label),
      data.rows.map((row, index) => (data.series ? [rowLabels[index], ...data.series.map(serie => serie.values[index] ?? ''), row.value ?? ''] : [rowLabels[index], row.value ?? '', row.n])),
    )

  return (
    <>
      <section aria-label={t('analytics.query.resultLabel')} className='grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3'>
        <Stat label={title} value={format(data.total.value)} sub={t('analytics.query.overAll', { value: formatNumber(data.total.n, language), units: unitName })} />
        <Stat label={t('analytics.query.groupsLabel')} value={formatNumber(data.rows.filter(row => row.n > 0).length, language)} sub={t(`analytics.query.dimension.${data.groupBy}`)} />
      </section>

      {!hasData ? (
        <Notice>{t('analytics.query.empty')}</Notice>
      ) : (
        <Card title={title} note={note}>
          <Chart data={data} labels={rowLabels} format={fmt} keyLabel={keyLabel} title={title} />
          {(data.truncated.rows || data.truncated.series) && (
            <p className='m-0 text-[12.5px] text-portal-muted'>
              {[
                data.truncated.rows ? t('analytics.query.truncatedRows', { count: data.rows.length }) : null,
                data.truncated.series ? t(data.series?.some(serie => serie.key === OTHER_KEY) ? 'analytics.query.truncatedSeriesOther' : 'analytics.query.truncatedSeries') : null,
              ].filter(Boolean).join(' ')}
            </p>
          )}
          {data.kind === 'duration' && <p className='m-0 text-[12.5px] text-portal-muted'>{t('analytics.query.durationNote')}</p>}
        </Card>
      )}

      {hasData && (
        <Card title={t('analytics.query.tableTitle')}>
          <DataTable caption={title} maxHeight={520} columns={columns} rows={rows} />
          <button type='button' onClick={exportCsv} className='self-end rounded-lg px-2.5 py-1 text-[12.5px] font-semibold text-portal-muted ring-1 ring-inset ring-portal-line hover:bg-portal-ctl hover:text-portal-ink'>
            {t('analytics.table.export')}
          </button>
        </Card>
      )}
    </>
  )
}

type ChartProps = {
  data: QueryResult
  labels: string[]
  format: (value: number) => string
  keyLabel: (dimension: QueryDimension, key: string, label: QueryLabel) => string
  title: string
}

// Chart = «la forma que le toca»: línea en el tiempo, barras en lo cíclico, ranking en las entidades; partida, varias
// líneas (en el tiempo) o la matriz sombreada
function Chart({ data, labels, format, keyLabel, title }: ChartProps) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const tick = data.groupBy === 'day' && labels.length <= 14 ? (index: number) => dayLabel(data.rows[index].key, language) : undefined
  // compact = «una duración en corto» («40 s», «16,7 min»), para el eje y encima de las barras, donde «16 min 40 s» no
  // cabe; el detalle y la tabla la dan entera
  const compact = data.kind === 'duration' ? (value: number) => (value < 60 ? `${Math.round(value)} s` : `${formatNumber(value / 60, language, 1)} min`) : format

  if (data.series) {
    if (LINE_DIMENSIONS.includes(data.groupBy)) {
      // «Otros» va siempre al final: las demás toman los colores en su orden
      return (
        <LineChart
          label={title}
          labels={labels}
          tick={tick}
          series={data.series.map((serie, index) => ({
            key: serie.key,
            name: keyLabel(data.splitBy as QueryDimension, serie.key, serie.label),
            color: serie.key === OTHER_KEY ? OTHER_COLOR : seriesColor(index),
            values: serie.values,
          }))}
          format={format}
          axisFormat={compact}
        />
      )
    }
    return <Matrix data={data} labels={labels} format={format} keyLabel={keyLabel} title={title} />
  }

  const values = data.rows.map(row => row.value)
  if (LINE_DIMENSIONS.includes(data.groupBy)) {
    return <LineChart label={title} labels={labels} tick={tick} series={[{ key: 'value', name: title, color: 'var(--an-s1)', values }]} format={format} axisFormat={compact} />
  }
  if (BAR_DIMENSIONS.includes(data.groupBy)) {
    const numeric = values.map(value => value ?? 0)
    return (
      <BarChart
        label={title}
        categories={data.rows.map(row => (data.groupBy === 'hour' ? String(row.key).padStart(2, '0') : data.groupBy === 'weekday' ? weekdayName(Number(row.key), language, 'short') : row.key))}
        series={[{ name: title, color: 'bg-[var(--an-s1)]', values }]}
        format={compact}
        highlight={numeric.indexOf(Math.max(...numeric))}
        height={200}
      />
    )
  }
  return (
    <RankBars
      label={title}
      items={data.rows.map((row, index) => ({ key: row.key, label: labels[index], sublabel: row.n ? t('analytics.query.sampleOf', { value: formatNumber(row.n, language) }) : undefined, value: row.value }))}
      format={format}
    />
  )
}

// Matrix = «filas × series, sombreadas por valor»: un solo tono, de claro a oscuro, con la cifra escrita en cada celda
function Matrix({ data, labels, format, keyLabel, title }: ChartProps) {
  const { t } = useTranslation()
  const dark = useAppSelector(state => state.preferences.theme) === 'dark'
  const series = data.series ?? []
  const max = Math.max(0, ...series.flatMap(serie => serie.values.filter((value): value is number => value !== null && Number.isFinite(value))))
  return (
    <div className='flex flex-col gap-2'>
      <div className='overflow-auto rounded-xl ring-1 ring-inset ring-portal-line' style={{ maxHeight: 560 }}>
        <table className='w-full border-separate border-spacing-[2px] text-[12.5px]'>
          <caption className='sr-only'>{title}</caption>
          <thead className='sticky top-0 z-[1] bg-portal-surface'>
            <tr>
              <th scope='col' className='px-2 py-1.5 text-left text-xs font-semibold text-portal-muted'>{t(`analytics.query.dimension.${data.groupBy}`)}</th>
              {series.map(serie => (
                <th key={serie.key} scope='col' className='max-w-[9rem] truncate px-2 py-1.5 text-right text-xs font-semibold text-portal-muted' title={keyLabel(data.splitBy as QueryDimension, serie.key, serie.label)}>
                  {keyLabel(data.splitBy as QueryDimension, serie.key, serie.label)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row, index) => (
              <tr key={row.key}>
                <th scope='row' className='whitespace-nowrap px-2 py-1.5 text-left font-medium text-portal-ink'>{labels[index]}</th>
                {series.map(serie => {
                  const value = serie.values[index]
                  const step = value === null ? 0 : heatStep(value, max)
                  return (
                    <td
                      key={serie.key}
                      className='rounded-[4px] px-2 py-1.5 text-right font-plex-mono tabular-nums'
                      style={{ background: step ? heatColor(step) : 'var(--color-portal-ctl)', color: step ? heatInk(step, dark) : 'var(--color-portal-muted)' }}
                    >
                      {value === null ? '—' : format(value)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className='m-0 text-[12px] text-portal-muted'>{t('analytics.query.matrixNote')}</p>
    </div>
  )
}
