import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { getAnalytics, type AnalyticsScope, type Shift } from '@/ajax/analytics.ajax'
import { useDocumentTitle } from '@/routes/landing/hook/useDocumentTitle'
import { Notice } from '@/routes/weeklyReport/assets/parts'
import { useAppDispatch, useAppSelector } from '@/store/hooks'
import { loadEstablishments } from '@/store/slices/establishments.slice'
import { LocalsFilter, RangeFilter, YearsFilter } from './assets/FilterBar'
import { Segmented } from './assets/ui'
import CompareView from './assets/CompareView'
import ForecastView from './assets/ForecastView'
import IncidentsView from './assets/IncidentsView'
import MonthlyView from './assets/MonthlyView'
import OverviewView from './assets/OverviewView'
import ProcessesView from './assets/ProcessesView'
import QueryView from './assets/QueryView'
import ReadingView, { ChapterLinks, DesignSwitch } from './assets/ReadingView'
import { presetRange, validRange } from './filters'
import { isDay, operationalToday } from './format'
import { useResource } from './hook/useResource'
import './analytics.css'

/*  LA ANALÍTICA DE LAS ROTACIONES (/analitica, con sesión)
 *
 *  La pestaña que va después del Semanal en la barra (pedido del usuario, 2026-12-04). Siete vistas sobre las
 *  rotaciones que anota Mesas de Jarvis-express365 (y, para los años, los informes diarios):
 *  - Resumen: el rango contado en cuatro capítulos (la lectura, ReadingView); con ?resumen=antes, el de antes (OverviewView).
 *  - Meses y años: una línea por año mes a mes (desde los informes, que llevan años) y el detalle día a día de unos
 *    meses (desde las rotaciones, que son más precisas).
 *  - Locales: la comparativa entre establecimientos y franquicias.
 *  - Procesos: los pedidos, sus etapas y cada plato.
 *  - Incidencias: las demoras y avisos reportados, las abandonadas y recuperadas, y las alertas aprobadas.
 *  - Predicciones: los próximos días y cómo acaban este mes y el siguiente, con su precisión medida.
 *  - Consultas: la pregunta a medida del dueño, con las piezas que la API acepta, guardables.
 *  Una sola barra de filtros arriba (locales, días, turno; años en Meses) y todo responde a ella. La vista y los filtros
 *  viven en la dirección (?vista=&locales=&desde=&hasta=&turno=&anios=): un enlace o un refresco abren lo mismo.
 *  Resumen, Locales, Procesos e Incidencias leen la misma respuesta (GET /rotation/analytics): pasar de una a otra no
 *  vuelve a pedir nada.
 */

const VIEWS = ['resumen', 'meses', 'locales', 'procesos', 'incidencias', 'predicciones', 'consultas'] as const
type View = (typeof VIEWS)[number]
const isView = (value: string | null): value is View => VIEWS.includes(value as View)

// SHARED = «las vistas que leen el tablero del rango»
const SHARED: View[] = ['resumen', 'locales', 'procesos', 'incidencias']

// VIEW_ICON = «el dibujo de cada vista»
const VIEW_ICON: Record<View, string> = {
  resumen: 'M4 13h4v7H4zM10 4h4v16h-4zM16 9h4v11h-4z',
  meses: 'M4 18l5-6 4 3 7-9M4 4v16h16',
  locales: 'M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6',
  procesos: 'M5 12h14M13 6l6 6-6 6M5 6v12',
  incidencias: 'M12 3l9 16H3zM12 10v4M12 17h.01',
  predicciones: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  consultas: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3M8 11h6M11 8v6',
}

const HISTORY_YEARS_MAX = 6

export default function AnalyticsController() {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const establishments = useAppSelector(state => state.establishments)
  const [params, setParams] = useSearchParams()
  useDocumentTitle(t('analytics.documentTitle'))

  // today = «el día operativo de hoy», fijado al abrir la pantalla
  const [today] = useState(() => operationalToday())
  const currentYear = Number(today.slice(0, 4))

  const view: View = isView(params.get('vista')) ? (params.get('vista') as View) : 'resumen'
  // before = «el resumen de antes» (?resumen=antes), para compararlo con la lectura mientras se da por buena
  const before = params.get('resumen') === 'antes'
  const items = establishments.items
  const known = new Set(items.map(item => item._id))
  const selected = (params.get('locales') ?? '').split(',').filter(id => known.has(id))
  const desde = params.get('desde')
  const hasta = params.get('hasta')
  const range = isDay(desde) && isDay(hasta) && validRange(desde, hasta) && hasta <= today ? { from: desde, to: hasta } : presetRange('30d', today)
  const turno = params.get('turno')
  const shift: Shift | null = turno === 'dia' ? 'day' : turno === 'noche' ? 'night' : null
  const availableYears = Array.from({ length: HISTORY_YEARS_MAX + 2 }, (_, index) => currentYear - HISTORY_YEARS_MAX - 1 + index)
  const years = (params.get('anios') ?? '').split(',').map(Number).filter(year => availableYears.includes(year))
  const chosenYears = years.length ? [...new Set(years)].sort((a, b) => a - b).slice(-HISTORY_YEARS_MAX) : [currentYear - 2, currentYear - 1, currentYear]

  const scope: AnalyticsScope = { establishments: selected.length ? selected : null, from: range.from, to: range.to, shift }
  const scopeKey = `${selected.join(',') || 'all'}|${range.from}|${range.to}|${shift ?? 'both'}`

  // El tablero del rango, una sola vez para las cuatro vistas que lo leen
  const analytics = useResource(SHARED.includes(view) && items.length ? `analytics|${scopeKey}` : null, signal => getAnalytics(scope, signal))

  // change = «cambia algo de la dirección sin tocar lo demás»; '' lo quita
  const change = (values: Record<string, string>) => {
    const next = new URLSearchParams(params)
    Object.entries(values).forEach(([name, value]) => (value ? next.set(name, value) : next.delete(name)))
    setParams(next, { replace: true })
  }

  const usesRange = view !== 'meses' && view !== 'predicciones'

  return (
    <div className='analytics mx-auto w-full max-w-[1288px] px-6 pb-24 pt-7'>
      <header className='mb-6 flex flex-col gap-4'>
        <div className='min-w-0'>
          <h1 className='m-0 text-[clamp(1.5rem,2.2vw,1.9rem)] font-semibold tracking-[-0.02em] text-portal-ink'>{t('analytics.title')}</h1>
          <p className='m-0 mt-1.5 text-sm text-portal-muted'>{t(`analytics.viewHint.${view}`)}</p>
        </div>

        {/* Las siete vistas: en pantallas estrechas se desplazan de lado */}
        <div className='-mx-1 overflow-x-auto px-1 pb-1'>
          <div role='tablist' aria-label={t('analytics.viewsLabel')} className='flex w-max gap-1 rounded-2xl bg-portal-surface p-1 ring-1 ring-inset ring-portal-line'>
            {VIEWS.map(item => (
              <button
                key={item}
                type='button'
                role='tab'
                id={`analitica-${item}`}
                aria-selected={item === view}
                aria-controls='analitica-panel'
                onClick={() => change({ vista: item })}
                className={`inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-[11px] px-3.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-portal-ink ${
                  item === view ? 'bg-portal-soft text-portal-ink shadow-[inset_0_-2px_0_#29c50c]' : 'text-portal-muted hover:bg-portal-ctl hover:text-portal-ink'
                }`}
              >
                <svg aria-hidden='true' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.1' strokeLinecap='round' strokeLinejoin='round' className='flex-none'><path d={VIEW_ICON[item]} /></svg>
                {t(`analytics.view.${item}`)}
              </button>
            ))}
          </div>
        </div>

        {/* La barra de filtros: una sola para todo lo de debajo */}
        {items.length > 0 && (
          <div className='relative z-20 flex flex-wrap items-stretch gap-1.5 rounded-[18px] bg-portal-ctl p-1.5 ring-1 ring-inset ring-portal-line dark:bg-portal-surface'>
            <LocalsFilter items={items} selected={selected} onChange={ids => change({ locales: ids.join(',') })} />
            {usesRange && <RangeFilter from={range.from} to={range.to} today={today} onChange={next => change({ desde: next.from, hasta: next.to })} />}
            {view === 'meses' && <YearsFilter years={chosenYears} available={availableYears.filter(year => year <= currentYear)} max={HISTORY_YEARS_MAX} onChange={next => change({ anios: next.join(',') })} />}
            {view === 'predicciones' && (
              <div className='flex min-w-0 flex-[1_1_240px] flex-col justify-center rounded-[13px] bg-portal-surface px-3.5 py-2 dark:bg-portal-page'>
                <span className='text-xs text-portal-muted'>{t('analytics.filters.days')}</span>
                <span className='text-[14.5px] font-semibold text-portal-ink'>{t('analytics.forecast.basedOn')}</span>
              </div>
            )}
            {usesRange && (
              <div className='flex items-center px-2'>
                <Segmented
                  label={t('analytics.filters.shift')}
                  value={turno === 'dia' || turno === 'noche' ? turno : 'ambos'}
                  onChange={value => change({ turno: value === 'ambos' ? '' : value })}
                  size='md'
                  options={[
                    { value: 'ambos', label: t('analytics.filters.bothShifts') },
                    { value: 'dia', label: t('analytics.filters.day') },
                    { value: 'noche', label: t('analytics.filters.night') },
                  ]}
                />
              </div>
            )}
            {view === 'resumen' && !before && <ChapterLinks />}
          </div>
        )}
      </header>

      <div id='analitica-panel' role='tabpanel' aria-labelledby={`analitica-${view}`}>
        {establishments.userId === null && establishments.status === 'failed' ? (
          <Notice tone='error'>
            {establishments.error ?? t('analytics.error.unknown')}{' '}
            <button type='button' className='font-semibold underline' onClick={() => void dispatch(loadEstablishments({ force: true }))}>{t('analytics.retry')}</button>
          </Notice>
        ) : establishments.userId === null ? (
          <div role='status' className='h-40 animate-pulse rounded-2xl bg-portal-ctl ring-1 ring-inset ring-portal-line'><span className='sr-only'>{t('analytics.loading')}</span></div>
        ) : items.length === 0 ? (
          <Notice>{t('analytics.noEstablishments')}</Notice>
        ) : view === 'resumen' ? (
          before ? <OverviewView resource={analytics} single={selected.length === 1} /> : <ReadingView resource={analytics} single={selected.length === 1} />
        ) : view === 'meses' ? (
          <MonthlyView establishments={scope.establishments} years={chosenYears} today={today} />
        ) : view === 'locales' ? (
          <CompareView resource={analytics} />
        ) : view === 'procesos' ? (
          <ProcessesView resource={analytics} />
        ) : view === 'incidencias' ? (
          <IncidentsView resource={analytics} scope={scope} scopeKey={scopeKey} />
        ) : view === 'predicciones' ? (
          <ForecastView establishments={scope.establishments} today={today} />
        ) : (
          <QueryView scope={scope} scopeKey={scopeKey} />
        )}
      </div>

      {view === 'resumen' && items.length > 0 && <DesignSwitch before={before} onChange={value => change({ resumen: value ? 'antes' : '' })} />}
    </div>
  )
}
